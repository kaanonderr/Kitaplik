// Servis çalışanı: uygulama dosyalarını önbelleğe alır, internet yokken de açılmasını sağlar.
// Strateji: önce ağ (güncel sürüm), ağ yoksa önbellek.
const CACHE = 'kitaplik-v4';
const SHELL = [
  './', 'index.html', 'config.js', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg',
  'js/app.js', 'js/state.js', 'js/model.js', 'js/isbn.js', 'js/text.js', 'js/ui.js', 'js/components.js',
  'js/lookup.js', 'js/repair.js', 'js/ocr.js', 'js/scanner.js', 'js/store/local.js', 'js/store/firebase.js',
  'js/views/search.js', 'js/views/book.js', 'js/views/scan.js', 'js/views/shelf.js',
  'js/views/settings.js', 'js/views/labels.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/__/')) return; // Firebase ayrılmış yollar
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))),
  );
});
