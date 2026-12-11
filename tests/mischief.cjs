/* Rare real-position elf moves and the post-clearance bear sequence.
 * Run: node tests/mischief.cjs (built-in Node modules only).
 */
'use strict';
const assert=require('node:assert/strict');
const {makeHarness,shot,finish,standing,checkedCanvas}=require('./smoke.cjs');

function ready(practice=false,seed=5271) {
  const h=makeHarness(900,500,1,checkedCanvas,seed);
  h.click(practice?'btnSplashSandbox':'btnSplashPlay');
  return h;
}
function until(h,condition,limit=600,onStep=()=>{}) {
  for(let n=0;n<=limit;n++){
    const s=h.t.get();
    if(condition(s))return s;
    h.t.step();
    onStep(h.t.get());
  }
  assert.fail('fixed-step condition was not reached');
}
function assertRackClearance(t) {
  const pins=t.get().pins.filter(p=>p.standing&&!p.cleared&&!p.snatched);
  for(let i=0;i<pins.length;i++)for(let j=i+1;j<pins.length;j++){
    assert.ok(Math.hypot(pins[i].x-pins[j].x,pins[i].z-pins[j].z)>2*t.PIN_PHYSICS.pinRadius,
      'real moving footprints must never overlap the next standing elf');
  }
}

function testShuffle() {
  const h=ready(),t=h.t,c=t.CREW_TIMING,d=t.get().ElfDirector;
  const delay=d.shuffleWait;
  assert.ok(delay>=c.firstShuffle&&delay<c.firstShuffle+c.firstShuffleSpread);
  t.step(delay-1);assert.equal(d.move,null);
  h.click('menuBtn');t.step(240);assert.equal(d.shuffleWait,1);
  h.click('menuBtn');t.step();
  const m=d.move;assert.equal(m.kind,'shuffle');assert.equal(m.age,0);
  const pin=m.pin,home=pin.x,cooldown=d.shuffleWait;
  assert.ok(cooldown>=c.shuffleGap&&cooldown<c.shuffleGap+c.shuffleGapSpread);
  let maxOffset=0,stepping=false;
  for(let i=0;i<c.shuffle;i++){
    t.step();assertRackClearance(t);
    maxOffset=Math.max(maxOffset,Math.abs(pin.x-home));
    assert.ok(t.get().pins.filter(p=>Math.abs(p.x-p.homeX)>1e-8).length<=1);
    assert.equal(standing(t),10);assert.equal(t.get().rolls.length,0);
    if(pin.movePose&&Math.abs(pin.movePose.stride)>.1)stepping=true;
    if(i%17===0)h.draw();
  }
  assert.ok(stepping&&maxOffset>=c.shuffleRange*.95&&maxOffset<=c.shuffleRange+1e-8);
  assert.equal(pin.x,home);assert.equal(pin.movePose,null);assert.equal(d.move,null);
  t.step(c.shuffleGap+c.shuffleGapSpread+100);
  assert.equal(d.move,null,'even a very long aim must not repeatedly move the same rack');

  const p=ready(true),pt=p.t,pd=pt.get().ElfDirector;
  p.sandbox('shuffle');pt.step(25);
  const shifted=pd.move.pin,x=shifted.x,age=pd.move.age;
  assert.ok(Math.abs(x-shifted.homeX)>.10);
  // The approved rear prank pauses an in-progress shuffle without changing
  // its footprint or timing. Reduced motion draws the same actual position.
  p.sandbox('moon');pt.step(40);p.draw();
  assert.equal(pd.move.age,age);assert.equal(shifted.x,x);
  pt.step(80);assert.equal(pt.get().gameState,0);assert.equal(pd.move.age,age);
  p.motion.fire('change',{matches:true});p.draw();
  p.motion.fire('change',{matches:false});p.draw();
  shot(p,.41,0,0,.85);
  assert.equal(pd.move.kind,'landing');
  pt.step(9);assert.equal(pd.move,null);assert.equal(shifted.x,x,'release must not teleport an elf');
  finish(p,true);
  p.sandbox('rack');
  assert.ok(pt.get().pins.every(q=>q.x===q.homeX&&!q.movePose));
  console.log('PASS: sparse real shuffle, bounded clearance, paused moon, planted release, reduced motion, reset');
}

