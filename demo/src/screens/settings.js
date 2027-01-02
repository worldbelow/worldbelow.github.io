// Settings screen: category carousel on the left, the chosen category on the right.
// Opened from the pause menu (over the frozen fight,
// with a Moves category for whoever paused) or from the title screen.
// Keyboard: W/S or ↑/↓ choose, D/→/Enter open, A/D or ←/→ change a value or tab,
// Q/E tab, PgUp/PgDn page, Backspace or Esc back.
// Controller: D-pad or left stick choose (held directions repeat), A open, B back,
// LB/RB tab, LT/RT page, right stick scrolls, Menu closes.
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { CHARS } = isNode ? require('../data/fighters.js') : globalThis.WorldBelow.fighters;
  const { drawInput } = isNode ? require('./glyphs.js') : globalThis.WorldBelow.glyphs;
  const { DEVICES, TABS, moveList, displayName } = isNode ? require('../data/controls.js') : globalThis.WorldBelow.controls;

  const INPUTS = [['keyboard', 'Keyboard'], ['1', 'Controller 1'], ['2', 'Controller 2']];
  const ON_OFF = [[true, 'On'], [false, 'Off']];
  const CATEGORIES = [
    { id: 'moves', label: 'Moves', fightOnly: true },
    { id: 'controls', label: 'Controls', rows: [
      { key: 'inputP1', name: 'Player 1 input', choices: INPUTS },
      { key: 'inputP2', name: 'Player 2 input', choices: INPUTS },
      { key: 'keys2', name: '2 Players keys', choices: [['numpad', 'Number pad'], ['laptop', 'Laptop']], keyboardOnly: true,
        help: 'Laptop, for 2 Players only. Player 1: W A S D, R T F G, H, Y, Space. Player 2: arrows, I O K L, ;, P, /.' },
    ] },
    { id: 'match', label: 'Match', rows: [
      { key: 'diff', name: 'CPU difficulty', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['deadly', 'Deadly']] },
      { key: 'roundTime', name: 'Round time', help: 'Round time and rounds to win apply from the next round.',
        choices: [[30, '30 seconds'], [60, '60 seconds'], [99, '99 seconds'], [0, 'No limit']] },
      { key: 'winRounds', name: 'Rounds to win', choices: [[1, '1 · single round'], [2, '2 · best of 3'], [3, '3 · best of 5']] },
      { key: 'speed', name: 'Tempo', meter: { min: 0.7, max: 1.4, step: 0.05 } },
    ] },
    { id: 'audio', label: 'Audio', rows: [
      { key: 'vol', name: 'Volume', meter: { min: 0, max: 1, step: 0.05 } },
      { key: 'music', name: 'Music', choices: ON_OFF, help: 'Music includes the round gong.' },
      { key: 'sfx', name: 'Sound effects', choices: ON_OFF, help: 'Sound effects include the announcer.' },
    ] },
    { id: 'display', label: 'Display', rows: [
      { key: 'blood', name: 'Blood', choices: ON_OFF },
      { key: 'fullscreen', name: 'Fullscreen', action: 'Toggle' },
    ] },
  ];
  const categoriesFor = (context, touch = false) => CATEGORIES.filter(c => context === 'fight' || !c.fightOnly)
    .map(c => (touch && c.rows ? { ...c, rows: c.rows.filter(r => !r.keyboardOnly) } : c));

  // Next value of an option row: choices wrap, meters clamp to their range.
  function stepOption(row, value, dir) {
    if (row.meter) {
      const { min, max, step } = row.meter;
      return Math.round(Math.max(min, Math.min(max, value + dir * step)) * 100) / 100;
    }
    const n = row.choices.length, i = Math.max(0, row.choices.findIndex(([v]) => v === value));
    return row.choices[(i + dir + n) % n][0];
  }
  // Lit segments of a ten-segment meter.
  const meterFill = (row, value) => Math.round((value - row.meter.min) / (row.meter.max - row.meter.min) * 10);

  const PAGE = 5;
  const PAD_ACTIONS = { u: 'up', d: 'down', l: 'left', r: 'right', lk: 'ok', hk: 'back', run: 'prev', orb: 'next',
    lt: 'pageUp', bl: 'pageDown', menu: 'close' };
  const REPEATS = new Set(['up', 'down', 'left', 'right', 'pageUp', 'pageDown']);
  const FIRST_REPEAT = 350, NEXT_REPEAT = 110;
  const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right', Enter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back',
    KeyQ: 'prev', KeyE: 'next', PageUp: 'pageUp', PageDown: 'pageDown' };

  // get(key) reads a setting, set(key, value) applies it, label(key, value, text) may
  // rename a choice (controller connection state), act(key) runs an action row.
  // swoosh(held) sounds when the player moves to another category, row or tab, or changes a value.
  function createSettings({ root, touch = false, get, set, label = (key, value, text) => text, act, swoosh = () => {}, onClose }) {
    const $ = sel => root.querySelector(sel);
    const frame = $('.screen-frame');
    const state = { open: false, context: 'title', device: 'p1', keyDevice: 'p1', fighter: null, cat: 0, focus: 'carousel', tab: 0, row: 0 };
    const held = new Map();

    const cats = () => categoriesFor(state.context, touch);
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

    // ---------- Glyphs ----------
    const inputs = (steps, into) => drawInput(steps, into, state.device);
    function moveRow(m) {
      const row = el('div', 'move'), input = el('div', 'input');
      row.appendChild(el('div', 'name', m.label));
      if (m.tag) input.appendChild(el('span', 'tag', m.tag));
      inputs(m.input, input);
      if (m.then) { input.appendChild(el('span', 'then', '»')); inputs(m.then, input); }
      row.appendChild(input);
      if (m.note) row.appendChild(el('div', 'note', m.note));
      return row;
    }

    // ---------- Panels ----------
    function renderMoves(body) {
      const list = moveList(state.fighter)[TABS[state.tab][0]];
      for (const group of list) {
        body.appendChild(el('div', 'group-head', group.group));
        group.rows.forEach(m => body.appendChild(moveRow(m)));
        if (group.footer) body.appendChild(el('div', 'footer-note', group.footer));
      }
      const sided = list.some(g => g.rows.some(m => [...m.input, ...(m.then ?? [])].flat().some(t => t === 'F' || t === 'B')));
      if (!sided) return;
      const facing = el('div', 'facing'), glyph = DEVICES[state.device].glyph;
      facing.append('Shown facing right. When facing left, swap ', el('b', null, glyph('B')), ' and ', el('b', null, glyph('F')), '.');
      body.appendChild(facing);
    }
    function renderOptions(body, cat) {
      cat.rows.forEach((r, index) => {
        const row = el('div', 'opt'), value = el('div', 'value');
        row.appendChild(el('div', 'name', r.name));
        if (r.action) row.appendChild(el('div', 'action', r.action));
        else if (r.meter) {
          value.classList.add('meter-row');
          const meter = el('div', 'meter'), v = get(r.key), lit = meterFill(r, v);
          for (let i = 0; i < 10; i++) meter.appendChild(el('i', i < lit ? 'on' : ''));
          value.append(el('span', 'arrow', '◀'), meter, el('span', 'arrow', '▶'), el('span', 'pct', Math.round(v * 100) + '%'));
          row.appendChild(value);
        } else {
          const v = get(r.key), choice = r.choices.find(([c]) => c === v) ?? r.choices[0];
          value.append(el('span', 'arrow', '◀'), el('span', 'text', label(r.key, choice[0], choice[1])), el('span', 'arrow', '▶'));
          row.appendChild(value);
        }
        if (r.help) row.appendChild(el('div', 'help', r.help));
        row.addEventListener('click', () => sounding(() => { state.focus = 'panel'; state.row = index; change(1); }));
        body.appendChild(row);
      });
    }

    function render() {
      const list = cats();
      state.cat = Math.min(state.cat, list.length - 1);
      const cat = list[state.cat];
      frame.dataset.focus = state.focus;
      frame.dataset.context = state.context;

      // Carousel slots, exactly as the title menu.
      const menu = $('.st-menu');
      if (menu.children.length !== list.length || menu.dataset.context !== state.context) {
        menu.textContent = ''; menu.dataset.context = state.context;
        list.forEach((c, i) => {
          const b = el('button', null, c.label); b.type = 'button'; b.tabIndex = -1;
          b.addEventListener('click', () => {
            if (state.cat === i && state.focus === 'carousel') return sounding(() => action('ok'));
            sounding(() => { state.cat = i; state.focus = 'carousel'; state.row = 0; state.tab = 0; render(); });
          });
          menu.appendChild(b);
        });
      }
      globalThis.WorldBelow.title.layoutCarousel(Array.from(menu.children), state.cat);

      const ch = state.fighter && CHARS[state.fighter];
      $('.st-heading').textContent = cat.id === 'moves' ? `${displayName(ch)}’s moves` : cat.label;
      const tabs = $('.st-tabs'); tabs.hidden = cat.id !== 'moves'; tabs.textContent = '';
      if (cat.id === 'moves') TABS.forEach(([, name], i) => {
        const t = el('button', 'tab', name); t.type = 'button'; t.tabIndex = -1;
        t.setAttribute('role', 'tab'); t.setAttribute('aria-selected', String(i === state.tab));
        t.addEventListener('click', () => sounding(() => { state.tab = i; state.row = 0; state.focus = 'panel'; render(); }));
        tabs.appendChild(t);
      });
      const portrait = $('.st-portrait');
      portrait.hidden = cat.id !== 'moves';
      if (!portrait.hidden && portrait.dataset.id !== state.fighter) {
        portrait.dataset.id = state.fighter; portrait.alt = ch.name;
        portrait.src = `assets/ui/moves/${state.fighter}.webp`;
      }

      const body = $('.st-body'); body.textContent = '';
      if (cat.id === 'moves') renderMoves(body); else renderOptions(body, cat);
      const rows = Array.from(body.querySelectorAll('.move, .opt'));
      state.row = Math.max(0, Math.min(state.row, rows.length - 1));
      if (state.focus === 'panel' && rows[state.row]) {
        rows[state.row].dataset.focus = '';
        // The first row shows its group heading; the last move also shows the notes below it.
        if (state.row === 0) body.scrollTop = 0;
        else if (state.row === rows.length - 1 && cat.id === 'moves') body.scrollTop = body.scrollHeight;
        else rows[state.row].scrollIntoView({ block: 'nearest' });
      } else body.scrollTop = 0;
    }

    // ---------- Input ----------
    // Runs one input, and sounds if it moved the choice or changed a value.
    function sounding(input, held) {
      const now = () => {
        const { cat, row, tab, focus } = state, chosen = focus === 'panel' && cats()[cat].rows?.[row];
        return [cat, row, tab, focus, chosen && !chosen.action ? get(chosen.key) : ''].join('|');
      };
      const before = now();
      input();
      if (state.open && now() !== before) swoosh(held);
    }
    function change(dir) {
      const cat = cats()[state.cat];
      if (cat.id === 'moves') { state.tab = (state.tab + dir + TABS.length) % TABS.length; state.row = 0; return render(); }
      const r = cat.rows[state.row];
      if (r?.action) act(r.key);
      else if (r) set(r.key, stepOption(r, get(r.key), dir));
      render();
    }
    function action(name) {
      const n = cats().length, moves = cats()[state.cat].id === 'moves';
      if (name === 'close') return onClose();
      if (moves && (name === 'prev' || name === 'next')) { state.focus = 'panel'; return change(name === 'prev' ? -1 : 1); }
      if (state.focus === 'carousel') {
        if (name === 'up' || name === 'down') { state.cat = (state.cat + (name === 'up' ? -1 : 1) + n) % n; state.tab = 0; state.row = 0; }
        else if (name === 'right' || name === 'ok') { state.focus = 'panel'; state.row = 0; }
        else if (name === 'back') return onClose();
        else return;
      } else {
        if (name === 'up') state.row--;
        else if (name === 'down') state.row++;
        else if (name === 'pageUp') state.row = Math.max(0, state.row - PAGE);
        else if (name === 'pageDown') state.row += PAGE;
        else if (name === 'left' || name === 'prev') return change(-1);
        else if (name === 'right' || name === 'next' || name === 'ok') return change(1);
        else if (name === 'back') state.focus = 'carousel';
        else return;
      }
      render();
    }
    function useDevice(device) {
      if (state.device === device) return;
      state.device = device; render();
    }

    function key(e) {
      const name = KEYS[e.code];
      if (!name || e.ctrlKey || e.altKey || e.metaKey) return false;
      e.preventDefault();
      useDevice(state.keyDevice);
      sounding(() => action(name), e.repeat);
      return true;
    }
    // Called once per frame with the controller buttons held (src/gamepad.js action names)
    // and the right stick's vertical position.
    function pad(buttons, now, scroll = 0) {
      const names = new Set([...buttons].map(b => PAD_ACTIONS[b]).filter(Boolean));
      for (const name of [...held.keys()]) if (!names.has(name)) held.delete(name);
      for (const name of names) {
        const next = held.get(name);
        if (next === undefined) { held.set(name, now + FIRST_REPEAT); useDevice('pad'); sounding(() => action(name)); if (!state.open) return; }
        else if (REPEATS.has(name) && now >= next) { held.set(name, now + NEXT_REPEAT); sounding(() => action(name), true); }
      }
      if (Math.abs(scroll) > 0.2) { useDevice('pad'); $('.st-body').scrollTop += scroll * 14; }
    }

    // context: 'fight' or 'title'. device: 'p1', 'p2', 'touch' or 'pad' — whoever opened it.
    // fighter: that player's fighter id (fight only). category: optional id to open at.
    function show({ context, device = 'p1', fighter = null, category, buttons = [] }) {
      Object.assign(state, { open: true, context, device, fighter: fighter && CHARS[fighter] ? fighter : null, focus: 'carousel', tab: 0, row: 0 });
      if (!state.fighter && context === 'fight') state.context = 'title';
      state.keyDevice = device === 'pad' ? 'p1' : device;
      const list = cats();
      state.cat = Math.max(0, list.findIndex(c => c.id === (category ?? list[0].id)));
      if (category === 'moves') state.focus = 'panel';
      // Buttons already held when it opens do not act until released.
      held.clear();
      for (const b of buttons) if (PAD_ACTIONS[b]) held.set(PAD_ACTIONS[b], Infinity);
      root.hidden = false;
      render();
      frame.focus();
    }
    function hide() { state.open = false; root.hidden = true; held.clear(); }
    const refresh = () => { if (state.open) render(); };

    // Clicks outside the panel area do nothing; the scroll wheel works natively.
    return { show, hide, key, pad, refresh, isOpen: () => state.open, focus: () => frame.focus() };
  }

  const api = { CATEGORIES, categoriesFor, stepOption, meterFill, createSettings };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).settings = api;
})();
