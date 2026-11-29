// Hand Dodge: MediaPipe HandLandmarker finds 21 points on your hand in each camera frame.
// The x position of the index fingertip (point 8) steers the ship. A fist pauses the game.
import cfg from './config.js';
import { initPwa, setupDownload, setStatus, setProgress, showError, clearError, fetchCached, allCached } from './pwa.js';

const $ = (id) => document.getElementById(id);
const MODELS = cfg.id + '-models'; // model cache, no version in the name, so sw.js never deletes it
let landmarker = null;

// ---------- 1. model ----------
async function load() {
  if (landmarker) return;
  const { FilesetResolver, HandLandmarker } = await import('./vendor/mediapipe/vision_bundle.mjs');
  const buf = await fetchCached(cfg.modelFiles[0], MODELS, setProgress);
  const files = await FilesetResolver.forVisionTasks(new URL('./vendor/mediapipe/wasm', import.meta.url).href);
  const lm = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: new Uint8Array(buf), delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 1,
  });
  landmarker = lm; // set last, so a failed load can be retried
}
async function test() {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  c.getContext('2d').fillRect(0, 0, 128, 128);
  const r = landmarker.detectForVideo(c, performance.now()); // no hand in a black picture: we only check it runs
  if (!r || !Array.isArray(r.landmarks)) throw new Error('Test run returned an unexpected result.');
}
const cached = () => allCached(cfg.modelFiles, MODELS);

const app = { ...cfg, onReady: () => { $('start').disabled = false; } };
initPwa(app);
setupDownload(app, { load, test, cached });

// ---------- 2. gesture helpers ----------
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// A finger is stretched if its tip is clearly farther from the wrist than its middle joint.
const fingersOut = (h) => [[8, 6], [12, 10], [16, 14], [20, 18]].filter(([t, m]) => dist(h[0], h[t]) > dist(h[0], h[m]) * 1.15).length;

// ---------- 3. game state ----------
const G = cfg.game;
let stream = null, running = false, lastVideoTime = -1, lastFrame = 0;
let shipX = 0.5, targetX = 0.5, handSeen = false, paused = false, fistFrames = 0;
let rocks = [], stars = [], score = 0, lives = G.lives, elapsed = 0, spawnT = 0, hitFlash = 0, over = false;
let best = 0;
try { best = Number(localStorage.getItem('handdodge-best')) || 0; } catch {}

function resetGame() {
  rocks = []; score = 0; lives = G.lives; elapsed = 0; spawnT = 0; hitFlash = 0; over = false; paused = false;
  stars = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 0.5 + 0.2 }));
  updateHud();
}
function updateHud() {
  $('score').textContent = `Score ${Math.floor(score)}`;
  $('best').textContent = `Best ${best}`;
  $('lives').textContent = '❤️'.repeat(Math.max(0, lives)) + '🖤'.repeat(Math.max(0, G.lives - lives));
}

// ---------- 4. start / stop camera ----------
$('start').onclick = async () => {
  if (running || !landmarker) return;
  clearError();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    const v = $('video');
    v.srcObject = stream;
    await v.play();
    $('stage').hidden = $('hud').hidden = $('stop').hidden = false;
    $('start').hidden = true;
    resetGame();
    running = true; lastFrame = performance.now();
    setStatus('Show your index finger to the camera.');
    requestAnimationFrame(tick);
  } catch (e) { showError(e); setStatus('Could not start the camera.', 'err'); }
};
$('stop').onclick = stopGame;
function stopGame() {
  running = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $('stage').hidden = $('stop').hidden = true;
  $('start').hidden = false;
  $('start').textContent = '▶ Start game';
  setStatus(`Stopped. Score ${Math.floor(score)}.`);
}
// Tap the board to restart after game over.
$('stage').onclick = () => { if (over) resetGame(); };

// ---------- 5. main loop ----------
function tick(now) {
  if (!running) return;
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastFrame) / 1000); lastFrame = now;
  const v = $('video');

  // Hand tracking: only on a new camera frame.
  if (v.readyState >= 2 && v.currentTime !== lastVideoTime) {
    lastVideoTime = v.currentTime;
    const hand = landmarker.detectForVideo(v, now).landmarks[0];
    handSeen = !!hand;
    if (hand) {
      targetX = 1 - hand[8].x; // mirror, so moving your hand right moves the ship right
      targetX = Math.min(1, Math.max(0, (targetX - 0.15) / 0.7)); // middle 70% of the picture covers the full width
      fistFrames = fingersOut(hand) === 0 ? fistFrames + 1 : 0;
      if (!over) paused = fistFrames >= 5; // fist held for a few frames = pause
    }
  }
  shipX += (targetX - shipX) * G.smoothing;

  if (!over && !paused && handSeen) step(dt);
  draw();
}

