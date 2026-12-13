/* Crude gesture cadence, outcome gags, filtering and exact mouth grip.
 * Run: node tests/banter.cjs (no dependencies).
 */
'use strict';
const assert=require('node:assert/strict');
const {makeHarness,shot,finish,standing,checkedCanvas}=require('./smoke.cjs');
const isBird=k=>k==='bird'||k==='double-bird';
const crew=t=>t.get().pins.filter(p=>p.gesture);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`expected ${a} ≈ ${b}`);

function ready(practice=false,seed=5271,mode='classic'){
  const h=makeHarness(900,500,1,checkedCanvas,seed);
  h.click(practice?'btnSplashSandbox':'btnSplashPlay');
  h.t.get().gameSettings.crudeness=mode;
  h.t.get().BanterDirector.modeChanged();
  return h;
}
function mode(h,value){
  h.click('menuBtn');h.click('btnMainMenu');
  h.click('btnSplashSettings');
  h.option('crudenessGroup',value);
  h.click('closeSettingsBtn');
  h.click(h.t.get().gameMode==='sandbox'?'btnSplashSandbox':'btnSplashPlay');
}
function pose(t,p){
  const {gameSettings,reducedMotion,pinsetter}=t.get();
  return t.artGeometry.rudePose(p,{crudeness:gameSettings.crudeness,reducedMotion,pinsetter},null,p.movePose);
}
function testManual(){
  const h=ready(true),t=h.t,n=t.BANTER_TIMING;
  const homes=t.get().pins.map(p=>[p.x,p.z]);
  for(const kind of ['bird','double-bird','belch']){
    h.sandbox(kind);assert.equal(crew(t).length,1);
    const p=crew(t)[0],g=p.gesture;
    assert.equal(p.id,0);assert.equal(g.kind,kind);assert.equal(g.ticks,n[kind]);
    assert.ok(t.get().activeTaunt.crude);t.step(12);h.draw();
    near(pose(t,p).amount,1);
    t.step(14);
    h.motion.fire('change',{matches:true});assert.equal(pose(t,p).wag,0);h.draw();
    h.motion.fire('change',{matches:false});
    const left=g.ticks;
    h.click('menuBtn');t.step(240);h.click('menuBtn');
    h.document.hidden=true;t.step(180);h.document.hidden=false;
    assert.equal(g.ticks,left);
    t.step(left);assert.equal(crew(t).length,0);
    assert.ok(t.get().pins.every((q,i)=>q.x===homes[i][0]&&q.z===homes[i][1]));
  }
  // The additional automated raspberry and gas poses are visual-only.
  for(const kind of ['raspberry','gas']){
    assert.ok(t.get().BanterDirector.start(kind,'demo'));
    t.step(13);h.draw();assert.equal(crew(t)[0].gesture.kind,kind);
  }
  h.sandbox('double-bird');t.step(16);
  mode(h,'tame');
  assert.equal(crew(t).length,0);assert.ok(!t.get().activeTaunt?.crude);
  assert.equal(JSON.parse(h.storage.get('elf_bowling_opts_v1')).crudeness,'tame');
  for(const k of ['bird','double-bird','belch','fart'])h.sandbox(k);
  assert.equal(crew(t).length,0);assert.ok(t.get().pins.every(p=>!['fart','barf','bird'].includes(p.gag)));
  t.step(900);assert.equal(crew(t).length,0);h.draw();
  mode(h,'uncensored');
  h.sandbox('double-bird');
  assert.equal(crew(t).length,1);assert.ok(t.get().activeTaunt.crude);
  // Pranks retain their original dedicated hold and exclude competing hands.
  h.sandbox('moon');assert.equal(crew(t).length,0);
  assert.equal(t.get().moonSequence.total,120);
  t.step(12);h.draw();assert.equal(t.get().moonSequence.phase,'hold');
  t.step(108);assert.equal(t.get().moonSequence,null);
  h.sandbox('rack');assert.equal(crew(t).length,0);
  assert.equal(standing(t),10);assert.equal(t.get().rolls.length,0);
  console.log('PASS: single/double middle-finger poses, burp/raspberry/gas, pause, exact positions, actual Gentle/Wild option, moon and reset');
}

