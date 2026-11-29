// Service worker: saves the app files so the app opens offline.
// !!! BUMP `VERSION` ON EVERY DEPLOY (v1 -> v2 ...). Otherwise phones keep showing the old files. !!!
const APP = 'handdodge';      // must equal `id` in config.js
const VERSION = 'v1';
const SHELL = `${APP}-shell-${VERSION}`;

// Every file the app needs to start. The model (.task) is NOT here: "Download model" stores it in `handdodge-models`.
const FILES = [
  './',
  'index.html',
  'app.js',
  'config.js',
  'pwa.js',
  'style.css',
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
  'vendor/mediapipe/vision_bundle.mjs',
  'vendor/mediapipe/wasm/vision_wasm_internal.js',
  'vendor/mediapipe/wasm/vision_wasm_internal.wasm',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

// Delete only OLD shell caches. The model cache is kept, so the model is not downloaded again.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(APP + '-shell-') && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache first. Anything not in the shell goes to the network.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { cacheName: SHELL, ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
