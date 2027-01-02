// Assemble the game for the browser and preserve the headless Node entry point.
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { MOVES } = isNode ? require('./data/moves.js') : globalThis.WorldBelow.moves;
  const { CHARS } = isNode ? require('./data/fighters.js') : globalThis.WorldBelow.fighters;
  const { STAGES } = isNode ? require('./data/stages.js') : globalThis.WorldBelow.stages;
  const { keys, KEYMAP, keysRaw } = isNode ? require('./keyboard.js') : globalThis.WorldBelow.keyboard;
  const { createMatch } = isNode ? require('./engine/match.js') : globalThis.WorldBelow.match;
  const { render } = isNode ? require('./render/index.js') : globalThis.WorldBelow.renderer;

  const options = { readPlayer: keysRaw };
  let controls, touch;
  if (!isNode) {
    const { Snd } = globalThis.WorldBelow.audio;
    const { createTouchControls, mergeRaw } = globalThis.WorldBelow.touch;
    if (globalThis.WorldBelow.artSet.phone) {
      touch = createTouchControls({ document, onKey: (code, repeat) => touch.onKey(code, repeat) });
    }
    // Touch plays as Player 1's keyboard.
    controls = globalThis.WorldBelow.gamepad.createControls(player => (touch && player === 0 ? mergeRaw(keysRaw(0), touch.raw()) : keysRaw(player)));
    options.readPlayer = controls.readPlayer;
    options.playSound = (id, level) => Snd.cue(id, level);
    options.traits = globalThis.WorldBelow.edition.traits;
    options.say = line => Snd.say(line);
  }
  const match = createMatch(options);
  const draw = (ctx, options) => {
    if (!isNode) {
      // The music drops away while Hui's Orb holds the arena still, and returns as the white clears.
      const { orb } = match.game, owner = orb?.phase === 'combo' ? match.game.f[orb.owner] : null, attack = owner?.move?.orb;
      globalThis.WorldBelow.audio.Snd.hush(!!attack?.hush && owner.mt < attack.flash.clear);
    }
    render(ctx, match.game, options);
  };

  if (isNode) {
    const { game, cfg, tick, setMode, resetMatch } = match;
    module.exports = { game, cfg, tick, render: draw, setMode, resetMatch, MOVES, CHARS, STAGES, keys, KEYMAP };
  } else {
    globalThis.WorldBelow.browser.boot({ ...match, render: draw, controls, touch });
  }
})();
