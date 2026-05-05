/* ═══════════════════════════════════════════════════
   GESTURA — modes/particles.js
   Particle Universe: hand attracts/scatters particles
   ═══════════════════════════════════════════════════ */

'use strict';

window.ParticlesMode = (() => {
  let W = 0, H = 0;
  let particles = [];
  let MAX_PARTICLES = 600;
  const COLORS = ['#00f5ff', '#a855f7', '#f472b6', '#3b82f6', '#fbbf24', '#4ade80'];

  /* ── Particle class ── */
  class Particle {
    constructor() { this.reset(true); }

    reset(init = false) {
      this.x  = Math.random() * W;
      this.y  = Math.random() * H;
      this.vx = (Math.random() - 0.5) * 1.5;
      this.vy = (Math.random() - 0.5) * 1.5;
      this.r  = Math.random() * 2.5 + 0.5;
      this.life   = Math.random();
      this.maxLife= Math.random() * 0.005 + 0.002;
      this.color  = COLORS[Math.floor(Math.random() * COLORS.length)];
      this.alpha  = init ? Math.random() : 0;
      this.targetAlpha = Math.random() * 0.8 + 0.2;
    }

    update(hand) {
      // Gravity drift
      this.vx += (Math.random() - 0.5) * 0.05;
      this.vy += (Math.random() - 0.5) * 0.05 + 0.02;

      if (hand) {
        const dx = hand.palm.x - this.x;
        const dy = hand.palm.y - this.y;
        const d  = Math.hypot(dx, dy) || 1;
        const influence = Math.min(200, d); // radius

        if (d < 200) {
          if (hand.pinch) {
            // Attract
            const force = (200 - d) / 200 * 0.8;
            this.vx += (dx / d) * force;
            this.vy += (dy / d) * force;
          } else if (hand.openHand) {
            // Scatter
            const force = (200 - d) / 200 * 1.2;
            this.vx -= (dx / d) * force;
            this.vy -= (dy / d) * force;
          } else {
            // Follow gently
            const force = (200 - d) / 200 * 0.2;
            this.vx += (dx / d) * force;
            this.vy += (dy / d) * force;
          }
        }

        // Finger tip turbulence
        hand.lms.forEach((lm, i) => {
          if ([4,8,12,16,20].includes(i)) {
            const fdx = lm.x - this.x;
            const fdy = lm.y - this.y;
            const fd  = Math.hypot(fdx, fdy) || 1;
            if (fd < 60) {
              const ff = (60 - fd) / 60 * 0.5;
              this.vx += (fdx / fd) * ff * (hand.openHand ? -1 : 1);
              this.vy += (fdy / fd) * ff * (hand.openHand ? -1 : 1);
            }
          }
        });
      }

      // Damping
      this.vx *= 0.96;
      this.vy *= 0.96;

      this.x += this.vx;
      this.y += this.vy;

      // Fade in
      this.alpha = Math.min(this.targetAlpha, this.alpha + 0.02);

      // Age
      this.life += this.maxLife;

      // Respawn if out of bounds or old
      if (this.x < -50 || this.x > W + 50 || this.y < -50 || this.y > H + 50 || this.life >= 1) {
        this.reset();
      }
    }

    draw(ctx) {
      ctx.globalAlpha = this.alpha * (1 - this.life);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fillStyle = this.color;
      ctx.shadowBlur = 8;
      ctx.shadowColor = this.color;
      ctx.fill();
    }
  }

  /* ── Spawn burst at position ── */
  function burst(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const p = new Particle();
      p.x = x + (Math.random() - 0.5) * 20;
      p.y = y + (Math.random() - 0.5) * 20;
      p.vx = (Math.random() - 0.5) * 5;
      p.vy = (Math.random() - 0.5) * 5;
      p.color = color || COLORS[Math.floor(Math.random() * COLORS.length)];
      p.alpha = 0;
      p.targetAlpha = 0.9;
      p.life = 0;
      p.maxLife = 0.01 + Math.random() * 0.01;
      particles.push(p);
    }
  }

  /* ── Background nebula ── */
  function drawBackground(ctx) {
    // Deep space background with subtle vignette
    const grad = ctx.createRadialGradient(W/2, H/2, 0, W/2, H/2, Math.max(W, H)*0.7);
    grad.addColorStop(0, 'rgba(10,5,25,1)');
    grad.addColorStop(1, 'rgba(2,2,10,1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Star field (static, drawn once per frame cheaply)
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    for (let i = 0; i < 80; i++) {
      // Use deterministic positions based on index
      const sx = ((i * 137.508 + 50) % W);
      const sy = ((i * 97.312 + 30) % H);
      ctx.fillRect(sx, sy, 1, 1);
    }
  }

  /* ── Trail effect (motion blur) ── */
  let trailEnabled = true;

  /* ── Public API ── */
  function init(ctx, w, h, isLowEnd) {
    W = w; H = h;
    MAX_PARTICLES = isLowEnd ? 250 : 600;
    particles = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      particles.push(new Particle());
    }
  }

  function update(ctx, hand, state) {
    // Trail effect — slight fade instead of full clear
    ctx.fillStyle = 'rgba(5,5,20,0.25)';
    ctx.fillRect(0, 0, W, H);

    // On first frame or after clear, draw bg
    drawBackground(ctx);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Update and draw particles
    particles.forEach(p => {
      p.update(hand);
      p.draw(ctx);
    });

    // Pinch burst
    if (hand && hand.pinch && Math.random() < 0.3) {
      const mx = (hand.thumbTip.x + hand.indexTip.x) / 2;
      const my = (hand.thumbTip.y + hand.indexTip.y) / 2;
      burst(mx, my, 3, '#fbbf24');
    }

    // Maintain particle count
    while (particles.length < MAX_PARTICLES) particles.push(new Particle());
    if (particles.length > MAX_PARTICLES) particles.length = MAX_PARTICLES;

    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.shadowBlur  = 0;
  }

  function onResize(w, h) { W = w; H = h; }
  function destroy() { particles = []; }

  return { init, update, onResize, destroy };
})();