function step(dt) {
  elapsed += dt;
  const speed = G.startSpeed + G.speedUp * elapsed;
  score += dt * 10 * (speed / G.startSpeed);
  spawnT -= dt;
  if (spawnT <= 0) {
    spawnT = Math.max(0.28, G.spawnEvery - elapsed * 0.01);
    const r = 0.035 + Math.random() * 0.04;
    rocks.push({ x: r + Math.random() * (1 - 2 * r), y: -r, r, v: speed * (0.8 + Math.random() * 0.5), spin: Math.random() * 6 });
  }
  for (const s of stars) { s.y += dt * speed * s.s; if (s.y > 1) { s.y = 0; s.x = Math.random(); } }
  const shipY = 0.88, shipR = 0.04;
  for (const k of rocks) {
    k.y += k.v * dt; k.spin += dt * 2;
    // aspect ratio 3:4, so convert y distance into "width units" before comparing
    if (!k.hit && Math.hypot(k.x - shipX, (k.y - shipY) * (4 / 3)) < k.r + shipR) {
      k.hit = true; lives--; hitFlash = 0.4;
      navigator.vibrate?.(120);
      if (lives <= 0) gameOver();
    }
  }
  rocks = rocks.filter((k) => k.y < 1.1 && !k.hit);
  hitFlash = Math.max(0, hitFlash - dt);
  updateHud();
}
function gameOver() {
  over = true;
  const s = Math.floor(score);
  if (s > best) { best = s; try { localStorage.setItem('handdodge-best', String(best)); } catch {} }
  updateHud();
  setStatus(`Game over: ${s} points. Tap the board to play again.`, 'warn');
}

// ---------- 6. drawing ----------
function draw() {
  const cv = $('game'), r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const W = cv.width, H = cv.height, g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(11,16,32,.45)'; g.fillRect(0, 0, W, H);

  g.fillStyle = '#fff';
  for (const s of stars) { g.globalAlpha = s.s; g.fillRect(s.x * W, s.y * H, 2 * dpr, 2 * dpr); }
  g.globalAlpha = 1;

  for (const k of rocks) {
    g.save(); g.translate(k.x * W, k.y * H); g.rotate(k.spin);
    g.fillStyle = '#c98a4b'; g.strokeStyle = '#7a4a22'; g.lineWidth = 3 * dpr;
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = k.r * W * (0.8 + 0.2 * ((i * 37) % 5) / 4); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fill(); g.stroke(); g.restore();
  }

  // ship: a simple triangle with a flame
  const sx = shipX * W, sy = 0.88 * H, sw = 0.08 * W;
  g.fillStyle = '#ff8a3d';
  g.beginPath(); g.moveTo(sx - sw * 0.25, sy + sw * 0.5); g.lineTo(sx, sy + sw * (0.8 + Math.random() * 0.3)); g.lineTo(sx + sw * 0.25, sy + sw * 0.5); g.fill();
  g.fillStyle = hitFlash > 0 ? '#ff4d4d' : '#5fd3ff';
  g.beginPath(); g.moveTo(sx, sy - sw * 0.7); g.lineTo(sx - sw * 0.5, sy + sw * 0.5); g.lineTo(sx + sw * 0.5, sy + sw * 0.5); g.closePath(); g.fill();

  if (hitFlash > 0) { g.fillStyle = `rgba(255,60,60,${hitFlash})`; g.fillRect(0, 0, W, H); }

  const msg = over ? `Game over · ${Math.floor(score)}\nTap to play again`
    : !handSeen ? '☝️ Show your index finger'
    : paused ? '✊ Paused\nOpen your hand to continue' : '';
  if (msg) {
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, H * 0.38, W, H * 0.2);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `600 ${Math.round(W * 0.06)}px system-ui, sans-serif`;
    msg.split('\n').forEach((line, i) => g.fillText(line, W / 2, H * 0.46 + i * W * 0.075));
  }
}
