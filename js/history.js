// Earlier versions of each note, kept on this device only, in a store of their own.
import { fromBody, isBlank } from './doc.js';
let dbp; const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open('tuck-history', 1); r.onupgradeneeded = () => r.result.createObjectStore('v', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const st = async m => (await db()).transaction('v', m).objectStore('v');
const range = id => IDBKeyRange.bound(id + '|', id + '|\uffff');
const GAP = 10 * 6e4, seen = new Map();
export const started = id => seen.set(id, Date.now());
// Called with a note just before its text changes. A burst of typing counts as one version.
export function remember(n, force) {
  const now = Date.now(); if (!force && now - (seen.get(n.id) || 0) < GAP) return Promise.resolve(); seen.set(n.id, now);
  if (!n.lock && !n.title.trim() && isBlank(fromBody(n.body))) return Promise.resolve();
  const rec = { k: `${n.id}|${String(n.edited).padStart(15, '0')}|${n.cm}`, id: n.id, at: n.edited, kept: now, title: n.title, body: n.lock ? null : n.body, lock: n.lock, enc: n.lock ? n.enc : null, imgs: n.imgs };
  return (async () => { const old = (await list(n.id))[0]; if (old && !n.lock && !old.lock && old.body === n.body && old.title === n.title) return; await req((await st('readwrite')).put(rec)); })().catch(e => console.warn('history', e));
}
export const list = async id => (await req((await st('readonly')).getAll(range(id)))).reverse();
export const forget = async id => { await req((await st('readwrite')).delete(range(id))); seen.set(id, Date.now()); };
export const pictures = async () => new Set((await req((await st('readonly')).getAll())).flatMap(v => v.imgs || []));
// Everything from the last two days, then one a day for 30 days.
export async function tidy(alive) {
  const all = await req((await st('readonly')).getAll()), gone = [], days = new Set(), count = {}; const now = Date.now();
  for (const v of all.reverse()) { const age = now - v.kept, d = v.id + new Date(v.at).toDateString(); count[v.id] = (count[v.id] || 0) + 1; if (!alive(v.id) || age > 30 * 864e5 || count[v.id] > 80 || (age > 2 * 864e5 && days.has(d))) gone.push(v.k); days.add(d); }
  if (gone.length) { const s = await st('readwrite'); gone.forEach(k => s.delete(k)); }
}
