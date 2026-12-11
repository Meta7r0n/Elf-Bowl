/* Sound Desk 01 integration. Actual reel manifest + WebAudio contract fake.
 * Run node tests/audio.cjs. For real MP3 decode/peaks/loop checks also run
 * python tools/check-audio.py (build-time tools only).
 */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {makeHarness,shot,finish,checkedCanvas}=require('./smoke.cjs');
const root=path.resolve(__dirname,'..');
const window={};
for(const file of fs.readdirSync(path.join(root,'assets','audio'))){
  if(file.endsWith('.js'))vm.runInNewContext(fs.readFileSync(path.join(root,'assets','audio',file),'utf8'),{window});
}
vm.runInNewContext(fs.readFileSync(path.join(root,'lodge.js'),'utf8'),{window});
const reels=window.NorthPoleSoundReels;
const fingerprint=buf=>crypto.createHash('sha256').update(buf).digest('hex');
const encodings=new Map(Object.entries(reels).map(([name,r])=>[fingerprint(Buffer.from(r.data,'base64')),name]));
const game=fs.readFileSync(path.join(root,'game.js'),'utf8');
function literal(name){
  const match=game.match(new RegExp('const '+name+'\\s*=\\s*([\\s\\S]*?);'));
  assert.ok(match,name);return vm.runInNewContext('('+match[1]+')');
}
const flatten=o=>Object.values(o).flatMap(v=>Array.isArray(v)?v:flatten(v));

function manifest(){
  assert.equal(Object.keys(reels).length,9);
  let clips=0,bytes=0;
  for(const [name,reel] of Object.entries(reels)){
    const raw=Buffer.from(reel.data,'base64');bytes+=raw.length;
    assert.ok(raw.length>1000,name+' should have actual audio');
    assert.ok(raw.subarray(0,3).toString()==='ID3'||raw[0]===255,name+' MP3 header');
    assert.ok(reel.channels===1||reel.channels===2);
    if(reel.loop){
      assert.ok(reel.loop[0]>.2);
      assert.ok(reel.loop[1]>reel.loop[0]+1&&reel.loop[1]<reel.seconds-.2);
    }else{
      let end=0;
      for(const [key,[start,duration]] of Object.entries(reel.clips)){
        assert.ok(start>=end+.06,name+' overlap '+key);
        assert.ok(duration>.10&&start+duration<reel.seconds,key);
        end=start+duration;clips++;
      }
    }
  }
  for(const t of [...flatten(literal('TAUNT_POOLS')),...flatten(literal('RUDE_LINES')),
    'My cap needs a tune-up!','Fresh air break, boss!','GUTTERBALL!! HAHAHA!','Damn! That was ripe!','Who cut the cheese?'])
    assert.ok(reels.elf.clips[t], 'missing elf voice: '+t);
  for(const t of flatten(literal('SANTA_LINES')))assert.ok(reels.santa.clips[t],'missing Santa voice: '+t);
  for(const s of window.NorthPoleLodge.sponsors)assert.ok(reels.radio.clips[s.badge],'missing spot: '+s.name);
  assert.equal(reels.musicBed.loop.join(','),reels.musicLead.loop.join(','));
  console.log('PASS: '+clips+' independently indexed samples, all game dialogue and 13 sponsor spots, aligned music stems, '+Math.round(bytes/1024)+' KiB compressed audio');
}

