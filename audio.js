/* NORTH POLE STRIKE! — Sound Desk 01
 * Original local sample reels, spatial foley and a five-channel Web Audio mix.
 * All randomization here is private: sound settings cannot change a shot.
 */
(() => {
  'use strict';
  const clamp = (n, lo=0, hi=1) => Math.max(lo, Math.min(hi, n));
  const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
  const PREFS = 'elf_bowling_audio_prefs_v1';
  const FALLBACK_NOTES = [262,0,330,392,349,0,294,330,262,0,196,220,247,294,0,262];
  const MIXES = {
    menu: {bed:.64, lead:.92, air:.30},
    play: {bed:.49, lead:.18, air:.42},
    pause:{bed:.39, lead:.36, air:.16},
    lab:  {bed:.57, lead:.76, air:.22}
  };
  const COUNTS = {
    hitBig:5,hitSmall:5,glance:3,boot:4,bearStep:3,bells:3,laugh:4,yelp:5,
    carry:2,dodge:3,mutter:3,santaHuff:3,santaHo:1,santaShock:1,santaGrumble:1,belch:3,raspberry:2,gas:3,roar:2,
    release:3,gutterEntry:3,pit:3,bonk:3,clank:3,sweep:1,chomp:1,moon:1,
    squish:1,pop:1,strike:1,spare:1,final:1,gutter:1,paIdent:1,cheer:1,
    groan:1,tap:1,lock:1,power:1
  };
  const REEL_ORDER = ['foley','rollWood','rollGutter','elf','santa','musicBed','musicLead','lodgeAir','radio'];
  const SLOT_KEYS = ['elfLaugh','elfHit','gutter','moon','fart','santaGrunt','strike','commentary','music'];
  const MAX_VOICES = 24; // transient sources, not continuous beds
  const SCOPE_WORLD = new Set(['world','impact','dialogue','roll']);

  class SoundDesk {
    constructor() {
      this.ctx=null; this.masterGain=null; this.sfxGain=null; this.voiceGain=null;
      this.musicGain=null; this.ambienceGain=null; this.duckGain=null;
      this.musicOn=true; this.sfxOn=true; this.voiceOn=true; this.ambienceOn=true;
      this.vols={master:.85,sfx:.9,music:.42,voice:.83,ambience:.32};
      this.scene='menu'; this.hidden=false; this.rng=0x45424f57; this.sources=new Set();
      this.buffers={}; this.loads={}; this.failed=new Set(); this.loading=null; this.ready=false;
      this.reels=window.NorthPoleSoundReels||{};
      this.customBuffers={};this.customNames={};this.customMusicNode=null;
      this.musicNodes=null;this.musicTimer=null;this.musicStep=0;this.airNode=null;
      this.rollState=null;this.fallbackRoll=null;this.currentVoice=null;
      this.lastVoiceAt=-Infinity;this.lastYelpAt=-Infinity;this.lastTapAt=-Infinity;
      this.previewSerial=0;this.previewing=false;this.onStatus=null;this.resumePending=false;this.resumeAttempt=0;
      this.loadPrefs();
    }
    random() { this.rng=(Math.imul(this.rng,1664525)+1013904223)>>>0;return this.rng/4294967296; }
    loadPrefs() {
      try{
        const p=JSON.parse(localStorage.getItem(PREFS)||'{}');
        for(const name of Object.keys(this.vols))if(Number.isFinite(p[name]))this.vols[name]=clamp(p[name]);
        for(const name of ['sfxOn','musicOn','voiceOn','ambienceOn'])if(typeof p[name]==='boolean')this[name]=p[name];
      }catch(_){}
    }
    savePrefs(){
      try{localStorage.setItem(PREFS,JSON.stringify({...this.vols,sfxOn:this.sfxOn,musicOn:this.musicOn,voiceOn:this.voiceOn,ambienceOn:this.ambienceOn}));}catch(_){}
    }
    status(){
      if(!this.ctx)return 'Tap a control to enable sound';
      if(this.ctx.state!=='running')return 'Tap to resume device audio';
      if(!this.musicOn&&!this.sfxOn||this.vols.master===0)return 'Sound muted · adjust the mixer';
      if(!this.ready)return 'Loading the lodge sound library…';
      if(this.failed.size)return 'Sound ready · some clips using fallback';
      return 'Original sound library ready · fully local';
    }
    notify(){if(this.onStatus)try{this.onStatus(this.status());}catch(_){}}
    running(){return !!this.ctx&&this.ctx.state==='running'&&!this.hidden;}
    target(param,value,tau=.035){
      if(!this.ctx||!param||!Number.isFinite(value))return;
      try{const t=this.ctx.currentTime;param.cancelScheduledValues(t);param.setTargetAtTime(value,t,tau);}catch(_){param.value=value;}
    }
    init(){
      if(this.hidden)return;
      if(this.ctx?.state==='closed'){this.stopWorld();this.stopPreview();this.stopMusic();this.stopAir();this.ctx=null;this.resumePending=false;}
      if(!this.ctx){
        const AC=window.AudioContext||window.webkitAudioContext;
        if(!AC)return;
        try{
          try{this.ctx=new AC({latencyHint:'interactive'});}catch(_){this.ctx=new AC();}
          const c=this.ctx;
          this.masterGain=c.createGain();this.sfxGain=c.createGain();this.musicGain=c.createGain();
          this.voiceGain=c.createGain();this.ambienceGain=c.createGain();this.duckGain=c.createGain();
          // Start with muted gains; never emit a full-volume frame on unlock.
          this.masterGain.gain.value=0;this.sfxGain.gain.value=0;this.musicGain.gain.value=0;
          this.voiceGain.gain.value=0;this.ambienceGain.gain.value=0;this.duckGain.gain.value=1;
          this.sfxGain.connect(this.masterGain);this.voiceGain.connect(this.masterGain);
          this.ambienceGain.connect(this.masterGain);this.duckGain.connect(this.musicGain);this.musicGain.connect(this.masterGain);
          let output=c.destination;
          if(c.createWaveShaper){
            const guard=c.createWaveShaper(),curve=new Float32Array(2049);
            for(let i=0;i<curve.length;i++){
              const v=i/(curve.length-1)*2-1,a=Math.abs(v);
              curve[i]=Math.sign(v)*(a<=.83?a:.83+.14*Math.tanh((a-.83)/.14));
            }
            guard.curve=curve;guard.connect(output);output=guard;
          }
          if(c.createDynamicsCompressor){
            const limit=c.createDynamicsCompressor();
            limit.threshold.value=-13;limit.knee.value=12;limit.ratio.value=5;
            limit.attack.value=.004;limit.release.value=.14;
            this.masterGain.connect(limit);limit.connect(output);
          }else this.masterGain.connect(output);
          c.onstatechange=()=>{
            if(c!==this.ctx)return;
            if(c.state==='running'&&!this.hidden)this.syncLoops();
            else if(c.state!=='running'){this.stopWorld();this.stopMusic();this.stopAir();this.stopPreview();}
            this.notify();
          };
          this.applyGains();
        }catch(_){this.ctx=null;this.notify();return;}
      }
      this.unlockContext(true);
      // Decode sequentially to bound transient memory/CPU spikes on phones.
      if(!this.loading){
        this.loading=(async()=>{
          for(const key of REEL_ORDER)await this.loadReel(key);
          this.ready=true;this.syncLoops();this.notify();
        })();
      }
      this.syncLoops();this.notify();
    }
    unlockContext(fromGesture=false){
      if(!this.ctx||this.hidden||this.ctx.state==='running'||(this.resumePending&&!fromGesture))return;
      const sequence=++this.resumeAttempt;
      try{
        this.resumePending=true;
        Promise.resolve(this.ctx.resume()).then(()=>{
          if(sequence!==this.resumeAttempt)return;
          this.resumePending=false;
          if(!this.hidden)this.syncLoops();
          this.notify();
        },()=>{
          if(sequence===this.resumeAttempt){this.resumePending=false;this.notify();}
        });
      }catch(_){this.resumePending=false;}
    }
    decodeAudioData(data){
      if(!this.ctx)return Promise.reject(new Error('No audio context'));
      return new Promise((resolve,reject)=>{
        try{
          // The callback form also works on older WebKit. Promise-only
          // implementations can resolve through the returned promise.
          const promise=this.ctx.decodeAudioData(data,resolve,reject);
          if(promise?.then)promise.then(resolve,reject);
        }catch(e){reject(e);}
      });
    }
    loadReel(name){
      if(this.loads[name])return this.loads[name];
      this.loads[name]=(async()=>{
        try{
          const reel=this.reels[name];
          if(!reel?.data||!this.ctx)throw Error('Missing reel');
          const decoded=(window.atob||atob)(reel.data);
          const bytes=new Uint8Array(decoded.length);
          for(let i=0;i<bytes.length;i++)bytes[i]=decoded.charCodeAt(i);
          let b=await this.decodeAudioData(bytes.buffer);
          if(!b||!Number.isFinite(b.duration)||b.duration<reel.seconds-.09)throw Error('Truncated reel');
          // Web Audio decodes at the hardware's sample rate. These recordings
          // have already been bandlimited, so retain them at their authored
          // rate to avoid keeping ~80 MB of upsampled audio on mobile.
          const nativeRate=['elf','santa','radio'].includes(name)?24000:32000;
          try{
            if(b.sampleRate>nativeRate*1.1&&b.getChannelData&&this.ctx.createBuffer){
              const ratio=b.sampleRate/nativeRate,n=Math.round(b.duration*nativeRate);
              const compact=this.ctx.createBuffer(b.numberOfChannels,n,nativeRate);
              for(let ch=0;ch<b.numberOfChannels;ch++){
                const from=b.getChannelData(ch),to=compact.getChannelData(ch);
                for(let i=0;i<to.length;i++){
                  const pos=i*ratio,j=Math.min(from.length-1,Math.floor(pos)),k=Math.min(from.length-1,j+1);
                  to[i]=from[j]+(from[k]-from[j])*(pos-j);
                }
              }
              b=compact;
            }
          }catch(_){}
          this.buffers[name]=b;
        }catch(_){this.failed.add(name);}
        this.syncLoops();return this.buffers[name]||null;
      })();
      return this.loads[name];
    }
    allowed(bus,scope){
      if(!this.running()||this.vols.master===0)return false;
      if(bus==='music')return this.musicOn&&this.vols.music>0;
      if(!this.sfxOn)return false;
      if(bus==='ambience')return this.ambienceOn&&this.vols.ambience>0;
      if(bus==='voice'&&(!this.voiceOn||this.vols.voice===0))return false;
      if(bus==='sfx'&&this.vols.sfx===0)return false;
      if(scope==='preview')return this.scene==='lab';
      if(SCOPE_WORLD.has(scope))return this.scene==='play';
      return true;
    }
    applyGains(){
      if(!this.ctx)return;
      this.target(this.masterGain.gain,this.hidden?0:this.vols.master,.022);
      this.target(this.sfxGain.gain,this.sfxOn?this.vols.sfx:0,.022);
      this.target(this.voiceGain.gain,this.sfxOn&&this.voiceOn?this.vols.voice:0,.025);
      this.target(this.musicGain.gain,this.musicOn?this.vols.music:0,.09);
      const mix=MIXES[this.scene]||MIXES.menu;
      this.target(this.ambienceGain.gain,this.sfxOn&&this.ambienceOn?this.vols.ambience*mix.air:0,.16);
      if(!this.sfxOn){
        this.stopWorld();this.stopPreview();this.stopWhere(h=>h.bus==='sfx'||h.bus==='voice');this.stopAir();
      }
      if(!this.voiceOn||this.vols.voice===0||this.vols.master===0)this.stopDialogue();
      if(this.musicNodes){
        this.target(this.musicNodes.bed?.gain.gain,mix.bed,.26);
        this.target(this.musicNodes.lead?.gain.gain,mix.lead,.26);
      }
      if(this.customMusicNode)this.target(this.customMusicNode.gain.gain,.62*(mix.bed/.64),.26);
      this.syncLoops();
    }
    setScene(scene){
      if(!MIXES[scene])scene='menu';
      if(this.scene!==scene){
        const previous=this.scene;this.scene=scene;
        if(scene!=='play')this.stopWorld();
        if(previous==='lab')this.stopPreview();
        this.applyGains();
      }
    }
    setHidden(hidden){
      this.hidden=!!hidden;
      if(this.hidden){
        this.stopWorld();this.stopPreview();this.stopMusic();this.stopAir();
        this.stopWhere(()=>true,.01);this.applyGains();
      }else if(this.ctx){
        this.unlockContext();this.applyGains();
      }
      this.notify();
    }
    busNode(bus){
      return bus==='voice'?this.voiceGain:bus==='ambience'?this.ambienceGain:bus==='music'?this.duckGain:this.sfxGain;
    }
    handle(source,gain,pan,filter,bus,scope,loop,priority,at){
      const h={source,gain,pan,filter,bus,scope,loop,priority,at,stop:false};
      this.sources.add(h);
      source.onended=()=>{
        this.sources.delete(h);
        for(const n of [source,gain,pan,filter])try{n?.disconnect();}catch(_){}
        if(this.currentVoice===h){this.currentVoice=null;this.duck(false);}
      };
      return h;
    }
    stop(h,fade=.04){
      if(!h||h.stop)return;
      h.stop=true;
      // Remove immediately from the active budget; source.onended releases
      // the graph after the tiny audio-clock fade.
      this.sources.delete(h);
      try{
        const now=this.ctx.currentTime;
        this.target(h.gain.gain,.00001,Math.max(.002,fade*.24));
        h.source.stop(now+fade);
      }catch(_){
        for(const n of [h.source,h.gain,h.pan,h.filter])try{n?.disconnect();}catch(_){}
      }
      if(this.currentVoice===h){this.currentVoice=null;this.duck(false);}
    }
    stopWhere(pred,fade=.04){for(const h of [...this.sources])if(pred(h))this.stop(h,fade);}
    limit(scope,priority){
      const oneShots=[...this.sources].filter(h=>!h.loop);
      if(scope==='impact'&&oneShots.filter(h=>h.scope==='impact').length>=7)return false;
      if(oneShots.length<MAX_VOICES)return true;
      const replace=oneShots.find(h=>h.scope!=='dialogue'&&h.bus!=='voice'&&h.priority<priority);
      if(!replace)return false;
      this.stop(replace,.025);return true;
    }
    playBuffer(buffer,segment={},opts={}){
      const scope=opts.scope||(this.previewing?'preview':'world'),bus=opts.bus||'sfx';
      const loop=!!opts.loop,priority=opts.priority??1;
      if(!buffer||!this.allowed(bus,scope)||(!loop&&!this.limit(scope,priority)))return null;
      let h=null;
      try{
        const c=this.ctx,when=Math.max(c.currentTime+.005,opts.when??c.currentTime+(opts.delay||0)+.008);
        const src=c.createBufferSource();src.buffer=buffer;src.loop=loop;
        const rate=clamp(finite(opts.rate,1),.48,1.8);
        src.playbackRate.value=rate;
        const gain=c.createGain();gain.gain.value=clamp(finite(opts.vol,.6),0,1.15);
        let pan=null,filter=null,tail=src;
        if(opts.filter&&c.createBiquadFilter){
          filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=opts.filter;
          tail.connect(filter);tail=filter;
        }
        if(c.createStereoPanner){
          pan=c.createStereoPanner();pan.pan.value=clamp(finite(opts.pan,0),-.85,.85);
          tail.connect(pan);tail=pan;
        }
        tail.connect(gain);gain.connect(this.busNode(bus));
        h=this.handle(src,gain,pan,filter,bus,scope,loop,priority,when);
        const offset=clamp(finite(segment.offset,0),0,Math.max(0,buffer.duration-.005));
        if(loop){
          src.loopStart=offset;src.loopEnd=clamp(finite(segment.end,buffer.duration),offset+.003,buffer.duration);
          src.start(when,offset);
          if(opts.stopAfter)src.stop(when+opts.stopAfter);
        }else{
          const duration=Math.min(buffer.duration-offset,finite(segment.duration,buffer.duration-offset));
          if(duration<=0)throw Error('Empty sample');
          src.start(when,offset,duration);
          h.until=when+duration/rate+.035;
        }
        return h;
      }catch(_){if(h)this.stop(h,.001);return null;}
    }
    sample(reel,key,options={}){
      const def=this.reels[reel],buf=this.buffers[reel],part=def?.clips?.[key];
      return part&&buf?this.playBuffer(buf,{offset:part[0],duration:part[1]},options):null;
    }
    loop(reel,options={}){
      const def=this.reels[reel],buf=this.buffers[reel],range=def?.loop;
      if(!range||!buf)return null;
      return this.playBuffer(buf,{offset:range[0],end:range[1]},{...options,loop:true});
    }
    choose(kind){
      return kind+Math.floor(this.random()*(COUNTS[kind]||1));
    }
    // Emergency synth cues are only used during first decode or if a reel
    // is missing/unplayable. Normal playback is always the authored bank.
    tone(freq,dur,vol=.1,to=null,opts={}){
      const bus=opts.bus||'sfx',scope=opts.scope||(this.previewing?'preview':'world');
      if(!this.allowed(bus,scope)||!this.limit(scope,opts.priority??1))return null;
      try{
        const c=this.ctx,now=c.currentTime+.008+(opts.delay||0),osc=c.createOscillator(),gain=c.createGain();
        osc.type='triangle';osc.frequency.setValueAtTime(freq,now);
        if(to)osc.frequency.exponentialRampToValueAtTime(to,now+dur);
        gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(vol,now+.008);
        gain.gain.exponentialRampToValueAtTime(.0001,now+dur);
        osc.connect(gain);gain.connect(this.busNode(bus));
        const h=this.handle(osc,gain,null,null,bus,scope,false,opts.priority??1,now);
        osc.start(now);osc.stop(now+dur+.025);return h;
      }catch(_){return null;}
    }
    cue(kind,opts={}){
      const h=this.sample('foley',this.choose(kind),opts);
      if(h)return h;
      if(this.buffers.foley)return null; // muted, busy, or restricted scope
      const [f,d,to]=({
        release:[99,.16,48],hitBig:[153,.11,56],hitSmall:[310,.075,120],glance:[490,.06,290],
        bells:[1060,.11,940],boot:[146,.09,77],bearStep:[85,.14,38],roar:[91,.39,48],
        laugh:[480,.16,272],yelp:[590,.20,245],dodge:[400,.21,240],carry:[350,.28,220],
        santaHuff:[130,.22,63],santaHo:[145,.36,80],santaShock:[120,.26,175],santaGrumble:[104,.28,65],mutter:[210,.26,154],belch:[108,.25,62],gas:[82,.28,39],
        raspberry:[211,.2,112],moon:[365,.17,530],clank:[260,.11,145],sweep:[145,.22,93],
        gutter:[180,.32,92],bonk:[220,.18,72],pit:[76,.16,36],gutterEntry:[175,.18,68],
        pop:[245,.10,650],chomp:[111,.14,62],squish:[430,.17,93],cheer:[390,.16,580],
        groan:[205,.24,110],strike:[698,.21,1046],spare:[523,.18,698],final:[587,.32,880],
        tap:[698,.052,520],lock:[523,.085,784],power:[784,.11,1046],paIdent:[880,.09,698]
      })[kind]||[220,.12,140];
      return this.tone(f,d,.115*finite(opts.vol,.6),to,opts);
    }
    pan(x){return clamp(finite(x,0)/2,-.72,.72);}
    hasCustom(key){return !!this.customBuffers[key]?.length;}
    playCustom(key,vol=.75,loop=false,opts={}){
      if(!this.hasCustom(key))return false;
      const a=this.customBuffers[key],buf=a[Math.floor(this.random()*a.length)];
      const bus=key==='music'?'music':'sfx',scope=key==='music'?'music':opts.scope;
      const h=this.playBuffer(buf,{}, {...opts,bus,scope,vol,loop});
      if(!h)return false;
      h.customKey=key;
      if(loop&&key==='music'){this.stopCustomMusic();this.customMusicNode=h;}
      return true;
    }
    clearCustom(key){
      const keys=key?[key]:SLOT_KEYS;
      for(const k of keys){delete this.customBuffers[k];delete this.customNames[k];}
      this.stopWhere(h=>keys.includes(h.customKey));
      if(keys.includes('music')){this.stopMusic();this.startMusic();}
    }
    stopCustomMusic(){if(this.customMusicNode){this.stop(this.customMusicNode,.10);this.customMusicNode=null;}}
    syncLoops(){
      if(!this.running())return;
      if(this.musicOn&&this.vols.music>0&&this.vols.master>0)this.startMusic();
      else this.stopMusic();
      if(this.sfxOn&&this.ambienceOn&&this.vols.ambience>0&&this.vols.master>0)this.startAir();
      else this.stopAir();
    }
    startMusic(){
      if(!this.allowed('music','music')||this.musicNodes||this.customMusicNode||this.musicTimer)return;
      const mix=MIXES[this.scene]||MIXES.menu;
      if(this.playCustom('music',.62*mix.bed/.64,true))return;
      const bed=this.buffers.musicBed,lead=this.buffers.musicLead;
      if(bed&&lead){
        const when=this.ctx.currentTime+.06;
        const b=this.loop('musicBed',{scope:'music',bus:'music',vol:mix.bed,when});
        const l=this.loop('musicLead',{scope:'music',bus:'music',vol:mix.lead,when});
        if(b&&l){this.musicNodes={bed:b,lead:l};return;}
        this.stop(b);this.stop(l);
      }
      // Do not start an oscillator song while the real arrangement is
      // decoding. A missing/broken bank gets a quiet original emergency loop.
      if((!bed&&!this.failed.has('musicBed'))||(!lead&&!this.failed.has('musicLead')))return;
      if(bed){
        const b=this.loop('musicBed',{scope:'music',bus:'music',vol:mix.bed});
        if(b){this.musicNodes={bed:b,lead:null};return;}
      }
      if(lead){
        const l=this.loop('musicLead',{scope:'music',bus:'music',vol:mix.lead*.75});
        if(l){this.musicNodes={bed:null,lead:l};return;}
      }
      this.musicTimer=setInterval(()=>{
        if(!this.allowed('music','music'))return;
        const i=this.musicStep++%FALLBACK_NOTES.length,f=FALLBACK_NOTES[i];
        if(f)this.tone(f,.17,.045,null,{bus:'music',scope:'music'});
        if(i%4===0)this.tone(i%8===0?131:98,.25,.039,null,{bus:'music',scope:'music'});
      },280);
    }
    stopMusic(){
      if(this.musicTimer){clearInterval(this.musicTimer);this.musicTimer=null;}
      if(this.musicNodes){this.stop(this.musicNodes.bed,.10);this.stop(this.musicNodes.lead,.10);this.musicNodes=null;}
      this.stopCustomMusic();this.stopWhere(h=>h.scope==='music',.08);
    }
    startAir(){
      if(!this.airNode)this.airNode=this.loop('lodgeAir',{scope:'air',bus:'ambience',vol:.48});
    }
    stopAir(){if(this.airNode){this.stop(this.airNode,.09);this.airNode=null;}}
    duck(active){
      if(this.duckGain)this.target(this.duckGain.gain,active?.46:1,active?.065:.22);
    }
    voiceBusy(){
      const h=this.currentVoice;
      if(h&&!h.stop&&h.until>this.ctx.currentTime)return true;
      if(h){this.currentVoice=null;this.duck(false);}
      return false;
    }
    stopDialogue(){if(this.currentVoice)this.stop(this.currentVoice,.035);this.currentVoice=null;this.duck(false);}
    stopRole(role){if(this.currentVoice?.role===role)this.stopDialogue();}
    speak(text,isSanta=false,opts={}){
      const role=opts.role||(isSanta?'santa':'elf');
      const scope=this.previewing?'preview':'dialogue',priority=opts.priority??(isSanta?4:2);
      if(!this.allowed('voice',scope)||!this.buffers[role])return false;
      const now=this.ctx.currentTime;
      if(opts.idle&&(now-this.lastVoiceAt<10.5))return false;
      if(this.voiceBusy()){
        if(priority<=this.currentVoice.priority)return false;
        this.stopDialogue();
      }
      const rate=role==='elf'?[.94,1.02,1.085,.985][Math.abs(opts.pinId||0)%4]:1;
      const h=this.sample(role,text,{bus:'voice',scope,priority,vol:role==='radio'?.83:.89,pan:opts.pan??0,rate,delay:opts.delay||0});
      if(!h)return false;
      h.role=role;this.currentVoice=h;this.lastVoiceAt=now;this.duck(true);return true;
    }
    startRollSound(){
      if(this.rollState||!this.allowed('sfx','roll'))return;
      const opts={scope:'roll',bus:'sfx',vol:.001,filter:1300};
      let wood=this.loop('rollWood',opts),gutter=this.loop('rollGutter',opts);
      if(!wood){
        try{
          if(!this.fallbackRoll){
            const c=this.ctx,b=c.createBuffer(1,Math.round(c.sampleRate*1.25),c.sampleRate),a=b.getChannelData(0);
            let n=0;
            for(let i=0;i<a.length;i++){n=.935*n+.065*(this.random()*2-1);a[i]=n*.68;}
            // Fade the tiny seam, using the same reusable buffer every ball.
            const edge=Math.round(c.sampleRate*.012);
            for(let i=0;i<edge;i++){a[i]*=i/edge;a[a.length-1-i]*=i/edge;}
            this.fallbackRoll=b;
          }
          wood=this.playBuffer(this.fallbackRoll,{}, {...opts,loop:true});
        }catch(_){}
      }
      if(wood||gutter)this.rollState={wood,gutter};
    }
    updateRollSound(speed,inGutter,x=0,z=0){
      if(!this.rollState||!this.ctx)return;
      const n=clamp(speed/.49),p=this.pan(x),dist=1-.30*clamp(z/21),rate=.72+.61*n;
      const w=this.rollState.wood,g=this.rollState.gutter,vol=(.14+.24*n)*dist;
      for(const [h,gut] of [[w,false],[g,true]]){
        if(!h)continue;
        const audible=g?(inGutter===gut):true;
        this.target(h.gain.gain,audible?vol*(inGutter?.82:1):.001,.045);
        this.target(h.source.playbackRate,rate*(gut?.88:1),.075);
        if(h.pan)this.target(h.pan.pan,p,.045);
        if(h.filter)this.target(h.filter.frequency,inGutter?780+480*n:1050+1750*n,.06);
      }
    }
    stopRollSound(){if(this.rollState){this.stop(this.rollState.wood,.075);this.stop(this.rollState.gutter,.075);this.rollState=null;}}
    stopWorld(){
      this.stopRollSound();this.stopDialogue();
      this.stopWhere(h=>SCOPE_WORLD.has(h.scope));
    }
    stopPreview(){
      this.previewSerial++;this.stopWhere(h=>h.scope==='preview');
      if(this.currentVoice?.scope==='preview')this.stopDialogue();
    }
    playThrow(){
      this.cue('release',{vol:.78,priority:3});
      if(!this.playCustom('santaGrunt',.65))this.cue('santaHuff',{vol:.54,delay:0,priority:2});
    }
    playPinHit(big=false,x=0,speed=.22){
      if(!this.allowed('sfx',this.previewing?'preview':'impact'))return;
      const pan=this.pan(x),strength=clamp(speed/.36,.27,1);
      if(!this.playCustom('elfHit',.62+strength*.20,false,{scope:this.previewing?'preview':'impact',pan,priority:big?3:2})){
        this.cue(big?'hitBig':'hitSmall',{scope:this.previewing?'preview':'impact',pan,
          vol:big?.59+strength*.32:.36+strength*.29,rate:.93+this.random()*.14,priority:big?3:2});
      }
      if(big&&this.ctx.currentTime-this.lastYelpAt>.18&&this.random()<.73){
        this.lastYelpAt=this.ctx.currentTime;
        this.cue('yelp',{pan,vol:.42,delay:.052,rate:.91+this.random()*.19,priority:1});
      }
    }
    playGlance(x=0){this.cue('glance',{pan:this.pan(x),vol:.58,priority:2});}
    playGutterEntry(x=0){this.cue('gutterEntry',{pan:this.pan(x),vol:.74,priority:3});}
    playPit(x=0){this.cue('pit',{pan:this.pan(x),vol:.58,priority:2});}
    playCrowdCheer(big=true){this.cue('cheer',{vol:big?.45:.29,delay:.20});}
    playCrowdGroan(){this.cue('groan',{vol:.34,delay:.07});}
    playStrike(){
      if(!this.playCustom('strike',.79))this.cue('strike',{vol:.76,priority:4});
      this.playCrowdCheer(true);
    }
    playSpare(){this.cue('spare',{vol:.63,priority:3});this.playCrowdCheer(false);}
    playFinal(){this.cue('final',{scope:'ui',vol:.77,priority:4});}
    playSantaReaction(kind){
      const cue=({cheer:'santaHo',moon:'santaShock',retort:'santaGrumble',frustrated:'santaGrumble',close:'santaHuff'})[kind]||'santaHuff';
      this.cue(cue,{vol:kind==='cheer'?.44:.36,priority:2});
    }
    playMenuTap(){
      if(!this.running()||this.ctx.currentTime-this.lastTapAt<.055)return;
      this.lastTapAt=this.ctx.currentTime;
      this.cue('tap',{scope:'ui',vol:.44});
    }
    playLock(power=false){this.cue(power?'power':'lock',{scope:'ui',vol:.50,priority:2});}
    playGutter(){
      if(!this.playCustom('gutter',.76))this.cue('gutter',{vol:.63,priority:3});
      this.playCrowdGroan();
    }
    playMoon(){if(!this.playCustom('moon',.78))this.cue('moon',{vol:.74,priority:3});}
    playFart(x=0){if(!this.playCustom('fart',.81,false,{pan:this.pan(x)}))this.cue('gas',{vol:.76,pan:this.pan(x),priority:3});}
    playBelch(x=0){this.cue('belch',{pan:this.pan(x),vol:.78,priority:3});}
    playRaspberry(x=0){this.cue('raspberry',{pan:this.pan(x),vol:.71,priority:3});}
    playChomp(x=0){
      this.cue('chomp',{pan:this.pan(x),vol:.79,priority:3});
      this.cue('carry',{pan:this.pan(x),vol:.46,delay:.10});
    }
    playClank(){this.cue('clank',{vol:.50,priority:2});}
    playSweep(){this.cue('sweep',{vol:.50});}
    playPop(){this.cue('pop',{vol:.61,priority:2});}
    playBonk(x=0){this.cue('bonk',{pan:this.pan(x),vol:.71,priority:2});}
    playSquish(x=0){this.cue('squish',{pan:this.pan(x),vol:.67,priority:2});}
    playRoar(x=0){this.cue('roar',{pan:this.pan(x),vol:.74,priority:3});}
    playBearStep(x=0){this.cue('bearStep',{pan:this.pan(x),vol:.40});}
    playFoot(x=0){this.cue('boot',{pan:this.pan(x),vol:.32});}
    playDodge(x=0){this.cue('dodge',{pan:this.pan(x),vol:.49});}
    playMutter(x=0){if(!this.voiceBusy())this.cue('mutter',{pan:this.pan(x),vol:.44});}
    playTaunt(x=0){
      if(!this.playCustom('elfLaugh',.71,false,{pan:this.pan(x)}))
        this.cue('laugh',{pan:this.pan(x),vol:.46,rate:.95+this.random()*.13});
    }
    playBells(x=0){this.cue('bells',{pan:clamp(x,-.82,.82),vol:.33});}
    playSponsor(sponsor,x=0){
      if(!sponsor||this.voiceBusy())return false;
      const scope=this.previewing?'preview':'dialogue';
      if(!this.allowed('voice',scope))return false;
      if(this.hasCustom('commentary')){
        const clips=this.customBuffers.commentary,buffer=clips[Math.floor(this.random()*clips.length)];
        const h=this.playBuffer(buffer,{},{bus:'voice',scope,vol:.75,priority:1,pan:clamp(x,-.55,.55)});
        if(h){h.role='radio';h.customKey='commentary';this.currentVoice=h;this.lastVoiceAt=this.ctx.currentTime;this.duck(true);return true;}
      }
      const voiced=this.speak(sponsor.badge,false,{role:'radio',priority:1,pan:clamp(x,-.55,.55),delay:.30});
      if(voiced)this.cue('paIdent',{pan:x,vol:.48,priority:2});
      return voiced;
    }
    async audition(kind,options={}){
      this.init();this.stopPreview();
      const token=this.previewSerial;
      // Only an explicit preview waits for a loading clip. Live events never
      // queue sounds behind the animation if the reel is late.
      let needed=['foley'];
      if(kind==='elf'||kind==='santa'||kind==='radio'||kind==='slot')needed.push(
        kind==='elf'?'elf':kind==='santa'?'santa':kind==='radio'?'radio':options.slot==='commentary'?'radio':'elf');
      if(kind==='roll')needed.push('rollWood','rollGutter');
      if(kind==='music'||options.slot==='music')needed.push('musicBed','musicLead');
      if(this.ctx)for(const key of needed)await this.loadReel(key);
      if(token!==this.previewSerial||this.scene!=='lab'||this.hidden)return;
      this.previewing=true;
      try{
        switch(kind){
          case 'roll':
            this.playThrow();
            this.loop('rollWood',{scope:'preview',vol:.42,delay:.16,stopAfter:1.25,rate:1.1,filter:2200});
            this.cue('gutterEntry',{vol:.65,delay:1.40,pan:.5});
            this.loop('rollGutter',{scope:'preview',vol:.34,delay:1.48,stopAfter:.83,pan:.55,filter:1250});
            this.cue('pit',{vol:.56,delay:2.30,pan:.50});break;
          case 'impact':
            this.playPinHit(true,-.35,.45);
            this.cue('hitSmall',{delay:.11,pan:.25,vol:.63});
            this.cue('hitBig',{delay:.19,pan:.45,vol:.68});
            this.cue('hitSmall',{delay:.32,pan:-.38,vol:.44});break;
          case 'elf':
            if(!this.speak(options.text,false,{priority:5,pinId:2}))this.playTaunt();
            break;
          case 'santa':
            this.playSantaReaction('cheer');this.speak(options.text,true,{priority:5,delay:.52});break;
          case 'radio':this.playSponsor(options.sponsor);break;
          case 'bear':
            this.playRoar(-.6);
            this.cue('bearStep',{delay:.24,vol:.45,pan:-.5});
            this.cue('bearStep',{delay:.56,vol:.45,pan:-.2});
            this.cue('chomp',{delay:1.10,vol:.75});
            this.cue('carry',{delay:1.22,vol:.48,pan:.2});
            this.cue('bearStep',{delay:1.64,vol:.44,pan:.55});break;
          case 'pranks':
            this.playMoon();
            if(options.mode!=='tame'){
              this.cue('belch',{delay:.68,vol:.71,pan:-.30});
              this.cue('raspberry',{delay:1.45,vol:.69,pan:.32});
              this.cue('gas',{delay:1.98,vol:.74});
            }break;
          case 'strike':this.playStrike();break;
          case 'music':this.stopMusic();this.startMusic();break;
          case 'slot':{
            const key=options.slot;
            if(key==='music'){this.stopMusic();this.startMusic();break;}
            if(key==='fart'&&options.mode==='tame')break;
            if(key!=='commentary'&&this.playCustom(key,.79))break;
            switch(key){
              case 'elfLaugh':this.playTaunt();break;
              case 'elfHit':this.playPinHit(true);break;
              case 'gutter':this.playGutter();break;
              case 'moon':this.playMoon();break;
              case 'fart':if(options.mode!=='tame')this.playFart();break;
              case 'santaGrunt':this.playThrow();break;
              case 'strike':this.playStrike();break;
              case 'commentary':this.playSponsor(options.sponsor);break;
            }
            break;
          }
        }
      }finally{this.previewing=false;this.notify();}
    }
  }

  window.NorthPoleAudio=Object.freeze({create:()=>new SoundDesk(),reelNames:REEL_ORDER.slice()});
})();
