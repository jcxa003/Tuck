// All data lives in IndexedDB on this device. Every change is stamped so two devices can be merged.
import { uid, canon, isoDay } from './util.js';
import { remember, started, pictures, tidy } from './history.js';
import { fromBody, toBody, plain, images, todoCount, merge3, mk, isBlank } from './doc.js';

export const S = { notes: new Map(), misc: new Map(), deleted: {}, local: {}, base: new Map() };
let db; const subs = new Set(); const chan = 'BroadcastChannel' in self ? new BroadcastChannel('tuck') : null;
export const onChange = f => subs.add(f);
let onFail = () => { }; export const setFail = f => { onFail = f; };
const emit = (ids, src = 'local') => { subs.forEach(f => f(ids, src)); if (src !== 'tab') chan?.postMessage({ ids }); };

const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const store = (n, m = 'readonly') => db.transaction(n, m).objectStore(n);
const W = p => p.catch(e => { console.error(e); onFail(e); throw e; });
export const put = (n, v, k) => W(req(store(n, 'readwrite').put(v, k)));
export const del = (n, k) => W(req(store(n, 'readwrite').delete(k)));
export const get = (n, k) => req(store(n).get(k));
export const keys = n => req(store(n).getAllKeys());

// Settings added by a newer version of the app are carried along untouched, so an older copy can't lose them.
const KNOWN = new Set('id title body imgs lock enc created edited cm folder tags color icon pin arch trash tpl sink strike mm paper pp'.split(' '));
const rest = n => Object.fromEntries(Object.entries(n).filter(([k, v]) => !KNOWN.has(k) && v !== undefined));
const hex = c => /^#[0-9a-f]{6}$/i.test(c || '');
// A note's own background picture: which one, how it was cropped, and the text colour that suits it
const photo = p => p && /^[\w-]+$/.test(p.img || '') && /^[\w-]+$/.test(p.src || '') && hex(p.bg) && hex(p.ink) ? { img: p.img, src: p.src, bg: p.bg, ink: p.ink, fade: Math.min(95, Math.max(0, +p.fade || 0)), bright: +p.bright || 100, crop: { z: +p.crop?.z || 1, x: +(p.crop?.x ?? .5), y: +(p.crop?.y ?? .5) } } : null;
const norm = n => ({
  id: String(n.id), title: String(n.title || ''), body: String(n.body || ''), imgs: Array.isArray(n.imgs) ? n.imgs.map(String) : [], lock: !!n.lock, enc: n.enc || null,
  created: +n.created || Date.now(), edited: +n.edited || Date.now(), cm: +n.cm || 1,
  folder: n.folder || '', tags: Array.isArray(n.tags) ? n.tags.map(String) : [], color: /^[a-z]*$/.test(n.color || '') ? n.color || '' : '', icon: String(n.icon || '').slice(0, 16), pin: !!n.pin, arch: !!n.arch, trash: +n.trash || 0,
  tpl: !!n.tpl, sink: n.sink ?? null, strike: n.strike ?? null, mm: +n.mm || 1,
  ...(/^[a-z-]+$/.test(n.paper || '') ? { paper: n.paper } : {}), ...(photo(n.pp) ? { pp: photo(n.pp) } : {}), ...rest(n),
});
const CONTENT = ['title', 'body', 'imgs', 'lock', 'enc', 'edited', 'cm'];
const META = ['folder', 'tags', 'color', 'icon', 'pin', 'arch', 'trash', 'tpl', 'sink', 'strike', 'mm', 'paper', 'pp'];
const pick = (o, ks) => Object.fromEntries(ks.map(k => [k, o[k]]));

let last = 0; export const stamp = () => (last = Math.max(Date.now(), last + 1));

