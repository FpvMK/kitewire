// Browser version only: keep the app itself available offline. Map tiles are left to the browser.
const FILES = ['./', 'style.css', 'app.js', 'mavlink.js', 'native.js', 'sim.js', 'calibrate.js', 'mixers.js', 'vendor/leaflet.js', 'vendor/leaflet.css', 'manifest.webmanifest', 'icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open('kw').then(c => c.addAll(FILES))));
self.addEventListener('fetch', e => { if (new URL(e.request.url).origin !== location.origin || e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open('kw').then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, {ignoreSearch: true}))); });
