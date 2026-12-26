/* NOVA service worker: installable app shell, fast repeat launches, works offline once loaded.
   Page code (html/js/css) is network-first so updates show up right away; the big model and
   CDN libraries are cached after the first load. Bump VERSION when assets change. */
const VERSION = 'nova-v24.2';
const SHELL = ['./', './index.html', './styles.css?v=24.2', './app.js?v=24.2', './src/ai/novaBrain.js?v=24.2', './src/ai/moodEngine.js?v=24.2', './src/data/novaKnowledge.json?v=24.2', './src/animation/biomech.js?v=24.2', './src/audio/novaVoice.js?v=24.2', './src/ai/llmProviders.js?v=24.2', './src/ai/utility.js?v=24.2', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './assets/hair.json', './assets/skirt.json', './assets/hair_card.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'nova-cdn').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.endsWith('.glb')) {   // big model: cache-first, refreshed when VERSION changes
      e.respondWith(caches.open(VERSION).then(async c => (await c.match(req)) || fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; })));
      return;
    }
    e.respondWith(fetch(req).then(r => { if (r.ok) caches.open(VERSION).then(c => c.put(req, r.clone())); return r; })
      .catch(() => caches.match(req).then(m => m || caches.match('./index.html'))));
    return;
  }
  if (/cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com|storage\.googleapis\.com/.test(url.host)) {   // libraries & models: stale-while-revalidate
    e.respondWith(caches.open('nova-cdn').then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
  }
});
