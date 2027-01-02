(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { ZERO } = isNode ? require('./engine/input.js') : globalThis.WorldBelow.input;
  const SOURCES = ['keyboard', '1', '2'];
  // Browser standard layout. A and B double as confirm and back in menus.
  // LT only pages menus; gameplay reads the actions in ZERO.
  const BUTTON = { lk: 0, hk: 1, lp: 2, hp: 3, run: 4, orb: 5, lt: 6, bl: 7, view: 8, menu: 9 };
  const DIRECTIONS = { u: 12, d: 13, l: 14, r: 15 };
  const AXIS_THRESHOLD = 0.5;
  // Linux drivers (Firefox always, Chrome with xpadneo/Bluetooth) expose Xbox pads
  // without the standard mapping. Button order depends on the connection:
  // USB/xpad is dense; Bluetooth HID leaves gaps at 2, 5, 8 and 9.
  const RAW_BUTTON = { lk: 0, hk: 1, lp: 2, hp: 3, run: 4, orb: 5, view: 6, menu: 7 };
  const BT_BUTTON = { lk: 0, hk: 1, lp: 3, hp: 4, run: 6, orb: 7, view: 10, menu: 11 };
  const isBluetoothXbox = pad => /xbox/i.test(pad.id) && pad.buttons.length >= 15;

  // Axis order is not stable across Firefox sessions, and Firefox reports every axis
  // as 0 until it first moves, so axes are classified by behaviour, not position.
  // The d-pad hat only ever reports exactly -1, 0 or 1 and springs back to 0;
  // triggers sweep through in-between values and rest at -1 once used. A trigger
  // tapped faster than one poll shows only 1 and -1, so a direct jump between the
  // two extremes marks a trigger, and an axis counts as the hat only once it has
  // returned from ±1 to 0 (the first d-pad press of a session is spent on that).
  // Axes 0/1 are always the left stick. Sticks, triggers and hat fit in the first
  // eight axes; later ones (xpadneo's profile selector) are ignored.
  // An axis is ignored until classified, so a wrong guess can never hold an input.
  const MAX_AXES = 8;
  const isDiscrete = v => Math.abs(v - Math.round(v)) < 0.02;
  function observe(axes, info) {
    for (let i = 2; i < Math.min(axes.length, MAX_AXES); i++) {
      const v = axes[i], a = info[i] ??= { analog: false, hat: false, min: 0, last: 0 };
      if (!isDiscrete(v) || (!a.hat && Math.abs(v - a.last) > 1.5)) { a.analog = true; a.hat = false; }
      else if (!a.analog && Math.abs(v) < 0.02 && Math.abs(a.last) > 0.98) a.hat = true;
      a.min = Math.min(a.min, v);
      a.last = v;
    }
  }

  function readPad(pad, layout) {
    const down = index => pad.buttons[index]?.pressed || pad.buttons[index]?.value >= 0.5;
    const [x = 0, y = 0] = pad.axes;
    const axis = { l: -x, r: x, u: -y, d: y };
    const held = new Set();
    const standard = pad.mapping === 'standard';
    const buttons = standard ? BUTTON : isBluetoothXbox(pad) ? BT_BUTTON : RAW_BUTTON;
    for (const [action, button] of Object.entries(buttons)) if (down(button)) held.add(action);
    if (layout) {
      // Either trigger blocks once it has shown its -1 rest and is past the midpoint.
      const hats = [];
      layout.forEach((a, i) => {
        if (!a) return;
        if (a.hat) hats.push(i);
        else if (a.analog && a.min <= -0.9 && pad.axes[i] > 0) held.add('bl');
      });
      // The hat is an x/y pair on an even/odd index (4/5 or 6/7 in every known
      // layout), so one identified axis locates both. A pair whose other axis has
      // proved analog was a wrong guess (such as a stick flicked to its edge), so
      // the first pair with no analog axis is used.
      const x = hats.map(i => i & ~1).find(x => x >= 2 && !layout[x]?.analog && !layout[x + 1]?.analog) ?? -1;
      const [hx, hy] = x >= 0 ? [pad.axes[x] ?? 0, pad.axes[x + 1] ?? 0] : [0, 0];
      for (const [action, v] of Object.entries({ l: -hx, r: hx, u: -hy, d: hy })) axis[action] = Math.max(axis[action], v);
    }
    for (const [action, button] of Object.entries(DIRECTIONS)) {
      if ((standard && down(button)) || axis[action] >= AXIS_THRESHOLD) held.add(action);
    }
    return held;
  }

  function makeSlot() {
    return { index: null, id: '', layout: null, held: new Set(), blocked: new Set(), active: new Set(), pressed: new Set(), prime: true, scroll: 0 };
  }

  function createControls(readKeyboard) {
    const slots = [makeSlot(), makeSlot()];
    const assignment = ['keyboard', 'keyboard'];

    function clear(slot) {
      slot.blocked = new Set(slot.held);
      slot.active.clear();
      slot.pressed.clear();
    }

    function poll(gamepads) {
      const pads = new Map();
      for (const pad of gamepads) {
        if (pad?.connected) pads.set(pad.index, pad);
      }
      // Keep an existing pad in its slot when the other one disconnects.
      for (const slot of slots) {
        const pad = pads.get(slot.index);
        if (pad && pad.id === slot.id) pads.delete(slot.index);
        else if (slot.index !== null) Object.assign(slot, makeSlot());
      }
      for (const slot of slots) {
        if (slot.index !== null || !pads.size) continue;
        const pad = pads.values().next().value;
        slot.index = pad.index;
        slot.id = pad.id;
        pads.delete(pad.index);
      }
      for (const slot of slots) {
        if (slot.index === null) continue;
        const pad = gamepads[slot.index];
        if (pad.axes.length > 4) observe(pad.axes, slot.layout ??= []);
        slot.held = readPad(pad, slot.layout);
        // Right stick vertical, for scrolling menus. Only the standard layout places it reliably.
        slot.scroll = pad.mapping === 'standard' ? pad.axes[3] ?? 0 : 0;
        if (slot.prime) { slot.blocked = new Set(slot.held); slot.prime = false; }
        for (const action of slot.blocked) if (!slot.held.has(action)) slot.blocked.delete(action);
        const active = new Set([...slot.held].filter(action => !slot.blocked.has(action)));
        // Opposing directions cancel even if they come from different controls.
        for (const [a, b] of [['l', 'r'], ['u', 'd']]) {
          if (slot.held.has(a) && slot.held.has(b)) { active.delete(a); active.delete(b); }
        }
        slot.pressed = new Set([...active].filter(action => !slot.active.has(action)));
        slot.active = active;
      }
    }

    const connected = source => slots[Number(source) - 1]?.index != null;
    const usesKeyboard = player => !connected(assignment[player]);
    const pressed = source => slots[Number(source) - 1]?.pressed;
    const held = source => slots[Number(source) - 1]?.active;
    const scroll = source => slots[Number(source) - 1]?.scroll ?? 0;

    function assign(player, source) {
      if (!SOURCES.includes(source)) source = 'keyboard';
      if (source !== 'keyboard' && assignment[1 - player] === source) assignment[1 - player] = assignment[player];
      assignment[player] = source;
      slots.forEach(clear);
    }

    function readPlayer(player) {
      if (usesKeyboard(player)) return readKeyboard(player);
      const { active } = slots[Number(assignment[player]) - 1];
      const raw = { ...ZERO };
      for (const action in raw) raw[action] = Number(active.has(action));
      return raw;
    }

    return {
      poll, connected, usesKeyboard, pressed, held, scroll, assign, readPlayer,
      // Debug only: how each axis of a controller slot has been classified.
      describe: source => (slots[Number(source) - 1]?.layout ?? []).map((a, i) => a && (a.analog || a.hat)
        ? i + ':' + (a.hat ? 'dpad' : a.min <= -0.9 ? 'trigger' : 'analog?') : '').filter(Boolean).join(' ') || 'none yet',
      source: player => assignment[player],
      // A reconnect can renumber axes, so forget everything learned about that pad.
      forget: index => slots.forEach(slot => { if (slot.index === index) Object.assign(slot, makeSlot()); }),
      clear: () => slots.forEach(clear),
      suspend: () => slots.forEach(slot => { clear(slot); slot.prime = true; }),
    };
  }

  const api = { createControls };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).gamepad = api;
})();
