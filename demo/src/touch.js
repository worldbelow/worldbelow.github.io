// On-screen buttons for phones. They feed Player 1's keyboard reader (src/game.js).
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { ZERO } = isNode ? require('./engine/input.js') : globalThis.WorldBelow.input;
  const SECTORS = ['r', 'dr', 'd', 'dl', 'l', 'ul', 'u', 'ur'];

  // Eight equal sectors around the pad's centre, with a dead zone in the middle.
  function padDirections(dx, dy, radius) {
    if (Math.hypot(dx, dy) < 0.25 * radius) return new Set();
    return new Set(SECTORS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]);
  }

  // The arrow key for a push on the pad in a menu.
  function menuKey(dx, dy, radius) {
    if (Math.hypot(dx, dy) < 0.25 * radius) return null;
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy > 0 ? 'ArrowDown' : 'ArrowUp');
  }

  function createTouchState() {
    const held = new Map(); // finger → the actions it holds
    return {
      press: (id, action) => { held.set(id, new Set([action])); },
      move: (id, directions) => { held.set(id, directions); },
      release: id => { held.delete(id); },
      clear: () => { held.clear(); },
      raw() {
        const raw = { ...ZERO };
        for (const actions of held.values()) for (const action of actions) raw[action] = 1;
        return raw;
      }
    };
  }

  function mergeRaw(a, b) {
    const raw = {};
    for (const action in ZERO) raw[action] = a[action] || b[action] ? 1 : 0;
    if (raw.l && raw.r) raw.l = raw.r = 0;
    if (raw.u && raw.d) raw.u = raw.d = 0;
    return raw;
  }

  // A browser allows full screen only from a tap. Without it (iPhone) nothing happens.
  function createFullscreen({ document, screen }) {
    let wanted = true;
    async function enter() {
      const page = document.documentElement;
      if (document.fullscreenElement || !page.requestFullscreen) return;
      try {
        await page.requestFullscreen();
        await screen.orientation?.lock?.('landscape');
      } catch { /* refused or unsupported: play on in the page */ }
    }
    return {
      tap: async () => { if (wanted) await enter(); },
      async toggle() {
        wanted = !document.fullscreenElement;
        if (wanted) await enter(); else await document.exitFullscreen();
      }
    };
  }

  // The attacks have a controller's letters, and its colours (touch.css).
  const BUTTONS = [['orb', 'Orb'], ['hp', 'Y', 'High punch'], ['hk', 'B', 'High kick'],
    ['run', 'Run'], ['lp', 'X', 'Low punch'], ['lk', 'A', 'Low kick'], ['bl', 'Block']];

  const FIRST_REPEAT = 400, NEXT_REPEAT = 150;

  // The same controller on every screen: the pad with the fight buttons, or with Enter and
  // Back (and Costume, choosing a fighter) in menus. onKey(code, repeat) receives the menu keys.
  function createTouchControls({ document, onKey }) {
    const state = createTouchState();
    const make = (tag, name, label, text = '') => {
      const el = document.createElement(tag);
      el.className = name;
      if (tag === 'button') { el.type = 'button'; el.tabIndex = -1; el.setAttribute('aria-label', label); }
      el.textContent = text;
      return el;
    };
    const root = make('div', 'touch-controls');
    const pad = make('div', 'touch-pad'), knob = make('span', 'touch-knob'), actions = make('div', 'touch-actions');
    const pause = make('button', 'touch-pause', 'Pause', 'II');
    const menu = make('div', 'touch-menu'), enter = make('button', 'touch-enter', 'Enter', 'Enter'), back = make('button', 'touch-back', 'Back', 'Back');
    const costume = make('button', 'touch-costume', 'Change costume', 'Costume');
    menu.append(costume, enter, back);
    pad.append(knob);
    root.append(pad, actions, pause, menu);
    let shown = '', padFinger = null, mode = null, arrow = null, repeat;

    function steerMenu(next) {
      if (next === arrow) return;
      clearTimeout(repeat);
      arrow = next;
      if (!arrow) return;
      const again = () => { onKey(arrow, true); repeat = setTimeout(again, NEXT_REPEAT); };
      repeat = setTimeout(again, FIRST_REPEAT);
      onKey(arrow, false);
    }

    function steer(e) {
      const box = pad.getBoundingClientRect(), radius = box.width / 2;
      const dx = e.clientX - box.left - radius, dy = e.clientY - box.top - radius;
      const reach = Math.min(1, radius * 0.6 / (Math.hypot(dx, dy) || 1));
      knob.style.transform = `translate(${dx * reach}px, ${dy * reach}px)`;
      if (mode === 'fight') state.move(e.pointerId, padDirections(dx, dy, radius));
      else steerMenu(menuKey(dx, dy, radius));
    }
    function letGo(e) {
      if (e.pointerId !== padFinger) return;
      padFinger = null;
      knob.style.transform = '';
      steerMenu(null);
      state.release(e.pointerId);
    }
    pad.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (padFinger !== null) return;
      padFinger = e.pointerId;
      pad.setPointerCapture(e.pointerId);
      steer(e);
    });
    pad.addEventListener('pointermove', e => { if (e.pointerId === padFinger) steer(e); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, letGo);

    const buttons = BUTTONS.map(([action, text, label = text]) => {
      const button = make('button', 'touch-' + action, label, text);
      button.addEventListener('pointerdown', e => {
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        state.press(e.pointerId, action);
        button.classList.add('held');
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        button.addEventListener(type, e => { state.release(e.pointerId); button.classList.remove('held'); });
      }
      actions.append(button);
      return button;
    });
    back.addEventListener('click', () => onKey('Escape'));
    pause.addEventListener('click', () => onKey('Escape'));
    costume.addEventListener('click', () => onKey('Costume'));
    enter.addEventListener('click', () => onKey('Enter'));
    root.addEventListener('contextmenu', e => e.preventDefault()); // a long press opens no menu
    document.body.append(root);
    document.body.classList.add('touch');

    function clear() {
      state.clear();
      for (const button of buttons) button.classList.remove('held');
      // Changing a menu's screen keeps the finger on the pad, but not its repeat.
      steerMenu(null);
      padFinger = null;
      knob.style.transform = '';
    }
    return {
      raw: state.raw, clear,
      // next: 'fight', 'menu' or 'over' (a finished match before its buttons show: nothing). Runs once a frame.
      show(next, { back: canGoBack = true, loading = false, costumes = false } = {}) {
        if (next !== mode) {
          mode = next;
          clear();
          root.dataset.mode = mode;
        }
        // Writing to the page costs a style recalculation, even when nothing changes.
        const now = [mode, canGoBack, loading, costumes].join();
        if (now === shown) return;
        shown = now;
        pause.hidden = actions.hidden = mode !== 'fight';
        pad.hidden = mode === 'over';
        menu.hidden = mode !== 'menu';
        back.hidden = !canGoBack;
        costume.hidden = !costumes;
        enter.disabled = loading;
        enter.textContent = loading ? 'Loading' : 'Enter';
        enter.setAttribute('aria-label', enter.textContent);
      }
    };
  }

  const api = { padDirections, createTouchState, mergeRaw, menuKey, createFullscreen, BUTTONS, createTouchControls };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).touch = api;
})();
