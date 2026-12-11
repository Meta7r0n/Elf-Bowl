/* Fixed-step gameplay balance regression. No browser or dependencies needed.
 * Run: node tests/physics-balance.cjs
 * All shots go through the running game's throw, contact and score pipeline.
 */
'use strict';
const assert=require('node:assert/strict');
const {makeHarness,shot,finish,standing,checkedCanvas}=require('./smoke.cjs');

function ready(seed=5271) {
  const h=makeHarness(800,480,1,checkedCanvas,seed);
  h.click('btnSplashPlay');
  return h;
}
function rackPair(h,sourceFields,targetFields) {
  h.t.resetRack();
  const [moving,target,...away]=h.t.get().pins;
  away.forEach(p=>{p.cleared=true;});
  Object.assign(moving,{standing:false,x:0,z:17,y:0,vx:0,vz:0,vy:0},sourceFields);
  Object.assign(target,{x:0,z:17.5},targetFields);
  return [moving,target];
}
function energy(p) {return p.vx*p.vx+p.vz*p.vz;}

function testContacts() {
  const h=ready(),t=h.t,c=t.PIN_PHYSICS;
  const radius=2*c.pinRadius;
  const atOrigin={x:0,z:0};
  // A full-speed body crosses the footprint in one step: detect the entry,
  // not just the endpoint. A parallel near miss and an exiting overlap do not hit.
  assert.ok(Math.abs(t.contactFraction(-1,0,2,0,atOrigin,radius)-(1-radius)/2)<1e-9);
  assert.equal(t.contactFraction(-1,radius+.01,2,0,atOrigin,radius),null);
  assert.equal(t.contactFraction(-radius*.5,0,-1,0,atOrigin,radius),null);
  assert.equal(t.contactFraction(-radius*.5,0,1,0,atOrigin,radius),0);

  let [moving,target]=rackPair(h,{vz:.05},{z:17+radius+.10});
  t.advanceFallenPin(moving);
  assert.equal(target.standing,true,'proximity alone must not topple a standing elf');
  assert.equal(target.rockTicks,0,'a near miss must not be called a contact');

  [moving,target]=rackPair(h,{vz:-.16},{z:17+radius*.75});
  t.advanceFallenPin(moving);
  assert.ok(target.standing,'a separating overlap must not topple another elf');

  [moving,target]=rackPair(h,{vz:.05},{z:17+radius+.01});
  t.advanceFallenPin(moving);
  assert.ok(target.standing&&target.rockTicks>0,'a real but weak tap should wobble, not score');
  assert.equal(energy(target),0);
  assert.ok(energy(moving)<=.05**2);
  h.draw();h.motion.fire('change',{matches:true});h.draw();

  [moving,target]=rackPair(h,{vz:.45},{z:17+radius+.06});
  const initial=energy(moving),plantedZ=target.z;
  t.advanceFallenPin(moving);
  assert.equal(target.standing,false,'a firm physical contact should carry');
  assert.equal(target.knockedBy,'domino');
  assert.ok(energy(moving)+energy(target)<=initial+1e-9,'a domino must not create free planar kinetic energy');
  assert.equal(target.z,plantedZ,'the new fallen pin has not traveled yet');
  assert.equal(target.fallAge,0);
  assert.ok(target.vz>0&&moving.vz<.45);

  // A ball hitting the body transfers energy; touching the very edge does not
  // automatically score a pin. These use the same contact solver as live shots.
  function ballPair(offset) {
    const [,pin]=rackPair(h,{cleared:true},{z:17});
    const b=t.get().ball;
    Object.assign(b,{x:offset,z:16.45,vx:0,vz:.60,inGutter:false,hitAnyPin:false});
    t.resolveBallContacts(b.x,b.z);
    return [b,pin];
  }
  let [ball,pin]=ballPair(c.ballRadius+c.pinRadius-.002);
  assert.ok(pin.standing&&pin.rockTicks>0&&ball.hitAnyPin,'grazing ball should not automatically knock a pin down');
  [ball,pin]=ballPair(0);
  assert.equal(pin.knockedBy,'ball');
  assert.equal(pin.standing,false);
  assert.ok(ball.vz<.60&&ball.vz>0,'ball must lose momentum on impact');
  assert.ok(c.ballMass*energy(ball)+energy(pin)<=c.ballMass*.60**2+1e-9);
  t.resetRack();
  assert.ok(t.get().pins.every(p=>p.standing&&p.rockTicks===0&&p.knockedBy===null));

  // The main update takes a snapshot of fallen pins. Newly knocked elves
  // cannot teleport through a second neighbor in an array-ordered cascade.
  const chain=ready();
  shot(chain,0,0,0,.95);chain.t.step(20);
  const [a,b,d,...others]=chain.t.get().pins;
  others.forEach(p=>{p.cleared=true;});
  Object.assign(a,{standing:false,x:0,z:17,vx:0,vz:.20});
  Object.assign(b,{x:0,z:17+radius+.04});
  Object.assign(d,{x:0,z:b.z+radius+.04});
  chain.t.step();
  assert.ok(!b.standing&&d.standing&&b.fallAge===0,'carry advances once per fixed step');
  chain.t.step();
  assert.ok(!d.standing,'the second contact can carry only after actual travel');
  console.log('PASS: swept contacts, separating and near-miss rejection, weak wobble, momentum transfer, one-step carry');
}