function testDodge() {
  // A naturally glancing ball hits the head elf when it stands still.
  const normal=ready(true);
  shot(normal,.41,0,0,.85);
  let s=until(normal,v=>v.ball.hitAnyPin);
  assert.equal(s.pins[0].knockedBy,'ball');
  finish(normal);

  const h=ready(true),t=h.t,d=t.get().ElfDirector,c=t.CREW_TIMING;
  h.sandbox('dodge');assert.equal(d.forceDodge,true);
  h.sandbox('dodge');assert.equal(d.forceDodge,false,'manual queue can be toggled off');
  h.sandbox('dodge');
  shot(h,.41,0,0,.85);
  s=until(h,v=>v.ElfDirector.move?.kind==='dodge');
  const m=s.ElfDirector.move,pin=m.pin;
  assert.equal(pin.id,0);assert.equal(m.side,-1);
  assert.ok(s.ball.z<6&&!s.ball.hitAnyPin);
  const initialX=pin.x;
  t.step(c.windup);assert.equal(pin.x,initialX,'wind-up telegraphs the dodge before the step');
  t.step(c.dodgeStep);assert.ok(Math.abs(pin.x-(initialX-c.dodgeRange))<1e-8);
  assertRackClearance(t);h.draw();
  s=until(h,v=>v.ball.hitAnyPin);
  assert.ok(pin.standing&&pin.knockedBy===null,'sidestep must physically avoid this glancing ball');
  assert.ok(s.pins.some(p=>p.knockedBy==='ball'));
  assert.ok(Math.abs(pin.x-pin.homeX-c.dodgeRange*m.side)<1e-8);
  finish(h,true);
  h.sandbox('rack');h.sandbox('dodge');
  shot(h,1.35,1,1,.85);
  until(h,v=>v.gameState===0,600,v=>assert.notEqual(v.ElfDirector.move?.kind,'dodge','gutter should never provoke a dodge'));
  assert.equal(standing(t),10);assert.equal(t.get().rollInFrame,1);
  d.dodgeWait=1;d.shuffleWait=0;
  h.sandbox('dodge');assert.equal(d.forceDodge,false,'no dodge queue on a second ball');
  t.step(900);assert.equal(d.move,null,'spare rack must stay planted even after waiting');
  shot(h,.18,0,0,.95);
  until(h,v=>v.gameState===0,600,v=>assert.notEqual(v.ElfDirector.move?.kind,'dodge'));

  // The automatic cadence is counted in first balls, independent of wall
  // time and old ambient gags. Explicit practice racks are only test setup.
  const g=ready(true),gd=g.t.get().ElfDirector,starts=[];
  for(let i=1;i<=28;i++){
    if(i>1)g.sandbox('rack');
    shot(g,.41,0,0,.85);
    let seen=false;
    until(g,v=>v.gameState===0,600,v=>{
      if(v.ElfDirector.move?.kind==='dodge'&&!seen){
        starts.push(i);seen=true;
      }
    });
  }
  assert.ok(starts.length>=3&&starts.length<=5);
  assert.ok(starts[0]>=c.dodgeGap&&starts[0]<c.dodgeGap+c.dodgeGapSpread);
  for(let i=1;i<starts.length;i++){
    const diff=starts[i]-starts[i-1];
    assert.ok(diff>=c.dodgeGap&&diff<c.dodgeGap+c.dodgeGapSpread);
  }
  console.log('PASS: physical near-miss dodge, readable wind-up, no gutters/spare dodges; 28 first balls: '+starts.join(', '));
}

function checkBearBeginning(h) {
  const s=until(h,v=>v.gameState===9);
  const b=s.ComedyDirector.bearEvent;
  assert.ok(b);assert.equal(b.elapsed,0);assert.equal(b.phase,'approach');assert.equal(b.grabbed,false);
  assert.equal(s.pinsetter.active,false);assert.equal(s.ball.active,false);
  assert.equal(standing(h.t),0);
  const victim=s.pins.find(p=>p.id===b.targetPinId);
  assert.ok(victim&&!victim.standing&&!victim.cleared&&!victim.snatched);
  assert.equal(h.nodes.get('actionBtn').disabled,true);
  return {s,b,victim};
}
function testBearStrike() {
  const h=ready(),t=h.t;
  // The cleanup bear is safe even when other gross-out effects are off.
  t.get().gameSettings.gore='off';t.get().gameSettings.crudeness='tame';
  shot(h,.18,0,0,.95);
  const {s,b,victim}=checkBearBeginning(h),rack=s.pins;
  assert.deepEqual(Array.from(s.rolls),[10]);assert.equal(s.matchStats.strikes,1);
  t.step(b.approach-1);assert.equal(b.phase,'approach');assert.equal(victim.snatched,false);h.draw();
  t.step();assert.equal(b.phase,'lift');assert.equal(b.liftProgress,0);
  assert.ok(b.grabbed&&victim.snatched);
  assert.equal(rack.filter(p=>p.snatched).length,1);assert.equal(s.matchStats.bearSnatches,1);
  t.step(12);h.draw();const elapsed=b.elapsed;
  h.click('menuBtn');t.step(200);assert.equal(b.elapsed,elapsed);h.click('menuBtn');
  h.document.hidden=true;t.step(160);assert.equal(b.elapsed,elapsed);h.document.hidden=false;
  h.resize(390,647,2);h.draw();h.motion.fire('change',{matches:true});h.draw();
  h.resize(844,242,2);h.draw();
  h.window.fire('keydown',{code:'ArrowRight'});assert.equal(t.get().holdDir,0);
  t.step(b.total-b.elapsed-1);
  assert.equal(b.phase,'exit');assert.equal(b.liftProgress,1);
  assert.equal(t.get().pinsetter.active,false);assert.equal(t.get().pins,rack);
  h.draw();t.step();
  assert.equal(t.get().ComedyDirector.bearEvent,null);
  assert.ok(victim.snatched&&victim.cleared);
  assert.equal(t.get().gameState,6);assert.equal(t.get().pinsetter.timer,0);
  assert.deepEqual(Array.from(t.get().rolls),[10]);assert.equal(t.get().matchStats.bearSnatches,1);
  finish(h,true);assert.equal(standing(t),10);assert.equal(t.get().frameIndex,1);
  console.log('PASS: strike scored once, real fallen elf picked up, exit before rack service, pause/resume, Gentle mode, layouts');
}

