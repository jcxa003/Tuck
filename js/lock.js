// Locked notes are encrypted with a random key that only the PIN (or the emailed reset) can open.
import * as store from './store.js';
import { S } from './store.js';
import { newVault, unlockVault, rePin, recoverVault, sealText, openText, seal, open } from './crypto.js';
import { fromBody, toBody, images } from './doc.js';
import { bytes } from './util.js';
import { dropUrl } from './img.js';
import { forget } from './history.js';
const keys = new Map(); let seen = Date.now(), onRelock = () => { };
export const setRelock = f => { onRelock = f; };
export const vault = id => id ? S.misc.get('v:' + id) : store.vaults()[0];
export const hasPin = () => !!vault();
export const isOpen = id => keys.has(id || vault()?.id);
export const keyFor = id => keys.get(id);
export const touch = () => { seen = Date.now(); };
export function relock() { if (!keys.size) return; keys.clear(); dropUrl(); onRelock(); }
setInterval(() => { if (keys.size && Date.now() - seen > 5 * 6e4) relock(); }, 15000);
let hideT; document.addEventListener('visibilitychange', () => { clearTimeout(hideT); if (document.hidden) hideT = setTimeout(relock, 6e4), relockAt = Date.now() + 6e4; else if (relockAt && Date.now() > relockAt) relock(); if (!document.hidden) relockAt = 0; });
let relockAt = 0;
for (const e of ['pointerdown', 'keydown']) addEventListener(e, touch, { passive: true, capture: true });

export function accept(id, key) { keys.set(id, key); store.setLocal({ pinTry: null }); touch(); }
export async function setupPin(pin) { const { vault: v, key, rk } = await newVault(pin); await store.setMisc('v:' + v.id, v); keys.set(v.id, key); const p = (await store.get('kv', 'rk')) || {}; p[v.id] = rk; await store.put('kv', p, 'rk'); touch(); return v; }
export async function unlock(pin, id) {
  const t = S.local.pinTry || { n: 0, until: 0 }; if (Date.now() < t.until) return { wait: Math.ceil((t.until - Date.now()) / 1000) };
  const v = vault(id), k = await unlockVault(v, pin);
  if (!k) { const n = t.n + 1; store.setLocal({ pinTry: { n, until: n % 5 === 0 ? Date.now() + 3e4 * (n / 5) : 0 } }); return { wrong: true, wait: n % 5 === 0 ? 30 * (n / 5) : 0 }; }
  keys.set(v.id, k); store.setLocal({ pinTry: null }); touch(); return { ok: true };
}
export async function changePin(old, pin) { const v = vault(); try { await store.setMisc('v:' + v.id, await rePin(v, old, pin)); return true; } catch { return false; } }
export async function recover(vid, rk, pin) { const r = await recoverVault(vault(vid), rk, pin); await store.setMisc('v:' + vid, r.vault); keys.set(vid, r.key); store.setLocal({ pinTry: null }); touch(); }

export const readBody = async n => n.lock ? JSON.parse(await openText(keys.get(n.enc.v), n.enc.d)).body : n.body;
export async function saveLocked(id, title, body, opt) { const n = S.notes.get(id), v = n.enc.v; const d = await sealText(keys.get(v), JSON.stringify({ body })); return store.setContent(id, { title, body: '', enc: { v, d }, imgs: images(fromBody(body)) }, opt); }

async function swapImages(body, f) {
  const ls = fromBody(body), map = {}, old = images(ls);
  for (const id of old) { const r = await store.get('images', id); if (!r) continue; map[id] = await store.addImage({ ...(await f(r)), w: r.w, h: r.h }); }
  ls.forEach(l => { if (l.t === 'img' && map[l.img]) l.img = map[l.img]; }); return { body: toBody(ls), old: Object.keys(map) };
}
async function dropOld(ids) { const used = store.usedImages(), gone = ids.filter(i => !used.has(i)); if (!gone.length) return; for (const i of gone) await store.del('images', i); const q = (await store.get('kv', 'imgDel')) || []; await store.put('kv', [...q, ...gone], 'imgDel'); }
export async function lockNote(id) {
  const n = S.notes.get(id), v = vault().id, k = keys.get(v);
  const { body, old } = await swapImages(n.body, async r => ({ blob: new Blob([await seal(k, await bytes(r.blob))]), mime: r.blob.type, locked: v }));
  await store.setContent(id, { title: n.title || store.info(n).first.slice(0, 60), lock: true, body: '', enc: { v, d: await sealText(k, JSON.stringify({ body })) }, imgs: images(fromBody(body)) }, { touch: false });
  await forget(id); // earlier versions were readable text
  store.forgetBaseBody(id); await dropOld(old);
}
export async function unlockNote(id) {
  const n = S.notes.get(id), k = keys.get(n.enc.v);
  const { body, old } = await swapImages(await readBody(n), async r => r.locked ? { blob: new Blob([await open(k, await bytes(r.blob))], { type: r.mime }) } : r);
  await store.setContent(id, { lock: false, enc: null, body }, { touch: false }); await dropOld(old);
}
export async function lockedImage(blob, vid, w, h) { return store.addImage({ blob: new Blob([await seal(keys.get(vid), await bytes(blob))]), mime: blob.type, locked: vid, w, h }); }
