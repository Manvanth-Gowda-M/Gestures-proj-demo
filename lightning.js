/* ═══════════════════════════════════════════════════
   GESTURA — modes/lightning.js
   Lightning Control: arcs between fingers,
   pinch = electric blast, spread = chain lightning
   ═══════════════════════════════════════════════════ */

'use strict';

window.LightningMode = (() => {
  let W = 0, H = 0;
  let isLowEnd = false;

  /* ── Lightning bolt generator (recursive midpoint displacement) ── */
  function makeLightning(x1, y1, x2, y2, depth, spread) {
    if (depth === 0) return [{ x: x1, y: y1 }, { x: x2, y: y2 }];

    const mx = (x1 + x2) / 2 + (Math.random() - 0.5) * spread;
    const my = (y1 + y2) / 2 + (Math.random() - 0.5) * spread;

    const left  = makeLightning(x1, y1, mx, my, depth - 1, spread * 0.6);
    const right = makeLightning(mx, my, x2, y2, depth - 1, spread * 0.6);

    return [...left, ...right];
  }

  /* ── Draw a single lightning bolt ── */
  function drawBolt(ctx, pts, alpha, color, glow) {
    if (pts.length < 2) return;

    // Glow layer (fat, blurry)
    ctx.save();
    ctx.globalAlpha = alpha * 0.3;
    ctx.strokeStyle = glow || '#ffffff';
    ctx.lineWidth   = 8;
    ctx.shadowBlur  = 30;
    ctx.shadowColor = color;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    // Core bolt
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth   = 1.5;
    ctx.shadowBlur  = 15;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    // White hot core
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth   = 0.5;
    ctx.shadowBlur  = 5;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    ctx.restore();
  }

  /* ── Spark particle ── */
  class Spark {
    constructor(x, y, isBlast) {
      this.x = x; this.y = y;
      const angle = Math.random() * Math.PI * 2;
      const spd   = isBlast ? 4 + Math.random() * 8 : 1 + Math.random() * 3;
      this.vx = Math.cos(angle) * spd;
      this.vy = Math.sin(angle) * spd;
      this.life  = 1.0;
      this.decay = 0.02 + Math.random() * 0.03;
      this.r     = isBlast ? 3 + Math.random() * 4 : 1 + Math.random() * 2;
      this.color = isBlast ? '#fff176' : '#a5f3fc';
    }
    update() {
      this.vx *= 0.92;
      this.vy *= 0.92;
      this.vy += 0.08; // slight gravity
      this.x  += this.vx;
      this.y  += this.vy;
      this.life -= this.decay;
      return this.life > 0;
    }
    draw(ctx) {
      ctx.globalAlpha = this.life;
      ctx.fillStyle = this.color;
      ctx.shadowBlur = 6;
      ctx.shadowColor = this.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ── Plasma ring (blast) ── */
  class PlasmaRing {
    constructor(x, y) {
      this.x = x; this.y = y;
      this.r = 0; this.maxR = 150;
      this.life = 1.0;
    }
    update() { this.r += 8; this.life -= 0.04; return this.life > 0; }
    draw(ctx) {
      ctx.save();
      ctx.globalAlpha = this.life * 0.7;
      ctx.strokeStyle = '#a5f3fc';
      ctx.lineWidth   = 3 * this.life;
      ctx.shadowBlur  = 20;
      ctx.shadowColor = '#00f5ff';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  let sparks = [];
  let plasmaRings = [];
  let boltTimer  = 0;
  let blastCooldown = 0;

  /* ── Background storm atmosphere ── */
  function drawBackground(ctx) {
    const grad = ctx.createRadialGradient(W/2, H/2, 0, W/2, H/2, Math.max(W,H)*0.8);
    grad.addColorStop(0, 'rgba(15,5,40,1)');
    grad.addColorStop(1, 'rgba(3,3,15,1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  /* ── Ambient cloud flash ── */
  let flashAlpha = 0;

  function init(ctx, w, h, low) {
    W = w; H = h; isLowEnd = low;
    sparks = []; plasmaRings = [];
    boltTimer = 0; blastCooldown = 0; flashAlpha = 0;
  }

  function update(ctx, hand, state) {
    // Flash decay
    flashAlpha = Math.max(0, flashAlpha - 0.03);

    // Fade trail
    ctx.fillStyle = `rgba(5,2,15,0.4)`;
    ctx.fillRect(0, 0, W, H);

    drawBackground(ctx);

    // Screen flash on blast
    if (flashAlpha > 0) {
      ctx.fillStyle = `rgba(150,200,255,${flashAlpha * 0.15})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    boltTimer--;

    if (hand) {
      // — Two-finger arc bolt (index + middle extended) —
      if (hand.fingers.index && hand.fingers.middle && !hand.fingers.ring) {
        if (boltTimer <= 0) {
          const depth = isLowEnd ? 4 : 6;
          const pts   = makeLightning(
            hand.indexTip.x, hand.indexTip.y,
            hand.midTip.x, hand.midTip.y,
            depth, 30
          );
          drawBolt(ctx, pts, 0.9 + Math.random() * 0.1, '#a5f3fc', '#fff');
          boltTimer = isLowEnd ? 4 : 2;

          // Random arc to edge
          if (Math.random() < 0.2) {
            const ex = Math.random() < 0.5 ? 0 : W;
            const ey = Math.random() * H;
            const ePts = makeLightning(hand.palm.x, hand.palm.y, ex, ey, 5, 60);
            drawBolt(ctx, ePts, 0.4, '#7c3aed', '#a855f7');
          }

          // Sparks at arc midpoint
          if (!isLowEnd) {
            const mx = (hand.indexTip.x + hand.midTip.x) / 2;
            const my = (hand.indexTip.y + hand.midTip.y) / 2;
            for (let i = 0; i < 3; i++) sparks.push(new Spark(mx, my, false));
          }
        }
      }

      // — Pinch = electric blast —
      if (hand.pinch && blastCooldown <= 0) {
        const mx = (hand.thumbTip.x + hand.indexTip.x) / 2;
        const my = (hand.thumbTip.y + hand.indexTip.y) / 2;

        // Radial bolts
        const boltsCount = isLowEnd ? 6 : 12;
        for (let i = 0; i < boltsCount; i++) {
          const angle = (i / boltsCount) * Math.PI * 2;
          const ex    = mx + Math.cos(angle) * (100 + Math.random() * 100);
          const ey    = my + Math.sin(angle) * (100 + Math.random() * 100);
          const bPts  = makeLightning(mx, my, ex, ey, 4, 25);
          drawBolt(ctx, bPts, 0.8, '#fbbf24', '#ffff00');
        }

        // Plasma ring
        plasmaRings.push(new PlasmaRing(mx, my));
        flashAlpha = 0.5;

        // Sparks
        const sparkCount = isLowEnd ? 10 : 30;
        for (let i = 0; i < sparkCount; i++) sparks.push(new Spark(mx, my, true));

        blastCooldown = isLowEnd ? 30 : 20;
      }
      if (blastCooldown > 0) blastCooldown--;

      // — Open hand = chain lightning —
      if (hand.openHand && !isLowEnd) {
        if (boltTimer <= 0) {
          const tips = [hand.indexTip, hand.midTip, hand.lms[16], hand.lms[20], hand.thumbTip];
          for (let i = 0; i < tips.length - 1; i++) {
            const pts = makeLightning(tips[i].x, tips[i].y, tips[i+1].x, tips[i+1].y, 4, 20);
            drawBolt(ctx, pts, 0.6, '#4ade80', '#86efac');
          }
          // Ground bolt
          const tipRnd = tips[Math.floor(Math.random() * tips.length)];
          const gPts = makeLightning(tipRnd.x, tipRnd.y, tipRnd.x + (Math.random()-0.5)*200, H, 5, 50);
          drawBolt(ctx, gPts, 0.5, '#60a5fa', '#a5f3fc');
          boltTimer = isLowEnd ? 4 : 2;
        }
      }

      // Always: palm corona
      const coronaGrad = ctx.createRadialGradient(hand.palm.x, hand.palm.y, 0, hand.palm.x, hand.palm.y, 70);
      coronaGrad.addColorStop(0, 'rgba(165,243,252,0.25)');
      coronaGrad.addColorStop(1, 'rgba(100,100,255,0)');
      ctx.fillStyle = coronaGrad;
      ctx.beginPath();
      ctx.arc(hand.palm.x, hand.palm.y, 70, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ambient random sky lightning
    if (Math.random() < 0.005 && !hand) {
      const sx = Math.random() * W;
      const ePts = makeLightning(sx, 0, sx + (Math.random()-0.5)*200, H*0.6, 6, 80);
      drawBolt(ctx, ePts, 0.3, '#7c3aed', '#a855f7');
    }

    // Draw plasma rings
    plasmaRings = plasmaRings.filter(p => { p.draw(ctx); return p.update(); });

    // Draw sparks
    sparks = sparks.filter(s => { s.draw(ctx); return s.update(); });

    // Cap
    if (sparks.length > 500) sparks.splice(0, sparks.length - 500);

    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.shadowBlur  = 0;
  }

  function onResize(w, h) { W = w; H = h; }
  function destroy() { sparks = []; plasmaRings = []; }

  return { init, update, onResize, destroy };
})();
