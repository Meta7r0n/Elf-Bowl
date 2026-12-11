/* Santa's rare reactions, the fictional ad catalogue, and menu state/UX.
 * Run: node tests/clubhouse.cjs (built-in Node modules only).
 */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {makeHarness,shot,finish,standing,checkedCanvas}=require('./smoke.cjs');
function ready(practice=false,seed=5271){
  const h=makeHarness(900,500,1,checkedCanvas,seed);
  h.click(practice?'btnSplashSandbox':'btnSplashPlay');
  return h;
}
function changeMode(h,value){
  h.click('menuBtn');h.click('btnPauseSettings');
  h.option('crudenessGroup',value);
  h.click('closeSettingsBtn');h.click('btnResume');
}
function testSanta(){
  const h=ready(true),t=h.t,d=t.get().SantaDirector;
  const kinds=['frustrated','retort','cheer','moon','close'];
  for(const kind of kinds){
    h.sandbox('santa');
    const r=d.reaction;assert.ok(r.demo&&r.kind===kind&&r.text);
    const before=t.get().tick;
    t.step(25);h.draw();assert.equal(r.elapsed,25);
    h.click('menuBtn');t.step(70);assert.equal(r.elapsed,25);assert.equal(t.get().tick,before+25);
    h.click('btnResume');t.step(r.total-r.elapsed);assert.equal(d.reaction,null);
    assert.equal(standing(t),10);assert.equal(t.get().rolls.length,0);
  }
  h.sandbox('santa');t.step(12);changeMode(h,'tame');assert.equal(d.reaction,null);
  h.sandbox('santa');assert.equal(d.reaction.mode,'tame');
  assert.ok(!/damn|ass|crap|hell|beer|balls/i.test(d.reaction.text));
  h.motion.fire('change',{matches:true});t.step(15);h.draw();
  h.click('actionBtn');assert.equal(d.reaction,null);assert.equal(t.get().gameState,1);
  h.click('menuBtn');h.click('btnNew');assert.equal(d.reaction,null);

  // Full real matches: only a handful of Santa reactions, regardless of
  // how many elf gags, strikes or gutters occur.
  for(const seed of [5271,2017,7393]){
    const sim=ready(false,seed),st=sim.t,sd=st.get().SantaDirector,c=st.SANTA_TIMING,seen=new Set(),starts=[];
    for(let i=0;i<20;i++){
      shot(sim,1.35,1,1,.9);
      for(let n=0;![0,7].includes(st.get().gameState)&&n<600;n++){
        st.step();
        if(sd.reaction&&!seen.has(sd.reaction)){seen.add(sd.reaction);starts.push(sd.rollsSeen);}
      }
    }
    assert.equal(st.get().gameState,7);assert.equal(sd.rollsSeen,20);
    assert.equal(sim.storage.get('elf_bowling_best_v1'),'0','completed matches update best even without a named record');
    assert.ok(starts.length>=3&&starts.length<=5);
    assert.ok(starts[0]>=c.first&&starts[0]<c.first+c.firstSpread);
    for(let i=1;i<starts.length;i++)assert.ok(starts[i]-starts[i-1]>=c.gap&&starts[i]-starts[i-1]<c.gap+c.gapSpread);
    assert.ok(st.get().rolls.every(n=>n===0));
  }
  // A genuine strike uses the celebratory pose while the bear takes its elf.
  const strike=ready(),s=strike.t;s.get().SantaDirector.waitRolls=1;
  shot(strike,.18,0,0,.95);
  for(let n=0;s.get().gameState!==9&&n<600;n++)s.step();
  assert.equal(s.get().rolls[0],10);assert.equal(s.get().SantaDirector.reaction.kind,'cheer');
  assert.ok(s.get().ComedyDirector.bearEvent);s.step(24);strike.draw();finish(strike);
  console.log('PASS: rare Santa cadence, outcome-specific reactions, five poses, pause/resume, Gentle mode, no score/position change');
}

function testSponsors(){
  const h=makeHarness(900,500),t=h.t,n=h.nodes,cat=h.window.NorthPoleLodge;
  assert.ok(cat.sponsors.length>=12);assert.equal(new Set(cat.sponsors.map(ad=>ad.name)).size,cat.sponsors.length);
  assert.equal(n.get('sponsorName').textContent,cat.at(0,'classic').name);
  const seen=new Set();
  for(let i=0;i<cat.available('classic').length;i++){
    seen.add(n.get('sponsorName').textContent);h.click('btnNextSponsor');
  }
  assert.equal(seen.size,cat.available('classic').length);
  assert.equal(n.get('sponsorName').textContent,cat.at(0,'classic').name);
  h.click('btnSplashSandbox');
  changeMode(h,'uncensored');
  const director=t.get().SponsorDirector;
  director.flybyCursor=cat.sponsors.length-1;
  h.sandbox('sponsor');
  let e=t.get().ComedyDirector.skyEvent;
  assert.equal(e.type,'rudolph');assert.equal(e.sponsor.level,2);assert.equal(e.banner,e.sponsor.banner);
  const x=e.x;t.step(140);assert.ok(e.x>x);h.draw();
  changeMode(h,'tame');
  e=t.get().ComedyDirector.skyEvent;
  assert.equal(e.sponsor.level,0);assert.ok(cat.available('tame').includes(e.sponsor));
  t.step(660);assert.notEqual(t.get().ComedyDirector.skyEvent,e,'banner must leave the viewport fully');
  assert.equal(standing(t),10);assert.equal(t.get().rolls.length,0);
  console.log('PASS: fictional sponsor rotation and filtering, real Rudolph flyby, no rack or score side effects');
}

