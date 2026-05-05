/* ═══════════════════════════════════════════════════
   GESTURA — modes/fire.js
   Fire Energy: hand emits glowing fire trails
   Speed = flame intensity
   ═══════════════════════════════════════════════════ */

'use strict';

window.FireMode = (() => {
  let W = 0, H = 0;
  let embers = [];
  let smokeParticles = [];
  let isLowEnd = false;

  /* ── Ember particle ── */
  class Ember {
    constructor(x, y, speed, isIntense) {
      this.x  = x + (Math.random() - 0.5) * 20;
      this.y  = y + (Math.random() - 0.5) * 20;
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.7;
      const spd   = speed * (Math.random() * 0.8 + 0.4) * (isIntense ? 2.5 : 1.2);
      this.vx = Math.cos(angle) * spd;
      this.vy = Math.sin(angle) * spd - Math.random() * 2;
      this.life    = 1.0;
      this.decay   = 0.012 + Math.random() * 0.018 + (isIntense ? 0.005 : 0);
      this.radius  = isIntense ? 6 + Math.random() * 6 : 3 + Math.random() * 4;
      this.intense = isIntense;
      this.wobble  = (Math.random() - 0.5) * 0.15;
    }

    update() {
      this.vx += this.wobble;
      this.vy -= 0.05; // Rise
      this.vx *= 0.97;
      this.vy *= 0.97;
      this.x  += this.vx;
      this.y  += this.vy;
      this.life -= this.decay;
      return this.life > 0;
    }

    draw(ctx) {
      const a = this.life;
      // Color shifts from white-yellow → orange → red → transparent
      let r, g, b;
      if (a > 0.7) {
        // White-yellow core
        r = 255; g = 230 + (1 - a) * 25; b = 200 * (a - 0.7) / 0.3;
      } else if (a > 0.4) {
        r = 255; g = Math.floor(140 * a / 0.7); b = 20;
      } else {
        r = Math.floor(255 * a / 0.4); g = 20; b = 5;
      }

      const grad = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius * 2);
      grad.addColorStop(0, `rgba(${r},${g},${b},${a * 0.9})`);
      grad.addColorStop(0.5, `rgba(${r},${Math.floor(g*0.5)},${b},${a * 0.5})`);
      grad.addColorStop(1, `rgba(${r},0,0,0)`);

      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ── Smoke particle ── */
  class Smoke {
    constructor(x, y) {
      this.x = x + (Math.random() - 0.5) * 30;
      this.y = y - 20;
      this.vx = (Math.random() - 0.5) * 0.5;
      this.vy = -(Math.random() * 1.5 + 0.5);
      this.r  = 20 + Math.random() * 30;
      this.life = 1.0;
      this.decay = 0.006 + Math.random() * 0.004;
    }
    update() {
      this.x  += this.vx;
      this.y  += this.vy;
      this.r  += 0.3;
      this.vx *= 0.99;
      this.life -= this.decay;
      return this.life > 0;
    }
    draw(ctx) {
      const a = this.life * 0.06;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#888';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  /* ── Ground fire pool (when fist) ── */
  let groundFire = null;

  function spawnGroundFire(x, y) {
    groundFire = { x, y, life: 1.0 };
    for (let i = 0; i < 30; i++) {
      const gx = x + (Math.random() - 0.5) * 150;
      const gy = y + Math.random() * 30;
      embers.push(new Ember(gx, gy, 3 + Math.random() * 3, true));
    }
  }

  /* ── Public API ── */
  function init(ctx, w, h, low) {
    W = w; H = h; isLowEnd = low;
    embers = [];
    smokeParticles = [];
    groundFire = null;
  }

  function update(ctx, hand, state) {
    // Dark background with motion-blur
    ctx.fillStyle = 'rgba(5,2,2,0.35)';
    ctx.fillRect(0, 0, W, H);

    // Ambient glow on floor
    const floorGrad = ctx.createLinearGradient(0, H * 0.7, 0, H);
    floorGrad.addColorStop(0, 'rgba(255,50,0,0.0)');
    floorGrad.addColorStop(1, 'rgba(255,20,0,0.04)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Hand fire emission
    if (hand) {
      const spd = Math.min(hand.speed, 30);
      const isIntense = spd > 8 || hand.fist;
      const emitCount = isLowEnd
        ? (isIntense ? 4 : 2)
        : (isIntense ? 10 : 4);

      // Emit from fingertips + palm
      const emitPoints = isLowEnd
        ? [hand.palm]
        : [hand.palm, hand.indexTip, hand.midTip, hand.thumbTip];

      emitPoints.forEach(pt => {
        for (let i = 0; i < emitCount; i++) {
          embers.push(new Ember(pt.x, pt.y, 1 + spd * 0.15, isIntense));
        }
      });

      // Smoke (not on low-end)
      if (!isLowEnd && Math.random() < 0.3) {
        smokeParticles.push(new Smoke(hand.palm.x, hand.palm.y - 40));
      }

      // Fist = ground pound
      if (hand.fist && Math.random() < 0.1) {
        spawnGroundFire(hand.palm.x, hand.palm.y + 100);
      }

      // Palm glow
      const pGrad = ctx.createRadialGradient(hand.palm.x, hand.palm.y, 0, hand.palm.x, hand.palm.y, 60);
      pGrad.addColorStop(0, `rgba(255,120,0,${0.3 + spd * 0.01})`);
      pGrad.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(hand.palm.x, hand.palm.y, 60, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw smoke (behind embers)
    ctx.globalCompositeOperation = 'source-over';
    smokeParticles = smokeParticles.filter(s => { s.draw(ctx); return s.update(); });

    ctx.globalCompositeOperation = 'lighter';

    // Draw & update embers
    embers = embers.filter(e => {
      e.draw(ctx);
      return e.update();
    });

    // Cap particles for performance
    const maxE = isLowEnd ? 300 : 1200;
    if (embers.length > maxE) embers.splice(0, embers.length - maxE);

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function onResize(w, h) { W = w; H = h; }
  function destroy() { embers = []; smokeParticles = []; }

  return { init, update, onResize, destroy };
})();
