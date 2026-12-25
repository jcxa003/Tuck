import * as store from './store.js';
import { open } from './crypto.js';
import { bytes } from './util.js';
import { keyFor } from './lock.js';
const urls = new Map();
const toBlob = (c, q) => new Promise(r => c.toBlob(b => b && b.type === 'image/webp' ? r(b) : c.toBlob(r, 'image/jpeg', q), 'image/webp', q));
export async function shrink(file, max = 1600, q = .8) {
  let bm; try { bm = await createImageBitmap(file); } catch { throw new Error('That picture could not be opened. Try a JPG or PNG.'); }
  const s = Math.min(1, max / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * s)); c.height = Math.max(1, Math.round(bm.height * s));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bm, 0, 0, c.width, c.height); bm.close();
  const blob = await toBlob(c, q); return { blob: s === 1 && file.size < blob.size && /webp|jpe?g|png/.test(file.type) ? file : blob, w: c.width, h: c.height };
}
export { toBlob };
export async function blobOf(id) {
  const r = await store.get('images', id); if (!r) return null; if (!r.locked) return r.blob;
  const k = keyFor(r.locked); return k ? new Blob([await open(k, await bytes(r.blob))], { type: r.mime }) : null;
}
export async function url(id, thumb) {
  const k = id + (thumb ? ':t' : ''); if (urls.has(k)) return urls.get(k);
  let b; if (thumb) { const r = await store.get('images', id); if (!r || r.locked) return null; if (!r.thumb) { r.thumb = (await shrink(r.blob, 480, .75)).blob; const now = await store.get('images', id); if (now) await store.put('images', { ...now, thumb: r.thumb }); } b = r.thumb; } else b = await blobOf(id);
  if (!b) return null; const u = URL.createObjectURL(b); urls.set(k, u); return u;
}
export const dropUrl = id => { for (const [k, u] of urls) if (!id || k.startsWith(id)) { urls.delete(k); if (id) URL.revokeObjectURL(u); } };