class Param {
  constructor(v=0){this.value=v;this.automation=[];}
  cancelScheduledValues(t){this.automation=this.automation.filter(a=>a.at<t);}
  setTargetAtTime(v,at,tau){this.setValueAtTime(v,at);}
  setValueAtTime(v,at){assert.ok(Number.isFinite(v)&&Number.isFinite(at));this.value=v;this.automation.push({v,at});}
  linearRampToValueAtTime(v,at){this.setValueAtTime(v,at);}
  exponentialRampToValueAtTime(v,at){assert.ok(v>0);this.setValueAtTime(v,at);}
}
class Node {
  constructor(){this.connections=[];this.disconnected=false;}
  connect(n){assert.ok(n);this.connections.push(n);return n;}
  disconnect(){this.disconnected=true;this.connections=[];}
}
class SampleBuffer {
  constructor(name,channels,length,rate){
    this.name=name;this.numberOfChannels=channels;this.length=length;this.sampleRate=rate;this.duration=length/rate;
    this.data=[];
  }
  getChannelData(ch){return this.data[ch]||(this.data[ch]=new Float32Array(this.length));}
}
class Source extends Node {
  constructor(c,osc=false){super();this.context=c;this.osc=osc;this.playbackRate=new Param(1);this.frequency=new Param(440);this.startAt=null;this.stopAt=Infinity;this.loop=false;this.ended=false;c.created.push(this);}
  start(when=0,offset=0,dur){
    assert.equal(this.startAt,null,'source started twice');
    assert.ok(when>=this.context.currentTime-1e-8);
    this.startAt=when;this.offset=offset;this.duration=dur;
    if(this.osc){this.name='oscillator';}
    else{
      assert.ok(this.buffer);
      this.name=this.buffer.name;
      assert.ok(offset>=0&&offset<this.buffer.duration);
      if(this.loop){assert.ok(this.loopStart>=0&&this.loopEnd>this.loopStart&&this.loopEnd<=this.buffer.duration+1e-5);}
      else{assert.ok(dur>0&&offset+dur<=this.buffer.duration+1e-5);this.stopAt=when+dur/this.playbackRate.value;}
      const part=Object.entries(reels[this.name]?.clips||{}).find(([,p])=>Math.abs(p[0]-offset)<1e-5);
      this.clip=part?.[0]||this.name;
    }
    this.context.events.push({name:this.name,clip:this.clip||this.name,time:when,source:this});
  }
  stop(when=0){assert.ok(Number.isFinite(when));this.stopAt=Math.min(this.stopAt,when);}
}
function fakeContext({broken=false,slow=false}={}){
  return class {
    constructor(){this.state='suspended';this.currentTime=0;this.sampleRate=32000;this.destination=new Node();this.events=[];this.created=[];this.decoded=[];this.pending=[];}
    resume(){this.state='running';this.onstatechange?.();return Promise.resolve();}
    suspend(){this.state='suspended';this.onstatechange?.();return Promise.resolve();}
    createGain(){const n=new Node();n.gain=new Param(1);return n;}
    createStereoPanner(){const n=new Node();n.pan=new Param(0);return n;}
    createBiquadFilter(){const n=new Node();n.frequency=new Param(350);n.Q=new Param(1);return n;}
    createWaveShaper(){const n=new Node();this.peakGuard=n;return n;}
    createDynamicsCompressor(){const n=new Node();for(const k of ['threshold','knee','ratio','attack','release'])n[k]=new Param();return n;}
    createBufferSource(){return new Source(this);}
    createOscillator(){return new Source(this,true);}
    createBuffer(n,l,r){return new SampleBuffer('custom/fallback',n,l,r);}
    decodeAudioData(data,ok,bad){
      const k=encodings.get(fingerprint(Buffer.from(data)));
      const doDecode=()=>{
        if(broken||!k){const e=new Error('Decode error');if(bad)bad(e);return Promise.reject(e);}
        const r=reels[k],sr=['elf','santa','radio'].includes(k)?24000:32000;
        const b=new SampleBuffer(k,r.channels,Math.round(r.seconds*sr),sr);
        this.decoded.push(k);
        ok?.(b);return Promise.resolve(b);
      };
      if(slow)return new Promise((resolve,reject)=>this.pending.push(()=>doDecode().then(resolve,reject)));
      return doDecode();
    }
    testAdvance(dt){
      this.currentTime+=dt;
      for(const s of this.created)if(!s.ended&&s.stopAt<=this.currentTime){
        s.ended=true;s.onended?.();
      }
    }
  };
}
function harness(seed=1917,options={}){
  const w={AudioContext:fakeContext(options),NorthPoleSoundReels:options.empty?{}:reels};
  const h=makeHarness(800,480,1,checkedCanvas,seed,{window:w,storage:options.storage});
  return h;
}
const a=h=>h.t.AudioSys;
const advancePromises=()=>new Promise(resolve=>setImmediate(resolve));
const eventCount=(c,key)=>c.events.filter(e=>e.name===key).length;
function foleyClips(c,name){return c.events.filter(e=>e.name==='foley'&&e.clip.startsWith(name));}

