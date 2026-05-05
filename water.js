/* ═══════════════════════════════════════════════════
   GESTURA — modes/water.js
   Water Flow: ripples, fluid trails, vortex on fist
   ═══════════════════════════════════════════════════ */

'use strict';

window.WaterMode = (() => {
  let W = 0, H = 0;
  let isLowEnd = false;

  /* ── Ripple ring ── */
  class Ripple {
    constructor(x, y, strength = 1) {
      this.x = x; this.y = y;
      this.r    = 5;
      this.maxR = 80 + strength * 60;
      this.life = 1.0;
      this.decay= 0.012 + Math.random() * 0.006;
      this.color= strength > 1.5 ? '#3b82f6' : '#00f5ff';
    }
    update() {
      this.r    = this.r + (this.maxR - this.r) * 0.05 + 1;
      this.life -= this.decay;
      return this.life > 0;
    }
    draw(ctx) {
      ctx.globalAlpha = this.life * 0.6;
      ctx.strokeStyle = this.color;
      ctx.lineWidth   = this.life * 2.5;
      ctx.shadowBlur  = 12;
      ctx.shadowColor = this.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  /* ── Water droplet trail ── */
  class Drop {
    constructor(x, y, vx, vy) {
      this.x = x; this.y = y;
      this.vx = vx; this.vy = vy;
      this.r = Math.random() * 4 + 2;
      this.life = 1.0;
      this.decay = 0.015 + Math.random() * 0.01;
    }
    update() {
      this.vy += 0.15; // Gravity
      this.vx *= 0.97;
      this.x  += this.vx;
      this.y  += this.vy;
      this.life -= this.decay;
      return this.life > 0 && this.y < H + 50;
    }
    draw(ctx) {
      const a = this.life * 0.8;
      ctx.globalAlpha = a;
      const grad = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.r * 2);
      grad.addColorStop(0, `rgba(150,220,255,${a})`);
      grad.addColorStop(0.5, `rgba(0,150,255,${a * 0.6})`);
      grad.addColorStop(1, 'rgba(0,100,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ── Vortex particles ── */
  class VortexParticle {
    constructor(cx, cy) {
      this.cx = cx; this.cy = cy;
      this.angle = Math.random() * Math.PI * 2;
      this.radius= 20 + Math.random() * 80;
      this.speed = 0.05 + Math.random() * 0.08;
      this.life  = 1.0;
      this.decay = 0.008 + Math.random() * 0.005;
      this.r     = 2 + Math.random() * 3;
    }
    update() {
      this.angle  += this.speed;
      this.radius -= 0.4;
      this.cx = this.cx; // Center can drift with hand
      this.life -= this.decay;
      return this.life > 0 && this.radius > 5;
    }
    get x() { return this.cx + Math.cos(this.angle) * this.radius; }
    get y() { return this.cy + Math.sin(this.angle) * this.radius; }
    draw(ctx) {
      ctx.globalAlpha = this.life * 0.7;
      ctx.fillStyle = `rgba(0,200,255,${this.life})`;
      ctx.shadowBlur = 8;
      ctx.shadowColor = '#00f5ff';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  /* ── Flow stream ── */
  class StreamParticle {
    constructor(x, y, angle, speed) {
      this.x = x; this.y = y;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      this.life = 1.0;
      this.decay= 0.02 + Math.random() * 0.01;
      this.r   = 2 + Math.random() * 2;
    }
    update() {
      this.vx *= 0.97; this.vy *= 0.97;
      this.vy += 0.05;
      this.x += this.vx; this.y += this.vy;
      this.life -= this.decay;
      return this.life > 0;
    }
    draw(ctx) {
      ctx.globalAlpha = this.life * 0.7;
      ctx.fillStyle = `rgba(0,180,255,${this.life})`;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let ripples  = [];
  let drops    = [];
  let vortex   = [];
  let streams  = [];
  let prevPalmX = null, prevPalmY = null;
  let rippleCooldown = 0;

  /* ── Background ocean gradient ── */
  function drawBackground(ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(0,10,30,1)');
    grad.addColorStop(0.5, 'rgba(0,20,50,1)');
    grad.addColorStop(1, 'rgba(0,5,20,1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Ambient shimmer
    ctx.fillStyle = 'rgba(0,100,200,0.03)';
    for (let i = 0; i < 5; i++) {
      const bx = (Date.now() * 0.0001 * (i + 1) * 137) % W;
      const by = (Date.now() * 0.00005 * (i + 1) * 97) % H;
      ctx.beginPath();
      ctx.arc(bx, by, 100 + i * 30, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ── Swipe detection ── */
  let lastSx = null, lastSy = null;

  function init(ctx, w, h, low) {
    W = w; H = h; isLowEnd = low;
    ripples = []; drops = []; vortex = []; streams = [];
    prevPalmX = prevPalmY = null;
    rippleCooldown = 0;
  }

  function update(ctx, hand, state) {
    // Slower fade for water trail effect
    ctx.fillStyle = 'rgba(0,8,24,0.3)';
    ctx.fillRect(0, 0, W, H);

    drawBackground(ctx);

    ctx.save();

    // Fingerip ripples
    if (hand) {
      rippleCooldown--;

      // Ripple at each extended fingertip
      if (rippleCooldown <= 0) {
        const tips = [
          { lm: hand.indexTip, ext: hand.fingers.index },
          { lm: hand.midTip,   ext: hand.fingers.middle },
          { lm: hand.lms[16],  ext: hand.fingers.ring },
          { lm: hand.lms[20],  ext: hand.fingers.pinky },
        ];
        let spawned = false;
        tips.forEach(({ lm, ext }) => {
          if (ext && Math.random() < 0.4) {
            ripples.push(new Ripple(lm.x, lm.y, 0.8 + hand.speed * 0.05));
            spawned = true;
          }
        });
        if (spawned) rippleCooldown = isLowEnd ? 8 : 4;
      }

      // Water drops from motion
      if (hand.speed > 3 && !isLowEnd) {
        const count = Math.min(5, Math.floor(hand.speed * 0.3));
        for (let i = 0; i < count; i++) {
          const sprayAngle = Math.atan2(hand.vy, hand.vx) + (Math.random()-0.5)*0.8;
          drops.push(new Drop(
            hand.palm.x, hand.palm.y,
            Math.cos(sprayAngle) * hand.speed * 0.3,
            Math.sin(sprayAngle) * hand.speed * 0.3,
          ));
        }
      }

      // Vortex on fist
      if (hand.fist) {
        const count = isLowEnd ? 2 : 6;
        for (let i = 0; i < count; i++) {
          vortex.push(new VortexParticle(hand.palm.x, hand.palm.y));
        }
        // Vortex center ripple
        if (Math.random() < 0.15) {
          ripples.push(new Ripple(hand.palm.x, hand.palm.y, 2.5));
        }
      }

      // Swipe wave (fast open hand swipe)
      if (hand.openHand && hand.speed > 10 && !isLowEnd) {
        const waveAngle = Math.atan2(hand.vy, hand.vx);
        for (let i = 0; i < 12; i++) {
          const offset = (Math.random() - 0.5) * 80;
          const px = hand.palm.x + Math.cos(waveAngle + Math.PI/2) * offset;
          const py = hand.palm.y + Math.sin(waveAngle + Math.PI/2) * offset;
          streams.push(new StreamParticle(px, py, waveAngle, 4 + Math.random() * 4));
        }
        ripples.push(new Ripple(hand.palm.x, hand.palm.y, 3));
      }

      // Palm water glow
      ctx.globalAlpha = 0.25;
      const pgGrad = ctx.createRadialGradient(hand.palm.x, hand.palm.y, 0, hand.palm.x, hand.palm.y, 80);
      pgGrad.addColorStop(0, 'rgba(0,150,255,0.5)');
      pgGrad.addColorStop(1, 'rgba(0,50,200,0)');
      ctx.fillStyle = pgGrad;
      ctx.beginPath();
      ctx.arc(hand.palm.x, hand.palm.y, 80, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Draw streams
    ctx.globalCompositeOperation = 'lighter';
    streams = streams.filter(s => { s.draw(ctx); return s.update(); });

    // Draw drops
    drops = drops.filter(d => { d.draw(ctx); return d.update(); });

    // Draw vortex
    vortex = vortex.filter(v => { v.draw(ctx); return v.update(); });

    // Draw ripples (normal blend for crisp rings)
    ctx.globalCompositeOperation = 'source-over';
    ripples = ripples.filter(r => { r.draw(ctx); return r.update(); });

    // Cap
    const maxR = isLowEnd ? 30 : 80;
    if (ripples.length > maxR) ripples.splice(0, ripples.length - maxR);
    if (drops.length > 200) drops.splice(0, drops.length - 200);
    if (vortex.length > 300) vortex.splice(0, vortex.length - 300);
    if (streams.length > 150) streams.splice(0, streams.length - 150);

    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.shadowBlur  = 0;
  }

  function onResize(w, h) { W = w; H = h; }
  function destroy()  { ripples = []; drops = []; vortex = []; streams = []; }

  return { init, update, onResize, destroy };
})();