function testCadenceAndResults(){
  const seeds=[643,1286,1929,2572,3215,3858,4501,5144];
  const stats={};
  for(const setting of ['classic','uncensored','tame']){
    let total=0,birds=0;
    for(const seed of seeds){
      const h=ready(true,seed,setting),t=h.t,cfg=t.BANTER_LEVELS[setting],seen=new Set();
      let last=-1000;
      for(let i=0;i<1800;i++){
        t.step();const active=crew(t);assert.ok(active.length<=1);
        if(active.length&&!seen.has(active[0].gesture)){
          const g=active[0].gesture;
          seen.add(g);total++;if(isBird(g.kind))birds++;
          if(cfg)assert.ok(i-last>=cfg.gap,'idle gestures must respect the minimum gap');
          last=i;
        }
      }
    }
    stats[setting]={total,birds};
  }
  assert.ok(stats.classic.total>=seeds.length*4&&stats.classic.birds>=seeds.length*3);
  assert.ok(stats.uncensored.total>stats.classic.total&&stats.uncensored.birds>stats.classic.birds);
  assert.equal(stats.tame.total,0);
  const f=n=>(n/seeds.length).toFixed(2);
  console.log('PASS: 30-s idle fixture, average '+f(stats.classic.birds)+' Mischief / '+f(stats.uncensored.birds)+' Wild bird gestures; Gentle zero');

  // A first gutter gives a very readable middle finger, before the score
  // service; consecutive gutters retain the approved mooning sequence.
  for(const setting of ['classic','uncensored','tame']){
    const h=ready(false,5271,setting),t=h.t;
    for(let r=0;r<2;r++){
      shot(h,1.35,1,1,.9);
      let shown=0,early=false,moon=false;
      for(let n=0;![0,7].includes(t.get().gameState)&&n<600;n++){
        t.step();
        const s=t.get(),p=crew(t).find(q=>q.gesture.context==='miss');
        if(p){
          assert.ok(isBird(p.gesture.kind));
          if(pose(t,p)?.amount>.75)shown++;
          if(s.rolls.length===r)early=true;
        }
        if(s.moonSequence){
          moon=true;assert.equal(crew(t).length,0);
        }
      }
      if(r===0&&setting!=='tame')assert.ok(early&&shown>=50,'first gutter needs a visible pre-sweep bird beat');
      else assert.equal(shown,0);
      assert.equal(moon,r===1);
    }
    assert.deepEqual(Array.from(t.get().rolls),[0,0]);
  }
  // Real center shots leave two elves; verify actual result taunts rather
  // than only the manual toy-box functions.
  const result={};
  for(const setting of ['classic','uncensored','tame']){
    let reacted=0,birds=0;
    for(let i=1;i<=24;i++){
      const h=ready(false,i*643,setting),t=h.t;
      shot(h,0,0,0,.95);let kind=null;
      for(let n=0;![0,7].includes(t.get().gameState)&&n<600;n++){
        t.step();const p=crew(t).find(q=>q.gesture.context==='survivor');
        if(p)kind=p.gesture.kind;
      }
      assert.equal(t.get().rolls[0],8);
      if(kind){reacted++;if(isBird(kind))birds++;}
    }
    result[setting]={reacted,birds};
  }
  assert.ok(result.classic.reacted>=12&&result.classic.birds>=10);
  assert.ok(result.uncensored.reacted>=18&&result.uncensored.birds>=14);
  assert.equal(result.tame.reacted,0);
  console.log('PASS: first-gutter bird, second-gutter moon, real partial results: '+result.classic.reacted+'/24 Mischief, '+result.uncensored.reacted+'/24 Wild, no Gentle rude reactions');
}

