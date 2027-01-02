(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { createSpriteCache } = isNode ? require('./spriteCache.js') : globalThis.WorldBelow.spriteCache;

  const { progress } = isNode ? require('./loadProgress.js') : globalThis.WorldBelow.loadProgress;
  const { artUrl, small: phoneArt, PHONE_DENSITY } = isNode ? require('./artSet.js') : globalThis.WorldBelow.artSet;

  async function loadImage(src) {
    const image = await progress.loadImage(src);
    if (image.decode) await image.decode();
    return image;
  }

  function createArenaAssets(registry, { load = loadImage, warn = console.warn, small = phoneArt, prepare = arena => arena } = {}) {
    const store = Object.create(null);
    const cache = createSpriteCache({ store, warn: (_, error) => warn('Arena assets unavailable; using the fallback floor.', error), load: async id => {
      const pack = registry?.[id];
      if (!pack) throw new Error('Missing arena pack: ' + id);
      const loadEntry = async entry => {
        const image = await load(artUrl(entry.src, small));
        const size = side => (small ? Math.ceil(side * PHONE_DENSITY) : side);
        if (image.naturalWidth !== size(entry.width) || image.naturalHeight !== size(entry.height)) {
          throw new Error('Unexpected arena image dimensions: ' + entry.name);
        }
        if (small) image.artDensity = PHONE_DENSITY;
        return { ...entry, image };
      };
      const [layers, anims] = await Promise.all([
        Promise.all(pack.layers.map(loadEntry)), Promise.all(pack.anims.map(loadEntry))
      ]);
      return prepare({ ...pack, layers, anims });
    } });
    return {
      get: id => store[id],
      idle: cache.idle,
      ensure: id => cache.ensure(id ? [id] : []).then(result => !id || result[id])
    };
  }

  const api = { createArenaAssets };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).arenaAssets = api;
})();
