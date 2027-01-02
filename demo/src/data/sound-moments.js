(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;

  /* A move field that names a sound: sfx, sfx2, or anything ending in Sfx. */
  const SOUND_FIELD = /^(sfx2?|[a-z]+Sfx)$/;

  const isPlain = v => v !== null && typeof v === 'object' && !Array.isArray(v);

  function walk(obj, path, visit) {
    for (const [name, value] of Object.entries(obj)) {
      if (isPlain(value)) walk(value, [...path, name], visit);
      else if (SOUND_FIELD.test(name) && typeof value === 'string') visit([...path, name], value);
    }
  }

  /* Fields the game never plays, so a sound made for them would never be heard: startMove plays `sfx` only for a move with `special`;
     applyHit starts an Orb combo before it plays a hit sound; the Orb title plays `orb.sfx`, and an Orb move without a title plays none. */
  function neverSounds(move, path) {
    const field = path.join('.');
    return (field === 'sfx' && !move.special) || (field === 'hitSfx' && !!move.orb) || (field === 'orb.sfx' && !move.orb?.title);
  }

  /* Every plain object of a move with a numeric `dmg` hits for itself (a projectile, a remote attack, a blast, a counter), so it has a hit moment. */
  function hitPaths(obj, path, out) {
    for (const [name, value] of Object.entries(obj)) {
      if (!isPlain(value)) continue;
      if (typeof value.dmg === 'number') out.push([...path, name, 'hitSfx']);
      hitPaths(value, [...path, name], out);
    }
    return out;
  }

  /* The engine's default for a hit: `heavy` when it launches or hits for 9 or more. A multi-hit move launches only with its last hit,
     so it is named for its first, which is the one a sound is made for.
     It holds for a first hit on a standing opponent at normal power: a fighter with `power` above 1 (Krag) can reach 9 damage with a hit named `hit`. */
  const hitFallback = hit => ((hit.launch && !hit.multi) || hit.dmg >= 9 ? 'heavy' : 'hit');

  /* Every sound moment of every move: existing fields, plus the virtual ones the
     engine plays by default when a field is absent (id: null, with its fallback). */
  function soundMoments(MOVES) {
    const out = [];
    for (const [moveId, move] of Object.entries(MOVES)) {
      const add = (path, id, fallback) => out.push({ key: `${moveId}.${path.join('.')}`, moveId, path, id, fallback });
      walk(move, [], (path, id) => { if (!neverSounds(move, path)) add(path, id, null); });
      const has = path => out.some(m => m.key === `${moveId}.${path.join('.')}`);
      const virtual = (path, fallback) => { if (!has(path) && !neverSounds(move, path)) add(path, null, fallback); };
      if (typeof move.dmg === 'number') virtual(['hitSfx'], hitFallback(move));
      for (const path of hitPaths(move, [], [])) virtual(path, hitFallback(path.slice(0, -1).reduce((o, k) => o[k], move)));
      if (isPlain(move.orb)) { virtual(['orb', 'sfx'], 'charge'); virtual(['orb', 'hitSfx'], 'heavy'); }
      if (isPlain(move.pounce)) virtual(['pounce', 'biteSfx'], 'heavy');
    }
    return out;
  }

  const warned = new Set();

  /* Assign sounds to moments in place. Objects along the path are copied first so a
     nested object shared by several moves is never changed for the others.
     What is broken warns once and is left out, so the move plays what it plays without it. */
  function applyMoments(MOVES, moments = {}, warn = console.warn) {
    if (!isPlain(moments)) { warn('The sound bank is broken: its moments are not a list by key'); return 0; }
    const byKey = new Map(soundMoments(MOVES).map(m => [m.key, m]));
    let applied = 0;
    for (const [key, id] of Object.entries(moments)) {
      const moment = byKey.get(key);
      if (!moment || typeof id !== 'string') {
        if (!warned.has(key)) { warned.add(key); warn(moment ? `Sound moment ${key} is broken in the sound bank: it names no sound` : `Unknown sound moment: ${key}`); }
        continue;
      }
      let node = MOVES[moment.moveId] = { ...MOVES[moment.moveId] };
      for (const step of moment.path.slice(0, -1)) node = node[step] = { ...node[step] };
      node[moment.path[moment.path.length - 1]] = id;
      applied++;
    }
    return applied;
  }

  const api = { SOUND_FIELD, soundMoments, applyMoments };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).soundMoments = api;
})();
