(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { hash } = isNode ? require('../world.js') : globalThis.WorldBelow.world;

  const TEX = {};
  function makeTextures() {
    if (typeof document === 'undefined') return;
    const mk = (size, draw) => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); draw(x, size); return x.createPattern(c, 'repeat'); };
    TEX.cloth = mk(48, (x, n) => { // diagonal weave with slubs
      x.lineWidth = 1;
      for (let i = -n; i < n * 2; i += 4) { x.strokeStyle = 'rgba(0,0,0,0.20)'; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + n, n); x.stroke(); }
      for (let i = -n; i < n * 2; i += 6) { x.strokeStyle = 'rgba(255,255,255,0.10)'; x.beginPath(); x.moveTo(i, n); x.lineTo(i + n, 0); x.stroke(); }
      for (let k = 0; k < 70; k++) { x.fillStyle = hash(k) > 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.10)'; x.fillRect(hash(k + 1) * n, hash(k + 2) * n, 2, 1); }
    });
    TEX.knit = mk(48, (x, n) => { // rows of knitted stitches
      x.lineWidth = 1.5; x.lineCap = 'round';
      for (let r = 0; r < n; r += 6) for (let c = (r / 6 % 2) * 3; c < n; c += 6) {
        x.strokeStyle = 'rgba(0,0,0,0.26)'; x.beginPath(); x.moveTo(c, r); x.lineTo(c + 3, r + 5); x.lineTo(c + 6, r); x.stroke();
        x.strokeStyle = 'rgba(255,255,255,0.13)'; x.beginPath(); x.moveTo(c + 1, r + 1); x.lineTo(c + 3, r + 4); x.stroke();
      }
    });
    TEX.skin = mk(48, (x, n) => { // pores, freckles and faint muscle striation
      for (let k = 0; k < 110; k++) { x.fillStyle = hash(k * 3) > 0.35 ? 'rgba(0,0,0,0.13)' : 'rgba(255,255,255,0.12)'; x.fillRect(hash(k + 11) * n, hash(k + 23) * n, 1.5, 1.5); }
      x.strokeStyle = 'rgba(0,0,0,0.07)'; x.lineWidth = 1;
      for (let k = 0; k < 7; k++) { const px = hash(k + 40) * n; x.beginPath(); x.moveTo(px, 0); x.quadraticCurveTo(px + 4, n / 2, px, n); x.stroke(); }
    });
    TEX.leather = mk(48, (x, n) => { // blotches, scuffs and creases
      for (let k = 0; k < 26; k++) { x.fillStyle = 'rgba(0,0,0,' + (0.08 + hash(k) * 0.14) + ')'; x.beginPath(); x.arc(hash(k + 5) * n, hash(k + 9) * n, 2 + hash(k + 2) * 4, 0, Math.PI * 2); x.fill(); }
      x.strokeStyle = 'rgba(255,255,255,0.16)'; x.lineWidth = 1;
      for (let k = 0; k < 14; k++) { const px = hash(k + 60) * n, py = hash(k + 70) * n; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 5 + hash(k) * 5, py + (hash(k + 3) - 0.5) * 4); x.stroke(); }
    });
    TEX.stone = mk(96, (x, n) => { // worn flagstones
      for (let k = 0; k < 260; k++) { x.fillStyle = hash(k * 7) > 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.07)'; x.fillRect(hash(k + 3) * n, hash(k + 17) * n, 1 + hash(k) * 3, 1); }
      x.strokeStyle = 'rgba(0,0,0,0.28)'; x.lineWidth = 1;
      for (let k = 0; k < 5; k++) { let px = hash(k + 80) * n, py = hash(k + 90) * n; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 4; j++) { px += 6 + hash(k * 9 + j) * 10; py += (hash(k * 5 + j) - 0.5) * 5; x.lineTo(px, py); } x.stroke(); }
    });
  }

  if (isNode) module.exports = { TEX, makeTextures };
  else (globalThis.WorldBelow ??= {}).textures = { TEX, makeTextures };
})();
