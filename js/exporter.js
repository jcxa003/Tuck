import * as store from './store.js';
import { S } from './store.js';
import { toMd, toText, toHtml, images, fromBody } from './doc.js';
import { readBody } from './lock.js';
import { blobOf } from './img.js';
import { zip } from './zip.js';
import { $, download, fileName, bytes, toB64, fromB64, isoDay, esc, whenFull } from './util.js';
import { VERSION } from './version.js';
const ext = b => (b.type.split('/')[1] || 'webp').replace('jpeg', 'jpg');
export const linesOf = async n => fromBody(await readBody(n));
export async function exportNote(n, kind) {
  const ls = await linesOf(n), t = store.titleOf(n), name = fileName(t);
  if (kind === 'txt') return download(new Blob(['\ufeff' + (n.title ? n.title + '\r\n\r\n' : '') + toText(ls).replace(/\n/g, '\r\n') + '\r\n'], { type: 'text/plain' }), name + '.txt');
  if (kind === 'md') {
    const files = [], map = {}; let k = 0; for (const id of images(ls)) { const b = await blobOf(id); if (b) { map[id] = `images/${++k}.${ext(b)}`; files.push({ name: map[id], data: await bytes(b) }); } }
    const md = (n.title ? `# ${n.title}\n\n` : '') + toMd(ls, id => map[id]); if (!files.length) return download(new Blob([md], { type: 'text/markdown' }), name + '.md'); return download(zip([{ name: name + '.md', data: md }, ...files]), name + '.zip');
  }
  const src = {}; for (const id of images(ls)) { const b = await blobOf(id); if (b) src[id] = URL.createObjectURL(b); }
  const p = $('#print'); p.innerHTML = `<h1>${esc(t)}</h1><p class="pd">${esc(whenFull(n.edited))}</p>` + toHtml(ls, { carry: false, imgSrc: i => src[i] });
  await Promise.all([...p.querySelectorAll('img')].map(i => i.decode().catch(() => { }))); const old = document.title; document.title = name; print(); document.title = old; setTimeout(() => { p.innerHTML = ''; Object.values(src).forEach(URL.revokeObjectURL); }, 60000);
}
export async function backupFile() {
  const s = store.snapshot(), imgs = {}, used = store.usedImages(); for (const r of await store.allImages()) if (used.has(r.id)) imgs[r.id] = { m: r.locked ? r.mime : r.blob.type, l: r.locked || 0, w: r.w, h: r.h, d: toB64(await bytes(r.blob)) };
  return new Blob([JSON.stringify({ ...s, kind: 'backup', at: Date.now(), version: VERSION, images: imgs })], { type: 'application/json' });
}
export const saveBackup = async () => download(await backupFile(), `tuck-backup-${isoDay()}.json`);
export async function loadImages(b) { for (const [id, r] of Object.entries(b.images || {})) if (!(await store.get('images', id))) await store.put('images', { id, blob: new Blob([fromB64(r.d)], { type: r.l ? '' : r.m }), mime: r.m, locked: r.l || undefined, w: r.w, h: r.h, up: false, t: Date.now() }); }
export async function exportAll() {
  const files = [], seen = {}; let skip = 0;
  for (const n of S.notes.values()) {
    if (n.trash || n.tpl) continue; if (n.lock) { skip++; continue; } const ls = fromBody(n.body), map = {}; const dir = n.arch ? 'Archive/' : n.folder && store.folder(n.folder) ? fileName(store.folder(n.folder).name) + '/' : '';
    let nm = dir + fileName(store.titleOf(n)); const k = nm.toLowerCase(); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) nm += ` ${seen[k]}`;
    for (const id of images(ls)) { const b = await blobOf(id); if (b) { map[id] = `${id}.${ext(b)}`; files.push({ name: dir + map[id], data: await bytes(b) }); } }
    files.push({ name: nm + '.md', data: (n.title ? `# ${n.title}\n\n` : '') + toMd(ls, i => map[i]) });
  }
  download(zip(files), `tuck-notes-${isoDay()}.zip`); return skip;
}