async function mixerAndScenes(){
  const h=harness(),d=a(h);
  assert.equal(d.ctx,null,'no audio context or autoplay before gesture');
  assert.equal(d.scene,'menu');
  h.click('btnLodgeAudio');
  await d.loading;
  const c=d.ctx;
  assert.ok(d.ready&&d.failed.size===0);assert.equal(new Set(c.decoded).size,9);
  assert.ok(c.peakGuard.curve.at(-1)<.98&&c.peakGuard.curve[0]>-.98);
  assert.equal(c.decoded.length,9,'one decode per reel');
  assert.ok(d.musicNodes.bed&&d.musicNodes.lead&&d.airNode);
  assert.equal(d.musicNodes.bed.source.startAt,d.musicNodes.lead.source.startAt);
  assert.equal(d.musicNodes.bed.source.loopEnd-d.musicNodes.bed.source.loopStart,
               d.musicNodes.lead.source.loopEnd-d.musicNodes.lead.source.loopStart);
  assert.equal(d.musicNodes.lead.gain.gain.value,.92);
  h.click('btnSplashSandbox');
  assert.equal(d.scene,'play');assert.equal(d.musicNodes.lead.gain.gain.value,.18);
  assert.ok(d.speak('Wind us up, buttercup!',false,{priority:1,pinId:0}));
  assert.equal(d.duckGain.gain.value,.46);assert.ok(d.voiceBusy());
  const first=d.currentVoice;
  assert.ok(!d.speak('Hot cocoa break?',false,{priority:1}),'no overlapping low-priority speech');
  assert.ok(d.speak('Oh, ginger snaps!',true,{priority:4}));assert.ok(first.stop);
  assert.equal(d.currentVoice.role,'santa');
  d.stopRole('elf');assert.ok(d.voiceBusy(),'wrong role must not cancel Santa');
  c.testAdvance(3);assert.ok(!d.voiceBusy());assert.equal(d.duckGain.gain.value,1);
  assert.ok(!d.speak('Hot cocoa break?',false,{idle:true}),'idle dialogue is throttled');
  c.testAdvance(11);assert.ok(d.speak('Hot cocoa break?',false,{idle:true}));
  h.click('menuBtn');assert.equal(d.scene,'pause');assert.equal(d.currentVoice,null);
  assert.equal([...d.sources].filter(x=>['world','roll','impact','dialogue'].includes(x.scope)).length,0);
  h.click('btnWav');assert.equal(d.scene,'lab');assert.equal(h.t.get().inputBlocked,true);
  const before=h.t.get().tick;
  await d.audition('impact');
  assert.ok(foleyClips(c,'hitBig').length>=1);assert.ok([...d.sources].some(x=>x.scope==='preview'));
  await d.audition('roll');
  assert.ok(c.events.some(e=>e.name==='rollGutter'&&e.source.loop));
  c.testAdvance(.5);h.click('btnAudioStop');
  assert.equal([...d.sources].filter(x=>x.scope==='preview').length,0);
  c.testAdvance(3);assert.ok(!c.created.some(s=>!s.ended&&s.startAt!==null&&!s.loop&&s.startAt>c.currentTime+3));
  const prev=c.events.length;await d.audition('pranks',{mode:'tame'});
  assert.ok(c.events.slice(prev).every(e=>!(/^(gas|belch|raspberry)/.test(e.clip))));
  await d.audition('santa',{text:'Oh, ginger snaps!'});
  assert.ok(d.currentVoice);h.click('btnVoiceToggle');assert.equal(d.currentVoice,null);
  assert.equal(d.voiceOn,false);assert.equal(d.voiceGain.gain.value,0);
  h.click('btnAmbienceToggle');assert.equal(d.airNode,null);
  const v=h.nodes.get('volVoice');v.value='35';v.fire('input');
  const saved=JSON.parse(h.storage.get('elf_bowling_audio_prefs_v1'));
  assert.equal(saved.voice,.35);assert.equal(saved.voiceOn,false);assert.equal(saved.ambienceOn,false);
  h.click('closeWavBtn');assert.equal(d.scene,'pause');
  h.t.step(45);assert.equal(h.t.get().tick,before,'sound audition must not advance gameplay');
  h.click('btnSfx');assert.equal(d.sfxOn,false);assert.ok(!d.playCustom('elfLaugh'));
  assert.ok([...d.sources].every(x=>x.bus==='music'));
  h.click('btnMusic');assert.equal(d.musicNodes,null);
  const savedMute=JSON.parse(h.storage.get('elf_bowling_audio_prefs_v1'));
  const fresh=harness(1917,{storage:{elf_bowling_audio_prefs_v1:JSON.stringify(savedMute)}});
  assert.equal(a(fresh).voiceOn,false);assert.equal(a(fresh).ambienceOn,false);
  assert.equal(a(fresh).vols.voice,.35);assert.equal(a(fresh).sfxOn,false);assert.equal(a(fresh).musicOn,false);
  console.log('PASS: first-gesture unlock, single bounded decode, synced scene music, dialogue priority/ducking, audition/cancellation, mode and persisted 5-bus preferences');
}

