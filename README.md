# GESTURA — Hand Gesture Universe

A real-time hand gesture simulation running 100% in your browser using MediaPipe Hands.

## 🚀 Quick Start

### Option A: Single File (Recommended)
Open `gestura.html` directly in Chrome or Edge.
> ⚠️ You need an internet connection the first time (loads MediaPipe + fonts from CDN).

### Option B: Multi-File Project
Run a local server from the `gestura-project/` folder:

```bash
# Python 3
python3 -m http.server 8080

# Node.js
npx serve .

# Then open: http://localhost:8080
```

## 🎮 Gesture Controls

| Mode       | Gesture            | Effect                    |
|------------|--------------------|---------------------------|
| Particles  | ✊ Pinch           | Attract particles          |
| Particles  | 🖐 Open hand       | Scatter particles          |
| Fire       | ✋ Move hand       | Emit fire trails           |
| Fire       | ⚡ Fast swipe      | Explosive flames           |
| Water      | 💧 Move fingers   | Ripple effects             |
| Water      | ✊ Fist            | Create water vortex        |
| Lightning  | ✌️ Two fingers    | Arc bolt between fingers  |
| Lightning  | ✊ Pinch           | Electric blast             |
| Lightning  | 🖐 Spread          | Chain lightning            |
| Game       | ✊ Grab            | Catch falling gems         |
| Game       | 🖐 Open hand       | Shield deflect             |

## 📱 Mobile Support
- Works on Chrome for Android
- Use front-facing camera
- Performance auto-adjusts for low-end devices

## 🛠 Tech Stack
- **MediaPipe Hands** — hand tracking (free, runs in-browser via WebAssembly)
- **Canvas 2D API** — all visual rendering
- **Pure CSS** — glassmorphism UI, animations
- **No backend, no paid APIs**

## 📁 Project Structure
```
gestura-project/
├── index.html        — Main HTML entry
├── style.css         — All styles (glassmorphism, dark theme)
├── app.js            — Core: MediaPipe setup, gesture detection, render loop
└── modes/
    ├── particles.js  — Particle Universe simulation
    ├── fire.js       — Fire Energy simulation
    ├── water.js      — Water Flow + ripple simulation
    ├── lightning.js  — Lightning Control simulation
    └── game.js       — Gesture Catch Game
```
