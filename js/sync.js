// Sync talks only to the script you deployed in your own Google account.
import * as store from './store.js';
import { S } from './store.js';
import { derive, rand, sealText, openText, seal, open } from './crypto.js';
import { toB64, fromB64, bytes, debounce } from './util.js';
import { dropUrl } from './img.js';

export const status = { s: 'off', msg: '', at: 0 };
const subs = new Set(); export const onStatus = f => subs.add(f);
const set = (s, msg = '') => { status.s = s; status.msg = msg; if (s === 'ok') status.at = Date.now(); subs.forEach(f => f(status)); };
export const cfg = () => S.local.sync || {};
export const isOn = () => !!cfg().on;
const setCfg = p => store.setLocal({ sync: { ...cfg(), ...p } });
export let flush = async () => { }; export let typing = () => false; export const hooks = h => { flush = h.flush; typing = h.typing; };
export let notify = () => { }; export const setNotify = f => { notify = f; };

export function checkUrl(u) {
  u = u.trim().split('?')[0].replace(/#.*$/, '');
  if (!u) return { err: 'Paste the web app URL from Google first.' };
  if (/script\.google\.com\/(home|d|u\/\d\/home)/.test(u)) return { err: 'That is the address of the script editor. You need the web app URL shown after you press Deploy. It ends in /exec.' };
  if (/\/dev$/.test(u)) return { err: 'That is the test address. Use the one that ends in /exec.' };
  if (!/^https:\/\/script\.google\.com\/(a\/(macros\/)?[^/]+\/)?(macros\/)?s\/[\w-]+\/exec$/.test(u)) return { err: 'That does not look like a web app URL. It starts with https://script.google.com/ and ends in /exec.' };
  return { url: u };
}
const MSG = {
  key: 'Google answered, but the script has a different key. Copy the script from the app again, replace everything in the editor, then deploy a new version.',
  html: 'Google showed a sign-in page instead of answering. In the script, open Deploy, then Manage deployments, and set "Who has access" to Anyone.',
  net: 'Could not reach Google. Check your connection.',
};
class SyncError extends Error { constructor(k, d) { super(MSG[k] || d || 'Something went wrong while syncing.'); this.kind = k; } }
export async function call(a, p = {}, c = cfg()) {
  let r, t; const ac = new AbortController(), to = setTimeout(() => ac.abort(), 90000);
  try { r = await fetch(c.url, { method: 'POST', body: JSON.stringify({ k: c.key, a, ...p }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: ac.signal }); t = await r.text(); } catch { throw new SyncError('net'); } finally { clearTimeout(to); }
  let j; try { j = JSON.parse(t); } catch { throw new SyncError(r.status === 404 ? 'gone' : 'html', r.status === 404 ? 'That web app no longer exists. Deploy the script again and paste the new URL.' : ''); }
  if (j.error === 'key') throw new SyncError('key'); if (j.error === 'script') throw new SyncError('script', 'Google Drive reported a problem: ' + j.detail); return j;
}
export const newKey = () => toB64(rand(24)).replace(/[+/=]/g, c => ({ '+': 'a', '/': 'b', '=': '' }[c]));
export async function scriptText() { if (!cfg().key) await setCfg({ key: newKey() }); return (await (await fetch('./apps-script.txt')).text()).replace('__KEY__', cfg().key); }

export async function connect(url) { const j = await call('ping', {}, { ...cfg(), url }); if (!j.ok) throw new SyncError('html'); await turnOn({ url }); }
async function turnOn(p) { await store.clearBase(); await setCfg({ ...p, on: true, rev: 0, listed: 0 }); await store.setLocal({ dirty: true }); const all = await store.allImages(); for (const r of all) if (r.up) await store.put('images', { ...r, up: false }); syncNow(); }
export const turnOff = async () => { await setCfg({ on: false }); set('off'); };
export function link() { const c = cfg(), m = /\/macros\/s\/([\w-]+)\/exec$/.exec(c.url); const u = c.url.startsWith('https://script.google.com/macros/s/') ? m[1] : encodeURIComponent(c.url.replace('https://script.google.com/', '')); return `${location.origin}${location.pathname}#link=${u}~${c.key}`; }
export function parseLink(h) { const m = /#?link=([^~]+)~([\w-]+)$/.exec(h || ''); if (!m) return null; const u = decodeURIComponent(m[1]), r = checkUrl(u.includes('/') ? 'https://script.google.com/' + u : `https://script.google.com/macros/s/${u}/exec`); return r.url ? { url: r.url, key: m[2] } : null; }
export const adopt = l => turnOn(l);

// --- optional passphrase
const pass = () => store.get('kv', 'pass');
const encode = async snap => { const p = await pass(), j = JSON.stringify(snap); return p ? JSON.stringify({ app: 'tuck', enc: 1, salt: p.salt, d: await sealText(p.key, j) }) : j; };
export async function decode(text, phrase) {
  const j = JSON.parse(text); if (!j.enc) { return { snap: j, plain: true }; }
  let p = await pass(); if (phrase) p = { salt: j.salt, key: await derive(phrase, fromB64(j.salt)) };
  if (!p || p.salt !== j.salt) throw new SyncError('pass', 'Your Drive copy is protected by a passphrase. Enter it to continue.');
  try { return { snap: JSON.parse(await openText(p.key, j.d)), key: p }; } catch { throw new SyncError('pass', 'That passphrase does not match.'); }
}
export async function givePass(phrase) { const r = await call('pull', {}); const d = await decode(r.data, phrase); if (d.key) await store.put('kv', d.key, 'pass'); await setCfg({ rev: 0 }); await syncNow(); }
export const hasPass = async () => !!(await pass());
export async function setPass(phrase, clearOld) {
  await syncNow(); if (status.s !== 'ok') throw new Error(status.msg || 'Sync needs to be working first.');
  if (phrase) { const salt = rand(16); await store.put('kv', { salt: toB64(salt), key: await derive(phrase, salt), fresh: true }, 'pass'); } else await store.del('kv', 'pass');
  for (const r of await store.allImages()) await store.put('images', { ...r, up: false });
  await store.setLocal({ dirty: true }); await syncNow(); if (status.s !== 'ok') throw new Error(status.msg);
  if (clearOld) await call('bak.clear');
}

// --- the sync round
let running = null, again = false;
export function syncNow() {
  if (!isOn()) { set('off'); return Promise.resolve(); }
  if (running) { again = true; return running; }
  running = round().catch(e => { console.warn('sync', e.message); if (e.kind === 'pass') set('pass', e.message); else set(e.kind === 'net' ? 'offline' : 'error', e.message || 'Something went wrong while syncing.'); })
    .finally(() => { running = null; if (again) { again = false; soon(); } });
  return running;
}
export const soon = debounce(() => syncNow(), 2500);
async function round() {
  if (!navigator.onLine) throw new SyncError('net', 0);
  set('busy');
  for (let k = 0; k < 6; k++) {
    const r = await call('pull', { rev: cfg().rev || 0 });
    if (!r.same) {
      let same = false;
      if (r.data) {
        const { snap, plain } = await decode(r.data); if (snap.app !== 'tuck') throw new SyncError('x', 'The file in Drive is not a Tuck file, so nothing was changed.');
        const pw = plain && await pass(); if (pw && !pw.fresh) await store.del('kv', 'pass'); // passphrase was turned off on the other device
        for (let i = 0; typing() && i < 20; i++) await new Promise(f => setTimeout(f, 500));
        await flush(); const m = store.merge(snap); same = JSON.stringify(store.snapshot()) === JSON.stringify(snap);
        await store.setBase(same ? store.snapshot() : { notes: snap.notes.map(store.norm) }); if (m.copies) notify(m.copies);
      }
      await setCfg({ rev: r.rev }); if (!same) await store.setLocal({ dirty: true });
    } else await flush();
    if (!S.local.dirty) break;
    const sq = store.seq(), snap = store.snapshot(), data = await encode(snap), p = await call('push', { base: r.rev || 0, data });
    if (p.conflict) continue; if (!p.ok) throw new SyncError('x');
    await setCfg({ rev: p.rev }); await store.setBase(snap); const pw = await pass(); if (pw?.fresh) await store.put('kv', { ...pw, fresh: false }, 'pass'); if (store.seq() === sq) await store.setLocal({ dirty: false }); else { again = true; }
    break;
  }
  await images(); const rk = await store.get('kv', 'rk'); if (rk) { for (const v in rk) await call('pin.put', { vid: v, rk: rk[v] }); await store.del('kv', 'rk'); }
  set('ok');
}
async function images() {
  const gone = await store.get('kv', 'imgDel'); if (gone?.length) { await call('img.del', { ids: gone }); await store.del('kv', 'imgDel'); }
  const used = store.usedImages(), all = new Map((await store.allImages()).map(r => [r.id, r])), p = await pass();
  if (Date.now() - (cfg().listed || 0) > 864e5) {
    const { list } = await call('img.list'), there = new Map(list), old = list.filter(([id, t]) => !used.has(id) && Date.now() - t > 30 * 864e5).map(x => x[0]); if (old.length) await call('img.del', { ids: old });
    for (const id of used) { const r = all.get(id); if (r?.up && !there.has(id)) { r.up = false; await store.put('images', r); } } await setCfg({ listed: Date.now() });
  }
  for (const id of used) {
    const r = all.get(id);
    if (r && !r.up) {
      const meta = JSON.stringify({ m: r.locked ? r.mime : r.blob.type, l: r.locked || 0, w: r.w, h: r.h }); let b = await bytes(r.blob); if (p) b = await seal(p.key, b);
      await call('img.put', { id, b64: toB64(b), mime: p || r.locked ? 'application/octet-stream' : r.blob.type, meta: p ? 'x' + await sealText(p.key, meta) : meta });
      const now = await store.get('images', id); if (now) await store.put('images', { ...now, up: true });
    } else if (!r) {
      const g = await call('img.get', { id }); if (g.missing || !g.b64) continue;
      try { let b = fromB64(g.b64), m = g.meta || '{}'; if (m[0] === 'x') { if (!p) continue; m = await openText(p.key, m.slice(1)); b = await open(p.key, b); } m = JSON.parse(m);
        await store.put('images', { id, blob: new Blob([b], { type: m.l ? '' : m.m }), mime: m.m, locked: m.l || undefined, w: m.w, h: m.h, up: true, t: Date.now() }); dropUrl(id); dispatchEvent(new CustomEvent('tuck-image', { detail: id })); } catch (e) { console.warn('image', id, e); }
    }
  }
}
export function start() {
  set(isOn() ? 'busy' : 'off'); if (isOn()) syncNow();
  store.onChange((ids, src) => { if (isOn() && src === 'local') soon(); });
  const wake = () => { if (isOn() && !document.hidden) syncNow(); };
  addEventListener('online', wake); addEventListener('offline', () => isOn() && set('offline', 'No connection. Your changes are safe here and will sync later.'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (isOn() && S.local.dirty) syncNow(); } else wake(); });
  setInterval(wake, 45000);
}
