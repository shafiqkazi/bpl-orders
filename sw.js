const CACHE_NAME = 'bpl-orders-v3';

const APP_FILES = [
  './',
  'manifest.json',
  'launchericon-192x192.png',
  'launchericon-512x512.png'
];
const PDF_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';

// ইনস্টলের সময় অ্যাপের ফাইলগুলো ফোনে সেভ করা
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all([
      ...APP_FILES.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})),
      fetch(PDF_LIB, { mode: 'no-cors' }).then((res) => cache.put(PDF_LIB, res)).catch(() => {})
    ])).then(() => self.skipWaiting())
  );
});

// শুধু এই অ্যাপের পুরনো ক্যাশ মুছে ফেলা
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('bpl-orders-') && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// আগে ইন্টারনেট, না পেলে সেভ করা কপি
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const u = new URL(req.url);
  const sameOrigin = u.origin === self.location.origin;
  const isFont = u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && req.url !== PDF_LIB && !isFont) return;

  const network = fetch(req, sameOrigin ? { cache: 'no-cache' } : undefined).then(async (res) => {
    if (res.ok || res.type === 'opaque') {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(req, res.clone()).catch(() => {});
    }
    return res;
  });
  event.waitUntil(network.catch(() => {}));

  const saved = async () => {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(req, { ignoreSearch: sameOrigin })) ||
           (req.mode === 'navigate' ? await cache.match('./') : undefined);
  };

  event.respondWith((async () => {
    // নেট খুব ধীর হলে ৪ সেকেন্ড পর সেভ করা কপি দেখানো
    const slow = new Promise((resolve) => setTimeout(resolve, 4000));
    try {
      const first = await Promise.race([network, slow]);
      if (first) return first;
      return (await saved()) || (await network);
    } catch (e) {
      return (await saved()) || Response.error();
    }
  })());
});
