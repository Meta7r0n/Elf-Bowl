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
    MOON_HOLD: 8, // a fixed-step gag beat before its queued rack action
    BEAR_PICKUP: 9
  };

  // 60 Hz: turn for 0.2s, hold the joke for 1.6s, return for 0.2s.
  // This is deliberately a simulation timer, never a wall-clock timeout.
  const MOON_TIMING = Object.freeze({turnIn:12,hold:96,turnOut:12});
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
  let W = 0, H = 0, dpr = 1;
  let isPortrait = false, vpAlley = null, vpPin = null;
  let resizeObserver = null;
  let redrawRequested = true;

  function resizeCanvas() {
    // The masthead and control deck have real layout space. Never project under them.
    const rect = stage.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width)), height = Math.max(1, Math.round(rect.height));
    // A bounded backing surface is especially useful on high-DPI phones.
    const scale = Math.max(1, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(8e6/(width*height))));
    if (width === W && height === H && scale === dpr) return;
    W = width; H = height; dpr = scale;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    const v = Gfx.layout(W, H, LANE);
    isPortrait = v.portrait; vpAlley = v.alley; vpPin = v.pin;
    renderer.invalidate();
    redrawRequested = true;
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
  const AUDIO_PREFS_KEY = 'elf_bowling_audio_prefs_v1';
  const WAV_SLOTS = [
    { key: 'elfLaugh', label: 'Toy voice / Banter' },
    { key: 'elfHit', label: 'Toy impact / Clatter' },
    { key: 'gutter', label: 'Gutterball Yell' },
    { key: 'moon', label: 'Mooning prank' },
    { key: 'fart', label: 'Spring misfire' },
    { key: 'santaGrunt', label: 'Santa Throw Grunt' },
    { key: 'strike', label: 'Santa Strike / Spare' },
    { key: 'commentary', label: 'Commentary / Courier' },
    { key: 'music', label: 'Background Music (Loop)' }
  ];

  const AudioSys = {
    ctx: null,
    masterGain: null,
    sfxGain: null,
    musicGain: null,
    sfxOn: true,
    musicOn: true,
    voiceOn: true,
    vols: { master: 0.85, sfx: 0.9, music: 0.55 },
    musicTimer: null,
    musicStep: 0,
    customBuffers: {},
    customNames: {},
    customMusicNode: null,
    rollState: null,

    loadPrefs() {
      try {
        const raw = localStorage.getItem(AUDIO_PREFS_KEY);
        if (raw) {
          const p = JSON.parse(raw);
          if (typeof p.master === 'number') this.vols.master = Math.max(0, Math.min(1, p.master));
          if (typeof p.sfx === 'number') this.vols.sfx = Math.max(0, Math.min(1, p.sfx));
          if (typeof p.music === 'number') this.vols.music = Math.max(0, Math.min(1, p.music));
          if (typeof p.voiceOn === 'boolean') this.voiceOn = p.voiceOn;
        }
      } catch (e) {}
    },
    savePrefs() {
      try {
        localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify({
          master: this.vols.master,
          sfx: this.vols.sfx,
          music: this.vols.music,
          voiceOn: this.voiceOn
        }));
      } catch (e) {}
    },
    applyGains() {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.vols.master, now, 0.02);
      this.sfxGain.gain.setTargetAtTime(this.sfxOn ? this.vols.sfx : 0, now, 0.02);
      this.musicGain.gain.setTargetAtTime(this.musicOn ? this.vols.music : 0, now, 0.02);
    },
    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          this.ctx = new AC();
          this.masterGain = this.ctx.createGain();
          this.sfxGain = this.ctx.createGain();
          this.musicGain = this.ctx.createGain();
          const comp = this.ctx.createDynamicsCompressor ? this.ctx.createDynamicsCompressor() : null;
          this.sfxGain.connect(this.masterGain);
          this.musicGain.connect(this.masterGain);
          if (comp) {
            this.masterGain.connect(comp);
            comp.connect(this.ctx.destination);
          } else {
            this.masterGain.connect(this.ctx.destination);
          }
          this.applyGains();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.musicOn && !this.musicTimer && !this.customMusicNode) {
        this.startMusic();
      }
    },
    hasCustom(slotKey) {
      return !!(this.customBuffers[slotKey] && this.customBuffers[slotKey].length);
    },
    playCustom(slotKey, vol = 0.85, loop = false) {
      if (!this.ctx) return false;
      if (slotKey === 'music' && !this.musicOn) return false;
      if (slotKey !== 'music' && !this.sfxOn) return false;
      const arr = this.customBuffers[slotKey];
      if (!arr || !arr.length) return false;
      try {
        const buf = arr[Math.floor(Math.random() * arr.length)];
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = loop;
        const g = this.ctx.createGain();
        g.gain.value = vol;
        src.connect(g);
        g.connect(slotKey === 'music' ? this.musicGain : this.sfxGain);
        src.start(0);
        if (loop && slotKey === 'music') {
          this.stopCustomMusic();
          this.customMusicNode = src;
        }
        return true;
      } catch (e) { return false; }
    },
    stopCustomMusic() {
      if (this.customMusicNode) {
        try { this.customMusicNode.stop(); } catch (e) {}
        this.customMusicNode = null;
      }
    },
    tone(freq, dur, type = 'triangle', vol = 0.14, delay = 0, slideTo = null, bus = 'sfx') {
      if (!this.ctx) return;
      if (bus === 'sfx' && !this.sfxOn) return;
      if (bus === 'music' && !this.musicOn) return;
      try {
        const now = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(bus === 'music' ? this.musicGain : this.sfxGain);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (e) {}
    },
    noise(dur, vol = 0.16, delay = 0, cutoff = 1200, filterType = 'lowpass', q = 1, bus = 'sfx') {
      if (!this.ctx) return;
      if (bus === 'sfx' && !this.sfxOn) return;
      if (bus === 'music' && !this.musicOn) return;
      try {
        const now = this.ctx.currentTime + delay;
        const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = filterType;
        filt.frequency.setValueAtTime(cutoff, now);
        filt.Q.value = q;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(filt);
        filt.connect(g);
        g.connect(bus === 'music' ? this.musicGain : this.sfxGain);
        src.start(now);
      } catch (e) {}
    },
    startRollSound() {
      if (!this.sfxOn || !this.ctx) return;
      this.stopRollSound();
      try {
        const sr = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sr * 2, sr);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 280;
        filt.Q.value = 1.4;
        const rumbleOsc = this.ctx.createOscillator();
        rumbleOsc.type = 'sine';
        rumbleOsc.frequency.value = 62;
        const g = this.ctx.createGain();
        g.gain.value = 0.001;
        const oscGain = this.ctx.createGain();
        oscGain.gain.value = 0.25;
        src.connect(filt);
        filt.connect(g);
        rumbleOsc.connect(oscGain);
        oscGain.connect(g);
        g.connect(this.sfxGain);
        src.start();
        rumbleOsc.start();
        this.rollState = { src, filt, rumbleOsc, g };
      } catch (e) {}
    },
    updateRollSound(speed, inGutter) {
      if (!this.rollState || !this.ctx) return;
      const now = this.ctx.currentTime;
      const norm = Math.min(1, Math.max(0, speed / 0.52));
      const targetFreq = inGutter ? 140 : (210 + norm * 360);
      const targetGain = this.sfxOn ? (inGutter ? 0.08 : 0.04 + norm * 0.14) : 0;
      this.rollState.filt.frequency.setTargetAtTime(targetFreq, now, 0.05);
      this.rollState.rumbleOsc.frequency.setTargetAtTime(inGutter ? 46 : 56 + norm * 28, now, 0.05);
      this.rollState.g.gain.setTargetAtTime(targetGain, now, 0.05);
    },
    stopRollSound() {
      if (!this.rollState) return;
      try {
        const { src, rumbleOsc, g } = this.rollState;
        if (this.ctx) g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
        setTimeout(() => { try { src.stop(); rumbleOsc.stop(); } catch (e) {} }, 90);
      } catch (e) {}
      this.rollState = null;
    },
    speak(text, isSanta = false) {
      if (!this.voiceOn || !this.sfxOn) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        const clean = String(text).replace(/[*!]+/g, '').trim();
        if (!clean) return;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(clean);
        u.pitch = isSanta ? 0.62 : 1.65;
        u.rate = isSanta ? 0.95 : 1.18;
        u.volume = Math.min(1, this.vols.master * this.vols.sfx);
        window.speechSynthesis.speak(u);
      } catch (e) {}
    },
    startMusic() {
      if (!this.musicOn || !this.ctx) return;
      if (this.playCustom('music', 0.65, true)) return;
      if (this.musicTimer) return;
      const melody = [
        330, 330, 330, 0, 330, 330, 330, 0, 330, 392, 262, 294, 330, 0, 0, 0,
        349, 349, 349, 349, 349, 330, 330, 330, 330, 294, 294, 330, 294, 0, 392, 0
      ];
      const bass = [
        131, 0, 196, 0, 131, 0, 196, 0, 131, 0, 196, 0, 131, 0, 196, 0,
        175, 0, 131, 0, 131, 0, 196, 0, 147, 0, 196, 0, 196, 0, 147, 0
      ];
      this.musicTimer = setInterval(() => {
        if (!this.musicOn || !this.ctx || this.ctx.state !== 'running') return;
        const idx = this.musicStep % melody.length;
        const f = melody[idx];
        const b = bass[idx];
        this.musicStep++;
        if (f > 0) this.tone(f, 0.19, 'triangle', 0.075, 0, null, 'music');
        if (b > 0) this.tone(b, 0.21, 'sine', 0.06, 0, null, 'music');
        if (idx % 2 === 1) this.noise(0.04, 0.025, 0, 5200, 'highpass', 1, 'music');
      }, 235);
    },
    stopMusic() {
      if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
      this.stopCustomMusic();
    },
    playThrow() {
      if (this.playCustom('santaGrunt', 0.85)) return;
      this.tone(165, 0.18, 'sawtooth', 0.13, 0, 92);
      this.noise(0.16, 0.12, 0.02, 750);
    },
    playPinHit(big = false) {
      if (big && Math.random() < 0.45 && this.playCustom('elfHit', 0.85)) return;
      const pitchJitter = 0.88 + Math.random() * 0.28;
      this.noise(0.09, big ? 0.24 : 0.14, 0, 2200 * pitchJitter, 'bandpass', 2.2);
      this.tone(660 * pitchJitter, 0.09, 'triangle', big ? 0.16 : 0.1, 0, 260);
      this.tone(1140 * pitchJitter, 0.07, 'sine', big ? 0.1 : 0.06, 0.025, 420);
      this.noise(0.06, 0.09, 0.06, 1700, 'bandpass', 1.8);
      if (big) this.tone(760 * pitchJitter, 0.14, 'triangle', 0.11, 0.03, 1280);
    },
    playCrowdCheer(big = true) {
      if (!this.sfxOn || !this.ctx) return;
      this.noise(big ? 0.95 : 0.55, big ? 0.16 : 0.1, 0.05, 1100, 'bandpass', 0.9);
      this.noise(big ? 0.85 : 0.45, big ? 0.12 : 0.07, 0.12, 2400, 'bandpass', 1.1);
      if (big) {
        [523, 659, 784, 1046].forEach((n, i) => this.tone(n, 0.24, 'triangle', 0.11, 0.06 + i * 0.07));
      }
    },
    playCrowdGroan() {
      if (!this.sfxOn || !this.ctx) return;
      this.noise(0.65, 0.12, 0.04, 520, 'bandpass', 1.6);
      this.tone(240, 0.24, 'sawtooth', 0.09, 0.04, 175);
      this.tone(175, 0.34, 'sawtooth', 0.09, 0.24, 118);
    },
    playStrike() {
      if (!this.playCustom('strike', 0.9)) {
        [523, 659, 784, 1046].forEach((n, i) => this.tone(n, 0.22, 'square', 0.12, i * 0.08));
      }
      this.playCrowdCheer(true);
    },
    playSantaReaction(kind) {
      // Lower comic-register voice stabs; no interruption on every strike.
      if(kind==='cheer'){
        [112,129,101].forEach((f,i)=>this.tone(f,.13,'triangle',.13,i*.145,f*.73));
      }else if(kind==='moon'){
        this.tone(155,.19,'triangle',.14,0,84);
      }else{
        this.tone(104,.24,'sawtooth',.07,0,70);
        this.tone(89,.13,'triangle',.10,.17,58);
      }
    },
    playMenuTap() {
      if(!this.ctx||!this.sfxOn)return;
      this.tone(392,.045,'triangle',.055,0,520);
      this.tone(587,.040,'sine',.035,.025,660);
    },
    playGutter() {
      if (!this.playCustom('gutter', 0.9)) {
        this.tone(320, 0.24, 'sawtooth', 0.12, 0, 140);
        this.tone(240, 0.34, 'sawtooth', 0.12, 0.18, 95);
      }
      this.playCrowdGroan();
    },
    playMoon() {
      if (this.playCustom('moon', 0.9)) return;
      this.tone(360, 0.08, 'square', 0.12, 0, 520);
      this.tone(290, 0.09, 'square', 0.12, 0.14, 440);
      this.noise(0.08, 0.18, 0.12, 2200);
    },
    playFart() {
      if (this.playCustom('fart', 0.9)) return;
      this.tone(115, 0.38, 'sawtooth', 0.19, 0, 48);
      this.noise(0.34, 0.2, 0.02, 420);
    },
    playBelch() {
      this.tone(154,.29,'sawtooth',.13,0,82);
      this.tone(85,.18,'triangle',.12,.15,48);
      this.noise(.22,.10,.04,620,'lowpass');
    },
    playRaspberry() {
      this.tone(175,.23,'sawtooth',.11,0,105);
      this.noise(.20,.09,.025,2300,'bandpass',1.8);
    },
    playChomp() {
      this.noise(.075,.16,0,1400,'bandpass',2);
      this.tone(112,.14,'triangle',.15,.025,58);
    },
    playClank() {
      this.noise(0.09, 0.16, 0, 2600, 'bandpass', 2.4);
      this.tone(240, 0.1, 'square', 0.09, 0, 150);
    },
    playPop() {
      this.tone(220, 0.09, 'sine', 0.18, 0, 880);
      this.noise(0.06, 0.15, 0.04, 3000, 'bandpass', 1.8);
    },
    playBonk() {
      this.tone(260, 0.16, 'triangle', 0.22, 0, 85);
      this.tone(520, 0.12, 'sine', 0.14, 0.06, 390);
    },
    playSquish() {
      this.noise(0.14, 0.18, 0, 900);
      this.tone(320, 0.15, 'sawtooth', 0.12, 0, 90);
    },
    playRoar() {
      if (this.playCustom('commentary', 0.9)) return;
      this.tone(120, 0.55, 'sawtooth', 0.2, 0, 62);
      this.noise(0.5, 0.2, 0.04, 580);
    },
    playTaunt() {
      if (this.playCustom('elfLaugh', 0.8)) return;
      this.tone(620, 0.08, 'triangle', 0.09, 0, 760);
      this.tone(720, 0.08, 'triangle', 0.09, 0.09, 640);
    }
  };
  AudioSys.loadPrefs();

  function renderWavStudio() {
    const vm = document.getElementById('volMaster');
    const vs = document.getElementById('volSfx');
    const vmu = document.getElementById('volMusic');
    const vBtn = document.getElementById('btnVoiceToggle');
    if (vm) { vm.value = Math.round(AudioSys.vols.master * 100); document.getElementById('volMasterVal').textContent = `${vm.value}%`; }
    if (vs) { vs.value = Math.round(AudioSys.vols.sfx * 100); document.getElementById('volSfxVal').textContent = `${vs.value}%`; }
    if (vmu) { vmu.value = Math.round(AudioSys.vols.music * 100); document.getElementById('volMusicVal').textContent = `${vmu.value}%`; }
    if (vBtn) {
      vBtn.textContent = `🗣️ Retro Voice: ${AudioSys.voiceOn ? 'ON' : 'OFF'}`;
      vBtn.className = 'wav-btn ' + (AudioSys.voiceOn ? 'test' : 'clear');
    }

    const container = document.getElementById('wavSlotsContainer');
    container.innerHTML = '';
    WAV_SLOTS.forEach(slot => {
      const names = AudioSys.customNames[slot.key] || [];
      const row = document.createElement('div');
      row.className = 'wav-slot';
      row.innerHTML = `
        <div class="wav-info">
          <div class="wav-title">${slot.label}</div>
          <div class="wav-sub"></div>
        </div>
        <div class="wav-actions">
          <label class="wav-btn">Load<input type="file" accept="audio/*" multiple style="display:none" /></label>
          <button class="wav-btn test" type="button">Test</button>
          <button class="wav-btn clear" type="button">✕</button>
        </div>
      `;
      row.querySelector('.wav-sub').textContent = names.length ? `${names.length} file(s): ${names.join(', ')}` : 'Built-in retro synth';
      const input = row.querySelector('input');
      input.addEventListener('change', async (e) => {
        AudioSys.init();
        const files = Array.from(e.target.files || []);
        if (!files.length || !AudioSys.ctx) return;
        const decoded = [];
        const fileNames = [];
        for (const f of files) {
          try {
            const ab = await f.arrayBuffer();
            const buf = await AudioSys.ctx.decodeAudioData(ab.slice(0));
            decoded.push(buf);
            fileNames.push(f.name);
          } catch (err) {}
        }
        if (decoded.length) {
          AudioSys.customBuffers[slot.key] = (AudioSys.customBuffers[slot.key] || []).concat(decoded);
          AudioSys.customNames[slot.key] = (AudioSys.customNames[slot.key] || []).concat(fileNames);
          if (slot.key === 'music' && AudioSys.musicOn) {
            AudioSys.stopMusic();
            AudioSys.startMusic();
          }
          renderWavStudio();
        }
      });
      row.querySelector('.test').addEventListener('click', () => {
        AudioSys.init();
        if (slot.key === 'music') {
          AudioSys.stopMusic();
          AudioSys.startMusic();
        } else if (!AudioSys.playCustom(slot.key, 0.9)) {
          if (slot.key === 'elfLaugh') AudioSys.playTaunt();
          else if (slot.key === 'elfHit') AudioSys.playPinHit(true);
          else if (slot.key === 'gutter') AudioSys.playGutter();
          else if (slot.key === 'moon') AudioSys.playMoon();
          else if (slot.key === 'fart') AudioSys.playFart();
          else if (slot.key === 'santaGrunt') AudioSys.playThrow();
          else if (slot.key === 'strike') AudioSys.playStrike();
          else AudioSys.playRoar();
        }
      });
      row.querySelector('.clear').addEventListener('click', () => {
        delete AudioSys.customBuffers[slot.key];
        delete AudioSys.customNames[slot.key];
        if (slot.key === 'music') {
          AudioSys.stopMusic();
          if (AudioSys.musicOn) AudioSys.startMusic();
        }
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
  let moonSequence = null; // active pose + exactly one continuation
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
  // 5. TAUNTS, CRUDENESS FILTER & SPEECH BUBBLES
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
      timer: options.timer??260,
      fade: options.fade??60,
      fadeTotal:options.fade??60,
      crude:options.crude===true||(!text&&gameSettings.crudeness!=='tame')
    };
    tauntCooldown = 280;
    AudioSys.playTaunt();
    if (force && options.speak!==false && !AudioSys.hasCustom('elfLaugh')) {
      AudioSys.speak(activeTaunt.text, false);
    }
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

  function addCallout(x, y, z, text, color = '#fde047', life = 82) {
    if (callouts.length >= 8) callouts.shift();
    callouts.push({ x, y, z, text, color, life });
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
          if (e.x > 1.69) this.skyEvent = null;
        } else if (e.type === 'sleigh') {
          e.x -= 0.0028;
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
  // pile of overlapping hands, bubbles or noises from the entire rack.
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
        try{window.speechSynthesis?.cancel();}catch(e){}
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
      if(!cfg||!total||moonSequence||ComedyDirector.bearEvent||practiceBearDemo)return false;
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
        timer:total-18,fade:18,crude:true,speak:context==='miss'||context==='demo'
      });
      if(kind==='belch')AudioSys.playBelch();
      else if(kind==='raspberry')AudioSys.playRaspberry();
      else if(kind==='gas')AudioSys.playFart();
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
    stop(){this.reaction=null;},
    reset(){
      this.rng=((pins[2]?.wobblePhase||1)*6e8)>>>0;
      this.waitRolls=this.gap(SANTA_TIMING.first,SANTA_TIMING.firstSpread);
      this.rollsSeen=0;this.demoIndex=0;this.stop();
    },
    start(kind,demo=false){
      const mode=gameSettings.crudeness,lines=(SANTA_LINES[mode]||SANTA_LINES.classic)[kind];
      if(!lines)return false;
      this.reaction={kind,text:lines[Math.floor(this.random()*lines.length)],elapsed:0,
        total:SANTA_TIMING.total,demo,voiced:false,mode};
      AudioSys.playSantaReaction(kind);
      return true;
    },
    onResult({knocked,allDown,moonRequested,heckle}){
      this.rollsSeen++;
      if(--this.waitRolls>0)return;
      this.waitRolls=this.gap(SANTA_TIMING.gap,SANTA_TIMING.gapSpread);
      if(this.reaction)return;
      const kind=moonRequested?'moon':allDown?'cheer':knocked===0?'frustrated':heckle?'retort':'close';
      this.start(kind);
    },
    demo(){
      const kinds=['frustrated','retort','cheer','moon','close'];
      this.start(kinds[this.demoIndex++%kinds.length],true);
    },
    update(){
      const r=this.reaction;
      if(!r)return;
      if(r.mode!==gameSettings.crudeness){this.stop();return;}
      if(++r.elapsed>=r.total){this.stop();return;}
      // Give the elves their line first. If the speech queue is still busy,
      // keep Santa's visible reaction rather than cancel another character.
      if(!r.voiced&&r.elapsed>=SANTA_TIMING.voiceAt){
        if(r.elapsed>SANTA_TIMING.voiceAt+36)r.voiced=true;
        else if(!window.speechSynthesis?.speaking){r.voiced=true;AudioSys.speak(r.text,true);}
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
  function syncSandboxBar() {
    document.getElementById('sandboxBar').classList.toggle('visible',gameMode === 'sandbox' && !gameSettings.splashOpen);
    gameShell.classList.toggle('practice',gameMode === 'sandbox');
  }

  function updateScoreUI() {
    const records = calcUSBCFrames();
    ui.frame.textContent = gameMode === 'sandbox' ? 'PRACTICE' : `${String(frameIndex+1).padStart(2,'0')} / 10`;
    ui.total.textContent = gameMode === 'sandbox' ? '—' : String(getTotalScore());
    ui.card.innerHTML = records.map((r,i) => `
      <div class="score-cell${i===frameIndex && gameState!==STATE.GAMEOVER?' current':''}" aria-label="Frame ${i+1}, rolls ${r.boxes.filter(Boolean).join(' ')||'none'}, total ${r.total??'pending'}">
        <div class="score-frame">${i+1}</div>
        <div class="score-rolls">${r.boxes.map(b=>`<span>${b}</span>`).join('')}</div>
        <div class="score-total">${r.total??'&nbsp;'}</div>
      </div>`).join('');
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
    } else if (gameState === STATE.MOON_HOLD) readout = moonSequence?.next.kind==='practice-reset'?'Rack queued':'Cheeky crew';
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
    } else if(gameState===STATE.MOON_HOLD) {
      ui.button.textContent='ELF PRANK…';
      ui.step.textContent='HOLD THAT POSE';
    } else if(gameState===STATE.BEAR_PICKUP||practiceBearDemo) {
      ui.button.textContent='BEAR PICKUP…';
      ui.step.textContent='CLEANUP CREW';
    } else {
      ui.button.textContent=gameState===STATE.PINSETTER?'RESETTING RACK…':'ROLLING…';
      ui.step.textContent=gameState===STATE.PINSETTER?'RACK SERVICE':'WATCH THE PIN DECK';
    }
    document.querySelectorAll('#sandboxBar .sb-btn').forEach(b => {
      b.disabled = b.dataset.gag !== 'rack' && gameState>STATE.POWER;
      if(['bird','double-bird','belch','fart'].includes(b.dataset.gag))b.disabled ||= gameSettings.crudeness==='tame';
      if(b.dataset.gag==='shuffle'||b.dataset.gag==='dodge'){
        b.disabled ||= !ElfDirector.firstBall()||ElfDirector.used||
          (b.dataset.gag==='shuffle'&&ElfDirector.forceDodge);
        if(b.dataset.gag==='dodge'){
          b.textContent=ElfDirector.forceDodge?'Dodge queued':'Dodge next';
          b.setAttribute('aria-pressed',String(ElfDirector.forceDodge));
        }
      }
    });
    updateScoreUI();
    updateMeterUI();
  }

  function clearRackAnimation() {
    cancelMoonSequence();
    ComedyDirector.bearEvent=null;practiceBearDemo=false;
    ElfDirector.beginTurn();
    BanterDirector.beginTurn();
    SantaDirector.stop();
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
      haptic(15);
      updateControlsUI();
    } else if (gameState === STATE.AIM) {
      gameState = STATE.POWER;
      haptic(15);
      updateControlsUI();
    } else if (gameState === STATE.POWER) {
      ElfDirector.freezeForThrow();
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
    if(audible)AudioSys.playPinHit(cause==='ball');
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
        AudioSys.playBonk();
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
        addCallout(pin.x,1.3,pin.z,text,'#fde047',46);
      }
    });
    // A deflected ball may now cross a gutter edge.
    if(!ball.inGutter&&Math.abs(ball.x)>LANE.halfW){
      ball.inGutter=true;ball.vx=0;
      ball.x=Math.sign(ball.x)*(LANE.halfW+LANE.gutterW*.5);
      AudioSys.playBonk();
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
  function cancelMoonSequence() {
    // Restore only gag participants, not unrelated knocked-down pins.
    for (const p of pins) {
      if (p.gag !== 'moon') continue;
      p.gag = null; p.gagTimer = 0; p.facingSanta = true;
      p.pantsDown = false; p.headLiftY = 0;
    }
    moonSequence = null;
  }

  function beginMoonSequence(next) {
    if (moonSequence) return false;
    const crew = pins.filter(p => p.standing && !p.cleared && !p.snatched);
    if (!crew.length) return false;
    BanterDirector.clear();
    moonSequence = {
      elapsed:0, phase:'turn-in', ...MOON_TIMING,
      total:MOON_TIMING.turnIn+MOON_TIMING.hold+MOON_TIMING.turnOut,
      covered:gameSettings.crudeness==='tame', fromState:gameState, next
    };
    for (const p of crew) {
      p.gag = 'moon'; p.gagTimer = moonSequence.total;
      p.facingSanta = true; p.pantsDown = false; p.headLiftY = 0;
    }
    holdDir = 0; draggingLane = false;
    gameState = STATE.MOON_HOLD;
    AudioSys.stopRollSound();
    AudioSys.playMoon();
    triggerTaunt('Fresh air break, boss!',crew[0].id,true);
    updateControlsUI();
    return true;
  }

  function finishMatch() {
    gameState = STATE.GAMEOVER;
    AudioSys.stopRollSound();
    AudioSys.playCrowdCheer(true);
    pendingScoreSave = getTotalScore();
    recordPersonalBest(pendingScoreSave);
    updateControlsUI();
    renderLeaderboard(pendingScoreSave);
    openModal('lbModal');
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
    if(ball.active||pinsetter.active||moonSequence||ComedyDirector.bearEvent||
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
    // Make room for the pickup once the result has had its moment.
    for(const c of callouts)if(/STRIKE|SPARE|TURKEY/.test(c.text))c.life=Math.min(c.life,42);
    gameState=STATE.BEAR_PICKUP;
    AudioSys.stopRollSound();
    AudioSys.playRoar();
    updateControlsUI();
    return true;
  }

  function updateBearSequence() {
    const b=ComedyDirector.bearEvent;
    if(!b)return;
    const victim=pins.find(p=>p.id===b.targetPinId);
    b.elapsed++;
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
        AudioSys.playChomp();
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
    AudioSys.playPinHit(true);
    updateControlsUI();
  }

  function continueRoll(next, moonRequested, bearRequested=false) {
    // Score the roll once, then wait to move the machinery (or open the final
    // score dialog). The gag has no ability to alter a counted rack.
    if (moonRequested && beginMoonSequence(next)) return;
    if (bearRequested && beginBearSequence(next)) return;
    completeContinuation(next);
  }

  function updateMoonSequence() {
    const seq = moonSequence;
    if (!seq) return;
    seq.elapsed++;
    const holdEnd=seq.turnIn+seq.hold;
    seq.phase=seq.elapsed<seq.turnIn?'turn-in':seq.elapsed<holdEnd?'hold':'turn-out';
    const back=seq.elapsed>=seq.turnIn/2 && seq.elapsed<=holdEnd+seq.turnOut/2;
    for (const p of pins) {
      if (p.gag!=='moon') continue;
      p.gagTimer = Math.max(0,seq.total-seq.elapsed);
      p.facingSanta = !back;
      p.pantsDown = back && !seq.covered;
    }
    if (seq.elapsed<seq.total) return;

    // Detach the continuation before invoking it. No deferred reset can run
    // twice or fire later after switching modes or restarting.
    const next=seq.next;
    cancelMoonSequence();
    activeTaunt = null;
    holdDir = 0; draggingLane = false;
    completeContinuation(next);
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
      addCallout(0, 1.4, 14.5, 'GUTTERBALL!!', '#f87171');
      if (gutterStreak >= 2 && standingNow.length > 0) {
        moonRequested = true;
      } else if(!heckle) {
        triggerTaunt('GUTTERBALL!! HAHAHA!', null, true);
      }
    } else {
      gutterStreak = 0;
      if (knocked === 0) {
        AudioSys.playCrowdGroan();
        addCallout(0, 1.4, 14.5, 'NO PINS', '#ffe3a8');
      }
    }
    if (knocked !== 10) strikeStreak = 0;

    // Three-toy Fart & Barf Chain Reaction
    if (standingNow.length === 3 && knocked > 0 && gameSettings.crudeness !== 'tame') {
      BanterDirector.clear();
      standingNow[0].gag = 'fart'; standingNow[0].gagTimer = 220;
      standingNow[1].gag = 'barf'; standingNow[1].gagTimer = 220;
      standingNow[2].gag = 'barf'; standingNow[2].gagTimer = 220;
      AudioSys.playFart();
      triggerTaunt(gameSettings.crudeness==='uncensored'?'Damn! That was ripe!':'Who cut the cheese?',standingNow[0].id,true,{crude:true});
    }

    SantaDirector.onResult({knocked,allDown,moonRequested,heckle});

    // Sandbox Mode: Infinite frames, no game over
    if (gameMode === 'sandbox') {
      if (standingNow.length === 0) {
        if(knocked===10){
          AudioSys.playStrike();strikeStreak++;
          addCallout(0,1.6,17,'STRIKE!!','#fde047');
        }else{
          AudioSys.playCrowdCheer(false);strikeStreak=0;
          addCallout(0,1.6,17,'SPARE!!','#86efac');
        }
        rollInFrame=0;
        continueRoll({kind:'rack',freshRack:true},moonRequested,allDown);
      } else if (rollInFrame === 0) {
        rollInFrame = 1;
        continueRoll({kind:'rack',freshRack:false},moonRequested);
      } else {
        rollInFrame = 0;
        continueRoll({kind:'rack',freshRack:true},moonRequested);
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
          addCallout(0, 1.6, 17.0, strikeStreak >= 3 ? 'TURKEY!!' : 'STRIKE!!', '#fde047');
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
          AudioSys.playCrowdCheer(false);
          addCallout(0, 1.6, 17.0, 'SPARE!!', '#86efac');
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
          addCallout(0, 1.6, 17.0, 'STRIKE!!', '#fde047');
          freshRack = true;
        }
        rollInFrame = 1;
      } else if (rollInFrame === 1) {
        if (standingNow.length === 0) {
          if (r1 === 10) { matchStats.strikes++; strikeStreak++; AudioSys.playStrike(); }
          else { matchStats.spares++; AudioSys.playCrowdCheer(false); }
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

    continueRoll(gameOver?{kind:'gameover'}:{kind:'rack',freshRack},moonRequested,allDown);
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
      c.y += 0.015;
      c.life--;
      if (c.life <= 0) callouts.splice(i, 1);
    }

    // Taunt bubble countdown
    if (activeTaunt) {
      if (activeTaunt.timer > 0) activeTaunt.timer--;
      else if (activeTaunt.fade > 0) activeTaunt.fade--;
      else activeTaunt = null;
    } else if (tauntCooldown > 0) {
      tauntCooldown--;
    }
    SantaDirector.update();

    if (gameState===STATE.MOON_HOLD && moonSequence) {
      updateMoonSequence();
      return;
    }
    if (gameState===STATE.BEAR_PICKUP) {
      updateBearSequence();
      return;
    }
    ComedyDirector.update();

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
      if (enteredGutter) AudioSys.playBonk();

      // Lane Distraction Collisions (Reindeer knockout / Frog squish)
      const d = ComedyDirector.laneEvent;
      if (d) {
        const dist = Math.hypot(ball.x - d.x, ball.z - d.z);
        if (d.type === 'reindeer' && !d.knockedOut && ball.inGutter && dist < 0.95) {
          d.knockedOut = true;
          d.t = 0;
          matchStats.reindeerBonks++;
          AudioSys.playBonk();
          triggerShake(6, 12);
          addCallout(d.x, 1.2, d.z, 'BONK!!', '#fde047');
        } else if (d.type === 'frog' && !d.squished && dist < 0.68) {
          d.squished = true;
          d.t = 0;
          matchStats.frogsSquished++;
          AudioSys.playSquish();
          spawnParticles(d.x, 0.2, d.z, '#22c55e', 10);
          addCallout(d.x, 0.8, d.z, 'BOING!', '#d1efba');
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
        ball.active=false;AudioSys.stopRollSound();
      }
    }

    // Domino carry is limited by the momentum of a previously fallen pin.
    // Rack service owns positions after scoring, so the sweep cannot knock
    // additional pins after the roll was counted.
    for(const p of fallingThisStep)advanceFallenPin(p);

    if (ball.active) {
      if (!AudioSys.rollState && AudioSys.sfxOn) AudioSys.startRollSound();
      AudioSys.updateRollSound(Math.hypot(ball.vx, ball.vz), ball.inGutter);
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
      W, H, dpr, isPortrait, vpAlley, vpPin, reducedMotion, tick, gameState,
      santaX, holdDir, aimVal, spinVal, powerVal, throwAnim, releaseAge, shakeTimer, shakeAmp,
      ball, pins, pinsetter, moonSequence, particles, callouts, snowFlakes, streak: strikeStreak,
      comedy: ComedyDirector, activeTaunt, santaReaction:SantaDirector.reaction, crudeness:gameSettings.crudeness, guide: buildShotGuide()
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
    document.getElementById('menuBtn').setAttribute('aria-expanded',String(paused));
    if (inputBlocked()) {
      holdDir = 0; draggingLane = false;
      AudioSys.stopRollSound();
    }
  }
  function openModal(id) {
    AudioSys.playMenuTap();
    const previous=document.querySelector('.modal.open');
    if(previous&&previous.id!==id)previous.classList.remove('open');
    document.getElementById(id).classList.add('open');
    syncOverlayUI();
    const close = document.getElementById(id).querySelector('.close-btn');
    if (close) close.focus({preventScroll:true});
  }
  function closeModal(id) {
    AudioSys.playMenuTap();
    document.getElementById(id).classList.remove('open');
    syncOverlayUI();
    const target = menuDrawer.classList.contains('open')?document.getElementById('btnResume'):
      gameSettings.splashOpen ? document.getElementById('btnSplashPlay') : ui.button;
    if(target && !target.disabled)target.focus({preventScroll:true});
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
  document.getElementById('btnNextSponsor').addEventListener('click',()=>{AudioSys.playMenuTap();SponsorDirector.nextMenu();});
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

  // Sandbox Gag Quick-Trigger Buttons (#6)
  document.querySelectorAll('#sandboxBar .sb-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if(inputBlocked() || gameMode !== 'sandbox')return;
      AudioSys.init();
      const g = btn.dataset.gag;
      if (moonSequence) {
        // Don't skip/restart the comedic beat even if Rack is tapped repeatedly.
        if (g==='rack') {
          moonSequence.next={kind:'practice-reset'};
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
      } else if (g === 'moon' && standing.length) {
        beginMoonSequence({kind:'resume',state:gameState});
      } else if (g === 'fart' && standing.length && gameSettings.crudeness!=='tame') {
        BanterDirector.clear();
        standing[0].gag = 'fart'; standing[0].gagTimer = 240;
        standing.slice(1, 3).forEach(p => { p.gag = 'barf'; p.gagTimer = 240; });
        AudioSys.playFart();
        triggerTaunt('Who cut the cheese?', standing[0].id, true,{crude:true});
      } else if (g === 'rack') {
        resetPracticeRack();
      }
    });
  });

  document.getElementById('optMusicBtn').addEventListener('click', () => {
    AudioSys.init();
    AudioSys.musicOn = !AudioSys.musicOn;
    AudioSys.applyGains();
    if (AudioSys.musicOn) AudioSys.startMusic(); else AudioSys.stopMusic();
    syncOptionUI();
  });
  document.getElementById('optSfxBtn').addEventListener('click', () => {
    AudioSys.init();
    AudioSys.sfxOn = !AudioSys.sfxOn;
    AudioSys.applyGains();
    if (!AudioSys.sfxOn) AudioSys.stopRollSound();
    syncOptionUI();
  });
  document.querySelectorAll('#crudenessGroup .opt-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      gameSettings.crudeness = btn.dataset.val;
      BanterDirector.modeChanged();
      SantaDirector.stop();SponsorDirector.modeChanged();
      if (moonSequence) {
        moonSequence.covered=gameSettings.crudeness==='tame';
        for(const p of pins)if(p.gag==='moon')p.pantsDown=!p.facingSanta&&!moonSequence.covered;
      }
      saveGameSettings();
      syncOptionUI();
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
    AudioSys.applyGains();
    if (AudioSys.musicOn) AudioSys.startMusic(); else AudioSys.stopMusic();
    syncOptionUI();
  });
  document.getElementById('btnSfx').addEventListener('click', () => {
    AudioSys.init();
    AudioSys.sfxOn = !AudioSys.sfxOn;
    AudioSys.applyGains();
    if (!AudioSys.sfxOn) AudioSys.stopRollSound();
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

  document.getElementById('btnVoiceToggle').addEventListener('click', () => {
    AudioSys.init();
    AudioSys.voiceOn = !AudioSys.voiceOn;
    AudioSys.savePrefs();
    renderWavStudio();
    if (AudioSys.voiceOn) AudioSys.speak('Wind us up, buttercup!', false);
  });
  document.getElementById('btnResetWavs').addEventListener('click', () => {
    AudioSys.customBuffers = {};
    AudioSys.customNames = {};
    AudioSys.stopMusic();
    if (AudioSys.musicOn) AudioSys.startMusic();
    renderWavStudio();
  });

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
      if (inputBlocked() || gameState>STATE.POWER || (e.button !== undefined && e.button !== 0)) return;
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
    if(inputBlocked() || gameState>STATE.POWER || draggingLane || (e.button!==undefined&&e.button!==0))return;
    AudioSys.init();
    const r=canvas.getBoundingClientRect();
    const x=(e.clientX-r.left)*W/Math.max(1,r.width), y=(e.clientY-r.top)*H/Math.max(1,r.height);
    if(x<vpAlley.x||x>vpAlley.x+vpAlley.w||y<vpAlley.y||y>vpAlley.y+vpAlley.h)return;
    draggingLane=true;dragPointer=e.pointerId;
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
    releaseInput();
    if(document.hidden) {
      AudioSys.stopRollSound();
      AudioSys.stopMusic();
    } else if(AudioSys.musicOn&&AudioSys.ctx)AudioSys.startMusic();
  });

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
    if(gameState===STATE.MOON_HOLD||gameState===STATE.BEAR_PICKUP||practiceBearDemo) {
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
    acc += dt;
    while (acc >= STEP) {
      update();
      acc -= STEP;
    }
    draw();
    redrawRequested = false;
    requestAnimationFrame(gameLoop);
  }

  function initGame() {
    resizeCanvas();
    window.addEventListener('resize',resizeCanvas);
    if (window.visualViewport) window.visualViewport.addEventListener('resize',resizeCanvas);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(resizeCanvas);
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
