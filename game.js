(() => {
  'use strict';

  // =========================================================================
  // 1. CANVAS, VIEWPORTS & SETTINGS
  // =========================================================================
  const canvas = document.getElementById('gameCanvas');
  const stage = document.getElementById('gameStage');
  const gameShell = document.getElementById('gameShell');
  const splashOverlay = document.getElementById('splashOverlay');
  const menuDrawer = document.getElementById('menuDrawer');
  const ctx = canvas.getContext('2d');
  const Gfx = window.NorthPoleGraphics;
  const Viewport = window.NorthPoleViewport;
  const Lodge = window.NorthPoleLodge;
  const LANE = {
    halfW: 1.55,
    gutterW: 0.42,
    headPinZ: 17.0,
    pitZ: 20.6
  };

  // Arcade contact tuning. World units match the visible ball and planted
  // elf footprint; a hit needs actual swept contact *and* enough normal impulse.
  const PIN_PHYSICS = Object.freeze({
    ballRadius:.235, pinRadius:.205,
    ballMass:6.5, ballRestitution:.16, ballToppleImpulse:.070,
    pinRestitution:.40, pinToppleImpulse:.042,
    pinDrag:.925, weakBounce:.15, wallBounce:.20,
    contactEpsilon:.001, stopSpeed:.012, maxBallTicks:210
  });

  const STATE = {
    POSITION: 0,
    AIM: 1,
    POWER: 2,
    THROWING: 3,
    ROLLING: 4,
    SETTLING: 5,
    PINSETTER: 6,
    GAMEOVER: 7,
    GAG_HOLD: 8,
    BEAR_PICKUP: 9
  };

  // 60 Hz: turn for 0.2s, hold the joke for 1.6s, return for 0.2s.
  // This is deliberately a simulation timer, never a wall-clock timeout.
  const MOON_TIMING = Object.freeze({turnIn:12,hold:96,turnOut:12});
  const MISFIRE_TIMING = Object.freeze({
    starts:Object.freeze([0,22,44]), captionAt:54, recoverAt:120, total:144
  });
  const LANE_REACTION_TICKS = 114;
  // Occasional physical steps, not a continuously moving rack. The dodge
  // starts early enough for the player to see it before any pin contact.
  const CREW_TIMING = Object.freeze({
    firstShuffle:330, firstShuffleSpread:151,
    shuffleGap:600, shuffleGapSpread:241, shuffle:84, shuffleRange:.130,
    dodgeGap:5, dodgeGapSpread:3, dodgeZ:4.25,
    windup:8, dodgeStep:14, dodgeSettle:10, dodgeRange:.160
  });
  const BEAR_TIMING = Object.freeze({approach:56,lift:28,exit:56,demoSettle:48});
  const BANTER_TIMING = Object.freeze({
    reactionLead:44,bird:112,'double-bird':120,belch:94,raspberry:96,gas:100
  });
  const BANTER_LEVELS = Object.freeze({
    classic:{first:105,firstSpread:76,gap:210,gapSpread:121,reaction:.70,bird:.80,double:.28},
    uncensored:{first:65,firstSpread:66,gap:145,gapSpread:96,reaction:.92,bird:.86,double:.53}
  });
  const SANTA_TIMING = Object.freeze({first:2,firstSpread:3,gap:4,gapSpread:3,total:132,voiceAt:34});
  const renderer = Gfx.createRenderer(ctx, LANE, STATE);
  const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reducedMotion = !!(motionQuery && motionQuery.matches);
  if (motionQuery && motionQuery.addEventListener) {
    motionQuery.addEventListener('change', e => { reducedMotion = e.matches; redrawRequested = true; });
  }
  let W=0,H=0,dpr=1;
  let isPortrait=false,vpAlley=null,vpPin=null,vpRail=null,appViewport=null;
  let resizeObserver=null,resizePending=false,redrawRequested=true;

  function resizeCanvas(){
    // First fit all fixed UI to the current visual viewport. Then measure
    // the actual stage left over by header, safe areas and thumb controls.
    const previous=appViewport,next=Viewport.measure(window,document,previous);
    const layoutChanged=!previous||previous.profile!==next.profile;
    if(!previous||previous.height!==next.height||previous.top!==next.top||layoutChanged)Viewport.apply(document,next);
    appViewport=next;
    const rect=stage.getBoundingClientRect();
    const width=Math.max(1,Math.round(rect.width)),height=Math.max(1,Math.round(rect.height));
    const scale=Math.max(1,Math.min(window.devicePixelRatio||1,2,Math.sqrt(8e6/(width*height))));
    if(width===W&&height===H&&scale===dpr&&!layoutChanged)return;
    // Never leave a finger/held nudge paired with a camera that just rotated.
    if(W>0)releaseInput();
    W=width;H=height;dpr=scale;
    canvas.width=Math.max(1,Math.round(W*dpr));
    canvas.height=Math.max(1,Math.round(H*dpr));
    ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    const v=Gfx.layout(W,H,LANE,next.profile,previous?.profile===next.profile?isPortrait:null);
    isPortrait=v.portrait;vpAlley=v.alley;vpPin=v.pin;vpRail=v.rail;
    renderer.invalidate();redrawRequested=true;
  }
  function scheduleResize(){
    if(resizePending)return;
    resizePending=true;
    requestAnimationFrame(()=>{resizePending=false;resizeCanvas();});
  }

  function haptic(ms = 18) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }

  // Persisted Game Options (Crudeness, Gore, Splash)
  const GAME_OPTS_KEY = 'elf_bowling_opts_v1';
  const gameSettings = {
    crudeness: 'classic', // 'tame' | 'classic' | 'uncensored'
    gore: 'classic',      // 'off' | 'classic' | 'extra'
    splashOpen: true
  };
  let gameMode = 'classic'; // 'classic' | 'sandbox'
  let sessionStarted = false;

  try {
    const savedOpts = JSON.parse(localStorage.getItem(GAME_OPTS_KEY) || '{}');
    if (['tame', 'classic', 'uncensored'].includes(savedOpts.crudeness)) gameSettings.crudeness = savedOpts.crudeness;
    if (['off', 'classic', 'extra'].includes(savedOpts.gore)) gameSettings.gore = savedOpts.gore;
  } catch (e) {}
  function saveGameSettings() {
    try {
      localStorage.setItem(GAME_OPTS_KEY, JSON.stringify({
        crudeness: gameSettings.crudeness,
        gore: gameSettings.gore
      }));
    } catch (e) {}
  }

  // =========================================================================
  // 2. AUDIO ENGINE + LAYERED SFX + CUSTOM WAV STUDIO (#5)
  // =========================================================================
  const WAV_SLOTS = [
    { key: 'elfLaugh', label: 'Elf laughter / banter' },
    { key: 'elfHit', label: 'Bowling impact / clatter' },
    { key: 'gutter', label: 'Gutterball sting' },
    { key: 'moon', label: 'Mooning prank' },
    { key: 'fart', label: 'Spring misfire' },
    { key: 'santaGrunt', label: 'Santa throw grunt' },
    { key: 'strike', label: 'Strike sting' },
    { key: 'commentary', label: 'Sponsor radio / commentary' },
    { key: 'music', label: 'Background music (loop)' }
  ];
  const AudioSys=window.NorthPoleAudio.create();
  let wavRevision=0;
  const wavSlotRevisions={};
  const customMemory=()=>Object.values(AudioSys.customBuffers).flat().reduce((n,b)=>n+b.length*b.numberOfChannels*4,0);

  // The pre-Sound Desk silent solver advanced its seeded random sequence
  // once for a domino hit, twice for a direct ball hit. Keep that sequence
  // for the approved physics profile. The actual audio RNG is now private.
  function emitPinImpact(big,x=0,speed=.22){
    if(big)Math.random();
    Math.random();
    AudioSys.playPinHit(big,x,speed);
  }

  function syncSoundDesk(){
    const status=document.getElementById('audioStatus');
    if(status)status.textContent=AudioSys.status();
    const tracks=AudioSys.customNames.music||[],title=document.getElementById('soundtrackTitle'),meta=document.getElementById('soundtrackMeta');
    if(title)title.textContent=tracks.length===1?tracks[0]:tracks.length>1?`${tracks.length} local tracks`:'Last Call at the North Pole';
    if(meta)meta.textContent=tracks.length?'CUSTOM JUKEBOX / SESSION':'LANTERN LODGE JUKEBOX · 108 BPM';
    for(const [id,label,on] of [
      ['btnLabSfx','SFX',AudioSys.sfxOn],['btnLabMusic','Music',AudioSys.musicOn],
      ['btnVoiceToggle','Dialogue',AudioSys.voiceOn],['btnAmbienceToggle','Atmosphere',AudioSys.ambienceOn]
    ]){
      const button=document.getElementById(id);
      if(!button)continue;
      button.textContent=`${label}: ${on?'ON':'OFF'}`;
      button.setAttribute('aria-pressed',String(on));
      button.className='wav-btn '+(on?'test':'clear');
    }
    const enable=document.getElementById('btnLodgeAudio');
    if(enable){
      const running=AudioSys.ctx?.state==='running';
      enable.textContent=running?`♫ Sound: ${AudioSys.musicOn||AudioSys.sfxOn?'ON':'OFF'}`:'♫ Enable sound';
      enable.setAttribute('aria-pressed',String(!!running&&(AudioSys.musicOn||AudioSys.sfxOn)));
    }
  }
  AudioSys.onStatus=syncSoundDesk;
  function auditionOptions(){
    return {mode:gameSettings.crudeness,sponsor:SponsorDirector.currentMenu()};
  }

  function renderWavStudio() {
    const controls={master:'Master',sfx:'Sfx',music:'Music',voice:'Voice',ambience:'Ambience'};
    for(const [key,suffix] of Object.entries(controls)){
      const input=document.getElementById('vol'+suffix);
      input.value=Math.round(AudioSys.vols[key]*100);
      document.getElementById('vol'+suffix+'Val').textContent=`${input.value}%`;
    }
    syncSoundDesk();
    const container=document.getElementById('wavSlotsContainer');
    container.innerHTML='';
    WAV_SLOTS.forEach(slot=>{
      const names=AudioSys.customNames[slot.key]||[],row=document.createElement('div');
      row.className='wav-slot';
      row.innerHTML=`
        <div class="wav-info"><div class="wav-title">${slot.label}</div><div class="wav-sub"></div></div>
        <div class="wav-actions">
          <label class="wav-btn">Load<input type="file" accept="audio/*" multiple style="display:none" /></label>
          <button class="wav-btn test" type="button">Test</button>
          <button class="wav-btn clear" type="button" aria-label="Clear this audio slot">×</button>
        </div>`;
      const detail=row.querySelector('.wav-sub');
      detail.textContent=names.length?`${names.length} file(s): ${names.join(', ')}`:'Original lodge sound bank';
      const input=row.querySelector('input');
      input.addEventListener('change',async e=>{
        AudioSys.init();
        const files=Array.from(e.target.files||[]);
        if(!files.length||!AudioSys.ctx)return;
        const revision=wavRevision,slotRevision=wavSlotRevisions[slot.key]||0;
        const decoded=[],fileNames=[];
        const free=Math.max(0,6-(AudioSys.customBuffers[slot.key]||[]).length);
        let memory=customMemory();
        for(const f of files.slice(0,free)){
          try{
            if(f.size>16*1024*1024)continue;
            const buf=await AudioSys.decodeAudioData(await f.arrayBuffer());
            if(!Number.isFinite(buf.duration)||buf.duration<=0||buf.duration>(slot.key==='music'?180:18)||buf.numberOfChannels>2)continue;
            const size=buf.length*buf.numberOfChannels*4;
            if(memory+size>40*1024*1024)continue;
            memory+=size;decoded.push(buf);fileNames.push(f.name);
          }catch(_){}
        }
        if(revision!==wavRevision||slotRevision!==(wavSlotRevisions[slot.key]||0))return;
        // Recheck the budget when the asynchronous decode finishes: another
        // slot may have loaded audio while this file picker was open.
        const buffers=(AudioSys.customBuffers[slot.key]||[]).slice(),names=(AudioSys.customNames[slot.key]||[]).slice();
        let loaded=0;memory=customMemory();
        for(let i=0;i<decoded.length&&buffers.length<6;i++){
          const buf=decoded[i],size=buf.length*buf.numberOfChannels*4;
          if(memory+size>40*1024*1024)continue;
          memory+=size;buffers.push(buf);names.push(fileNames[i]);loaded++;
        }
        if(loaded){
          AudioSys.customBuffers[slot.key]=buffers;AudioSys.customNames[slot.key]=names;
          if(slot.key==='music'){AudioSys.stopMusic();AudioSys.startMusic();}
          renderWavStudio();
        }
        document.getElementById('wavImportStatus').textContent=loaded===files.length?
          `Loaded ${loaded} local clip(s).`:
          `Loaded ${loaded} of ${files.length}. Files can be unsupported or over the session limits.`;
      });
      row.querySelector('.test').addEventListener('click',()=>{
        AudioSys.audition('slot',{...auditionOptions(),slot:slot.key});
      });
      row.querySelector('.clear').addEventListener('click',()=>{
        wavSlotRevisions[slot.key]=(wavSlotRevisions[slot.key]||0)+1;
        AudioSys.stopPreview();AudioSys.clearCustom(slot.key);
        renderWavStudio();
      });
      container.appendChild(row);
    });
  }

  // =========================================================================
  // 3. LOCAL TOP-10 LEADERBOARD & MATCH STATS (#6)
  // =========================================================================
  const LB_KEY = 'elf_bowling_lb_v1';
  const BEST_KEY = 'elf_bowling_best_v1';
  const DEFAULT_LB = [
    { name: 'Mrs. Claus', score: 214 },
    { name: 'Rudolph', score: 188 },
    { name: 'Frosty', score: 162 },
    { name: 'Coppercap', score: 135 },
    { name: 'Juniper', score: 112 }
  ];

  let matchStats = {
    strikes: 0,
    spares: 0,
    gutters: 0,
    reindeerBonks: 0,
    frogsSquished: 0,
    decapitations: 0,
    bearSnatches: 0
  };
  function resetMatchStats() {
    matchStats = {
      strikes: 0,
      spares: 0,
      gutters: 0,
      reindeerBonks: 0,
      frogsSquished: 0,
      decapitations: 0,
      bearSnatches: 0
    };
  }

  function loadScores() {
    try {
      const raw = localStorage.getItem(LB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) {
          const valid = parsed.filter(row => row && typeof row.name === 'string' &&
            Number.isInteger(row.score) && row.score >= 0 && row.score <= 300)
            .map(row => ({name: row.name.slice(0,14), score: row.score, isMe: row.isMe === true}));
          return valid.sort((a,b) => b.score-a.score).slice(0,10);
        }
      }
    } catch (e) {}
    return DEFAULT_LB.slice();
  }
  function personalBest(){
    let best=loadScores().filter(row=>row.isMe).reduce((max,row)=>max===null?row.score:Math.max(max,row.score),null);
    try{
      const raw=localStorage.getItem(BEST_KEY);
      const stored=Number(raw);
      if(raw!==null&&raw!==''&&Number.isInteger(stored)&&stored>=0&&stored<=300)best=best===null?stored:Math.max(best,stored);
    }catch(e){}
    return best;
  }
  function recordPersonalBest(score){
    const previous=personalBest();
    if(previous!==null&&score<=previous)return false;
    try{localStorage.setItem(BEST_KEY,String(score));}catch(e){}
    return true;
  }
  function saveScore(name, score) {
    recordPersonalBest(score);
    const list = loadScores();
    list.push({ name: (name || 'SANTA').trim().slice(0, 14) || 'SANTA', score, isMe: true });
    list.sort((a, b) => b.score - a.score);
    const top10 = list.slice(0, 10);
    try { localStorage.setItem(LB_KEY, JSON.stringify(top10)); } catch (e) {}
    return top10;
  }
  function buildShareText(finalScore) {
    return [
      `🎳 NORTH POLE STRIKE! — Winter Arcade — Score: ${finalScore}`,
      `⚡ Strikes: ${matchStats.strikes} | 🎯 Spares: ${matchStats.spares} | 🕳️ Gutters: ${matchStats.gutters}`,
      `🦌 Deer Bumps: ${matchStats.reindeerBonks} | Spring Hits: ${matchStats.frogsSquished} | Cap Pops: ${matchStats.decapitations} | Bear Pickups: ${matchStats.bearSnatches}`
    ].join('\n');
  }
  function renderLeaderboard(pendingScore = null) {
    const submitArea = document.getElementById('lbSubmitArea');
    const finalMsg = document.getElementById('lbFinalMsg');
    const statsGrid = document.getElementById('lbStatsGrid');
    const copyBtn = document.getElementById('btnCopySummary');

    if (pendingScore !== null) {
      submitArea.style.display = 'block';
      finalMsg.textContent = `Match Complete! Final Score: ${pendingScore}`;
      const tiles = [
        { n: matchStats.strikes, l: '⚡ Strikes' },
        { n: matchStats.spares, l: '🎯 Spares' },
        { n: matchStats.gutters, l: '🕳️ Gutters' },
        { n: matchStats.reindeerBonks, l: '🦌 Bonks' },
        { n: matchStats.frogsSquished, l: 'Spring hits' },
        { n: matchStats.decapitations, l: 'Cap pops' },
        { n: matchStats.bearSnatches, l: 'Bear pickups' }
      ];
      statsGrid.innerHTML = tiles.map(t =>
        `<div class="stat-tile"><div class="stat-num">${t.n}</div><div class="stat-lbl">${t.l}</div></div>`
      ).join('');
      if (copyBtn) copyBtn.textContent = '📋 Copy Score Summary';
    } else {
      submitArea.style.display = 'none';
    }

    const list = loadScores();
    const el = document.getElementById('lbList');
    el.innerHTML = '';
    list.forEach((row, idx) => {
      const div = document.createElement('div');
      div.className = 'lb-row' + (row.isMe ? ' me' : '');
      const rank = document.createElement('span');
      rank.className='lb-rank'+(idx<3?' podium':'');
      rank.textContent=String(idx+1).padStart(2,'0');
      const name = document.createElement('span');
      name.className='lb-name';
      name.textContent = row.name+(row.isMe?' · YOU':'');
      const score = document.createElement('span');
      score.className='lb-points';
      score.textContent = String(row.score);
      div.appendChild(rank);
      div.appendChild(name);
      div.appendChild(score);
      el.appendChild(div);
    });
  }

  // =========================================================================
  // 4. WORLD STATE
  // =========================================================================
  let gameState = STATE.POSITION;
  let tick = 0;
  let santaX = 0;
  let holdDir = 0;
  let aimVal = 0;
  let aimDir = 1;
  let spinVal = 0;
  let powerVal = 0.2;
  let powerDir = 1;
  let throwAnim = 0;
  let releaseAge = 0;
  let settleTimer = 0;
  let hitStopTimer = 0;
  let shakeTimer = 0;
  let shakeAmp = 0;

  let rolls = [];
  let frameIndex = 0;
  let rollInFrame = 0;
  let pinsBeforeRoll = 10;
  let strikeStreak = 0;
  let gutterStreak = 0;
  let pendingScoreSave = null;
  let gagSequence = null;
  let practiceBearDemo = false;

  const ball = {
    active: false,
    x: 0,
    y: 0.28,
    z: 0.5,
    vx: 0,
    vz: 0,
    rot: 0,
    inGutter: false,
    hitAnyPin: false,
    rollAge: 0,
    trail: []
  };

  let pins = [];
  let particles = [];
  let callouts = [];
  const snowFlakes = Array.from({ length: 42 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 1.2 + Math.random() * 2.2,
    vx: (Math.random() - 0.5) * 0.0008,
    vy: 0.001 + Math.random() * 0.0018
  }));

  // =========================================================================
  // 5. TAUNTS, CRUDENESS FILTER & CAPTIONS
  // =========================================================================
  // Original clockwork-lodge quips; preserve the persisted intensity options.
  const TAUNT_POOLS = {
    tame: ['Wind us up, buttercup!', 'A little left, boss!', 'Hot cocoa break?', 'Can you ring the bell?', 'That was a close one!', 'Maple lane, steady aim.'],
    classic: ['Kiss my jingle bells!', 'Nice roll, butterball!', 'My butt is on overtime!', 'Shove it, Santa!', 'You bowl like a reindeer!', 'That roll stank!', 'Ho ho horrible!', 'You owe me a beer!'],
    uncensored: ['Kiss my ass, Santa!', 'Nice aim, jackass!', 'Piss off, fat man!', 'What a shit shot!', 'Screw this shift!', 'Shove it up your stocking!', 'My ass is on overtime!', 'Go polish your bowling balls!']
  };
  const RUDE_LINES={
    classic:{
      bird:['Kiss my bells!', 'Shove it, Santa!', 'Here, have a finger!', 'Nice aim, dipstick!'],
      'double-bird':['Two for the boss!', 'Double your trouble!', 'Both hands, fat man!'],
      belch:['BRAAAP! Cocoa?!', 'Lunch comes up again!', 'Excuuuse me!'],
      raspberry:['PFFFFT!', 'Nyah, nice try!', 'Boo, butterball!'],
      gas:['That one was free!', 'Who cut the cheese?', 'Fresh air, boss?']
    },
    uncensored:{
      bird:['Kiss my ass!', 'Piss off, Santa!', 'Get stuffed!', 'Nice shot, jackass!'],
      'double-bird':['Double screw you!', 'Two fingers for you!', 'Take that, fat man!'],
      belch:['BRAAAP! Damn beer!', 'That tasted like crap!', 'More beer, dammit!'],
      raspberry:['PFFFFT! Bite me!', 'Nice try, jackass!'],
      gas:['My ass says hello!', 'Smell that, Santa?', 'That shit was ripe!']
    }
  };

  let activeTaunt = null;
  let tauntCooldown = 160;

  function pickTauntLine() {
    const pool = TAUNT_POOLS[gameSettings.crudeness] || TAUNT_POOLS.classic;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function triggerTaunt(text, pinId = null, force = false, options = {}) {
    if (!force && (activeTaunt || tauntCooldown > 0)) return;
    if (!force && ComedyDirector.skyEvent && ComedyDirector.skyEvent.type === 'rudolph') return;
    const standing = pins.filter(p => p.standing && !p.cleared && !p.snatched);
    if (!standing.length) return;
    const speaker = (pinId !== null ? pins.find(p => p.id === pinId) : null) ||
      standing[Math.floor(Math.random() * standing.length)];
    activeTaunt = {
      text: text || pickTauntLine(),
      pinId: speaker.id,
      startedAt: tick,
      timer: options.timer??260,
      fade: options.fade??60,
      fadeTotal:options.fade??60,
      crude:options.crude===true||(!text&&gameSettings.crudeness!=='tame')
    };
    tauntCooldown = 280;
    const spoke=options.speak!==false&&!AudioSys.hasCustom('elfLaugh')&&
      AudioSys.speak(activeTaunt.text,false,{priority:force?3:1,idle:!force,pinId:speaker.id,pan:AudioSys.pan(speaker.x)});
    if(!spoke&&options.sound!==false&&!AudioSys.voiceBusy())AudioSys.playTaunt(speaker.x);
    return activeTaunt;
  }

  function spawnParticles(x, y, z, color, count = 10) {
    const room = Math.max(0, 144 - particles.length);
    for (let i = 0; i < Math.min(count, room); i++) {
      particles.push({
        x, y, z,
        vx: (Math.random() - 0.5) * 0.14,
        vy: 0.05 + Math.random() * 0.14,
        vz: (Math.random() - 0.5) * 0.14,
        color,
        size: 2.5 + Math.random() * 3.5,
        life: 32 + Math.floor(Math.random() * 20)
      });
    }
  }

  function addCallout(text, color = '#fde047', life = 82) {
    if (callouts.length >= 8) callouts.shift();
    callouts.push({ text, color, life });
    if (/STRIKE|SPARE|TURKEY/.test(text)) {
      // Small matching confetti burst gives the result animation a distinct beat.
      spawnParticles(-.45, .85, LANE.headPinZ, '#ecc37d', 8);
      spawnParticles(.45, .85, LANE.headPinZ, '#9acabd', 8);
      spawnParticles(0, 1.1, LANE.headPinZ, '#d9776a', 6);
    }
  }

  function triggerShake(amp = 6, dur = 14) {
    shakeAmp = Math.max(shakeAmp, amp);
    shakeTimer = Math.max(shakeTimer, dur);
  }

  // =========================================================================
  // 6. CENTRALIZED COMEDY DIRECTOR (SKY, LANE & POLAR BEAR)
  // =========================================================================
  function shuffleBag(items) {
    const a = items.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const SponsorDirector={
    menuCursor:0,flybyCursor:3,
    currentMenu(){return Lodge.at(this.menuCursor,gameSettings.crudeness);},
    nextMenu(){
      this.menuCursor=(this.menuCursor+1)%Lodge.available(gameSettings.crudeness).length;
      this.renderMenu();
    },
    nextFlyby(){
      const ad=Lodge.at(this.flybyCursor,gameSettings.crudeness);
      this.flybyCursor++;
      return ad;
    },
    renderMenu(){
      const ad=this.currentMenu();
      const badge=document.getElementById('sponsorBadge');
      badge.textContent=ad.badge;badge.style.backgroundColor=ad.accent;
      document.getElementById('sponsorName').textContent=ad.name;
      document.getElementById('sponsorTagline').textContent=ad.tagline;
    },
    modeChanged(){
      this.renderMenu();
      const e=ComedyDirector.skyEvent;
      if(e?.type==='rudolph'&&e.sponsor&&!Lodge.allowed(e.sponsor,gameSettings.crudeness)){
        e.sponsor=this.nextFlyby();e.banner=e.sponsor.banner;
      }
    }
  };

  const ComedyDirector = {
    skyEvent: null,
    laneEvent: null,
    bearEvent: null,
    skyBag: [],
    laneBag: [],
    cooldown: 240,

    nextSkyType() {
      if (!this.skyBag.length) this.skyBag = shuffleBag(['rudolph', 'sleigh', 'toboggan', 'yeti']);
      return this.skyBag.pop();
    },
    nextLaneType() {
      if (!this.laneBag.length) this.laneBag = shuffleBag(['reindeer', 'rabbit', 'frog']);
      return this.laneBag.pop();
    },
    spawnSkyEvent(forcedType = null) {
      const type = forcedType || this.nextSkyType();
      if (type === 'rudolph') {
        const sponsor=SponsorDirector.nextFlyby();
        this.skyEvent = { type, x: -0.18, y: 0.105, t: 0, banner:sponsor.banner,sponsor };
      } else if (type === 'sleigh') {
        this.skyEvent = { type, x: 1.15, y: 0.24, t: 0 };
      } else if (type === 'toboggan') {
        this.skyEvent = { type, x: -0.12, y: 0.26, t: 0, crashed: false, crashT: 0 };
      } else {
        this.skyEvent = { type: 'yeti', x: 0.14 + Math.random() * 0.72, y: 0.25, t: 0 };
      }
      this.cooldown = 420;
    },
    spawnLaneEvent(forcedType = null) {
      const type = forcedType || this.nextLaneType();
      if (type === 'reindeer') {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.laneEvent = {
          type,
          side,
          x: side * (LANE.halfW + LANE.gutterW * 0.65),
          z: 9.2 + Math.random() * 3.2,
          t: 0,
          pooped: false,
          knockedOut: false
        };
      } else if (type === 'rabbit') {
        const dir = Math.random() < 0.5 ? 1 : -1;
        this.laneEvent = {
          type,
          dir,
          x: -dir * (LANE.halfW + 1.4),
          z: 8.5 + Math.random() * 4.5,
          t: 0
        };
      } else {
        const dir = Math.random() < 0.5 ? 1 : -1;
        this.laneEvent = {
          type: 'frog',
          dir,
          x: -dir * (LANE.halfW + 1.1),
          z: 10.0 + Math.random() * 3.8,
          t: 0,
          squished: false
        };
      }
      this.cooldown = 360;
    },
    update() {
      // Sky event
      if (this.skyEvent) {
        const e = this.skyEvent;
        e.t++;
        if (e.type === 'rudolph') {
          e.x += 0.0030;
          // Cue the bell pass as Rudolph becomes visible. At most one
          // low-priority ad per flight; never speak over a rolling ball.
          if(e.t===84||e.t===220||e.t===410)AudioSys.playBells(e.x*2-1);
          if(e.t===84&&gameState<=STATE.POWER)AudioSys.playSponsor(e.sponsor,e.x*2-1);
          if (e.x > 1.69) this.skyEvent = null;
        } else if (e.type === 'sleigh') {
          e.x -= 0.0028;
          if(e.t===78||e.t===260)AudioSys.playBells(e.x*2-1);
          if (e.x < -0.35) this.skyEvent = null;
        } else if (e.type === 'toboggan') {
          if (!e.crashed) {
            e.x += 0.0036;
            if (e.x > 0.72) {
              e.crashed = true;
              AudioSys.playBonk();
            }
          } else {
            e.crashT++;
            if (e.crashT > 150) this.skyEvent = null;
          }
        } else if (e.type === 'yeti') {
          if (e.t > 210) this.skyEvent = null;
        }
      }

      // Lane event
      if (this.laneEvent) {
        const d = this.laneEvent;
        d.t++;
        if (d.type === 'reindeer') {
          if (!d.pooped && d.t === 110 && !d.knockedOut) {
            d.pooped = true;
            if (gameSettings.crudeness !== 'tame') AudioSys.playFart();
          }
          if (d.t > (d.knockedOut ? 220 : 420)) this.laneEvent = null;
        } else if (d.type === 'rabbit') {
          d.x += d.dir * 0.028;
          if (Math.abs(d.x) > LANE.halfW + 2.2) this.laneEvent = null;
        } else if (d.type === 'frog') {
          if (!d.squished) {
            d.x += d.dir * 0.014;
            if (Math.abs(d.x) > LANE.halfW + 1.8) this.laneEvent = null;
          } else if (d.t > 220) {
            this.laneEvent = null;
          }
        }
      }

      // Schedule next spectacle cleanly when stage is quiet
      if (!this.skyEvent && !this.laneEvent && !this.bearEvent && gameState <= STATE.POWER) {
        this.cooldown--;
        if (this.cooldown <= 0) {
          if (Math.random() < 0.56) this.spawnSkyEvent();
          else this.spawnLaneEvent();
        }
      }
    }
  };

  const unit = t => Math.max(0,Math.min(1,t));
  const smoothUnit = t => {t=unit(t);return t*t*(3-2*t);};
  const blend = (a,b,t) => a+(b-a)*t;
  const SHUFFLE_STEPS = [[0,0],[9,0],[25,1],[36,1],[53,-.55],[65,-.55],[CREW_TIMING.shuffle,0]];
  function shuffleOffset(age) {
    for(let i=1;i<SHUFFLE_STEPS.length;i++){
      const [end,next]=SHUFFLE_STEPS[i],[start,previous]=SHUFFLE_STEPS[i-1];
      if(age<=end)return blend(previous,next,smoothUnit((age-start)/(end-start)));
    }
    return 0;
  }

  // Movement scheduling uses its own small RNG; choosing a gag doesn't
  // consume additional samples from the tuned impact/particle simulation.
  const ElfDirector = {
    rng:1, shuffleWait:CREW_TIMING.firstShuffle, dodgeWait:CREW_TIMING.dodgeGap,
    move:null, used:false, dodgeArmed:false, forceDodge:false,
    random(){
      this.rng=(Math.imul(this.rng,1664525)+1013904223)>>>0;
      return this.rng/4294967296;
    },
    gap(base,spread){return base+Math.floor(this.random()*spread);},
    reset(){
      this.rng=((pins[0]?.wobblePhase||1)*1e8)>>>0;
      this.shuffleWait=this.gap(CREW_TIMING.firstShuffle,CREW_TIMING.firstShuffleSpread);
      this.dodgeWait=this.gap(CREW_TIMING.dodgeGap,CREW_TIMING.dodgeGapSpread);
      this.beginTurn();
    },
    firstBall(){return pinsBeforeRoll===10&&rollInFrame===0;},
    stop(){
      if(this.move)this.move.pin.movePose=null;
      this.move=null;
    },
    beginTurn(){
      this.stop();
      this.used=false;this.dodgeArmed=false;this.forceDodge=false;
    },
    startShuffle(){
      if(!this.firstBall()||this.used||this.forceDodge||this.move||gameState>STATE.POWER)return false;
      const candidates=pins.filter(p=>p.standing&&!p.cleared&&!p.snatched&&!p.gag&&!p.rockTicks&&!p.gesture);
      if(!candidates.length)return false;
      // Favor the exposed elves whose feet can actually be seen from the
      // pin camera; a lurch buried behind the head elf reads like a glitch.
      const exposed=candidates.filter(p=>p.id<3||[3,5,6,9].includes(p.id));
      const pool=exposed.length?exposed:candidates;
      const pin=pool[Math.floor(this.random()*pool.length)];
      const side=pin.homeX===0?(this.random()<.5?-1:1):Math.sign(pin.homeX);
      this.move={kind:'shuffle',pin,side,origin:pin.x,age:0};
      AudioSys.playMutter(pin.x);
      this.used=true;
      this.shuffleWait=this.gap(CREW_TIMING.shuffleGap,CREW_TIMING.shuffleGapSpread);
      if(gameMode==='sandbox')updateControlsUI();
      return true;
    },
    freezeForThrow(){
      // A click never teleports a shuffling elf back to its spot. Settle the
      // body at the exact visible footprint during Santa's release wind-up.
      const m=this.move;
      if(m&&m.kind==='shuffle'){
        m.kind='landing';m.age=0;m.pose={...(m.pin.movePose||{lean:0,hop:0,stride:0,flail:0})};
      }
    },
    armThrow(){
      this.dodgeArmed=false;
      if(this.firstBall()){
        const due=--this.dodgeWait<=0;
        if(due||this.forceDodge){
          this.dodgeArmed=!this.used;
          this.dodgeWait=this.gap(CREW_TIMING.dodgeGap,CREW_TIMING.dodgeGapSpread);
        }
      }
      this.forceDodge=false;
    },
    queueDodge(){
      if(!this.firstBall()||this.used||this.move)return false;
      this.forceDodge=!this.forceDodge;
      return true;
    },
    threatenedPin(){
      // Project the actual curved ball path until its first potential contact.
      // No reaction to gutterballs or to a pin which the shot would miss.
      const projected={x:ball.x,z:ball.z,vx:ball.vx,vz:ball.vz,inGutter:ball.inGutter,hitAnyPin:false};
      const radius=PIN_PHYSICS.ballRadius+PIN_PHYSICS.pinRadius;
      for(let i=0;i<90&&projected.z<LANE.pitZ;i++){
        const from={x:projected.x,z:projected.z};
        stepBallPath(projected,spinVal);
        if(projected.inGutter)return null;
        const hit=firstStandingContact(from,projected.x-from.x,projected.z-from.z,radius);
        if(hit){
          // Compare at the pin's depth so the step is away from, not into,
          // the incoming ball's center line.
          const lineX=projected.x+(hit.pin.z-projected.z)*projected.vx/Math.max(.01,projected.vz);
          const offset=hit.pin.x-lineX;
          return {pin:hit.pin,side:Math.abs(offset)<.018?(this.random()<.5?-1:1):Math.sign(offset)};
        }
      }
      return null;
    },
    startDodge(){
      const target=this.threatenedPin();
      if(!target)return false;
      const {pin,side}=target;
      this.move={kind:'dodge',pin,side,origin:pin.x,age:0};
      this.used=true;
      BanterDirector.drop(pin);
      pin.gag='scream';pin.gagTimer=46;
      AudioSys.playDodge(pin.x);
      return true;
    },
    advance(){
      const m=this.move;
      if(!m)return;
      const {pin,side}=m;
      if(!pin.standing||pin.cleared||pin.snatched){this.stop();return;}
      const age=++m.age,c=CREW_TIMING;
      let target=pin.x,lean=0,hop=0,stride=0,flail=0;
      if(m.kind==='shuffle'){
        target=m.origin+side*c.shuffleRange*shuffleOffset(age);
        const envelope=Math.sin(Math.PI*unit(age/c.shuffle));
        const stepping=unit(Math.abs(target-pin.x)/.010);
        stride=Math.sin(age*.40)*stepping;
        lean=side*Math.sin(age*.108)*.20*envelope;
        hop=Math.abs(stride)*.035;
        flail=.90*envelope;
      }else if(m.kind==='landing'){
        const remain=1-smoothUnit(age/9);
        lean=(m.pose.lean||0)*remain;hop=(m.pose.hop||0)*remain;
        stride=(m.pose.stride||0)*remain;flail=(m.pose.flail||0)*remain;
      }else{
        const p=smoothUnit((age-c.windup)/c.dodgeStep);
        const settle=1-smoothUnit((age-c.windup-c.dodgeStep)/c.dodgeSettle);
        target=m.origin+side*c.dodgeRange*p;
        // See the crouch, quick side-step and off-balance recovery. The
        // physical translation is over before the ball reaches the rack.
        const moving=unit(Math.abs(target-pin.x)/.014);
        stride=Math.sin(age*.57)*moving;
        lean=side*(age<=c.windup?-.085*smoothUnit(age/c.windup):(.17*Math.sin(p*Math.PI)+.055)*settle);
        hop=Math.sin(Math.PI*p)*.055;
        flail=unit(age/4)*settle;
      }
      // One elf per roll, bounded by its original rack slot. The .16 limit
      // leaves > .41 units of clearance even from a same-row neighbor.
      pin.x=Math.max(pin.homeX-c.dodgeRange,Math.min(pin.homeX+c.dodgeRange,target));
      pin.movePose={kind:m.kind,side,lean,hop,stride,flail};
      if((m.kind==='shuffle'&&[13,29,47,68].includes(age))||
         (m.kind==='dodge'&&[9,22].includes(age)))AudioSys.playFoot(pin.x);
      const end=m.kind==='shuffle'?c.shuffle:m.kind==='landing'?9:c.windup+c.dodgeStep+c.dodgeSettle;
      if(age>=end)this.stop();
    },
    update(){
      const c=CREW_TIMING;
      if(this.move)this.advance();
      if(this.firstBall()&&gameState<=STATE.AIM){
        if(this.shuffleWait>0)this.shuffleWait--;
        if(this.shuffleWait<=0&&!this.used&&!this.forceDodge&&!this.move)this.startShuffle();
      }
      if(gameState===STATE.ROLLING&&this.dodgeArmed&&ball.active&&ball.z>=c.dodgeZ){
        this.dodgeArmed=false;
        if(!ball.inGutter&&!ball.hitAnyPin&&!this.move&&!this.used)this.startDodge();
      }
    }
  };

  // Crude gestures are independent of the placement and collision solver.
  // A dedicated scheduler makes them common enough to notice, but never a
  // pile of overlapping hands or noises from the entire rack.
  const BanterDirector = {
    rng:1,wait:0,reacted:false,reaction:null,
    random(){
      this.rng=(Math.imul(this.rng,1664525)+1013904223)>>>0;
      return this.rng/4294967296;
    },
    profile(){return BANTER_LEVELS[gameSettings.crudeness]||null;},
    gap(base,spread){return base+Math.floor(this.random()*spread);},
    drop(pin){
      if(!pin.gesture)return;
      pin.gesture=null;
      if(activeTaunt?.crude&&activeTaunt.pinId===pin.id)activeTaunt=null;
    },
    clear(){
      for(const p of pins)p.gesture=null;
      if(activeTaunt?.crude)activeTaunt=null;
    },
    beginTurn(){
      this.clear();this.reacted=false;this.reaction=null;
    },
    reset(){
      this.rng=((pins[1]?.wobblePhase||1)*9e8)>>>0;
      this.beginTurn();this.modeChanged();
    },
    modeChanged(){
      this.clear();
      const cfg=this.profile();
      this.wait=cfg?this.gap(cfg.first,cfg.firstSpread):0;
      if(!cfg){
        // Also clear any older gross-out gag when choosing Gentle mid-game.
        for(const p of pins)if(['fart','barf','bird'].includes(p.gag)){p.gag=null;p.gagTimer=0;}
        AudioSys.stopDialogue();
      }
    },
    chooseSpeaker(manual){
      const eligible=pins.filter(p=>p.standing&&!p.cleared&&!p.snatched&&!p.movePose&&
        !['moon','grabbed','headless','fart','barf'].includes(p.gag));
      if(!eligible.length)return null;
      const exposed=eligible.filter(p=>p.id<3||[3,5,6,9].includes(p.id));
      // Favor visible front or edge positions so the raised finger isn't
      // hidden behind another elf. The toy-box preview uses the foremost one.
      const pool=(exposed.length?exposed:eligible).slice().sort((a,b)=>a.z-b.z);
      return manual?pool[0]:pool[Math.floor(this.random()*Math.min(4,pool.length))];
    },
    chooseKind(cfg,miss=false){
      if(miss||this.random()<cfg.bird)return this.random()<cfg.double?'double-bird':'bird';
      const other=['belch','raspberry','gas'];
      return other[Math.floor(this.random()*other.length)];
    },
    start(kind,context='idle'){
      const cfg=this.profile(),total=BANTER_TIMING[kind];
      if(!cfg||!total||gagSequence||ComedyDirector.bearEvent||practiceBearDemo)return false;
      const pin=this.chooseSpeaker(context==='demo');
      if(!pin)return false;
      this.clear();
      const side=Math.abs(pin.x)>.025?Math.sign(pin.x):(this.random()<.5?-1:1);
      pin.gesture={kind,side,total,ticks:total,context};
      this.wait=this.gap(cfg.gap,cfg.gapSpread);
      const lines=RUDE_LINES[gameSettings.crudeness][kind];
      const line=lines[Math.floor(this.random()*lines.length)];
      // A miss gets a definite response; idle gestures need not interrupt
      // an existing scene's speech. Avoid constant shouted announcements.
      triggerTaunt(line,pin.id,context!=='idle',{
        timer:total-18,fade:18,crude:true,
        speak:(kind==='bird'||kind==='double-bird')&&(context==='miss'||context==='demo'),
        sound:kind==='bird'||kind==='double-bird'
      });
      if(kind==='belch')AudioSys.playBelch(pin.x);
      else if(kind==='raspberry')AudioSys.playRaspberry(pin.x);
      else if(kind==='gas')AudioSys.playFart(pin.x);
      return true;
    },
    react(){
      if(this.reacted)return this.reaction;
      this.reacted=true;
      const cfg=this.profile();
      const standing=pins.filter(p=>p.standing&&!p.cleared&&!p.snatched);
      const knocked=Math.max(0,pinsBeforeRoll-standing.length);
      if(!cfg||!standing.length||practiceBearDemo)return null;
      // Let the approved double-gutter moon and the existing three-elf
      // misfire chain have their own beat; no competing rude animation.
      if((knocked===0&&ball.inGutter&&gutterStreak>=1)||(knocked>0&&standing.length===3))return null;
      if(knocked>0&&this.random()>=cfg.reaction)return null;
      const kind=this.chooseKind(cfg,knocked===0);
      if(this.start(kind,knocked===0?'miss':'survivor'))this.reaction=kind;
      return this.reaction;
    },
    update(){
      if(!this.profile()){this.clear();return;}
      for(const p of pins){
        if(!p.gesture)continue;
        if(!p.standing||p.cleared||p.snatched||p.movePose||--p.gesture.ticks<=0)this.drop(p);
      }
      if(gameState>STATE.POWER)return;
      if(this.wait>0)this.wait--;
      if(this.wait<=0&&!pins.some(p=>p.gesture)){
        const cfg=this.profile();
        // Failed attempts (e.g. an occupied deck) back off as well.
        if(!this.start(this.chooseKind(cfg),'idle'))this.wait=90;
      }
    }
  };

  const SANTA_LINES={
    tame:{
      frustrated:['Oh, ginger snaps!', 'That was not in the plan.', 'Recalculate the sleigh route!'],
      retort:['To the naughty list with you!', 'Your cocoa break is getting shorter.'],
      cheer:['Now THAT is how you deck a hall!', 'Ho ho! Take five, boys.'],
      moon:['That is not the moon I ordered!', 'Back to your stations, please!'],
      close:['One more for the stocking.', 'I blame the boots.']
    },
    classic:{
      frustrated:['Son of a nutcracker!', 'Well, that was a load of sleigh.', 'Damn these jingle bells!'],
      retort:['Careful, you little stocking stuffers.', 'Keep flipping. I write the naughty list.', 'I oughta dock your beer break!'],
      cheer:['Ho ho HOLD THAT, you little punks!', 'Now that is how you deck a hall!', 'Take that! Cocoa is on me.'],
      moon:['I have seen enough cheeks for one shift.', 'Pull your damn trousers up!', 'That was NOT your Christmas bonus.'],
      close:['My balls never used to hook like that.', 'Two more? Kiss my jingle bells.', 'Those little pains in the snow!']
    },
    uncensored:{
      frustrated:['Damn it, Santa, get your sleigh together!', 'What a crap roll!', 'My aim went straight to hell.'],
      retort:['Keep it up, you little smartasses!', 'Talk to the beard, pal.', 'Your beer break just got cancelled!'],
      cheer:['Ho ho holy crap, that felt good!', 'A bowl full of whoop-ass!', 'How is THAT for overtime?'],
      moon:['Put your damn asses away!', 'I did NOT sign up for this full moon.', 'Sweet Christmas, my eyes!'],
      close:['My balls are killing me tonight.', 'Those little jackasses are still standing.', 'Oh, for the love of sleigh bells!']
    }
  };
  const SantaDirector={
    rng:1,waitRolls:SANTA_TIMING.first,rollsSeen:0,reaction:null,demoIndex:0,
    random(){this.rng=(Math.imul(this.rng,1664525)+1013904223)>>>0;return this.rng/4294967296;},
    gap(base,spread){return base+Math.floor(this.random()*spread);},
    stop(){this.reaction=null;AudioSys.stopRole('santa');},
    reset(){
      this.rng=((pins[2]?.wobblePhase||1)*6e8)>>>0;
      this.waitRolls=this.gap(SANTA_TIMING.first,SANTA_TIMING.firstSpread);
      this.rollsSeen=0;this.demoIndex=0;this.stop();
    },
    start(kind,demo=false,delay=0){
      const mode=gameSettings.crudeness,lines=(SANTA_LINES[mode]||SANTA_LINES.classic)[kind];
      if(!lines)return false;
      this.reaction={kind,text:lines[Math.floor(this.random()*lines.length)],elapsed:0,
        total:SANTA_TIMING.total,demo,voiced:false,mode,delay};
      if(!delay)AudioSys.playSantaReaction(kind);
      return true;
    },
    onResult({knocked,allDown,moonRequested,misfireRequested,heckle}){
      this.rollsSeen++;
      if(--this.waitRolls>0)return;
      this.waitRolls=this.gap(SANTA_TIMING.gap,SANTA_TIMING.gapSpread);
      if(this.reaction)return;
      const kind=moonRequested?'moon':allDown?'cheer':knocked===0?'frustrated':heckle?'retort':'close';
      // Let the two elves react and give their line a head start.
      this.start(kind,false,misfireRequested?MISFIRE_TIMING.captionAt+36:0);
    },
    demo(){
      const kinds=['frustrated','retort','cheer','moon','close'];
      AudioSys.stopRole('santa');this.start(kinds[this.demoIndex++%kinds.length],true);
    },
    update(){
      const r=this.reaction;
      if(!r)return;
      if(r.mode!==gameSettings.crudeness){this.stop();return;}
      if(r.delay>0){
        if(--r.delay===0)AudioSys.playSantaReaction(r.kind);
        return;
      }
      if(++r.elapsed>=r.total){this.reaction=null;return;}
      // Give the elves their line first. If the speech queue is still busy,
      // keep Santa's visible reaction rather than cancel another character.
      if(!r.voiced&&r.elapsed>=SANTA_TIMING.voiceAt){
        if(r.elapsed>SANTA_TIMING.voiceAt+36)r.voiced=true;
        else if(!AudioSys.voiceBusy()){r.voiced=true;AudioSys.speak(r.text,true,{priority:4});}
      }
    }
  };

  // =========================================================================
  // 7. PINS, RACK-SERVICE LIFT & CAP-POP SYSTEM (legacy effect keys retained)
  // =========================================================================
  const pinsetter = {
    active: false,
    phase: 0,
    timer: 0,
    freshRack: false,
    clawDrop: 0,
    liftY: 0,
    sweepDrop: 0,
    sweepZ: 15.2,
    decapId: null,
    decapPopped: false
  };

  function createFreshPins() {
    pins = [];
    let id = 0;
    const rowSpacing = 0.72;
    const colSpacing = 0.62;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c <= r; c++) {
        pins.push({
          id: id++,
          x: (c - r * 0.5) * colSpacing,
          homeX: (c - r * 0.5) * colSpacing,
          y: 0,
          z: LANE.headPinZ + r * rowSpacing,
          vx: 0,
          vy: 0,
          vz: 0,
          tilt: 0,
          vtilt: 0,
          fallAge: 0,
          fallSide: 1,
          standing: true,
          cleared: false,
          snatched: false,
          knockedBy: null,
          rockTicks: 0,
          rockTilt: 0,
          movePose: null,
          gesture: null,
          bruised: false,
          pantsDown: false,
          gag: null,
          gagTimer: 0,
          headLiftY: 0,
          facingSanta: true,
          wobblePhase: Math.random() * Math.PI * 2,
          drunkLevel: 0.7 + Math.random() * 1.1,
          hatTilt: (Math.random() - 0.5) * 0.34,
          hasPatch: Math.random() < 0.55
        });
      }
    }
  }

  function startPinsetter(freshRack) {
    ElfDirector.stop();
    gameState = STATE.PINSETTER;
    pinsetter.active = true;
    pinsetter.phase = 0;
    pinsetter.timer = 0;
    pinsetter.freshRack = freshRack;
    pinsetter.clawDrop = 0;
    pinsetter.liftY = 0;
    pinsetter.sweepDrop = 0;
    pinsetter.sweepZ = 15.2;
    pinsetter.decapId = null;
    pinsetter.decapPopped = false;

    // Pick possible decapitation victim on partial clear when gore is enabled
    if (!freshRack && gameSettings.gore !== 'off') {
      const survivors = pins.filter(p => p.standing && !p.cleared && !p.snatched);
      const chance = gameSettings.gore === 'extra' ? 0.55 : 0.28;
      if (survivors.length > 0 && Math.random() < chance) {
        pinsetter.decapId = survivors[Math.floor(Math.random() * survivors.length)].id;
      }
    }
    AudioSys.playClank();
    updateControlsUI();
  }

  function updatePinsetter() {
    pinsetter.timer++;
    if (pinsetter.freshRack) {
      // Phase 0: Sweep fallen deck -> Phase 1: Drop fresh rack -> Phase 2: Retract claws
      if (pinsetter.phase === 0) {
        if(pinsetter.sweepDrop===0)AudioSys.playSweep();
        pinsetter.sweepDrop = Math.min(1, pinsetter.sweepDrop + 0.07);
        if (pinsetter.sweepDrop >= 1) {
          pinsetter.sweepZ += 0.14;
          for (const p of pins) {
            if (!p.cleared && p.z < pinsetter.sweepZ + 0.35) {
              p.z = pinsetter.sweepZ + 0.35;
              if (p.z > LANE.pitZ) p.cleared = true;
            }
          }
          if (pinsetter.sweepZ > LANE.pitZ + 0.3) {
            createFreshPins();
            pinsetter.phase = 1;
            pinsetter.clawDrop = 0;
            pinsetter.liftY = 1.6;
            AudioSys.playClank();
          }
        }
      } else if (pinsetter.phase === 1) {
        pinsetter.sweepDrop = Math.max(0, pinsetter.sweepDrop - 0.08);
        pinsetter.clawDrop = Math.min(1, pinsetter.clawDrop + 0.05);
        pinsetter.liftY = Math.max(0, 1.6 * (1 - pinsetter.clawDrop));
        if (pinsetter.clawDrop >= 1) {
          pinsetter.phase = 2;
          AudioSys.playClank();
        }
      } else {
        pinsetter.clawDrop = Math.max(0, pinsetter.clawDrop - 0.06);
        if (pinsetter.clawDrop <= 0) {
          pinsetter.active = false;
          prepNextTurn();
        }
      }
    } else {
      // Partial Clear: 0) Claws descend -> 1) Hoist standing elves -> 2) Sweep fallen -> 3) Lower & Decap -> 4) Retract
      const survivors = pins.filter(p => p.standing && !p.cleared && !p.snatched);
      if (pinsetter.phase === 0) {
        pinsetter.clawDrop = Math.min(1, pinsetter.clawDrop + 0.055);
        if (pinsetter.clawDrop >= 1) {
          survivors.forEach(p => { p.gag = 'grabbed'; p.gagTimer = 140; });
          AudioSys.playClank();
          pinsetter.phase = 1;
        }
      } else if (pinsetter.phase === 1) {
        pinsetter.liftY = Math.min(1.5, pinsetter.liftY + 0.06);
        if (pinsetter.liftY >= 1.5) {
          pinsetter.phase = 2;
          pinsetter.sweepZ = 15.2;
        }
      } else if (pinsetter.phase === 2) {
        if(pinsetter.sweepDrop===0)AudioSys.playSweep();
        pinsetter.sweepDrop = Math.min(1, pinsetter.sweepDrop + 0.08);
        if (pinsetter.sweepDrop >= 1) {
          pinsetter.sweepZ += 0.15;
          for (const p of pins) {
            if (!p.standing && !p.cleared && p.z < pinsetter.sweepZ + 0.35) {
              p.z = pinsetter.sweepZ + 0.35;
              if (p.z > LANE.pitZ) p.cleared = true;
            }
          }
          if (pinsetter.sweepZ > LANE.pitZ + 0.3) {
            pinsetter.phase = 3;
          }
        }
      } else if (pinsetter.phase === 3) {
        pinsetter.sweepDrop = Math.max(0, pinsetter.sweepDrop - 0.08);
        pinsetter.liftY = Math.max(0, pinsetter.liftY - 0.06);
        if (pinsetter.liftY <= 0) {
          survivors.forEach(p => { if (p.gag === 'grabbed') p.gag = null; });
          pinsetter.phase = 4;
          AudioSys.playClank();
        }
      } else {
        pinsetter.clawDrop = Math.max(0, pinsetter.clawDrop - 0.05);
        if (pinsetter.decapId !== null) {
          const v = pins.find(p => p.id === pinsetter.decapId && p.standing);
          if (v) {
            v.headLiftY = Math.min(1.65, (1 - pinsetter.clawDrop) * 1.9);
            if (!pinsetter.decapPopped && v.headLiftY > 0.55) {
              pinsetter.decapPopped = true;
              v.gag = 'headless';
              v.gagTimer = 260;
              matchStats.decapitations++;
              AudioSys.playPop();
              spawnParticles(v.x, 1.2, v.z, '#f2cb83', 10);
              triggerTaunt('My cap needs a tune-up!', v.id, true);
            }
          }
        }
        if (pinsetter.clawDrop <= 0) {
          pinsetter.active = false;
          prepNextTurn();
        }
      }
    }
  }

  // =========================================================================
  // 8. USBC 10-FRAME SCORING ENGINE
  // =========================================================================
  function calcUSBCFrames() {
    const out = [];
    let i = 0;
    let running = 0;

    for (let f = 0; f < 10; f++) {
      if (f < 9) {
        const r1 = rolls[i];
        const r2 = rolls[i + 1];
        const r3 = rolls[i + 2];
        if (r1 === undefined) {
          out.push({ boxes: ['', ''], total: null });
        } else if (r1 === 10) {
          let tot = null;
          if (r2 !== undefined && r3 !== undefined) {
            running += 10 + r2 + r3;
            tot = running;
          }
          out.push({ boxes: ['', 'X'], total: tot });
          i += 1;
        } else if (r2 === undefined) {
          out.push({ boxes: [r1 === 0 ? '-' : String(r1), ''], total: null });
          i += 1;
        } else {
          const isSpare = (r1 + r2 === 10);
          let tot = null;
          if (isSpare) {
            if (r3 !== undefined) {
              running += 10 + r3;
              tot = running;
            }
          } else {
            running += r1 + r2;
            tot = running;
          }
          out.push({
            boxes: [r1 === 0 ? '-' : String(r1), isSpare ? '/' : (r2 === 0 ? '-' : String(r2))],
            total: tot
          });
          i += 2;
        }
      } else {
        const r1 = rolls[i];
        const r2 = rolls[i + 1];
        const r3 = rolls[i + 2];
        const fmt = (v, prev, isSecond) => {
          if (v === undefined) return '';
          if (v === 10 && (!isSecond || prev === 10)) return 'X';
          if (isSecond && prev !== undefined && prev < 10 && prev + v === 10) return '/';
          return v === 0 ? '-' : String(v);
        };
        const b1 = fmt(r1, undefined, false);
        const b2 = fmt(r2, r1, true);
        const b3 = r3 === undefined ? '' : (r1 === 10 && r2 < 10 && r2 + r3 === 10 ? '/' : (r3 === 10 ? 'X' : (r3 === 0 ? '-' : String(r3))));
        let tot = null;
        if (r1 !== undefined && r2 !== undefined) {
          if (r1 === 10 || r1 + r2 === 10) {
            if (r3 !== undefined) { running += r1 + r2 + r3; tot = running; }
          } else {
            running += r1 + r2;
            tot = running;
          }
        }
        out.push({ boxes: [b1, b2, b3], total: tot });
      }
    }
    return out;
  }

  function getTotalScore() {
    const frames = calcUSBCFrames();
    for (let f = 9; f >= 0; f--) {
      if (frames[f].total !== null) return frames[f].total;
    }
    return 0;
  }

  // =========================================================================
  // 9. TURN MANAGEMENT, CONTROLS UI & MATCH FLOW
  // =========================================================================
  const ui = {
    button: document.getElementById('actionBtn'), step: document.getElementById('stepPill'),
    left: document.getElementById('btnLeft'), right: document.getElementById('btnRight'),
    frame: document.getElementById('frameReadout'), total: document.getElementById('totalScore'),
    card: document.getElementById('scoreStrip'), meter: document.getElementById('meterTrack'),
    cursor: document.getElementById('meterCursor'), meterLabel: document.getElementById('meterLabel')
  };
  const desktopGags=()=>[...document.querySelectorAll('#sandboxBar .sb-btn')];
  const sheetGags=()=>[...document.querySelectorAll('#practiceGrid .practice-tile')];
  function syncSandboxBar(){
    const practice=gameMode==='sandbox';
    document.getElementById('sandboxBar').classList.toggle('visible',practice&&!gameSettings.splashOpen);
    gameShell.classList.toggle('practice',practice);
    const scorecard=document.getElementById('btnScorecard');
    scorecard.disabled=practice;
    scorecard.setAttribute('aria-label',practice?'Practice mode':'Open match scorecard');
    document.getElementById('btnPracticeRack').disabled=!practice;
    document.getElementById('btnPracticeTools').disabled=!practice;
  }

  function scoreMarkup(records=calcUSBCFrames()){
    return records.map((r,i)=>`
      <div class="score-cell${i===frameIndex&&gameState!==STATE.GAMEOVER?' current':''}" aria-label="Frame ${i+1}, rolls ${r.boxes.filter(Boolean).join(' ')||'none'}, total ${r.total??'pending'}">
        <div class="score-frame">${i+1}</div>
        <div class="score-rolls">${r.boxes.map(b=>`<span>${b}</span>`).join('')}</div>
        <div class="score-total">${r.total??'&nbsp;'}</div>
      </div>`).join('');
  }
  function updateScoreUI(){
    const records=calcUSBCFrames(),score=getTotalScore();
    ui.frame.textContent=gameMode==='sandbox'?'PRACTICE':`${String(frameIndex+1).padStart(2,'0')} / 10`;
    ui.total.textContent=gameMode==='sandbox'?'—':String(score);
    if(gameMode==='classic')document.getElementById('btnScorecard').setAttribute('aria-label',
      `Frame ${frameIndex+1} of 10, score ${score}. Open full scorecard.`);
    ui.card.innerHTML=scoreMarkup(records);
  }
  function renderScorecard(){
    document.getElementById('sheetFrame').textContent=gameState===STATE.GAMEOVER?'DONE':ui.frame.textContent;
    document.getElementById('sheetScore').textContent=String(getTotalScore());
    document.getElementById('sheetStanding').textContent=String(pins.filter(p=>p.standing&&!p.cleared&&!p.snatched).length);
    document.getElementById('scorecardGrid').innerHTML=scoreMarkup();
  }

  let meterKey = '';
  function updateMeterUI() {
    let phase = 'waiting', pos = 0.5, readout = '';
    if (gameState === STATE.POSITION) {
      phase = 'position'; pos = (santaX / (LANE.halfW-.18) + 1)/2;
      const offset = Math.round(santaX/(LANE.halfW-.18)*100);
      readout = Math.abs(offset)<3 ? 'Position · Center' : `Position · ${offset<0?'L':'R'} ${Math.abs(offset)}%`;
    } else if (gameState === STATE.AIM) {
      phase = 'aim'; pos = (aimVal+1)/2;
      const spin = Math.round(spinVal*100);
      readout = spin===0?'Hook · Straight':`Hook · ${spin<0?'L':'R'} ${Math.abs(spin)}%`;
    } else if (gameState === STATE.POWER) {
      phase = 'power'; pos = powerVal;
      const spin = Math.round(spinVal*100);
      readout = `Power · ${Math.round(powerVal*100)}%${spin!==0?` / ${spin<0?'L':'R'} ${Math.abs(spin)}%`:''}`;
    } else if (gameState === STATE.GAG_HOLD) readout = gagSequence.next.kind==='practice-reset'?'Rack queued':'Reaction in progress';
    else if (gameState === STATE.BEAR_PICKUP) readout = 'Bear · cleanup crew';
    else if (practiceBearDemo) readout = 'Bear · demonstration';
    else if (gameState === STATE.PINSETTER) readout = 'Rack service';
    else if (gameState === STATE.GAMEOVER) readout = 'Match complete';
    else readout = 'Ball in play';
    const pct = Math.round(Math.max(0,Math.min(1,pos))*1000)/10;
    const key = phase + pct + readout;
    if(key===meterKey)return;
    meterKey=key;
    ui.meter.dataset.phase=phase;
    document.getElementById('bottomBar').dataset.phase=phase;
    ui.cursor.style.left=`${pct}%`;
    ui.meterLabel.textContent=readout;
  }

  function updateControlsUI() {
    syncSandboxBar();
    const adjustable = gameState <= STATE.POWER;
    ui.left.disabled=ui.right.disabled=!adjustable;
    ui.button.disabled = !adjustable && gameState!==STATE.GAMEOVER;
    const position = gameState === STATE.POSITION;
    ui.left.textContent=position?'←':'↶'; ui.right.textContent=position?'→':'↷';
    ui.left.setAttribute('aria-label',position?'Move left':'Hook left');
    ui.right.setAttribute('aria-label',position?'Move right':'Hook right');
    if(position) {
      ui.button.textContent='LOCK POSITION';
      ui.step.textContent='1 / 3 · POSITION';
    } else if(gameState===STATE.AIM) {
      ui.button.textContent='LOCK AIM'; ui.step.textContent='2 / 3 · AIM & HOOK';
    } else if(gameState===STATE.POWER) {
      ui.button.textContent='BOWL!'; ui.step.textContent='3 / 3 · RELEASE';
    } else if(gameState===STATE.GAMEOVER) {
      ui.button.textContent='PLAY AGAIN'; ui.step.textContent='MATCH COMPLETE';
    } else if(gameState===STATE.GAG_HOLD) {
      ui.button.textContent='WAIT FOR IT…';
      ui.step.textContent=gagSequence.kind==='moon'?'HOLD THAT POSE':'WATCH THE REACTION';
    } else if(gameState===STATE.BEAR_PICKUP||practiceBearDemo) {
      ui.button.textContent='BEAR PICKUP…';
      ui.step.textContent='CLEANUP CREW';
    } else {
      ui.button.textContent=gameState===STATE.PINSETTER?'RESETTING RACK…':'ROLLING…';
      ui.step.textContent=gameState===STATE.PINSETTER?'RACK SERVICE':'WATCH THE PIN DECK';
    }
    syncPracticeControls();
    updateScoreUI();
    updateMeterUI();
  }

  function practiceMisfireBlocker(){
    if(gameSettings.crudeness==='tame')return 'Use Mischief or Wild';
    if(gameState>STATE.POWER)return 'Return to the lane to finish';
    const standing=pins.filter(pin=>pin.standing&&!pin.cleared&&!pin.snatched);
    return standing.length<3?'Reset rack to preview':'';
  }
  function practiceGagDisabled(g){
    if(g==='fart')return Boolean(practiceMisfireBlocker());
    if(gameState>STATE.POWER&&g!=='rack')return true;
    if(['bird','double-bird','belch'].includes(g)&&gameSettings.crudeness==='tame')return true;
    if(g==='shuffle'||g==='dodge')return !ElfDirector.firstBall()||ElfDirector.used||
      (g==='shuffle'&&ElfDirector.forceDodge);
    return false;
  }
  function syncPracticeControls(){
    const misfireBlocker=practiceMisfireBlocker();
    for(const b of [...desktopGags(),...sheetGags()]){
      b.disabled=practiceGagDisabled(b.dataset.gag);
      if(b.dataset.gag==='fart')b.title=misfireBlocker;
      if(b.dataset.gag==='dodge'){
        const label=ElfDirector.forceDodge?'Dodge queued':'Dodge next';
        if(b.classList.contains('practice-tile'))document.getElementById('practiceDodgeLabel').textContent=label;
        else b.textContent=label;
        b.setAttribute('aria-pressed',String(ElfDirector.forceDodge));
      }
    }
    document.getElementById('fartTileDetail').textContent=misfireBlocker||'One fart, two barfs';
    document.getElementById('rackTileDetail').textContent=(gagSequence||ComedyDirector.bearEvent||practiceBearDemo)?'Queue after the gag':'Fresh ten elves';
  }

  function clearRackAnimation() {
    clearGagSequence();
    ComedyDirector.bearEvent=null;practiceBearDemo=false;
    ElfDirector.beginTurn();
    BanterDirector.beginTurn();
    SantaDirector.stop();
    AudioSys.stopWorld();
    Object.assign(pinsetter,{active:false,phase:0,timer:0,freshRack:false,clawDrop:0,liftY:0,sweepDrop:0,sweepZ:15.2,decapId:null,decapPopped:false});
    hitStopTimer = 0; shakeTimer = 0; shakeAmp = 0; throwAnim = 0; releaseAge = 0; settleTimer = 0;
    holdDir = 0; draggingLane = false;
  }

  function prepNextTurn() {
    AudioSys.stopRollSound();
    ball.active = false;
    ball.trail = [];
    gameState = STATE.POSITION;
    aimVal = 0;
    aimDir = 1;
    spinVal = 0;
    powerVal = 0.2;
    powerDir = 1;
    holdDir = 0; draggingLane = false;
    pinsBeforeRoll = pins.filter(p => p.standing && !p.cleared && !p.snatched).length;
    ElfDirector.beginTurn();
    BanterDirector.beginTurn();
    updateControlsUI();
  }

  function resetMatch() {
    AudioSys.stopRollSound();
    rolls = [];
    frameIndex = 0;
    rollInFrame = 0;
    strikeStreak = 0;
    gutterStreak = 0;
    pendingScoreSave = null;
    santaX = 0;
    tauntCooldown = 160;
    activeTaunt = null;
    particles = [];
    callouts = [];
    clearRackAnimation();
    ComedyDirector.skyEvent = null;
    ComedyDirector.laneEvent = null;
    ComedyDirector.bearEvent = null;
    ComedyDirector.cooldown = 180;
    resetMatchStats();
    createFreshPins();
    ElfDirector.reset();
    BanterDirector.reset();
    SantaDirector.reset();
    prepNextTurn();
  }

  function handlePrimaryAction() {
    if (inputBlocked()) return;
    AudioSys.init();
    holdDir = 0; draggingLane = false;
    if(gameState<=STATE.POWER)SantaDirector.stop();
    if (gameState === STATE.POSITION) {
      gameState = STATE.AIM;
      AudioSys.playLock();
      haptic(15);
      updateControlsUI();
    } else if (gameState === STATE.AIM) {
      gameState = STATE.POWER;
      AudioSys.playLock(true);
      haptic(15);
      updateControlsUI();
    } else if (gameState === STATE.POWER) {
      ElfDirector.freezeForThrow();
      AudioSys.stopDialogue();
      gameState = STATE.THROWING;
      throwAnim = 0;
      haptic(22);
      updateControlsUI();
    } else if (gameState === STATE.GAMEOVER) {
      resetMatch();
    }
  }

  function launchBall() {
    releaseAge = 0;
    ball.active = true;
    ball.x = santaX;
    ball.y = 0.28;
    ball.z = 0.5;
    const speed = 0.26 + powerVal * 0.22;
    ball.vz = speed;
    ball.vx = aimVal * 0.088;
    ball.rot = .9;
    ball.inGutter = false;
    ball.hitAnyPin = false;
    ball.rollAge = 0;
    ball.trail = [];
    gameState = STATE.ROLLING;
    ElfDirector.armThrow();
    AudioSys.playThrow();
    AudioSys.startRollSound();
    haptic(24);
    updateControlsUI();
  }

  // Share the projectile step with the shot guide, without mutating live ball state.
  function stepBallPath(body, spin) {
    if (!body.inGutter && !body.hitAnyPin && body.z > 6.5) {
      body.vx += ((body.z - 6.5) / 10) * spin * .0046;
    }
    body.x += body.vx; body.z += body.vz;
    if (!body.inGutter && Math.abs(body.x) > LANE.halfW) {
      body.inGutter = true; body.vx = 0;
      body.x = Math.sign(body.x) * (LANE.halfW + LANE.gutterW * .5);
      return true;
    }
    return false;
  }
  function buildShotGuide() {
    if (gameState !== STATE.AIM && gameState !== STATE.POWER) return null;
    const speed = .26 + (gameState === STATE.AIM ? .60 : powerVal) * .22;
    const body = {x:santaX,z:.5,vx:aimVal*.088,vz:speed,inGutter:false};
    const points = [{x:body.x,z:body.z,inGutter:false}];
    for(let i=0;i<100 && body.z<LANE.headPinZ;i++) {
      stepBallPath(body,spinVal);
      points.push({x:body.x,z:body.z,inGutter:body.inGutter});
    }
    return points;
  }

  // Segment vs. a circular pin footprint, returning the earliest point of
  // contact along a fixed step. Sweeping keeps the tighter radius reliable on
  // fast shots (a ball cannot skip through a pin between two sampled centers).
  function contactFraction(x,z,dx,dz,target,radius) {
    const ox=x-target.x, oz=z-target.z;
    const advance=ox*dx+oz*dz;
    const c=ox*ox+oz*oz-radius*radius;
    if(c<=0)return advance<0?0:null; // already brushing: only if moving inward
    const a=dx*dx+dz*dz;
    if(a<1e-12||advance>=0)return null;
    const disc=advance*advance-a*c;
    if(disc<0)return null;
    const t=(-advance-Math.sqrt(disc))/a;
    return t>=0&&t<=1?t:null;
  }

  function firstStandingContact(body,dx,dz,radius) {
    let best=null;
    for(const pin of pins){
      if(pin===body||!pin.standing||pin.cleared||pin.snatched)continue;
      const time=contactFraction(body.x,body.z,dx,dz,pin,radius);
      if(time!==null&&(!best||time<best.time-1e-9))best={pin,time};
    }
    return best;
  }

  function rockPin(pin,nx,impulse) {
    // A light contact can wobble a pin without counting it as down.
    pin.rockTicks=24;
    pin.rockTilt=(nx<0?-1:1)*Math.min(.13,.038+impulse*.8);
    if(!pin.gag){pin.gag='scream';pin.gagTimer=30;}
  }

  function topplePin(pin,vx,vz,normalX,cause,audible=true) {
    pin.standing=false;pin.bruised=true;
    pin.pantsDown=Math.random()<.38;
    pin.knockedBy=cause;pin.rockTicks=0;pin.rockTilt=0;pin.movePose=null;
    BanterDirector.drop(pin);
    // Very small angular variance breaks symmetric stacks without injecting
    // extra speed or randomly deciding the result of a shot.
    const scatter=(Math.random()-.5)*.055,co=Math.cos(scatter),si=Math.sin(scatter);
    pin.vx=vx*co+vz*si;pin.vz=vz*co-vx*si;
    const speed=Math.hypot(vx,vz);
    pin.vy=Math.min(.098,.027+speed*.16);
    const side=Math.abs(normalX)>.035?Math.sign(normalX):(Math.random()<.5?-1:1);
    pin.vtilt=side*(.13+Math.min(.14,speed*.29));
    pin.fallAge=0;pin.fallSide=side;
    if(audible)emitPinImpact(cause==='ball',pin.x,speed);
  }

  function tracePinContacts(body,radius,onImpact) {
    // Integrate the remaining part of the step after each contact. A light
    // tap reflects away from the standing pin instead of sticking and
    // repeatedly applying free impulses to it.
    let remaining=1;
    for(let i=0;i<4&&remaining>1e-5;i++){
      const dx=body.vx*remaining,dz=body.vz*remaining;
      const hit=firstStandingContact(body,dx,dz,radius);
      if(!hit){body.x+=dx;body.z+=dz;return;}
      body.x+=dx*hit.time;body.z+=dz*hit.time;
      remaining*=1-hit.time;
      const px=hit.pin.x-body.x,pz=hit.pin.z-body.z,dist=Math.hypot(px,pz);
      const speed=Math.hypot(body.vx,body.vz);
      const nx=dist>1e-8?px/dist:body.vx/Math.max(speed,1e-8);
      const nz=dist>1e-8?pz/dist:body.vz/Math.max(speed,1e-8);
      const closing=body.vx*nx+body.vz*nz;
      if(closing>0)onImpact(hit.pin,nx,nz,closing);
      // Separate overlapping footprints at the actual contact point.
      const sep=Math.max(0,radius-dist)+PIN_PHYSICS.contactEpsilon;
      body.x-=nx*sep;body.z-=nz*sep;
    }
    // A hard cap protects the frame budget in a packed rack. Unspent tiny
    // movement is simply omitted; no untested jump through a standing pin.
  }

  function resolveBallContacts(fromX,fromZ) {
    const cfg=PIN_PHYSICS;
    // Re-use the velocity already calculated by stepBallPath, and only
    // modify the actual path once it reaches the pin deck.
    ball.x=fromX;ball.z=fromZ;
    tracePinContacts(ball,cfg.ballRadius+cfg.pinRadius,(pin,nx,nz,closing)=>{
      const impulse=(1+cfg.ballRestitution)*closing/(1+1/cfg.ballMass);
      const falls=impulse>=cfg.ballToppleImpulse;
      const offset=Math.abs(ball.x-pin.x);
      if(falls){
        topplePin(pin,nx*impulse,nz*impulse,nx,'ball');
        spawnParticles(pin.x,.7,pin.z,'#fef08a',6);
      }else{
        rockPin(pin,nx,impulse);
        AudioSys.playGlance(pin.x);
      }
      // The heavy ball transfers momentum, slowing and deflecting instead
      // of keeping its original speed all the way through ten pins.
      const loss=impulse/cfg.ballMass;
      ball.vx-=loss*nx;ball.vz-=loss*nz;
      if(!falls) {
        // A resisted glancing tap does not keep pushing into the same elf.
        const inward=ball.vx*nx+ball.vz*nz;
        if(inward>0){ball.vx-=nx*inward;ball.vz-=nz*inward;}
      }
      if(!ball.hitAnyPin){
        ball.hitAnyPin=true;hitStopTimer=3;triggerShake(falls?7:3,14);haptic(falls?30:14);
        const pocket=pin.id===0&&offset>=.135&&offset<=.35;
        const text=!falls?'GLANCE!':pocket?'POCKET!':pin.id===0?'HEAD ON!':'SMACK!';
        addCallout(text,'#fde047',46);
      }
    });
    // A deflected ball may now cross a gutter edge.
    if(!ball.inGutter&&Math.abs(ball.x)>LANE.halfW){
      ball.inGutter=true;ball.vx=0;
      ball.x=Math.sign(ball.x)*(LANE.halfW+LANE.gutterW*.5);
      AudioSys.playGutterEntry(ball.x);
    }
  }

  function advanceFallenPin(pin) {
    if(pin.standing||pin.cleared||pin.snatched)return;
    const cfg=PIN_PHYSICS;
    pin.fallAge++;
    if(Math.hypot(pin.vx,pin.vz)>=cfg.stopSpeed){
      tracePinContacts(pin,2*cfg.pinRadius,(other,nx,nz,closing)=>{
        // Equal-mass collision: take the very same impulse out of the
        // moving pin that is passed to its neighbor. No fixed free kick.
        const impulse=(1+cfg.pinRestitution)*closing*.5;
        if(impulse>=cfg.pinToppleImpulse){
          pin.vx-=nx*impulse;pin.vz-=nz*impulse;
          topplePin(other,nx*impulse,nz*impulse,nx,'domino');
        }else{
          // A gentle bump hits the footprint but leaves it standing.
          const resist=closing*(1+cfg.weakBounce);
          pin.vx-=nx*resist;pin.vz-=nz*resist;
          rockPin(other,nx,impulse);
        }
      });
    }else pin.vx=pin.vz=0;

    pin.y=Math.max(0,pin.y+pin.vy);
    if(pin.y>0)pin.vy-=.012;else pin.vy=0;
    pin.vx*=cfg.pinDrag;pin.vz*=cfg.pinDrag;
    pin.tilt+=pin.vtilt;pin.vtilt*=.9;
    const wall=LANE.halfW+.30;
    if(pin.x<-wall||pin.x>wall){
      const side=Math.sign(pin.x);pin.x=side*wall;
      if(pin.vx*side>0)pin.vx*=-cfg.wallBounce;
    }
    if(pin.z>LANE.pitZ+.1){pin.z=LANE.pitZ+.1;if(pin.vz>0)pin.vz=0;}
    if(Math.hypot(pin.vx,pin.vz)<cfg.stopSpeed)pin.vx=pin.vz=0;
  }

  // =========================================================================
  // 10. ROLL EVALUATION, LODGE EFFECTS & MATCH COMPLETION
  // =========================================================================
  function startGagHold(kind, next, total, details={}) {
    if(gagSequence)return null;
    gagSequence={...details,kind,elapsed:0,total,fromState:gameState,next};
    releaseInput();
    gameState=STATE.GAG_HOLD;
    AudioSys.stopRollSound();
    return gagSequence;
  }

  function clearGagSequence() {
    const seq=gagSequence;
    if(!seq)return;
    gagSequence=null;
    if(seq.caption===activeTaunt)activeTaunt=null;
    if(seq.kind==='heckle'&&seq.pin.gesture===seq.gesture)BanterDirector.drop(seq.pin);
    for(const pin of seq.crew||[]){
      if(seq.kind==='moon'&&pin.gag==='moon'){
        pin.gag=null;pin.gagTimer=0;pin.facingSanta=true;pin.pantsDown=false;pin.headLiftY=0;
      }else if(seq.kind==='misfire'&&(pin.gag==='fart'||pin.gag==='barf')){
        pin.gag=null;pin.gagTimer=0;
      }
    }
  }

  function beginMoonSequence(next,crew) {
    if(!crew.length)return false;
    const total=MOON_TIMING.turnIn+MOON_TIMING.hold+MOON_TIMING.turnOut;
    const seq=startGagHold('moon',next,total,{
      ...MOON_TIMING,crew,phase:'turn-in',covered:gameSettings.crudeness==='tame'
    });
    if(!seq)return false;
    BanterDirector.clear();
    for(const pin of crew){
      pin.gag='moon';pin.gagTimer=total;
      pin.facingSanta=true;pin.pantsDown=false;pin.headLiftY=0;
    }
    AudioSys.playMoon();
    seq.caption=triggerTaunt('Fresh air break, boss!',crew[0].id,true,{timer:66,fade:12});
    updateControlsUI();
    return true;
  }

  function beginMisfireSequence(next,standing,practice=false) {
    if(!standing.length||gameSettings.crudeness==='tame')return false;
    const crew=standing.slice(0,3);
    const seq=startGagHold('misfire',next,MISFIRE_TIMING.total,{...MISFIRE_TIMING,crew,practice});
    if(!seq)return false;
    BanterDirector.clear();
    activeTaunt=null;
    AudioSys.stopRole('elf');
    crew[0].gag='fart';crew[0].gagTimer=seq.total;
    AudioSys.playFart(crew[0].x);
    updateControlsUI();
    return true;
  }

  function holdHeckle(next,pin) {
    if(!pin||!startGagHold('heckle',next,pin.gesture.ticks,{pin,gesture:pin.gesture}))return false;
    updateControlsUI();
    return true;
  }

  function finishMatch() {
    gameState = STATE.GAMEOVER;
    AudioSys.stopRollSound();
    pendingScoreSave = getTotalScore();
    recordPersonalBest(pendingScoreSave);
    updateControlsUI();
    renderLeaderboard(pendingScoreSave);
    openModal('lbModal');
    AudioSys.playFinal();
  }

  function completeContinuation(next) {
    if(next.kind==='gameover')finishMatch();
    else if(next.kind==='practice-reset')resetPracticeRack();
    else if(next.kind==='resume'){
      gameState=next.state;
      updateControlsUI();
    }else startPinsetter(next.freshRack);
  }

  function beginBearSequence(next) {
    // A full, already scored clearance is the only automatic trigger.
    // Pick a real elf that is still lying visibly on this rack.
    if(ball.active||pinsetter.active||gagSequence||ComedyDirector.bearEvent||
       pins.some(p=>p.standing&&!p.cleared&&!p.snatched))return false;
    const fallen=pins.filter(p=>!p.standing&&!p.cleared&&!p.snatched);
    if(!fallen.length)return false;
    const center=p=>p.x+(p.fallSide||1)*.64;
    const displayDepth=p=>Math.min(p.z,LANE.pitZ-(.68+(p.id%4)*.16));
    const visibility=p=>Math.abs(center(p))*1.1+(displayDepth(p)-LANE.headPinZ)*.45;
    const victim=fallen.reduce((best,p)=>visibility(p)<visibility(best)?p:best);
    // Approach in the direction the fallen elf already faces. This lets the
    // bear lift its coat without spinning the elf upright or upside-down.
    const dir=victim.fallSide|| (center(victim)<0?1:-1);
    // The four-legged bear reaches forward with its muzzle, so its center
    // must stop short of the fallen elf's coat rather than on top of it.
    const goalX=Math.max(-1.32,Math.min(1.32,center(victim)))-dir*1.04;
    const visualZ=displayDepth(victim);
    const pickupZ=Math.max(LANE.headPinZ-.25,Math.min(LANE.pitZ-.65,visualZ-.12));
    const entryX=-dir*4.85,exitX=dir*4.85;
    const {approach,lift,exit}=BEAR_TIMING;
    ElfDirector.stop();
    BanterDirector.clear();
    holdDir=0;draggingLane=false;activeTaunt=null;
    ComedyDirector.bearEvent={
      targetPinId:victim.id,dir,entryX,goalX,exitX,
      x:entryX,z:pickupZ,pickupZ,exitZ:Math.max(LANE.headPinZ-.25,pickupZ-.48),
      phase:'approach',elapsed:0,approach,lift,exit,total:approach+lift+exit,
      liftProgress:0,grabbed:false,next
    };
    gameState=STATE.BEAR_PICKUP;
    AudioSys.stopRollSound();
    AudioSys.playRoar(entryX);
    updateControlsUI();
    return true;
  }

  function updateBearSequence() {
    const b=ComedyDirector.bearEvent;
    if(!b)return;
    const victim=pins.find(p=>p.id===b.targetPinId);
    b.elapsed++;
    if([11,29,47,b.approach+b.lift+11,b.approach+b.lift+29,b.approach+b.lift+47].includes(b.elapsed))AudioSys.playBearStep(b.x);
    if(b.elapsed<b.approach){
      b.x=blend(b.entryX,b.goalX,smoothUnit(b.elapsed/b.approach));
    }else if(b.elapsed<b.approach+b.lift){
      b.x=b.goalX;b.phase='lift';
      if(!b.grabbed){
        b.grabbed=true;
        if(victim){
          // The deck renderer now hands this very same numbered elf to the
          // bear's jaw-anchored carry pose. Never draw or score it twice.
          victim.snatched=true;
          matchStats.bearSnatches++;
        }
        AudioSys.playChomp(b.x);
      }
      b.liftProgress=smoothUnit((b.elapsed-b.approach)/b.lift);
    }else{
      b.phase='exit';b.liftProgress=1;
      const t=smoothUnit((b.elapsed-b.approach-b.lift)/b.exit);
      b.x=blend(b.goalX,b.exitX,t);b.z=blend(b.pickupZ,b.exitZ,t);
    }
    if(b.elapsed<b.total)return;
    if(victim&&b.grabbed)victim.cleared=true;
    const next=b.next;
    ComedyDirector.bearEvent=null;
    holdDir=0;draggingLane=false;
    completeContinuation(next);
  }

  function startPracticeBearDemo() {
    // An explicit toy-box demonstration, not a hidden removal from a live
    // rack. First stage the fall, then use the same scored-clearance animation.
    if(gameMode!=='sandbox'||gameState>STATE.POWER)return;
    ElfDirector.beginTurn();
    BanterDirector.beginTurn();
    holdDir=0;draggingLane=false;activeTaunt=null;
    ball.active=false;ball.trail=[];
    AudioSys.stopRollSound();
    for(const p of pins){
      if(!p.standing||p.cleared||p.snatched)continue;
      const side=p.x===0?(p.id%2?1:-1):Math.sign(p.x);
      topplePin(p,side*(.045+(p.id%3)*.009),.055+(p.id%3)*.012,side,'demo',false);
    }
    practiceBearDemo=true;gameState=STATE.SETTLING;settleTimer=BEAR_TIMING.demoSettle;
    emitPinImpact(true,0,.41);
    updateControlsUI();
  }

  function continueRoll(next,{moonRequested,misfireRequested,bearRequested,heckle,standing}) {
    // The roll is already scored. Only the next rack action or final score
    // dialog is deferred. Concurrent lane toys get time during any hold.
    if(moonRequested&&beginMoonSequence(next,standing))return;
    if(misfireRequested&&beginMisfireSequence(next,standing))return;
    if(bearRequested&&beginBearSequence(next))return;
    const speaker=heckle&&standing.find(pin=>pin.gesture?.kind===heckle&&
      (pin.gesture.context==='miss'||pin.gesture.context==='survivor'));
    const laneEvent=ComedyDirector.laneEvent;
    const laneTicks=laneEvent?.knockedOut||laneEvent?.squished?Math.max(0,LANE_REACTION_TICKS-laneEvent.t):0;
    if(speaker&&speaker.gesture.ticks>=laneTicks&&holdHeckle(next,speaker))return;
    if(laneTicks&&startGagHold('lane-impact',next,laneTicks)){
      updateControlsUI();
      return;
    }
    completeContinuation(next);
  }

  function updateMoonPose(seq) {
    const holdEnd=seq.turnIn+seq.hold;
    seq.phase=seq.elapsed<seq.turnIn?'turn-in':seq.elapsed<holdEnd?'hold':'turn-out';
    const back=seq.elapsed>=seq.turnIn/2 && seq.elapsed<=holdEnd+seq.turnOut/2;
    for (const p of seq.crew) {
      p.gagTimer = Math.max(0,seq.total-seq.elapsed);
      p.facingSanta = !back;
      p.pantsDown = back && !seq.covered;
    }
  }

  function updateMisfirePose(seq) {
    for(let index=0;index<seq.crew.length;index++){
      const pin=seq.crew[index];
      if(index>0&&seq.elapsed===seq.starts[index]){
        pin.gag='barf';
        AudioSys.playBelch(pin.x);
      }
      if(pin.gag==='fart'||pin.gag==='barf')pin.gagTimer=seq.total-seq.elapsed;
    }
    if(seq.elapsed===seq.captionAt){
      const text=!seq.practice&&gameSettings.crudeness==='uncensored'?'Damn! That was ripe!':'Who cut the cheese?';
      seq.caption=triggerTaunt(text,seq.crew[0].id,true,{crude:true,timer:seq.total-seq.captionAt-12,fade:12});
    }
  }

  function updateGagSequence() {
    const seq=gagSequence;
    seq.elapsed++;
    const filtered=seq.kind==='misfire'&&gameSettings.crudeness==='tame';
    if(!filtered){
      if(seq.kind==='moon')updateMoonPose(seq);
      if(seq.kind==='misfire')updateMisfirePose(seq);
      if(seq.kind==='heckle'||seq.kind==='lane-impact')BanterDirector.update();
    }
    const finishedHeckle=seq.kind==='heckle'&&seq.pin.gesture!==seq.gesture;
    if(seq.elapsed<seq.total&&!filtered&&!finishedHeckle)return;

    clearGagSequence();
    releaseInput();
    completeContinuation(seq.next);
  }

  function evaluateRoll() {
    ElfDirector.stop();
    const standingNow = pins.filter(p => p.standing && !p.cleared && !p.snatched);
    const knocked = Math.max(0, pinsBeforeRoll - standingNow.length);
    const allDown=standingNow.length===0&&knocked>0;
    const heckle=BanterDirector.react();
    let moonRequested = false;

    if (knocked === 0 && ball.inGutter) {
      matchStats.gutters++;
      gutterStreak++;
      strikeStreak = 0;
      AudioSys.playGutter();
      addCallout('GUTTERBALL!!', '#f87171');
      if (gutterStreak >= 2 && standingNow.length > 0) {
        moonRequested = true;
      } else if(!heckle) {
        triggerTaunt('GUTTERBALL!! HAHAHA!', null, true);
      }
    } else {
      gutterStreak = 0;
      if (knocked === 0) {
        AudioSys.playCrowdGroan();
        addCallout('NO PINS', '#ffe3a8');
      }
    }
    if (knocked !== 10) strikeStreak = 0;

    const misfireRequested=standingNow.length===3&&knocked>0&&gameSettings.crudeness!=='tame';
    const followup={moonRequested,misfireRequested,bearRequested:allDown,heckle,standing:standingNow};
    SantaDirector.onResult({knocked,allDown,moonRequested,misfireRequested,heckle});

    // Sandbox Mode: Infinite frames, no game over
    if (gameMode === 'sandbox') {
      if (standingNow.length === 0) {
        if(knocked===10){
          AudioSys.playStrike();strikeStreak++;
          addCallout('STRIKE!!','#fde047');
        }else{
          AudioSys.playSpare();strikeStreak=0;
          addCallout('SPARE!!','#86efac');
        }
        rollInFrame=0;
        continueRoll({kind:'rack',freshRack:true},followup);
      } else if (rollInFrame === 0) {
        rollInFrame = 1;
        continueRoll({kind:'rack',freshRack:false},followup);
      } else {
        rollInFrame = 0;
        continueRoll({kind:'rack',freshRack:true},followup);
      }
      return;
    }

    // Classic 10-Frame USBC Flow
    rolls.push(knocked);
    let freshRack = false;
    let gameOver = false;

    if (frameIndex < 9) {
      if (rollInFrame === 0) {
        if (knocked === 10) {
          matchStats.strikes++;
          strikeStreak++;
          AudioSys.playStrike();
          addCallout(strikeStreak >= 3 ? 'TURKEY!!' : 'STRIKE!!', '#fde047');
          frameIndex++;
          rollInFrame = 0;
          freshRack = true;
        } else {
          rollInFrame = 1;
          freshRack = false;
        }
      } else {
        if (standingNow.length === 0) {
          matchStats.spares++;
          AudioSys.playSpare();
          addCallout('SPARE!!', '#86efac');
        }
        frameIndex++;
        rollInFrame = 0;
        freshRack = true;
      }
    } else {
      // 10th Frame Rules
      const f10Start = rolls.length - rollInFrame - 1;
      const r1 = rolls[f10Start];
      const r2 = rolls[f10Start + 1];
      if (rollInFrame === 0) {
        if (knocked === 10) {
          matchStats.strikes++;
          strikeStreak++;
          AudioSys.playStrike();
          addCallout('STRIKE!!', '#fde047');
          freshRack = true;
        }
        rollInFrame = 1;
      } else if (rollInFrame === 1) {
        if (standingNow.length === 0) {
          if (r1 === 10) { matchStats.strikes++; strikeStreak++; AudioSys.playStrike(); }
          else { matchStats.spares++; AudioSys.playSpare(); }
          freshRack = true;
        }
        if (r1 === 10 || (r1 + r2 === 10)) {
          rollInFrame = 2;
        } else {
          gameOver = true;
        }
      } else {
        if (knocked === 10) { matchStats.strikes++; AudioSys.playStrike(); }
        gameOver = true;
      }
    }

    continueRoll(gameOver?{kind:'gameover'}:{kind:'rack',freshRack},followup);
  }

  // =========================================================================
  // 11. MAIN 60HZ PHYSICS & ANIMATION UPDATE
  // =========================================================================
  function update() {
    if (inputBlocked()) {
      holdDir = 0; draggingLane = false;
      AudioSys.stopRollSound();
      return;
    }
    tick++;

    // Snowfall
    for (const s of snowFlakes) {
      s.x += s.vx;
      s.y += s.vy;
      if (s.y > 1) { s.y = -0.02; s.x = Math.random(); }
      if (s.x < 0) s.x = 1;
      if (s.x > 1) s.x = 0;
    }

    // Screen shake & hit-stop
    if (shakeTimer > 0) shakeTimer--;
    if (hitStopTimer > 0) { hitStopTimer--; return; }

    // Particles & callouts
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx; pt.y += pt.vy; pt.z += pt.vz;
      pt.vy -= 0.008;
      pt.life--;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = callouts.length - 1; i >= 0; i--) {
      const c = callouts[i];
      c.life--;
      if (c.life <= 0) callouts.splice(i, 1);
    }

    // Caption countdown
    if (activeTaunt) {
      if (activeTaunt.timer > 0) activeTaunt.timer--;
      else if (activeTaunt.fade > 0) activeTaunt.fade--;
      else activeTaunt = null;
    } else if (tauntCooldown > 0) {
      tauntCooldown--;
    }
    SantaDirector.update();

    // An active sky or lane toy keeps moving during the foreground gag.
    ComedyDirector.update();
    if (gameState===STATE.GAG_HOLD) {
      updateGagSequence();
      return;
    }
    if (gameState===STATE.BEAR_PICKUP) {
      updateBearSequence();
      return;
    }

    // Random idle elf gags & taunts
    if (gameState <= STATE.POWER && tick % 190 === 0) {
      const standing = pins.filter(p => p.standing && !p.cleared && !p.snatched && !p.gag && !p.movePose && !p.gesture);
      if (standing.length) {
        const elf = standing[Math.floor(Math.random() * standing.length)];
        const r = Math.random();
        if (r < 0.22) { elf.gag = 'sign'; elf.gagTimer = 240; }
        else if (r < 0.42) { elf.gag = 'dance'; elf.gagTimer = 180; }
        if (Math.random() < 0.45) triggerTaunt(null, elf.id, false);
      }
    }

    // Tick down elf gag timers
    for (const p of pins) {
      if (p.rockTicks>0) p.rockTicks--;
      if (p.gagTimer > 0) {
        p.gagTimer--;
        if (p.gagTimer === 0) { p.gag = null; p.headLiftY = 0; p.facingSanta = true; } else if (p.gag === 'headless' && p.gagTimer < 28) {
          p.headLiftY = Math.max(0, p.headLiftY - .07);
        }
      }
    }
    BanterDirector.update();

    // Player Hold Controls (Steadier gliding & spin tuning)
    if (holdDir !== 0) {
      if (gameState === STATE.POSITION) {
        santaX = Math.max(-LANE.halfW + 0.18, Math.min(LANE.halfW - 0.18, santaX + holdDir * 0.032));
      } else if (gameState === STATE.AIM || gameState === STATE.POWER) {
        spinVal = Math.max(-1, Math.min(1, spinVal + holdDir * 0.026));
        updateMeterUI();
      }
    }

    // Steadier Aim & Power Oscillators
    if (gameState === STATE.AIM) {
      aimVal += aimDir * 0.017;
      if (aimVal >= 1) { aimVal = 1; aimDir = -1; }
      else if (aimVal <= -1) { aimVal = -1; aimDir = 1; }
    } else if (gameState === STATE.POWER) {
      powerVal += powerDir * 0.018;
      if (powerVal >= 1) { powerVal = 1; powerDir = -1; }
      else if (powerVal <= 0.08) { powerVal = 0.08; powerDir = 1; }
    } else if (gameState === STATE.THROWING) {
      throwAnim++;
      if (throwAnim >= 20) launchBall();
    }

    // The visible foot position is the actual collision center for this step.
    ElfDirector.update();
    if (gameState === STATE.ROLLING || gameState === STATE.SETTLING) releaseAge++;

    const fallingThisStep=(gameState===STATE.ROLLING||gameState===STATE.SETTLING)?
      pins.filter(p=>!p.standing&&!p.cleared&&!p.snatched):[];
    // Ball Rolling Physics & Lane Distraction Collisions
    if (ball.active) {
      const fromX=ball.x,fromZ=ball.z;
      ball.rollAge++;
      const enteredGutter = stepBallPath(ball, spinVal);

      // Gutter entry check
      if (enteredGutter) AudioSys.playGutterEntry(ball.x);

      // Lane Distraction Collisions (Reindeer knockout / Frog squish)
      const d = ComedyDirector.laneEvent;
      if (d) {
        const dist = Math.hypot(ball.x - d.x, ball.z - d.z);
        if (d.type === 'reindeer' && !d.knockedOut && ball.inGutter && dist < 0.95) {
          d.knockedOut = true;
          d.t = 0;
          matchStats.reindeerBonks++;
          AudioSys.playBonk(d.x);
          triggerShake(6, 12);
          addCallout('BONK!!', '#fde047');
        } else if (d.type === 'frog' && !d.squished && dist < 0.68) {
          d.squished = true;
          d.t = 0;
          matchStats.frogsSquished++;
          AudioSys.playSquish(d.x);
          spawnParticles(d.x, 0.2, d.z, '#22c55e', 10);
          addCallout('BOING!', '#d1efba');
        }
      }

      // Ball-to-pin: swept collision with a body-sized footprint.
      if(!ball.inGutter&&ball.z>=LANE.headPinZ-PIN_PHYSICS.ballRadius-PIN_PHYSICS.pinRadius-.1){
        resolveBallContacts(fromX,fromZ);
        // Nearby survivors can flinch, but proximity alone never counts.
        for(const p of pins){
          if(p.standing&&!p.cleared&&!p.snatched&&!p.gag
             &&Math.hypot(p.x-ball.x,p.z-ball.z)<.91){
            p.gag='scream';p.gagTimer=44;
          }
        }
      }
      ball.rot=(ball.rot+Math.hypot(ball.vx,ball.vz)*1.25)%(Math.PI*2);
      ball.trail.push({x:ball.x,z:ball.z});
      if(ball.trail.length>14)ball.trail.shift();
      if(ball.z>LANE.pitZ||ball.rollAge>=PIN_PHYSICS.maxBallTicks||
         (ball.hitAnyPin&&Math.hypot(ball.vx,ball.vz)<.065)){
        if(ball.z>LANE.pitZ)AudioSys.playPit(ball.x);
        ball.active=false;AudioSys.stopRollSound();
      }
    }

    // Domino carry is limited by the momentum of a previously fallen pin.
    // Rack service owns positions after scoring, so the sweep cannot knock
    // additional pins after the roll was counted.
    for(const p of fallingThisStep)advanceFallenPin(p);

    if (ball.active) {
      if (!AudioSys.rollState && AudioSys.sfxOn) AudioSys.startRollSound();
      AudioSys.updateRollSound(Math.hypot(ball.vx, ball.vz),ball.inGutter,ball.x,ball.z);
    } else {
      AudioSys.stopRollSound();
    }

    if (gameState === STATE.ROLLING && !ball.active) {
      gameState = STATE.SETTLING;
      settleTimer = 64;
    } else if (gameState === STATE.SETTLING) {
      settleTimer--;
      // Let the physics settle completely before playing an outcome gag.
      // The gesture gets a readable head start before the existing sweep.
      if(!practiceBearDemo&&settleTimer<=BANTER_TIMING.reactionLead&&!BanterDirector.reacted&&
         pins.every(p=>p.standing||p.cleared||p.snatched||Math.hypot(p.vx,p.vz)<PIN_PHYSICS.stopSpeed))BanterDirector.react();
      if (settleTimer <= 0) {
        if(practiceBearDemo){
          practiceBearDemo=false;
          if(!beginBearSequence({kind:'practice-reset'}))resetPracticeRack();
        }else evaluateRoll();
      }
    } else if (gameState === STATE.PINSETTER) {
      updatePinsetter();
    }
  }

  // =========================================================================
  // 12. RENDERER BRIDGE — graphics.js owns all world art, projection and poses
  // =========================================================================
  function draw() {
    renderer.draw({
      W, H, dpr, isPortrait, vpAlley, vpPin, vpRail, reducedMotion, tick, gameState,
      santaX, holdDir, aimVal, spinVal, powerVal, throwAnim, releaseAge, shakeTimer, shakeAmp,
      ball, pins, pinsetter, gagSequence, particles, callouts, snowFlakes, streak: strikeStreak,
      comedy: ComedyDirector, activeTaunt, santaReaction:SantaDirector.reaction,
      speaker:AudioSys.voiceBusy()?AudioSys.currentVoice?.role:null,
      crudeness:gameSettings.crudeness, guide: buildShotGuide()
    });
    updateMeterUI();
  }

  // =========================================================================
  // 13. INPUT HANDLERS (SPLASH, SANDBOX, HELP, STATS, MIXER, TOUCH & KEYS)
  // =========================================================================
  function inputBlocked() {
    return document.hidden || gameSettings.splashOpen || menuDrawer.classList.contains('open') ||
      !!document.querySelector('.modal.open');
  }
  function syncOverlayUI() {
    const modal = document.querySelector('.modal.open');
    const paused=menuDrawer.classList.contains('open');
    const open = gameSettings.splashOpen || paused || !!modal;
    gameShell.inert = open;
    splashOverlay.inert = !!modal;
    menuDrawer.inert=!!modal||gameSettings.splashOpen;
    AudioSys.setScene(modal?.id==='wavModal'?'lab':gameSettings.splashOpen?'menu':open?'pause':'play');
    document.getElementById('menuBtn').setAttribute('aria-expanded',String(paused));
    document.getElementById('btnScorecard').setAttribute('aria-expanded',String(modal?.id==='scorecardModal'));
    document.getElementById('btnPracticeTools').setAttribute('aria-expanded',String(modal?.id==='practiceModal'));
    if (inputBlocked()) {
      holdDir = 0; draggingLane = false;
      AudioSys.stopRollSound();
    }
  }
  let modalReturnFocus=null;
  function openModal(id,returnFocus=null) {
    AudioSys.init();AudioSys.playMenuTap();
    const previous=document.querySelector('.modal.open');
    if(previous&&previous.id!==id)previous.classList.remove('open');
    const panel=document.getElementById(id);
    modalReturnFocus=returnFocus;
    panel.classList.add('open');
    if(panel.querySelector('.modal-card'))panel.querySelector('.modal-card').scrollTop=0;
    syncOverlayUI();
    const close = document.getElementById(id).querySelector('.close-btn');
    if (close) close.focus({preventScroll:true});
  }
  function closeModal(id) {
    AudioSys.playMenuTap();
    document.getElementById(id).classList.remove('open');
    syncOverlayUI();
    const target = menuDrawer.classList.contains('open')?document.getElementById('btnResume'):
      gameSettings.splashOpen?document.getElementById('btnSplashPlay'):modalReturnFocus||ui.button;
    modalReturnFocus=null;
    if(target&&!target.disabled)target.focus({preventScroll:true});
  }
  function setDrawer(open) {
    if(menuDrawer.classList.contains('open')!==!!open)AudioSys.playMenuTap();
    menuDrawer.classList.toggle('open',!!open);
    if(open)syncMenuReadouts();
    syncOverlayUI();
    if(open)document.getElementById('btnResume').focus({preventScroll:true});
    else if(!inputBlocked()&&!ui.button.disabled)ui.button.focus({preventScroll:true});
  }

  function syncMenuReadouts() {
    const best=personalBest();
    document.getElementById('lobbyBest').textContent=best===null?'—':String(best);
    document.getElementById('lobbyAttitude').textContent=({tame:'GENTLE',classic:'MISCHIEF',uncensored:'WILD'})[gameSettings.crudeness];
    const active=sessionStarted&&gameState!==STATE.GAMEOVER;
    const classic=active&&gameMode==='classic',practice=active&&gameMode==='sandbox';
    document.getElementById('splashPlayTitle').textContent=classic?'Resume match':sessionStarted&&gameState===STATE.GAMEOVER?'Play again':'Play match';
    document.getElementById('splashPlayDetail').textContent=classic?`Frame ${frameIndex+1}/10 · ${getTotalScore()} points`:
      practice?'Start a new ten-frame match':'10 frames · Chase the high score';
    document.getElementById('splashPracticeTitle').textContent=practice?'Resume practice':'Practice & toy box';
    document.getElementById('splashPracticeDetail').textContent=classic?'Switch modes · Current match ends':'Test the gags · No score pressure';
    document.getElementById('lobbySession').textContent=classic?'Your match is paused right where you left it.':
      practice?'Your toy box is paused. Pick up where you left off.':'Choose a mode and let the good rolls begin.';
    document.getElementById('pauseFrame').textContent=gameMode==='sandbox'?'FREE PLAY':
      gameState===STATE.GAMEOVER?'MATCH COMPLETE':`FRAME ${String(frameIndex+1).padStart(2,'0')} / 10`;
    document.getElementById('pauseScore').textContent=gameMode==='sandbox'?'—':String(getTotalScore());
  }

  function syncOptionUI() {
    document.getElementById('optMusicBtn').textContent = `Music: ${AudioSys.musicOn ? 'ON' : 'OFF'}`;
    document.getElementById('optMusicBtn').classList.toggle('active', AudioSys.musicOn);
    document.getElementById('optMusicBtn').setAttribute('aria-pressed',String(AudioSys.musicOn));
    document.getElementById('optSfxBtn').textContent = `SFX: ${AudioSys.sfxOn ? 'ON' : 'OFF'}`;
    document.getElementById('optSfxBtn').classList.toggle('active', AudioSys.sfxOn);
    document.getElementById('optSfxBtn').setAttribute('aria-pressed',String(AudioSys.sfxOn));
    document.getElementById('btnMusic').textContent = `♫ Music: ${AudioSys.musicOn ? 'ON' : 'OFF'}`;
    document.getElementById('btnMusic').setAttribute('aria-pressed',String(AudioSys.musicOn));
    document.getElementById('btnSfx').textContent = `SFX: ${AudioSys.sfxOn ? 'ON' : 'OFF'}`;
    document.getElementById('btnSfx').setAttribute('aria-pressed',String(AudioSys.sfxOn));
    document.querySelectorAll('#crudenessGroup .opt-pill').forEach(b => {
      b.classList.toggle('active', b.dataset.val === gameSettings.crudeness);
      b.setAttribute('aria-pressed',String(b.dataset.val===gameSettings.crudeness));
    });
    document.querySelectorAll('#goreGroup .opt-pill').forEach(b => {
      b.classList.toggle('active', b.dataset.val === gameSettings.gore);
      b.setAttribute('aria-pressed',String(b.dataset.val===gameSettings.gore));
    });
    SponsorDirector.renderMenu();
    syncSoundDesk();
    syncMenuReadouts();
  }

  function startMode(mode) {
    AudioSys.init();
    const switchingMode = (gameMode !== mode);
    gameMode = mode;
    sessionStarted = true;
    gameSettings.splashOpen = false;
    splashOverlay.classList.add('hidden');
    setDrawer(false);
    if (switchingMode || gameState === STATE.GAMEOVER) {
      resetMatch();
    } else {
      updateControlsUI();
    }
    if(!ui.button.disabled)ui.button.focus({preventScroll:true});
  }

  document.getElementById('btnSplashPlay').addEventListener('click', () => startMode('classic'));
  document.getElementById('btnSplashSandbox').addEventListener('click', () => startMode('sandbox'));
  document.getElementById('btnNextSponsor').addEventListener('click',()=>{AudioSys.init();AudioSys.playMenuTap();SponsorDirector.nextMenu();});
  document.getElementById('btnLodgeAudio').addEventListener('click',()=>{
    // The first tap unlocks Safari/Chrome. Later taps toggle the whole mix.
    if(AudioSys.ctx?.state==='running'){
      const on=!(AudioSys.musicOn||AudioSys.sfxOn);
      AudioSys.musicOn=on;AudioSys.sfxOn=on;
      AudioSys.applyGains();AudioSys.savePrefs();
    }else{
      if(!AudioSys.musicOn&&!AudioSys.sfxOn){AudioSys.musicOn=true;AudioSys.sfxOn=true;AudioSys.savePrefs();}
      AudioSys.init();
    }
    syncOptionUI();
  });
  document.getElementById('btnSplashSettings').addEventListener('click',()=>openModal('settingsModal'));
  document.getElementById('btnPauseSettings').addEventListener('click',()=>openModal('settingsModal'));
  document.getElementById('closeSettingsBtn').addEventListener('click',()=>closeModal('settingsModal'));

  document.getElementById('btnMainMenu').addEventListener('click', () => {
    gameSettings.splashOpen = true;
    setDrawer(false);
    SponsorDirector.nextMenu();
    syncOptionUI();
    syncSandboxBar();
    splashOverlay.classList.remove('hidden');
    syncOverlayUI();
    document.getElementById('btnSplashPlay').focus({preventScroll:true});
  });
  document.getElementById('btnHelp').addEventListener('click', () => {
    openModal('helpModal');
  });
  document.getElementById('btnSplashHelp').addEventListener('click', () => {
    openModal('helpModal');
  });
  document.getElementById('closeHelpBtn').addEventListener('click', () => {
    closeModal('helpModal');
  });

  function resetPracticeRack() {
    clearRackAnimation();
    activeTaunt = null; particles = []; callouts = [];
    ComedyDirector.laneEvent = null;
    rollInFrame = 0;
    createFreshPins();
    prepNextTurn();
  }

  // Desktop toolbar and the mobile toy-box sheet execute the same gag.
  function runPracticeGag(g){
    if(inputBlocked()||gameMode!=='sandbox'||practiceGagDisabled(g))return;
    AudioSys.init();
    if (gagSequence) {
      if (g==='rack') {
        gagSequence.next={kind:'practice-reset'};
        updateMeterUI();
      }
      return;
    }
    if(ComedyDirector.bearEvent||practiceBearDemo){
      // An already-started rescue always gets its pickup and exit. The
      // explicit practice Rack button queues a fresh rack afterward.
      if(g==='rack'&&ComedyDirector.bearEvent)ComedyDirector.bearEvent.next={kind:'practice-reset'};
      return;
    }
    if (gameState>STATE.POWER && g!=='rack')return;
    const standing = pins.filter(p => p.standing && !p.cleared && !p.snatched);
    if (g === 'bear') {
      startPracticeBearDemo();
    } else if(g==='shuffle'){
      ElfDirector.startShuffle();
    } else if(g==='dodge'){
      if(ElfDirector.queueDodge())updateControlsUI();
    } else if(['bird','double-bird','belch'].includes(g)){
      BanterDirector.start(g,'demo');
    } else if(g==='santa'){
      SantaDirector.demo();
    } else if(g==='sponsor'){
      ComedyDirector.spawnSkyEvent('rudolph');
    } else if (g === 'reindeer' || g === 'frog') {
      ComedyDirector.spawnLaneEvent(g);
    } else if (g === 'moon') {
      beginMoonSequence({kind:'resume',state:gameState},standing);
    } else if (g === 'fart') {
      beginMisfireSequence({kind:'resume',state:gameState},standing,true);
    } else if (g === 'rack') {
      const speaker=standing.find(pin=>pin.gesture?.context==='demo');
      if(!holdHeckle({kind:'practice-reset'},speaker))resetPracticeRack();
    }
  }
  for(const btn of desktopGags())btn.addEventListener('click',()=>runPracticeGag(btn.dataset.gag));
  for(const btn of sheetGags())btn.addEventListener('click',()=>{
    if(btn.disabled||!document.getElementById('practiceModal').classList.contains('open'))return;
    closeModal('practiceModal');runPracticeGag(btn.dataset.gag);
  });
  document.getElementById('btnPracticeRack').addEventListener('click',()=>runPracticeGag('rack'));
  document.getElementById('btnPracticeTools').addEventListener('click',()=>{
    if(inputBlocked()||gameMode!=='sandbox')return;
    syncPracticeControls();openModal('practiceModal',document.getElementById('btnPracticeTools'));
  });
  document.getElementById('closePracticeBtn').addEventListener('click',()=>closeModal('practiceModal'));
  document.getElementById('btnScorecard').addEventListener('click',()=>{
    if(inputBlocked()||gameMode!=='classic')return;
    renderScorecard();openModal('scorecardModal',document.getElementById('btnScorecard'));
  });
  document.getElementById('closeScorecardBtn').addEventListener('click',()=>closeModal('scorecardModal'));

  document.getElementById('optMusicBtn').addEventListener('click', () => {
    AudioSys.init();
    AudioSys.musicOn = !AudioSys.musicOn;
    AudioSys.applyGains();AudioSys.savePrefs();
    syncOptionUI();
  });
  document.getElementById('optSfxBtn').addEventListener('click', () => {
    AudioSys.init();
    AudioSys.sfxOn = !AudioSys.sfxOn;
    AudioSys.applyGains();AudioSys.savePrefs();
    syncOptionUI();
  });
  document.querySelectorAll('#crudenessGroup .opt-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      gameSettings.crudeness = btn.dataset.val;
      AudioSys.stopDialogue();AudioSys.stopPreview();
      BanterDirector.modeChanged();
      SantaDirector.stop();SponsorDirector.modeChanged();
      if (gagSequence?.kind==='moon') {
        gagSequence.covered=gameSettings.crudeness==='tame';
        for(const p of gagSequence.crew)p.pantsDown=!p.facingSanta&&!gagSequence.covered;
      }
      saveGameSettings();
      syncOptionUI();syncPracticeControls();
    });
  });
  document.querySelectorAll('#goreGroup .opt-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      gameSettings.gore = btn.dataset.val;
      saveGameSettings();
      syncOptionUI();
    });
  });
  document.getElementById('btnSplashScores').addEventListener('click', () => {
    renderLeaderboard(pendingScoreSave);
    openModal('lbModal');
  });
  document.getElementById('btnSplashWav').addEventListener('click', () => {
    AudioSys.init();
    renderWavStudio();
    openModal('wavModal');
  });

  document.getElementById('menuBtn').addEventListener('click', () => {
    setDrawer(!menuDrawer.classList.contains('open'));
  });
  document.getElementById('btnResume').addEventListener('click',()=>setDrawer(false));
  document.getElementById('btnResumeClose').addEventListener('click',()=>setDrawer(false));
  menuDrawer.addEventListener('click',e=>{if(e.target===menuDrawer)setDrawer(false);});
  document.getElementById('btnScores').addEventListener('click', () => {
    renderLeaderboard(pendingScoreSave);
    openModal('lbModal');
  });
  document.getElementById('btnWav').addEventListener('click', () => {
    AudioSys.init();
    renderWavStudio();
    openModal('wavModal');
  });
  document.getElementById('btnMusic').addEventListener('click', () => {
    AudioSys.init();
    AudioSys.musicOn = !AudioSys.musicOn;
    AudioSys.applyGains();AudioSys.savePrefs();
    syncOptionUI();
  });
  document.getElementById('btnSfx').addEventListener('click', () => {
    AudioSys.init();
    AudioSys.sfxOn = !AudioSys.sfxOn;
    AudioSys.applyGains();AudioSys.savePrefs();
    syncOptionUI();
  });
  document.getElementById('btnNew').addEventListener('click', () => {
    setDrawer(false);
    resetMatch();
  });

  document.getElementById('closeLbBtn').addEventListener('click', () => {
    closeModal('lbModal');
  });
  document.getElementById('lbSaveBtn').addEventListener('click', () => {
    const inp = document.getElementById('lbNameInput');
    if (pendingScoreSave !== null) {
      saveScore(inp.value, pendingScoreSave);
      pendingScoreSave = null;
      renderLeaderboard(null);
      syncMenuReadouts();
    }
  });
  document.getElementById('btnCopySummary').addEventListener('click', async () => {
    const btn = document.getElementById('btnCopySummary');
    const score = pendingScoreSave !== null ? pendingScoreSave : getTotalScore();
    const summary = buildShareText(score);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summary);
      } else {
        const ta = document.createElement('textarea');
        ta.value = summary;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      btn.textContent = '✅ Copied to Clipboard!';
    } catch (e) {
      btn.textContent = '📋 Copy Failed (Check Permissions)';
    }
  });

  document.getElementById('closeWavBtn').addEventListener('click', () => {
    closeModal('wavModal');
  });

  function bindVolSlider(id, valId, key) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      AudioSys.init();
      const pct = Number(el.value);
      AudioSys.vols[key] = pct / 100;
      document.getElementById(valId).textContent = `${pct}%`;
      AudioSys.applyGains();
      AudioSys.savePrefs();
    });
  }
  bindVolSlider('volMaster', 'volMasterVal', 'master');
  bindVolSlider('volSfx', 'volSfxVal', 'sfx');
  bindVolSlider('volMusic', 'volMusicVal', 'music');
  bindVolSlider('volVoice', 'volVoiceVal', 'voice');
  bindVolSlider('volAmbience', 'volAmbienceVal', 'ambience');

  for(const [id,key] of Object.entries({btnLabSfx:'sfxOn',btnLabMusic:'musicOn',btnVoiceToggle:'voiceOn',btnAmbienceToggle:'ambienceOn'})){
    document.getElementById(id).addEventListener('click',()=>{
      AudioSys.init();AudioSys[key]=!AudioSys[key];
      AudioSys.applyGains();AudioSys.savePrefs();syncOptionUI();
    });
  }
  document.getElementById('btnResetWavs').addEventListener('click',()=>{
    wavRevision++;AudioSys.stopPreview();AudioSys.clearCustom();
    document.getElementById('wavImportStatus').textContent='Restored original audio library.';
    renderWavStudio();
  });
  const previewButtons={btnPreviewRoll:'roll',btnPreviewImpact:'impact',btnPreviewElf:'elf',
    btnPreviewSanta:'santa',btnPreviewRadio:'radio',btnPreviewBear:'bear',
    btnPreviewPranks:'pranks',btnPreviewStrike:'strike',btnPreviewMusic:'music'};
  for(const [id,kind] of Object.entries(previewButtons)){
    document.getElementById(id).addEventListener('click',()=>{
      const options=auditionOptions();
      if(kind==='elf')options.text=TAUNT_POOLS[gameSettings.crudeness][gameSettings.crudeness==='tame'?0:2];
      if(kind==='santa')options.text=SANTA_LINES[gameSettings.crudeness].cheer[0];
      AudioSys.audition(kind,options);
    });
  }
  document.getElementById('btnAudioStop').addEventListener('click',()=>AudioSys.stopPreview());

  document.getElementById('actionBtn').addEventListener('click', handlePrimaryAction);

  function nudge(dir) {
    if(inputBlocked() || gameState>STATE.POWER)return;
    AudioSys.init();
    if (gameState === STATE.POSITION) {
      santaX = Math.max(-LANE.halfW+.18,Math.min(LANE.halfW-.18,santaX+dir*.14));
    } else {
      spinVal = Math.max(-1,Math.min(1,spinVal+dir*.18));
    }
    updateMeterUI();
  }
  function bindHold(btnId, dir) {
    const el = document.getElementById(btnId);
    el.addEventListener('pointerdown', e => {
      if (inputBlocked() || gameState>STATE.POWER || e.isPrimary===false || (e.button !== undefined && e.button !== 0)) return;
      e.preventDefault();
      holdDir=dir;
      if(el.setPointerCapture)try{el.setPointerCapture(e.pointerId);}catch(_){}
      nudge(dir);
    });
    const stop = () => { if (holdDir===dir)holdDir=0; };
    el.addEventListener('pointerup',stop); el.addEventListener('pointercancel',stop);
    el.addEventListener('lostpointercapture',stop);
    // An accessible keyboard-activated click is one nudge, never a stuck hold.
    el.addEventListener('click',e=>{if(e.detail===0)nudge(dir);});
  }
  bindHold('btnLeft', -1);
  bindHold('btnRight', 1);

  let draggingLane = false;
  let dragPointer = null;
  function applyAlleyDrag(clientX) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left)*W/Math.max(1,rect.width);
    const norm = Math.max(-1,Math.min(1,((x-vpAlley.x)/vpAlley.w)*2-1));
    if (gameState === STATE.POSITION) {
      const p = Gfx.projectToVP(0,0,.5,vpAlley);
      santaX = Math.max(-LANE.halfW+.18,Math.min(LANE.halfW-.18,(x-p.x)/p.s));
    } else if (gameState === STATE.AIM || gameState === STATE.POWER) {
      spinVal = norm;
    }
    updateMeterUI();
  }
  canvas.addEventListener('pointerdown',e=>{
    if (menuDrawer.classList.contains('open')) {setDrawer(false);return;}
    if(inputBlocked() || gameState>STATE.POWER || draggingLane || e.isPrimary===false || (e.button!==undefined&&e.button!==0))return;
    AudioSys.init();
    const r=canvas.getBoundingClientRect();
    const x=(e.clientX-r.left)*W/Math.max(1,r.width), y=(e.clientY-r.top)*H/Math.max(1,r.height);
    if(x<vpAlley.x||x>vpAlley.x+vpAlley.w||y<vpAlley.y||y>vpAlley.y+vpAlley.h)return;
    e.preventDefault();draggingLane=true;dragPointer=e.pointerId;
    if(canvas.setPointerCapture)try{canvas.setPointerCapture(e.pointerId);}catch(_){}
    applyAlleyDrag(e.clientX);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!draggingLane||inputBlocked()||e.pointerId!==dragPointer)return;
    applyAlleyDrag(e.clientX);
  });
  function releaseInput() { draggingLane=false; dragPointer=null; holdDir=0; }
  window.addEventListener('pointerup',releaseInput);
  window.addEventListener('pointercancel',releaseInput);
  canvas.addEventListener('lostpointercapture',releaseInput);
  window.addEventListener('blur',releaseInput);
  document.addEventListener('visibilitychange',()=>{
    releaseInput();AudioSys.setHidden(document.hidden);if(!document.hidden)scheduleResize();
  });
  window.addEventListener('pagehide',()=>AudioSys.setHidden(true));
  window.addEventListener('pageshow',()=>{AudioSys.setHidden(document.hidden);scheduleResize();});

  window.addEventListener('keydown',e=>{
    // Keep keyboard navigation within whichever full-screen panel owns input.
    if(e.code==='Tab'){
      const root=document.querySelector('.modal.open')||
        (gameSettings.splashOpen?splashOverlay:menuDrawer.classList.contains('open')?menuDrawer:null);
      if(root?.querySelectorAll){
        const controls=[...root.querySelectorAll('button:not([disabled]),input:not([disabled]),[tabindex="0"]')].filter(el=>el.getClientRects().length);
        if(controls.length){
          const active=document.activeElement,first=controls[0],last=controls[controls.length-1];
          if(!controls.includes(active)||(e.shiftKey?active===first:active===last)){
            e.preventDefault();(e.shiftKey?last:first).focus();
          }
        }
      }
      return;
    }
    if(e.code==='Escape'){
      const modal=document.querySelector('.modal.open');
      if(modal){closeModal(modal.id);return;}
      if(menuDrawer.classList.contains('open')){setDrawer(false);return;}
      if(!gameSettings.splashOpen&&!document.hidden){setDrawer(true);return;}
    }
    if(inputBlocked())return;
    const active = document.activeElement;
    if(gameState===STATE.GAG_HOLD||gameState===STATE.BEAR_PICKUP||practiceBearDemo) {
      const bowlingKey=['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code);
      const primaryKey=['Space','Enter'].includes(e.code);
      if(bowlingKey || (primaryKey&&(!active||active.tagName!=='BUTTON'||active===ui.button)))e.preventDefault();
      return;
    }
    if(active && (active.tagName==='INPUT' || active.tagName==='TEXTAREA' || active.isContentEditable))return;
    if(e.code==='ArrowLeft'||e.code==='KeyA'){e.preventDefault();holdDir=-1;}
    else if(e.code==='ArrowRight'||e.code==='KeyD'){e.preventDefault();holdDir=1;}
    else if(e.code==='Space'||e.code==='Enter'){
      // Other focused buttons keep their normal keyboard activation.
      if(active&&active.tagName==='BUTTON'&&active!==ui.button)return;
      e.preventDefault();
      if(!e.repeat)handlePrimaryAction();
    }
  });
  window.addEventListener('keyup',e=>{
    if((e.code==='ArrowLeft'||e.code==='KeyA')&&holdDir===-1)holdDir=0;
    if((e.code==='ArrowRight'||e.code==='KeyD')&&holdDir===1)holdDir=0;
  });

  // =========================================================================
  // 14. FIXED-60HZ GAME LOOP & BOOTSTRAP
  // =========================================================================
  const STEP = 1000 / 60;
  let lastTime = performance.now();
  let acc = 0;

  function gameLoop(now) {
    const dt = Math.max(0, Math.min(80, now - lastTime));
    lastTime = now;
    if (document.hidden) {
      acc = 0;
      requestAnimationFrame(gameLoop);
      return;
    }
    // The scene remains visible behind menus without re-rendering it at 60Hz.
    if (inputBlocked()) {
      acc = 0;
      if(redrawRequested) { draw(); redrawRequested = false; }
      requestAnimationFrame(gameLoop);
      return;
    }
    acc+=dt;
    let stepped=false;
    while(acc>=STEP){
      update();acc-=STEP;stepped=true;
    }
    // A 120 Hz phone does not need to redraw the same 60 Hz simulation
    // frame twice. Resize or an explicit paint still gets a fresh frame.
    if(stepped||redrawRequested){draw();redrawRequested=false;}
    requestAnimationFrame(gameLoop);
  }

  function initGame() {
    resizeCanvas();
    window.addEventListener('resize',scheduleResize);
    window.addEventListener('orientationchange',scheduleResize);
    if(window.visualViewport){
      window.visualViewport.addEventListener('resize',scheduleResize);
      window.visualViewport.addEventListener('scroll',scheduleResize);
    }
    if(typeof ResizeObserver!=='undefined'){
      resizeObserver=new ResizeObserver(scheduleResize);
      resizeObserver.observe(stage);
    }
    syncOptionUI();
    resetMatchStats();
    createFreshPins();
    ElfDirector.reset();
    BanterDirector.reset();
    SantaDirector.reset();
    prepNextTurn();
    syncOverlayUI();
    document.getElementById('btnSplashPlay').focus({preventScroll:true});
    requestAnimationFrame(gameLoop);
  }

  if (document.readyState === 'complete') initGame();
  else window.addEventListener('load', initGame);
})();
