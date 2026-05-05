/* ═══════════════════════════════════════════════════
   GESTURA — app.js
   Core: MediaPipe hand tracking, gesture detection,
   mode switching, render loop, FPS counter
   ═══════════════════════════════════════════════════ */

'use strict';

/* ──────────────────────────────────────────────────
   STATE
────────────────────────────────────────────────── */
const State = {
  currentMode: 'particles',
  handData: null,            // Latest processed hand data
  isTracking: false,
  fps: 0,
  frameCount: 0,
  lastFpsTime: performance.now(),
  isLowEnd: false,           // Adaptive performance flag
  canvasW: 0,
  canvasH: 0,
};

/* ──────────────────────────────────────────────────
   DOM REFERENCES
────────────────────────────────────────────────── */
const $ = id => document.getElementById(id);

const DOM = {
  splash:       $('splash-screen'),
  app:          $('app'),
  startBtn:     $('start-btn'),
  video:        $('camera-feed'),
  mainCanvas:   $('main-canvas'),
  lmCanvas:     $('landmark-canvas'),
  loading:      $('loading-overlay'),
  loadingText:  $('loading-text'),
  errorOverlay: $('error-overlay'),
  errorMsg:     $('error-msg'),
  trackingDot:  $('tracking-dot'),
  trackingLbl:  $('tracking-label'),
  fpsCtr:       $('fps-counter'),
  modeCards:    document.querySelectorAll('.mode-card'),
  hintList:     $('hint-list'),
  gameHud:      $('game-hud'),
  scoreVal:     $('score-value'),
  livesVal:     $('lives-value'),
  levelVal:     $('level-value'),
  gameOver:     $('game-over-overlay'),
  finalScore:   $('final-score'),
  restartBtn:   $('restart-btn'),
  fullscreenBtn:$('fullscreen-btn'),
  screenshotBtn:$('screenshot-btn'),
};

const mainCtx = DOM.mainCanvas.getContext('2d');
const lmCtx   = DOM.lmCanvas.getContext('2d');

/* ──────────────────────────────────────────────────
   GESTURE HINTS PER MODE
────────────────────────────────────────────────── */
const HINTS = {
  particles: [
    { icon: '✊', text: 'Pinch — attract particles' },
    { icon: '🖐', text: 'Open hand — scatter' },
    { icon: '👋', text: 'Wave — create streams' },
  ],
  fire: [
    { icon: '✋', text: 'Move hand — emit fire' },
    { icon: '⚡', text: 'Fast swipe — strong flames' },
    { icon: '✊', text: 'Fist — smash explosion' },
  ],
  water: [
    { icon: '💧', text: 'Move fingers — ripples' },
    { icon: '🌊', text: 'Swipe — wave push' },
    { icon: '✊', text: 'Fist — vortex' },
  ],
  lightning: [
    { icon: '✌️', text: 'Two fingers — arc bolt' },
    { icon: '✊', text: 'Pinch — electric blast' },
    { icon: '🖐', text: 'Spread — chain lightning' },
  ],
  game: [
    { icon: '✊', text: 'Grab — catch objects' },
    { icon: '✋', text: 'Open — deflect' },
    { icon: '⬆', text: 'Swipe up — power boost' },
  ],
};

/* ──────────────────────────────────────────────────
   MODES MAP — registered simulation modules
────────────────────────────────────────────────── */
const MODES = {
  particles: window.ParticlesMode,
  fire:      window.FireMode,
  water:     window.WaterMode,
  lightning: window.LightningMode,
  game:      window.GameMode,
};

let activeMode = null;

/* ──────────────────────────────────────────────────
   RESIZE HANDLER
────────────────────────────────────────────────── */
function resizeCanvases() {
  State.canvasW = window.innerWidth;
  State.canvasH = window.innerHeight;
  [DOM.mainCanvas, DOM.lmCanvas].forEach(c => {
    c.width  = State.canvasW;
    c.height = State.canvasH;
  });
  if (activeMode && activeMode.onResize) activeMode.onResize(State.canvasW, State.canvasH);
}

