// Shared presentation for the game and standalone Orb studies.
(() => {
  'use strict';
  const {tiles,ring:order,ringStep,stepRing,createSelection,createPreviewCache,drawClip} = WorldBelow.selection;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const image = src => { const img = new Image(); img.src = src; return img; };
  function createOrbView(root, {assets, hall, portraitFor, previewFor, nameFor = fighter => fighter.name, toggle, choose}) {
    const chamber = WorldBelow.chamber;

    const floor = !chamber && image('../../assets/arenas/world-heart/layers/floor.webp');
    const bg = root.querySelector('#hall').getContext('2d');
    const fx = root.querySelector('#embers').getContext('2d');
    const mist = keeperEffects.fogTexture();
    const tau = Math.PI * 2;
    let selection, animation;
    const panels = [...root.querySelectorAll('.fighter')].map((el,slot) => {
      const canvas = el.querySelector('canvas');
      el.onclick = () => toggle(slot);
      return {canvas,ctx:canvas.getContext('2d'),el};
    });
    const previews = createPreviewCache(panels,path => image(assets+path));
    const roster = root.querySelector('#roster');
    const relief = root.classList.contains('relief');
    const radius = chamber ? 291 : relief ? 290 : 326;
    const cx = chamber ? 796 : 800, cy = chamber ? 435 : 460;
    // Cut upright portraits into sectors with matching curved inner and outer edges.
    function sector(button,angle) {
      const points = [];
      for (const r of [354,226]) {
        for (let i=-10;i<=10;i++) {
          const theta = angle + (r>radius ? i : -i)*(Math.PI/order.length+.002)/10;
          const x = r*Math.sin(theta)-radius*Math.sin(angle);
          const y = radius*Math.cos(angle)-r*Math.cos(theta);
          points.push((50+x/2)+'% '+(50+y/2)+'%');
        }
      }
      button.style.clipPath = 'polygon('+points.join(',')+')';
      button.style.setProperty('--angle',angle+'rad');
    }
    const buttons = order.map((index,i) => {
      const fighter = tiles[index];
      const a = tau*i/order.length;
      const x = cx + Math.sin(a)*radius, y = cy - Math.cos(a)*radius;
      const b = document.createElement('button');
      b.className = 'soul';
      if (relief) sector(b,a);
      b.style.left = x/16+'%';
      b.style.top = y/9+'%';
      b.setAttribute('aria-label',nameFor(fighter));
      // Use the approved face and scenery from the selection roster, never a VS cutout.
      b.type = 'button';
      b.dataset.fighter = fighter.id;
      const portrait = portraitFor ? image(portraitFor(fighter)) : image(fighter.portrait);
      portrait.alt = '';
      const tag = document.createElement('span');
      b.append(portrait,tag);
      b.onclick = () => choose(index);
      roster.append(b);
      return {b,index,tag,x,y};
    });
    function update(labels, playable) {
      panels.forEach((p,slot) => {
        const {index,locked} = selection.player(slot);
        const fighter = tiles[index];
        const preview = previewFor ? previewFor(fighter,slot) : fighter;
        if (p.fighter !== preview) {
          previews.pick(p,preview);
          p.start = performance.now();
          p.el.querySelector('strong').textContent = nameFor(fighter);
          p.el.classList.toggle('long',nameFor(fighter).length>8);
        }
        p.el.classList.toggle('locked',locked);
        const available = !playable || playable.has(fighter.id);
        const label = labels[slot] + (available ? '' : ' · Coming soon');
        p.el.querySelector('small').textContent = label + (locked ? '  ◆' : '');
        p.el.setAttribute('aria-label',label+' · '+nameFor(fighter));
        p.el.setAttribute('aria-disabled',!available);
        p.el.setAttribute('aria-pressed',locked);
      });
      buttons.forEach(({b,index,tag}) => {
        const one = selection.player(0).index === index, two = selection.player(1).index === index;
        b.classList.toggle('one',one);
        b.classList.toggle('two',two);
        const second = labels[1] === 'Player 2' ? 'P2' : labels[1];
        tag.textContent = one && two ? 'P1 + '+second : one ? 'P1' : two ? second : '';
        b.setAttribute('aria-label',[nameFor(tiles[index]),tag.textContent,
          playable && !playable.has(tiles[index].id) ? 'coming soon' : ''].filter(Boolean).join(', '));
      });
    }
    let pulse = -Infinity;
    function glow(ctx,x,y,r,color,alpha) {
      const g = ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);
      g.addColorStop(1,color+'00');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.fillRect(x-r,y-r,2*r,2*r);
    }
    let orb;
    function frame(now) {
      const t = motion.matches ? 0 : now/1000;
      const flash = motion.matches ? 0 : Math.max(0,1-(now-pulse)/780);
      if (chamber && hall.naturalWidth) chamber(bg,hall,mist,t,flash,glow);
      else if (hall.naturalWidth) {
        orb ??= keeperEffects.createOrb(hall);
        bg.save();
        bg.fillStyle = '#10081d';
        bg.fillRect(0,0,1600,900);
        bg.translate(800,460);
        bg.scale(1.48,1.48);
        bg.translate(-1291,-215);
        // Reflect the ceiling into the space above the original wide painting.
        bg.save();
        bg.scale(1,-1);
        bg.drawImage(hall,0,0);
        bg.restore();
        bg.drawImage(hall,0,0);
        orb(bg,t);
        keeperEffects.rings(bg,t+3);
        bg.restore();
        const shade = bg.createLinearGradient(0,0,0,320);
        shade.addColorStop(0,'#080411fa');
        shade.addColorStop(.42,'#130923bd');
        shade.addColorStop(1,'#0a041552');
        bg.fillStyle = shade;
        bg.fillRect(0,0,1600,900);
        bg.save();
        bg.globalCompositeOperation = 'lighter';
        glow(bg,800,460,360,'#ff9824',.32+.08*Math.sin(t*2)+flash*.5);
        glow(bg,800,460,160,'#fff095',.17+flash*.66);
        bg.restore();
        if (floor.naturalWidth) bg.drawImage(floor,-150,670,1900,231);
        bg.save();
        bg.globalAlpha = .5;
        keeperEffects.mist(bg,mist,t,true);
        bg.restore();
      }
      panels.forEach(p => drawClip(p,motion.matches ? 0 : now-p.start));
      fx.clearRect(0,0,1600,900);
      fx.globalCompositeOperation = 'lighter';
      for (let i=0;i<125;i++) {
        const life = (i*.618+t/(4+i%6))%1;
        const x = (i*151)%1600 + 50*Math.sin(i+t*.55);
        const y = 830-life*(250+i*47%640);
        glow(fx,x,y,2+i%4,'#ffb449',Math.sin(life*Math.PI)*.85);
      }
      // Sparks travel from both portraits into the fire when a choice is made.
      panels.forEach((panel,slot) => {
        const {index,locked} = selection.player(slot);
        const {x,y} = buttons.find(b => b.index === index);
        const angle = Math.atan2(y-cy,x-cx);
        const color = slot ? '#ff8e31' : '#50eaff';
        for (let i=0;i<34;i++) {
          const life = (i*.618+t*.8)%1;
          const r = (relief || chamber ? 228 : 270)-life*(locked ? 225 : 65);
          const a = angle+Math.sin(i*74.4+life*5)*.085+life*life*(slot ? -.22 : .22);
          glow(fx,cx+Math.cos(a)*r,cy+Math.sin(a)*r,2+i%6,color,Math.sin(life*Math.PI));
        }
      });
      animation = requestAnimationFrame(frame);
    }
    function show(model) {
      selection = model;
      if (animation === undefined) animation = requestAnimationFrame(frame);
    }
    function hide() {
      cancelAnimationFrame(animation);
      animation = undefined;
      pulse = -Infinity;
      previews.clear();
    }
    return {show, hide, update, pulse(slot) { pulse = panels[slot].start = performance.now(); }};
  }
  WorldBelow.createOrbView = createOrbView;
  if (WorldBelow.lineup) return;

  // The standalone studies let both players preview and lock every design.
  const selection = createSelection({p1:'hope',p2:'mortis'});
  const view = createOrbView(document.querySelector('main'), {
    assets: '../../assets/ui/select/',
    hall: image(WorldBelow.chamber ? 'sanctuary.png' : '../../site/art/sanctuary.webp'),
    toggle,
    choose(index) {
      const slot = selection.player(0).locked ? 1 : 0;
      if (selection.player(slot).index === index) toggle(slot);
      else pick(slot,index);
    }
  });
  const update = () => view.update(['Player 1','Player 2']);
  function pick(slot,index) { if (selection.pick(slot,index)) update(); }
  function toggle(slot) {
    const locked = !selection.player(slot).locked;
    selection.setLocked(slot,locked);
    if (locked) view.pulse(slot);
    update();
  }
  addEventListener('keydown',e => {
    const k = e.code;
    if (k === 'Enter' && document.activeElement.matches('button')) return;
    const slot = k.startsWith('Arrow') || ['KeyM','KeyN'].includes(k) ? 1 : 0;
    const state = selection.player(slot);
    const step = ringStep[k];
    if (step) pick(slot,stepRing(state.index,step));
    else if (['KeyF','KeyM','Enter'].includes(k) && !e.repeat) toggle(k==='Enter' && selection.player(0).locked ? 1 : slot);
    else if (['Escape','Backspace','KeyG','KeyN'].includes(k)) {
      const side = k.startsWith('Key') ? slot : Number(selection.player(1).locked);
      if (selection.player(side).locked) toggle(side);
    } else return;
    e.preventDefault();
  });
  view.show(selection);
  update();
})();