async function gameplay(){
  const h=harness(5271),d=a(h);
  h.click('btnSplashPlay');await d.loading;
  const c=d.ctx;
  shot(h,.18,0,0,.95);h.t.step(25);
  assert.ok(d.rollState?.wood&&d.rollState?.gutter);
  assert.ok(foleyClips(c,'release').length);assert.ok(foleyClips(c,'santaHuff').length);
  const before=h.t.get().ball.z;
  h.click('menuBtn');
  assert.equal(d.rollState,null);h.t.step(30);
  assert.equal(h.t.get().ball.z,before);
  h.click('btnResume');h.t.step(3);
  assert.ok(d.rollState,'resume midway starts both rolling samples');
  assert.ok(d.rollState.wood.source.playbackRate.value>1);
  h.document.hidden=true;h.document.fire('visibilitychange');
  assert.equal(d.rollState,null);assert.equal(d.musicNodes,null);assert.equal(d.airNode,null);
  assert.equal(d.sources.size,0,'must cancel all scheduled sources when hidden');
  const hiddenZ=h.t.get().ball.z;h.t.step(10);assert.equal(h.t.get().ball.z,hiddenZ);
  h.document.hidden=false;h.document.fire('visibilitychange');
  assert.ok(d.musicNodes);h.t.step(2);assert.ok(d.rollState);
  finish(h);
  assert.ok(foleyClips(c,'hitBig').length>0&&foleyClips(c,'hitSmall').length>0,'real collision cues');
  assert.ok(foleyClips(c,'strike').length);
  assert.ok(foleyClips(c,'roar').length&&foleyClips(c,'bearStep').length===6&&foleyClips(c,'chomp').length===1);
  assert.ok(foleyClips(c,'carry').length===1);
  assert.equal(h.t.get().rolls[0],10);
  const silent=makeHarness(800,480,1,checkedCanvas,5271);
  silent.click('btnSplashPlay');shot(silent,.18,0,0,.95);finish(silent);
  assert.equal(silent.t.get().rolls[0],h.t.get().rolls[0]);
  // Identical outcomes, scatter, rack and event scheduling with/without audio.
  for(let i=0;i<8;i++){
    const x=i%3===0?1.35:i%3===1?-.18:0,aim=i%3===0?1:0,spin=0,pow=i%2===0?.95:.68;
    for(const sim of [h,silent]){shot(sim,x,aim,spin,pow);finish(sim);}
    assert.equal(JSON.stringify(h.t.get().rolls),JSON.stringify(silent.t.get().rolls));
    assert.equal(JSON.stringify(h.t.get().pins),JSON.stringify(silent.t.get().pins));
  }
  h.click('menuBtn');h.click('btnMainMenu');h.click('btnSplashSandbox');
  h.t.get().BanterDirector.wait=9000;d.stopDialogue();
  const oldRadio=eventCount(c,'radio');
  h.sandbox('sponsor');h.t.step(84);
  assert.equal(eventCount(c,'radio'),oldRadio+1,'one spoken sponsor when reindeer enters');
  h.t.step(540);
  assert.equal(eventCount(c,'radio'),oldRadio+1,'no repeated ad on same pass');
  h.sandbox('rack');
  const oldBoot=foleyClips(c,'boot').length;
  h.sandbox('shuffle');h.t.step(85);
  assert.ok(foleyClips(c,'boot').length>=oldBoot+4,'real shuffle step foley');
  h.sandbox('rack');h.sandbox('moon');h.t.step(24);
  assert.ok(foleyClips(c,'moon').length);finish(h);
  h.sandbox('belch');assert.ok(foleyClips(c,'belch').length);
  h.click('menuBtn');h.click('btnPauseSettings');h.option('crudenessGroup','tame');
  assert.equal(d.currentVoice,null);h.click('closeSettingsBtn');h.click('btnResume');
  h.sandbox('rack');h.sandbox('santa');h.t.step(40);
  assert.ok(c.events.some(e=>e.name==='santa'),'the director speaks the matching line');
  assert.equal(h.t.get().rolls.length,0);
  // No unbounded pile of transient effects in a busy frame.
  for(let i=0;i<80;i++)d.playPinHit(true,(i%7-3)*.2,.45);
  assert.ok([...d.sources].filter(x=>!x.loop).length<=24);
  assert.ok([...d.sources].filter(x=>x.scope==='impact').length<=7);
  console.log('PASS: real throws, speed and gutter loop state, pause/visibility, exact sound-on/off shots, bear/paw/chomp events, flyby, shuffles, moons, Santa and polyphony caps');
}

