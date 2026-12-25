// Text and pictures shared from other Android apps are parked by the service worker, then picked up here.
export async function purgeTemp() {
  const c = await caches.open('tuck-share'), r = await c.match('./shared'); if (!r) return null; const f = await r.formData(); await caches.delete('tuck-share');
  return { title: f.get('title') || '', text: f.get('text') || '', url: f.get('url') || '', files: f.getAll('images').filter(x => x.size) };
}
