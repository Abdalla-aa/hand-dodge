// Settings of the game. Edit this first.
export default {
  id: 'handdodge',                   // unique short name, used for cache names (must equal APP in sw.js)
  title: 'Hand Dodge',
  subtitle: 'Steer the ship with your finger and dodge the rocks. Hand tracking runs on your phone; nothing is uploaded.',
  // The MediaPipe hand model (~8 MB) lives in vendor/ and is stored for offline use by "Download model".
  modelFiles: [new URL('./vendor/mediapipe/hand_landmarker.task', import.meta.url).href],
  game: {
    lives: 3,
    startSpeed: 0.35,   // rock fall speed at the start, in screen-heights per second
    speedUp: 0.012,     // extra speed per second played
    spawnEvery: 0.9,    // seconds between new rocks at the start (gets shorter)
    smoothing: 0.35,    // 0..1: how fast the ship follows your finger (higher = snappier, more jitter)
  },
  ui: {
    start: 'Step 1: tap “Download model”. Step 2: tap “Start game” and allow the camera.',
    iosTip: 'Hold the phone upright and keep your hand about 30–50 cm from the front camera.',
  },
};
