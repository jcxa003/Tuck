import * as store from './store.js';
import { S } from './store.js';
import * as nav from './nav.js';
import * as sync from './sync.js';
import * as V from './views.js';
import * as E from './editorview.js';
import { importSheet, offerLink } from './settings.js';
import { purgeTemp } from './share.js';
import { icon } from './icons.js';
import { mk, fromText } from './doc.js';
import { shrink } from './img.js';
import { menu, toast } from './ui.js';
import { $, $$, esc } from './util.js';

const newHere = () => { const [v, k, id] = V.current().split(':'); return v === 'list' && k === 'folder' ? { folder: id } : v === 'list' && k === 'tag' ? { tags: [decodeURIComponent(id)] } : {}; };
const go = {
  new: () => E.newNote(newHere()), back: () => nav.back(), sync: () => V.syncSheet(), import: importSheet,
  tpl: () => menu('Start from a template', [...S.notes.values()].filter(n => n.tpl && !n.trash).sort((a, b) => a.title.localeCompare(b.title)).map(t => ({ icon: 'template', label: `${t.icon} ${t.title.replace(/[,\s]*\{date\}/, '')}`, run: () => E.fromTemplate(t.id, newHere()) }))),
};
function shell() {
  $('#side').innerHTML = `<div class="brand"><img src="icons/icon-192.png" alt="" width="34" height="34"><b>Tuck</b></div><div class="newrow"><button class="newb" data-go="new">${icon('plus')}<span>New note</span></button><button class="newt" data-go="tpl" aria-label="Start from a template" title="Start from a template">${icon('template')}</button></div>${V.TABS.map(([k, t, i]) => `<button data-tab="${k}" data-view="${k}">${icon(i)}<span>${t}</span></button>`).join('')}<h2>Folders</h2><div id="sidefolders"></div>`;
  const b = ([k, t, i]) => `<button data-tab="${k}" data-view="${k}">${icon(i)}<span>${t}</span></button>`; $('#tabs').innerHTML = b(V.TABS[0]) + b(V.TABS[1]) + `<button class="plus" data-go="new" aria-label="New note">${icon('plus')}</button>` + b(V.TABS[2]) + b(V.TABS[3]);
  $('#selbar').innerHTML = `<button class="ib" data-bulk="close" aria-label="Stop selecting">${icon('x')}</button><span></span>${[['pin', 'Pin'], ['folder', 'Folder'], ['color', 'Paper and colour', 'look'], ['archive', 'Archive'], ['trash', 'Delete']].map(([k, t, i]) => `<button class="ib" data-bulk="${k}" aria-label="${t}" title="${t}">${icon(i || k)}</button>`).join('')}`;
  document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) return go[g.dataset.go]?.(); const v = e.target.closest('#side [data-view],#tabs [data-view],.tile[data-view],.chip[data-view]'); if (v) return V.go(v.dataset.view); const k = e.target.closest('[data-bulk]'); if (k) V.bulk(k.dataset.bulk); });
}
addEventListener('keydown', e => {
  if (E.shortcut(e)) return; const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if (e.key === 'Escape' && nav.top().kind !== 'root' && nav.top().kind !== 'page') { e.preventDefault(); return nav.back(); }
  if (typing || e.ctrlKey || e.metaKey || e.altKey || !['root', 'page'].includes(nav.top().kind)) return;
  if (e.key === 'n') { e.preventDefault(); go.new(); } else if (e.key === '/') { e.preventDefault(); if (V.current() !== 'notes') V.go('notes'); $$('#q').pop()?.focus(); }
});

function worker() {
  if (!('serviceWorker' in navigator)) return; let reload = false; const had = !!navigator.serviceWorker.controller;
  const offer = w => { if (!w || !had) return; const b = $('#update'); b.hidden = false; $('.later', b).onclick = () => { b.hidden = true; }; $('.upd', b).onclick = async () => { await E.commit(); reload = true; w.postMessage('skip'); setTimeout(() => location.reload(), 3000); }; };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reload) location.reload(); });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(r => {
    if (r.waiting) offer(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') offer(r.waiting || w); }); });
    navigator.serviceWorker.ready.then(x => x.active.postMessage('heal')); let last = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 36e5) { last = Date.now(); r.update().catch(() => { }); } });
  }).catch(e => console.warn('worker', e));
}
async function arrive(q, hash) {
  const l = sync.parseLink(hash); if (l) return offerLink(l);
  if (q.has('share')) {
    const s = await purgeTemp(); if (!s) return; const ls = fromText([s.text, s.url && !(s.text || '').includes(s.url) ? s.url : ''].filter(Boolean).join('\n')); const pics = [];
    for (const f of s.files || []) try { const x = await shrink(f); pics.push(mk('img', '', { img: await store.addImage(x), w: 'l', ar: +(x.w / x.h).toFixed(3) })); } catch (e) { toast(e.message); }
    E.newNote({ title: s.title || '' }, [...ls.filter((x, i) => x.h || i < ls.length - 1), ...pics], { fromTpl: true }); return E.commit();
  }
  if (q.get('new') === 'list') E.newNote({}, [mk('todo')]); else if (q.has('new')) E.newNote();
}
(async () => {
  const q = new URLSearchParams(location.search), hash = location.hash;
  try { await store.init(); } catch (e) { document.body.innerHTML = '<div class="empty"><h2>Tuck can’t open its storage</h2><p>This usually means a private window, or that the disk is full. Open the app in a normal Chrome window and try again.</p></div>'; throw e; }
  store.setFail(() => toast('This device is out of storage, so the last change wasn’t saved. Free some space, then edit the note again.'));
  await nav.start(); shell(); V.startPages(); document.body.classList.add('ready');
  sync.hooks({ flush: E.commit, typing: E.typing }); sync.setNotify(n => toast(n > 1 ? `${n} notes were edited on both devices. Both versions are kept.` : 'A note was edited on both devices. Both versions are kept.')); sync.start();
  document.addEventListener('visibilitychange', () => { if (document.hidden) E.commit(); }); addEventListener('pagehide', () => E.commit());
  store.purgeTrash(); store.gcImages(); navigator.storage?.persist?.(); worker(); await arrive(q, hash);
  addEventListener('hashchange', () => { const l = sync.parseLink(location.hash); if (l) { history.replaceState(history.state, '', location.pathname); offerLink(l); } });
})();
