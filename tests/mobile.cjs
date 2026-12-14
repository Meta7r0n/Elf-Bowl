/* EB MOBILE V.01: viewport, camera partition, thumb input and menu lifecycle.
 * Uses the actual fixed-step game and checked Canvas DOM harness, not mocked
 * game events. CSS/DOM references are checked separately. The stage rectangles
 * below are conservative usable-area fixtures, not simulated browser CSS.
 */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {makeHarness,shot,finish,standing,checkedCanvas}=require('./smoke.cjs');
const LANE={halfW:1.55,gutterW:.42,headPinZ:17,pitZ:20.6};
const wp={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../viewport.js'),'utf8'),{window:wp});
const V=wp.NorthPoleViewport;
const hmake=(w,h,ww,wh,dpr=2)=>makeHarness(w,h,dpr,checkedCanvas,5271,{window:{innerWidth:ww,innerHeight:wh}});
const root=h=>h.document.documentElement;
const rect=(v)=>({x:v.x,y:v.y,w:v.w,h:v.h});
function near(a,b,margin=1e-8){assert.ok(Math.abs(a-b)<=margin,`${a} != ${b}`);}

function profileTest(){
  for(const [w,h,mode] of [
    [320,568,'portrait'],[375,667,'portrait'],[390,844,'portrait'],[430,932,'portrait'],
    [768,1024,'portrait'],[568,320,'landscape'],[844,390,'landscape'],[932,430,'landscape'],
    [1180,500,'landscape'],[1024,768,'desktop'],[1366,768,'desktop']
  ])assert.equal(V.classify(w,h),mode,`${w}x${h}`);
  const win={innerWidth:390,innerHeight:844,visualViewport:{width:390,height:725,offsetTop:0,scale:1}};
  const a=V.measure(win,{},null);assert.equal(a.height,725);assert.equal(a.profile,'portrait');
  win.visualViewport.height=412;win.visualViewport.offsetTop=73;
  const b=V.measure(win,{},a);assert.equal(b.top,73);assert.equal(b.height,412);assert.equal(b.profile,'portrait');
  win.visualViewport.scale=2;win.visualViewport.height=206;
  assert.equal(V.measure(win,{},b),b,'zoom should retain the last unzoomed layout');
  win.visualViewport.scale=1;win.innerWidth=844;win.innerHeight=390;win.visualViewport.height=340;win.visualViewport.offsetTop=0;
  const c=V.measure(win,{},b);assert.equal(c.profile,'landscape');assert.equal(c.height,340);
  const tablet=V.measure({innerWidth:768,innerHeight:1024},{});
  const keyboard=V.measure({innerWidth:768,innerHeight:440},{},tablet);
  assert.equal(keyboard.profile,'portrait');
  assert.equal(V.measure({innerWidth:768,innerHeight:440},{},keyboard).profile,'portrait');
  console.log('PASS: phone/tablet/desktop profile, dynamic iOS toolbar/keyboard offset, stable portrait and accessibility zoom');
}

function cameraTest(){
  // Whole viewport dimensions include real UI + conservative safe-area budgets.
  // Stage fixtures intentionally include the shorter usable browser area.
  const cases=[
    {name:'320px compact',vw:320,vh:500,w:320,h:320,mode:'portrait'},
    {name:'small embedded phone',vw:375,vh:400,w:375,h:222,mode:'portrait',shallow:true},
    {name:'standard portrait',vw:390,vh:750,w:390,h:570,mode:'portrait'},
    {name:'large safe-area portrait',vw:430,vh:932,w:430,h:665,mode:'portrait'},
    {name:'tablet portrait',vw:768,vh:1024,w:768,h:795,mode:'portrait'},
    {name:'small landscape',vw:568,vh:320,w:380,h:242,mode:'landscape'},
    {name:'notched landscape',vw:844,vh:390,w:556,h:312,mode:'landscape'},
    {name:'large landscape',vw:932,vh:430,w:620,h:349,mode:'landscape'},
    {name:'desktop',vw:1366,vh:768,w:1366,h:578,mode:'desktop'},
  ];
  for(const q of cases){
    const h=hmake(q.w,q.h,q.vw,q.vh,3),s=h.t.get(),G=h.window.NorthPoleGraphics;
    assert.equal(s.appViewport.profile,q.mode,q.name);
    assert.equal(root(h).dataset.layout,q.mode);
    assert.equal(root(h).style.values['--app-viewport-height'],q.vh+'px');
    const views=[s.vpPin,s.vpAlley,...s.vpRail?[s.vpRail]:[]];
    let area=0;
    for(const v of views){
      assert.ok(v.x>=0&&v.y>=0&&v.x+v.w<=s.W&&v.y+v.h<=s.H&&v.w>0&&v.h>0,q.name+' positive in-bounds viewport');
      area+=v.w*v.h;
    }
    assert.equal(area,s.W*s.H,q.name+' every stage pixel belongs to a camera/rail');
    for(let i=0;i<views.length;i++)for(let j=i+1;j<views.length;j++){
      const a=views[i],b=views[j];
      assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,q.name+' no overlapping panels');
    }
    if(q.mode!=='desktop'){
      assert.ok(s.vpRail&&s.vpPin.compact&&s.vpAlley.compact);
      assert.equal(s.vpAlley.y>s.vpPin.y,q.mode==='portrait'&&!q.shallow);
      // Crown, boot and side extents of all ten actual stationary elves.
      for(const p of s.pins){
        const foot=G.projectToVP(p.x,0,p.z,s.vpPin),crown=G.projectToVP(p.x,1.66,p.z,s.vpPin);
        assert.ok(crown.y>=s.vpPin.y+2&&foot.y<=s.vpPin.y+s.vpPin.h-5,q.name+' crown/boot fit');
        assert.ok(foot.x-foot.s*.55>=s.vpPin.x+2&&foot.x+foot.s*.55<=s.vpPin.x+s.vpPin.w-2,q.name+' elf width');
      }
      // Santa's boots/hat and lateral stance use the real projection.
      for(const x of [-1.37,0,1.37]){
        const p=G.projectToVP(x-.34,0,-.60,s.vpAlley),top=G.projectToVP(x-.34,1.80,-.60,s.vpAlley);
        assert.ok(top.y>=s.vpAlley.y+1&&p.y<=s.vpAlley.y+s.vpAlley.h,q.name+' Santa fits vertically');
      }
      const old=G.layout(q.w,q.h,LANE,'desktop'),before=G.projectToVP(0,0,17,old.pin),after=G.projectToVP(0,0,17,s.vpPin);
      if(!q.shallow)assert.ok(after.s>=before.s*1.12,q.name+' larger rack at same stage size');
    }else{
      assert.ok(s.vpRail,'wide screens reserve caption space too');
      assert.equal(s.vpRail.y,s.vpPin.h);
    }
    assert.ok(h.canvas.width<=s.W*2&&h.canvas.height<=s.H*2,q.name+' bounded device backing store');
    h.click('btnSplashPlay');h.draw();h.click('actionBtn');h.draw();h.click('actionBtn');h.draw();
    console.log(`PASS: ${q.name} (${q.w}×${q.h}) · ${q.mode} · head elf scale ${G.projectToVP(0,0,17,s.vpPin).s.toFixed(1)}px/world unit`);
  }
  // Shallow two-up is deliberate and has hysteresis, not a toolbar flicker.
  const g=hmake(375,240,375,420),G=g.window.NorthPoleGraphics;
  const threshold=Math.min(255,375*.70);
  assert.equal(G.layout(375,threshold-2,LANE,'portrait',true).portrait,false);
  assert.equal(G.layout(375,threshold+3,LANE,'portrait',false).portrait,false);
  assert.equal(G.layout(375,threshold+21,LANE,'portrait',false).portrait,true);
}

