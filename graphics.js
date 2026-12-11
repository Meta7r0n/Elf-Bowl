/* North Pole Strike! — graphics pass 01
 * Original, procedural holiday lodge artwork. No downloaded game assets.
 * World-space sprites and camera projection live here, not in CSS or physics.
 * Sprite direction revision: original ragged late-shift crew.
 */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const C = {
    ink: '#1b343b', dark: '#132f39', cream: '#f9e9c7', snow: '#eaf2e4',
    pale: '#c4d9d1', pine: '#315d56', spruce: '#24494c', mint: '#70a49a',
    gold: '#e9ba69', goldLight: '#ffe5ae', brass: '#ba8047', red: '#b55152', wine: '#713847',
    maple: '#e2b779', wood: '#b47b52', ice: '#a9c7c4'
  };
  // Sprite direction: the late-shift crew, not shiny display toys. Each numbered
  // pin has an original face, hat, worn uniform and silhouette. Keep the world
  // anchor/footprint and animation hooks from GRFX 01.
  const ELF_INK = '#2b2926';
  const UNIFORMS = [
    { coat:'#435a3d', light:'#747b4e', dark:'#2b3f30', scarf:'#8b4840', cap:'#79433e', trim:'#aa9669', patch:'#9e7d53' },
    { coat:'#8a4b42', light:'#ae7055', dark:'#563832', scarf:'#5d6342', cap:'#4b6144', trim:'#b49a71', patch:'#877950' },
    { coat:'#3c615f', light:'#64817a', dark:'#293f43', scarf:'#ad8050', cap:'#615747', trim:'#baa071', patch:'#92664c' },
    { coat:'#736447', light:'#93825a', dark:'#494437', scarf:'#89483f', cap:'#924c42', trim:'#bb9d70', patch:'#51644a' },
    { coat:'#56633f', light:'#858451', dark:'#343f2c', scarf:'#975345', cap:'#6e4942', trim:'#a99b6e', patch:'#826347' }
  ];
  const CREW = [
    { kit:0, skin:'#cfab82', skinShade:'#a37a5f', hair:'#4b3d32', headW:.193, jaw:.139, lean:-.015, ears:.114, nose:.081, noseDir:-1, eyeSkew:.009, gaze:-.009, mood:'wry', beard:1, hat:0, flip:1, bell:1 },
    { kit:1, skin:'#d7b18a', skinShade:'#ab7c60', hair:'#664837', headW:.177, jaw:.102, lean:.020, ears:.132, nose:.113, noseDir:1, eyeSkew:-.011, gaze:.016, mood:'snicker', beard:0, hat:1, flip:-1, bell:0 },
    { kit:2, skin:'#b99370', skinShade:'#8e6b56', hair:'#413d37', headW:.208, jaw:.160, lean:-.008, ears:.091, nose:.065, noseDir:-1, eyeSkew:.003, gaze:-.006, mood:'dazed', beard:1, hat:2, flip:1, bell:0 },
    { kit:3, skin:'#d4aa81', skinShade:'#a67959', hair:'#514539', headW:.173, jaw:.100, lean:-.026, ears:.138, nose:.106, noseDir:-1, eyeSkew:.012, gaze:.008, mood:'cackle', beard:2, hat:3, flip:-1, bell:1 },
    { kit:4, skin:'#d1a078', skinShade:'#a5735b', hair:'#695346', headW:.191, jaw:.124, lean:.016, ears:.115, nose:.086, noseDir:1, eyeSkew:-.006, gaze:.018, mood:'wink', beard:0, hat:0, flip:-1, bell:0 },
    { kit:0, skin:'#b68f6b', skinShade:'#85634f', hair:'#766b57', headW:.205, jaw:.154, lean:.009, ears:.102, nose:.071, noseDir:1, eyeSkew:.008, gaze:-.016, mood:'sleepy', beard:2, hat:2, flip:-1, bell:1 },
    { kit:3, skin:'#e0bb8b', skinShade:'#b28760', hair:'#76553b', headW:.182, jaw:.111, lean:-.018, ears:.124, nose:.101, noseDir:1, eyeSkew:-.012, gaze:.013, mood:'widegrin', beard:0, hat:1, flip:1, bell:0 },
    { kit:2, skin:'#c29875', skinShade:'#926951', hair:'#5e5046', headW:.195, jaw:.127, lean:.022, ears:.113, nose:.080, noseDir:-1, eyeSkew:.011, gaze:-.015, mood:'loopy', beard:1, hat:3, flip:1, bell:0 },
    { kit:4, skin:'#dcb287', skinShade:'#ad7a5f', hair:'#4e3b31', headW:.174, jaw:.096, lean:-.023, ears:.135, nose:.119, noseDir:-1, eyeSkew:-.009, gaze:.012, mood:'schemer', beard:2, hat:2, flip:1, bell:1 },
    { kit:1, skin:'#bb9271', skinShade:'#8c6655', hair:'#44392e', headW:.202, jaw:.145, lean:.008, ears:.100, nose:.073, noseDir:1, eyeSkew:.006, gaze:-.010, mood:'snort', beard:1, hat:0, flip:-1, bell:0 }
  ];
  const TOYS = CREW.map((person,id)=>({...UNIFORMS[person.kit],...person,id}));
  // Each of the late-shift elves is a different kind of troublemaker. The
  // uneven eye apertures, wandering pupils and crooked smiles are fixed art
  // choices, not added animation states. Tired does not have to mean miserable.
  // Eye arrays are [left, right]; mouth coordinates are normalized head units.
  const EXPRESSIONS = {
    wry:      { eye:[.041,.055], lid:[.35,.12], look:[.011,.020], dy:[.004,-.006], brow:[.006,-.013], mouth:.094, depth:.037, corners:[-.006,-.028], dir:1, teeth:'gap', flush:.58 },
    snicker:  { eye:[.052,.041], lid:[.06,.23], look:[.015,.002], dy:[-.005,.009], brow:[-.010,.002], mouth:.100, depth:.047, corners:[-.018,-.029], dir:-1, teeth:'band', flush:.52 },
    dazed:    { eye:[.053,.040], lid:[.52,.47], look:[.019,-.014], dy:[.013,.002], brow:[.002,-.004], mouth:.099, depth:.041, corners:[-.009,-.022], dir:1, teeth:'one', flush:.83 },
    cackle:   { eye:[.032,.041], lid:[.23,.24], look:[-.004,.007], dy:[.004,.012], brow:[-.012,-.005], mouth:.099, depth:.061, corners:[-.025,-.023], dir:1, teeth:'laugh', flush:.77 },
    wink:     { eye:[.035,.055], lid:[.24,.08], look:[.010,.020], dy:[.000,-.005], brow:[.005,-.015], wink:-1, mouth:.095, depth:.023, corners:[.000,-.034], dir:-1, teeth:'one', flush:.58 },
    sleepy:   { eye:[.043,.038], lid:[.58,.43], look:[.013,.004], dy:[.013,.009], brow:[.005,-.003], mouth:.103, depth:.008, corners:[-.002,-.033], dir:1, teeth:'none', flush:.88 },
    widegrin: { eye:[.054,.059], lid:[.04,.14], look:[-.017,.016], dy:[-.008,.010], brow:[-.016,-.006], mouth:.102, depth:.051, corners:[-.025,-.033], dir:1, teeth:'gap', flush:.63 },
    loopy:    { eye:[.050,.038], lid:[.25,.53], look:[.024,-.023], dy:[.013,-.004], brow:[-.008,.006], mouth:.099, depth:.045, corners:[-.002,-.026], dir:-1, teeth:'one', flush:.91 },
    schemer:  { eye:[.043,.056], lid:[.33,.15], look:[-.015,-.018], dy:[.001,-.005], brow:[.001,-.015], mouth:.095, depth:.031, corners:[-.001,-.030], dir:1, teeth:'gap', flush:.48 },
    snort:    { eye:[.050,.045], lid:[.22,.37], look:[.006,-.017], dy:[-.006,.010], brow:[-.009,.005], mouth:.108, depth:.048, corners:[-.020,-.033], dir:-1, teeth:'band', flush:.72 }
  };
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // A full-width phone deck should not be picked by its leftover aspect
  // ratio. The viewport bridge explicitly selects the handheld profile.
  // Desktop retains both of the original camera projections.
  function layout(width, height, lane, profile='desktop', previousPortrait=null) {
    const w = Math.max(1, width), h = Math.max(1, height);
    const compact=profile==='portrait'||profile==='landscape';
    // A genuinely shallow embedded viewport is the one exception to the
    // stacked phone composition. Two abreast gives both sprites more room.
    // Hysteresis prevents a toolbar moving a few pixels from flipping views.
    const shallow=profile==='portrait'&&w>=280&&h<Math.min(255,w*.70)+(previousPortrait===false?18:0);
    const portrait=compact?profile==='portrait'&&!shallow:h>=w*.86;
    const railH=compact&&h>=135?Math.min(40,Math.max(h<260?25:32,Math.round(h*.063))):0;
    const viewH=Math.max(1,h-railH);
    let alley,pin,rail=null;
    if(portrait){
      const split=Math.max(1,Math.min(viewH-1,Math.round(viewH*(compact?.56:.51))));
      pin={x:0,y:0,w,h:split};
      alley={x:0,y:split+railH,w,h:Math.max(1,viewH-split)};
      if(railH)rail={x:0,y:split,w,h:railH};
    }else{
      const split=Math.max(1,Math.min(w-1,Math.round(w*(compact?.46:.55))));
      alley={x:0,y:0,w:split,h:viewH};
      pin={x:split,y:0,w:Math.max(1,w-split),h:viewH};
      if(railH)rail={x:0,y:viewH,w,h:railH};
    }
    for(const [vp,mode] of [[pin,'pin'],[alley,'alley']]){
      vp.mode=mode;vp.focusZ=lane.headPinZ;vp.compact=compact;vp.captionRail=!!rail;
    }
    return {portrait,alley,pin,rail,profile};
  }

  function projectToVP(x, y, z, vp, mode = vp.mode) {
    if(mode==='pin'){
      // A tighter top-down composition frees the faces/boots from the
      // surrounding snowbanks. Fit the full four-row standing rack plus its
      // highest cap, leaving a small safe floor margin. No world positions
      // or sprite/collision anchors are changed by the camera.
      const u=vp.compact?Math.max(.2,Math.min(vp.w/3.85,(vp.h-12)/3.18)):
        Math.min(vp.w/4.55,vp.h/4.28);
      const depth=z-(vp.focusZ||17);
      const scale=u*clamp(1-depth*.085,.54,1.4);
      const baseline=vp.compact?vp.h-clamp(vp.h*.055,7,17):vp.h*.79;
      return {x:vp.x+vp.w*.5+(x+depth*.075)*scale,
        y:vp.y+baseline-depth*u*(vp.compact?.61:.74)-y*scale,s:scale};
    }
    if(vp.compact){
      // Widen the lower lane using a gentler viewing pitch. The bowler's
      // boots always land near the bottom, even in a short phone split.
      const focal=Math.min(vp.w*1.10,vp.h*1.18);
      const s=focal/Math.max(.45,z+4.6);
      const top=Math.max(vp.h*.045,vp.h*.94-2.95*focal/4);
      return {x:vp.x+vp.w*.5+x*s,y:vp.y+top+(2.95-y)*s,s};
    }
    const s=Math.min(vp.w*.97,vp.h*.90)/Math.max(.45,z+4.6);
    return {x:vp.x+vp.w*.5+x*s,y:vp.y+vp.h*.16+(3.3-y)*s,s};
  }

  // Tiny drawing primitives all take a context. They never mutate game state.
  function box(g, x, y, w, h, fill, stroke, radius = 0, width = 1) {
    if (w <= 0 || h <= 0) return;
    g.beginPath();
    if (radius > 0) {
      const r = Math.min(radius,w/2,h/2);
      if (typeof g.roundRect === 'function') g.roundRect(x,y,w,h,r);
      else {
        g.moveTo(x+r,y);g.lineTo(x+w-r,y);g.quadraticCurveTo(x+w,y,x+w,y+r);
        g.lineTo(x+w,y+h-r);g.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
        g.lineTo(x+r,y+h);g.quadraticCurveTo(x,y+h,x,y+h-r);
        g.lineTo(x,y+r);g.quadraticCurveTo(x,y,x+r,y);g.closePath();
      }
    } else g.rect(x, y, w, h);
    g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
  }
  function ell(g, x, y, rx, ry, fill, stroke, width = 1, rotation = 0) {
    if (rx <= 0 || ry <= 0) return;
    g.beginPath(); g.ellipse(x, y, rx, ry, rotation, 0, TAU);
    g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
  }
  function line(g, points, color, width = 1) {
    if (!points.length) return;
    g.strokeStyle = color; g.lineWidth = width;
    g.beginPath(); g.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
    g.stroke();
  }
  function poly(g, points, fill, stroke, width = 1) {
    if (points.length < 3) return;
    g.beginPath(); g.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
    g.closePath(); g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
  }
  function label(g, value, x, y, size = 12, color = C.cream, align = 'left', weight = 800, maxWidth) {
    g.fillStyle = color; g.font = `${weight} ${size}px "Trebuchet MS", Arial, sans-serif`;
    g.textAlign = align; g.textBaseline = 'middle';
    if (maxWidth !== undefined) g.fillText(String(value), x, y, Math.max(1, maxWidth));
    else g.fillText(String(value), x, y);
  }
  function star(g, x, y, r, color, angle = 0) {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = angle + i * Math.PI / 4, d = i % 2 ? r * 0.32 : r;
      pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
    }
    poly(g, pts, color);
  }
  function shade(g, x0, y0, x1, y1, stops) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    for (const [t, col] of stops) gr.addColorStop(t, col);
    return gr;
  }
  function quad(g, vp, x1, x2, z1, z2, y, fill, stroke) {
    const p = (x, z) => projectToVP(x, y, z, vp);
    poly(g, [p(x1, z1), p(x2, z1), p(x2, z2), p(x1, z2)].map(p => [p.x, p.y]), fill, stroke);
  }

  // Scenery: painted postcard hills, warm lodge windows, frosted spruce.
  function pine(g, x, y, height, distant = false) {
    const h = height;
    box(g, x - h * .034, y - h * .23, h * .068, h * .24, distant ? '#647a72' : '#805d4f');
    for (let j = 0; j < 3; j++) {
      const top = y - h * (1 - j * .23);
      const bottom = y - h * (.42 - j * .19);
      const a = h * (.15 + j * .085);
      poly(g, [[x, top], [x + a, bottom], [x + a * .18, bottom - h * .034], [x, bottom + h * .035], [x - a, bottom]], distant ? '#638b85' : (j === 0 ? '#477a6d' : '#315c55'));
      poly(g, [[x, top], [x - a * .52, mix(top, bottom, .53)], [x - a * .1, mix(top, bottom, .44)], [x + a * .48, mix(top, bottom, .60)]], distant ? '#d0e0d5' : '#e4eee1');
    }
  }
  function festiveTree(g, x, y, height, side) {
    const h=height;
    ell(g,x,y,h*.28,h*.052,'#94b7b04e');
    pine(g,x,y,h);
    // A deliberate handful of baubles and garland; leave the playing lane clean.
    for(let j=0;j<3;j++){
      const yy=y-h*(.69-j*.23), span=h*(.075+j*.065);
      g.beginPath();g.moveTo(x-span,yy-h*.026);g.quadraticCurveTo(x,yy+h*.05,x+span,yy-h*.026);
      g.strokeStyle='#cfa56b';g.lineWidth=Math.max(.7,h*.009);g.stroke();
      for(let k=0;k<4;k++){
        const f=k/3, col=['#f6d88b','#d47d66','#d6e7d0'][(j+k)%3];
        ell(g,x-span+span*2*f,yy+Math.sin(f*Math.PI)*h*.026,h*.015,h*.016,col,'#3f6258',Math.max(.3,h*.002));
      }
    }
    star(g,x,y-h,h*.066,C.gold,Math.PI/4);
    const gr=h*.18;
    for(let j=0;j<2;j++){
      const gx=x+side*(h*.12+j*gr*.93), gy=y-h*.015+j*h*.018;
      box(g,gx-gr*.5,gy-gr*.68,gr,gr*.68,j?'#b75a55':'#c9a16c',C.ink,gr*.047,Math.max(.5,h*.005));
      line(g,[[gx,gy-gr*.68],[gx,gy]],'#f4deb1',gr*.12);
      line(g,[[gx-gr*.5,gy-gr*.34],[gx+gr*.5,gy-gr*.34]],'#f4deb1',gr*.105);
    }
  }
  function hill(g, w, h, y, peak, fill) {
    g.beginPath(); g.moveTo(0, y);
    g.bezierCurveTo(w * .13, y - h * peak, w * .24, y - h * peak * .85, w * .40, y - h * peak * .36);
    g.bezierCurveTo(w * .62, y - h * peak * 1.23, w * .82, y - h * peak * .84, w, y - h * peak * .18);
    g.lineTo(w, y + h * .16); g.lineTo(0, y + h * .16); g.closePath();
    g.fillStyle = fill; g.fill();
  }
  function cabin(g, x, ground, h, hue) {
    const w = h * 1.24;
    box(g, x - w / 2, ground - h * .70, w, h * .70, hue, '#435955', h * .04, 1);
    poly(g, [[x - w * .66, ground - h * .67], [x, ground - h * 1.20], [x + w * .66, ground - h * .67]], '#6d5351', '#395553');
    poly(g, [[x - w * .70, ground - h * .72], [x, ground - h * 1.28], [x + w * .70, ground - h * .72], [x + w * .52, ground - h * .75], [x, ground - h * 1.12], [x - w * .52, ground - h * .75]], '#e6eee1');
    box(g, x - w * .10, ground - h * .93, w * .17, h * .29, '#815a51', '#435955', 1);
    box(g, x - w * .37, ground - h * .52, w * .25, h * .26, '#f9ce79', '#7c674d', 1);
    box(g, x + w * .12, ground - h * .52, w * .25, h * .26, '#f6d58f', '#7c674d', 1);
    line(g, [[x - w * .245, ground - h * .52], [x - w * .245, ground - h * .26]], '#9c795d');
    line(g, [[x + w * .245, ground - h * .52], [x + w * .245, ground - h * .26]], '#9c795d');
    box(g, x - w * .09, ground - h * .31, w * .18, h * .31, '#664f49');
    ell(g, x, ground, w * .63, h * .055, '#b1c9c1');
  }
  function workshop(g, vp, lane) {
    const left = projectToVP(-lane.halfW - .49, 0, lane.pitZ, vp);
    const right = projectToVP(lane.halfW + .49, 0, lane.pitZ, vp);
    const m = (left.x + right.x) / 2, y = left.y, w = right.x - left.x;
    const h = vp.mode === 'pin' ? Math.max(12, Math.min(w*.35, (y-7)*.68)) : Math.min(w * .60, vp.h * .32);
    const lh = h * .58;
    // Front of toy service hut; pin view sees its warm back wall.
    box(g, left.x - w * .035, y - h, w * 1.07, h, C.wine, C.ink, w * .025, Math.max(1, w * .009));
    const plankStep = w / 10;
    for (let i = 1; i < 10; i++) line(g, [[left.x + i * plankStep, y - h], [left.x + i * plankStep, y]], '#8d4a4a', Math.max(.6, w * .003));
    poly(g, [[left.x - w * .10, y - h], [m, y - h * 1.37], [right.x + w * .10, y - h]], '#547e74', C.ink, Math.max(1, w * .008));
    poly(g, [[left.x - w * .12, y - h], [m, y - h * 1.42], [right.x + w * .12, y - h], [right.x + w * .04, y - h * .96], [m, y - h * 1.26], [left.x - w * .04, y - h * .96]], C.snow);
    // Broad, dark pin-return opening.
    box(g, m - w * .38, y - lh, w * .76, lh + 1, shade(g, 0, y - lh, 0, y, [[0,'#153039'],[1,'#384c4a']]), '#e3b877', Math.max(2, w * .026), Math.max(1, w * .012));
    box(g, m - w * .23, y - h * .88, w * .46, h * .22, '#eddaaa', '#855f47', w * .024, Math.max(.5, w * .004));
    if (w > 78 && h>22) label(g, 'LANTERN LODGE', m, y - h * .77, clamp(Math.min(w*.058,h*.16),5,14), C.ink, 'center', 900, w * .42);
    for (const side of [-1, 1]) {
      const x = m + side * w * .46;
      box(g, x - w * .027, y - lh * .83, w * .054, lh * .22, '#fae3a2', '#916e4d', 1, Math.max(.5,w*.004));
    }
    for (let i = 0; i < 9; i++) {
      const x = left.x + (i + .5) * w / 9;
      const yy = y - h * 1.02 + Math.sin(i / 8 * Math.PI) * h * .022;
      const bulb = clamp(Math.min(w*.011,h*.066),1,3.8);
      ell(g,x,yy,bulb,bulb*1.32,['#f4ce77','#c4dfc9','#d5836d'][i%3],C.ink,Math.max(.4,bulb*.19));
    }
  }
  function sponsorBoard(g,x,y,w,ad) {
    if(!ad||w<62)return;
    const h=w*.37;
    // Painted lodge-side advertisements, cached with the winter scenery.
    for(const k of [-1,1]){
      box(g,x+k*w*.32-w*.027,y-h*.13,w*.054,h*.78,'#986e4c','#5e5e4c',1,1);
      ell(g,x+k*w*.32,y+h*.62,w*.10,h*.055,'#b1c9be');
    }
    box(g,x-w*.5,y-h,w,h,'#6a503f','#3d4e48',w*.035,1.2);
    box(g,x-w*.467,y-h+w*.024,w*.934,h-w*.047,ad.accent,'#b69b68',w*.017,1);
    line(g,[[x-w*.47,y-h],[x-w*.15,y-h-.9],[x+w*.19,y-h-1.5],[x+w*.48,y-h]],'#e6eddb',Math.max(2,w*.022));
    label(g,ad.banner,x,y-h*.62,clamp(w*.087,6.7,14),'#263f40','center',900,w*.85);
    if(w>70)label(g,ad.short,x,y-h*.27,clamp(w*.055,5.5,10),'#69473d','center',800,w*.84);
    for(const side of [-1,1])ell(g,x+side*w*.427,y-h*.85,Math.max(.8,w*.009),Math.max(.8,w*.009),'#71614c');
  }
  function scenery(g, vp, lane) {
    const w = vp.w, h = vp.h;
    const isPin = vp.mode === 'pin';
    const horizon=isPin?Math.max(h*.13,projectToVP(0,0,lane.pitZ,vp).y):
      vp.compact?clamp(projectToVP(0,0,lane.pitZ,vp).y-h*.025,h*.10,h*.55):h*.22;
    g.fillStyle = shade(g, 0, 0, 0, horizon, [[0,'#163d4b'],[.56,'#527d81'],[1,'#a9c5b6']]);
    g.fillRect(0, 0, w, h);
    // Fixed stars and pale moon; backgrounds are cached, no per-frame randomness.
    for (let i = 0; i < Math.ceil(w / 16); i++) {
      const sx = (((i * 61 + 17) % 197) / 197) * w;
      const sy = (((i * 17 + 8) % 83) / 83) * horizon * .73;
      ell(g, sx, sy, i % 4 === 0 ? 1.2 : .7, i % 4 === 0 ? 1.2 : .7, '#f6e5b7');
    }
    if (!isPin) {
      const r = Math.max(8, Math.min(w, h) * .032), mx = w * .83, my = horizon * .26;
      ell(g, mx, my, r * 1.52, r * 1.52, '#efd4a122');
      ell(g, mx, my, r, r, '#f2dca5');
      ell(g, mx + r * .42, my - r * .36, r * .83, r * .83, '#3c6570');
    }
    hill(g, w, h, horizon, isPin ? .055 : .125, '#5c8490');
    hill(g, w, h, horizon + h * .027, isPin ? .038 : .077, '#8ba8a6');
    g.fillStyle = shade(g, 0, horizon, 0, h, [[0,'#b9d2ca'],[.42,'#e0eade'],[1,'#eaf0e0']]);
    g.fillRect(0, horizon, w, h - horizon);
    // Shallow sweeps of snow, shaded blue-green instead of flat white.
    for (let j = 0; j < 3; j++) {
      const yy = horizon + h * (.05 + j * .15);
      g.beginPath(); g.moveTo(0, yy); g.quadraticCurveTo(w * .19, yy + h * .025, w * .37, yy - h * .011);
      g.quadraticCurveTo(w * .73, yy - h * .035, w, yy + h * .022);
      g.lineTo(w, yy + h * .035); g.quadraticCurveTo(w * .44, yy + h * .009, 0, yy + h * .028); g.closePath();
      g.fillStyle = ['#c6dbd1','#d0e0d5','#c9ded4'][j]; g.fill();
    }
    const base = Math.min(w, h);
    for (const side of [-1,1]) {
      for (let i = 0; i < 7; i++) {
        const f = .045 + i * .055;
        const x = side < 0 ? w * f : w * (1 - f);
        const yy = horizon + (i % 3) * h * .009;
        pine(g, x, yy + h*.018, Math.max(8, base * (.055 + (i % 4) * .015)), true);
      }
      if (!isPin) {
        cabin(g, w * (side < 0 ? .13 : .88), horizon + h * .058, base * .076, side < 0 ? '#ae7961' : '#7c9a91');
        pine(g, w * (side < 0 ? .065 : .947), horizon + h * .082, base * .138);
        pine(g, w * (side < 0 ? .22 : .77), horizon + h * .060, base * .092);
        festiveTree(g,w*(side<0?.105:.895),h*.76,Math.min(h*.26,w*.185),side<0?-1:1);
      } else {
        pine(g, w * (side < 0 ? .08 : .92), horizon + h * .14, base * .15);
      }
    }
    workshop(g, vp, lane);
    if(!isPin&&w>=260&&h>=145&&root.NorthPoleLodge){
      const bw=Math.min(w*.235,h*.28,157);
      sponsorBoard(g,w*.127,h*.49,bw,root.NorthPoleLodge.at(0,'tame'));
      sponsorBoard(g,w*.873,h*.57,bw,root.NorthPoleLodge.at(1,'tame'));
    }
  }
  function laneArt(g, vp, lane) {
    const near = vp.mode === 'alley' ? -.9 : 13.6, far = lane.pitZ;
    const edge = lane.halfW, gutter = lane.gutterW;
    for (const side of [-1, 1]) {
      const sorted = (a,b) => [Math.min(a,b),Math.max(a,b)];
      let [a,b] = sorted(side * edge, side * (edge + gutter));
      quad(g, vp, a, b, near, far, 0, '#254851', '#294650');
      [a,b] = sorted(side * (edge + gutter), side * (edge + gutter + .17));
      quad(g, vp, a, b, near, far, 0.035, '#bc674f', '#704d49');
      [a,b] = sorted(side * (edge + gutter + .17), side * (edge + gutter + .47));
      quad(g, vp, a, b, near, far, 0, '#9cbeb4', '#8badab');
      // Thin highlight on the gutter lip, world aligned.
      const p = projectToVP(side * (edge + gutter + .06), .03, near, vp);
      const q = projectToVP(side * (edge + gutter + .06), .03, far, vp);
      line(g, [[p.x,p.y],[q.x,q.y]], '#efce91', 1.7);
    }
    const front = projectToVP(0, 0, near, vp), back = projectToVP(0, 0, far, vp);
    // Honey-maple planks, darker pin deck. Strong edge contrast.
    const laneGradient = shade(g, 0, back.y, 0, Math.max(back.y+1,front.y), [[0,'#c28d5a'],[.1,'#deb17a'],[.65,'#edcc92'],[1,'#c68c59']]);
    quad(g, vp, -edge, edge, near, far, 0, laneGradient, '#775846');
    const deckZ = lane.headPinZ - .62;
    quad(g, vp, -edge, edge, deckZ, far, 0.005, '#c69265', '#ab7655');
    for (let i = 0; i < 8; i++) {
      const x = -edge + i * edge * .25;
      if (i % 2 === 0) {
        quad(g, vp, x, x + edge*.25, near, far, .009, '#f1d8a12b');
      }
      const a = projectToVP(x, .013, near, vp), b = projectToVP(x, .013, far, vp);
      line(g, [[a.x,a.y],[b.x,b.y]], '#916a4d55', Math.max(.6, vp.w / 750));
      for (let z = 2 + (i % 3) * 1.5; z < far - .2; z += 4.5) {
        if (z < near) continue;
        const p = projectToVP(x, .015, z, vp), q = projectToVP(x + edge*.25, .015, z, vp);
        line(g, [[p.x,p.y],[q.x,q.y]], '#a77d5855', .75);
      }
    }
    if (vp.mode === 'alley') {
      // Foul line, target diamonds and rivets. Geometry is shared with physics.
      quad(g, vp, -edge, edge, .87, 1.02, .018, '#7e3e47');
      for (let j = -3; j <= 3; j++) {
        const x = j * .40, z = 4.2 + Math.abs(j) * .22;
        const a = projectToVP(x, .02, z + .21, vp), b = projectToVP(x - .08, .02, z, vp);
        const c = projectToVP(x, .02, z - .12, vp), d = projectToVP(x + .08, .02, z, vp);
        poly(g, [[a.x,a.y],[b.x,b.y],[c.x,c.y],[d.x,d.y]], '#6e4a43');
      }
    }
    // Painted pin spots preserve the target pattern through pinsetter sweeps.
    for (let r = 0; r < 4; r++) for (let c = 0; c <= r; c++) {
      const p = projectToVP((c - r*.5)*.62, .018, lane.headPinZ+r*.72, vp);
      ell(g,p.x,p.y,p.s*.23,p.s*.085,'#e7be88','#a57457',.9);
    }
  }

  // Original front-facing portrait used for the clubhouse key art and the
  // rare reaction card. Its red coat, golden scarf and worn cream fur match
  // the actual rear-facing bowler.
  function santaPortrait(g,x,y,u,kind='cheer') {
    const ink='#293a39',fur='#eee3c9',furShade='#c4c5b0',skin='#d5a27b';
    const angry=kind==='frustrated',surprised=kind==='moon',happy=kind==='cheer',wry=kind==='retort';
    g.save();g.translate(x,y);g.scale(u,u);g.lineJoin='round';g.lineCap='round';
    // Wide shoulders and worn overcoat.
    g.beginPath();g.moveTo(-.44,.36);
    g.bezierCurveTo(-.86,.38,-1.01,.66,-.92,1.04);
    g.lineTo(.92,1.04);g.bezierCurveTo(1.01,.66,.86,.38,.44,.36);g.closePath();
    g.fillStyle=shade(g,-.74,.45,.75,.94,[[0,'#ba6654'],[.46,'#9d4448'],[1,'#633841']]);
    g.fill();g.strokeStyle=ink;g.lineWidth=.035;g.stroke();
    line(g,[[-.76,.75],[-.62,.52],[-.47,.50]],'#d49172',.03);
    line(g,[[.76,.78],[.62,.54],[.47,.50]],'#713a40',.029);
    for(const side of [-1,1]){
      poly(g,[[side*.67,.74],[side*.52,.70],[side*.43,.78],[side*.57,.91]],'#a27b55',ink,.017);
      line(g,[[side*.57,.77],[side*.53,.85]],'#d5b27a',.013);
    }
    box(g,-.14,.79,.28,.25,'#e2c99b',ink,.03,.022);
    box(g,-.065,.84,.13,.15,'#44393c',ink,.018,.015);
    // Wool scarf and collar fold.
    poly(g,[[-.51,.36],[-.22,.49],[.30,.46],[.49,.36],[.58,.54],[.39,.64],[-.41,.64],[-.58,.54]],'#b68c49',ink,.027);
    poly(g,[[.21,.55],[.46,.56],[.52,.78],[.38,.72],[.32,.82],[.18,.58]],'#dbad60',ink,.018);
    for(let j=0;j<4;j++)line(g,[[.34+j*.034,.70],[.37+j*.034,.736]],'#7a6549',.012);
    // Ears, cheeks, then a shaggy rather than perfectly scalloped beard.
    for(const side of [-1,1]){
      ell(g,side*.49,-.035,.109,.162,'#c58e70',ink,.025,side*.16);
      ell(g,side*.51,-.004,.052,.075,'#9d6857',null);
      ell(g,side*.42,.06,.14,.28,furShade,ink,.026,side*.13);
    }
    ell(g,0,-.055,.482,.477,skin,ink,.03);
    ell(g,-.255,.018,.145,.129,'#c78269',null,1,-.19);
    ell(g,.251,.023,.145,.129,'#c78269',null,1,.19);
    ell(g,-.275,-.014,.051,.024,'#e1aa80',null);
    ell(g,.261,-.014,.051,.024,'#e1aa80',null);
    g.beginPath();g.moveTo(-.457,.106);
    g.quadraticCurveTo(-.59,.182,-.49,.36);
    g.lineTo(-.55,.41);g.quadraticCurveTo(-.37,.45,-.40,.58);
    g.lineTo(-.24,.55);g.quadraticCurveTo(-.11,.74,.00,.64);
    g.quadraticCurveTo(.13,.79,.22,.58);g.lineTo(.35,.62);
    g.quadraticCurveTo(.39,.49,.51,.44);g.lineTo(.45,.36);
    g.quadraticCurveTo(.601,.198,.454,.105);g.quadraticCurveTo(0,.28,-.457,.106);g.closePath();
    g.fillStyle=shade(g,-.42,.19,.43,.61,[[0,'#f6ead1'],[.55,fur],[1,furShade]]);
    g.fill();g.strokeStyle=ink;g.lineWidth=.029;g.stroke();
    for(const [xx,yy,dx] of [[-.38,.30,.04],[-.28,.43,.04],[-.15,.49,.025],[.10,.51,-.015],[.29,.39,-.055],[.40,.27,-.045]])
      line(g,[[xx,yy],[xx+dx,yy+.065],[xx+dx*.8,yy+.103]],'#9caa9e77',.022);
    // Expressive tired eyes; the brows change with the line, not the character.
    for(const side of [-1,1]){
      const ex=side*.19,ey=-.115+(wry&&side===1?.017:0);
      const browY=surprised?-.234:angry?-.175:side===1&&wry?-.239:-.198;
      if(happy){
        g.beginPath();g.moveTo(ex-.075,ey+.005);g.quadraticCurveTo(ex,ey-.068,ex+.074,ey+.004);
        g.lineWidth=.034;g.strokeStyle=ink;g.stroke();
      }else{
        ell(g,ex,ey,.083,surprised?.082:.054,'#fff0d4',ink,.018,side*.095);
        ell(g,ex+(wry?.021:0),ey+.008,.031,surprised?.041:.03,'#304044');
        ell(g,ex-.010+(wry?.021:0),ey-.002,.009,.011,'#f8e9c7');
      }
      line(g,[[ex-.087,browY+(angry?side*.045:0)],[ex,browY-.022],[ex+.087,browY-(angry?side*.045:0)]],fur,.052);
      line(g,[[ex-.052,ey+.081],[ex+.056,ey+.089]],'#a56e59',.015);
    }
    // Nose and comic mouth between the moustache tails.
    ell(g,0,.037,.134,.106,'#bc7660',ink,.023,-.12);
    ell(g,-.034,.003,.049,.020,'#e2a27c');
    if(surprised)ell(g,0,.211,.064,.079,'#533a35',ink,.019);
    else if(happy){
      g.beginPath();g.moveTo(-.122,.176);g.quadraticCurveTo(0,.224,.126,.167);
      g.quadraticCurveTo(.061,.325,-.025,.305);g.quadraticCurveTo(-.096,.286,-.122,.176);g.closePath();
      g.fillStyle='#513331';g.fill();g.strokeStyle=ink;g.lineWidth=.019;g.stroke();
      line(g,[[-.074,.201],[.066,.207]],'#e6d0ac',.035);
    }else{
      g.beginPath();g.moveTo(-.102,.208);g.quadraticCurveTo(0,angry?.155:.250,.117,angry?.232:.177);
      g.strokeStyle='#533a35';g.lineWidth=.026;g.stroke();
    }
    for(const side of [-1,1]){
      g.beginPath();g.moveTo(side*.016,.105);g.quadraticCurveTo(side*.10,.067,side*.19,.117);
      g.quadraticCurveTo(side*.33,.168,side*.357,.116);
      g.quadraticCurveTo(side*.32,.271,side*.15,.23);
      g.quadraticCurveTo(side*.065,.224,side*.016,.174);g.closePath();
      g.fillStyle=fur;g.fill();g.strokeStyle=ink;g.lineWidth=.019;g.stroke();
    }
    // Bent, slightly threadbare red hat.
    g.beginPath();g.moveTo(-.479,-.32);
    g.quadraticCurveTo(-.54,-.665,-.247,-.81);
    g.quadraticCurveTo(.075,-.98,.307,-.725);
    g.quadraticCurveTo(.45,-.62,.58,-.52);
    g.lineTo(.422,-.34);g.closePath();
    g.fillStyle=shade(g,-.42,-.77,.46,-.40,[[0,'#c86a59'],[.6,'#9c4248'],[1,'#753841']]);
    g.fill();g.strokeStyle=ink;g.lineWidth=.035;g.stroke();
    line(g,[[-.30,-.442],[-.32,-.60],[-.19,-.68]],'#dd9074',.025);
    line(g,[[.17,-.70],[.28,-.58],[.30,-.48]],'#672f39',.023);
    box(g,-.516,-.425,1.032,.149,fur,ink,.064,.029);
    ell(g,.587,-.528,.117,.117,fur,ink,.025);
    line(g,[[.548,-.562],[.595,-.579]],'#c2c7b3',.015);
    g.restore();
  }

  function createRenderer(ctx, lane, states) {
    let cacheKey = '', layers = [];
    const bodies = new Map();
    // Lazily cache the detailed static head art too. Hat angle, blink/panic
    // selection, and the rotating back key still use the existing pose logic.
    const caps = new Map(), faces = new Map(), moonBodies = new Map();
    let ballSprite = null;

    function makeSurface(w, h) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    }
    function buildLayers(state) {
      const key = [state.W, state.H, state.dpr, state.vpAlley.w,state.vpAlley.h,state.vpPin.w,state.vpPin.h,state.vpAlley.compact].join(':');
      if (key === cacheKey) return;
      cacheKey = key;
      layers = [state.vpAlley,state.vpPin].map(vp => {
        const dpr = Math.min(2, state.dpr);
        const c = makeSurface(vp.w*dpr, vp.h*dpr), g = c.getContext('2d');
        g.setTransform(dpr,0,0,dpr,0,0);
        g.lineJoin = 'round'; g.lineCap = 'round';
        const local = {...vp, x: 0, y: 0};
        scenery(g,local,lane); laneArt(g,local,lane);
        return c;
      });
    }
    // Frayed fabric patterns stay cached and deterministic; no animation-time
    // noise or randomized face details that shimmer during movement.
    function stitches(g,x,y,w,h,color) {
      line(g,[[x-w*.43,y-h*.35],[x+w*.43,y+h*.35]],color,.010);
      line(g,[[x+w*.43,y-h*.35],[x-w*.43,y+h*.35]],color,.010);
    }
    function ragPatch(g,x,y,w,h,fill,flip=1) {
      const pts=[[x,y+.012],[x+w*.85,y],[x+w,y+h*.48],[x+w*.78,y+h],[x+.008,y+h*.82],[x-w*.04,y+h*.34]];
      poly(g,pts,fill,ELF_INK,.013);
      for(let i=1;i<4;i++) {
        const xx=x+w*i/4;
        line(g,[[xx-.006,y+.004],[xx-.015*flip,y+.023]],'#dbc59a',.008);
        line(g,[[xx-.003,y+h*.86],[xx+.010*flip,y+h*.98]],'#bfa57d',.008);
      }
      line(g,[[x+w*.26,y+h*.32],[x+w*.54,y+h*.45],[x+w*.72,y+h*.28]],'#463b3155',.012);
    }
    function elfLegs(g,col,pose=null) {
      // Uneven, patched leggings and scuffed work shoes; curled toes, worn soles.
      const ink=.018;
      for(const k of [-1,1]){
        const step=pose?Math.max(0,k*pose.stride):0;
        g.save();
        if(pose)g.translate(pose.side*.052*step,-.065*step);
        const bend=(col.id%3===0?k:-k)*.019;
        poly(g,[[k*.13-.054,-.30],[k*.13+.057,-.30],[k*.13+.058+bend,-.107],[k*.13-.060+bend,-.108]],col.dark,ELF_INK,ink);
        if((col.id+(k===1?1:0))%3===0) {
          poly(g,[[k*.13-.056,-.242],[k*.13+.058,-.228],[k*.13+.058,-.178],[k*.13-.056,-.190]],'#a38b66',ELF_INK,.009);
          line(g,[[k*.13-.040,-.214],[k*.13+.038,-.204]],'#655648',.010);
        } else if(k===-1) {
          line(g,[[k*.13-.047,-.217],[k*.13+.041,-.229]],col.light,.014);
          stitches(g,k*.13+.004,-.207,.035,.035,'#baa27b');
        }
        g.save();g.translate(k*.13+bend,0);g.scale(k,1);
        const toe=(col.id+k+12)%3===0?.16:.137;
        g.beginPath();g.moveTo(-.080,-.143);g.quadraticCurveTo(-.010,-.166,.062,-.150);
        g.lineTo(.092,-.101);g.quadraticCurveTo(toe+.028,-.125,toe,-.052);
        g.lineTo(toe-.010,-.019);g.lineTo(.042,-.010);g.lineTo(-.083,-.024);g.closePath();
        g.fillStyle=(col.id%4===0&&k===1)?'#645044':'#3d3d35';g.fill();
        g.strokeStyle=ELF_INK;g.lineWidth=ink;g.stroke();
        poly(g,[[-.083,-.039],[.038,-.030],[toe,-.043],[toe-.007,-.012],[.030,-.005],[-.084,-.014]],'#80684e',ELF_INK,.012);
        line(g,[[-.02,-.119],[.044,-.106],[.075,-.087]],'#ac9772',.011);
        line(g,[[.10,-.068],[.126,-.075]],'#ba9468',.014);
        stitches(g,-.019,-.087,.037,.033,'#b09978');
        g.restore();
        g.restore();
      }
    }

    function toyBody(variant, back, withLegs=true) {
      const key = variant + ':' + back + ':' + withLegs;
      if (bodies.has(key)) return bodies.get(key);
      const col = TOYS[variant], U = 235;
      // The sprite bounds and center-between-boots anchor are unchanged.
      const c = makeSurface(.88 * U, 1.43 * U);
      const g = c.getContext('2d');
      g.setTransform(U,0,0,U,.44*U,1.37*U);
      g.lineCap = 'round'; g.lineJoin = 'round';
      const ink=.018, cx=col.lean, hw=col.headW, jw=col.jaw;

      if(withLegs)elfLegs(g,col);

      // A hunch, crooked waist and a badly frayed, torn tunic hem.
      // Small width differences are art only; all ten share the same game bounds.
      g.save();g.scale(col.id%3===2?1.065:col.id%3===1?.94:1,1);
      g.beginPath();g.moveTo(cx-.143,-.865);
      g.quadraticCurveTo(cx-.235,-.811,-.210,-.688);
      g.quadraticCurveTo(-.255,-.526,-.250,-.403);
      g.lineTo(-.234,-.220);g.lineTo(-.172,-.237);g.lineTo(-.156,-.169);
      g.lineTo(-.086,-.203);g.lineTo(-.021,-.163);g.lineTo(.046,-.211);
      g.lineTo(.112,-.176);g.lineTo(.154,-.226);g.lineTo(.222,-.188);
      g.lineTo(.248,-.358);g.quadraticCurveTo(.260,-.490,.209,-.655);
      g.quadraticCurveTo(cx+.235,-.790,cx+.141,-.865);g.closePath();
      g.fillStyle=shade(g,-.25,-.69,.27,-.35,[[0,col.light],[.32,col.coat],[1,col.dark]]);
      g.fill();g.strokeStyle=ELF_INK;g.lineWidth=ink;g.stroke();
      g.save();g.clip();
      // Hand-placed faded scuffs/creases remain subtle at lane scale.
      ell(g,-.187,-.413,.080,.102,'#302b231b',null,1,-.33);
      ell(g,.186,-.643,.094,.070,'#211f231d',null,1,.42);
      for(let i=0;i<12;i++){
        const x=-.21+(((i*47+col.id*13)%97)/97)*.42;
        const y=-.777+(((i*61+col.id*17)%97)/97)*.53;
        line(g,[[x,y],[x+.027+(i%3)*.008,y-.021]],i%3===0?'#cbb48d39':'#272b263d',.009);
      }
      line(g,[[-.228,-.50],[-.177,-.43],[-.191,-.36]],'#282d255c',.012);
      line(g,[[.205,-.58],[.168,-.46],[.180,-.42]],'#232a2755',.012);
      g.restore();

      // Worn scarf / collar: irregular edge and a dangling ripped end.
      poly(g,[[cx-.180,-.872],[cx-.114,-.844],[cx+.125,-.871],[cx+.176,-.845],
        [cx+.162,-.759],[cx+.088,-.770],[cx+.041,-.733],[cx-.030,-.760],[cx-.104,-.737],[cx-.173,-.774]],col.scarf,ELF_INK,.015);
      const tail=col.id%2===0?1:-1;
      poly(g,[[cx+tail*.095,-.802],[cx+tail*.187,-.795],[cx+tail*.217,-.665],
        [cx+tail*.175,-.677],[cx+tail*.154,-.631],[cx+tail*.111,-.674]],col.scarf,ELF_INK,.012);
      for(let i=0;i<3;i++)line(g,[[cx+tail*(.136+i*.022),-.697],[cx+tail*(.131+i*.023),-.653]],'#c295716f',.009);
      // Uneven belt, dinged buckle and hand stitching.
      poly(g,[[-.246,-.375],[.245,-.392],[.246,-.322],[-.238,-.315]],'#433d33',ELF_INK,.013);
      if(back) {
        line(g,[[cx,-.77],[.006,-.385]],'#b6a47a77',.012);
        ragPatch(g,-.195,-.65,.118,.136,col.patch,1);
        box(g,-.100,-.591,.20,.173,'#795f46',ELF_INK,.022,.016);
        box(g,-.067,-.558,.134,.10,'#473f32',ELF_INK,.014,.011);
        stitches(g,.155,-.25,.040,.024,'#ad996f');
      } else {
        line(g,[[cx-.028,-.77],[.016,-.52],[-.007,-.388]],'#c3ad835b',.013);
        const side=col.id%2===0?-1:1;
        ragPatch(g,side<0?-.211:.100,col.id%3===1?-.695:-.584,.112+(col.id%3)*.012,.114,col.patch,side);
        if(col.id%3===0)ragPatch(g,.111,-.273,.081,.057,col.trim,-1);
        for(let i=0;i<2;i++){
          if((col.id+i)%4===1)stitches(g,.032,-.701+i*.11,.032,.028,'#c5aa7c');
          else {
            ell(g,.036,-.704+i*.115,.024,.022,'#99784e',ELF_INK,.011);
            line(g,[[.026,-.709+i*.115],[.043,-.699+i*.115]],'#d0b488',.007);
          }
        }
        poly(g,[[-.061,-.390],[.065,-.389],[.060,-.301],[-.053,-.294]],'#b2965f',ELF_INK,.014);
        poly(g,[[-.030,-.364],[.033,-.363],[.031,-.326],[-.026,-.323]],'#3b392f',ELF_INK,.008);
        line(g,[[-.050,-.306],[-.023,-.311]],'#d8c08a',.011);
      }
      // Stray threads along the ragged lower edge (boots remain unobstructed).
      for(const [x,y] of [[-.172,-.237],[-.155,-.169],[-.021,-.163],[.112,-.176],[.220,-.188]]) {
        line(g,[[x,y-.022],[x-.008,y+.010],[x+.006,y+.024]],'#a39868',.008);
      }

      // Uneven scraped fabric near the seam on a few of the longer-shift coats.
      if(col.id===1||col.id===4||col.id===7){
        poly(g,[[.108,-.47],[.164,-.493],[.150,-.434],[.110,-.417]],'#363a2e',ELF_INK,.010);
        line(g,[[.11,-.474],[.138,-.463],[.158,-.483]],'#a38c67',.009);
      }
      g.restore();
      // Tapered, asymmetrical faces with pointed ears. The uniform profiles
      // supply different jaw widths, ear lengths, hair and nose silhouettes.
      for(const k of [-1,1]){
        const apexX=cx+k*(hw+col.ears), apexY=-1.087+(col.id%3-1)*.019+k*col.eyeSkew;
        g.beginPath();g.moveTo(cx+k*hw*.81,-1.086);
        g.quadraticCurveTo(cx+k*(hw+.035),-1.100,apexX,apexY);
        g.quadraticCurveTo(apexX-k*.041,apexY+.052,cx+k*(hw+.045),-.968);
        g.quadraticCurveTo(cx+k*(hw-.005),-.937,cx+k*hw*.88,-.973);g.closePath();
        g.fillStyle=col.skin;g.fill();g.strokeStyle=ELF_INK;g.lineWidth=ink;g.stroke();
        line(g,[[apexX-k*.029,apexY+.013],[cx+k*(hw+.020),-1.017],[cx+k*(hw+.014),-.986]],col.skinShade,.013);
      }
      g.beginPath();g.moveTo(cx-hw*.86,-1.145);
      g.quadraticCurveTo(cx-hw*1.14,-1.075,cx-hw*.93,-.992);
      g.quadraticCurveTo(cx-hw*.94,-.945,cx-jw,-.901);
      g.quadraticCurveTo(cx-jw*.44,-.859,cx+col.lean*.27,-.851);
      g.quadraticCurveTo(cx+jw*.66,-.86,cx+jw,-.901);
      g.quadraticCurveTo(cx+hw*.94,-.947,cx+hw*.94,-1.007);
      g.quadraticCurveTo(cx+hw*1.10,-1.09,cx+hw*.83,-1.146);g.closePath();
      g.fillStyle=shade(g,cx-hw,-1.11,cx+hw,-.89,[[0,col.skin],[.61,col.skin],[1,col.skinShade]]);
      g.fill();g.strokeStyle=ELF_INK;g.lineWidth=ink;g.stroke();
      if(back){
        // Hair on the back of a scuffed work cap and a crooked neckline.
        poly(g,[[cx-hw*.94,-1.137],[cx+hw*.91,-1.137],[cx+hw*.90,-1.025],[cx+hw*.72,-.94],
          [cx+.064,-.976],[cx+.012,-.925],[cx-.041,-.968],[cx-.099,-.930],[cx-hw*.86,-.983]],col.hair,ELF_INK,.014);
        line(g,[[cx-.129,-1.101],[cx-.103,-1.021],[cx-.084,-.995]],'#b79d7480',.012);
        line(g,[[cx+.018,-1.105],[cx+.061,-1.010],[cx+.043,-.976]],'#b79d7460',.010);
      } else {
        // Scraggly temple tufts and weathered cheek shading.
        for(const k of [-1,1]){
          poly(g,[[cx+k*hw*.76,-1.145],[cx+k*hw,-1.111],[cx+k*(hw+.006),-1.052],
            [cx+k*hw*.86,-1.079],[cx+k*hw*.79,-1.018],[cx+k*hw*.65,-1.083]],col.hair,ELF_INK,.012);
          ell(g,cx+k*hw*.71,-.973,.035,.022,'#a15d4870',null,1,k*.20);
          line(g,[[cx+k*(hw*.75),-.969],[cx+k*(hw*.66),-.942]],col.skinShade,.009);
        }
        const f=col.id%2===0?-1:1;
        line(g,[[cx+f*hw*.63,-1.001],[cx+f*hw*.77,-.991]],'#79584683',.010);
        if(col.id===6||col.id===9){
          g.save();g.translate(cx+f*hw*.69,-.965);g.rotate(f*.25);
          box(g,-.041,-.020,.082,.040,'#d3b98e','#88674f',.010,.010);
          for(let i=0;i<2;i++)ell(g,-.014+i*.026,0,.004,.005,'#9b8063');
          g.restore();
        }
      }
      bodies.set(key,c);
      return c;
    }

    function moonBody(variant,covered) {
      // Original rear-facing slapstick costume pose. The head/back and boots
      // reuse the approved sprite; the lowered garment is a separate cached
      // overlay. Gentle mode uses patched, striped long johns instead.
      const key=variant+':'+covered;
      if(moonBodies.has(key))return moonBodies.get(key);
      const col=TOYS[variant],U=235;
      const c=makeSurface(.88*U,1.43*U),g=c.getContext('2d');
      g.setTransform(U,0,0,U,.44*U,1.37*U);
      g.lineCap='round';g.lineJoin='round';
      const body=toyBody(variant,true);
      // Original back of head, neck and shoulders. Keep the feet at the
      // unchanged world-space anchor even when the pose crouches.
      g.save();g.beginPath();g.rect(-.44,-1.37,.88,.77);g.clip();
      g.drawImage(body,-.44,-1.37,.88,1.43);g.restore();
      g.save();g.beginPath();g.rect(-.44,-.155,.88,.215);g.clip();
      g.drawImage(body,-.44,-1.37,.88,1.43);g.restore();

      // Bunched trouser legs and a sagging waistband.
      for(const k of [-1,1]){
        poly(g,[[k*.125-.065,-.289],[k*.125+.066,-.289],[k*.125+.071,-.132],
          [k*.125-.067,-.127]],col.dark,ELF_INK,.017);
      }
      poly(g,[[-.230,-.273],[-.149,-.249],[-.056,-.262],[.060,-.239],[.151,-.269],
        [.234,-.250],[.241,-.169],[.173,-.150],[.080,-.176],[.003,-.147],
        [-.091,-.175],[-.160,-.147],[-.236,-.178]],col.dark,ELF_INK,.018);
      line(g,[[-.216,-.213],[-.133,-.197],[-.055,-.217],[.049,-.193],[.133,-.211],[.219,-.195]],col.light,.016);
      ragPatch(g,-.205,-.228,.075,.059,col.patch,1);

      // Two simple, nonsexual cartoon cheek lobes; no anatomical detail.
      // All geometry/skin tones are drawn from the game's own original cast.
      g.beginPath();g.moveTo(0,-.534);
      g.quadraticCurveTo(-.105,-.590,-.203,-.520);
      g.quadraticCurveTo(-.266,-.459,-.239,-.347);
      g.quadraticCurveTo(-.217,-.228,-.114,-.228);
      g.quadraticCurveTo(-.049,-.231,0,-.268);
      g.quadraticCurveTo(.048,-.230,.114,-.228);
      g.quadraticCurveTo(.217,-.228,.239,-.347);
      g.quadraticCurveTo(.266,-.459,.203,-.520);
      g.quadraticCurveTo(.105,-.590,0,-.534);g.closePath();
      g.fillStyle=covered?'#c9b490':shade(g,-.19,-.53,.21,-.25,[[0,col.skin],[.62,col.skin],[1,col.skinShade]]);
      g.fill();g.strokeStyle=ELF_INK;g.lineWidth=.018;g.stroke();
      if(covered){
        g.save();g.clip();
        // Worn festive stripes, a stitched seat seam and a little rag patch.
        for(let j=0;j<6;j++) {
          const x=-.275+j*.103;
          poly(g,[[x,-.60],[x+.041,-.60],[x+.103,-.20],[x+.058,-.20]],j%2?'#855951':'#765c47');
        }
        g.restore();
        line(g,[[0,-.515],[-.008,-.384],[0,-.271]],'#746653',.014);
        ragPatch(g,.083,-.369,.097,.072,col.patch,-1);
      }else{
        // Shading and a single understated dividing line keep the gag legible
        // at small sizes without turning the sprite into detailed anatomy.
        ell(g,-.132,-.397,.074,.063,'#d09a7470',null,1,-.16);
        ell(g,.122,-.386,.070,.060,'#b8755b3b',null,1,.13);
        g.beginPath();g.moveTo(0,-.511);
        g.quadraticCurveTo(-.024,-.403,0,-.298);
        g.strokeStyle='#875f4e';g.lineWidth=.016;g.stroke();
      }

      // Lifted, frayed coat tail and work gloves holding its edges.
      poly(g,[[-.201,-.714],[-.171,-.661],[-.063,-.685],[.025,-.662],
        [.169,-.705],[.219,-.655],[.222,-.542],[.164,-.562],[.108,-.509],
        [.044,-.556],[-.026,-.518],[-.110,-.562],[-.168,-.526],
        [-.220,-.549]],col.coat,ELF_INK,.018);
      line(g,[[-.178,-.608],[-.092,-.638],[.006,-.612],[.093,-.638],[.183,-.599]],col.light,.014);
      stitches(g,.137,-.615,.043,.042,'#b69d75');
      for(const k of [-1,1]){
        const elbow=[k*.284,-.664],hand=[k*.241,-.553];
        line(g,[[k*.165,-.785],elbow,hand],ELF_INK,.108);
        line(g,[[k*.165,-.785],elbow,hand],col.coat,.077);
        line(g,[[k*.24,-.589],[k*.275,-.575]],col.scarf,.038);
        ell(g,hand[0],hand[1],.056,.055,'#77614c',ELF_INK,.014);
        line(g,[[hand[0]-k*.011,hand[1]-.022],[hand[0]+k*.018,hand[1]-.004]],'#b69d76',.010);
      }
      moonBodies.set(key,c);return c;
    }

    function ornamentBall() {
      if (ballSprite) return ballSprite;
      const c = makeSurface(192,192), g = c.getContext('2d');
      g.setTransform(87,0,0,87,96,96);
      const rg = g.createRadialGradient(-.32,-.42,.05,0,0,1);
      rg.addColorStop(0,'#ffb7a2'); rg.addColorStop(.28,'#db6c62'); rg.addColorStop(.69,'#9e414b'); rg.addColorStop(1,'#532f40');
      ell(g,0,0,.97,.97,rg,C.ink,.06);
      g.save(); g.beginPath(); g.arc(0,0,.90,0,TAU); g.clip();
      g.beginPath(); g.moveTo(-1.05,.35); g.quadraticCurveTo(-.1,-.13,1.1,.28);
      g.strokeStyle='#dfb673'; g.lineWidth=.10; g.stroke();
      g.beginPath(); g.moveTo(-1.05,.50); g.quadraticCurveTo(-.1,.04,1.1,.43);
      g.strokeStyle='#f5d5a0'; g.lineWidth=.032; g.stroke();
      g.restore();
      g.beginPath(); g.arc(-.05,-.10,.70,3.72,4.88);
      g.strokeStyle='#ffe0be'; g.lineWidth=.075; g.lineCap='round'; g.stroke();
      for (const [x,y,r] of [[.18,-.29,.12],[.43,-.12,.11],[.10,.045,.13]]) {
        ell(g,x,y,r,r,'#3d3039','#ea9a89',.02);
        ell(g,x+.018,y+.019,r*.58,r*.58,'#231e2c');
      }
      ballSprite = c;
      return c;
    }
    function ballImage(g,x,y,r,angle) {
      g.save(); g.translate(x,y); g.rotate(angle);
      g.drawImage(ornamentBall(),-r*1.10,-r*1.10,r*2.2,r*2.2);
      g.restore();
    }

    function capSprite(col) {
      if(caps.has(col.id))return caps.get(col.id);
      const U=235,c=makeSurface(.72*U,.55*U),g=c.getContext('2d');
      g.setTransform(U,0,0,U,.36*U,.405*U);
      g.lineCap='round';g.lineJoin='round';
      g.beginPath();g.moveTo(-.196,.045);
      let tipX=.19,tipY=-.225;
      if(col.hat===0){
        g.quadraticCurveTo(-.229,-.119,-.100,-.220);
        g.quadraticCurveTo(.015,-.314,.120,-.288);
        g.lineTo(.205,-.225);g.quadraticCurveTo(.153,-.206,.17,-.105);
      }else if(col.hat===1){
        g.quadraticCurveTo(-.242,-.095,-.162,-.212);
        g.quadraticCurveTo(-.055,-.330,.089,-.291);
        g.quadraticCurveTo(.250,-.250,.232,-.139);
        g.lineTo(.148,-.188);g.quadraticCurveTo(.120,-.142,.177,-.094);
        tipX=.232;tipY=-.139;
      }else if(col.hat===2){
        g.quadraticCurveTo(-.189,-.181,-.090,-.237);
        g.lineTo(.039,-.329);g.lineTo(.164,-.278);
        g.lineTo(.128,-.237);g.quadraticCurveTo(.096,-.150,.169,-.101);
        tipX=.164;tipY=-.278;
      }else{
        g.quadraticCurveTo(-.218,-.115,-.12,-.196);
        g.quadraticCurveTo(-.031,-.282,.048,-.304);
        g.quadraticCurveTo(.044,-.220,.177,-.213);
        g.lineTo(.205,-.139);g.quadraticCurveTo(.114,-.130,.165,-.083);
        tipX=.205;tipY=-.139;
      }
      g.lineTo(.199,.040);g.closePath();
      g.fillStyle=shade(g,-.175,-.26,.22,.02,[[0,col.cap],[.66,col.cap],[1,col.dark]]);
      g.fill();g.strokeStyle=ELF_INK;g.lineWidth=.018;g.stroke();
      g.save();g.clip();
      line(g,[[-.134,-.078],[-.106,-.165],[-.043,-.223]],'#d6a68461',.015);
      line(g,[[-.077,-.105],[-.006,-.145],[.055,-.200]],'#302c284f',.011);
      if(col.id%3===0||col.id%3===1)ragPatch(g,-.095,-.176,.101,.083,col.patch,1);
      else stitches(g,-.037,-.168,.052,.042,'#bc9d74');
      g.restore();
      poly(g,[[-.211,-.020],[-.128,-.027],[-.015,-.013],[.083,-.025],[.209,-.004],
        [.215,.047],[.151,.065],[.091,.042],[.028,.072],[-.055,.051],[-.119,.069],[-.215,.045]],col.trim,ELF_INK,.015);
      for(let i=0;i<5;i++)line(g,[[-.164+i*.080,-.010],[-.155+i*.079,.047]],'#75654f99',.009);
      stitches(g,.066,.023,.040,.040,'#625340');
      if(col.bell){
        ell(g,tipX,tipY,.042,.045,'#a98b53',ELF_INK,.013);
        line(g,[[tipX-.022,tipY-.018],[tipX+.010,tipY-.024]],'#ddbc79',.012);
        line(g,[[tipX-.016,tipY+.022],[tipX+.012,tipY+.026]],ELF_INK,.010);
      }else{
        line(g,[[tipX,tipY],[tipX+.029,tipY+.038],[tipX+.014,tipY+.063]],'#b59b6d',.014);
        line(g,[[tipX+.017,tipY+.037],[tipX+.052,tipY+.070]],'#8f7352',.011);
      }
      // One pulled thread off the cuff, part of the art rather than a new pose.
      line(g,[[-.207,.046],[-.228,.065],[-.222,.083]],'#8f7953',.010);
      caps.set(col.id,c);return c;
    }
    function cap(g,col,phase,raised) {
      // Same anchor, tilt and cap-pop movement; the worn fabric bitmap is reused.
      g.save();g.translate(col.lean,-1.15-raised);g.rotate(phase);g.scale(col.flip,1);
      g.drawImage(capSprite(col),-.36,-.405,.72,.55);
      g.restore();
    }
    function face(g,pin,tick,back,gesture=null) {
      const col=TOYS[pin.id%TOYS.length];
      if (back) {
        // Preserve the winding-key pose with tarnished hardware.
        const twist = Math.sin(tick*.12 + pin.id)*.22;
        g.save();g.translate(0,-.51);g.rotate(twist);
        line(g,[[0,-.13],[.007,.12]],'#886b49',.053);
        ell(g,-.105,0,.118,.079,'#ab905b',ELF_INK,.017);
        ell(g,.105,0,.118,.079,'#ab905b',ELF_INK,.017);
        ell(g,-.105,0,.055,.033,'#675542',ELF_INK,.012);
        ell(g,.105,0,.055,.033,'#675542',ELF_INK,.012);
        line(g,[[-.174,-.029],[-.127,-.043]],'#d2b482',.013);
        g.restore();return;
      }

      const startled=(!gesture&&['scream','grabbed','headless','barf'].includes(pin.gag))||pin.movePose?.kind==='dodge'||(!pin.standing&&pin.fallAge<22);
      const fallen=!pin.standing&&pin.fallAge>22;
      const blink=pin.standing&&!startled&&(tick+pin.id*37)%263<7;
      const comic=gesture&&gesture.amount>.25&&['belch','raspberry'].includes(gesture.kind)?gesture.kind:null;
      const pose=fallen?(startled?'fallen-startled':'fallen'):comic|| (startled?'startled':blink?'blink':'idle');
      g.drawImage(faceSprite(col,pose),-.32,-1.22,.64,.44);
    }
    function faceSprite(col,pose) {
      const key=col.id+':'+pose;
      if(faces.has(key))return faces.get(key);
      const U=235,c=makeSurface(.64*U,.44*U),g=c.getContext('2d');
      g.setTransform(U,0,0,U,.32*U,1.22*U);
      g.lineCap='round';g.lineJoin='round';
      const cx=col.lean,hw=col.headW,ex=EXPRESSIONS[col.mood];
      const startled=pose==='startled'||pose==='fallen-startled',fallen=pose==='fallen'||pose==='fallen-startled',blink=pose==='blink';

      // A little roughed-up rosiness: chilly cheeks, punch-red noses and
      // under-eye fatigue, rather than the flat angry stare of the previous art.
      for(const k of [-1,1]){
        const x=cx+k*hw*.415, ey=-1.035+k*col.eyeSkew;
        const i=k===-1?0:1;
        const flush=ex.flush*(fallen?.68:1);
        ell(g,cx+k*hw*.72,-.967+(i?.007:0),.045,.029,`rgba(185,79,59,${flush*.63})`,null,1,k*.19);
        line(g,[[cx+k*hw*.62,-.970],[cx+k*hw*.71,-.965]],'#e4a58395',.010);
        const width=.049+(col.id%3)*.004;
        const h=startled?.055:ex.eye[i];
        // Soft, warm eye bags instead of an ominous dark eye mask.
        ell(g,x,ey+.026,width*.99,.025,'#8c615242');
        if(fallen){
          line(g,[[x-.029,ey-.027],[x+.031,ey+.027]],ELF_INK,.018);
          line(g,[[x+.028,ey-.028],[x-.030,ey+.027]],ELF_INK,.018);
        }else if(blink||(!startled&&ex.wink===k)){
          // A crescent/wink, corners crinkled upward with the idle grin.
          g.beginPath();g.moveTo(x-width*.83,ey+.004);
          g.quadraticCurveTo(x,ey-.035,x+width*.83,ey+.006);
          g.strokeStyle=ELF_INK;g.lineWidth=.018;g.stroke();
          line(g,[[x+width*.72,ey+.006],[x+width*.98,ey+.014]],'#99674e',.010);
        }else{
          const slant=startled?0:col.eyeSkew*.55;
          g.beginPath();g.moveTo(x-width,ey-slant);
          g.quadraticCurveTo(x,ey-h*1.49,x+width,ey+slant);
          g.quadraticCurveTo(x,ey+h*1.46,x-width,ey-slant);g.closePath();
          g.fillStyle='#f1dec0';g.fill();g.strokeStyle=ELF_INK;g.lineWidth=.013;g.stroke();
          g.save();g.clip();
          // Individual pupils glance aside, drift inward or sit at different
          // heights. This is the deliberately loopy-eyed part of the cast.
          const gx=x+(startled?0:ex.look[i]+col.gaze*.18);
          const gy=ey+(startled?0:ex.dy[i]);
          ell(g,gx,gy,.019+(col.id%2)*.002,startled?.032:Math.min(.029,h*.78),'#342c25');
          ell(g,gx-.006,gy-.009,.006,.007,'#fbe8bd');
          if(!startled&&ex.lid[i]>.07){
            const lidY=ey-h*.78+h*1.38*ex.lid[i];
            g.beginPath();g.moveTo(x-width-.01,ey-h-.012);
            g.lineTo(x+width+.01,ey-h-.012);g.lineTo(x+width+.01,lidY+.004);
            g.quadraticCurveTo(x,lidY-.009,x-width-.01,lidY+.001);g.closePath();
            g.fillStyle=col.skin;g.fill();
            g.beginPath();g.moveTo(x-width-.005,lidY+.001);
            g.quadraticCurveTo(x,lidY-.009,x+width+.005,lidY+.004);
            g.strokeStyle='#665044';g.lineWidth=.011;g.stroke();
          }
          g.restore();
          // Slightly thick top edge, but no inward-slanted angry brows.
          g.beginPath();g.moveTo(x-width,ey-slant);
          g.quadraticCurveTo(x,ey-h*1.49,x+width,ey+slant);
          g.strokeStyle=ELF_INK;g.lineWidth=.013;g.stroke();
        }
        if(!startled&&!fallen){
          g.beginPath();g.moveTo(x-width*.78,ey+.039);
          g.quadraticCurveTo(x,ey+.048,x+width*.74,ey+.037);
          g.strokeStyle='#8f6855';g.lineWidth=.009;g.stroke();
        }
        // Arched, asymmetric brows: one raised, one lazily relaxed.
        const by=ey-(startled?.068:.053)+(startled?0:ex.brow[i]);
        const arch=startled?.021:(.012+Math.abs(ex.brow[i])*.48);
        g.beginPath();g.moveTo(x-width*.91,by+.004);
        g.quadraticCurveTo(x-k*.009,by-arch,x+width*.91,by+.006);
        g.strokeStyle=col.hair;g.lineWidth=.019;g.stroke();
      }

      // The hooked/rounded nose silhouettes are unchanged. The warm blush
      // and small highlight make the faces dazed instead of dour.
      const n=col.nose,d=col.noseDir;
      g.save();g.translate(cx,0);g.scale(d,1);
      g.beginPath();g.moveTo(-.025,-1.023);
      g.quadraticCurveTo(.025,-1.022,n,-.978);
      g.quadraticCurveTo(n+.012,-.953,.027,-.950);
      g.quadraticCurveTo(-.036,-.952,-.039,-.977);
      g.quadraticCurveTo(-.040,-.999,-.025,-1.023);g.closePath();
      g.fillStyle=shade(g,-.027,-1.021,n,-.952,[[0,col.skin],[.53,ex.flush>.75?'#c88968':'#d29f78'],[1,ex.flush>.75?'#b6644f':'#b9785e']]);
      g.fill();g.strokeStyle=ELF_INK;g.lineWidth=.015;g.stroke();
      ell(g,.027,-.958,.011,.009,col.skinShade);
      line(g,[[.018,-1.002],[n*.64,-.983]],'#f1bd94aa',.011);
      g.restore();

      // Scruff stays, but is painted behind the expression so a wide laugh
      // does not clip through the beard.
      if(col.beard===2){
        poly(g,[[cx-.062,-.886],[cx-.036,-.880],[cx-.01,-.890],[cx+.025,-.879],[cx+.059,-.888],
          [cx+.042,-.858],[cx+.008,-.838],[cx-.034,-.853]],col.hair,ELF_INK,.010);
        line(g,[[cx+.012,-.875],[cx+.005,-.848]],'#c2a47c77',.008);
      }else if(col.beard===1){
        for(let i=0;i<8;i++){
          const x=cx-.081+i*.023;
          const y=-.884+((i+col.id)%3)*.005-Math.abs(x-cx)*.11;
          line(g,[[x,y],[x+.006,y-.009]],col.hair,.009);
        }
      }
      if(col.id%3===2)line(g,[[cx-.034,-.883],[cx+.036,-.878]],'#865e4c',.009);

      if(pose==='belch'||pose==='raspberry'){
        // Two explicit crude mouth poses, not a generic open-mouth wave.
        const tongue=pose==='raspberry';
        ell(g,cx,-.916,tongue?.081:.086,tongue?.031:.052,'#4d3028',ELF_INK,.014,.10);
        if(tongue){
          g.beginPath();g.moveTo(cx-.043,-.914);
          g.quadraticCurveTo(cx-.048,-.850,cx+.006,-.850);
          g.quadraticCurveTo(cx+.050,-.852,cx+.043,-.916);g.closePath();
          g.fillStyle='#bd7770';g.fill();g.lineWidth=.012;g.strokeStyle=ELF_INK;g.stroke();
          line(g,[[cx+.002,-.909],[cx+.005,-.872]],'#814947',.009);
        }else{
          poly(g,[[cx-.058,-.943],[cx+.047,-.948],[cx+.048,-.926],[cx-.047,-.923]],'#e4d1a6',ELF_INK,.008);
          ell(g,cx+.008,-.882,.041,.018,'#ad7464');
        }
      }else if(startled){
        // Existing panic pose; only its drawing layers are cached.
        g.beginPath();g.moveTo(cx-.048,-.931);g.quadraticCurveTo(cx+.013,-.950,cx+.055,-.923);
        g.quadraticCurveTo(cx+.064,-.873,cx-.041,-.886);g.closePath();
        g.fillStyle='#4d3530';g.fill();g.strokeStyle=ELF_INK;g.lineWidth=.012;g.stroke();
        poly(g,[[cx-.035,-.927],[cx+.026,-.934],[cx+.021,-.912],[cx-.032,-.909]],'#ddcaa6',ELF_INK,.008);
      }else if(fallen){
        line(g,[[cx-.055,-.915],[cx-.023,-.927],[cx+.013,-.904],[cx+.053,-.919]],ELF_INK,.017);
      }else{
        // Uneven grins, snaggle teeth, sleepy smirks and one broad cackle.
        // Corners rise rather than droop; never a factory-perfect smile.
        const w=Math.min(ex.mouth,col.jaw+.004),depth=ex.depth;
        const ly=ex.corners[0],ry=ex.corners[1];
        g.save();g.translate(cx,-.918);g.scale(ex.dir,1);
        if(depth<.015){
          g.beginPath();g.moveTo(-w,ly);g.quadraticCurveTo(-.024,.037,w,ry);
          g.strokeStyle='#482f27';g.lineWidth=.019;g.stroke();
          line(g,[[w-.006,ry-.006],[w+.009,ry+.010]],'#805747',.012);
        }else{
          g.beginPath();g.moveTo(-w,ly);g.quadraticCurveTo(-.018,.017,w,ry);
          g.quadraticCurveTo(w*.76,depth+.013,-w*.08,depth);
          g.quadraticCurveTo(-w*.76,depth*.94,-w,ly);g.closePath();
          g.fillStyle='#51362c';g.fill();g.strokeStyle=ELF_INK;g.lineWidth=.012;g.stroke();
          g.save();g.clip();
          if(ex.teeth==='band'||ex.teeth==='gap'||ex.teeth==='laugh'){
            g.beginPath();g.moveTo(-w*.96,ly-.014);g.quadraticCurveTo(-.018,.011,w*.96,ry-.014);
            g.lineTo(w*.90,ry+.022);g.quadraticCurveTo(.008,.032,-w*.89,ly+.021);g.closePath();
            g.fillStyle='#e2cda0';g.fill();g.strokeStyle='#725b46';g.lineWidth=.007;g.stroke();
            line(g,[[w*.19,-.005],[w*.17,.022]],'#7a634e',.008);
            if(ex.teeth==='gap')poly(g,[[-w*.33,.004],[-w*.12,.005],[-w*.14,.024],[-w*.33,.020]],'#51362c');
          }else if(ex.teeth==='one'){
            box(g,.004,-.009,.032,.031,'#e1ca9a','#725b46',.006,.007);
          }
          if(depth>.041)ell(g,w*.11,depth-.001,w*.44,.017,'#ac745b');
          g.restore();
          line(g,[[w-.005,ry-.005],[w+.010,ry+.007]],'#875b45',.010);
        }
        g.restore();
      }
      faces.set(key,c);return c;
    }

    function birdHand(g,col,extension) {
      // The middle digit is the single long, raised finger; index, ring
      // and little finger curl over the worn fingerless work glove.
      poly(g,[[-.062,.066],[.065,.059],[.072,-.006],[-.069,-.010]],col.scarf,ELF_INK,.013);
      box(g,-.077,-.056,.151,.116,'#78614a',ELF_INK,.033,.015);
      box(g,-.023,-.064-.173*extension,.046,.065+.173*extension,col.skin,ELF_INK,.022,.012);
      line(g,[[.004,-.073-.128*extension],[.004,-.070-.045*extension]],'#e0b68c',.009);
      ell(g,-.052,-.039,.029,.035,col.skin,ELF_INK,.010,-.18);
      ell(g,.048,-.037,.027,.033,col.skin,ELF_INK,.010,.15);
      ell(g,.079,-.022,.022,.026,col.skinShade,ELF_INK,.010,.20);
      ell(g,-.026,.010,.054,.027,col.skin,ELF_INK,.012,-.33);
      line(g,[[-.052,.039],[.038,.039]],'#b69b77',.010);
    }
    function rudePose(pin,state,moon,move) {
      if(!pin.standing||!pin.gesture||state.crudeness==='tame'||moon||move||
        pin.gag==='headless'||(pin.gag==='grabbed'&&state.pinsetter.liftY>.7))return null;
      const r=pin.gesture,age=r.total-r.ticks;
      return {...r,amount:state.reducedMotion?1:smooth(Math.min(age/9,r.ticks/12)),
        wag:state.reducedMotion?0:Math.sin(age*.25)*.075};
    }
    function arms(g,pin,tick,col,quiet,move=null,gesture=null) {
      // Same arm joints, timing and gag states as the foundation release.
      const excited = ['scream','grabbed','headless','dance','barf'].includes(pin.gag) || (!pin.standing && pin.fallAge<40);
      for (const side of [-1,1]) {
        let a = .14 + (quiet?0:Math.sin(tick*.053+pin.id*1.41+side)*.08);
        if (excited) a = 1.25 + Math.sin(tick*.18 + pin.id + side)*.52;
        if (pin.gag === 'sign' && side === 1) a = 1.2;
        if (!pin.standing && pin.fallAge > 40) a = .25;
        if(move)a=.25+move.flail*(.86+Math.sin(tick*.25+side*1.2)*.36);
        const rude=gesture&&(gesture.kind==='double-bird'||(gesture.kind==='bird'&&gesture.side===side));
        const q=rude?gesture.amount:0;
        const x = side*mix(.17+.21*Math.sin(a),.435,q), y = mix(-.72+.21*Math.cos(a),-.935,q);
        const joint=[side*mix(.235,.324,q),mix(-.68,-.675,q)];
        line(g,[[side*.16,-.73],joint,[x,y]],ELF_INK,.111);
        line(g,[[side*.16,-.73],joint,[x,y]],col.coat,.078);
        line(g,[[joint[0]-side*.023,joint[1]-.025],[joint[0]+side*.022,joint[1]+.015]],col.light,.014);
        if((pin.id+side+10)%3===0)stitches(g,joint[0],joint[1],.037,.031,'#be9e74');
        // Frayed cuff and fingerless work glove with a thumb, not a perfect bead.
        const dx=x-joint[0],dy=y-joint[1],r=Math.atan2(dy,dx)-Math.PI/2;
        g.save();g.translate(x,y);g.rotate(r);
        if(rude){
          // Rotate back to a front-facing hand so the raised middle finger
          // reads upright in the pin camera, not as another waving arm.
          g.rotate(-r+gesture.wag*side*q);g.scale(side,1);
          birdHand(g,col,q);g.restore();continue;
        }
        poly(g,[[-.047,-.060],[-.035,-.074],[.041,-.067],[.048,-.035],
          [.016,-.042],[-.011,-.029],[-.041,-.036]],col.scarf,ELF_INK,.012);
        ell(g,0,.006,.046,.054,'#77614c',ELF_INK,.014,.15);
        ell(g,side*.036,-.001,.021,.029,'#8b7053',ELF_INK,.011,-side*.35);
        line(g,[[-.021,.020],[.010,.028]],'#b69d76',.010);
        g.restore();
      }
    }
    function shadowAt(g,x,y,s,rx=.29,ry=.085,alpha=.24) {
      ell(g,x,y,s*rx,s*ry,`rgba(32,55,61,${alpha})`);
    }
    function moonPose(pin,state) {
      const seq=state.moonSequence;
      if(!seq||!pin.standing||pin.gag!=='moon')return null;
      const end=seq.turnIn+seq.hold,e=seq.elapsed;
      // A single half-turn in, sustained rear-facing pose, then half-turn
      // out. During the hold, cos(PI) stays -1: never flip back and forth.
      const turn=e<seq.turnIn?smooth(e/seq.turnIn):
        e<end?1:1-smooth((e-end)/seq.turnOut);
      const back=turn>=.5;
      const bend=back?(state.reducedMotion?1:smooth((turn-.5)*2)):0;
      const wiggle=seq.phase==='hold'&&!state.reducedMotion?
        Math.sin((e-seq.turnIn)*.23+pin.id*.64)*.044:0;
      return {
        back, bend, wiggle, covered:seq.covered,
        width:state.reducedMotion?1:Math.max(.44,Math.abs(Math.cos(turn*Math.PI)))
      };
    }

    function jawCarryPose(rest,carry) {
      const oldX=rest.x+Math.sin(rest.tilt)*carry.grip*rest.s;
      const oldY=rest.y-Math.cos(rest.tilt)*carry.grip*rest.s;
      const s=mix(rest.s,carry.s,carry.amount);
      const tilt=rest.tilt+Math.atan2(Math.sin(carry.tilt-rest.tilt),Math.cos(carry.tilt-rest.tilt))*carry.amount;
      const gripX=mix(oldX,carry.jawX,carry.attach),gripY=mix(oldY,carry.jawY,carry.attach);
      return {x:gripX-Math.sin(tilt)*carry.grip*s,y:gripY+Math.cos(tilt)*carry.grip*s,s,tilt};
    }
    function toy(g,pin,vp,state,carry=null) {
      if ((pin.cleared || pin.snatched) && !carry) return;
      const quiet = state.reducedMotion, tick = state.tick;
      const age = pin.fallAge || 0;
      const colIndex = pin.id % TOYS.length, col = TOYS[colIndex];
      const moon=moonPose(pin,state);
      const move=pin.standing&&!quiet&&!moon?pin.movePose:null;
      const gesture=rudePose(pin,state,moon,pin.movePose);
      const gross=pin.standing&&state.crudeness!=='tame'&&!moon?
        (gesture?.kind==='gas'||pin.gag==='fart'?'fart':pin.gag==='barf'?'barf':
          gesture?.kind==='belch'?'belch':gesture?.kind==='raspberry'?'raspberry':null):null;
      const lift = pin.standing && state.pinsetter.active ? state.pinsetter.liftY * .32 : 0;
      const dance = pin.standing && !move && !gesture && pin.gag === 'dance' ? Math.abs(Math.sin(tick*.14 + pin.id))*.13 : 0;
      const misfire = !move && gross==='fart' ? Math.abs(Math.sin(tick*.18 + pin.id))*.15 : 0;
      const bob = pin.standing && !quiet && !moon ? Math.sin(tick*.045 + pin.wobblePhase)*.014 + .014 : 0;
      const hop = quiet ? 0 : dance+misfire+bob+(move?.hop||0);
      let vx=pin.x, vz=pin.z, vy=pin.y;
      const tuck=pin.standing?0:state.pinsetter.active?1:smooth((age-28)/20);
      if(!pin.standing) {
        // Draw live carry at its physical position, so the next elf falls
        // where the moving one actually hits. Only tuck the resting pile
        // into the close-up as it settles or the sweep arrives.
        const spread=.68+(pin.id%4)*.16;
        const limit=lane.pitZ-spread;
        const sweeping=state.pinsetter.active&&state.pinsetter.sweepDrop>.92;
        const targetZ=sweeping?Math.max(Math.min(pin.z,limit),Math.min(pin.z,state.pinsetter.sweepZ+.32)):Math.min(pin.z,limit);
        vz=mix(pin.z,targetZ,tuck);
        vy=pin.y*.65;
      }
      // A resisted hit gets a short, damped wobble rather than a fall.
      // Keep the planted feet and their collision center in the same place.
      const rock=pin.standing&&!quiet&&!moon&&pin.rockTicks>0?
        Math.cos((24-pin.rockTicks)*.60)*pin.rockTilt*(pin.rockTicks/24):0;
      const sway = pin.standing ? (quiet?0:moon?moon.wiggle:Math.sin(tick*.058 + pin.wobblePhase)*.028+rock+(move?.lean||0)) : 0;
      const fallDir = pin.fallSide || Math.sign(pin.tilt || pin.vtilt) || 1;
      let tilt = pin.standing ? sway : fallDir * (Math.PI*.47 * smooth(age/22) + Math.sin(age*.33)*Math.exp(-age*.065)*.18);
      const p = projectToVP(vx,vy+lift+hop,vz,vp);
      const base = projectToVP(vx,0,vz,vp);
      if (tuck>0 && vp.mode==='pin') {
        // Keep the extended silhouette inside the close-up as it lays sideways.
        const length = 1.51*Math.abs(Math.sin(tilt))+.36*Math.abs(Math.cos(tilt));
        const left = (tilt<0?length:.40)*p.s, right = (tilt>0?length:.40)*p.s;
        const lo=vp.x+5+left, hi=vp.x+vp.w-5-right;
        if(lo<=hi) {
          const shift=(clamp(p.x,lo,hi)-p.x)*tuck;
          p.x+=shift; base.x+=shift;
        }
      }
      // Handoff starts at the very same projected resting pose in both
      // cameras, then moves this elf into the bear's jaws (no duplicate).
      if(carry){
        // Resolve the short rest-to-jaw alignment first, then keep the
        // actual point on the coat locked in the moving jaws as they lift.
        const next=jawCarryPose({...p,tilt},carry);
        p.x=next.x;p.y=next.y;p.s=next.s;tilt=next.tilt;
      }
      const margin=p.s*(carry?2:1);
      if (p.s < 4 || p.x < vp.x-margin || p.x > vp.x+vp.w+margin || p.y > vp.y+vp.h+p.s*1.5) return;
      if(!carry||carry.amount<1)shadowAt(g,base.x,base.y,base.s,pin.standing?.29:.55,pin.standing?.10:.08,
        clamp(.26-(vy+lift)*.095,.07,.26)*(carry?1-carry.amount:1));
      const compression = !quiet && !pin.standing && age<13 ? Math.sin(age/13*Math.PI)*.14 : 0;
      const back=!!(moon&&moon.back);
      g.save();g.translate(p.x,p.y);g.scale(p.s,p.s);g.rotate(tilt);
      g.scale((moon?moon.width:1)*(1+compression*.5),1-compression);
      if(back){
        // Bent-forward, cheeky pose with a very small hip wiggle.
        // Hold the feet fixed; the silhouette returns before the pinsetter.
        g.scale(1+moon.bend*.05,1-moon.bend*.15);
        g.drawImage(moonBody(colIndex,moon.covered),-.44,-1.37,.88,1.43);
      }else{
        arms(g,pin,tick,col,quiet,move,gesture);
        if(move)elfLegs(g,col,move);
        g.drawImage(toyBody(colIndex,false,!move),-.44,-1.37,.88,1.43);
        face(g,pin,tick,false,gesture);
      }
      // Restore a popped cap with a spring, rather than a missing character.
      const liftCap = pin.headLiftY ? pin.headLiftY * .21 : 0;
      if (liftCap > .02) {
        const pts = [[col.lean,-1.12]];
        for(let i=1;i<=8;i++)pts.push([col.lean+(i%2?-.06:.06),-1.12-liftCap*i/8]);
        line(g,pts,C.ink,.027);
        line(g,pts,C.gold,.014);
      }
      cap(g,col,pin.hatTilt*.45+(quiet?0:Math.sin(tick*.07+pin.id)*.025),liftCap);
      if (vp.mode==='pin' && p.s>=38 && !back) {
        poly(g,[[-.099,-.288],[.097,-.295],[.094,-.204],[-.094,-.211]],'#d3bf91',ELF_INK,.012);
        line(g,[[-.078,-.277],[-.067,-.220]],'#8d7859',.009);
        label(g,pin.id+1,.006,-.247,.068,ELF_INK,'center',900,.16);
      }
      if (pin.gag==='sign' && pin.standing && !gesture && vp.mode==='pin') {
        line(g,[[.28,-.71],[.42,-1.41]],C.ink,.026);
        poly(g,[[.42,-1.41],[.77,-1.34],[.65,-1.18],[.385,-1.23]],C.cream,C.ink,.015);
        label(g,'ROLL!',.567,-1.30,.073,C.wine,'center',900,.25);
      }
      if(gross){
        // Stylized, greenish stink clouds and burp rings rather than the
        // old identical pale spring puff. No physical movement or damage.
        const side=pin.x<-.02?-1:1,fromY=gross==='fart'?-.21:-.91;
        const num=gross==='fart'?5:gross==='barf'?4:3;
        for(let j=0;j<num;j++){
          const t=quiet?(.16+j*.14):((tick+j*9+pin.id*4)%45)/45;
          const x=side*((gross==='fart'?.28:.17)+t*(gross==='fart'?.52:.36));
          const y=fromY-t*(gross==='barf'?-.18:.24)+Math.sin(j*1.7)*.045;
          const r=(gross==='fart'?.055:.027)+t*(gross==='fart'?.068:.042);
          ell(g,x,y,r,r*.72,`rgba(160,168,84,${(1-t)*.72})`,
            `rgba(98,115,53,${(1-t)*.56})`,.01);
          if(gross==='fart'&&j%2===0)ell(g,x-r*.3,y-r*.4,r*.56,r*.45,`rgba(208,205,123,${(1-t)*.64})`);
        }
      }
      if (!pin.standing && !carry && age<66 && vp.mode==='pin') {
        for(let j=0;j<3;j++) {
          const a=tick*.14+j*TAU/3;
          star(g,Math.cos(a)*.37,-1.29+Math.sin(a)*.13,.053,C.gold,a);
        }
      }
      g.restore();
    }

    function aimGuide(g,vp,state) {
      if(!state.guide||state.guide.length<2||(vp.mode!=='alley'&&!vp.compact))return;
      // The phone's larger pin view also shows the terminal stretch of
      // the very same predicted shot, rather than a second targeting model.
      const path=vp.mode==='pin'?state.guide.filter(q=>q.z>=13.6):state.guide;
      if(path.length<2)return;
      // Dotted preview follows the same speed, hook & gutter rules as the ball.
      for(let i=0;i<path.length;i+=2) {
        const q=path[i], p=projectToVP(q.x,.04,q.z,vp);
        ell(g,p.x,p.y,clamp(p.s*.053,1.3,5),clamp(p.s*.037,1.2,4),q.inGutter?'#ad434b':'#fdf0c7',q.inGutter?'#ffe7b3':'#2d5558',Math.max(.75,p.s*.013));
      }
      const last=path[path.length-1], p=projectToVP(last.x,.035,last.z,vp);
      g.strokeStyle=last.inGutter?C.wine:C.spruce;g.lineWidth=1.7;
      g.beginPath();g.ellipse(p.x,p.y,Math.max(4,p.s*.18),Math.max(2.6,p.s*.08),0,0,TAU);g.stroke();
    }
    function trail(g,vp,state) {
      if (!state.ball.active || state.reducedMotion) return;
      const pts=state.ball.trail;
      for(let i=0;i<pts.length;i++) {
        if(vp.mode==='pin'&&pts[i].z<13.6)continue;
        const p=projectToVP(pts[i].x,.07,pts[i].z,vp);
        const k=(i+1)/Math.max(1,pts.length);
        ell(g,p.x,p.y,Math.max(1,p.s*.09*k),Math.max(.9,p.s*.040*k),`rgba(255,238,184,${k*.65})`);
      }
    }
    function rollingBall(g,vp,state) {
      const b=state.ball;
      if(!b.active || vp.mode==='pin'&&b.z<13.6)return;
      const p=projectToVP(b.x,b.inGutter?.17:b.y,b.z,vp);
      const ground=projectToVP(b.x,0,b.z,vp);
      const r=Math.max(2.6,p.s*.235);
      shadowAt(g,ground.x,ground.y-.022*p.s,p.s,.24,.080,.26);
      ballImage(g,p.x,p.y,r,b.rot);
    }

    function santaBodyPose(state,visualState) {
      const r=state.santaReaction;
      if(!r||r.mode!==state.crudeness||(!r.demo&&visualState<=states.POWER))return null;
      const q=state.reducedMotion?1:smooth(Math.min(r.elapsed/12,(r.total-r.elapsed)/18));
      const poses={
        frustrated:{elbow:[-.57,-1.01],hand:[-.27,-1.49],right:[.56,-.64],lean:-.085},
        retort:{elbow:[-.58,-.79],hand:[-.73,-1.11],right:[.59,-.82],lean:.055},
        cheer:{elbow:[-.59,-1.01],hand:[-.56,-1.36],right:[.65,-1.14],lean:-.035},
        moon:{elbow:[-.63,-.82],hand:[-.80,-1.01],right:[.79,-.99],lean:-.045},
        close:{elbow:[-.56,-.80],hand:[-.72,-.73],right:[.71,-.75],lean:.025}
      };
      const pose=poses[r.kind]||poses.close;
      const bounce=!state.reducedMotion&&r.kind==='cheer'?Math.abs(Math.sin(r.elapsed*.29))*.045*q:0;
      return {...pose,q,bounce,wag:state.reducedMotion?0:Math.sin(r.elapsed*.28)*.045*q};
    }
    function bowler(g,vp,state) {
      if(vp.mode!=='alley')return;
      const visualState=state.moonSequence&&state.moonSequence.fromState<=states.POWER?state.moonSequence.fromState:state.gameState;
      const releasing=visualState===states.THROWING;
      const released=visualState>=states.ROLLING && visualState<=states.SETTLING;
      const follow=released ? 1-smooth((state.releaseAge-12)/34) : 0;
      const phase=releasing?smooth(state.throwAnim/20):follow;
      const reaction=santaBodyPose(state,visualState);
      const p=projectToVP(state.santaX-.34-phase*.06,0,-.60,vp);
      const U=p.s;
      // Keep a full coat silhouette visible even at the edge of a narrow phone view.
      if (vp.w > U*1.24+6) p.x=clamp(p.x,vp.x+U*.62+3,vp.x+vp.w-U*.62-3);
      const lean=phase*.13+(reaction?reaction.lean*reaction.q:0);
      const moving=visualState===states.POSITION && state.holdDir!==0;
      const stride=moving?Math.sin(state.tick*.22)*.065:0;
      // Mink-shadow / coat and mitten pose. Seen from the back, toward the pins.
      shadowAt(g,p.x,p.y,U,.45,.12,.27);
      p.y-=U*(reaction?.bounce||0);
      g.save();g.translate(p.x,p.y);g.scale(U,U);g.rotate(lean);
      for(const side of [-1,1]) {
        box(g,side*.20-.10,-.42+stride*side,.20,.30,'#35424a',C.ink,.048,.024);
        box(g,side*.20-.15,-.19+stride*side,.30,.18,'#2d3942',C.ink,.065,.024);
        box(g,side*.20-.14,-.043+stride*side,.28,.035,'#ad8059',C.ink,.018,.019);
        line(g,[[side*.20-.07,-.118+stride*side],[side*.20+.065,-.118+stride*side]],'#6a8585',.017);
      }
      // Free arm, rounded overcoat, a contrasting scarf and fur lining.
      const leftElbow=reaction?[mix(-.54,reaction.elbow[0],reaction.q),mix(-.68,reaction.elbow[1],reaction.q)]:[-.54,-.68];
      const leftHand=reaction?[mix(-.45,reaction.hand[0],reaction.q),mix(-.49-phase*.09,reaction.hand[1],reaction.q)+reaction.wag]:[-.45,-.49-phase*.09];
      line(g,[[-.34,-.95],leftElbow,leftHand],C.ink,.175);
      line(g,[[-.34,-.95],leftElbow,leftHand],'#9c4550',.126);
      ell(g,leftHand[0],leftHand[1],.092,.083,'#ddc7a2',C.ink,.018);
      g.beginPath();g.moveTo(-.26,-1.18);g.bezierCurveTo(-.56,-1.17,-.52,-.50,-.45,-.35);
      g.quadraticCurveTo(0,-.24,.46,-.35);g.bezierCurveTo(.53,-.53,.52,-1.10,.27,-1.18);g.closePath();
      g.fillStyle=shade(g,-.45,-1.08,.48,-.36,[[0,'#c86c60'],[.34,'#af4e52'],[1,'#693646']]);
      g.fill();g.strokeStyle=C.ink;g.lineWidth=.025;g.stroke();
      box(g,-.433,-.411,.866,.11,'#eadcbf',C.ink,.047,.018);
      box(g,-.48,-.62,.95,.12,'#493a42',C.ink,.029,.018);
      box(g,.19,-.631,.18,.14,C.gold,C.ink,.016,.015);
      line(g,[[-.31,-1.074],[-.38,-.83]],'#f3b09b',.022);
      line(g,[[0,-.99],[0,-.64]],'#eaa08477',.020);
      // Sewn gold snowflake on the back.
      for(let j=0;j<6;j++) {
        const a=j*TAU/6;
        line(g,[[0,-.805],[Math.cos(a)*.101,-.805+Math.sin(a)*.101]],'#f6d58d',.018);
      }
      // Side-silhouette of face & warm cream fur/hat around the back.
      ell(g,0,-1.238,.291,.24,'#c98c68',C.ink,.023);
      box(g,-.282,-1.337,.564,.294,'#f2e6cd',C.ink,.116,.020);
      g.beginPath();g.moveTo(-.285,-1.317);g.quadraticCurveTo(-.36,-1.66,-.05,-1.71);
      g.quadraticCurveTo(.22,-1.75,.36,-1.53);g.lineTo(.32,-1.32);g.closePath();
      g.fillStyle='#a5454c';g.fill();g.strokeStyle=C.ink;g.lineWidth=.025;g.stroke();
      line(g,[[-.21,-1.44],[-.13,-1.59],[.02,-1.63]],'#df8b79',.021);
      box(g,-.301,-1.37,.607,.104,'#f5e7ca',C.ink,.041,.019);
      ell(g,.351,-1.55,.092,.09,'#f4e6cd',C.ink,.018);
      box(g,-.29,-1.142,.58,.14,'#d2a55d',C.ink,.043,.018);
      poly(g,[[.21,-1.06],[.39,-1.02],[.37,-.81],[.26,-.83]],'#e6bb73',C.ink,.018);
      g.restore();

      // Separate, screen-space arm: hand reaches the actual projected release point.
      const shoulder=[p.x+U*.39,p.y-U*.94];
      const release=projectToVP(state.santaX,.28,.5,vp);
      const wind=releasing?Math.sin(Math.min(1,state.throwAnim/20)*Math.PI):visualState===states.POWER?state.powerVal*.74:0;
      const gripX=p.x+U*(.57+.12*wind), gripY=p.y-U*(.53-.21*wind);
      const hand=releasing||released ? [
        mix(gripX,release.x,releasing?phase:follow),
        mix(gripY,release.y-U*.24*(released?smooth(state.releaseAge/7):0),releasing?phase:follow)
      ] : reaction&&visualState>states.POWER?[
        mix(gripX,p.x+U*reaction.right[0],reaction.q),
        mix(gripY,p.y+U*reaction.right[1],reaction.q)+reaction.wag*U
      ]:[gripX,gripY];
      const elbow=[mix(shoulder[0],hand[0],.52)+U*.073,mix(shoulder[1],hand[1],.52)+U*.037];
      line(g,[shoulder,elbow,hand],C.ink,Math.max(1.4,U*.163));
      line(g,[shoulder,elbow,hand],'#a64c52',Math.max(1,U*.121));
      ell(g,hand[0],hand[1],U*.092,U*.085,'#e5d1ad',C.ink,Math.max(.8,U*.015));
      if(visualState<=states.THROWING) {
        const r=mix(U*.165,release.s*.235,releasing?phase:0);
        ballImage(g,hand[0],hand[1],r,phase*.9);
      }
    }
    function santaSpeech(g,vp,state) {
      const r=state.santaReaction;
      if(vp.captionRail||vp.mode!=='alley'||!r||r.mode!==state.crudeness||vp.w<135||vp.h<80)return;
      const bw=Math.min(vp.w-16,350),avatar=clamp(bw*.15,34,49),size=clamp(bw*.040,10.5,14);
      const x=vp.x+(vp.w-bw)/2,tw=bw-avatar-32;
      g.font=`800 ${size}px "Trebuchet MS", Arial, sans-serif`;
      const lines=[''];
      for(const word of r.text.split(' ')){
        const i=lines.length-1,joined=(lines[i]+' '+word).trim();
        if(g.measureText(joined).width>tw&&lines[i]&&lines.length<3)lines.push(word);
        else lines[i]=joined;
      }
      const bh=Math.max(avatar+14,28+lines.length*(size+3));
      const offset=state.comedy.skyEvent?.type==='rudolph'?Math.min(82,Math.max(48,vp.h*.22)):Math.min(42,Math.max(28,vp.h*.12));
      const y=vp.y+offset;
      if(y+bh>vp.y+vp.h-3)return;
      const alpha=clamp(r.elapsed/7,0,1)*clamp((r.total-r.elapsed)/14,0,1);
      g.save();g.globalAlpha=alpha;
      box(g,x,y,bw,bh,'#16343be8','#e4ba7b',8,1.3);
      const cx=x+avatar*.5+7,cy=y+bh*.5,radius=avatar*.5;
      ell(g,cx,cy,radius+1,radius+1,'#c3a56d',null);
      g.save();g.beginPath();g.arc(cx,cy,radius-1,0,TAU);g.clip();
      ell(g,cx,cy,radius,radius,'#48625e');
      santaPortrait(g,cx,cy+radius*.05,radius*.97,r.kind);g.restore();
      const tx=x+avatar+16;
      label(g,'SANTA  /  SHIFT BOSS',tx,y+12,Math.max(8,size*.71),'#e5bd7c','left',900,tw);
      lines.forEach((s,i)=>label(g,s,tx,y+27+(size+3)*i,size,C.cream,'left',800,tw));
      g.restore();
    }

    // Shop-floor toys, not separate full-screen distractions; sorted by depth.
    function laneToy(g,event,vp,state) {
      if(vp.mode==='pin'&&event.z<13.1)return;
      const p=projectToVP(event.x,0,event.z,vp);
      const U=p.s*.73,t=event.t;
      const hopping=event.type!=='reindeer'&&!event.squished;
      const hop=hopping?Math.abs(Math.sin(t*.16))*U*.24:0;
      shadowAt(g,p.x,p.y,U,.53,.14,.22);
      g.save();g.translate(p.x,p.y-hop);g.scale(U,U);
      const dir=event.side ? -event.side : (event.dir||1);
      g.scale(dir,1);g.lineJoin='round';g.lineCap='round';
      if(event.type==='reindeer') {
        const tip=event.knockedOut?smooth(t/18)*Math.PI*.44:Math.sin(t*.045)*.025;
        g.rotate(tip);
        // Articulated wooden deer with rocking base.
        for(const x of [-.23,.23]) {
          line(g,[[x,-.43],[x+.03,-.16]],C.ink,.105);
          line(g,[[x,-.43],[x+.03,-.16]],'#bb8b62',.072);
        }
        g.beginPath();g.moveTo(-.48,-.14);g.quadraticCurveTo(0,.11,.48,-.14);g.strokeStyle=C.ink;g.lineWidth=.09;g.stroke();
        g.strokeStyle=C.gold;g.lineWidth=.053;g.stroke();
        box(g,-.37,-.72,.73,.34,'#aa7958',C.ink,.15,.024);
        ell(g,-.39,-.61,.11,.09,'#e5cfa2',C.ink,.018);
        box(g,.20,-.92,.32,.48,'#b68b62',C.ink,.12,.024);
        ell(g,.39,-.90,.20,.137,'#d0a476',C.ink,.023);
        ell(g,.52,-.89,.064,.049,'#513943');
        ell(g,.41,-.95,.039,.044,C.ink);
        line(g,[[.24,-1.03],[.118,-1.27],[.18,-1.38]],C.ink,.04);
        line(g,[[.35,-1.03],[.465,-1.27],[.41,-1.36]],C.ink,.04);
        line(g,[[.12,-1.22],[.27,-1.25]],C.ink,.036);
        box(g,.15,-.74,.41,.079,C.red,C.ink,.028,.014);
        ell(g,.36,-.70,.06,.06,C.gold,C.ink,.014);
        if(event.pooped&&!event.knockedOut&&event.t<165){
          for(let j=0;j<3;j++){
            const q=clamp((event.t-110-j*5)/40,0,1);
            if(q>0&&q<1)ell(g,-.49-q*.23,-.20-q*.17,.07*(1-q)+.022,.062*(1-q)+.01,`rgba(250,232,190,${1-q})`);
          }
        }
        if(event.knockedOut)for(let i=0;i<3;i++)star(g,.40+Math.cos(t*.22+i*2.1)*.24,-1.20+Math.sin(t*.22+i*2.1)*.11,.055,C.gold);
      } else if(event.type==='rabbit') {
        ell(g,-.06,-.26,.35,.25,'#f4e7c9',C.ink,.026);
        ell(g,.26,-.43,.19,.18,'#f2e4c8',C.ink,.025);
        for(let i=0;i<2;i++){
          ell(g,.14+i*.14,-.68,.066,.235,'#f4e7c9',C.ink,.025,-.18+i*.18);
          ell(g,.14+i*.14,-.68,.030,.161,'#dda88f',null,.02,-.18+i*.18);
        }
        ell(g,-.35,-.34,.11,.105,C.cream,C.ink,.018);
        ell(g,.31,-.48,.038,.043,C.ink);
        box(g,-.32,-.14,.63,.13,'#7b5750',C.ink,.06,.020);
        for(const x of [-.19,.18])ell(g,x,-.07,.074,.074,C.gold,C.ink,.022);
      } else {
        // A green, wind-up spring hopper with a compressed recovery pose.
        const squash=event.squished ? mix(.35,1,smooth(t/63)) : .84+Math.sin(t*.19)*.11;
        g.scale(1+(1-squash)*.36,squash);
        const pts=[[0,-.03]];
        for(let j=1;j<=7;j++)pts.push([j%2?-.18:.18,-.04-j*.049]);
        line(g,pts,C.ink,.047);line(g,pts,C.gold,.023);
        box(g,-.30,-.67,.60,.41,'#69a37f',C.ink,.175,.026);
        for(const x of [-.16,.16]){
          ell(g,x,-.62,.103,.112,C.cream,C.ink,.022);
          ell(g,x+.01,-.61,.042,.051,C.ink);
        }
        box(g,-.11,-.47,.22,.055,'#2c6257',C.ink,.021,.012);
        box(g,-.27,-.10,.54,.10,'#9c654a',C.ink,.033,.018);
        if(event.squished)star(g,.30,-.75,.12,C.gold,t*.12);
      }
      g.restore();
    }
    function polarBearPose(b,state) {
      const quiet=state.reducedMotion,walking=b.phase!=='lift';
      const travel=b.phase==='approach'?clamp(b.elapsed/b.approach,0,1):
        b.phase==='exit'?clamp((b.elapsed-b.approach-b.lift)/b.exit,0,1):0;
      const pace=walking&&!quiet?Math.pow(Math.max(0,Math.sin(travel*Math.PI)),.6):0;
      const gait=Math.abs(b.x-b.entryX)*TAU/.94;
      const reach=b.phase==='approach'?smooth((b.elapsed-b.approach+13)/13):
        b.phase==='lift'?1-b.liftProgress:0;
      const backBob=quiet?0:Math.sin(gait*2)*.022*pace;
      const headX=.76+.04*reach,headY=-.80+.43*reach+backBob;
      const pitch=.43*reach+(quiet?0:Math.sin(gait)*.025*pace);
      const gap=b.grabbed?.115+.065*(1-b.liftProgress):.012+.16*reach;
      // This point is shared by the actual mouth art and the carried elf.
      // The target is the coat/scruff between the upper and lower jaws.
      const gx=.34,gy=.088+gap*.43;
      return {quiet,gait,pace,reach,backBob,headX,headY,pitch,gap,
        biteX:headX+gx*Math.cos(pitch)-gy*Math.sin(pitch),
        biteY:headY+gx*Math.sin(pitch)+gy*Math.cos(pitch)};
    }
    function bearCargoPose(b,p,pose) {
      const U=p.s*1.01;
      return {
        amount:b.liftProgress,attach:smooth((b.elapsed-b.approach)/8),
        jawX:p.x+b.dir*U*pose.biteX,jawY:p.y+U*pose.biteY,
        grip:.64,s:p.s*.98,
        tilt:b.dir*(Math.PI*.51)+(pose.quiet?0:Math.sin(pose.gait)*.085*pose.pace)
      };
    }
    function bearLeg(g,hip,phase,far,pose) {
      const fur=far?'#aabcb7':'#e4e5d5';
      const wave=pose.gait+phase,step=Math.sin(wave)*.205*pose.pace;
      const raised=Math.max(0,Math.cos(wave))*.095*pose.pace;
      const fore=hip>0,bend=fore?-.075:.13;
      const footX=hip+step+(far?-.055:.025),footY=-.063-raised;
      const hipY=(fore?-.635:-.545)+pose.backBob+(fore?pose.reach*.07:0);
      const knee=[hip+bend+step*.47,-.29-raised*.55+(fore?pose.reach*.045:0)];
      line(g,[[hip,hipY],knee,[footX,footY-.04]],C.ink,fore?.235:.266);
      line(g,[[hip,hipY],knee,[footX,footY-.04]],fur,fore?.190:.220);
      ell(g,footX+.061,footY,.164,.083,far?'#9eb2ac':'#d6dcd0',C.ink,.021);
      if(!far){
        for(let i=0;i<3;i++)line(g,[[footX+.105+i*.027,footY-.020],[footX+.120+i*.027,footY+.031]],'#69827e',.010);
        line(g,[[knee[0]-.025,knee[1]-.105],[knee[0]-.015,knee[1]-.040]],'#a5b6aa',.014);
      }
    }
    function bearLowerJaw(g,pose,foreground=false) {
      const gap=pose.gap;
      g.beginPath();g.moveTo(-.071,.090);
      g.quadraticCurveTo(.118,.175+gap,.355,.160+gap);
      g.quadraticCurveTo(.496,.142+gap,.497,.092+gap);
      g.quadraticCurveTo(.398,.101+gap,.299,.098+gap);
      g.quadraticCurveTo(.111,.089+gap,-.013,.068);g.closePath();
      g.fillStyle=foreground?'#d6dacc':'#b6c5bd';
      g.fill();g.strokeStyle=C.ink;g.lineWidth=.022;g.stroke();
      // A closure crease and one blunt little teeth shape read as a grip
      // on the fabric, not as an injury or a second object in its mouth.
      if(gap>.085)poly(g,[[.276,.119+gap],[.316,.116+gap],[.297,.077+gap]],'#f5ebd3',C.ink,.009);
    }
    function bearUpperMuzzle(g,pose) {
      g.beginPath();g.moveTo(-.005,-.165);
      g.quadraticCurveTo(.083,-.183,.158,-.142);
      g.quadraticCurveTo(.321,-.121,.502,-.058);
      g.quadraticCurveTo(.563,-.032,.535,.041);
      g.quadraticCurveTo(.492,.093,.377,.098);
      g.quadraticCurveTo(.200,.119,.072,.084);
      g.quadraticCurveTo(-.030,.048,-.045,-.041);g.closePath();
      g.fillStyle=shade(g,.14,-.15,.36,.10,[[0,'#f4eedc'],[.68,'#e5e6d6'],[1,'#cdd8cc']]);
      g.fill();g.strokeStyle=C.ink;g.lineWidth=.024;g.stroke();
      ell(g,.508,-.018,.087,.060,'#2b4146',C.ink,.014,.14);
      ell(g,.485,-.041,.022,.013,'#a3b4ac',null);
      line(g,[[.478,.063],[.400,.078],[.299,.079]],'#435955',.018);
      if(pose.gap>.085)poly(g,[[.368,.078],[.411,.085],[.384,.126]],'#fbefd7',C.ink,.009);
      for(const [x,y] of [[.255,.030],[.299,.040],[.337,.026]])ell(g,x,y,.008,.007,'#8b9c94');
    }
    function bearRescue(g,b,vp,state) {
      const p=projectToVP(b.x,0,b.z,vp),U=p.s*1.01;
      if(p.x<vp.x-U*3||p.x>vp.x+vp.w+U*3)return;
      const pose=polarBearPose(b,state);
      const {backBob,reach,headX,headY,pitch}=pose;
      const alpha=clamp(b.elapsed/6,0,1)*clamp((b.total-b.elapsed)/8,0,1);
      g.save();g.globalAlpha=alpha;
      shadowAt(g,p.x,p.y,U,1.02,.15,.27);
      g.save();g.translate(p.x,p.y);g.scale(U*b.dir,U);
      // Original long-bodied polar bear silhouette, with all four paws
      // walking. Two far legs are layered behind the torso.
      bearLeg(g,-.62,0,true,pose);
      bearLeg(g,.48,Math.PI*.50,true,pose);
      g.save();g.translate(0,backBob);
      ell(g,-.876,-.623,.145,.095,'#c4d3c9',C.ink,.022,.23);
      g.beginPath();g.moveTo(-.868,-.454);
      g.bezierCurveTo(-1.02,-.61,-.87,-.877,-.600,-.932);
      g.bezierCurveTo(-.324,-1.00,.126,-.957,.319,-1.019);
      g.bezierCurveTo(.574,-1.058,.729,-.872,.710,-.632);
      g.quadraticCurveTo(.729,-.481,.496,-.360);
      g.quadraticCurveTo(.196,-.295,-.089,-.382);
      g.quadraticCurveTo(-.472,-.337,-.636,-.383);
      g.quadraticCurveTo(-.803,-.364,-.868,-.454);g.closePath();
      g.fillStyle=shade(g,-.12,-1.05,-.10,-.29,[[0,'#faf1dc'],[.40,'#e2e4d4'],[1,'#a8bdb3']]);
      g.fill();g.strokeStyle=C.ink;g.lineWidth=.029;g.stroke();
      ell(g,-.36,-.600,.39,.218,'#e7e9d862',null,1,.04);
      // Tufts and uneven fur strokes give the animal a weathered hand-drawn
      // look in the same muted palette as its ragged prey.
      for(const [x,y,l] of [[-.77,-.73,.06],[-.65,-.82,.08],[-.43,-.84,.065],[-.24,-.75,.09],
        [.02,-.79,.075],[.28,-.86,.06],[.50,-.74,.065],[-.51,-.43,.05],[-.07,-.43,.06],[.32,-.43,.07]]){
        line(g,[[x,y],[x-l*.38,y+.025],[x+l*.12,y+.047]],'#839f9669',.014);
      }
      g.restore();
      // Flexible neck joins shoulder to the bowed head as it reaches down.
      g.beginPath();g.moveTo(.279,-.941+backBob);
      g.quadraticCurveTo(headX-.33,headY-.305,headX-.083,headY-.193);
      g.quadraticCurveTo(headX+.085,headY+.039,headX+.01,headY+.210);
      g.quadraticCurveTo(.565,-.402+reach*.11,.395,-.455+backBob);
      g.quadraticCurveTo(.225,-.646,.279,-.941+backBob);g.closePath();
      g.fillStyle=shade(g,.33,-.95,.64,-.39,[[0,'#ede8d5'],[1,'#b9c9be']]);
      g.fill();
      // Outline the outer neck, not a collar-like seam across its shoulder.
      g.beginPath();g.moveTo(.279,-.941+backBob);
      g.quadraticCurveTo(headX-.33,headY-.305,headX-.083,headY-.193);
      g.moveTo(headX+.01,headY+.210);
      g.quadraticCurveTo(.565,-.402+reach*.11,.395,-.455+backBob);
      g.strokeStyle=C.ink;g.lineWidth=.023;g.stroke();
      bearLeg(g,-.56,Math.PI,false,pose);
      bearLeg(g,.55,Math.PI*1.50,false,pose);

      g.save();g.translate(headX,headY);g.rotate(pitch);
      // Small ears, a long sloping skull, and a dark open mouth.
      ell(g,-.206,-.219,.102,.112,'#dadfd0',C.ink,.020,-.22);
      ell(g,-.206,-.211,.053,.060,'#a8b6aa');
      ell(g,-.080,-.221,.112,.117,'#eee9d7',C.ink,.023,.12);
      ell(g,-.077,-.213,.057,.066,'#bec7ba');
      g.beginPath();g.moveTo(-.306,-.063);
      g.quadraticCurveTo(-.322,-.235,-.145,-.240);
      g.quadraticCurveTo(.055,-.257,.185,-.145);
      g.quadraticCurveTo(.264,-.055,.115,.131);
      g.quadraticCurveTo(-.079,.245,-.245,.145);
      g.quadraticCurveTo(-.333,.079,-.306,-.063);g.closePath();
      g.fillStyle=shade(g,-.17,-.24,.10,.15,[[0,'#f3edd9'],[1,'#c4d2c7']]);
      g.fill();g.strokeStyle=C.ink;g.lineWidth=.026;g.stroke();
      poly(g,[[-.239,.087],[-.310,.143],[-.218,.141],[-.263,.191],[-.124,.156]],'#d4dfd3',C.ink,.015);
      ell(g,.092,-.107,.036,.043,C.ink,null);
      ell(g,.101,-.121,.011,.013,'#e9edda');
      line(g,[[.041,-.164],[.097,-.174],[.144,-.147]],'#697f76',.018);
      poly(g,[[-.046,.047],[.425,.044],[.489,.117+pose.gap],[.283,.171+pose.gap],[-.067,.124]],
        '#45534b',C.ink,.016);
      bearLowerJaw(g,pose,false);
      g.restore();g.restore();

      const victim=state.pins.find(pin=>pin.id===b.targetPinId);
      if(b.grabbed&&victim){
        // A real bite anchor: hold the torso of the same fallen elf in
        // the bear's mouth. Its head and boots hang on either side of the
        // jaws, and sway gently with the quadruped's gait.
        toy(g,victim,vp,state,bearCargoPose(b,p,pose));
      }

      // Paint the near jaws OVER the carried coat so the bear visibly has
      // it between its teeth. The paws are all on the ground, never holding it.
      g.save();g.translate(p.x,p.y);g.scale(U*b.dir,U);
      g.translate(headX,headY);g.rotate(pitch);
      bearLowerJaw(g,pose,true);
      bearUpperMuzzle(g,pose);
      g.restore();g.restore();
    }

    function skyToy(g,vp,state) {
      const e=state.comedy.skyEvent;
      if(vp.mode!=='alley'||!e||state.reducedMotion)return;
      const x=vp.x+e.x*vp.w,y=vp.y+e.y*vp.h+Math.sin(e.t*.09)*3;
      const u=clamp(Math.min(vp.w,vp.h)*.065,11,29);
      g.save();g.translate(x,y);g.scale(u,u);g.lineCap='round';g.lineJoin='round';
      if(e.type==='rudolph') {
        // Original flying reindeer silhouette, towing a painted parody ad.
        const stride=Math.sin(e.t*.22)*.15;
        ell(g,-.66,-.075,.15,.11,'#ae7954',C.ink,.032,-.4);
        for(const k of [-1,1]){
          line(g,[[k*.36,.12],[k*.42+stride*(k>0?1:-1),.30],[k*.65+stride,.40]],C.ink,.095);
          line(g,[[k*.36,.12],[k*.42+stride*(k>0?1:-1),.30],[k*.65+stride,.40]],'#b68157',.060);
          ell(g,k*.65+stride,.40,.08,.041,'#3c4540',C.ink,.021);
        }
        ell(g,-.13,-.05,.61,.27,'#b17a54',C.ink,.041,-.10);
        ell(g,-.19,.025,.43,.17,'#d0aa75',null);
        ell(g,.29,-.22,.23,.36,'#ae7954',C.ink,.035,-.51);
        ell(g,.52,-.38,.26,.21,'#c69a6a',C.ink,.033,.16);
        ell(g,.71,-.30,.19,.13,'#d8b988',C.ink,.029,.08);
        poly(g,[[.35,-.48],[.17,-.70],[.43,-.59]],'#ba9264',C.ink,.029);
        for(const k of [-1,1]){
          const ax=.40+k*.095;
          line(g,[[ax,-.54],[ax-.10,-.75],[ax-.15,-.98]],'#e7d1a0',.043);
          line(g,[[ax-.10,-.75],[ax-.26,-.84]],'#e7d1a0',.042);
          line(g,[[ax-.15,-.91],[ax-.04,-1.02]],'#e7d1a0',.042);
        }
        ell(g,.56,-.405,.034,.046,C.ink);
        ell(g,.875,-.295,.125,.125,'#e77a5866');
        ell(g,.866,-.303,.075,.075,'#e85b52',C.ink,.024);
        ell(g,.841,-.329,.025,.021,'#ffcd88');
        line(g,[[.14,-.31],[.33,.08]],'#913e46',.095);
        ell(g,.34,.085,.075,.069,'#e8bc70',C.ink,.024);
        g.restore();
        const catalogue=root.NorthPoleLodge,ad=e.sponsor&&(!catalogue||catalogue.allowed(e.sponsor,state.crudeness))?
          e.sponsor:catalogue?.at(0,'tame');
        const bw=Math.min(189,vp.w*.51),bh=clamp(u*1.04,24,32),right=x-u*.90-6,left=right-bw,top=y-bh*.5+3;
        line(g,[[x-u*.62,y+u*.085],[right,top+bh*.5]],'#d9c69b',1.4);
        poly(g,[[left,top],[right,top+1],[right,top+bh],[left,top+bh-1],[left+5,top+bh*.50]],
          ad?.accent||'#ead7ac',C.ink,1.25);
        label(g,ad?.banner||e.banner||'WINTER ARCADE',left+bw*.51,top+bh*.37,clamp(bw*.064,8,12),C.ink,'center',900,bw-13);
        label(g,ad?.short||'LANTERN LODGE',left+bw*.51,top+bh*.73,clamp(bw*.044,6,9),'#68453d','center',800,bw-14);
        return;
      } else if(e.type==='sleigh' || e.type==='toboggan') {
        const crash=e.type==='toboggan'&&e.crashed;
        if(crash) {
          ell(g,0,.10,.75,.28,'#e6ead5',C.ink,.04);
          for(let j=0;j<3;j++)star(g,Math.cos(e.crashT*.09+j*2.1)*.52,-.48+Math.sin(e.crashT*.09+j*2.1)*.25,.13,C.gold);
        } else {
          g.rotate(Math.sin(e.t*.09)*.08);
          box(g,-.71,-.09,1.4,.28,'#a95352',C.ink,.08,.04);
          line(g,[[-.84,.25],[-.57,.35],[.78,.35],[.92,.19]],'#e7be78',.11);
          for(let i=0;i<3;i++) {
            box(g,-.61+i*.40,-.46-(i%2)*.13,.37,.40,['#578a79','#e2ac68','#6c94a5'][i],C.ink,.03,.035);
            line(g,[[-.425+i*.40,-.46-(i%2)*.13],[-.425+i*.40,-.06-(i%2)*.13]],C.cream,.052);
          }
        }
      } else {
        ell(g,0,.18,.63,.51,'#e6e6d5',C.ink,.043);
        ell(g,0,-.21,.42,.34,C.cream,C.ink,.042);
        ell(g,-.12,-.255,.045,.065,C.ink);ell(g,.12,-.255,.045,.065,C.ink);
        box(g,-.42,.015,.84,.16,'#a74d52',C.ink,.05,.035);
        ell(g,.54,-.12+Math.sin(e.t*.13)*.11,.15,.14,C.cream,C.ink,.035);
      }
      g.restore();
    }

    function machinery(g,vp,state) {
      const p=state.pinsetter;
      if(!p.active || (p.clawDrop<.02 && p.sweepDrop<.02 && p.liftY<.02))return;
      const isPin=vp.mode==='pin';
      if(p.clawDrop>.02 || p.liftY>.02) {
        for(const toyPin of state.pins) {
          if(toyPin.cleared||toyPin.snatched||!toyPin.standing)continue;
          const capY=1.42+(1-p.clawDrop)*.82+p.liftY*.32;
          const a=projectToVP(toyPin.x,3.1+p.liftY*.32,toyPin.z,vp);
          const b=projectToVP(toyPin.x,capY,toyPin.z,vp),u=b.s;
          const width=isPin?Math.max(1.3,u*.038):Math.max(.8,u*.048);
          line(g,[[a.x,Math.max(vp.y,a.y)],[b.x,b.y]],'#31575c',width*1.7);
          line(g,[[a.x-1,Math.max(vp.y,a.y)],[b.x-1,b.y]],'#dae6ce',Math.max(.75,width*.55));
          box(g,b.x-u*.14,b.y-u*.07,u*.28,u*.13,'#b4bb9d',C.ink,2,Math.max(.7,width*.5));
          const jaw=mix(.16,.093,p.clawDrop)*u;
          for(const sign of [-1,1])line(g,[[b.x+sign*jaw,b.y],[b.x+sign*jaw,b.y+u*.10],[b.x+sign*jaw*.61,b.y+u*.15]],C.ink,Math.max(1,u*.024));
        }
      }
      if(p.sweepDrop>.02) {
        const y=(1-p.sweepDrop)*2.2, z=p.sweepZ;
        const a=projectToVP(-lane.halfW-.14,y,z,vp), b=projectToVP(lane.halfW+.14,y,z,vp);
        const top=projectToVP(0,y+.39,z,vp);
        const h=Math.max(1,a.y-top.y);
        box(g,a.x,top.y,b.x-a.x,h,'#98464a',C.ink,Math.min(h*.18,4),1.5);
        g.save();g.beginPath();g.rect(a.x,top.y,b.x-a.x,h);g.clip();
        const stripe=Math.max(8,h*.72);
        for(let x=a.x-h;x<b.x+h;x+=stripe*2)poly(g,[[x,top.y+h],[x+stripe,top.y+h],[x+stripe+h*.55,top.y],[x+h*.55,top.y]],'#ddba81');
        g.restore();
        if(isPin&&h>13) {
          box(g,(a.x+b.x)*.5-45,top.y+h*.17,90,h*.66,'#17373d',null,3);
          label(g,'RACK SERVICE',(a.x+b.x)*.5,top.y+h*.51,clamp(h*.45,8,11),C.cream,'center',900,82);
        }
      }
    }
    function effects(g,vp,state) {
      if(!state.reducedMotion)for(const pt of state.particles) {
        if(vp.mode==='pin'&&pt.z<13.6)continue;
        if(pt.y<-.08)continue;
        const p=projectToVP(pt.x,pt.y,pt.z,vp);
        const size=clamp(p.s*.05,1.2,5.5)*clamp(pt.life/20,.2,1)*(pt.size/4);
        g.save();g.globalAlpha=clamp(pt.life/24,0,1);
        star(g,p.x,p.y,size,pt.color,state.tick*.08+pt.x);g.restore();
      }
      // Result plaques move only a little and remain inside their camera.
      for(const c of state.callouts.slice(-3)) {
        if(state.moonSequence&&!/GUTTER/.test(c.text))continue;
        if(vp.mode==='pin'&&c.z<13.6)continue;
        const p=projectToVP(c.x,c.y,c.z,vp);
        const result=/STRIKE|SPARE|TURKEY|GUTTER/.test(c.text);
        if(vp.captionRail)continue;
        if((result || /POCKET|HEAD ON|GLANCE|SMACK/.test(c.text)) && vp.mode==='alley')continue;
        g.save();g.globalAlpha=clamp(c.life/18,0,1);
        const size=clamp(Math.min(vp.w,vp.h)*.047,12,23);
        g.font=`900 ${size}px "Trebuchet MS",sans-serif`;
        const bw=Math.min(vp.w-14,g.measureText(c.text).width+22),bh=size+14;
        if(bw>0) {
          const x=clamp(p.x-bw/2,vp.x+7,vp.x+vp.w-bw-7);
          const y=result?vp.y+clamp(vp.h*.115,24,42):clamp(p.y-bh,vp.y+29,vp.y+vp.h-bh-6);
          box(g,x,y,bw,bh,'#1a3e43',result?C.gold:'#9dbfae',6,1.4);
          label(g,c.text,x+bw/2,y+bh/2,size,result?C.goldLight:c.color,'center',900,bw-10);
        }
        g.restore();
      }
    }
    function speech(g,vp,state) {
      if(vp.captionRail||vp.mode!=='pin'||state.moonSequence||!state.activeTaunt||state.callouts.some(c=>/STRIKE|SPARE|TURKEY|GUTTER/.test(c.text)))return;
      const a=state.activeTaunt, pin=state.pins.find(p=>p.id===a.pinId);
      if(a.crude&&state.crudeness==='tame')return;
      if(!pin||!pin.standing||pin.cleared||pin.snatched)return;
      if(vp.h<157)return;
      const p=projectToVP(pin.x,1.49+(state.pinsetter.active?state.pinsetter.liftY*.32:0),pin.z,vp);
      const size=clamp(vp.w*.029,10,13),maxW=Math.min(vp.w-22,260);
      g.font=`800 ${size}px "Trebuchet MS", Arial, sans-serif`;
      const words=String(a.text).split(' '),lines=[''];
      for(const word of words) {
        const j=lines.length-1, s=(lines[j]+' '+word).trim();
        if(g.measureText(s).width>maxW-18&&lines[j]&&lines.length<2)lines.push(word);
        else lines[j]=s;
      }
      const w=Math.min(maxW,Math.max(...lines.map(l=>g.measureText(l).width))+20);
      const h=lines.length*(size+3)+10;
      const x=clamp(p.x-w*.5,vp.x+8,vp.x+vp.w-w-8);
      const y=clamp(p.y-h-9,vp.y+31,vp.y+vp.h-h-10);
      g.save();g.globalAlpha=a.timer>0?1:clamp(a.fade/(a.fadeTotal||60),0,1);
      box(g,x,y,w,h,C.cream,C.ink,6,1.25);
      if(p.y>y+h+3)poly(g,[[clamp(p.x-4,x+6,x+w-12),y+h-1],[clamp(p.x+4,x+12,x+w-6),y+h-1],[clamp(p.x,x+6,x+w-6),y+h+6]],C.cream,C.ink,.9);
      lines.forEach((s,i)=>label(g,s,x+w*.5,y+5+(size+3)*(i+.5),size,C.ink,'center',800,w-14));
      g.restore();
    }
    function flakes(g,vp,state) {
      if(state.reducedMotion)return;
      const n=vp.h<260?14:27;
      for(let i=0;i<Math.min(n,state.snowFlakes.length);i++){
        const f=state.snowFlakes[i], x=vp.x+f.x*vp.w, y=vp.y+f.y*vp.h;
        ell(g,x,y,f.r*.56,f.r*.67,'#fff7ddaa');
      }
    }
    function mobileRail(g,rail,state) {
      const {x,y,w,h}=rail;
      if(w<35||h<18)return;
      g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
      box(g,x,y,w,h,shade(g,x,y,x,y+h,[[0,'#24454a'],[1,'#123139']]),null);
      line(g,[[x,y+.75],[x+w,y+.75]],'#d8b47c',1.5);
      line(g,[[x,y+h-.75],[x+w,y+h-.75]],'#73978a',1.5);
      const santa=state.santaReaction?.mode===state.crudeness?state.santaReaction:null;
      const a=state.activeTaunt,pin=a&&state.pins.find(p=>p.id===a.pinId&&p.standing&&!p.cleared&&!p.snatched);
      const elf=pin&&(!a.crude||state.crudeness!=='tame')?a:null;
      const result=[...state.callouts].reverse().find(c=>/STRIKE|SPARE|TURKEY|GUTTER|NO PINS/.test(c.text));
      const impact=state.callouts[state.callouts.length-1];
      const hint=state.gameState===states.POSITION?'Drag the lane to move Santa':
        state.gameState===states.AIM?'Set the hook · lock the aim':
        state.gameState===states.POWER?'Hit the gold power zone':
        state.gameState===states.BEAR_PICKUP?'Bear on cleanup duty':
        state.gameState===states.MOON_HOLD?'The crew has no shame':
        state.gameState===states.PINSETTER?'Rack service · stand by':
        state.gameState===states.GAMEOVER?'Match complete':'Watch the pin deck';
      const standing=state.pins.filter(p=>p.standing&&!p.snatched&&!p.cleared).length;
      const caption=santa?santa.text:elf?elf.text:null;
      const badge=caption?(santa?'SANTA':'ELF '+(pin.id+1)):result?'RESULT':impact?'LANE':'GUIDE';
      const pad=6,left=Math.min(w*.35,Math.max(70,w*.205)),right=w-left-pad*2;
      const size=clamp(h*.385,10,14),lineH=size+2;
      box(g,x+4,y+4,left-5,h-8,'#0e2d36','#75968a',4,.8);
      let badgeX=x+left*.5;
      if(santa&&h>=26&&left>=64){
        const r=Math.min((h-8)*.48,18),cx=x+r+8,cy=y+h/2;
        ell(g,cx,cy,r,r,'#c4a778',null);
        g.save();g.beginPath();g.arc(cx,cy,Math.max(1,r-1),0,TAU);g.clip();
        ell(g,cx,cy,r,r,'#45645d');
        santaPortrait(g,cx,cy+r*.05,r*.97,santa.kind);g.restore();
        badgeX=x+(left+r*2+7)/2;
        const badgeWidth=Math.max(10,left-2*r-13);
        label(g,'SANTA',badgeX,y+h*(result?.35:.5),clamp(h*.28,7.5,10),C.goldLight,'center',900,badgeWidth);
        if(result)label(g,result.text.replace(/!+/g,''),badgeX,y+h*.71,clamp(h*.25,7,10),C.cream,'center',800,badgeWidth);
      }else{
        const minor=caption&&result?result.text.replace(/!+/g,''):
          !caption&&!result&&!impact?(state.gameState<=states.POWER?'STEP '+(state.gameState+1)+'/3':standing+' LEFT'):null;
        label(g,badge,badgeX,y+h*(minor?.35:.5),clamp(h*.28,8,11),C.goldLight,'center',900,left-12);
        if(minor)label(g,minor,badgeX,y+h*.71,clamp(h*.26,7.5,10.5),C.cream,'center',800,left-12);
      }
      let words=String(caption||result?.text||impact?.text||hint).split(/\s+/),lines=[''];
      g.font=`800 ${size}px "Trebuchet MS", Arial, sans-serif`;
      for(const word of words){
        const i=lines.length-1,joined=(lines[i]+' '+word).trim();
        if(h>=26&&lines.length<2&&lines[i]&&g.measureText(joined).width>right)lines.push(word);
        else lines[i]=joined;
      }
      const col=caption?C.cream:result?C.goldLight:impact?impact.color||C.cream:'#b9d4c3';
      lines.forEach((lineText,i)=>label(g,lineText,x+left+pad,
        y+h*.5+(i-(lines.length-1)*.5)*lineH,size,col,'left',800,right));
      g.restore();
    }

    function overlay(g,vp,state) {
      if(vp.compact){
        const result=vp.mode==='pin'?[...state.callouts].reverse().find(c=>/STRIKE|SPARE|TURKEY|GUTTER|NO PINS/.test(c.text)):null;
        const name=result?result.text:vp.mode==='pin'?'PIN DECK':'LANE';
        const h=18,w=result?Math.max(64,Math.min(vp.w*.47,name.length*5.5+14)):vp.mode==='pin'?64:49;
        box(g,vp.x+5,vp.y+5,w,h,'#16353de8',result?'#dfb672':'#bfcaac',3,.8);
        label(g,name,vp.x+5+w/2,vp.y+5+h/2,9,result?C.goldLight:C.cream,'center',800,w-8);
        if(vp.mode==='pin'){
          const n=state.pins.filter(p=>p.standing&&!p.snatched&&!p.cleared).length;
          const cw=57;box(g,vp.x+vp.w-cw-5,vp.y+5,cw,h,'#16353de8','#dfc292',3,.8);
          label(g,n+' LEFT',vp.x+vp.w-cw*.5-5,vp.y+5+h*.5,9.5,C.goldLight,'center',900,cw-7);
        }else if(state.gameState===states.AIM||state.gameState===states.POWER){
          const cw=72;box(g,vp.x+vp.w-cw-5,vp.y+5,cw,h,'#16353de8','#dfc292',3,.8);
          label(g,'SHOT LINE',vp.x+vp.w-cw*.5-5,vp.y+5+h*.5,9,C.cream,'center',900,cw-8);
        }
        return;
      }
      const name=vp.mode==='pin'?'PIN DECK':'APPROACH';
      const size=vp.h<225?10:11;
      const w=name.length*size*.62+23;
      box(g,vp.x+8,vp.y+8,w,23,'#193940df','#c9c9a3',4,1);
      label(g,name,vp.x+16,vp.y+19.5,size,C.cream,'left',900,w-13);
      if(vp.mode==='pin') {
        const standing=state.pins.filter(p=>p.standing&&!p.snatched&&!p.cleared).length;
        const unit=clamp(vp.h*.028,4.9,8), bw=unit*7.6,bh=unit*5.7+15;
        const x=vp.x+vp.w-bw-7,y=vp.y+7;
        box(g,x,y,bw,bh,'#1c4145e9','#d8bb83',5,1);
        label(g,`${standing} / 10`,x+bw/2,y+9.5,9.5,C.cream,'center',900,bw-8);
        let i=0;
        for(let r=0;r<4;r++)for(let c=0;c<=r;c++){
          const pin=state.pins[i++], on=pin&&pin.standing&&!pin.cleared&&!pin.snatched;
          ell(g,x+bw*.5+(c-r*.5)*unit*1.60,y+bh-7-r*unit*1.18,unit*.46,unit*.39,on?'#f0c376':'#577771',on?'#f6e0ac':'#84a195',.75);
        }
      } else if (state.gameState===states.AIM||state.gameState===states.POWER) {
        const t=state.gameState===states.AIM?'EST. LINE':'SHOT LINE';
        const bw=t.length*6.8+16;
        box(g,vp.x+vp.w-bw-8,vp.y+8,bw,23,'#193940df','#bca57a',4,1);
        label(g,t,vp.x+vp.w-bw/2-8,vp.y+19.5,10,C.cream,'center',800,bw-10);
      }
    }

    function renderViewport(vp,layer,state) {
      ctx.save();
      ctx.beginPath();ctx.rect(vp.x,vp.y,vp.w,vp.h);ctx.clip();
      ctx.lineCap='round';ctx.lineJoin='round';
      ctx.drawImage(layer,vp.x,vp.y,vp.w,vp.h);
      skyToy(ctx,vp,state);
      // Camera shake is deterministic and dynamic-only; no clear gaps or HUD movement.
      ctx.save();
      if(!state.reducedMotion&&state.shakeTimer>0) {
        const decay=clamp(state.shakeTimer/14,0,1);
        ctx.translate(Math.sin(state.tick*2.3)*state.shakeAmp*.40*decay,Math.cos(state.tick*1.7)*state.shakeAmp*.25*decay);
      }
      aimGuide(ctx,vp,state); trail(ctx,vp,state);
      const entities=[];
      for(const p of state.pins)entities.push({z:p.z, paint:()=>toy(ctx,p,vp,state)});
      const d=state.comedy.laneEvent,b=state.comedy.bearEvent;
      if(d)entities.push({z:d.z,paint:()=>laneToy(ctx,d,vp,state)});
      const ballNear=vp.mode==='alley'&&state.ball.active&&state.ball.z<2.6;
      if(state.ball.active&&!ballNear)entities.push({z:state.ball.z,paint:()=>rollingBall(ctx,vp,state)});
      entities.sort((a,b)=>b.z-a.z);
      for(const e of entities)e.paint();
      // Keep the pickup readable above the settled pile; the carried elf
      // is absent from the deck list, but is painted once in the bear's jaws.
      if(b)bearRescue(ctx,b,vp,state);
      machinery(ctx,vp,state);
      if(vp.mode==='alley')bowler(ctx,vp,state);
      if(ballNear)rollingBall(ctx,vp,state);
      ctx.restore();
      speech(ctx,vp,state);effects(ctx,vp,state);santaSpeech(ctx,vp,state);flakes(ctx,vp,state);overlay(ctx,vp,state);
      ctx.restore();
    }
    function draw(state) {
      if(state.W<2||state.H<2)return;
      buildLayers(state);
      ctx.clearRect(0,0,state.W,state.H);
      renderViewport(state.vpAlley,layers[0],state);
      renderViewport(state.vpPin,layers[1],state);
      if(state.vpRail)mobileRail(ctx,state.vpRail,state);
      if(!state.vpRail||!state.isPortrait){
        ctx.strokeStyle='#213f43';ctx.lineWidth=state.vpRail?3:4;ctx.beginPath();
        if(state.isPortrait){ctx.moveTo(0,state.vpAlley.y);ctx.lineTo(state.W,state.vpAlley.y);}
        else{ctx.moveTo(state.vpPin.x,0);ctx.lineTo(state.vpPin.x,state.vpPin.h);}
        ctx.stroke();
      }
    }
    return {draw, invalidate(){cacheKey='';layers=[];}};
  }

  root.NorthPoleGraphics = Object.freeze({layout, projectToVP, createRenderer});
})(typeof window!=='undefined'?window:globalThis);
