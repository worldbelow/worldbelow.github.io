// Keeps only the sprite atlases for the fighters in the current match.
// ensure(ids) loads what is missing and releases everything else, so memory use
// does not grow with the roster. Loading is injected so Node tests can fake it.
(() => {
  'use strict';

  function createSpriteCache({ store, load, release = () => {}, warn = () => {} }) {
    const pending = new Map();
    let wanted = new Set();

    function one(ch) {
      if (store[ch]) return Promise.resolve(true);
      if (pending.has(ch)) return pending.get(ch);
      const job = Promise.resolve().then(() => load(ch)).then(entry => {
        pending.delete(ch);
        if (!entry) return false;            // no sprite set: code-drawn fighter
        if (!wanted.has(ch)) { release(entry); return false; } // dropped while loading
        store[ch] = entry;
        return true;
      }, error => {
        pending.delete(ch);
        warn('Sprite atlas for ' + ch + ' failed to load; using the drawn figure.', error);
        return false;
      });
      pending.set(ch, job);
      return job;
    }

    // Resolves to { id: true | false } once every requested fighter is ready
    // (true = sprite art in use). The newest call decides what stays loaded.
    function ensure(ids) {
      wanted = new Set(ids);
      for (const ch of Object.keys(store)) {
        if (!wanted.has(ch)) { release(store[ch]); delete store[ch]; }
      }
      const list = [...wanted];
      return Promise.all(list.map(one)).then(results => Object.fromEntries(list.map((ch, i) => [ch, results[i]])));
    }

    return { ensure, loaded: ch => !!store[ch], loading: () => pending.size > 0,
      idle: () => Promise.all(pending.values()) };
  }

  const api = { createSpriteCache };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (globalThis.WorldBelow ??= {}).spriteCache = api;
})();
