// Counts the art files on their way and the bytes that arrive, so that the VS screen can show them, and ends stalled downloads.
(() => {
  'use strict';

  // Opened straight from the disk, a page may not fetch its files.
  const web = typeof location !== 'undefined' && location.protocol.startsWith('http') ? (src, options) => fetch(src, options) : null;

  function createLoadProgress({ createImage = () => new Image(), request = web } = {}) {
    let files = [], bytes = 0;
    const stops = new Set(); // end the downloads still running

    // Counts one file. Returns the same promise.
    function track(promise) {
      const file = { state: 'waiting' };
      files.push(file);
      promise.then(() => { file.state = 'done'; }, () => { file.state = 'failed'; });
      return promise;
    }

    // Downloads a file, counting its bytes as they arrive.
    async function download(src, options) {
      const response = await request(src, options);
      if (!response.ok) throw new Error(`File failed to load: ${src} (${response.status})`);
      const parts = [], reader = response.body.getReader();
      for (let next; !(next = await reader.read()).done;) { bytes += next.value.length; parts.push(next.value); }
      return new Blob(parts, { type: response.headers.get('content-type') ?? '' });
    }

    const showImage = (src, name) => new Promise((resolve, reject) => {
      const image = createImage(), stop = () => { image.src = ''; }; // without an address it reports an error
      stops.add(stop);
      image.onerror = () => { stops.delete(stop); reject(new Error('Image failed to load: ' + name.slice(0, 90))); };
      image.onload = () => { stops.delete(stop); resolve(image); };
      image.fetchPriority = 'high'; // ahead of the sounds
      image.src = src;
    });
    async function fetchImage(src) {
      const control = new AbortController(), stop = () => control.abort();
      stops.add(stop);
      let address;
      try { address = URL.createObjectURL(await download(src, { signal: control.signal, priority: 'high' })); }
      finally { stops.delete(stop); }
      try { return await showImage(address, src); }
      finally { URL.revokeObjectURL(address); }
    }
    // Resolves with the downloaded picture, not yet decoded.
    const loadImage = src => track(request && !src.startsWith('data:') ? fetchImage(src) : showImage(src, src));

    const count = state => files.filter(file => file.state === state).length;
    return {
      track, loadImage, download,
      snapshot: () => ({ done: count('done'), total: files.length, failed: count('failed'), bytes }),
      // Forget the files that have arrived or failed.
      reset() { files = files.filter(file => file.state === 'waiting'); },
      cancel() { for (const stop of [...stops]) stop(); }
    };
  }

  const api = { createLoadProgress, progress: createLoadProgress() };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (globalThis.WorldBelow ??= {}).loadProgress = api;
})();
