(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { drawPage, artUrl, small, PHONE_DENSITY, cutPage, releasePage, phone } = isNode ? require('./artSet.js') : globalThis.WorldBelow.artSet;
  const { W, H, FLOOR, FIGHTER_SCALE, JUMP } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { CHARS, skinOf } = isNode ? require('../data/fighters.js') : globalThis.WorldBelow.fighters;
  const { MOVES } = isNode ? require('../data/moves.js') : globalThis.WorldBelow.moves;
  const { TEX } = isNode ? require('./textures.js') : globalThis.WorldBelow.textures;

  const POSES = {
    stand:      { lean: 6,   aF: [35, 125],   aB: [15, 115],   lF: [18, 2],    lB: [-14, -26] },
    crouch:     { lean: 16,  aF: [40, 130],   aB: [20, 120],   lF: [72, -12],  lB: [25, -72] },
    block:      { lean: -4,  aF: [70, 172],   aB: [60, 165],   lF: [18, 2],    lB: [-14, -26] },
    cblock:     { lean: 8,   aF: [70, 172],   aB: [60, 165],   lF: [72, -12],  lB: [25, -72] },
    punchHigh:  { lean: 12,  aF: [98, 98],    aB: [-10, 100],  lF: [25, 5],    lB: [-22, -30] },
    punchHigh2: { lean: 14,  aF: [-10, 100],  aB: [98, 98],    lF: [28, 6],    lB: [-22, -30] },
    punchLow:   { lean: 10,  aF: [72, 76],    aB: [0, 110],    lF: [25, 5],    lB: [-22, -30] },
    uppercut:   { lean: -8,  aF: [160, 176],  aB: [-20, 60],   lF: [8, 0],     lB: [-8, -10] },
    kickHigh:   { lean: -18, aF: [20, 110],   aB: [-30, 60],   lF: [108, 108], lB: [-5, -8] },
    kickLow:    { lean: -8,  aF: [25, 115],   aB: [-20, 80],   lF: [66, 70],   lB: [-5, -8] },
    round:      { lean: -28, aF: [-20, 40],   aB: [-40, 20],   lF: [112, 104], lB: [0, -5] },
    sweep:      { lean: -22, aF: [-30, 10],   aB: [-50, -20],  lF: [62, 86],   lB: [50, -70] },
    crouchKick: { lean: -5,  aF: [40, 130],   aB: [0, 100],    lF: [70, 84],   lB: [45, -72] },
    crouchPunch:{ lean: 22,  aF: [85, 88],    aB: [20, 120],   lF: [72, -12],  lB: [25, -72] },
    jump:       { lean: 8,   aF: [30, 110],   aB: [10, 100],   lF: [60, -30],  lB: [20, -60] },
    jumpPunch:  { lean: 25,  aF: [60, 62],    aB: [-20, 60],   lF: [40, -40],  lB: [0, -60] },
    jumpKick:   { lean: -12, aF: [20, 100],   aB: [-30, 60],   lF: [62, 64],   lB: [30, -80] },
    throw:      { lean: 16,  aF: [92, 92],    aB: [86, 88],    lF: [30, 5],    lB: [-25, -35] },
    throwLow:   { lean: 34,  aF: [58, 62],    aB: [48, 54],    lF: [62, -10],  lB: [12, -62] },
    raise:      { lean: -4,  aF: [150, 172],  aB: [140, 166],  lF: [14, 0],    lB: [-14, -20] },
    slide:      { lean: -58, aF: [-30, 10],   aB: [-60, -30],  lF: [80, 86],   lB: [62, -40] },
    elbow:      { lean: 32,  aF: [95, 218],   aB: [-30, 40],   lF: [52, 10],   lB: [-42, -54] },
    beakThrust: { lean: 30,  aF: [65, 148],   aB: [33, 130],   lF: [39, 10],   lB: [-31, -35] },
    counter:    { lean: -6,  aF: [80, 152],   aB: [100, 30],   lF: [30, 0],    lB: [-30, -40] },
    dashKick:   { lean: -34, aF: [-20, 40],   aB: [-40, 10],   lF: [96, 96],   lB: [-30, -50] },
    hit:        { lean: -22, aF: [-20, 30],   aB: [-40, 10],   lF: [10, -10],  lB: [-20, -40] },
    grabbed:    { lean: 6,   aF: [-20, 30],   aB: [-40, 10],   lF: [10, -10],  lB: [-20, -40] },
    launch:     { lean: -10, aF: [-60, -80],  aB: [-80, -100], lF: [40, 10],   lB: [10, -20] },
    down:       { lean: 0,   aF: [12, 14],    aB: [-12, -14],  lF: [6, 6],     lB: [-6, -6] },
    getup:      { lean: 30,  aF: [40, 60],    aB: [20, 40],    lF: [80, -20],  lB: [30, -80] },
    win:        { lean: 0,   aF: [165, 176],  aB: [-165, -176],lF: [10, 0],    lB: [-10, 0] },
  };
  const OUTLINE = '#0d0b14';

  const poses = new WeakMap();

  function orbBeatIndex(f) { return f.move.orb.beats.findLastIndex(beat => beat.at <= f.mt); }
  function orbRecoil(f) { return !f.flash && (f.y < 0 || Math.abs(f.vx) >= 8) ? 'launch' : 'hit'; }

  function biteRecoil(f) {
    return MOVES.crimsonPounce.pounce.bites.some(t => f.animTicks >= t + 5 && f.animTicks < t + 11);
  }

  function targetPose(f, rt) {
    const m = f.move;
    if (f.strikeT > 0) return POSES.punchHigh;
    switch (f.state) {
      case 'attack':
        if (m.poses && f.mt > m.su && f.mt <= m.su + m.ac) return POSES[m.poses[Math.min(m.multi - 1, Math.floor((f.mt - m.su - 1) / Math.floor(m.ac / m.multi)))]];
        return f.mt <= m.su + m.ac + m.rc * 0.45 ? POSES[m.pose] : (m.crouch ? POSES.crouch : POSES.stand);
      case 'jump': return m && f.mt <= m.su + m.ac ? POSES[m.pose] : POSES.jump;
      case 'crouch': return f.blocking ? POSES.cblock : POSES.crouch;
      case 'blockstun': return f.crouching ? POSES.cblock : POSES.block;
      case 'latch': return { lean: 30, aF: [100, 94], aB: [93, 115], lF: [78, -48], lB: [58, -72] };
      case 'grabbed': return biteRecoil(f) ? POSES.hit : POSES.grabbed;
      case 'orbCombo': return POSES[m.orb.beats[orbBeatIndex(f)].pose];
      case 'orbCaught': return POSES[orbRecoil(f)];
      case 'hitstun': return POSES.hit;
      case 'launch': return POSES.launch;
      case 'down': case 'ko': return POSES.down;
      case 'getup': return POSES.getup;
      case 'win': return POSES.win;
      default: {
        if (f.blocking) return POSES.block;
        if (Math.abs(f.vx) > 0.1) {
          const runr = f.running, amp = runr ? 46 : 24, ph = Math.sin(f.x * (runr ? 0.075 : 0.11));
          return {
            lean: runr ? 24 : 7, aF: [35 - ph * (runr ? 50 : 10), 125 - ph * 20], aB: [15 + ph * (runr ? 50 : 10), 115 + ph * 20],
            lF: [14 + ph * amp, 2 + ph * amp - (runr ? 30 : 8)], lB: [-10 - ph * amp, -24 - ph * amp - (runr ? 20 : 0)],
          };
        }
        const br = Math.sin(rt * 0.07 + f.i) * 2;
        return { lean: 6 + br * 0.5, aF: [35, 125 + br * 2], aB: [15, 115 + br * 2], lF: [18 + br, 2], lB: [-14 - br, -26] };
      }
    }
  }
  function easePose(f, tg) {
    let p = poses.get(f);
    if (!p) {
      p = JSON.parse(JSON.stringify(tg));
      poses.set(f, p);
      return p;
    }
    const k = f.state === 'attack' || f.state === 'jump' ? 0.5 : 0.32;
    p.lean += (tg.lean - p.lean) * k;
    for (const key of ['aF', 'aB', 'lF', 'lB']) for (let j = 0; j < 2; j++) p[key][j] += (tg[key][j] - p[key][j]) * k;
    return p;
  }
  const RAD = Math.PI / 180;
  function limb(ctx, x, y, a1, l1, a2, l2, face, w, col) {
    const x1 = x + Math.sin(a1 * RAD) * l1 * face, y1 = y + Math.cos(a1 * RAD) * l1;
    const x2 = x1 + Math.sin(a2 * RAD) * l2 * face, y2 = y1 + Math.cos(a2 * RAD) * l2;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = w + 5; ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
  }
  function drawHead(ctx, f, x, y, face, main, sk, rt) {
    const style = CHARS[f.ch].head, back = -face;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (style === 'alien') {
      const fin = () => { ctx.beginPath(); ctx.moveTo(x + face * 6, y - 13); ctx.quadraticCurveTo(x + back * 8, y - 38, x + back * 36, y - 27); ctx.quadraticCurveTo(x + back * 17, y - 16, x + back * 12, y - 2); ctx.closePath(); };
      fin(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 6; ctx.stroke(); ctx.fillStyle = main; ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + back * 2, y - 1, 15, 17, 0, 0, Math.PI * 2); ctx.fillStyle = OUTLINE; ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + back * 2, y - 1, 12, 14, 0, 0, Math.PI * 2); ctx.fillStyle = f.flash > 0 ? '#ffffff' : sk.skin; ctx.fill();
      ctx.fillStyle = OUTLINE; ctx.fillRect(x + (face > 0 ? -1 : -12), y - 7, 13, 3);
      ctx.fillStyle = sk.glow; ctx.fillRect(x + (face > 0 ? 3 : -11), y - 3, 8, 3);
      ctx.fillStyle = sk.skinDark; ctx.fillRect(x + (face > 0 ? -9 : 5), y + 3, 4, 7); ctx.fillRect(x + (face > 0 ? -3 : -1), y + 5, 4, 5);
      if (!BARE && TEX.skin) { ctx.fillStyle = TEX.skin; ctx.beginPath(); ctx.ellipse(x + back * 2, y - 1, 12, 14, 0, 0, Math.PI * 2); ctx.fill(); }
      headGloss(ctx, x + back * 2, y - 1, face);
      return;
    }
    if (style === 'band') { // headband tails
      const wv = Math.sin(rt * 0.15 + f.i) * 4;
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(x + back * 10, y - 7); ctx.quadraticCurveTo(x + back * 26, y - 4 + wv, x + back * 36, y + 8 - wv); ctx.stroke();
      ctx.strokeStyle = main; ctx.lineWidth = 4; ctx.stroke();
    } else if (style === 'hood') {
      ctx.fillStyle = OUTLINE; ctx.beginPath(); ctx.moveTo(x + face * 14, y - 16); ctx.lineTo(x + back * 8, y - 31); ctx.lineTo(x + back * 22, y + 12); ctx.closePath(); ctx.fill();
    } else if (style === 'crest') {
      ctx.fillStyle = OUTLINE;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x + back * (k * 9 - 12), y - 10); ctx.lineTo(x + back * (k * 11 - 4), y - 34 + k * 5); ctx.lineTo(x + back * (k * 9 + 2), y - 8); ctx.closePath(); ctx.fill(); }
    } else if (style === 'horns') {
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 8;
      for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(x + s * 9, y - 10); ctx.quadraticCurveTo(x + s * 20, y - 20, x + s * 14, y - 32); ctx.stroke(); }
      ctx.strokeStyle = sk.glow; ctx.lineWidth = 3.5;
      for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(x + s * 9, y - 10); ctx.quadraticCurveTo(x + s * 20, y - 20, x + s * 14, y - 32); ctx.stroke(); }
    }
    ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fillStyle = OUTLINE; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fillStyle = f.flash > 0 ? '#ffffff' : (style === 'hood' ? sk.dark : '#26222f'); ctx.fill();
    if (style === 'hood') { ctx.fillStyle = '#16131d'; ctx.fillRect(x + (face > 0 ? -2 : -11), y - 7, 13, 12); }
    else { ctx.fillStyle = main; ctx.fillRect(x - 13, y - 9, 26, 5); }
    if (style === 'crest') { ctx.fillStyle = main; ctx.fillRect(x - 13, y + 3, 26, 6); }
    ctx.fillStyle = sk.glow; ctx.fillRect(x + (face > 0 ? 2 : -11), y - 2, 9, 3);
    headGloss(ctx, x, y, face);
  }
  function headGloss(ctx, x, y, face) {
    if (BARE) return;
    const g = ctx.createRadialGradient(x + face * 5, y - 7, 2, x, y, 17);
    g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.fill();
  }
  function drawCape(ctx, f, shx, shy, face, sk, rt) {
    const back = -face, t = rt * 0.12 + f.i * 2;
    const flow = Math.max(-14, Math.min(46, f.vx * face * 4)) + (f.y < 0 ? 16 + Math.max(-10, Math.min(20, f.vy * 1.5)) : 0);
    const len = 120 - Math.abs(flow) * 0.5, bx = shx + back * (40 + flow), by = shy + len, n = 6;
    ctx.beginPath();
    ctx.moveTo(shx + face * 12, shy - 4);
    ctx.lineTo(shx + back * 16, shy - 7);
    ctx.quadraticCurveTo(shx + back * (38 + flow * 0.6), shy + len * 0.4, bx + back * 12 + Math.sin(t) * 5, by);
    for (let k = 0; k < n; k++) {
      const x = bx + back * 12 + face * ((k + 0.5) / n) * 60 + Math.sin(t + k) * 3;
      ctx.lineTo(x, by - 15 - Math.sin(t * 1.3 + k) * 3); ctx.lineTo(x + face * 5, by + (k % 2 ? 7 : -3));
    }
    ctx.lineTo(shx + face * 8, shy + 34);
    ctx.closePath();
    ctx.lineJoin = 'round'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = f.flash > 0 ? '#ffffff' : sk.cape; ctx.fill();
    if (!BARE) {
      if (TEX.knit) { ctx.fillStyle = TEX.knit; ctx.fill(); }
      const cg = ctx.createLinearGradient(0, shy, 0, by);
      cg.addColorStop(0, 'rgba(255,255,255,0.10)'); cg.addColorStop(0.5, 'rgba(0,0,0,0.05)'); cg.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = cg; ctx.fill();
    }
    ctx.strokeStyle = sk.capeDark; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const u of [0.35, 0.7]) { ctx.beginPath(); ctx.moveTo(shx + back * (10 * u + 2), shy + 6); ctx.quadraticCurveTo(shx + back * (24 + flow * 0.5) * u * 1.4, shy + len * 0.5, bx + back * 12 + face * u * 50, by - 20); ctx.stroke(); }
  }

  function shadeHex(hex, k) {
    const n = parseInt(hex.slice(1), 16), c = v => Math.max(0, Math.min(255, Math.round(v * k)));
    return 'rgb(' + c(n >> 16) + ',' + c((n >> 8) & 255) + ',' + c(n & 255) + ')';
  }
  let BARE = false; // true while a fighter flashes white, or textures are switched off
  // Outlines, fills, textures and shades the current path. hw = half width, for the rounded shading.
  function paint(ctx, base, tex, hw) {
    ctx.lineJoin = 'round'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = base; ctx.fill();
    if (BARE) return;
    if (tex && TEX[tex]) { ctx.fillStyle = TEX[tex]; ctx.fill(); }
    const g = ctx.createLinearGradient(-hw, 0, hw, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(0.3, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.58, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.36)');
    ctx.fillStyle = g; ctx.fill();
  }
  // One tapered body segment drawn in its own rotated frame, so its texture turns with it.
  function seg(ctx, x, y, a, len, w0, w1, face, base, tex, extra) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-a * RAD * face);
    ctx.beginPath();
    ctx.moveTo(-w0 / 2, 0); ctx.lineTo(-w1 / 2, len); ctx.arc(0, len, w1 / 2, Math.PI, 0, true);
    ctx.lineTo(w0 / 2, 0); ctx.arc(0, 0, w0 / 2, 0, Math.PI, true); ctx.closePath();
    paint(ctx, base, tex, Math.max(w0, w1) / 2);
    if (extra) extra(ctx, len);
    ctx.restore();
    return [x + Math.sin(a * RAD) * len * face, y + Math.cos(a * RAD) * len];
  }
  function handDetail(ctx, len, type, C, front, glow) {
    if (type === 'wraps') {
      ctx.lineCap = 'butt';
      for (let k = 0; k < 4; k++) {
        ctx.beginPath(); ctx.moveTo(-6.5, len - 3 - k * 5); ctx.lineTo(6.5, len - 6 - k * 5);
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5.5; ctx.stroke();
        ctx.strokeStyle = front ? C.wrap : C.wrapD; ctx.lineWidth = 3.5; ctx.stroke();
      }
    } else {
      ctx.beginPath(); ctx.moveTo(-7.5, len - 22); ctx.lineTo(7.5, len - 22); ctx.lineTo(6.5, len - 2); ctx.lineTo(-6.5, len - 2); ctx.closePath();
      paint(ctx, front ? C.boot : C.bootD, 'leather', 7.5);
      if (!BARE) { ctx.strokeStyle = glow; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-5, len - 17); ctx.lineTo(5, len - 17); ctx.moveTo(-4.5, len - 7); ctx.lineTo(4.5, len - 7); ctx.stroke(); }
    }
    ctx.beginPath(); ctx.arc(0, len + 4, 7.5, 0, Math.PI * 2);
    paint(ctx, type === 'wraps' ? (front ? C.flesh : C.fleshD) : (front ? C.boot : C.bootD), type === 'wraps' ? 'skin' : 'leather', 7.5);
    if (!BARE) { ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-4, len + 6); ctx.lineTo(4, len + 6); ctx.stroke(); }
  }
  function bootDetail(ctx, len, h, face, col) {
    ctx.beginPath(); ctx.moveTo(-8.5, len - h); ctx.lineTo(8.5, len - h); ctx.lineTo(7, len + 1); ctx.lineTo(-7, len + 1); ctx.closePath();
    paint(ctx, col, 'leather', 8.5);
    ctx.beginPath(); ctx.ellipse(face * 6, len + 1.5, 13.5, 7, 0, 0, Math.PI * 2);
    paint(ctx, col, 'leather', 13);
    if (BARE) return;
    ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(face * -7, len + 7); ctx.lineTo(face * 19, len + 7); ctx.stroke();
    ctx.strokeStyle = '#c9a25a'; ctx.lineWidth = 2;
    for (let y = len - h + 5; y < len - 3; y += 8) { ctx.beginPath(); ctx.moveTo(-7.5, y); ctx.lineTo(7.5, y - 1); ctx.stroke(); }
  }
  function drawTorso(ctx, f, hy, face, lean, C, look, sk, rt) {
    ctx.save(); ctx.translate(0, hy); ctx.rotate(lean * RAD * face);
    const bare = look.chest === 'bare';
    ctx.beginPath(); ctx.moveTo(-12, 3); ctx.lineTo(-17, -46); ctx.quadraticCurveTo(-17, -67, 0, -67); ctx.quadraticCurveTo(17, -67, 17, -46); ctx.lineTo(12, 3); ctx.closePath();
    paint(ctx, bare ? C.flesh : C.main, bare ? 'skin' : 'cloth', 17);
    if (!BARE) {
      ctx.lineCap = 'round';
      if (bare) { // chest and stomach definition, with a cross strap
        ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(face * -3, -52); ctx.quadraticCurveTo(face * 8, -44, face * 15, -50); ctx.stroke();
        for (const y of [-34, -24, -14]) { ctx.beginPath(); ctx.moveTo(face * 1, y); ctx.lineTo(face * 11, y - 1); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(face * 6, -42); ctx.lineTo(face * 5, -8); ctx.stroke();
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(face * -13, -58); ctx.lineTo(face * 14, -12); ctx.stroke();
        ctx.strokeStyle = C.main; ctx.lineWidth = 5; ctx.stroke();
      } else if (look.chest === 'vneck') { // open collar showing the chest, with a trimmed lapel
        ctx.beginPath(); ctx.moveTo(face * -4, -66); ctx.lineTo(face * 13, -62); ctx.lineTo(face * 6, -30); ctx.closePath();
        ctx.fillStyle = C.flesh; ctx.fill(); if (TEX.skin) { ctx.fillStyle = TEX.skin; ctx.fill(); }
        ctx.strokeStyle = C.dark; ctx.lineWidth = 3.5; ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(face * 4, -52); ctx.lineTo(face * 10, -50); ctx.stroke();
      } else { // wrapped tunic with a glowing trim
        ctx.strokeStyle = C.dark; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(face * 12, -62); ctx.quadraticCurveTo(face * 2, -40, face * -8, -10); ctx.stroke();
        ctx.strokeStyle = sk.glow; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(face * 14, -61); ctx.quadraticCurveTo(face * 4, -40, face * -6, -10); ctx.stroke(); ctx.globalAlpha = 1;
      }
      // cloth folds
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1.5;
      if (!bare) for (const [x0, y0, x1, y1] of [[-9, -24, -4, -12], [-12, -38, -8, -28], [8, -20, 5, -11]]) { ctx.beginPath(); ctx.moveTo(face * x0, y0); ctx.lineTo(face * x1, y1); ctx.stroke(); }
    }
    // sash with a knot and two hanging tails
    ctx.beginPath(); ctx.moveTo(-13.5, -10); ctx.lineTo(13.5, -10); ctx.lineTo(12.5, 3); ctx.lineTo(-12.5, 3); ctx.closePath();
    paint(ctx, C.sash, 'cloth', 13.5);
    const sway = Math.sin(rt * 0.1 + f.i) * 3 - Math.max(-8, Math.min(8, f.vx * face * 1.5));
    ctx.lineCap = 'round';
    for (const [dx, l] of [[0, 30], [5, 22]]) {
      ctx.beginPath(); ctx.moveTo(face * 7, -3); ctx.quadraticCurveTo(face * (9 + dx), 10, face * (7 + dx) + sway, l);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 8; ctx.stroke(); ctx.strokeStyle = C.sash; ctx.lineWidth = 5; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(face * 7, -3, 5, 0, Math.PI * 2); ctx.fillStyle = OUTLINE; ctx.fill();
    ctx.beginPath(); ctx.arc(face * 7, -3, 3.2, 0, Math.PI * 2); ctx.fillStyle = BARE ? C.sash : sk.glow; ctx.fill();
    ctx.restore();
  }
  /* ---------- Sprite art ----------
     A fighter with a sprite set is drawn from images, one per pose. Anything without
     one falls back to the code-drawn figure. */
  const SPR = {};
  const hopeAnimations = isNode ? require('../../assets/sprites/hope.json').animations : null;
  // Fighters drawn from reviewed clip sheets with the shared mannequin clip names.
  const SHEET_ANIMATIONS = isNode ? {
    mortis: require('../../assets/sprites/mortis.json').animations,
    arghal: require('../../assets/sprites/arghal.json').animations,
    destiny: require('../../assets/sprites/destiny.json').animations,
    hui: require('../../assets/sprites/hui.json').animations,
  } : {};
  const SHEET_FIGHTERS = new Set(['mortis', 'arghal', 'destiny', 'hui']);
  const { progress } = isNode ? require('./loadProgress.js') : globalThis.WorldBelow.loadProgress;
  const { createSpriteCache } = isNode ? require('./spriteCache.js') : globalThis.WorldBelow.spriteCache;
  // Atlases are cached per fighter and skin ("mortis:1"), so a skin's atlas is only
  // fetched when a match uses it. SPR[ch] is rebuilt from the loaded skins.
  // An atlas is a list of pages (each at most 4096 px, see tools/atlas_pages.py);
  // a frame record's 7th number names its page. A plain src string is one page.
  const LOADED = {};
  const decodeSoon = img => Promise.race([ // pre-decoding avoids a first-frame stutter,
    img.decode ? img.decode().catch(() => {}) : Promise.resolve(), // but never block on it
    new Promise(r => setTimeout(r, 1500))
  ]);
  async function loadImage(src, decode = true) {
    const img = await progress.loadImage(src);
    if (decode) await decodeSoon(img);
    return img;
  }
  // The files loadAtlas needs, so that they can be downloaded ahead of time.
  function atlasFiles(ch, skin) {
    const d = window.SPRITE_DATA?.[ch];
    return d ? [].concat(d.skinSrc?.[skin] || d.src).map(src => artUrl(src, small)).concat(Object.values(d.orbPanels ?? {})) : [];
  }
  function loadAtlas(key) {
    const [ch, skinText] = key.split(':'), skin = Number(skinText);
    const d = typeof window !== 'undefined' && window.SPRITE_DATA?.[ch];
    if (!d) return null;
    const own = d.skinSrc?.[skin];                  // a dedicated recoloured atlas
    return Promise.all([].concat(own || d.src).map(src => loadImage(artUrl(src, small), !small))).then(async pages => {
      if (small) {
        for (const page of pages) page.artDensity = PHONE_DENSITY;
        const frames = Object.values(d.frames);
        for (const [i, page] of pages.entries()) await cutPage(page, frames.filter(fr => (fr[6] || 0) === i)); // one at a time, to save memory
      }
      const filter = !own && d.filters?.[skin];
      const image = pages.map(img => {
        if (!filter || ch === 'hope') return img;    // legacy atlases: bake the filter once
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const x = c.getContext('2d');
        if (!('filter' in x)) return img;
        x.filter = filter; x.drawImage(img, 0, 0); return c;
      });
      const panels = {};
      await Promise.all(Object.entries(d.orbPanels ?? {}).map(async ([key, src]) => {
        try { panels[key] = await loadImage(src); }
        catch (error) { console.warn(error); }
      }));
      return { ch, skin, image, panels, meta: d };
    });
  }
  function rebuildSprites() {
    for (const ch of Object.keys(SPR)) delete SPR[ch];
    for (const { ch, skin, image, panels, meta: d } of Object.values(LOADED)) {
      const S = SPR[ch] ??= { frames: d.frames, scale: d.scale, frameScale: d.frameScale, atlas: [], animations: d.animations, effects: d.effects, panels: {},
        // Hope draws skins without a dedicated atlas through a live canvas filter.
        filters: ch === 'hope' ? d.filters.map((f, i) => (d.skinSrc?.[i] ? '' : f)) : null };
      S.atlas[skin] = image;
      Object.assign(S.panels, panels);
    }
    for (const S of Object.values(SPR)) S.atlas[0] ??= S.atlas.find(Boolean); // effects read atlas[0]
  }
  // The page image that holds frame `fr` for a skin (falling back to the first loaded skin).
  function framePage(S, skin, fr) {
    return (S.atlas[skin] || S.atlas[0])[fr[6] || 0];
  }
  // Shrinking released canvases frees their pixels straight away.
  const releaseAtlas = entry => { for (const page of entry.image) { if (page.getContext) page.width = page.height = 0; else releasePage(page); } };
  const spriteCache = createSpriteCache({ store: LOADED, load: loadAtlas, release: releaseAtlas, warn: (...a) => console.warn(...a) });
  // Load the art for the given fighters ({ ch, skin } or a bare id for skin 0)
  // and release every other atlas.
  function ensureSprites(fighters) {
    const keys = fighters.map(f => (typeof f === 'string' ? f + ':0' : f.ch + ':' + f.skin));
    const job = spriteCache.ensure(keys);
    rebuildSprites();
    return job.then(result => { rebuildSprites(); return result; });
  }
  const SPRITE_DY = { launch: -8, down: 7, run: -4, sweep: 3, crouchKick: 3 };

  function frameAt(frames, elapsedTicks, loop = false) {
    let offset = elapsedTicks;
    if (loop) offset %= frames.reduce((total, frame) => total + frame.ticks, 0);
    for (const frame of frames) {
      if (offset < frame.ticks) return frame.key;
      offset -= frame.ticks;
    }
  }

  function scaledFrame(frames, elapsed, duration) {
    if (!frames.length) return undefined;
    const length = frames.reduce((total, frame) => total + frame.ticks, 0);
    return frameAt(frames, Math.floor(Math.max(0, elapsed) * length / Math.max(1, duration))) ?? frames.at(-1).key;
  }

  function hopeSpriteKey(f, clips) {
    const m = f.move, t = f.animTicks;
    if (f.state === 'orbCombo') {
      const index = orbBeatIndex(f), beat = m.orb.beats[index], clip = clips[beat.clip];
      if (m.orb.flight) return clip?.[Math.floor((f.mt - beat.at) / m.orb.celTicks)]?.key;
      const next = m.orb.beats[index + 1]?.at ?? m.orb.duration;
      const contact = clip.findIndex(frame => frame.key.endsWith('.contact'));
      if (f.mt < beat.hit) return scaledFrame(clip.slice(0, contact), f.mt - beat.at, beat.hit - beat.at);
      return scaledFrame(clip.slice(contact), f.mt - beat.hit, next - beat.hit);
    }
    if (f.state === 'attack' && m?.orb) {
      if (m.orb.flight && clips.orbKnee) {
        if (f.mt <= m.su + m.ac) return clips.orbKnee[Math.floor(f.mt / m.orb.celTicks)]?.key;
        return f.y < 0 ? 'jump.fall' : 'guard/neutral';
      }
      const clip = clips.stepInElbow;
      if (f.mt <= m.su) return scaledFrame(clip.slice(0, 6), f.mt, m.su + 1);
      if (f.mt <= m.su + m.ac) return scaledFrame(clip.slice(6, 8), f.mt - m.su - 1, m.ac);
      return scaledFrame(clip.slice(8), f.mt - m.su - m.ac - 1, m.rc - 1);
    }
    if (f.state === 'getup' && f.moveId === 'quickRise' && clips.quickRise) {
      return scaledFrame(clips.quickRise, t, MOVES.quickRise.rc);
    }
    const moveClip = m && clips[f.moveId];
    if (moveClip && m.pounce) {
      if (f.state === 'latch') return frameAt(moveClip, m.su + 1 + f.mt);
      if (f.state === 'attack') {
        const elapsed = f.mt <= m.su + m.ac
          ? Math.min(f.mt, m.su)
          : m.pounce.hold + f.mt - m.ac;
        return frameAt(moveClip, elapsed);
      }
    }
    if (moveClip && f.state === 'attack') {
      if (f.moveId === 'coatSlip' || f.moveId === 'stepInElbow') return frameAt(moveClip, f.mt);
      if (f.moveId === 'airHeelDrop') return scaledFrame(moveClip.slice(9), f.mt - m.su - m.ac - 1, m.rc - 1);
    }
    if (moveClip && f.state === 'jump' && f.moveId === 'airHeelDrop') {
      if (f.mt <= m.su) return scaledFrame(moveClip.slice(0, 6), f.mt, m.su + 1);
      if (f.mt <= m.su + m.ac) return moveClip[6].key;
      return scaledFrame(moveClip.slice(7, 9), f.mt - m.su - m.ac - 1, 8);
    }
    // The air punch can visually retract before returning to the jump pose.
    // Recovery art has no effect on the invisible attack or landing timers.
    const airRecovery = f.moveId === 'jp' ? 5 : 0;
    if (m && (f.state === 'attack' || f.state === 'jump' && f.mt <= m.su + m.ac + airRecovery)) {
      const action = { c3: 'lk', c4: 'hk', hk: 'rightHighKick' }[f.moveId] ?? f.moveId;
      const clip = clips[action];
      if (clip && m.special) return frameAt(clip, f.mt) ?? 'stand';
      if (clip) {
        const contact = clip.findIndex(frame => frame.key === action + '.contact');
        if (contact >= 0) {
          let recovery = contact + 1;
          while (clip[recovery]?.key.startsWith(action + '.active-')) recovery++;
          if (f.mt <= m.su) return scaledFrame(clip.slice(0, contact), f.mt, m.su + 1) ?? clip[0].key;
          if (f.mt <= m.su + m.ac) return scaledFrame(clip.slice(contact, recovery), f.mt - m.su - 1, m.ac);
          const duration = f.state === 'jump' ? airRecovery : m.rc - 1;
          return scaledFrame(clip.slice(recovery), f.mt - m.su - m.ac - 1, duration) ?? 'stand';
        }
      }
    }
    const jump = f.jumpDirection > 0 ? 'forward' : f.jumpDirection < 0 ? 'backward' : 'jump';
    switch (f.state) {
      case 'stand':
        if (f.blocking) return 'block';
        if (f.running) return frameAt(clips.run, (f.runTicks ?? 1) - 1, true);
        if (f.walkTicks > 0) {
          const walk = f.walkDirection < 0 ? clips.walkBack ?? clips.walk : clips.walk;
          return frameAt(walk, f.walkTicks - 1, true);
        }
        if (f.landingTicks > 0) {
          if (jump === 'jump') return 'jump.land';
          if (jump === 'backward') return frameAt(clips.backward.slice(-2), t);
          return clips[jump].at(-1).key;
        }
        return frameAt(clips.idle, Math.max(0, f.idleTicks - 1), true);
      case 'crouch': return f.blocking ? 'cblock' : !f.skipCrouchEntry && t < 4 ? 'crouch.lower' : 'crouch';
      case 'jump':
        if (jump === 'jump') return f.vy < 0 ? 'jump.rise' : 'jump.fall';
        return scaledFrame(clips[jump].slice(0, jump === 'backward' ? -2 : -1), t, JUMP.ticks);
      case 'orbCaught':
        if (f.vy && f.y > -15) return 'launch.exit-down';
        if (f.y < 0 && f.vy > 1 && !f.flash) return 'launch.knockback';
        return orbRecoil(f);
      case 'hitstun': return frameAt(clips.hit, t) ?? clips.hit.at(-1).key;
      case 'launch': return t < 9 ? 'launch.launch' : 'launch.knockback';
      case 'getup': return scaledFrame(clips.getup.slice(1), t, 16);
      case 'win': return frameAt(clips.win, t) ?? 'win';
    }
  }

  function spriteKey(f, animations) {
    // The viewer can resolve a simulated pose before it loads the atlas pages.
    const clips = f.ch === 'hope' ? (animations || hopeAnimations || SPR.hope?.animations) : null;
    if (clips) {
      const key = hopeSpriteKey(f, clips);
      if (key) return key;
    }
    const sheet = SHEET_FIGHTERS.has(f.ch) && (animations || SHEET_ANIMATIONS[f.ch] || SPR[f.ch]?.animations);
    if (sheet) return sheetSpriteKey(f, sheet);
    const m = f.move;
    switch (f.state) {
      case 'attack': {
        const restPose = m.crouch ? 'crouch' : 'stand';
        if (m.animation) return frameAt(m.animation, f.mt) ?? restPose;
        if (f.mt > m.su + m.ac + m.rc * (m.hold || 0.45)) return restPose;
        if (m.spr) return f.mt <= m.su ? m.spr[0] : m.spr[1];
        if (m.poses && f.mt > m.su) return m.poses[Math.min(m.multi - 1, Math.floor((f.mt - m.su - 1) / Math.floor(m.ac / m.multi)))];
        if (f.mt < Math.min(3, m.su - 1)) return restPose;
        return m.pose;
      }
      case 'jump':
        if (m?.airRush) return frameAt(m.animation, Math.min(f.mt, m.airRush.landingTick - 1)) ?? m.pose;
        return m && f.mt <= m.su + m.ac ? m.pose : 'jump';
      case 'crouch': return f.blocking ? 'cblock' : 'crouch';
      case 'blockstun': return f.crouching ? 'cblock' : 'block';
      case 'grabbed': return biteRecoil(f) ? 'hit' : 'stand';
      case 'orbCaught': return orbRecoil(f);
      case 'hitstun': return 'hit';
      case 'launch': return 'launch';
      case 'down': case 'ko': return 'down';
      case 'getup': return 'getup';
      case 'win': return 'win';
      default:
        if (f.blocking) return 'block';
        if (f.running) return 'run';
        const walk = CHARS[f.ch].animations?.walk;
        if (walk && f.walkTicks > 0) return frameAt(walk, f.walkTicks - 1, true);
        if (Math.abs(f.vx) > 0.1) return (Math.floor(f.x / 26) & 1) ? 'walk1' : 'walk2';
        return 'stand';
    }
  }

  // Index of the cel named `name` in a clip (keys are "<action>.<name>"). Clips may
  // carry in-between cels, so poses are found by name rather than by position.
  function celIndex(clip, name) {
    return clip.findIndex(frame => frame.key.endsWith('.' + name));
  }

  function sheetSpriteKey(f, clips) {
    const m = f.move, t = f.animTicks;
    // Arghal's Orb body clip runs on from the opener's contact cel. Destiny's opener
    // winds up through another clip and her Orb clip starts on its contact.
    if (f.state === 'orbCombo' && (m.orb.clipFromOpener || m.orb.openerClip)) {
      const clip = clips[f.moveId];
      return frameAt(clip, f.mt + (m.orb.openerClip ? 0 : m.su + 1)) ?? clip.at(-1).key;
    }
    if (f.state === 'attack' && m?.orb?.openerClip && f.mt <= m.su + m.ac) {
      if (f.mt > m.su) return clips[f.moveId][0].key;
      const opener = clips[m.orb.openerClip];
      return scaledFrame(opener.slice(0, celIndex(opener, 'contact')), f.mt, m.su + 1);
    }
    if (f.state === 'attack' && m?.orb?.whiff && f.mt > m.su + m.ac) {
      const clip = clips[m.orb.whiff], contact = clip.findIndex(frame => frame.key.endsWith('.contact'));
      return scaledFrame(clip.slice(contact + 1), f.mt - m.su - m.ac - 1, m.rc) ?? 'stand';
    }
    if (f.state === 'orbCombo') {
      const beat = m.orb.beats[orbBeatIndex(f)];
      return frameAt(clips.mortisOrbCombo, Math.max(0, f.mt - beat.hit + m.su + 1)) ?? 'stand';
    }
    if (m && (f.state === 'attack' || f.state === 'jump')) {
      const action = { c3: 'lk', c4: 'hk' }[f.moveId] ?? f.moveId;
      const clip = clips[action];
      if (clip && (m.special || m.orb)) {
        const time = f.state === 'jump' && m.airRush ? Math.min(f.mt, m.airRush.landingTick - 1) : f.mt;
        return frameAt(clip, time) ?? 'stand';
      }
      if (clip) {
        const contact = clip.findIndex(frame => frame.key.endsWith('.contact'));
        if (f.mt <= m.su) return scaledFrame(clip.slice(0, contact), f.mt, m.su + 1);
        if (f.mt <= m.su + m.ac) return clip[contact].key;
        const recovery = f.state === 'jump' ? 5 : m.rc - 1;
        const elapsed = f.mt - m.su - m.ac - 1;
        if (elapsed < recovery) return scaledFrame(clip.slice(contact + 1, f.state === 'jump' ? -2 : undefined), elapsed, recovery);
        // A jump strike interrupts Hui's flip. Don't resume it upside down
        // after the upright fold, or flash a standing guard between low poses.
        if (f.ch === 'hui' && f.state === 'jump') return 'jump.fall';
        if (f.ch === 'hui' && m.crouch && f.inp?.down) return clip.at(-1).key;
        if (f.state === 'attack') return 'stand';
      }
    }
    const jump = f.jumpDirection > 0 ? 'forward' : f.jumpDirection < 0 ? 'backward' : 'jump';
    switch (f.state) {
      case 'stand':
        if (f.blocking) return 'block.hold';
        if (f.landingTicks > 0) return f.landingTicks > 2 ? clips[jump][celIndex(clips[jump], 'land')].key : clips[jump].at(-1).key;
        if (f.running) return frameAt(clips.run, (f.runTicks ?? 1) - 1, true);
        if (f.walkTicks > 0) {
          const time = f.walkPhase == null ? f.walkTicks - 1 : Math.round(f.walkPhase);
          return frameAt(f.walkDirection < 0 ? clips.walkBack : clips.walk, time, true);
        }
        return frameAt(clips.idle, Math.max(0, f.idleTicks - 1), true);
      case 'crouch':
        if (f.blocking) return 'cblock.hold';
        if (f.skipCrouchEntry) return 'crouch.low-guard';
        return frameAt(clips.crouch.slice(0, celIndex(clips.crouch, 'low-guard')), t) ?? 'crouch.low-guard';
      case 'blockstun': {
        const block = clips[f.crouching ? 'cblock' : 'block'], hold = celIndex(block, 'hold');
        return frameAt(block.slice(0, hold + 1), t) ?? block[hold].key;
      }
      case 'jump':
        if (jump !== 'jump') return scaledFrame(clips[jump].slice(0, celIndex(clips[jump], 'land')), t, JUMP.ticks);
        if (t < 3) return 'jump.takeoff';
        if (Math.abs(f.vy) < 2.75) return 'jump.apex';
        return f.vy < 0 ? 'jump.rise' : 'jump.fall';
      case 'hitstun': return frameAt(clips.hit, t) ?? 'stand';
      case 'launch': return scaledFrame(clips.launch.slice(0, celIndex(clips.launch, 'contact')), t, 20);
      case 'down': case 'ko': return 'launch.down';
      case 'getup': return scaledFrame(clips.getup.slice(1), t, 16);
      case 'orbCaught':
        // Only the airborne capture has vertical velocity. Carry the victim
        // through the apex and floor bounce even when pinned to the wall.
        if (f.vy && f.y > -15) return 'launch.contact';
        if (f.y < 0 && !f.flash) {
          if (Math.abs(f.vy) < 2) return 'launch.apex';
          return f.vy > 0 ? 'launch.fall' : 'launch.lift';
        }
        return orbRecoil(f) === 'launch' ? 'launch.lift' : f.flash ? 'hit.impact' : 'hit.rebound';
      case 'grabbed': return biteRecoil(f) ? 'hit.impact' : 'stand';
      case 'win': {
        const length = clips.win.reduce((total, frame) => total + frame.ticks, 0);
        if (t >= length && clips.winHold) return frameAt(clips.winHold, t - length, true);
        return frameAt(clips.win, t) ?? clips.win.at(-1).key;
      }
      default: return 'stand';
    }
  }
  // Both passes scale around the same registered origin (ADR-015).
  function spriteScale(sheet, key) {
    return FIGHTER_SCALE / sheet.scale * (sheet.frameScale?.[key] ?? 1);
  }

  function drawSprite(ctx, f, sx, alpha, rt, blood) {
    const S = SPR[f.ch], key = spriteKey(f);
    const fr = (!blood && S.frames[key + '.clean']) || S.frames[key] || S.frames.stand, img = framePage(S, f.skin, fr);
    let dy = SPRITE_DY[key] || 0, sy = 1;
    if (key === 'run') dy -= Math.abs(Math.sin(f.x * 0.06)) * 9;
    if (key === 'stand' && f.state !== 'grabbed') sy = 1 + Math.sin(rt * 0.07 + f.i) * 0.008; // breathing
    ctx.save();
    ctx.translate(sx, FLOOR + f.y + dy * FIGHTER_SCALE);
    const k = spriteScale(S, key);
    ctx.scale(f.face * k, sy * k);
    if (S.filters?.[f.skin]) ctx.filter = S.filters[f.skin];
    ctx.globalAlpha = alpha; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    drawPage(ctx, img, fr[0], fr[1], fr[2], fr[3], -fr[4], -fr[5], fr[2], fr[3]);
    if (f.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.75 * alpha; drawPage(ctx, img, fr[0], fr[1], fr[2], fr[3], -fr[4], -fr[5], fr[2], fr[3]); }
    ctx.restore();
  }
  // Teleporting moves fade the fighter (and its shadow) out and back in.
  function fighterX(f, cx) {
    const step = f.move?.shadowStep;
    if (!step || f.mt < step.cross || f.mt >= step.vulnerable) return f.x - cx;
    // During the intangible pose, slide the entire cel and its floor shadow
    // in from just outside the screen. The collision centre stays in bounds.
    const remaining = (step.vulnerable - f.mt) / (step.vulnerable - step.cross);
    return f.x - cx - f.face * (step.inset + 65) * remaining;
  }
  function fighterAlpha(f) {
    const m = f.move;
    if (m?.shadowStep && f.state === 'attack') {
      const { vanish, cross } = m.shadowStep;
      return f.mt < cross ? Math.min(1, (cross - f.mt) / (cross - vanish)) : 1;
    }
    if (m?.orb?.sideSwitch && f.state === 'orbCombo') {
      const { ticks, dissolve } = m.orb.sideSwitch;
      return Math.min(1, ...ticks.map(mark => Math.abs(f.mt - mark) / dissolve));
    }
    if (m?.smokeTeleport && f.state === 'attack' && f.mt >= m.smokeTeleport.hiddenTick && f.mt < m.su) return 0;
    if (!(m && m.tele && f.state === 'attack')) return 1;
    return f.mt < 4 ? 1 - f.mt / 4 : (f.mt > m.su + 2 ? Math.min(1, (f.mt - m.su - 2) / 5) : 0);
  }

  // Floor shadows, drawn in their own pass beneath both fighters (render/index.js).
  // A sprite fighter casts its current frame as a dark silhouette mirrored under the
  // feet and flattened, after 1990s arcade fighters, so the shadow follows the pose.
  // Code-drawn fighters keep an oval.
  const SHADOW = { opacity: 0.55, squash: 0.13, minSquash: 0.03, fadeLift: 300, minFade: 0.75, margin: 2, res: 2 };
  // `height` is the frame's on-screen height and `below` the floor visible under the
  // mirror line. The jump camera can leave only ~12 px there, so the silhouette
  // flattens to stay on screen. It fades as the fighter rises but stays visible to
  // show where they will land.
  function shadowShape(height, lift, below) {
    const squash = Math.max(SHADOW.minSquash, Math.min(SHADOW.squash, (below - SHADOW.margin) / height));
    return { squash, opacity: SHADOW.opacity * Math.max(SHADOW.minFade, 1 - Math.max(0, lift) / SHADOW.fadeLift) };
  }
  // Both silhouettes share one floor layer that reaches the screen in a single draw,
  // so where they overlap the shadow takes the darker value instead of doubling.
  const LAYER = { x: -200, y: FLOOR - 16, w: W + 400, h: H - FLOOR + 16 };
  let shadowLayer = null;
  // Index of the lowest row with a visible pixel (the atlas packers' alpha > 40), or -1.
  function lowestOpaqueRow(rgba, width, height, threshold = 40) {
    for (let y = height - 1; y >= 0; y--) {
      for (let x = 0, i = y * width * 4 + 3; x < width; x++, i += 4) if (rgba[i] > threshold) return y;
    }
    return -1;
  }
  // Merge tiny gaps in tread while retaining the space between the boots.
  // A prone body naturally produces one long span, including hair and gear.
  function contactSpans(rgba, width, row, depth) {
    const spans = [];
    for (let x = 0; x < width; x++) {
      for (let y = row; y >= Math.max(0, row - depth); y--) {
        if (rgba[(y * width + x) * 4 + 3] <= 40) continue;
        const last = spans[spans.length - 1];
        if (last && x - last[1] <= 4) last[1] = x + 1;
        else spans.push([x, x + 1]);
        break;
      }
    }
    return spans;
  }
  // Where each frame's lowest visible pixel sits relative to its anchor, in atlas
  // pixels: 0 for soles on the anchor, negative for a pose lifted inside its cel,
  // positive for an airborne pose drawn below it. Measured once per frame, so every
  // character's shadow meets its art without per-sheet data. An image that cannot be
  // read back (a page opened from file://) keeps the anchor.
  const soles = new WeakMap();
  let soleCanvas = null;
  function frameSole(img, fr, k) {
    let byFrame = soles.get(img);
    if (!byFrame) soles.set(img, byFrame = new Map());
    const id = fr.join() + '/' + k;
    if (byFrame.has(id)) return byFrame.get(id);
    const contact = { sole: 0, spans: [] };
    if (img.complete === false || img.naturalWidth === 0) return contact;
    try {
      soleCanvas ??= document.createElement('canvas');
      soleCanvas.width = fr[2]; soleCanvas.height = fr[3];
      const c = soleCanvas.getContext('2d', { willReadFrequently: true });
      drawPage(c, img, fr[0], fr[1], fr[2], fr[3], 0, 0, fr[2], fr[3]);
      const pixels = c.getImageData(0, 0, fr[2], fr[3]).data;
      const row = lowestOpaqueRow(pixels, fr[2], fr[3]);
      if (row >= 0) {
        contact.sole = row + 1 - fr[5];
        contact.spans = contactSpans(pixels, fr[2], row, Math.ceil(12 / k));
      }
    } catch { /* unreadable image: keep the anchor */ }
    byFrame.set(id, contact);
    return contact;
  }
  function drawShadows(ctx, fighters, cx, texturesEnabled, blood, below, fade) {
    const casts = [];
    for (const f of fighters) {
      const alpha = fighterAlpha(f) * (fade?.[f.i] ?? 1), sx = fighterX(f, cx);
      if (alpha <= 0) continue;
      const S = texturesEnabled && SPR[f.ch];
      if (!S) {
        ctx.fillStyle = 'rgba(0,0,0,' + 0.42 * alpha + ')';
        const sw = 46 * FIGHTER_SCALE * Math.max(0.45, 1 + f.y / 420);
        ctx.beginPath(); ctx.ellipse(sx, FLOOR + 4, sw, 8, 0, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      const key = spriteKey(f);
      const fr = (!blood && S.frames[key + '.clean']) || S.frames[key] || S.frames.stand;
      const k = spriteScale(S, key), img = framePage(S, f.skin, fr);
      const { sole, spans } = frameSole(img, fr, k);
      // The silhouette is mirrored about its own lowest pixel, which lies on the floor
      // or, for a pose drawn below the floor (lying), at that lowest point.
      const line = FLOOR + Math.max(0, f.y + (SPRITE_DY[key] || 0) * FIGHTER_SCALE + sole * k);
      const { squash, opacity } = shadowShape(fr[3] * k, -f.y, below - (line - FLOOR));
      casts.push({ f, sx, fr, k, line, sole, spans, squash, opacity: opacity * alpha, img });
    }
    if (!casts.length) return;
    // Scale each cast against the darkest so it is opaque in the layer: overlap is then exactly the maximum.
    const top = Math.max(...casts.map(c => c.opacity));
    shadowLayer ??= document.createElement('canvas');
    const r = phone ? 1 : SHADOW.res, lw = Math.ceil(LAYER.w * r), lh = Math.ceil(LAYER.h * r);
    if (shadowLayer.width !== lw || shadowLayer.height !== lh) { shadowLayer.width = lw; shadowLayer.height = lh; }
    const L = shadowLayer.getContext('2d');
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.globalCompositeOperation = 'source-over';
    L.clearRect(0, 0, lw, lh);
    L.imageSmoothingEnabled = true; L.imageSmoothingQuality = 'high';
    for (const { f, sx, fr, k, line, sole, squash, opacity, img } of casts) {
      L.setTransform(r, 0, 0, r, -LAYER.x * r, -LAYER.y * r);
      L.globalAlpha = opacity / top;
      L.translate(sx, line - 2);
      L.scale(f.face * k, -squash * k);
      drawPage(L, img, fr[0], fr[1], fr[2], fr[3], -fr[4], -fr[5] - sole, fr[2], fr[3]);
    }
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.globalAlpha = 1;
    L.globalCompositeOperation = 'source-in';
    const shade = L.createLinearGradient(0, (FLOOR - LAYER.y) * r, 0, (FLOOR - LAYER.y + 40) * r);
    shade.addColorStop(0, 'rgba(0,0,0,.82)');
    shade.addColorStop(1, 'rgba(0,0,0,.22)');
    L.fillStyle = shade;
    L.fillRect(0, 0, lw, lh);
    // Feather contact across the floor line. Drop it quickly on takeoff,
    // leaving the projected silhouette as the airborne landing marker.
    L.globalCompositeOperation = 'source-over';
    for (const { f, sx, fr, k, line, spans, opacity } of casts) {
      if (f.y <= -16) continue;
      L.globalAlpha = opacity / top * Math.min(1, 1 + f.y / 16);
      for (const [left, right] of spans) {
        const x = sx + f.face * k * ((left + right) / 2 - fr[4]);
        const width = (right - left) * k;
        L.setTransform(r, 0, 0, r, (x - LAYER.x) * r, (line - LAYER.y - 1) * r);
        L.scale(width * 0.56 + 5, Math.min(11, 6 + width * 0.025));
        const fade = L.createRadialGradient(0, 0, 0, 0, 0, 1);
        fade.addColorStop(0.55, '#000');
        fade.addColorStop(1, 'rgba(0,0,0,0)');
        L.fillStyle = fade;
        L.fillRect(-1, -1, 2, 2);
      }
    }
    ctx.save();
    ctx.globalAlpha = top;
    ctx.drawImage(shadowLayer, LAYER.x, LAYER.y, LAYER.w, LAYER.h);
    ctx.restore();
  }

  function drawFighter(ctx, f, cx, rt, texturesEnabled, blood, fade = 1) {
    const p = easePose(f, targetPose(f, rt)), face = f.face, sk = skinOf(f), m = f.move, look = CHARS[f.ch].look;
    const fl = f.flash > 0;
    BARE = fl || !texturesEnabled;
    const flesh = sk.skin || look.flesh;
    const C = fl ? { main: '#ffffff', dark: '#e8e8e8', flesh: '#ffffff', fleshD: '#e8e8e8', boot: '#ffffff', bootD: '#e8e8e8', wrap: '#ffffff', wrapD: '#e8e8e8', sash: '#ffffff' }
      : { main: sk.main, dark: sk.dark, flesh, fleshD: sk.skinDark || shadeHex(flesh, 0.66), boot: '#5a4032', bootD: '#33241c', wrap: '#e9dfc9', wrapD: '#a39a86', sash: sk.cape || shadeHex(sk.dark, 0.7) };
    const sx = fighterX(f, cx);
    const alpha = fighterAlpha(f) * fade;
    if (alpha <= 0) return;
    if (texturesEnabled && SPR[f.ch]) { drawSprite(ctx, f, sx, alpha, rt, blood); return; }

    const footY = l => Math.cos(l[0] * RAD) * 44 + Math.cos(l[1] * RAD) * 46;
    const lying = f.state === 'down' || f.state === 'ko';
    ctx.save();
    ctx.globalAlpha = alpha;
    let hy;
    if (lying) { ctx.translate(sx, FLOOR + f.y - 13 * FIGHTER_SCALE); ctx.rotate(-90 * RAD * face); hy = 0; }
    else if (f.state === 'launch' || (f.state === 'orbCaught' && orbRecoil(f) === 'launch')) {
      ctx.translate(sx, FLOOR + f.y - 72 * FIGHTER_SCALE);
      ctx.rotate(-RAD * face * Math.max(25, Math.min(85, 55 + f.vy * 3))); hy = 0;
    } else { ctx.translate(sx, FLOOR + f.y); hy = -Math.max(footY(p.lF), footY(p.lB)); }

    ctx.scale(FIGHTER_SCALE, FIGHTER_SCALE);
    const shx = Math.sin(p.lean * RAD) * 62 * face, shy = hy - Math.cos(p.lean * RAD) * 62;
    const hdx = shx + Math.sin(p.lean * RAD) * 20 * face, hdy = shy - Math.cos(p.lean * RAD) * 20;
    const sleeve = look.arms === 'sleeve', baggy = look.legs === 'baggy';
    const arm = (ang, front) => {
      const col = sleeve ? (front ? C.main : C.dark) : (front ? C.flesh : C.fleshD), tex = sleeve ? 'cloth' : 'skin';
      const e = seg(ctx, shx, shy + 4, ang[0], 33, 16, 12.5, face, col, tex);
      seg(ctx, e[0], e[1], ang[1], 29, 12.5, 10, face, col, tex, (c, len) => handDetail(c, len, look.hands, C, front, sk.glow));
    };
    const leg = (ang, front) => {
      const col = front ? C.main : C.dark;
      const k = seg(ctx, 0, hy, ang[0], 44, baggy ? 25 : 19, baggy ? 23 : 15, face, col, 'cloth');
      seg(ctx, k[0], k[1], ang[1], 44, baggy ? 23 : 15, baggy ? 14 : 12, face, col, 'cloth', (c, len) => bootDetail(c, len, baggy ? 15 : 27, face, front ? C.boot : C.bootD));
    };

    if (m && m.counter && f.state === 'attack' && f.mt > m.su && f.mt <= m.su + m.ac) {
      ctx.strokeStyle = sk.glow; ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(f.mt * 0.9);
      ctx.beginPath(); ctx.ellipse(face * 18, hy - 40, 46, 92, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = alpha;
    }
    if (sk.capeDark) drawCape(ctx, f, shx, shy, face, sk, rt);
    arm(p.aB, false);
    leg(p.lB, false);
    // neck
    ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(shx, shy - 2); ctx.lineTo(hdx, hdy);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 15; ctx.stroke(); ctx.strokeStyle = sleeve && look.chest === 'closed' ? C.dark : C.fleshD; ctx.lineWidth = 10; ctx.stroke();
    drawTorso(ctx, f, hy, face, p.lean, C, look, sk, rt);
    leg(p.lF, true);
    if (sk.capeDark) { // mantle over the shoulders with a clasp
      ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(shx - face * 17, shy + 3); ctx.lineTo(shx + face * 14, shy + 1);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 17; ctx.stroke(); ctx.strokeStyle = fl ? '#ffffff' : sk.cape; ctx.lineWidth = 12; ctx.stroke();
      if (!BARE && TEX.knit) { ctx.strokeStyle = TEX.knit; ctx.stroke(); }
      ctx.fillStyle = sk.glow; ctx.beginPath(); ctx.arc(shx + face * 12, shy + 3, 4, 0, Math.PI * 2); ctx.fill();
    }
    drawHead(ctx, f, hdx, hdy, face, C.main, sk, rt);
    arm(p.aF, true);
    ctx.restore();
  }

  function spriteAtlas(ch) { return SPR[ch]; }

  if (isNode) module.exports = { drawFighter, drawShadows, shadowShape, lowestOpaqueRow, contactSpans, ensureSprites, spritesIdle: spriteCache.idle, atlasFiles, spriteAtlas, spriteKey, framePage, spriteScale };
  else (globalThis.WorldBelow ??= {}).fighterRender = { drawFighter, drawShadows, shadowShape, lowestOpaqueRow, contactSpans, ensureSprites, spritesIdle: spriteCache.idle, atlasFiles, spriteAtlas, spriteKey, framePage, spriteScale };
})();
