// Phones use half-size copies of the large art (phone/, made by tools/build_demo.py).
// Frame data stays in full-size pixels: drawPage converts the source rectangle.
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const PHONE_DENSITY = 0.5;
  const LARGE = /^assets\/(?:arenas\/|ui\/select\/animation\/|sprites\/(?!.*-orb))/;

  // A phone or tablet has touch and no hovering pointer. ?phone=1 and ?phone=0 override it.
  function wantsPhone({ search, hoverNone, coarse }) {
    const asked = new URLSearchParams(search).get('phone');
    return asked === '1' || (asked !== '0' && hoverNone && coarse);
  }

  const artUrl = (src, small) => (small && LARGE.test(src) ? 'phone/' + src : src);

  function drawPage(ctx, image, sx, sy, sw, sh, dx, dy, dw, dh) {
    const k = image.artDensity ?? 1, cell = image.cells?.get(sx + ',' + sy + ',' + sw + ',' + sh);
    if (cell) ctx.drawImage(cell.image, sx * k - cell.x, sy * k - cell.y, sw * k, sh * k, dx, dy, dw, dh);
    else ctx.drawImage(image, sx * k, sy * k, sw * k, sh * k, dx, dy, dw, dh);
  }

  // Cut a page of poses into one small picture per frame. A phone's graphics memory cannot hold
  // the seven pages of a match (16 MB each), so drawing from them reloads pages during the fight.
  // drawPage then uses the small pictures; without them it draws from the page.
  async function cutPage(page, frames, cut = globalThis.createImageBitmap) {
    const k = page.artDensity ?? 1, cells = new Map();
    let whole;
    try {
      whole = await cut(page);
      await Promise.all(frames.map(async ([sx, sy, sw, sh]) => {
        const key = sx + ',' + sy + ',' + sw + ',' + sh;
        if (cells.has(key)) return;
        const x = Math.floor(sx * k), y = Math.floor(sy * k), cell = { x, y };
        cells.set(key, cell);
        cell.image = await cut(whole, x, y, Math.ceil((sx + sw) * k) - x, Math.ceil((sy + sh) * k) - y);
      }));
      page.cells = cells;
    } catch (error) {
      for (const cell of cells.values()) cell.image?.close();
      console.warn('Drawing from whole pages: ' + error.message);
    }
    whole?.close();
  }
  function releasePage(page) {
    for (const cell of page.cells?.values() ?? []) cell.image.close();
    delete page.cells;
  }

  // A selection animation, whose images are named from assets/ui/select/.
  function phoneClip(clip) {
    const half = values => values.map(value => value * PHONE_DENSITY);
    const page = path => '../../../phone/assets/ui/select/' + path;
    return { ...clip, cell: half(clip.cell), origin: half(clip.origin), density: 1, image: page(clip.image), secondPage: clip.secondPage && page(clip.secondPage) };
  }

  const api = { PHONE_DENSITY, wantsPhone, artUrl, drawPage, cutPage, releasePage, phoneClip };
  if (isNode) module.exports = { ...api, phone: false, small: false };
  else {
    // Only the demo is made for phones; the main game is for computers.
    const phone = !!globalThis.WorldBelow?.edition?.touch && typeof matchMedia === 'function' && typeof location === 'object' && wantsPhone({ search: location.search,
      hoverNone: matchMedia('(hover: none)').matches, coarse: matchMedia('(pointer: coarse)').matches });
    // Only the demo build has the half-size copies.
    (globalThis.WorldBelow ??= {}).artSet = { ...api, phone, small: phone && globalThis.WB_EDITION === 'demo' };
  }
})();
