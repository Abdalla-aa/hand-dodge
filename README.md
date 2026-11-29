# Hand Dodge

A gesture-controlled dodging game that runs entirely in the phone's browser. The front camera tracks your hand; the ship follows your index fingertip. Make a fist to pause. Works offline after the first model download (installable PWA).

**Play:** open the GitHub Pages link in Safari (iPhone) or Chrome (Android), install it to the home screen, tap *Download model*, then *Start game*.

## Model
- [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) (`hand_landmarker.task`, ~8 MB, float16), Apache 2.0.
- Runs with MediaPipe Tasks Vision (WASM, CPU) from `vendor/`; no server, nothing uploaded.
- Input: camera frames. Output: 21 hand landmarks (x, y normalised 0..1). Landmark 8 (index tip) steers; counting stretched fingers detects a fist.

## Files
`config.js` game settings · `app.js` model + game · `sw.js` offline cache (bump `VERSION` on each deploy) · `pwa.js` install/download helpers.