async function customAndFailure(){
  const h=harness(),d=a(h);h.click('btnSplashWav');await d.loading;
  const c=d.ctx;
  d.customBuffers.music=[new SampleBuffer('custom music',2,32000*2,32000)];
  d.customNames.music=['local song.wav'];
  d.stopMusic();d.startMusic();
  assert.ok(d.customMusicNode&&d.customMusicNode.source.loop);assert.equal(d.musicNodes,null);
  d.customBuffers.elfHit=[new SampleBuffer('custom hit',1,16000,32000)];
  await d.audition('slot',{slot:'elfHit',mode:'classic'});
  assert.ok(c.events.some(e=>e.name==='custom hit'));
  d.clearCustom();assert.ok(d.musicNodes);assert.equal(d.customMusicNode,null);
  assert.equal(Object.keys(d.customBuffers).length,0);
  // A preview requested while the library is decoding must not play after exit.
  const delayed=harness(12,{slow:true});
  delayed.click('btnSplashWav');const x=a(delayed);
  const request=x.audition('elf',{text:'Hot cocoa break?'});
  delayed.click('closeWavBtn');
  for(let i=0;i<15;i++){
    while(x.ctx.pending.length)await x.ctx.pending.shift()();
    await advancePromises();
  }
  await request;await x.loading;
  assert.equal(x.scene,'menu');assert.equal(eventCount(x.ctx,'elf'),0);
  // Interrupted iOS-style contexts may wait for a fresh gesture. A pending
  // resume must not prevent the next deliberate tap from retrying.
  const Base=fakeContext();
  class Retry extends Base{
    resume(){this.attempt=(this.attempt||0)+1;if(this.attempt===1)return new Promise(()=>{});return super.resume();}
  }
  const retry=makeHarness(800,480,1,checkedCanvas,22,{window:{AudioContext:Retry,NorthPoleSoundReels:reels}});
  retry.click('btnLodgeAudio');assert.equal(a(retry).ctx.state,'suspended');
  retry.click('btnLodgeAudio');await a(retry).loading;
  assert.equal(a(retry).ctx.state,'running');assert.ok(a(retry).musicNodes);
  await a(retry).ctx.suspend();assert.equal(a(retry).musicNodes,null);
  retry.click('btnSplashPlay');assert.equal(a(retry).ctx.state,'running');assert.ok(a(retry).musicNodes);
  const failed=harness(12,{broken:true});failed.click('btnSplashPlay');const f=a(failed);await f.loading;
  assert.equal(f.failed.size,9);assert.ok(f.ready);
  shot(failed,0,0,0,.95);failed.t.step(25);
  assert.ok(f.rollState?.wood&&f.ctx.events.some(e=>e.name==='oscillator'));
  finish(failed);
  console.log('PASS: custom replacement/restoration, stale preview cancellation, damaged-pack synth fallback without gameplay failure');
}

(async()=>{
  manifest();await mixerAndScenes();await gameplay();await customAndFailure();
})().catch(e=>{console.error(e);process.exitCode=1;});
