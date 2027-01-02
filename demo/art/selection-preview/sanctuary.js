// The sanctuary painting is 1672 x 941. Only the fire inside its lip turns.
WorldBelow.chamber = (() => {
  let core;
  function fire(hall) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 450;
    const brush = tile.getContext('2d');
    brush.drawImage(hall,225-832,225-456);
    const fade = brush.createRadialGradient(225,225,174,225,225,225);
    fade.addColorStop(0,'black');
    fade.addColorStop(1,'transparent');
    brush.globalCompositeOperation = 'destination-in';
    brush.fillStyle = fade;
    brush.fillRect(0,0,450,450);
    return tile;
  }
  return (ctx,hall,mist,t,flash,glow) => {
    core ??= fire(hall);
    ctx.drawImage(hall,0,0,1600,900);
    ctx.save();
    ctx.translate(796,436);
    ctx.rotate(t*Math.PI/12);
    ctx.drawImage(core,-215,-215,430,430);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx,796,436,328,'#ff9628',.06+.05*Math.sin(t*1.8)+flash*.66);
    for (const x of [230,1370]) {
      glow(ctx,x,189,220,'#a586ff',.12+.07*Math.sin(t*1.2+x));
    }
    ctx.globalAlpha = .34;
    ctx.translate(0,65);
    keeperEffects.mist(ctx,mist,t,true);
    ctx.restore();
  };
})();