function touchAndResizeTest(){
  const h=hmake(390,570,390,750),t=h.t,G=h.window.NorthPoleGraphics;
  const n=h.nodes;h.click('btnSplashPlay');h.setStageOffset(11,71);
  let s=t.get(),vp=s.vpAlley;
  const point=G.projectToVP(.52,0,.5,vp),client={clientX:point.x+11,clientY:vp.y+vp.h*.58+71,pointerId:7,isPrimary:true};
  h.canvas.fire('pointerdown',client);near(t.get().santaX,.52);
  assert.ok(t.get().draggingLane);
  h.canvas.fire('pointermove',{...client,pointerId:8,clientX:client.clientX+40});near(t.get().santaX,.52);
  h.window.fire('pointercancel');assert.equal(t.get().draggingLane,false);
  h.canvas.fire('pointerdown',{...client,clientY:s.vpPin.y+40+71});assert.equal(t.get().draggingLane,false);
  h.canvas.fire('pointerdown',{...client,clientY:s.vpRail.y+10+71});assert.equal(t.get().draggingLane,false);
  h.canvas.fire('pointerdown',{...client,isPrimary:false});assert.equal(t.get().draggingLane,false);
  n.get('btnRight').fire('pointerdown',{pointerId:4,isPrimary:true});assert.equal(t.get().holdDir,1);
  const x=t.get().santaX;h.t.step(5);assert.ok(t.get().santaX>x);
  const before=t.get();h.resize(556,312,3,844,390);
  assert.equal(t.get().holdDir,0);assert.equal(t.get().draggingLane,false);
  assert.equal(t.get().gameState,before.gameState);assert.equal(t.get().santaX,before.santaX);
  assert.equal(t.get().appViewport.profile,'landscape');assert.equal(root(h).dataset.layout,'landscape');
  h.draw();
  h.resize(390,570,3,390,750);h.setStageOffset(0,58);
  h.click('actionBtn');
  s=t.get();vp=s.vpAlley;
  h.canvas.fire('pointerdown',{clientX:vp.x+vp.w*.80,clientY:vp.y+vp.h*.65+58,pointerId:10,isPrimary:true});
  near(t.get().spinVal,.6);
  h.window.fire('pointerup');assert.equal(t.get().draggingLane,false);
  h.click('actionBtn');const power=t.get().powerVal;
  h.click('btnScorecard');assert.ok(n.get('scorecardModal').classList.contains('open'));
  assert.equal(n.get('sheetFrame').textContent,'01 / 10');assert.equal(n.get('sheetStanding').textContent,'10');
  assert.equal((n.get('scorecardGrid').innerHTML.match(/class="score-cell/g)||[]).length,10);
  h.t.step(60);assert.equal(t.get().powerVal,power,'reading scorecard pauses power');
  h.click('closeScorecardBtn');assert.equal(h.document.activeElement,n.get('btnScorecard'));
  assert.equal(t.get().powerVal,power);assert.equal(t.get().gameState,2);assert.ok(!t.get().inputBlocked);
  console.log('PASS: real offset canvas touch mapping, primary pointer isolation, hold cancel on rotation, exact aim/power through scorecard');
}

function practiceSheetTest(){
  const h=hmake(390,570,390,750),t=h.t,n=h.nodes;h.click('btnSplashSandbox');
  assert.ok(n.get('btnScorecard').disabled);assert.ok(!n.get('btnPracticeTools').disabled);
  assert.equal(h.practiceTiles().length,13);
  const misfireTile=h.practiceTiles()[1];assert.equal(misfireTile.dataset.gag,'fart');
  const tick=t.get().tick;
  h.click('btnPracticeTools');assert.ok(n.get('practiceModal').classList.contains('open'));
  t.step(50);assert.equal(t.get().tick,tick);
  assert.equal(n.get('fartTileDetail').textContent,'One fart, two barfs');
  h.practiceTile('fart');assert.ok(!n.get('practiceModal').classList.contains('open'));
  const misfire=t.get().gagSequence;assert.equal(misfire.kind,'misfire');
  t.step(misfire.starts[2]);
  assert.deepEqual(Array.from(misfire.crew,p=>p.gag),['fart','barf','barf']);
  t.step(misfire.total-misfire.elapsed);
  assert.equal(t.get().gagSequence,null);assert.equal(standing(t),10);assert.equal(t.get().rolls.length,0);
  h.click('btnPracticeTools');
  h.practiceTile('santa');assert.ok(!n.get('practiceModal').classList.contains('open'));
  assert.ok(t.get().SantaDirector.reaction?.demo);
  h.click('btnPracticeTools');h.practiceTile('sponsor');assert.equal(t.get().ComedyDirector.skyEvent.type,'rudolph');
  h.click('btnPracticeTools');h.practiceTile('dodge');assert.ok(t.get().ElfDirector.forceDodge);
  assert.equal(n.get('practiceDodgeLabel').textContent,'Dodge queued');
  h.click('btnPracticeTools');assert.ok(h.practiceTiles().find(b=>b.dataset.gag==='shuffle').disabled);
  h.practiceTile('dodge');assert.ok(!t.get().ElfDirector.forceDodge);
  h.click('btnPracticeTools');h.practiceTile('moon');t.step(50);
  assert.equal(t.get().gameState,8);const remaining=t.get().moonSequence.total-t.get().moonSequence.elapsed;
  h.click('btnPracticeRack');assert.equal(t.get().moonSequence.next.kind,'practice-reset');
  t.step(remaining-1);assert.equal(t.get().gameState,8);t.step(1);assert.equal(t.get().gameState,0);
  h.click('btnPracticeTools');h.practiceTile('bear');assert.equal(standing(t),0);
  finish(h);assert.equal(standing(t),10);assert.equal(t.get().rolls.length,0);
  shot(h,0,0,0,.6);finish(h);assert.equal(standing(t),2);
  h.click('btnPracticeTools');assert.ok(misfireTile.disabled);
  assert.equal(n.get('fartTileDetail').textContent,'Reset rack to preview');
  h.practiceTile('rack');assert.equal(standing(t),10);assert.ok(!misfireTile.disabled);
  h.click('menuBtn');h.click('btnPauseSettings');h.option('crudenessGroup','tame');
  h.click('closeSettingsBtn');h.click('btnResume');h.click('btnPracticeTools');
  for(const gag of ['bird','double-bird','belch','fart'])assert.ok(h.practiceTiles().find(b=>b.dataset.gag===gag).disabled);
  assert.equal(n.get('fartTileDetail').textContent,'Use Mischief or Wild');
  h.practiceTile('bird');assert.ok(n.get('practiceModal').classList.contains('open'));
  h.click('closePracticeBtn');assert.equal(h.document.activeElement,n.get('btnPracticeTools'));
  h.click('menuBtn');h.click('btnMainMenu');h.click('btnSplashPlay');
  assert.equal(n.get('btnPracticeTools').disabled,true);assert.equal(n.get('btnScorecard').disabled,false);
  console.log('PASS: Toy Box previews, full fart-and-barf chain, sparse rack and Gentle guidance, queue/reset and no-score bear/moon');
}

function captionRailTest(){
  for(const [w,h,vw,vh] of [[390,570,390,750],[556,312,844,390],[1120,525,1366,768]]){
    const sim=hmake(w,h,vw,vh),t=sim.t;
    sim.click('btnSplashSandbox');sim.sandbox('sponsor');
    t.get().BanterDirector.wait=500;
    t.step(270);
    const flyby=t.get().ComedyDirector.skyEvent;
    assert.equal(flyby.type,'rudolph');
    t.triggerTaunt('My shift is over!',0,true,{speak:false,sound:false});
    sim.sandbox('santa');
    sim.draw();
    const labels=sim.canvas.getContext('2d').labels;
    const {vpRail,vpAlley}=t.get();
    const isRail=label=>label.y>=vpRail.y&&label.y<=vpRail.y+vpRail.h;
    const elf=labels.find(label=>label.text==='My shift is over!');
    const banner=labels.find(label=>label.text===flyby.banner);
    assert.ok(elf&&isRail(elf),'elf caption must be outside both cameras');
    assert.ok(banner&&banner.y>=vpAlley.y&&banner.y<=vpAlley.y+vpAlley.h);
    assert.ok(!labels.some(label=>label.text==='SANTA'),'give the elf the first beat');
    t.step(56);sim.draw();
    const santa=labels.find(label=>label.text==='SANTA');
    assert.ok(santa&&isRail(santa),'Santa answers in the same reserved strip');
    assert.ok(!labels.some(label=>label.text==='My shift is over!'),'one dialogue at a time');
  }
  console.log('PASS: a single portrait, landscape and desktop caption strip, including Santa replies during a visible flyby');
}

function dynamicViewportAndFrameTest(){
  const vv={width:390,height:750,offsetTop:0,scale:1,addEventListener(){}};
  const h=makeHarness(390,570,3,checkedCanvas,5271,{window:{innerWidth:390,innerHeight:844,visualViewport:vv}});
  const t=h.t,n=h.nodes;h.click('btnSplashPlay');
  const cx=h.canvas.getContext('2d');t.loop(0);const draws=cx.clearCalls,tick=t.get().tick;
  t.loop(1000/120);assert.equal(cx.clearCalls,draws,'120 Hz duplicate frame must not redraw');
  t.loop(1000/60);assert.equal(t.get().tick,tick+1);assert.equal(cx.clearCalls,draws+1);
  t.loop(25);assert.equal(cx.clearCalls,draws+1);
  h.click('btnScorecard');
  vv.height=392;vv.offsetTop=60;
  h.resize(390,212,3,390,844);
  assert.equal(root(h).style.values['--app-viewport-height'],'392px');
  assert.equal(root(h).style.values['--app-viewport-top'],'60px');
  assert.ok(n.get('scorecardModal').classList.contains('open'));
  assert.equal(t.get().appViewport.profile,'portrait');
  vv.scale=2;vv.height=196;h.resize(390,212,3,390,844);
  assert.equal(root(h).style.values['--app-viewport-height'],'392px');
  vv.scale=1;vv.height=750;vv.offsetTop=0;h.resize(390,570,3,390,844);
  assert.equal(root(h).style.values['--app-viewport-top'],'0px');
  h.click('closeScorecardBtn');assert.equal(t.get().inputBlocked,false);
  // Rotate twice during the same actual shot: scoring, ball and simulation
  // remain identical to a match that never resized.
  const a=hmake(390,570,390,750),b=hmake(800,480,1366,768);
  for(const sim of [a,b]){sim.click('btnSplashPlay');shot(sim,.18,0,0,.95);sim.t.step(32);}
  a.resize(620,349,3,932,430);
  for(const sim of [a,b])sim.t.step(21);
  a.resize(390,570,3,390,750);
  for(const sim of [a,b])finish(sim);
  assert.equal(JSON.stringify(a.t.get().rolls),JSON.stringify(b.t.get().rolls));
  assert.equal(JSON.stringify(a.t.get().pins),JSON.stringify(b.t.get().pins));
  console.log('PASS: visual-viewport shifts and zoom, no duplicate 120Hz draws, identical live roll/scoring through portrait→landscape→portrait');
}

profileTest();cameraTest();touchAndResizeTest();practiceSheetTest();captionRailTest();dynamicViewportAndFrameTest();
