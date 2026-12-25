// Bump VERSION with every release (and js/version.js), so installed apps offer the update.
const VERSION = '1.4.1', CACHE = 'tuck-v' + VERSION;
const FILES = ['./', './index.html', './styles.css', './manifest.webmanifest', './apps-script.txt',
  ...['app', 'bio', 'boot', 'crypto', 'doc', 'editor', 'editorview', 'exporter', 'history', 'icons', 'img', 'imgedit', 'importer', 'lock', 'look', 'lookpage', 'nav', 'papers', 'pin', 'qr', 'settings', 'share', 'store', 'sync', 'ui', 'util', 'version', 'views', 'zip'].map(f => `./js/${f}.js`),
  ...['bitter', 'dmsans', 'dmsans-italic'].map(f => `./fonts/${f}.woff`), './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png'];
const fill = async () => { const c = await caches.open(CACHE); await Promise.all(FILES.map(async f => { if (await c.match(f)) return; const r = await fetch(f, { cache: 'reload' }); if (!r.ok) throw new Error(f); await c.put(f, r); })); };
self.addEventListener('install', e => e.waitUntil(fill()));
// Only Tuck's own old caches are removed. Tally lives on the same address and keeps its own.
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('tuck-v') && k !== CACHE) await caches.delete(k); await clients.claim(); })()));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); if (e.data === 'heal') e.waitUntil(fill().catch(() => { })); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (u.origin !== location.origin) return;
  if (e.request.method === 'POST' && u.pathname.endsWith('/share')) {
    e.respondWith((async () => { const f = await e.request.formData(); const c = await caches.open('tuck-share'); await c.put('./shared', new Response(f)); return Response.redirect('./?share=1', 303); })()); return;
  }
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => { const c = await caches.open(CACHE); const hit = await c.match(e.request.mode === 'navigate' ? './index.html' : e.request, { ignoreSearch: true }); if (hit) return hit; const r = await fetch(e.request); if (r.ok) c.put(e.request.mode === 'navigate' ? './index.html' : e.request, r.clone()); return r; })());
});
