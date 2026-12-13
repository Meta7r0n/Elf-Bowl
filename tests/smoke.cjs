/* Run: node tests/smoke.cjs
 * No dependencies for the logic/renderer contract tests. Optional canvas snapshots:
 * node tests/smoke.cjs --render-dir /path (requires @napi-rs/canvas on NODE_PATH).
 * The test VM adds private inspection hooks; no debug API is shipped in the game.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
const source = fs.readFileSync(path.join(root,'game.js'),'utf8');
const art = fs.readFileSync(path.join(root,'graphics.js'),'utf8');
const lodge = fs.readFileSync(path.join(root,'lodge.js'),'utf8');
const audio = fs.readFileSync(path.join(root,'audio.js'),'utf8');
const viewport = fs.readFileSync(path.join(root,'viewport.js'),'utf8');

function eventHost() {
  const listeners = new Map();
  return {
    addEventListener(t,cb) { if(!listeners.has(t))listeners.set(t,[]);listeners.get(t).push(cb); },
    fire(t,props={}) {
      const e={type:t,preventDefault(){},pointerId:1,button:0,detail:1,...props};
      for(const cb of listeners.get(t)||[])cb(e);
    }
  };
}
function classes(initial='') {
  const list = new Set(initial.split(/\s+/).filter(Boolean));
  return {add(...c){c.forEach(x=>list.add(x))},remove(...c){c.forEach(x=>list.delete(x))},
    contains(c){return list.has(c)},toggle(c,v){const next=v===undefined?!list.has(c):!!v;next?list.add(c):list.delete(c);return next;}};
}
function checkedCanvas(w = 1,h = 1) {
  let depth = 0,clearCalls=0;
  const labels=[];
  const finite = (...args) => {
    for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n),'non-finite canvas coordinate');
  };
  const g = {save(){depth++},restore(){assert.ok(depth>0,'unbalanced restore');depth--},setTransform:finite,
    translate:finite,rotate:finite,scale:finite,beginPath(){},closePath(){},fill(){},stroke(){},clip(){},
    moveTo:finite,lineTo:finite,quadraticCurveTo:finite,bezierCurveTo:finite,
    rect:finite,roundRect:finite,fillRect:finite,clearRect(...args){finite(...args);clearCalls++;labels.length=0;},strokeRect:finite,
    ellipse(x,y,rx,ry,...rest){finite(x,y,rx,ry,...rest);assert.ok(rx>=0&&ry>=0,'negative ellipse radius')},
    arc(x,y,r,...rest){finite(x,y,r,...rest);assert.ok(r>=0,'negative arc')},
    fillText(s,x,y,maxWidth){finite(x,y,maxWidth);labels.push({text:String(s),x,y});},strokeText:finite,measureText(s){return {width:String(s).length*7}},
    createLinearGradient(...args){finite(...args);return{addColorStop:finite}},
    createRadialGradient(...args){finite(...args);return{addColorStop:finite}},
    drawImage(...args){finite(...args.slice(1))},
    get depth(){return depth},get clearCalls(){return clearCalls},labels
  };
  return {width:w,height:h,getContext(){return g}};
}
function makeHarness(width,height,dpr=1,factory=checkedCanvas,initialSeed=5271,audioOptions={}) {
  const rect={width,height,left:0,top:0};
  let document, surfaceCount=0;
  const allSurfaces=[];
  const allocate=(w,h)=>{surfaceCount++;const c=factory(w,h);allSurfaces.push(c);return c;};
  const nodes=new Map(), groups=new Map();
  function element(tag='div', id='', attrs='') {
    const cl=attrs.match(/class="([^"]*)"/)?.[1]||'';
    const dataVal=attrs.match(/data-val="([^"]+)"/)?.[1];
    const gag=attrs.match(/data-gag="([^"]+)"/)?.[1];
    const dynamic=new Map();
    return {
      ...eventHost(), tagName:tag.toUpperCase(), id, style:{}, dataset:{val:dataVal,gag},
      classList:classes(cl), children:[], attrs:{}, innerHTML:'',textContent:'',value:'',
      setAttribute(k,v){this.attrs[k]=v;}, appendChild(c){this.children.push(c);return c;},
      focus(){if(document)document.activeElement=this;},
      getBoundingClientRect(){return {...rect}},
      setPointerCapture(){},
      querySelector(sel) {
        if(sel==='.close-btn'){
          const close={lbModal:'closeLbBtn',helpModal:'closeHelpBtn',wavModal:'closeWavBtn',settingsModal:'closeSettingsBtn',scorecardModal:'closeScorecardBtn',practiceModal:'closePracticeBtn'}[id];
          if(close)return nodes.get(close);
        }
        // The audio mixer creates rows of controls at runtime.
        if(!dynamic.has(sel))dynamic.set(sel,element(sel==='input'?'input':'button'));
        return dynamic.get(sel);
      }
    };
  }
  const tags = [...html.matchAll(/<([a-z][\w-]*)\b([^>]+)>/gi)];
  for(const m of tags) {
    const id=m[2].match(/\bid="([^"]+)"/)?.[1];
    if(id){assert.ok(!nodes.has(id),'duplicate DOM id: '+id);nodes.set(id,element(m[1],id,m[2]));}
  }
  for(const [selector,filter] of [
    ['#sandboxBar .sb-btn',m=>/data-gag=/.test(m[2])],
    ['#practiceGrid .practice-tile',m=>/data-gag=/.test(m[2])],
    ['#crudenessGroup .opt-pill',m=>/data-val="(tame|classic|uncensored)"/.test(m[2])&&/opt-pill/.test(m[2])],
    ['#goreGroup .opt-pill',m=>/data-val="(off|classic|extra)"/.test(m[2])&&/opt-pill/.test(m[2])],
  ]){
    const part=html.split('id="'+selector.split(' ')[0].slice(1)+'"')[1]?.split('</div>')[0]||'';
    groups.set(selector,[...part.matchAll(/<([a-z][\w-]*)\b([^>]+)>/gi)].filter(filter).map(m=>element(m[1],'',m[2])));
  }
  const canvas=allocate(width*dpr,height*dpr);
  Object.assign(canvas,eventHost(),{style:{},getBoundingClientRect(){return {...rect}},setPointerCapture(){}});
  nodes.set('gameCanvas',canvas);
  const storage=new Map(Object.entries(audioOptions.storage||{}));
  const window={...eventHost(),innerWidth:width,innerHeight:height,devicePixelRatio:dpr,matchMedia(){return motion;}};
  Object.assign(window,audioOptions.window||{});
  const motion={...eventHost(),matches:false};
  document={...eventHost(),hidden:false,readyState:'complete',activeElement:null,
    documentElement:{dataset:{},style:{values:{},setProperty(k,v){this.values[k]=v;}}},
    getElementById:id=>nodes.get(id)||null,querySelectorAll:sel=>groups.get(sel)||[],
    querySelector:sel=>sel==='.modal.open'?[...nodes.values()].find(n=>n.classList?.contains('modal')&&n.classList.contains('open'))||null:null,
    createElement(tag){return tag==='canvas'?allocate(1,1):element(tag);}
  };
  let seed=initialSeed>>>0;
  const math=Object.create(Math);
  math.random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/2**32};
  const context=vm.createContext({
    Math:math,document,window,navigator:{},console,
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
    performance:{now:()=>0},requestAnimationFrame(){},setTimeout(){},clearTimeout(){},setInterval(){return 1;},clearInterval(){},atob:globalThis.atob
  });
  // Read-only geometry hooks are injected into the test VM only.
  const artBoot=art.replace("return {draw, invalidate(){cacheKey='';layers=[];}};",
    "return {draw, invalidate(){cacheKey='';layers=[];}, testGeometry:{jawCarryPose,polarBearPose,bearCargoPose,rudePose}};");
  assert.notEqual(artBoot,art,'renderer geometry test hook insertion failed');
  vm.runInContext(lodge,context,{filename:'lodge.js'});
  vm.runInContext(audio,context,{filename:'audio.js'});
  vm.runInContext(viewport,context,{filename:'viewport.js'});
  vm.runInContext(artBoot,context,{filename:'graphics.js'});
  const boot=source.replace("  if (document.readyState === 'complete') initGame();",String.raw`
  globalThis.__test = {
    get:()=>({gameState,gameMode,frameIndex,rollInFrame,rolls,pins,ball,tick,santaX,aimVal,spinVal,
      powerVal,pinsBeforeRoll,holdDir,draggingLane,pinsetter,matchStats,guide:buildShotGuide(),
      vpAlley,vpPin,vpRail,appViewport,W,H,inputBlocked:inputBlocked(),pendingScoreSave,ComedyDirector,ElfDirector,BanterDirector,SantaDirector,SponsorDirector,sessionStarted,activeTaunt,reducedMotion,gagSequence,moonSequence:gagSequence?.kind==='moon'?gagSequence:null,practiceBearDemo,gameSettings}),
    step:(n=1)=>{for(let i=0;i<n;i++){AudioSys.ctx?.testAdvance?.(1/60);update();}}, draw, resizeCanvas, AudioSys, loop:gameLoop,
    setShot:(x,aim,spin,power)=>{santaX=x;aimVal=aim;spinVal=spin;powerVal=power;},
    scoreFor:(r)=>{const saved=rolls;rolls=Array.from(r);const out={frames:calcUSBCFrames(),total:getTotalScore()};rolls=saved;return out;},
    artGeometry:renderer.testGeometry,
    resetMatch, resetRack:()=>{clearRackAnimation();createFreshPins();prepNextTurn();},
    forcePartial:()=>{pins[0].standing=false;pins[0].fallAge=28;startPinsetter(false);},
    triggerTaunt, stepBallPath, spawnParticles, PIN_PHYSICS, CREW_TIMING, BEAR_TIMING, BANTER_TIMING, BANTER_LEVELS, SANTA_TIMING, MISFIRE_TIMING, LANE_REACTION_TICKS, contactFraction, resolveBallContacts, advanceFallenPin
  };
  if (document.readyState === 'complete') initGame();`);
  assert.notEqual(boot,source,'test hook insertion failed');
  vm.runInContext(boot,context,{filename:'game.js'});
  const t=context.__test;
  function draw(){
    t.draw();
    for(const c of allSurfaces)if(c.getContext('2d').depth!==undefined)assert.equal(c.getContext('2d').depth,0,'unbalanced canvas save');
  }
  return {t,canvas,window,document,storage,nodes,motion,
    click(id){const e=nodes.get(id);assert.ok(e,'missing '+id);if(!e.disabled)e.fire('click');},
    sandbox(g){const el=groups.get('#sandboxBar .sb-btn').find(b=>b.dataset.gag===g);assert.ok(el);if(!el.disabled)el.fire('click');},
    practiceTile(g){const el=groups.get('#practiceGrid .practice-tile').find(b=>b.dataset.gag===g);assert.ok(el);if(!el.disabled)el.fire('click');},
    practiceTiles:()=>groups.get('#practiceGrid .practice-tile'),
    option(group,value){const el=groups.get('#'+group+' .opt-pill').find(b=>b.dataset.val===value);assert.ok(el);el.fire('click');},
    resize(w,h,scale=dpr,viewWidth=w,viewHeight=h){rect.width=w;rect.height=h;window.devicePixelRatio=scale;window.innerWidth=viewWidth;window.innerHeight=viewHeight;t.resizeCanvas();},
    setStageOffset(x,y){rect.left=x;rect.top=y;},
    draw, get surfaceCount(){return surfaceCount;}
  };
}
function standing(t){return t.get().pins.filter(p=>p.standing&&!p.cleared&&!p.snatched).length}
function shot(harness,x,aim,spin,power){
  const {t}=harness;assert.equal(t.get().gameState,0);
  t.setShot(x,aim,spin,power);harness.click('actionBtn');assert.equal(t.get().gameState,1);
  t.setShot(x,aim,spin,power);harness.click('actionBtn');assert.equal(t.get().gameState,2);
  t.setShot(x,aim,spin,power);
  const guide=t.get().guide;assert.ok(guide.length>20);
  harness.click('actionBtn');assert.equal(t.get().gameState,3);return guide;
}
function finish(h,drawEvery=false){
  let n=0;
  // Includes the intentional two-second moon hold or 140-tick bear pickup.
  while(![0,7].includes(h.t.get().gameState)&&n<600){
    h.t.step();n++;if(drawEvery&&n%23===0)h.draw();
  }
  assert.ok(n<600,'turn did not finish by 10 seconds of fixed steps');
  return n;
}
function testLogic(){
  const h=makeHarness(1366,578),t=h.t,n=h.nodes;
  h.draw();assert.ok(t.get().inputBlocked);assert.equal(standing(t),10);assert.equal(n.get('totalScore').textContent,'0');
  const surfaces=h.surfaceCount;h.draw();assert.equal(h.surfaceCount,surfaces,'scene and sprite cache should be reused');
  h.click('btnSplashPlay');assert.equal(t.get().inputBlocked,false);
  // Drag follows projection; canceled pointer or lost focus cannot keep moving.
  const a=t.get().vpAlley;
  h.canvas.fire('pointerdown',{clientX:a.w*.60,clientY:a.h*.75,pointerId:8});
  assert.ok(t.get().santaX>0);
  h.window.fire('pointercancel');assert.equal(t.get().draggingLane,false);
  n.get('btnLeft').fire('pointerdown');t.step(4);assert.equal(t.get().holdDir,-1);
  h.window.fire('blur');assert.equal(t.get().holdDir,0);
  t.resetMatch();
  h.click('actionBtn');t.step(7);const aim=t.get().aimVal, tick=t.get().tick;
  h.click('menuBtn');t.step(45);assert.equal(t.get().tick,tick);assert.equal(t.get().aimVal,aim);
  h.click('btnHelp');assert.ok(n.get('helpModal').classList.contains('open'));t.step(20);assert.equal(t.get().aimVal,aim);
  h.click('closeHelpBtn');assert.equal(t.get().inputBlocked,true);h.click('btnResume');assert.equal(t.get().inputBlocked,false);
  h.window.fire('keydown',{code:'Space',repeat:true});assert.equal(t.get().gameState,1);
  h.window.fire('keydown',{code:'Space'});assert.equal(t.get().gameState,2);
  t.setShot(0,0,0,.9);h.draw();t.resetMatch();
  const guide=shot(h,0,0,0,.95);
  // Verify actual ball centers agree with the guide before collision.
  t.step(25);let b=t.get().ball;
  assert.equal(t.get().gameState,4);assert.ok(b.active&&b.z>1);
  assert.ok(guide.some(p=>Math.abs(p.z-b.z)<1e-8&&Math.abs(p.x-b.x)<1e-8));
  let hit=false,age=0;
  for(let i=0;i<115;i++){
    t.step();const fallen=t.get().pins.filter(p=>!p.standing&&!p.cleared);
    if(fallen.length){hit=true;age=Math.max(age,...fallen.map(p=>p.fallAge));}
    if(i%17===0)h.draw();
  }
  assert.ok(hit,'center shot should hit pins');assert.ok(age>22,'fall animation should advance to settled pose');
  finish(h,true);
  const totals = t.scoreFor(Array(12).fill(10));assert.equal(totals.total,300);
  assert.equal(t.scoreFor(Array(21).fill(5)).total,150);
  assert.equal(t.scoreFor(Array(20).fill(0)).total,0);
  const ending=t.scoreFor([...Array(18).fill(0),10,0,10]);
  assert.equal(ending.total,20);assert.equal(ending.frames[9].boxes[2],'/');
  // A practice bear demo stages a fallen rack, picks up one elf, and
  // restores the rack without recording a score.
  h.click('menuBtn');h.click('btnMainMenu');h.click('btnSplashSandbox');
  assert.equal(t.get().gameMode,'sandbox');
  h.sandbox('bear');assert.equal(standing(t),0);finish(h,true);
  assert.equal(standing(t),10);assert.ok(t.get().matchStats.bearSnatches>0);
  assert.equal(t.get().rolls.length,0);
  for(const gag of ['reindeer','frog']){h.sandbox(gag);t.step(6);h.draw();}
  h.sandbox('moon');t.step(24);h.draw();finish(h,true);
  h.sandbox('fart');t.step(6);h.draw();finish(h,true);
  t.forcePartial();t.step(60);h.draw();assert.ok(t.get().pinsetter.active);
  h.sandbox('rack');assert.equal(t.get().pinsetter.active,false);
  assert.equal(t.get().pinsetter.liftY,0);assert.equal(standing(t),10);
  // Reset while the ball is active too.
  shot(h,0,.3,.1,.65);t.step(30);assert.ok(t.get().ball.active);
  h.sandbox('rack');assert.equal(t.get().ball.active,false);assert.equal(t.get().rollInFrame,0);
  assert.equal(t.get().gameState,0);
  // All visual event types draw, clipping/coordinates finite in each aspect ratio.
  for(const [w,ht,dp] of [[390,647,2],[844,242,2],[320,345,1],[1024,768,1],[1366,580,1]]){
    h.resize(w,ht,dp);h.draw();assert.equal(t.get().W,w);assert.equal(t.get().H,ht);
    assert.equal(h.canvas.width,Math.round(w*dp));assert.equal(h.canvas.height,Math.round(ht*dp));
    for(const type of ['rudolph','sleigh','toboggan','yeti']){t.get().ComedyDirector.spawnSkyEvent(type);t.step(12);h.draw();}
    for(const type of ['reindeer','rabbit','frog']){t.get().ComedyDirector.spawnLaneEvent(type);t.step(20);h.draw();}
  }
  h.motion.fire('change',{matches:true});assert.equal(t.get().reducedMotion,true);h.draw();
  h.click('menuBtn');h.click('btnWav');assert.ok(n.get('wavModal').classList.contains('open'));h.click('closeWavBtn');h.click('btnResume');
  // End-to-end actual rolling & rack service: 20 gutter shots across all ten frames.
  h.click('menuBtn');h.click('btnMainMenu');h.click('btnSplashPlay');
  for(let i=0;i<20;i++){
    shot(h,1.35,1,1,.9);
    if(i===19){
      let awaitMoon=0;while(t.get().gameState!==8&&awaitMoon++<480)t.step();
      assert.equal(t.get().moonSequence.next.kind,'gameover');
      assert.ok(!n.get('lbModal').classList.contains('open'));
      t.step(t.get().moonSequence.total-1);
      assert.ok(!n.get('lbModal').classList.contains('open'),'final result must wait for the gag');
    }
    finish(h,i%5===0);
  }
  assert.equal(t.get().gameState,7);assert.equal(t.get().frameIndex,9);
  assert.equal(t.get().rolls.length,20);assert.ok(t.get().rolls.every(x=>x===0));
  assert.equal(t.get().matchStats.bearSnatches,0,'missed racks must never call the bear');
  assert.equal(t.get().pendingScoreSave,0);assert.equal(n.get('totalScore').textContent,'0');
  assert.ok(n.get('lbModal').classList.contains('open'));
  // A pending score is still available after closing and reopening the board.
  h.click('closeLbBtn');h.click('menuBtn');h.click('btnScores');
  assert.equal(n.get('lbSubmitArea').style.display,'block');
  n.get('lbNameInput').value='<test>';
  h.click('lbSaveBtn');
  const saved=JSON.parse(h.storage.get('elf_bowling_lb_v1'));
  assert.ok(saved.some(x=>x.name==='<test>'&&x.score===0));assert.equal(t.get().pendingScoreSave,null);
  h.click('closeLbBtn');h.click('btnResume');h.click('actionBtn');assert.equal(t.get().gameState,0);assert.equal(standing(t),10);assert.equal(t.get().rolls.length,0);
  // No more than two scene layers are regenerated for the changed viewport.
  const earlier=h.surfaceCount;h.resize(1000,520,1);h.draw();assert.equal(h.surfaceCount,earlier+2);
  // A second full match exercises strikes, partial racks, spares and bonus rolls,
  // not just the score calculator. Center shots are no longer automatic strikes.
  const strikeGame=makeHarness(800,480);
  strikeGame.click('btnSplashPlay');
  let played=0;
  while(strikeGame.t.get().gameState!==7&&played<21) {
    const s=strikeGame.t.get();
    const remaining=s.pins.filter(p=>p.standing&&!p.cleared&&!p.snatched);
    if(remaining.length===10) {
      const soft=s.frameIndex%3===1&&s.rollInFrame===0;
      shot(strikeGame,s.frameIndex%2===0?.18:-.18,0,0,soft?.25:.95);
    } else {
      shot(strikeGame,remaining[0]?.x??0,0,0,.65);
    }
    finish(strikeGame,played%4===0);played++;
  }
  assert.equal(strikeGame.t.get().gameState,7,'mixed-shot match should complete');
  const result=strikeGame.t.get();
  assert.ok(result.matchStats.strikes>0,'skillful pocket shots should produce strikes');
  assert.ok(result.matchStats.spares>0,'survivors should remain playable for spare attempts');
  assert.ok(result.pendingScoreSave>0&&result.pendingScoreSave<=300);
  assert.equal(result.rolls.length,played);
  if(result.rolls.slice(-3).every(x=>x===10))assert.equal(result.rollInFrame,2);
  console.log('PASS: input, overlay pause, shot guide, fall poses, scoring, 20 live gutter rolls, '+played+' live pocket/spare rolls ('+result.pendingScoreSave+' score), sandbox/reset, local score, audio UI, five layouts, reduced motion, cached art');
}
function testSpritePoses() {
  // Exercise the revised front/back art, cap lift and every face pose in a
  // controlled test rack. No game timing or collision changes are needed.
  const h=makeHarness(960,500),t=h.t;
  h.click('btnSplashSandbox');
  const pins=t.get().pins;
  assert.equal(new Set(pins.map(p=>p.id)).size,10);
  const check=(label)=>{
    h.draw();const allocated=h.surfaceCount;
    h.draw();assert.equal(h.surfaceCount,allocated,'sprite cache changed on a repeated '+label+' frame');
  };
  check('idle');
  t.step(17);check('open eyes');
  for(const p of pins){p.gag='scream';p.gagTimer=999;}
  check('startled');
  for(const p of pins){p.rockTicks=18;p.rockTilt=.10;}
  check('light-contact wobble');
  h.motion.fire('change',{matches:true});check('reduced-motion wobble');
  h.motion.fire('change',{matches:false});
  for(const p of pins){p.rockTicks=0;p.rockTilt=0;}
  for(const kind of ['bird','double-bird','belch','raspberry','gas']){
    for(const p of pins)p.gesture={kind,side:p.id%2?1:-1,total:112,ticks:80,context:'demo'};
    check(kind);
  }
  for(const p of pins)p.gesture=null;
  for(const p of pins){p.standing=false;p.fallAge=40;}
  check('fallen with an active gag');
  for(const p of pins)p.gag=null;
  check('fallen');
  for(const p of pins){p.standing=true;p.fallAge=0;p.gag='headless';p.gagTimer=999;p.headLiftY=.7;}
  check('cap spring');
  for(const p of pins){p.headLiftY=0;p.gag=null;p.gagTimer=0;}
  h.sandbox('moon');
  for(let i=0;i<18;i++){t.step(7);check('moon pose');}
  t.get().gameSettings.crudeness='tame';h.sandbox('moon');t.step(18);check('covered moon');
  finish(h,true);
  for(let i=0;i<40;i++){t.step(7);check('blink/idle');}
  // Main + two scenery layers + ball + each character's two body views,
  // optional legless step-pose body, cap, seven face poses and rear costumes.
  assert.ok(h.surfaceCount<=4+10*(2+1+1+7+2),'elf sprite caches must stay bounded');
  console.log('PASS: all ten elf sprites, face variants, reverse views, cap spring and bounded sprite cache');
}
function testMoonTiming() {
  const h=makeHarness(960,500),t=h.t;
  h.click('btnSplashPlay');
  shot(h,1.35,1,1,.9);finish(h);
  assert.equal(t.get().moonSequence,null,'a single gutter must not set up the moon pose');
  shot(h,1.35,1,1,.9);
  let wait=0;
  while(t.get().gameState!==8&&wait++<480)t.step();
  assert.equal(t.get().gameState,8,'back-to-back gutters must trigger the gag');
  const original=t.get().pins, seq=t.get().moonSequence, rolled=t.get().rolls.length;
  assert.equal(rolled,2);assert.equal(seq.elapsed,0);
  assert.equal(seq.turnIn,12);assert.equal(seq.hold,96);assert.equal(seq.turnOut,12);assert.equal(seq.total,120);
  assert.equal(t.get().pinsetter.active,false);assert.equal(t.get().ball.active,false);
  assert.equal(h.nodes.get('actionBtn').disabled,true);
  t.step(seq.turnIn);
  assert.equal(t.get().moonSequence.phase,'hold');
  assert.ok(original.every(p=>p.gag==='moon'&&!p.facingSanta&&p.pantsDown));
  h.draw();
  // Pause and resume via the menu; don't let an invisible timer run while paused.
  const at=t.get().moonSequence.elapsed;
  h.click('menuBtn');t.step(120);assert.equal(t.get().moonSequence.elapsed,at);
  h.click('menuBtn');
  h.document.hidden=true;t.step(90);assert.equal(t.get().moonSequence.elapsed,at);
  h.document.hidden=false;
  t.step(seq.hold-1);h.draw();
  assert.equal(t.get().moonSequence.phase,'hold');
  assert.ok(original.every(p=>p.gag==='moon'&&!p.facingSanta));
  assert.equal(t.get().pinsetter.active,false);assert.equal(t.get().pins,original);
  t.step();assert.equal(t.get().moonSequence.phase,'turn-out');
  assert.equal(t.get().pinsetter.active,false);
  t.step(seq.turnOut-1);assert.equal(t.get().pinsetter.active,false);
  t.step();assert.equal(t.get().moonSequence,null);
  assert.equal(t.get().gameState,6);assert.equal(t.get().pinsetter.active,true);
  assert.equal(t.get().pinsetter.timer,0,'rack service begins only after the full gag');
  assert.equal(t.get().rolls.length,rolled,'no re-scoring on the deferred continuation');
  assert.ok(original.every(p=>p.gag!=='moon'&&p.facingSanta&&!p.pantsDown));
  finish(h);assert.equal(standing(t),10);

  // Manual test can interrupt aim without resetting its state. Controls are
  // locked during the pose and no held input leaks into the resumed shot.
  const p=makeHarness(390,647,2),pt=p.t;
  p.click('btnSplashSandbox');p.click('actionBtn');
  pt.setShot(.24,-.21,.36,.74);
  p.sandbox('moon');assert.equal(pt.get().gameState,8);
  const before=pt.get();
  p.window.fire('keydown',{code:'KeyD'});p.window.fire('keydown',{code:'Space'});
  pt.step(12);p.draw();assert.equal(pt.get().holdDir,0);
  pt.step(108);assert.equal(pt.get().gameState,1);
  for(const k of ['santaX','aimVal','spinVal','powerVal'])assert.equal(pt.get()[k],before[k]);
  // Queue a manual Rack click, rather than instantly cutting off the gag.
  p.sandbox('moon');pt.step(40);
  const old=pt.get().pins;
  p.sandbox('rack');p.sandbox('rack');assert.equal(pt.get().moonSequence.next.kind,'practice-reset');
  assert.equal(p.nodes.get('meterLabel').textContent,'Rack queued');
  pt.step(79);assert.equal(pt.get().pins,old);assert.equal(pt.get().gameState,8);
  pt.step();assert.equal(pt.get().moonSequence,null);assert.notEqual(pt.get().pins,old);
  assert.equal(pt.get().gameState,0);assert.equal(standing(pt),10);
  pt.get().gameSettings.crudeness='tame';
  p.sandbox('moon');pt.step(12);p.draw();
  assert.ok(pt.get().moonSequence.covered);
  assert.ok(pt.get().pins.every(pin=>pin.gag==='moon'&&!pin.pantsDown));
  // A deliberate Restart Match is a cancellation, not a stale delayed reset.
  p.click('menuBtn');p.click('btnNew');
  assert.equal(pt.get().moonSequence,null);assert.equal(pt.get().gameState,0);
  const restarted=pt.get().pins;pt.step(121);
  assert.equal(pt.get().pins,restarted);assert.equal(pt.get().pinsetter.active,false);
  console.log('PASS: 96 held frames before rack service, 120 total, pause/resume, one score, manual queue, covered mode, restart');
}

function snapshots(dir){
  const {createCanvas}=require('@napi-rs/canvas');
  fs.mkdirSync(dir,{recursive:true});
  for(const [tag,w,h,dpr] of [['desktop',1366,578,1],['phone',390,647,2],['landscape',844,242,1],['smallphone',320,360,1]]){
    const sim=makeHarness(w,h,dpr,createCanvas); const t=sim.t;
    sim.click('btnSplashPlay');sim.draw();
    fs.writeFileSync(path.join(dir,tag+'-ready.png'),sim.canvas.toBuffer('image/png'));
    sim.click('actionBtn');t.setShot(.25,-.14,-.28,.75);sim.draw();
    fs.writeFileSync(path.join(dir,tag+'-aim.png'),sim.canvas.toBuffer('image/png'));
    sim.click('actionBtn');t.setShot(0,0,0,.95);sim.click('actionBtn');
    for(let i=0;i<120;i++){
      t.step();
      if(i===9||i===50||i===69||i===100){
        sim.draw();fs.writeFileSync(path.join(dir,tag+'-shot-'+i+'.png'),sim.canvas.toBuffer('image/png'));
      }
    }
    sim.draw();fs.writeFileSync(path.join(dir,tag+'-settled.png'),sim.canvas.toBuffer('image/png'));
    finish(sim);
    sim.click('menuBtn');sim.click('btnMainMenu');sim.click('btnSplashSandbox');
    sim.sandbox('bear');
    t.step(t.BEAR_TIMING.demoSettle+t.BEAR_TIMING.approach+Math.round(t.BEAR_TIMING.lift*.8));
    sim.draw();fs.writeFileSync(path.join(dir,tag+'-bear.png'),sim.canvas.toBuffer('image/png'));
    finish(sim);
    sim.sandbox('moon');t.step(24);sim.draw();fs.writeFileSync(path.join(dir,tag+'-moon-hold.png'),sim.canvas.toBuffer('image/png'));
    finish(sim);
    if(tag==='phone'){
      t.get().gameSettings.crudeness='tame';sim.sandbox('moon');t.step(24);sim.draw();
      fs.writeFileSync(path.join(dir,tag+'-covered-moon.png'),sim.canvas.toBuffer('image/png'));
      finish(sim);t.get().gameSettings.crudeness='classic';
    }
    t.forcePartial();t.step(60);sim.draw();fs.writeFileSync(path.join(dir,tag+'-rack.png'),sim.canvas.toBuffer('image/png'));
  }
  console.log('Canvas-only snapshots rendered to '+dir);
}
function moonFrames(dir) {
  const {createCanvas}=require('@napi-rs/canvas');
  fs.mkdirSync(dir,{recursive:true});
  const sim=makeHarness(390,647,2,createCanvas),t=sim.t;
  sim.click('btnSplashPlay');
  shot(sim,1.35,1,1,.9);finish(sim);
  shot(sim,1.35,1,1,.9);
  let wait=0;while(t.get().gameState!==8&&wait++<480)t.step();
  assert.equal(t.get().gameState,8);
  const out=createCanvas(450,380),g=out.getContext('2d'),v=t.get().vpPin;
  for(let i=0;i<=150;i+=3){
    if(i)t.step(3);
    sim.draw();
    g.clearRect(0,0,out.width,out.height);
    g.drawImage(sim.canvas,v.x*2,v.y*2,v.w*2,v.h*2,0,0,out.width,out.height);
    fs.writeFileSync(path.join(dir,'moon-'+String(i).padStart(3,'0')+'.png'),out.toBuffer('image/png'));
  }
  console.log('Mooning demo frames, one frame per 3 fixed steps: '+dir);
}

module.exports={makeHarness,shot,finish,standing,checkedCanvas};
if(require.main===module){
  testLogic();
  testSpritePoses();
  testMoonTiming();
  const i=process.argv.indexOf('--render-dir');
  if(i!==-1)snapshots(process.argv[i+1]);
  const moonFramesIndex=process.argv.indexOf('--moon-frames-dir');
  if(moonFramesIndex!==-1)moonFrames(process.argv[moonFramesIndex+1]);
}
