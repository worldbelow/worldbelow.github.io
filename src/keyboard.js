(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;

  const keys = {};
  const ARROWS = { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown' }, WASD = { l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS' };
  // Player 1, Player 2. laptop: for 2 Players on a keyboard without a number pad.
  const LAYOUTS = {
    numpad: [
      { ...WASD, hp: 'KeyU', hk: 'KeyI', lp: 'KeyJ', lk: 'KeyK', bl: 'KeyL', run: 'Space', orb: 'KeyO' },
      { ...ARROWS, hp: 'Numpad4', hk: 'Numpad5', lp: 'Numpad1', lk: 'Numpad2', bl: 'Numpad3', run: 'Numpad0', orb: 'Numpad6' },
    ],
    laptop: [
      { ...WASD, hp: 'KeyR', hk: 'KeyT', lp: 'KeyF', lk: 'KeyG', bl: 'KeyH', run: 'Space', orb: 'KeyY' },
      { ...ARROWS, hp: 'KeyI', hk: 'KeyO', lp: 'KeyK', lk: 'KeyL', bl: 'Semicolon', run: 'Slash', orb: 'KeyP' },
    ],
  };
  // The keys in use. Changing the layout keeps these objects, so every reader stays valid.
  const KEYMAP = LAYOUTS.numpad.map(map => ({ ...map }));
  function setLayout(name) {
    const layout = Object.hasOwn(LAYOUTS, name) ? LAYOUTS[name] : LAYOUTS.numpad;
    KEYMAP.forEach((map, player) => Object.assign(map, layout[player]));
  }
  function keysRaw(i) {
    const m = KEYMAP[i], o = {};
    for (const k in m) o[k] = keys[m[k]] ? 1 : 0;
    if (o.l && o.r) o.l = o.r = 0;
    return o;
  }

  if (isNode) module.exports = { keys, KEYMAP, LAYOUTS, setLayout, keysRaw };
  else (globalThis.WorldBelow ??= {}).keyboard = { keys, KEYMAP, LAYOUTS, setLayout, keysRaw };
})();