function testHeldReactions(){
  const h=ready(false),t=h.t,n=t.MISFIRE_TIMING;
  shot(h,.60,0,0,.95);
  for(let i=0;!t.get().rolls.length&&i<480;i++)t.step();
  let s=t.get(),seq=s.gagSequence;
  assert.equal(s.rolls[0],7);
  assert.equal(seq.kind,'misfire');assert.equal(seq.total,144);
  assert.equal(seq.next.kind,'rack');assert.equal(s.pinsetter.active,false);
  assert.deepEqual(Array.from(seq.crew,p=>p.gag),['fart',null,null]);
  const rack=s.pins,positions=JSON.stringify(rack.map(p=>[p.x,p.y,p.z]));
  t.step(n.starts[1]-1);
  assert.equal(seq.crew[1].gag,null);
  t.step();assert.equal(seq.crew[1].gag,'barf');
  t.step(n.starts[2]-n.starts[1]-1);assert.equal(seq.crew[2].gag,null);
  t.step();assert.equal(seq.crew[2].gag,'barf');h.draw();
  assert.equal(t.get().activeTaunt,null);
  t.step(n.captionAt-n.starts[2]);
  assert.equal(t.get().activeTaunt.text,'Who cut the cheese?');
  assert.equal(t.get().rolls.length,1);
  h.click('menuBtn');t.step(120);
  assert.equal(seq.elapsed,n.captionAt);
  h.click('btnResume');h.document.hidden=true;t.step(60);h.document.hidden=false;
  assert.equal(seq.elapsed,n.captionAt);
  t.step(seq.total-seq.elapsed-1);h.draw();
  assert.equal(t.get().pinsetter.active,false);assert.equal(t.get().pins,rack);
  assert.equal(JSON.stringify(rack.map(p=>[p.x,p.y,p.z])),positions);
  t.step();
  assert.equal(t.get().gagSequence,null);assert.equal(t.get().pinsetter.timer,0);
  assert.deepEqual(Array.from(t.get().rolls),[7]);
  assert.ok(seq.crew.every(p=>p.gag===null));
  finish(h);assert.equal(standing(t),3);

  const final=ready();
  for(let i=0;i<19;i++){shot(final,1.35,1,1,.9);finish(final);}
  shot(final,.60,0,0,.95);
  for(let i=0;final.t.get().rolls.length<20&&i<480;i++)final.t.step();
  const last=final.t.get().gagSequence;
  assert.equal(last.kind,'misfire');assert.equal(last.next.kind,'gameover');
  final.t.step(last.total-1);assert.ok(!final.nodes.get('lbModal').classList.contains('open'));
  final.t.step();assert.ok(final.nodes.get('lbModal').classList.contains('open'));
  assert.equal(final.t.get().rolls.length,20);assert.equal(final.t.get().pendingScoreSave,7);

  const practice=ready(true),pt=practice.t;
  practice.sandbox('sponsor');pt.step(180);
  const rudolph=pt.get().ComedyDirector.skyEvent,flightAge=rudolph.t;
  practice.click('actionBtn');pt.setShot(.24,-.21,.36,.74);
  practice.sandbox('fart');const preview=pt.get().gagSequence,parked=pt.get();
  pt.step(40);assert.equal(rudolph.t,flightAge+40,'the sky toy continues through the reaction');
  assert.equal(pt.get().rolls.length,0);
  pt.step(preview.total-40);assert.equal(pt.get().gameState,1);
  for(const key of ['santaX','aimVal','spinVal','powerVal'])assert.equal(pt.get()[key],parked[key]);
  practice.sandbox('fart');pt.step(24);
  const pending=pt.get().gagSequence,prevRack=pt.get().pins;
  practice.sandbox('rack');practice.sandbox('rack');
  assert.equal(pending.next.kind,'practice-reset');
  pt.step(pending.total-25);assert.equal(pt.get().pins,prevRack);
  pt.step();assert.notEqual(pt.get().pins,prevRack);assert.equal(standing(pt),10);
  assert.equal(pt.get().gagSequence,null);assert.equal(pt.get().rolls.length,0);

  practice.sandbox('belch');pt.step(14);
  const belch=crew(pt)[0].gesture;
  practice.sandbox('rack');assert.equal(pt.get().gagSequence.total,belch.ticks);
  const waitingRack=pt.get().pins;
  pt.step(belch.ticks-1);assert.equal(pt.get().pins,waitingRack);
  pt.step();assert.notEqual(pt.get().pins,waitingRack);
  practice.sandbox('fart');pt.step(30);mode(practice,'tame');pt.step();
  assert.equal(pt.get().gagSequence,null);
  assert.ok(pt.get().pins.every(p=>p.gag!=='fart'&&p.gag!=='barf'));
  assert.ok(!pt.get().activeTaunt?.crude);

  const lane=ready(false,5271,'tame'),lt=lane.t;
  lt.get().ComedyDirector.spawnLaneEvent('reindeer');
  const deer=lt.get().ComedyDirector.laneEvent;
  shot(lane,1.35*deer.side,deer.side,deer.side,.9);
  for(let i=0;!lt.get().rolls.length&&i<480;i++)lt.step();
  const impact=lt.get().gagSequence;
  assert.ok(deer.knockedOut);assert.equal(impact.kind,'lane-impact');
  assert.equal(deer.t+impact.total,lt.LANE_REACTION_TICKS);
  lt.step(impact.total-1);assert.equal(lt.get().pinsetter.active,false);
  lt.step();assert.equal(lt.get().pinsetter.timer,0);
  assert.deepEqual(Array.from(lt.get().rolls),[0]);
  console.log('PASS: staged seven-pin misfire, pause and final score, Practice queue and Gentle filtering, background motion and lane impacts');
}