/* ──────────────────────────────────────────────────
   PERFORMANCE DETECTOR
────────────────────────────────────────────────── */
function detectPerformance() {
  const cores = navigator.hardwareConcurrency || 2;
  const mem   = navigator.deviceMemory || 2;
  State.isLowEnd = (cores <= 2 || mem <= 2);
  console.log(`[GESTURA] Low-end device: ${State.isLowEnd}`);
}

/* ──────────────────────────────────────────────────
   GESTURE COMPUTATION
   Takes MediaPipe landmarks → returns processed hand object
────────────────────────────────────────────────── */
function computeGesture(landmarks, handedness) {
  if (!landmarks || landmarks.length < 21) return null;

  // Mirror X because camera feed is mirrored
  const lms = landmarks.map(lm => ({
    x: (1 - lm.x) * State.canvasW,
    y: lm.y * State.canvasH,
    z: lm.z,
  }));

  // Key points
  const wrist   = lms[0];
  const thumbTip= lms[4];
  const indexTip= lms[8];
  const midTip  = lms[12];
  const ringTip = lms[16];
  const pinkyTip= lms[20];

  // Finger bases (MCP joints)
  const thumbBase = lms[2];
  const indexBase = lms[5];
  const midBase   = lms[9];
  const ringBase  = lms[13];
  const pinkyBase = lms[17];

  // Finger extension (tip above base = extended)
  function isExtended(tip, base) {
    return tip.y < base.y - 20; // Y increases downward
  }

  const fingers = {
    thumb:  dist2D(thumbTip, thumbBase) > 40,
    index:  isExtended(indexTip, indexBase),
    middle: isExtended(midTip, midBase),
    ring:   isExtended(ringTip, ringBase),
    pinky:  isExtended(pinkyTip, pinkyBase),
  };

  const extCount = Object.values(fingers).filter(Boolean).length;

  // Pinch detection (thumb tip ↔ index tip)
  const pinchDist = dist2D(thumbTip, indexTip);
  const pinch = pinchDist < 50;

  // Palm center
  const palm = {
    x: (wrist.x + indexBase.x + pinkyBase.x) / 3,
    y: (wrist.y + indexBase.y + pinkyBase.y) / 3,
  };

  // Hand span (open-ness)
  const span = dist2D(thumbTip, pinkyTip);
  const openHand = span > 150 && extCount >= 4;
  const fist     = extCount <= 1 && !pinch;

  // Velocity (updated below)
  return {
    lms,
    fingers,
    extCount,
    pinch,
    pinchDist,
    openHand,
    fist,
    palm,
    span,
    thumbTip,
    indexTip,
    midTip,
    wrist,
    handedness: handedness || 'Right',
    // velocity filled by tracker
    vx: 0, vy: 0, speed: 0,
  };
}

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/* ──────────────────────────────────────────────────
   MEDIAPIPE SETUP
────────────────────────────────────────────────── */
let hands = null;
let camera = null;
let prevHand = null;
let prevTime = performance.now();