function testBearSpareAndFinal() {
  const h=ready(),t=h.t;
  shot(h,.18,0,0,.25);
  until(h,v=>v.gameState===0,600,v=>assert.equal(v.ComedyDirector.bearEvent,null));
  assert.deepEqual(Array.from(t.get().rolls),[9]);assert.equal(standing(t),1);
  const survivor=t.get().pins.find(p=>p.standing&&!p.cleared);
  t.step(700);assert.equal(t.get().ComedyDirector.bearEvent,null);
  shot(h,survivor.x,0,0,.65);
  const {b,victim}=checkBearBeginning(h);
  assert.equal(victim.id,survivor.id,'a spare picks up the remaining actual fallen elf, not an already swept pin');
  assert.deepEqual(Array.from(t.get().rolls),[9,1]);
  t.step(b.total);finish(h);
  assert.equal(t.get().matchStats.spares,1);assert.equal(t.get().matchStats.bearSnatches,1);assert.equal(standing(t),10);

  const final=ready(),ft=final.t;
  // Nine open frames; disable the rare dodge only for this deterministic
  // tenth-frame continuation fixture, so it can exercise the last strike.
  ft.get().ElfDirector.dodgeWait=999;
  for(let n=0;n<18;n++){shot(final,1.35,1,1,.9);finish(final);}
  assert.equal(ft.get().frameIndex,9);assert.equal(ft.get().matchStats.bearSnatches,0);
  for(let n=0;n<2;n++){shot(final,.18,0,0,.95);finish(final);}
  shot(final,.18,0,0,.95);
  const last=checkBearBeginning(final);
  assert.equal(last.b.next.kind,'gameover');
  assert.equal(ft.get().pendingScoreSave,null);
  assert.equal(final.nodes.get('lbModal').classList.contains('open'),false);
  ft.step(last.b.total-1);assert.equal(ft.get().gameState,9);
  ft.step();
  assert.equal(ft.get().gameState,7);assert.equal(ft.get().pendingScoreSave,30);
  assert.equal(ft.get().matchStats.bearSnatches,3);
  assert.equal(final.nodes.get('lbModal').classList.contains('open'),true);
  console.log('PASS: no bear on a partial rack; spare and final bonus clearances wait for pickup');
}

function testBearDemo() {
  const h=ready(true),t=h.t,n=t.BEAR_TIMING;
  h.sandbox('bear');assert.ok(t.get().practiceBearDemo);
  assert.equal(standing(t),0);
  assert.equal(t.get().ComedyDirector.bearEvent,null);
  t.step(n.demoSettle-1);h.draw();assert.equal(t.get().ComedyDirector.bearEvent,null);
  t.step();
  const {b}=checkBearBeginning(h);
  t.step(b.approach+9);
  h.sandbox('rack');h.sandbox('rack');
  assert.equal(t.get().ComedyDirector.bearEvent,b);assert.equal(b.next.kind,'practice-reset');
  t.step(b.total-b.elapsed);assert.equal(standing(t),10);assert.equal(t.get().gameState,0);
  assert.equal(t.get().rolls.length,0);assert.equal(t.get().matchStats.bearSnatches,1);
  // Explicit Restart cancels the pending continuation instead of letting an
  // old bear later steal from the new rack.
  h.sandbox('bear');t.step(n.demoSettle+n.approach+8);
  assert.equal(t.get().ComedyDirector.bearEvent.grabbed,true);
  h.click('menuBtn');h.click('btnNew');
  assert.equal(t.get().ComedyDirector.bearEvent,null);assert.equal(standing(t),10);
  const fresh=t.get().pins;t.step(240);
  assert.equal(t.get().pins,fresh);assert.equal(t.get().gameState,0);assert.equal(t.get().rolls.length,0);
  console.log('PASS: staged no-score practice demo, queued rack, clean cancellation on restart');
}

testShuffle();
testDodge();
testBearStrike();
testBearSpareAndFinal();
testBearDemo();
