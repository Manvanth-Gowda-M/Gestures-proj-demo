/* ═══════════════════════════════════════════════════
   GESTURA — modes/game.js
   Gesture Game: catch falling gems using your hand
   Pinch/grab = catch, open hand = deflect/shield
   ═══════════════════════════════════════════════════ */

'use strict';

window.GameMode = (() => {
  let W = 0, H = 0;
  let isLowEnd = false;

  /* ── Game state ── */
  let score   = 0;
  let lives   = 3;
  let level   = 1;
  let objects = [];
  let particles= [];
  let spawnTimer = 0;
  let spawnRate  = 120; // frames
  let handGlow   = { x: 0, y: 0, alpha: 0, color: '#00f5ff' };
  let catchEffects = [];
  let shieldActive = false;

  /* ── Falling object types ── */
  const OBJ_TYPES = [
    { shape: '💎', points: 10,  color: '#00f5ff',  speed: 1.5, size: 32 },
    { shape: '⭐',  points: 5,   color: '#fbbf24',  speed: 2,   size: 30 },
    { shape: '🔮',  points: 20,  color: '#a855f7',  speed: 1.2, size: 34 },
    { shape: '💥',  points: -15, color: '#f87171',  speed: 2.5, size: 30, bad: true },
    { shape: '🌟',  points: 50,  color: '#fff',     speed: 1.0, size: 36, rare: true },
  ];

  class FallingObject {
    constructor() {
      const typePool = OBJ_TYPES.filter(t => !t.rare || Math.random() < 0.05);
      const type     = typePool[Math.floor(Math.random() * (typePool.length - 1))];
      this.type   = type;
      this.x      = 50 + Math.random() * (W - 100);
      this.y      = -50;
      this.vy     = type.speed * (1 + (level - 1) * 0.15);
      this.vx     = (Math.random() - 0.5) * 1.5;
      this.size   = type.size;
      this.caught = false;
      this.missed = false;
      this.rotation= 0;
      this.rotSpd = (Math.random() - 0.5) * 0.1;
      // Glow pulse
      this.pulse  = Math.random() * Math.PI * 2;
    }

    update() {
      this.y += this.vy;
      this.x += this.vx;
      this.rotation += this.rotSpd;
      this.pulse += 0.07;
      // Bounce off walls
      if (this.x < 30 || this.x > W - 30) this.vx *= -1;
      // Missed
      if (this.y > H + 60) this.missed = true;
      return !this.caught && !this.missed;
    }

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rotation);

      // Glow
      const glowRadius = this.size + 8 + Math.sin(this.pulse) * 5;
      const gGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, glowRadius);
      gGrad.addColorStop(0, this.type.color + '40');
      gGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Emoji symbol
      ctx.font = `${this.size}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = 1;

      // Shadow for depth
      ctx.shadowBlur  = 15;
      ctx.shadowColor = this.type.color;
      ctx.fillText(this.type.shape, 0, 0);

      ctx.restore();
    }

    checkCatch(hand) {
      if (!hand) return false;
      // Catch points: palm + index/thumb tips
      const checkPts = [hand.palm, hand.indexTip, hand.thumbTip];
      for (const pt of checkPts) {
        const d = Math.hypot(pt.x - this.x, pt.y - this.y);
        if (d < this.size + 30) {
          return true;
        }
      }
      return false;
    }
  }

  /* ── Catch effect ── */
  class CatchEffect {
    constructor(x, y, text, color, points) {
      this.x = x; this.y = y;
      this.text = text;
      this.color = color;
      this.points = points;
      this.vy = -1.5;
      this.life = 1.0;
      this.particles = [];
      // Spawn burst particles
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        this.particles.push({
          x, y,
          vx: Math.cos(angle) * (3 + Math.random() * 3),
          vy: Math.sin(angle) * (3 + Math.random() * 3),
          r: 3 + Math.random() * 3,
          life: 1.0,
        });
      }
    }

    update() {
      this.y += this.vy;
      this.life -= 0.02;
      this.particles.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.93; p.vy *= 0.93;
        p.life -= 0.025;
      });
      this.particles = this.particles.filter(p => p.life > 0);
      return this.life > 0;
    }

    draw(ctx) {
      // Score popup
      ctx.save();
      ctx.globalAlpha = this.life;
      ctx.font = `bold 28px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = this.color;
      ctx.shadowBlur = 12;
      ctx.shadowColor = this.color;
      ctx.fillText(this.text, this.x, this.y);

      // Burst particles
      this.particles.forEach(p => {
        ctx.globalAlpha = p.life * this.life;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }
  }

  /* ── Shield effect ── */
  let shieldAngle = 0;

  function drawShield(ctx, hand) {
    if (!hand || !hand.openHand) return;
    shieldAngle += 0.05;
    ctx.save();
    ctx.translate(hand.palm.x, hand.palm.y);
    ctx.rotate(shieldAngle);
    ctx.globalAlpha = 0.5 + Math.sin(shieldAngle * 3) * 0.1;
    ctx.strokeStyle = '#00f5ff';
    ctx.lineWidth   = 2;
    ctx.shadowBlur  = 20;
    ctx.shadowColor = '#00f5ff';
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.arc(0, 0, 80, 0, Math.PI / 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ── Starfield background ── */
  const STARS = Array.from({length: 60}, (_, i) => ({
    x: ((i * 139.5 + 20) % 1000),
    y: ((i * 83.1 + 10) % 700),
    r: Math.random() * 1.5 + 0.3,
    twinkle: Math.random() * Math.PI * 2,
  }));

  function drawBackground(ctx, t) {
    ctx.fillStyle = 'rgba(3,3,18,0.85)';
    ctx.fillRect(0, 0, W, H);

    // Vignette
    const vig = ctx.createRadialGradient(W/2, H/2, H*0.3, W/2, H/2, H*0.9);
    vig.addColorStop(0, 'transparent');
    vig.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Stars
    STARS.forEach(s => {
      s.twinkle += 0.02;
      const a = 0.3 + Math.sin(s.twinkle) * 0.3;
      const sx = (s.x / 1000) * W;
      const sy = (s.y / 700) * H;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  /* ── Score / lives update ── */
  function addScore(pts, x, y, color, bad) {
    score = Math.max(0, score + pts);
    window.GesturaGame?.onScore(score);
    catchEffects.push(new CatchEffect(x, y, (pts > 0 ? '+' : '') + pts, color, pts));
    if (!bad) checkLevelUp();
  }

  function loseLife() {
    lives = Math.max(0, lives - 1);
    window.GesturaGame?.onLives(lives);
    if (lives <= 0) {
      setTimeout(() => window.GesturaGame?.onGameOver(score), 500);
    }
  }

  function checkLevelUp() {
    const thresholds = [0, 100, 250, 500, 1000, 2000];
    const newLevel   = thresholds.findIndex(t => score < t) - 1;
    const clampedLvl = Math.max(1, Math.min(newLevel < 0 ? 6 : newLevel, 6));
    if (clampedLvl > level) {
      level = clampedLvl;
      spawnRate = Math.max(40, 120 - (level - 1) * 15);
      window.GesturaGame?.onLevel(level);
    }
  }

  /* ── Init ── */
  function init(ctx, w, h, low) {
    W = w; H = h; isLowEnd = low;
    score = 0; lives = 3; level = 1;
    objects = []; particles = []; catchEffects = [];
    spawnTimer = 0; spawnRate = 120; shieldAngle = 0;
    window.GesturaGame?.onScore(0);
    window.GesturaGame?.onLives(3);
    window.GesturaGame?.onLevel(1);
  }

  /* ── Update ── */
  function update(ctx, hand, state) {
    if (lives <= 0) {
      drawBackground(ctx, Date.now());
      return;
    }

    drawBackground(ctx, Date.now());

    ctx.save();

    // Spawn objects
    spawnTimer--;
    if (spawnTimer <= 0) {
      objects.push(new FallingObject());
      spawnTimer = spawnRate + Math.floor(Math.random() * 40 - 20);
    }

    // Hand interactions
    if (hand) {
      // Catch zone highlight
      const catchRadius = hand.pinch ? 60 : hand.openHand ? 90 : 50;
      const czGrad = ctx.createRadialGradient(hand.palm.x, hand.palm.y, 0, hand.palm.x, hand.palm.y, catchRadius);
      czGrad.addColorStop(0, hand.openHand ? 'rgba(0,245,255,0.1)' : 'rgba(168,85,247,0.15)');
      czGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = czGrad;
      ctx.beginPath();
      ctx.arc(hand.palm.x, hand.palm.y, catchRadius, 0, Math.PI * 2);
      ctx.fill();

      // Shield on open hand
      drawShield(ctx, hand);
    }

    // Update objects
    objects = objects.filter(obj => {
      if (obj.missed) {
        if (!obj.type.bad) {
          loseLife();
        }
        return false;
      }

      // Check catch
      if (hand && obj.checkCatch(hand)) {
        const canCatch = hand.pinch || hand.fist || (Math.hypot(
          hand.palm.x - obj.x, hand.palm.y - obj.y
        ) < 60);
        const shieldDeflect = hand.openHand && !obj.type.bad;

        if (canCatch) {
          obj.caught = true;
          addScore(obj.type.points, obj.x, obj.y, obj.type.color, obj.type.bad);
          return false;
        } else if (shieldDeflect) {
          // Deflect upward
          obj.vy = -obj.vy * 0.8;
          obj.vx += (obj.x - hand.palm.x) * 0.05;
        }
      }

      obj.draw(ctx);
      return obj.update();
    });

    // Draw catch effects
    catchEffects = catchEffects.filter(e => { e.draw(ctx); return e.update(); });

    // Floor indicator
    ctx.strokeStyle = 'rgba(255,50,50,0.2)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(0, H - 5);
    ctx.lineTo(W, H - 5);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.shadowBlur  = 0;
  }

  function onResize(w, h) { W = w; H = h; }
  function destroy() { objects = []; particles = []; catchEffects = []; }

  return { init, update, onResize, destroy };
})();
