// Draws an input from src/data/controls.js as key caps. Settings and the controls card share it.
(() => {
  'use strict';

  const { DEVICES } = typeof module === 'object' && module.exports ? require('../data/controls.js') : globalThis.WorldBelow.controls;
  const span = (className, text) => Object.assign(document.createElement('span'), { className, textContent: text });

  function cap(token, id) {
    const device = DEVICES[id], text = device.glyph(token), dir = 'FBDU'.includes(token);
    const c = span('cap', text);
    if (device.kind !== 'key' && ['Y', 'B', 'X', 'A'].includes(text)) { c.classList.add('face'); c.dataset.b = text; }
    else if (device.kind === 'pad') c.classList.add(dir ? 'pad-dir' : 'shoulder');
    else if (dir) c.classList.add('dir');
    else if (text.length > 1) c.classList.add('wide');
    return c;
  }
  // arrows: steps follow each other. A phone has no room for the arrows between them.
  function drawInput(steps, into, id, arrows = id !== 'touch') {
    steps.forEach((step, i) => {
      if (i && arrows) into.appendChild(span('sep', '→'));
      step.forEach((token, j) => { if (j) into.appendChild(span('sep', '+')); into.appendChild(cap(token, id)); });
    });
  }

  const api = { drawInput };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (globalThis.WorldBelow ??= {}).glyphs = api;
})();