export async function init() {
  db = await new Promise((ok, no) => {
    const r = indexedDB.open('tuck', 1);
    r.onupgradeneeded = () => { for (const s of ['notes', 'base', 'images']) r.result.createObjectStore(s, { keyPath: 'id' }); r.result.createObjectStore('kv'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  await load();
  if (!S.local.seeded) { await seed(); await setLocal({ seeded: true }); }
  // Another window of the app changed something: give its write a moment to land, then re-read.
  let t, ids = new Set(); if (chan) chan.onmessage = e => { e.data.ids.forEach(i => ids.add(i)); clearTimeout(t); t = setTimeout(async () => { const x = [...ids]; ids = new Set(); await load(); emit(x, 'tab'); }, 200); };
}
async function load() {
  const [notes, base, misc, deleted, local] = await Promise.all([req(store('notes').getAll()), req(store('base').getAll()), get('kv', 'misc'), get('kv', 'deleted'), get('kv', 'local')]);
  S.notes = new Map(notes.map(n => [n.id, norm(n)])); S.base = new Map(base.map(b => [b.id, b]));
  S.misc = new Map(Object.entries(misc || {})); S.deleted = deleted || {}; S.local = local || { view: 'grid', sort: 'edited' };
}
export const setLocal = p => { S.local = { ...S.local, ...p }; return put('kv', S.local, 'local'); };
const saveMisc = () => put('kv', Object.fromEntries(S.misc), 'misc');
const saveDeleted = () => put('kv', S.deleted, 'deleted');
let dirtySeq = 0; export const seq = () => dirtySeq;
function dirty() { dirtySeq++; if (!S.local.dirty) setLocal({ dirty: true }); }

// --- derived info, cached per note object
const cache = new WeakMap();
export function info(n) {
  let c = cache.get(n); if (c) return c;
  const lines = n.lock ? [] : fromBody(n.body), text = plain(lines);
  const first = text.split('\n').find(s => s.trim()) || '';
  c = { lines, text, low: (n.title + '\n' + text).toLowerCase(), todo: todoCount(lines), first, img: lines.find(l => l.t === 'img')?.img };
  cache.set(n, c); return c;
}
export const titleOf = n => n.title.trim() || (n.lock ? 'Locked note' : info(n).first.slice(0, 80)) || (n.imgs.length ? 'Photo' : 'Empty note');

function save(n, src = 'local') { S.notes.set(n.id, n); dirty(); emit([n.id], src); return put('notes', n); }
export function create(p = {}) {
  const t = stamp(); const n = norm({ id: uid(), created: t, edited: t, cm: t, mm: t, ...p, body: p.body ?? toBody([mk()]) });
  n.imgs = p.imgs || images(fromBody(n.body)); started(n.id); save(n); return n;
}
export function setContent(id, p, { touch = true } = {}) {
  const n = S.notes.get(id); if (!n) return; const t = stamp(); if (touch) remember(n);
  const x = { ...n, ...p, cm: t, edited: touch ? t : n.edited }; if (!x.lock) x.imgs = images(fromBody(x.body)); return save(x);
}
// When a note is renamed, links to it in other notes take the new title.
export function relink(id) {
  const n = S.notes.get(id); if (!n) return; const t = titleOf(n).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), re = new RegExp(`(<a href="note:${id}">).*?(</a>)`, 'g');
  for (const m of [...S.notes.values()]) if (!m.lock && m.id !== id && m.body.includes(`"note:${id}"`)) { const body = m.body.replace(re, (_, a, b) => a + t + b); if (body !== m.body) setContent(m.id, { body }, { touch: false }); }
}
export function setMeta(ids, p) {
  ids = [].concat(ids); const before = ids.map(i => S.notes.get(i)).filter(Boolean);
  const rows = before.map(n => norm({ ...n, ...(typeof p === 'function' ? p(n) : p), mm: stamp() }));
  rows.forEach(n => { S.notes.set(n.id, n); put('notes', n); }); dirty(); emit(ids);
  return () => setMeta(ids, n => { const o = before.find(b => b.id === n.id); return o ? pick(o, META) : {}; });
}
export function restoreNotes(rows) { rows.forEach(r => { const t = stamp(), was = S.notes.get(r.id); if (was && (was.body !== r.body || was.title !== r.title)) remember(was, true); delete S.deleted[r.id]; const n = { ...r, cm: t, mm: t }; S.notes.set(n.id, n); put('notes', n); }); saveDeleted(); dirty(); emit(rows.map(r => r.id)); }
export function destroy(ids) {
  ids = [].concat(ids); const rows = ids.map(i => S.notes.get(i)).filter(Boolean);
  ids.forEach(i => { S.notes.delete(i); S.deleted[i] = stamp(); del('notes', i); del('base', i); S.base.delete(i); }); saveDeleted(); dirty(); emit(ids);
  return () => restoreNotes(rows);
}
export const purgeTrash = () => { const old = [...S.notes.values()].filter(n => n.trash && Date.now() - n.trash > 30 * 864e5).map(n => n.id); if (old.length) destroy(old); };

// --- folders, look, prefs, vaults: small records, newest wins
export const misc = k => S.misc.get(k);
export function setMisc(k, v) { S.misc.set(k, { ...v, m: stamp() }); dirty(); emit([k]); return saveMisc(); }
export const folders = () => [...S.misc].filter(([k, v]) => k.startsWith('f:') && !v.gone).map(([, v]) => v).sort((a, b) => a.name.localeCompare(b.name));
export const folder = id => { const f = S.misc.get('f:' + id); return f && !f.gone ? f : null; };
export function addFolder(name, icon = '') { const same = folders().find(f => f.name.toLowerCase() === name.trim().toLowerCase()); if (same) return same; const id = uid(); setMisc('f:' + id, { id, name: name.trim().slice(0, 40), icon }); return folder(id); }
export function removeFolder(id) {
  const f = folder(id), ids = [...S.notes.values()].filter(n => n.folder === id).map(n => n.id);
  const u = ids.length ? setMeta(ids, { folder: '' }) : () => { }; setMisc('f:' + id, { ...f, gone: true }); return () => { setMisc('f:' + id, { ...f, gone: false }); u(); };
}
export const prefs = () => ({ strike: true, sink: false, ...(misc('prefs') || {}) });
// Before 1.2 there was one banner for every device: it carries on as the laptop's, shared with the phone.
export const look = () => { const l = misc('look') || {}; return l.banner && l.bannerLaptop === undefined ? { ...l, banner: null, bannerLaptop: l.banner, sameBanner: true } : l; };
export const setLook = p => setMisc('look', { ...look(), ...p });
export const vaults = () => [...S.misc].filter(([k]) => k.startsWith('v:')).map(([, v]) => v).sort((a, b) => b.m - a.m);
export const visible = n => !n.tpl && !n.trash && !n.arch;
export function tags() { const m = new Map(); for (const n of S.notes.values()) if (!n.trash && !n.tpl) n.tags.forEach(t => m.set(t, (m.get(t) || 0) + 1)); return [...m].sort((a, b) => a[0].localeCompare(b[0])); }

// --- images
export async function addImage(rec) { const r = { id: 'i' + uid(), up: false, t: Date.now(), ...rec }; await put('images', r); return r.id; }
export const usedImages = () => { const s = new Set(); for (const n of S.notes.values()) { n.imgs.forEach(i => s.add(i)); if (n.pp) { s.add(n.pp.img); s.add(n.pp.src); } } const l = look(); for (const k of ['bannerLaptop', 'bannerPhone', 'bgLaptop', 'bgPhone']) if (l[k]) { s.add(l[k].img); s.add(l[k].src); } s.delete(undefined); return s; };
export async function gcImages() { await tidy(id => S.notes.has(id)).catch(() => { }); const used = usedImages(); for (const i of await pictures().catch(() => [])) used.add(i); for (const r of await req(store('images').getAll())) if (!used.has(r.id) && Date.now() - (r.t || 0) > 7 * 864e5) await del('images', r.id); }
export const allImages = () => req(store('images').getAll());

// --- snapshot and merge
export const snapshot = () => ({ app: 'tuck', v: 1, notes: [...S.notes.values()].sort((a, b) => a.id < b.id ? -1 : 1), misc: Object.fromEntries([...S.misc].sort((a, b) => a[0] < b[0] ? -1 : 1)), deleted: { ...S.deleted } });
const sameContent = (a, b) => a.title === b.title && a.body === b.body && a.lock === b.lock && canon(a.enc) === canon(b.enc);

export function merge(remote) {
  const changed = [], copies = []; let merged = 0;
  for (const [k, t] of Object.entries(remote.deleted || {})) if (!(S.deleted[k] >= t)) S.deleted[k] = t;
  const R = new Map((remote.notes || []).map(n => [String(n.id), norm(n)]));
  for (const id of new Set([...S.notes.keys(), ...R.keys()])) {
    const l = S.notes.get(id), r = R.get(id), b = S.base.get(id); let out;
    if (!l) out = r; else if (!r) out = l; else {
      const meta = pick(r.mm > l.mm ? r : l, META); let con;
      // Different settings changed on each device (pinned here, recoloured there): keep both.
      if (b?.meta && l.mm !== r.mm && l.mm !== b.meta.mm && r.mm !== b.meta.mm) for (const k of META) if (k !== 'mm') { const B = canon(b.meta[k]); if (canon(r[k]) === B) meta[k] = l[k]; else if (canon(l[k]) === B) meta[k] = r[k]; }
      if (b?.meta && l.mm !== b.meta.mm && r.mm !== b.meta.mm && l.mm !== r.mm && canon(meta) !== canon(pick(r.mm > l.mm ? r : l, META))) meta.mm = stamp();
      if (l.cm === r.cm) con = l;
      else {
        const lc = !b || l.cm !== b.cm, rc = !b || r.cm !== b.cm, newer = r.cm > l.cm ? r : l, older = newer === r ? l : r;
        if (!lc) con = r; else if (!rc) con = l; else if (sameContent(l, r)) con = newer;
        else {
          const body = b && typeof b.body === 'string' && !l.lock && !r.lock && !b.lock ? merge3(b.body, l.body, r.body) : null;
          const title = !b || l.title === r.title ? newer.title : l.title === b.title ? r.title : r.title === b.title ? l.title : null;
          if (body !== null && title !== null) { con = { ...newer, title, body, imgs: images(fromBody(body)), cm: stamp(), edited: Math.max(l.edited, r.edited) }; merged++; }
          else {
            con = newer; const t = stamp();
            copies.push({ ...older, id: uid(), title: `${titleOf(older)} (other version)`, pin: false, cm: t, mm: t });
          }
        }
      }
      out = { ...pick(l, ['id', 'created']), ...rest(r.mm > l.mm ? r : l), ...pick(con, CONTENT), ...meta, created: Math.min(l.created, r.created) };
    }
    if ((S.deleted[id] || 0) >= Math.max(out.cm, out.mm)) { if (l) { S.notes.delete(id); del('notes', id); del('base', id); S.base.delete(id); changed.push(id); } continue; }
    if (!l || canon(l) !== canon(out)) { if (l && l.cm !== out.cm && !(out.lock && !l.lock)) remember(l); S.notes.set(id, out); put('notes', out); changed.push(id); }
  }
  for (const c of copies) { S.notes.set(c.id, c); put('notes', c); changed.push(c.id); }
  let mc = false; for (const [k, v] of Object.entries(remote.misc || {})) { const l = S.misc.get(k); if (!l || (v.m || 0) > (l.m || 0)) { S.misc.set(k, v); mc = true; changed.push(k); } }
  const cut = Date.now() - 180 * 864e5; for (const k in S.deleted) if (S.deleted[k] < cut) delete S.deleted[k];
  if (mc) saveMisc(); saveDeleted();
  if (changed.length) emit(changed, 'sync');
  return { changed, copies: copies.length, merged };
}
export async function setBase(snap) {
  const tx = db.transaction('base', 'readwrite'), st = tx.objectStore('base');
  for (const n of snap.notes) { const b = S.base.get(n.id); if (b && b.cm === n.cm && b.meta?.mm === n.mm) continue; const x = { id: n.id, meta: pick(n, META), cm: n.cm, title: n.title, lock: n.lock, body: n.lock ? null : n.body }; S.base.set(n.id, x); st.put(x); }
  return new Promise(r => { tx.oncomplete = r; tx.onerror = r; });
}
export const forgetBaseBody = id => { const b = S.base.get(id); if (b) { const x = { ...b, body: null }; S.base.set(id, x); put('base', x); } };
export async function clearBase() { S.base.clear(); await req(store('base', 'readwrite').clear()); }

// Restore: 'add' keeps everything here and brings back what is missing; 'replace' swaps it all.
export function restore(data, mode) {
  const before = snapshot(), rows = (data.notes || []).map(norm); let n = 0;
  if (mode === 'replace') {
    const keep = new Set(rows.map(r => r.id)); const gone = [...S.notes.keys()].filter(i => !keep.has(i)); if (gone.length) destroy(gone);
    restoreNotes(rows); n = rows.length;
    for (const k of S.misc.keys()) if (k.startsWith('f:') && !data.misc?.[k]) S.misc.set(k, { ...S.misc.get(k), gone: true, m: stamp() });
  } else { const add = rows.filter(r => !S.notes.has(r.id)); restoreNotes(add); n = add.filter(r => !r.tpl).length; }
  for (const [k, v] of Object.entries(data.misc || {})) if (!S.misc.has(k) || (mode === 'replace' && !k.startsWith('v:'))) S.misc.set(k, { ...v, m: stamp() });
  saveMisc(); dirty(); emit(['*']);
  return { n, undo: () => restore(before, 'replace') };
}

const TPL = [
  ['tpl-meeting', 'Meeting notes', '🗓️', [['h2', 'Who was there'], ['ul', ''], ['h2', 'What we discussed'], ['p', ''], ['h2', 'Decisions'], ['ul', ''], ['h2', 'To do'], ['todo', '']]],
  ['tpl-journal', 'Journal, {date}', '📓', [['h3', 'Today'], ['p', ''], ['h3', 'Something good'], ['p', ''], ['h3', 'Tomorrow'], ['todo', '']]],
  ['tpl-shopping', 'Shopping list', '🛒', [['p', 'Budget and shop notes go here.'], ['h3', 'Fresh'], ['todo', ''], ['h3', 'Pantry'], ['todo', ''], ['h3', 'Household'], ['todo', '']]],
  ['tpl-packing', 'Packing for…', '🧳', [['p', 'Flight, hotel and weather notes go here.'], ['h3', 'Documents'], ['todo', 'Passport'], ['todo', 'Tickets and booking'], ['h3', 'Clothes'], ['todo', ''], ['h3', 'Toiletries'], ['todo', 'Toothbrush'], ['h3', 'Electronics'], ['todo', 'Phone charger'], ['todo', 'Travel adaptor']]],
];
export async function seed() {
  for (const [id, title, icon, ls] of TPL) if (!S.notes.has(id)) { const n = norm({ id, title, icon, body: toBody(ls.map(([t, h]) => mk(t, h))), tpl: true, created: 1, edited: 1, cm: 1, mm: 1 }); S.notes.set(id, n); await put('notes', n); }
}
export const restoreTemplates = () => { const miss = TPL.filter(t => !S.notes.has(t[0])).map(([id, title, icon, ls]) => norm({ id, title, icon, body: toBody(ls.map(([t, h]) => mk(t, h))), tpl: true })); restoreNotes(miss); return miss.length; };
export const blankNote = n => !n.title.trim() && !n.lock && isBlank(info(n).lines);
export { norm, isoDay };