function setupMediaPipe() {
  setLoadingText('Loading hand tracking…');

  hands = new Hands({
    locateFile: file =>
      `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
  });

  hands.setOptions({
    maxNumHands: 1,
    modelComplexity: State.isLowEnd ? 0 : 1,
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.5,
  });

  hands.onResults(onHandResults);

  setLoadingText('Starting camera…');

  camera = new Camera(DOM.video, {
    onFrame: async () => { await hands.send({ image: DOM.video }); },
    width: 640,
    height: 480,
    facingMode: 'user',
  });

  camera.start()
    .then(() => {
      setLoadingText('Tracking initialized!');
      setTimeout(() => {
        DOM.loading.style.display = 'none';
        switchMode('particles');
        startRenderLoop();
      }, 600);
    })
    .catch(err => {
      console.error('[GESTURA] Camera error:', err);
      DOM.loading.style.display = 'none';
      DOM.errorOverlay.classList.remove('hidden');
      DOM.errorMsg.textContent = err.message || 'Unable to access camera.';
    });
}

function onHandResults(results) {
  const now = performance.now();
  const dt  = now - prevTime;
  prevTime  = now;

  // Default: no hand
  State.handData = null;

  if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
    const raw       = results.multiHandLandmarks[0];
    const handedness= results.multiHandedness?.[0]?.label || 'Right';
    const hand      = computeGesture(raw, handedness);

    // Velocity
    if (prevHand) {
      hand.vx    = (hand.palm.x - prevHand.palm.x) / (dt || 16);
      hand.vy    = (hand.palm.y - prevHand.palm.y) / (dt || 16);
      hand.speed = Math.hypot(hand.vx, hand.vy);
    }

    State.handData = hand;
    prevHand = hand;

    setTrackingStatus('active');
  } else {
    prevHand = null;
    setTrackingStatus('searching');
  }
}

/* ──────────────────────────────────────────────────
   RENDER LOOP
────────────────────────────────────────────────── */
let animFrameId = null;

function startRenderLoop() {
  function loop() {
    animFrameId = requestAnimationFrame(loop);
    updateFPS();

    // Clear canvases
    mainCtx.clearRect(0, 0, State.canvasW, State.canvasH);
    lmCtx.clearRect(0, 0, State.canvasW, State.canvasH);

    // Draw active simulation
    if (activeMode && activeMode.update) {
      activeMode.update(mainCtx, State.handData, State);
    }

    // Draw hand landmarks on top
    drawLandmarks(lmCtx, State.handData);
  }
  loop();
}

/* ──────────────────────────────────────────────────
   DRAW LANDMARKS (minimalist sci-fi overlay)
────────────────────────────────────────────────── */
const CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],          // Thumb
  [0,5],[5,6],[6,7],[7,8],          // Index
  [0,9],[9,10],[10,11],[11,12],     // Middle
  [0,13],[13,14],[14,15],[15,16],   // Ring
  [0,17],[17,18],[18,19],[19,20],   // Pinky
  [5,9],[9,13],[13,17],             // Palm cross
];

function drawLandmarks(ctx, hand) {
  if (!hand) return;

  const lms = hand.lms;
  ctx.save();

  // Draw connections
  ctx.strokeStyle = 'rgba(0,245,255,0.4)';
  ctx.lineWidth = 1.5;
  CONNECTIONS.forEach(([a, b]) => {
    ctx.beginPath();
    ctx.moveTo(lms[a].x, lms[a].y);
    ctx.lineTo(lms[b].x, lms[b].y);
    ctx.stroke();
  });

  // Draw joints
  lms.forEach((lm, i) => {
    const isTip = [4, 8, 12, 16, 20].includes(i);
    ctx.beginPath();
    ctx.arc(lm.x, lm.y, isTip ? 5 : 3, 0, Math.PI * 2);
    ctx.fillStyle = isTip
      ? (hand.pinch && i === 4 ? 'rgba(255,100,100,0.9)' : 'rgba(0,245,255,0.9)')
      : 'rgba(168,85,247,0.7)';
    ctx.fill();
  });

  // Pinch indicator
  if (hand.pinch) {
    ctx.beginPath();
    ctx.moveTo(hand.thumbTip.x, hand.thumbTip.y);
    ctx.lineTo(hand.indexTip.x, hand.indexTip.y);
    ctx.strokeStyle = 'rgba(255,80,80,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Spark effect
    const mx = (hand.thumbTip.x + hand.indexTip.x) / 2;
    const my = (hand.thumbTip.y + hand.indexTip.y) / 2;
    const grad = ctx.createRadialGradient(mx, my, 0, mx, my, 20);
    grad.addColorStop(0, 'rgba(255,200,50,0.9)');
    grad.addColorStop(1, 'rgba(255,50,50,0)');
    ctx.beginPath();
    ctx.arc(mx, my, 20, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  ctx.restore();
}

/* ──────────────────────────────────────────────────
   MODE SWITCHING
────────────────────────────────────────────────── */
function switchMode(modeName) {
  if (!MODES[modeName]) return;

  // Deactivate current
  if (activeMode && activeMode.destroy) activeMode.destroy();

  State.currentMode = modeName;
  activeMode = MODES[modeName];

  // Init new mode
  if (activeMode.init) {
    activeMode.init(mainCtx, State.canvasW, State.canvasH, State.isLowEnd);
  }

  // Update mode cards UI
  DOM.modeCards.forEach(card => {
    card.classList.toggle('active', card.dataset.mode === modeName);
  });

  // Update hints
  updateHints(modeName);

  // Show/hide game HUD
  if (modeName === 'game') {
    DOM.gameHud.classList.remove('hidden');
  } else {
    DOM.gameHud.classList.add('hidden');
    DOM.gameOver.classList.add('hidden');
  }
}

function updateHints(mode) {
  const hints = HINTS[mode] || [];
  DOM.hintList.innerHTML = hints.map(h =>
    `<div class="hint-item">
      <span class="hint-icon">${h.icon}</span>
      <span class="hint-text">${h.text}</span>
    </div>`
  ).join('');
}

/* ──────────────────────────────────────────────────
   FPS COUNTER
────────────────────────────────────────────────── */
function updateFPS() {
  State.frameCount++;
  const now  = performance.now();
  const diff = now - State.lastFpsTime;
  if (diff >= 1000) {
    State.fps = Math.round(State.frameCount * 1000 / diff);
    State.frameCount = 0;
    State.lastFpsTime = now;
    DOM.fpsCtr.textContent = `${State.fps} FPS`;
    DOM.fpsCtr.style.color = State.fps >= 50 ? '#4ade80' : State.fps >= 30 ? '#fbbf24' : '#f87171';
  }
}

/* ──────────────────────────────────────────────────
   TRACKING STATUS UI
────────────────────────────────────────────────── */
function setTrackingStatus(status) {
  State.isTracking = (status === 'active');
  const labels = {
    active:    'Hand Detected',
    searching: 'Searching…',
    inactive:  'Camera Off',
  };
  DOM.trackingLbl.textContent = labels[status] || status;
  DOM.trackingDot.className   = `status-dot ${status === 'active' ? '' : status}`;
}

function setLoadingText(text) {
  DOM.loadingText.textContent = text;
}

/* ──────────────────────────────────────────────────
   GAME CALLBACKS (called by GameMode)
────────────────────────────────────────────────── */
window.GesturaGame = {
  onScore(score) { DOM.scoreVal.textContent = score; },
  onLives(lives) { DOM.livesVal.textContent = '❤️'.repeat(Math.max(0, lives)); },
  onLevel(level) { DOM.levelVal.textContent = level; },
  onGameOver(score) {
    DOM.finalScore.textContent = score;
    DOM.gameOver.classList.remove('hidden');
  },
};

/* ──────────────────────────────────────────────────
   SCREENSHOT
────────────────────────────────────────────────── */
function takeScreenshot() {
  // Merge both canvases
  const tmp = document.createElement('canvas');
  tmp.width  = State.canvasW;
  tmp.height = State.canvasH;
  const ctx  = tmp.getContext('2d');
  ctx.drawImage(DOM.mainCanvas, 0, 0);
  ctx.drawImage(DOM.lmCanvas, 0, 0);

  const link = document.createElement('a');
  link.download = `gestura-${Date.now()}.png`;
  link.href = tmp.toDataURL('image/png');
  link.click();
}

/* ──────────────────────────────────────────────────
   FULLSCREEN
────────────────────────────────────────────────── */
function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

/* ──────────────────────────────────────────────────
   EVENT LISTENERS
────────────────────────────────────────────────── */
DOM.startBtn.addEventListener('click', () => {
  DOM.splash.style.opacity = '0';
  DOM.splash.style.transition = 'opacity 0.5s ease';
  setTimeout(() => {
    DOM.splash.classList.add('hidden');
    DOM.app.classList.remove('hidden');
    resizeCanvases();
    detectPerformance();
    setupMediaPipe();
  }, 500);
});

DOM.modeCards.forEach(card => {
  card.addEventListener('click', () => switchMode(card.dataset.mode));
});

DOM.restartBtn.addEventListener('click', () => {
  DOM.gameOver.classList.add('hidden');
  switchMode('game');
});

DOM.screenshotBtn.addEventListener('click', takeScreenshot);
DOM.fullscreenBtn.addEventListener('click', toggleFullscreen);

window.addEventListener('resize', resizeCanvases);
