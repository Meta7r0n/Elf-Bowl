/* North Pole Strike! — graphics pass 01
 * Original, procedural holiday lodge artwork. No downloaded game assets.
 * World-space sprites and camera projection live here, not in CSS or physics.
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
  const TOYS = [
    { coat: '#30766d', light: '#68a697', dark: '#20534f', scarf: '#e9b561', wood: '#f2c784' },
    { coat: '#aa4c54', light: '#d67a6e', dark: '#733847', scarf: '#e6cf8f', wood: '#dca976' },
    { coat: '#437b92', light: '#76aab3', dark: '#2e536c', scarf: '#eab466', wood: '#f3d09b' },
    { coat: '#b57b49', light: '#ddad70', dark: '#804b42', scarf: '#37786d', wood: '#c69063' }
  ];
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // Two distinct, readable camera views. The pin camera is a tilted tabletop:
  // more separation between rows, consistent silhouettes at all aspect ratios.
  function layout(width, height, lane) {
    const w = Math.max(1, width), h = Math.max(1, height);
    const portrait = h >= w * 0.86;
    let alley, pin;
    if (portrait) {
      const split = Math.round(h * 0.51);
      pin = { x: 0, y: 0, w, h: split };
      alley = { x: 0, y: split, w, h: h - split };
    } else {
      const split = Math.round(w * 0.55);
      alley = { x: 0, y: 0, w: split, h };
      pin = { x: split, y: 0, w: w - split, h };
    }
    pin.mode = 'pin'; pin.focusZ = lane.headPinZ;
    alley.mode = 'alley'; alley.focusZ = lane.headPinZ;
    return { portrait, alley, pin };
  }

  function projectToVP(x, y, z, vp, mode = vp.mode) {
    if (mode === 'pin') {
      const u = Math.min(vp.w / 4.55, vp.h / 4.28);
      const depth = z - (vp.focusZ || 17);
      const s = u * clamp(1 - depth * 0.085, 0.54, 1.4);
      return {
        x: vp.x + vp.w * 0.5 + (x + depth * 0.075) * s,
        y: vp.y + vp.h * 0.79 - depth * u * 0.74 - y * s,
        s
      };
    }
    const s = Math.min(vp.w * 0.97, vp.h * 0.90) / Math.max(0.45, z + 4.6);
    return { x: vp.x + vp.w * 0.5 + x * s, y: vp.y + vp.h * 0.16 + (3.3 - y) * s, s };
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
  function scenery(g, vp, lane) {
    const w = vp.w, h = vp.h;
    const isPin = vp.mode === 'pin';
    const horizon = isPin ? Math.max(h * .13, projectToVP(0,0,lane.pitZ,vp).y) : h * .22;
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

  function createRenderer(ctx, lane, states) {
    let cacheKey = '', layers = [];
    const bodies = new Map();
    let ballSprite = null;

    function makeSurface(w, h) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    }
    function buildLayers(state) {
      const key = [state.W, state.H, state.dpr, state.vpAlley.w,state.vpAlley.h,state.vpPin.w,state.vpPin.h].join(':');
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
    function toyBody(variant, back) {
      const key = variant + ':' + back;
      if (bodies.has(key)) return bodies.get(key);
      const color = TOYS[variant], U = 235;
      // Sprites use the same world-space anchor (the center between boots).
      const c = makeSurface(.88 * U, 1.43 * U);
      const g = c.getContext('2d');
      g.setTransform(U,0,0,U,.44*U,1.37*U);
      g.lineCap = 'round'; g.lineJoin = 'round';
      const ink = .017;
      // Carved wooden boots and jointed leggings.
      for (const k of [-1,1]) {
        box(g,k*.123-.062,-.27,.124,.22,color.dark,C.ink,.035,ink);
        box(g,k*.13-.092,-.136,.184,.12,'#354852',C.ink,.044,ink);
        line(g,[[k*.13-.050,-.109],[k*.13+.044,-.109]],'#a7bab0',.012);
        box(g,k*.13-.088,-.040,.176,.027,'#a97b56',C.ink,.010,.010);
      }
      // Rounded turned-wood body, painted workshop coat and tapered collar.
      g.beginPath(); g.moveTo(-.15,-.85);
      g.quadraticCurveTo(-.14,-.72,-.245,-.52);
      g.quadraticCurveTo(-.30,-.31,-.20,-.18);
      g.quadraticCurveTo(0,-.13,.20,-.18);
      g.quadraticCurveTo(.30,-.31,.245,-.52);
      g.quadraticCurveTo(.14,-.72,.15,-.85); g.closePath();
      g.fillStyle = shade(g,-.24,-.63,.26,-.36,[[0,color.light],[.28,color.coat],[1,color.dark]]);
      g.fill(); g.strokeStyle=C.ink; g.lineWidth=ink; g.stroke();
      line(g,[[-.156,-.77],[-.20,-.59],[-.235,-.45]],'#ffffff50',.017);
      // Collar, band and decorative linework.
      box(g,-.174,-.865,.348,.095,color.scarf,C.ink,.028,ink);
      box(g,-.235,-.36,.470,.064,color.dark,C.ink,.018,.010);
      if (back) {
        line(g,[[0,-.77],[0,-.37]],'#ffffff5e',.014);
        box(g,-.09,-.55,.18,.15,'#bb8c5c',C.ink,.04,ink);
      } else {
        line(g,[[0,-.744],[0,-.38]],'#ffffff5c',.012);
        for (let i = 0; i < 2; i++) ell(g,.035,-.67+i*.10,.020,.020,C.gold,C.ink,.010);
        box(g,-.17,-.53,.122,.094,color.scarf,C.ink,.021,.012);
        line(g,[[-.158,-.478],[-.060,-.478]],'#fff3cd',.012);
        box(g,-.058,-.379,.116,.095,C.gold,C.ink,.016,.012);
        box(g,-.030,-.353,.060,.044,color.dark,null,.009);
      }
      // Broad wooden head, spherical peg ears and painted grain.
      for (const k of [-1,1]) {
        ell(g,k*.185,-.995,.076,.052,color.wood,C.ink,ink,k*.20);
        ell(g,k*.199,-.998,.03,.025,'#b67b5c');
      }
      box(g,-.182,-1.175,.364,.338,color.wood,C.ink,.142,ink);
      g.beginPath(); g.moveTo(-.145,-1.13); g.quadraticCurveTo(-.192,-1.01,-.105,-.91);
      g.strokeStyle='#fff5d361'; g.lineWidth=.024; g.stroke();
      if (back) {
        box(g,-.170,-1.088,.340,.244,'#ab784e',null,.11);
        line(g,[[-.11,-1.055],[-.105,-.925]],'#d4a876',.016);
        line(g,[[.04,-1.06],[.055,-.93]],'#d4a876',.016);
      } else {
        ell(g,-.124,-.956,.033,.019,'#d68d75');
        ell(g,.124,-.956,.033,.019,'#d68d75');
        ell(g,0,-.982,.038,.025,'#cf9167',null);
      }
      bodies.set(key,c);
      return c;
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

    function cap(g, col, phase, raised) {
      const y = -1.15 - raised;
      g.save(); g.translate(0,y); g.rotate(phase);
      // Knitted pointed watch-cap: contrasting brim & small brass bell.
      g.beginPath(); g.moveTo(-.192,.045); g.quadraticCurveTo(-.20,-.15,-.073,-.24);
      g.quadraticCurveTo(.008,-.34,.18,-.29); g.quadraticCurveTo(.10,-.22,.17,-.09);
      g.lineTo(.196,.045); g.closePath(); g.fillStyle=col.coat; g.fill();
      g.strokeStyle=C.ink; g.lineWidth=.017; g.stroke();
      line(g,[[-.12,-.10],[-.08,-.22],[.027,-.27]],col.light,.022);
      box(g,-.204,-.014,.408,.079,col.scarf,C.ink,.027,.017);
      for (let i=0;i<5;i++) line(g,[[-.142+i*.071,.000],[-.142+i*.071,.05]],'#855e4d66',.012);
      ell(g,.18,-.293,.049,.049,C.gold,C.ink,.012);
      ell(g,.185,-.267,.015,.010,C.ink);
      g.restore();
    }
    function face(g,pin,tick,back) {
      if (back) {
        const twist = Math.sin(tick*.12 + pin.id)*.22;
        g.save(); g.translate(0,-.47); g.rotate(twist);
        line(g,[[0,-.15],[0,.14]],'#ab7548',.055);
        ell(g,-.107,0,.123,.081,'#ddbc78',C.ink,.017);
        ell(g,.107,0,.123,.081,'#ddbc78',C.ink,.017);
        ell(g,-.107,0,.058,.034,'#875f4b',C.ink,.012);
        ell(g,.107,0,.058,.034,'#875f4b',C.ink,.012);
        g.restore();
        return;
      }
      const startled = ['scream','grabbed','headless','barf'].includes(pin.gag) || (!pin.standing && pin.fallAge < 22);
      const blink = pin.standing && !startled && (tick + pin.id*37) % 263 < 7;
      for (const side of [-1,1]) {
        const x=side*.073;
        if (!pin.standing && pin.fallAge > 22) {
          line(g,[[x-.026,-1.052],[x+.026,-.998]],C.ink,.017);
          line(g,[[x+.026,-1.052],[x-.026,-.998]],C.ink,.017);
        } else if (blink) line(g,[[x-.025,-1.022],[x+.025,-1.022]],C.ink,.019);
        else {
          ell(g,x,-1.035,.033,startled?.052:.038,'#fef1d1',C.ink,.012);
          ell(g,x+side*.005,-1.031,.017,.025,'#293640');
          ell(g,x-.006,-1.047,.005,.008,'#ffefd1');
        }
        line(g,[[x-.030,-1.104+(startled?-.005:.012)],[x+.030,-1.106+(startled?-.005:.014)]],'#744f45',.014);
      }
      if (startled) ell(g,0,-.925,.044,.048,'#713847',C.ink,.010);
      else {
        g.beginPath(); g.moveTo(-.047,-.937); g.quadraticCurveTo(0,-.908,.047,-.937);
        g.strokeStyle=C.wine; g.lineWidth=.016; g.stroke();
      }
    }
    function arms(g,pin,tick,col,quiet) {
      const excited = ['scream','grabbed','headless','dance','bird','barf'].includes(pin.gag) || (!pin.standing && pin.fallAge<40);
      for (const side of [-1,1]) {
        let a = .14 + (quiet?0:Math.sin(tick*.053+pin.id*1.41+side)*.08);
        if (excited) a = 1.25 + Math.sin(tick*.18 + pin.id + side)*.52;
        if (pin.gag === 'sign' && side === 1) a = 1.2;
        if (!pin.standing && pin.fallAge > 40) a = .25;
        const x = side*(.17+.21*Math.sin(a)), y = -.72+.21*Math.cos(a);
        line(g,[[side*.16,-.73],[side*.235,-.68], [x,y]],C.ink,.111);
        line(g,[[side*.16,-.73],[side*.235,-.68], [x,y]],col.coat,.078);
        ell(g,x,y,.058,.064,col.scarf,C.ink,.015);
      }
    }
    function shadowAt(g,x,y,s,rx=.29,ry=.085,alpha=.24) {
      ell(g,x,y,s*rx,s*ry,`rgba(32,55,61,${alpha})`);
    }
    function toy(g,pin,vp,state) {
      if (pin.cleared || pin.snatched) return;
      const quiet = state.reducedMotion, tick = state.tick;
      const age = pin.fallAge || 0;
      const colIndex = pin.id % TOYS.length, col = TOYS[colIndex];
      const lift = pin.standing && state.pinsetter.active ? state.pinsetter.liftY * .32 : 0;
      const dance = pin.standing && pin.gag === 'dance' ? Math.abs(Math.sin(tick*.14 + pin.id))*.13 : 0;
      const misfire = pin.standing && pin.gag === 'fart' ? Math.abs(Math.sin(tick*.18 + pin.id))*.18 : 0;
      const bob = pin.standing && !quiet ? Math.sin(tick*.045 + pin.wobblePhase)*.014 + .014 : 0;
      const hop = quiet ? 0 : dance+misfire+bob;
      let vx=pin.x, vz=pin.z, vy=pin.y;
      if(!pin.standing) {
        // Physics keeps its original collision positions; visual easing prevents
        // a ten-pin hit from instantly piling every sprite behind the pin return.
        const spread=.68+(pin.id%4)*.16;
        const limit=lane.pitZ-spread;
        const sweeping=state.pinsetter.active&&state.pinsetter.sweepDrop>.92;
        const targetZ=sweeping?Math.max(Math.min(pin.z,limit),Math.min(pin.z,state.pinsetter.sweepZ+.32)):Math.min(pin.z,limit);
        vx=mix(pin.impactX??pin.x,pin.x,smooth(age/19));
        vz=mix(pin.impactZ??pin.z,targetZ,smooth(age/26));
        vy=pin.y*.65;
      }
      const sway = pin.standing ? (quiet?0:Math.sin(tick*.058 + pin.wobblePhase)*.028) : 0;
      const fallDir = pin.fallSide || Math.sign(pin.tilt || pin.vtilt) || 1;
      const tilt = pin.standing ? sway : fallDir * (Math.PI*.47 * smooth(age/22) + Math.sin(age*.33)*Math.exp(-age*.065)*.18);
      const p = projectToVP(vx,vy+lift+hop,vz,vp);
      const base = projectToVP(vx,0,vz,vp);
      if (!pin.standing && vp.mode==='pin') {
        // Keep the extended silhouette inside the close-up as it lays sideways.
        const length = 1.51*Math.abs(Math.sin(tilt))+.36*Math.abs(Math.cos(tilt));
        const left = (tilt<0?length:.40)*p.s, right = (tilt>0?length:.40)*p.s;
        const lo=vp.x+5+left, hi=vp.x+vp.w-5-right;
        if(lo<=hi) {
          const shift=clamp(p.x,lo,hi)-p.x;
          p.x+=shift; base.x+=shift;
        }
      }
      if (p.s < 4 || p.x < vp.x-p.s || p.x > vp.x+vp.w+p.s || p.y > vp.y+vp.h+p.s*1.5) return;
      shadowAt(g,base.x,base.y,p.s,pin.standing?.29:.55,pin.standing?.10:.08,clamp(.26-(vy+lift)*.095,.07,.26));
      const compression = !quiet && !pin.standing && age<13 ? Math.sin(age/13*Math.PI)*.14 : 0;
      const flipped = pin.standing && pin.gag === 'moon';
      const spin = flipped ? Math.cos(tick*.035 + pin.id*.19) : 1;
      const back = flipped && spin < 0;
      g.save(); g.translate(p.x,p.y); g.scale(p.s,p.s); g.rotate(tilt);
      g.scale((flipped?Math.max(.48, Math.abs(spin)):1)*(1+compression*.5),1-compression);
      arms(g,pin,tick,col,quiet);
      g.drawImage(toyBody(colIndex,back),-.44,-1.37,.88,1.43);
      face(g,pin,tick,back);
      // Restore a popped cap with a spring, rather than a missing character.
      const liftCap = pin.headLiftY ? pin.headLiftY * .21 : 0;
      if (liftCap > .02) {
        const pts = [[0,-1.12]];
        for(let i=1;i<=8;i++)pts.push([(i%2?-.06:.06),-1.12-liftCap*i/8]);
        line(g,pts,C.ink,.027);
        line(g,pts,C.gold,.014);
      }
      cap(g,col,pin.hatTilt*.45+(quiet?0:Math.sin(tick*.07+pin.id)*.025),liftCap);
      if (vp.mode==='pin' && p.s>=38 && !back) {
        box(g,-.098,-.29,.196,.088,C.cream,C.ink,.020,.010);
        label(g,pin.id+1,0,-.246,.068,C.ink,'center',900,.16);
      }
      if (pin.gag==='sign' && pin.standing && vp.mode==='pin') {
        line(g,[[.28,-.71],[.42,-1.41]],C.ink,.026);
        poly(g,[[.42,-1.41],[.77,-1.34],[.65,-1.18],[.385,-1.23]],C.cream,C.ink,.015);
        label(g,'ROLL!',.567,-1.30,.073,C.wine,'center',900,.25);
      }
      if ((pin.gag==='fart'||pin.gag==='barf') && pin.standing) {
        for(let j=0;j<3;j++) {
          const t = ((tick+j*12+pin.id*4)%36)/36;
          ell(g,(pin.gag==='fart'?-.30:.28)+(j-1)*.075,(pin.gag==='fart'?-.21:-.76)-t*.38,.085*(1-t)+.018,.063*(1-t)+.012,`rgba(244,224,180,${(1-t)*.85})`,null);
        }
      }
      if (!pin.standing && age<66 && vp.mode==='pin') {
        for(let j=0;j<3;j++) {
          const a=tick*.14+j*TAU/3;
          star(g,Math.cos(a)*.37,-1.29+Math.sin(a)*.13,.053,C.gold,a);
        }
      }
      g.restore();
    }

    function aimGuide(g,vp,state) {
      if (vp.mode!=='alley' || !state.guide || state.guide.length<2) return;
      const path=state.guide;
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

    function bowler(g,vp,state) {
      if(vp.mode!=='alley')return;
      const releasing=state.gameState===states.THROWING;
      const released=state.gameState>=states.ROLLING && state.gameState<=states.SETTLING;
      const follow=released ? 1-smooth((state.releaseAge-12)/34) : 0;
      const phase=releasing?smooth(state.throwAnim/20):follow;
      const p=projectToVP(state.santaX-.34-phase*.06,0,-.60,vp);
      const U=p.s;
      // Keep a full coat silhouette visible even at the edge of a narrow phone view.
      if (vp.w > U*1.24+6) p.x=clamp(p.x,vp.x+U*.62+3,vp.x+vp.w-U*.62-3);
      const lean=phase*.13;
      const moving=state.gameState===states.POSITION && state.holdDir!==0;
      const stride=moving?Math.sin(state.tick*.22)*.065:0;
      // Mink-shadow / coat and mitten pose. Seen from the back, toward the pins.
      shadowAt(g,p.x,p.y,U,.45,.12,.27);
      g.save();g.translate(p.x,p.y);g.scale(U,U);g.rotate(lean);
      for(const side of [-1,1]) {
        box(g,side*.20-.10,-.42+stride*side,.20,.30,'#35424a',C.ink,.048,.024);
        box(g,side*.20-.15,-.19+stride*side,.30,.18,'#2d3942',C.ink,.065,.024);
        box(g,side*.20-.14,-.043+stride*side,.28,.035,'#ad8059',C.ink,.018,.019);
        line(g,[[side*.20-.07,-.118+stride*side],[side*.20+.065,-.118+stride*side]],'#6a8585',.017);
      }
      // Free arm, rounded overcoat, a contrasting scarf and fur lining.
      line(g,[[-.34,-.95],[-.54,-.68],[-.45,-.49-phase*.09]],C.ink,.175);
      line(g,[[-.34,-.95],[-.54,-.68],[-.45,-.49-phase*.09]],'#9c4550',.126);
      ell(g,-.45,-.48-phase*.09,.092,.083,'#ddc7a2',C.ink,.018);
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
      const wind=releasing?Math.sin(Math.min(1,state.throwAnim/20)*Math.PI):state.gameState===states.POWER?state.powerVal*.74:0;
      const gripX=p.x+U*(.57+.12*wind), gripY=p.y-U*(.53-.21*wind);
      const hand=releasing||released ? [
        mix(gripX,release.x,releasing?phase:follow),
        mix(gripY,release.y-U*.24*(released?smooth(state.releaseAge/7):0),releasing?phase:follow)
      ] : [gripX,gripY];
      const elbow=[mix(shoulder[0],hand[0],.52)+U*.073,mix(shoulder[1],hand[1],.52)+U*.037];
      line(g,[shoulder,elbow,hand],C.ink,Math.max(1.4,U*.163));
      line(g,[shoulder,elbow,hand],'#a64c52',Math.max(1,U*.121));
      ell(g,hand[0],hand[1],U*.092,U*.085,'#e5d1ad',C.ink,Math.max(.8,U*.015));
      if(state.gameState<=states.THROWING) {
        const r=mix(U*.165,release.s*.235,releasing?phase:0);
        ballImage(g,hand[0],hand[1],r,phase*.9);
      }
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
    function bearCart(g,b,vp,state) {
      const p=projectToVP(b.x,0,b.z,vp), U=p.s*.84;
      if(p.x<vp.x-U ||p.x>vp.x+vp.w+U)return;
      shadowAt(g,p.x,p.y,U,.67,.14,.25);
      g.save();g.translate(p.x,p.y);g.scale(U,U);
      // A tiny toy service cart with a round, scarfed polar bear conductor.
      for(const x of [-.37,.39]){
        ell(g,x,-.09,.14,.14,'#354854',C.ink,.025);
        ell(g,x,-.09,.068,.068,C.gold,C.ink,.014);
        line(g,[[x+Math.cos(b.timer*.22)*.064,-.09+Math.sin(b.timer*.22)*.064],[x-Math.cos(b.timer*.22)*.064,-.09-Math.sin(b.timer*.22)*.064]],C.cream,.014);
      }
      box(g,-.59,-.36,1.19,.23,'#aa5550',C.ink,.047,.025);
      box(g,-.55,-.43,.56,.22,'#ba915d',C.ink,.03,.022);
      ell(g,.27,-.51,.28,.24,'#e3e7d8',C.ink,.025);
      ell(g,.30,-.79,.245,.208,'#f3e7c9',C.ink,.025);
      for(const x of [.126,.457])ell(g,x,-.947,.087,.088,'#e6dcc3',C.ink,.025);
      ell(g,.37,-.759,.135,.103,'#fff1d5',C.ink,.016);
      ell(g,.449,-.780,.049,.041,C.ink);
      ell(g,.328,-.85,.036,.040,C.ink);
      box(g,.03,-.68,.45,.10,'#367f79',C.ink,.032,.02);
      if(b.grabbed) {
        // Cargo is visibly a spare toy; not a copied character-in-mouth gag.
        g.save();g.translate(-.30,-.37);g.rotate(Math.sin(b.timer*.14)*.14);
        box(g,-.14,-.53,.28,.45,'#3b7f73',C.ink,.09,.020);
        ell(g,0,-.59,.16,.15,C.cream,C.ink,.020);
        g.translate(0,.39);g.scale(.86,.86);cap(g,TOYS[0],0,0);
        g.restore();
      }
      g.restore();
    }

    function skyToy(g,vp,state) {
      const e=state.comedy.skyEvent;
      if(vp.mode!=='alley'||!e||state.reducedMotion)return;
      const x=vp.x+e.x*vp.w,y=vp.y+e.y*vp.h+Math.sin(e.t*.09)*3;
      const u=clamp(Math.min(vp.w,vp.h)*.065,11,29);
      g.save();g.translate(x,y);g.scale(u,u);g.lineCap='round';g.lineJoin='round';
      if(e.type==='rudolph') {
        // Floating holiday postcard tied under a paper lantern.
        ell(g,0,-.12,.94,.43,'#d4a463',C.ink,.045);
        ell(g,-.17,-.18,.49,.43,'#dfbd82',null);
        line(g,[[-.31,.23],[-.18,.54],[.39,.54],[.54,.22]],'#e8ca91',.055);
        box(g,-.24,.48,.70,.27,'#843f48',C.ink,.07,.045);
        for(let i=0;i<3;i++)star(g,-.38+i*.36,-.11,.085,C.cream);
        g.restore();
        const text=String(e.banner||'WINTER ARCADE');
        const bw=Math.min(130, vp.w*.49);
        box(g,x-bw-u,y-12,bw,24,'#ead7ac',C.ink,4,1.5);
        label(g,text,x-bw*.5-u,y,9,C.wine,'center',900,bw-8);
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
        if(vp.mode==='pin'&&c.z<13.6)continue;
        const p=projectToVP(c.x,c.y,c.z,vp);
        const result=/STRIKE|SPARE|TURKEY|GUTTER/.test(c.text);
        if((result || /POCKET|SMACK|DELIVERY|BEAR CART/.test(c.text)) && vp.mode==='alley')continue;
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
      if(vp.mode!=='pin'||!state.activeTaunt||state.callouts.some(c=>/STRIKE|SPARE|TURKEY|GUTTER/.test(c.text)))return;
      const a=state.activeTaunt, pin=state.pins.find(p=>p.id===a.pinId);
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
      g.save();g.globalAlpha=a.timer>0?1:clamp(a.fade/60,0,1);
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
    function overlay(g,vp,state) {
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
      if(b)entities.push({z:b.z,paint:()=>bearCart(ctx,b,vp,state)});
      const ballNear=vp.mode==='alley'&&state.ball.active&&state.ball.z<2.6;
      if(state.ball.active&&!ballNear)entities.push({z:state.ball.z,paint:()=>rollingBall(ctx,vp,state)});
      entities.sort((a,b)=>b.z-a.z);
      for(const e of entities)e.paint();
      machinery(ctx,vp,state);
      if(vp.mode==='alley')bowler(ctx,vp,state);
      if(ballNear)rollingBall(ctx,vp,state);
      ctx.restore();
      speech(ctx,vp,state);effects(ctx,vp,state);flakes(ctx,vp,state);overlay(ctx,vp,state);
      ctx.restore();
    }
    function draw(state) {
      if(state.W<2||state.H<2)return;
      buildLayers(state);
      ctx.clearRect(0,0,state.W,state.H);
      renderViewport(state.vpAlley,layers[0],state);
      renderViewport(state.vpPin,layers[1],state);
      ctx.strokeStyle='#213f43';ctx.lineWidth=4;ctx.beginPath();
      if(state.isPortrait){ctx.moveTo(0,state.vpAlley.y);ctx.lineTo(state.W,state.vpAlley.y);}
      else{ctx.moveTo(state.vpPin.x,0);ctx.lineTo(state.vpPin.x,state.H);}
      ctx.stroke();
    }
    return {draw, invalidate(){cacheKey='';layers=[];}};
  }

  root.NorthPoleGraphics = Object.freeze({layout, projectToVP, createRenderer});
})(typeof window!=='undefined'?window:globalThis);