function testMouthGrip(){
  for(const offset of [-.18,.18]){
    const h=ready(),t=h.t;
    shot(h,offset,0,0,.95);
    for(let i=0;t.get().gameState!==9&&i<600;i++)t.step();
    const s=t.get(),b=s.ComedyDirector.bearEvent;
    assert.ok(b);assert.equal(standing(t),0);assert.equal(crew(t).length,0);
    const victim=s.pins.find(p=>p.id===b.targetPinId);
    assert.equal(b.dir,victim.fallSide,'the bear approaches the same orientation as its fallen prey');
    assert.equal(s.rolls[0],10);
    const g=t.artGeometry,project=h.window.NorthPoleGraphics.projectToVP;
    const rest={x:250,y:170,s:70,tilt:victim.fallSide*Math.PI*.47};
    t.step(b.approach);
    const atGrip=g.polarBearPose(b,{reducedMotion:false});
    assert.ok(atGrip.reach>.99&&atGrip.biteY>-.20,'head lowers its mouth near the deck');
    const first=g.bearCargoPose(b,project(b.x,0,b.z,s.vpPin),atGrip);
    const same=g.jawCarryPose(rest,first);
    near(same.x,rest.x);near(same.y,rest.y);near(same.tilt,rest.tilt);
    assert.ok(victim.snatched);assert.equal(s.pins.filter(p=>p.snatched).length,1);
    for(let i=0;i<b.lift+b.exit-1;i++){
      t.step();
      const state=t.get(),p=g.polarBearPose(b,state);
      for(const vp of [state.vpPin,state.vpAlley]){
        const carry=g.bearCargoPose(b,project(b.x,0,b.z,vp),p),q=g.jawCarryPose(rest,carry);
        if(carry.attach===1){
          near(q.x+Math.sin(q.tilt)*carry.grip*q.s,carry.jawX);
          near(q.y-Math.cos(q.tilt)*carry.grip*q.s,carry.jawY);
        }
        assert.ok(Math.abs(q.tilt-rest.tilt)<.25,'no flip/teleport during lift');
      }
      assert.equal(state.rolls.length,1);assert.equal(state.pinsetter.active,false);
      if(b.phase==='exit'){
        assert.ok(p.biteY<-.50,'carried elf is raised into the actual jaws');
        assert.ok(b.z<=b.pickupZ);
      }
      if(i%13===0)h.draw();
    }
    t.step();assert.equal(t.get().gameState,6);
    assert.ok(victim.cleared&&victim.snatched);
    finish(h);assert.equal(t.get().matchStats.bearSnatches,1);assert.equal(standing(t),10);
  }
  console.log('PASS: both polar bear directions, lowered head, short alignment, exact mouth anchoring in both cameras, no rotation flip, one scored pickup');
}

testManual();
testCadenceAndResults();
testHeldReactions();
testMouthGrip();
