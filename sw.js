// 앱 파일을 기기에 저장해 인터넷 없이도 열리게 한다. 파일을 고치면 VERSION도 바꾼다.
const VERSION = 'inverter-web-3';
const FILES = ['./', 'index.html', 'style.css', 'acs800.js', 'acs800-crane.js', 'acs800-hw.js', 'g100.js', 'md290.js', 'search.js', 'find-acs800.js', 'find-g100-md290.js', 'manual.js', 'speech.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('inverter-web-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