const seeds=[1009,2017,3023,4127,5099,6203,7393,8461];
function probe(x,aim,spin,power,seed) {
  const h=ready(seed);
  shot(h,x,aim,spin,power);
  finish(h);
  const count=h.t.get().rolls[0];
  assert.ok(Number.isInteger(count)&&count>=0&&count<=10);
  return count;
}
function summary(values) {
  return {shots:values.length,strikes:values.filter(v=>v===10).length,
    mean:values.reduce((sum,v)=>sum+v,0)/values.length};
}
function runGrid() {
  const rows=[];
  const add=(type,x,aim,power,target=x)=>rows.push({
    type,x,aim,power,target,values:seeds.map(seed=>probe(x,aim,0,power,seed))
  });
  // The same 520-shot grid used for the EB ANIM -> EB PHYS comparison.
  // Each probe is a fresh rack; the controlled grid is not a player survey.
  for(const power of [.25,.60,.95]){
    for(const x of [-1.20,-.90,-.60,-.42,-.30,-.18,0,.18,.30,.42,.60,.90,1.20]){
      add('straight',x,0,power);
    }
  }
  for(const power of [.60,.95]){
    for(const aim of [-.26,.26]){
      const speed=.26+.22*power,dx=aim*.088*(16.5/speed);
      for(const target of [-.42,-.30,-.18,0,.18,.30,.42]){
        const x=target-dx;
        if(Math.abs(x)<=1.37)add('angled',x,aim,power,target);
      }
    }
  }
  const group=select=>summary(rows.filter(select).flatMap(r=>r.values));
  const overall=group(()=>true);
  const center=group(r=>r.type==='straight'&&r.x===0);
  const soft=group(r=>r.type==='straight'&&r.power===.25);
  const pocket=group(r=>r.type==='straight'&&[.18,.30].includes(Math.abs(r.x))&&r.power>=.60);
  const angled=group(r=>r.type==='angled'&&Math.abs(r.target)===.18);
  const wide=group(r=>r.type==='straight'&&Math.abs(r.x)>=.60);
  assert.equal(overall.shots,520);
  assert.ok(overall.strikes>=overall.shots*.15&&overall.strikes<=overall.shots*.40,
    'strikes should be possible without returning to broad automatic carry');
  assert.equal(center.strikes,0,'center-line shots must not all collapse the full rack');
  assert.ok(center.mean>=6&&center.mean<=9,'head-on contact should still knock down a useful number');
  assert.ok(soft.strikes<=soft.shots*.05,'soft shots should rarely carry a full rack');
  assert.ok(pocket.strikes>=pocket.shots*.75,'accurate pocket shots must be rewarded');
  assert.ok(angled.strikes>=angled.shots*.50,'a good approach angle must remain useful');
  assert.ok(wide.strikes===0&&wide.mean<6,'wide shots should leave pins for a spare');
  const format=g=>g.strikes+'/'+g.shots+' strikes ('+(g.strikes/g.shots*100).toFixed(1)+'%), '+g.mean.toFixed(2)+' mean pins';
  console.log('PASS: controlled shot balance');
  for(const [label,g] of Object.entries({overall,center,soft,pocket,angled,wide})){
    console.log('  '+label.padEnd(9)+format(g));
  }
}

function testPlayableSpareAndStrike() {
  const h=ready(),t=h.t;
  // A soft pocket can leave one pin. Aim at that survivor after the real
  // partial clear, and the second roll must score only that pin.
  shot(h,.18,0,0,.25);finish(h);
  assert.equal(t.get().rolls[0],9);
  assert.equal(standing(t),1);
  const survivor=t.get().pins.find(p=>p.standing&&!p.cleared&&!p.snatched);
  shot(h,survivor.x,0,0,.65);finish(h);
  assert.deepEqual(Array.from(t.get().rolls),[9,1]);
  assert.equal(t.get().matchStats.spares,1);
  assert.equal(t.get().frameIndex,1);assert.equal(standing(t),10);
  // Lock the actual moving aim/power meters with the same input handlers a
  // player uses. A few ticks of better aim should beat a dead-center throw.
  function timed(aimTicks,seed) {
    const sim=ready(seed);
    sim.click('actionBtn');sim.t.step(aimTicks);
    sim.click('actionBtn');sim.t.step(30);
    sim.click('actionBtn');finish(sim);
    return sim.t.get().rolls[0];
  }
  const timedPocket=[];
  for(const seed of seeds){
    assert.equal(timed(0,seed),8);
    timedPocket.push(timed(4,seed));
  }
  assert.ok(timedPocket.every(n=>n>=9)&&timedPocket.filter(n=>n===10).length>=5,
    'the moving-control pocket shot should beat head-on across seeds');
  // Curved throws: the dotted preview must follow the ball before the first
  // physical impact, and a gutter must not produce phantom pin collisions.
  const hook=ready();
  const guide=shot(hook,-.32,-.07,.55,.85);
  hook.t.step(35);
  const ball=hook.t.get().ball;
  assert.ok(ball.active&&!ball.hitAnyPin);
  assert.ok(guide.some(p=>Math.abs(p.x-ball.x)<1e-8&&Math.abs(p.z-ball.z)<1e-8));
  finish(hook);assert.ok(hook.t.get().rolls[0]>0);
  const miss=ready();
  shot(miss,1.35,1,1,.85);finish(miss);
  assert.equal(miss.t.get().rolls[0],0);
  console.log('PASS: real partial rack spare, timed control strike, curved guide and gutter');
}

testContacts();
testPlayableSpareAndStrike();
runGrid();