function testMenus(){
  const h=makeHarness(390,647,2),t=h.t,n=h.nodes;
  assert.equal(t.get().sessionStarted,false);
  assert.equal(n.get('gameShell').inert,true);
  assert.equal(n.get('splashPlayTitle').textContent,'Play match');
  assert.equal(n.get('lobbyBest').textContent,'—');
  h.click('btnSplashSettings');assert.ok(n.get('settingsModal').classList.contains('open'));
  h.option('crudenessGroup','uncensored');
  assert.equal(t.get().gameSettings.crudeness,'uncensored');
  assert.equal(JSON.parse(h.storage.get('elf_bowling_opts_v1')).crudeness,'uncensored');
  h.click('closeSettingsBtn');
  assert.equal(t.get().inputBlocked,true);assert.equal(n.get('splashOverlay').classList.contains('hidden'),false);
  h.click('btnSplashPlay');assert.equal(t.get().sessionStarted,true);
  assert.equal(n.get('gameShell').inert,false);
  h.click('actionBtn');t.step(11);
  const aim=t.get().aimVal,tick=t.get().tick;
  h.click('menuBtn');
  assert.equal(n.get('gameShell').inert,true);assert.equal(n.get('pauseFrame').textContent,'FRAME 01 / 10');
  assert.equal(t.get().inputBlocked,true);
  for(const [btn,modal,close] of [['btnPauseSettings','settingsModal','closeSettingsBtn'],['btnHelp','helpModal','closeHelpBtn'],['btnScores','lbModal','closeLbBtn'],['btnWav','wavModal','closeWavBtn']]){
    h.click(btn);assert.ok(n.get(modal).classList.contains('open'));
    assert.equal(n.get('menuDrawer').inert,true);
    t.step(35);assert.equal(t.get().tick,tick);
    h.click(close);assert.ok(n.get('menuDrawer').classList.contains('open'));
    assert.equal(n.get('menuDrawer').inert,false);assert.equal(t.get().inputBlocked,true);
  }
  h.click('btnResume');assert.equal(t.get().gameState,1);assert.equal(t.get().aimVal,aim);
  assert.equal(t.get().inputBlocked,false);
  h.window.fire('keydown',{code:'Escape'});assert.ok(n.get('menuDrawer').classList.contains('open'));
  h.click('btnMainMenu');
  assert.equal(n.get('splashPlayTitle').textContent,'Resume match');
  assert.ok(n.get('splashPlayDetail').textContent.includes('Frame 1/10'));
  t.step(150);assert.equal(t.get().tick,tick);
  h.click('btnSplashPlay');assert.equal(t.get().gameState,1);assert.equal(t.get().aimVal,aim);
  h.click('menuBtn');h.click('btnMainMenu');h.click('btnSplashSandbox');
  assert.equal(t.get().gameMode,'sandbox');assert.equal(t.get().gameState,0);
  assert.ok(n.get('sandboxBar').classList.contains('visible'));
  h.storage.set('elf_bowling_lb_v1',JSON.stringify([{name:'House',score:200},{name:'Nick',score:123,isMe:true}]));
  h.click('menuBtn');h.click('btnMainMenu');
  assert.equal(n.get('splashPracticeTitle').textContent,'Resume practice');
  assert.equal(n.get('lobbyBest').textContent,'123','personal best excludes fictional house scores');
  h.click('btnSplashSandbox');assert.equal(t.get().inputBlocked,false);
  h.resize(844,242,1);h.draw();
  const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
  assert.ok(html.indexOf('lodge.js?v=')<html.indexOf('graphics.js?v=')&&html.indexOf('graphics.js?v=')<html.indexOf('game.js?v='));
  assert.ok(fs.statSync(path.resolve(__dirname,'../assets/lodge-keyart.webp')).size<300000);
  console.log('PASS: clubhouse, personal best, preserved match, dedicated settings, pause panel and submenu return, responsive canvas');
}

testSanta();
testSponsors();
testMenus();
