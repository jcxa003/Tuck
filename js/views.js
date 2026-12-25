import * as store from './store.js';
import { S } from './store.js';
import * as nav from './nav.js';
import * as sync from './sync.js';
import * as E from './editorview.js';
import * as lock from './lock.js';
import { askPin } from './pin.js';
import { plain, lineText, numbers } from './doc.js';
import { icon } from './icons.js';
import { menu, sheet, toast, ask, confirm, copyText } from './ui.js';
import { HUES, apply } from './look.js';
import { url } from './img.js';
import { paperOf, cls, style, fill } from './papers.js';
import { lookPage } from './lookpage.js';
import { settingsPage, syncSheet } from './settings.js';
import { toText, toHtml } from './doc.js';
import { $, $$, el, esc, when, plural, isPhone, debounce } from './util.js';
export const TABS = [['notes', 'Notes', 'notes'], ['library', 'Library', 'library'], ['look', 'Look', 'look'], ['settings', 'Settings', 'settings']];
const F = { q: '', folder: '', tag: '', type: '' };   // the Notes tab's own filters; nothing else changes them
let sel = null;

// --- sync chip, on every page
const CH = { off: ['cloudoff', 'Sync off'], ok: ['cloud', 'Synced'], busy: ['sync', 'Syncing'], offline: ['cloudoff', 'Offline'], error: ['info', 'Sync problem'], pass: ['key', 'Passphrase'] };
const chip = () => { const [i, t] = CH[sync.status.s]; return `<button class="sync s-${sync.status.s}" data-go="sync" aria-label="${t}. Open sync">${icon(i)}<span>${t}</span></button>`; };
sync.onStatus(() => $$('.sync').forEach(b => { b.outerHTML = chip(); }));
export const head = (title, back, extra = '') => `<div class="banner" aria-hidden="true"></div><header class="ph">${back ? `<button class="ib" data-go="back" aria-label="Back">${icon('back')}</button>` : ''}<h1>${esc(title)}</h1>${extra}${chip()}</header>`;

// --- pages
const host = () => $('#pages');
const pageOf = () => [...nav.stack].reverse().find(e => e.page);
export const current = () => pageOf()?.view || 'notes';
function build(view) {
  const p = el(`<main class="page" data-view="${esc(view)}"></main>`); const [k, a, b] = view.split(':');
  const r = k === 'notes' ? notesPage(p) : k === 'library' ? libraryPage(p) : k === 'look' ? lookPage(p) : k === 'settings' ? settingsPage(p) : listPage(p, a, b); gestures(p); return { el: p, render: r };
}
export function startPages() { const e = nav.stack[0]; Object.assign(e, { view: 'notes', page: build('notes') }); host().append(e.page.el); e.page.render(); mark(); apply(); }
export function go(view) {
  if (current() === view) { scrollTo({ top: 0, behavior: 'smooth' }); return; } endSelect(); const from = pageOf(); from.y = scrollY; from.page.el.hidden = true; $('.res', from.page.el).replaceChildren(); // redrawn when you come back
 
  const page = build(view), e = nav.push({ kind: 'page', view, page, onPop() { endSelect(); page.el.remove(); const p = pageOf(); p.page.el.hidden = false; p.page.render(); mark(); apply(); scrollTo(0, p.y || 0); } });
  host().append(page.el); page.render(); mark(); apply(); scrollTo(0, 0); return e;
}
function mark() { const v = current().split(':')[0], t = { list: 'library' }[v] || v; $$('[data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === t ? 'page' : 'false')); side(); }
let stale = false; export function refresh() { if (E.isEditing()) { stale = true; return; } stale = false; pageOf()?.page.render(); side(); }
E.setClosed(() => refresh()); const later = debounce(refresh, 30); store.onChange(ids => { if (ids.some(i => i === 'look' || i === '*')) apply(); if (E.isEditing()) stale = true; else later(); });
addEventListener('tuck-image', () => later()); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => later());
function side() {
  const v = current(), d = $('#sidefolders'); if (!d) return; const c = new Map(); for (const n of S.notes.values()) if (store.visible(n)) c.set(n.folder, (c.get(n.folder) || 0) + 1);
  d.innerHTML = store.folders().map(f => `<button data-view="list:folder:${f.id}" aria-current="${v === 'list:folder:' + f.id ? 'page' : 'false'}"><span class="fe">${f.icon ? esc(f.icon) : icon('folder')}</span><span class="nm">${esc(f.name)}</span><small>${c.get(f.id) || 0}</small></button>`).join('') || '<p>Folders you make show up here.</p>';
}

// --- finding and ordering
export const words = q => q.toLowerCase().split(/\s+/).filter(Boolean);
const mark2 = (t, ws) => { let h = esc(t); if (!ws.length) return h; const re = new RegExp('(' + ws.map(w => esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi'); return h.split(/(&\w+;|&#39;)/).map(x => /^&/.test(x) ? x : x.replace(re, '<mark>$1</mark>')).join(''); };
function order(ns, q) { const s = S.local.sort || 'edited', ws = words(q || ''), by = { edited: (a, b) => b.edited - a.edited, created: (a, b) => b.created - a.created, title: (a, b) => store.titleOf(a).localeCompare(store.titleOf(b), undefined, { numeric: true, sensitivity: 'base' }) }[s]; const r = n => ws.length && ws.every(w => n.title.toLowerCase().includes(w)) ? 1 : 0; return ns.sort((a, b) => r(b) - r(a) || by(a, b)); }
const match = (n, ws) => { const l = store.info(n).low + ' ' + n.tags.join(' ').toLowerCase(); return ws.every(w => l.includes(w)); };

// --- note cards
function preview(n, ws, max) {
  const f = store.info(n); if (n.lock) return `<p class="lk">${icon('lock')} Locked</p>`; let ls = f.lines.map((l, i) => ({ l, i })), num = numbers(f.lines); ls = ls.filter(({ l }) => l.t !== 'img' && l.t !== 'hr' && lineText(l).trim());
  if (!n.title.trim() && ls.length && lineText(ls[0].l).slice(0, 80) === store.titleOf(n)) ls.shift();
  if (ws.length) { const k = ls.findIndex(({ l }) => ws.some(w => lineText(l).toLowerCase().includes(w))); if (k > 2) ls = ls.slice(k - 1); }
  const strike = n.strike ?? store.prefs().strike, more = ls.length - max;
  return ls.slice(0, max).map(({ l, i }) => `<p class="l-${l.t}${l.on ? ' on' : ''}${l.on && strike ? ' st' : ''}" style="--i:${Math.min(3, l.i)}">${l.t === 'todo' ? '<i class="bx"></i>' : l.t === 'ul' ? '<i class="bu"></i>' : l.t === 'ol' ? `<i class="nu">${num[i]}.</i>` : ''}<span>${mark2(lineText(l).replace(/\n/g, ' ').slice(0, 180), ws)}</span></p>`).join('') + (more > 0 ? `<p class="mo">${more} more ${more === 1 ? 'line' : 'lines'}</p>` : '');
}
export function card(n, ws, o = {}) {
  const pp = paperOf(n), f = store.info(n), fo = !o.inFolder && store.folder(n.folder), c = f.todo, w = o.where && (n.arch ? 'In Archive' : '');
  return `<article class="card${n.color ? ' hued' : ''}${n.pin && !n.trash ? ' pinned' : ''}${sel?.has(n.id) ? ' sel' : ''} ${cls(pp)}" style="${n.color ? `--hue:${HUES[n.color]};` : ''}${pp ? esc(style(pp)) : ''}" data-id="${n.id}" tabindex="0" role="button" aria-label="${esc(store.titleOf(n))}${n.pin ? ', pinned' : ''}">
<div class="in-c">${f.img ? `<div class="th" data-th="${f.img}"></div>` : ''}<div class="cb"><h3>${n.icon ? `<span class="ci">${esc(n.icon)}</span>` : ''}${mark2(store.titleOf(n), ws)}</h3><div class="pv">${preview(n, ws, S.local.view === 'list' ? 2 : 8)}</div>
<footer><span class="mt">${w ? esc(w) + ', ' : ''}${esc(n.trash ? `Deletes in ${plural(Math.max(1, 30 - Math.floor((Date.now() - n.trash) / 864e5)), 'day')}` : when(S.local.sort === 'created' ? n.created : n.edited))}${fo ? `<b>${esc(fo.icon ? fo.icon + ' ' : '')}${esc(fo.name)}</b>` : ''}${c.n && !n.lock ? `<b class="pg">${c.on}/${c.n}</b>` : ''}</span><button class="ib mm" data-more aria-label="Options for ${esc(store.titleOf(n))}">${icon('more')}</button></footer></div></div></article>`;
}
let cols = 0;
function wall(ns, ws, o) {
  const list = S.local.view === 'list', w = $('#pages').clientWidth - (isPhone() ? 28 : 64); cols = list ? 1 : Math.max(2, Math.floor((Math.min(w, 1320) + 14) / 254));
  const c = Array.from({ length: cols }, () => []); ns.forEach((n, i) => c[i % cols].push(card(n, ws, o))); return `<div class="wall ${list ? 'aslist' : ''}">${c.map(x => `<div class="col">${x.join('')}</div>`).join('')}</div>`;
}
addEventListener('resize', debounce(() => { if (!E.isEditing()) refresh(); else stale = true; }, 150));
function thumbs(r) { $$('.card.pk-photo', r).forEach(d => fill(d, paperOf(S.notes.get(d.dataset.id)), true)); $$('[data-th]', r).forEach(d => url(d.dataset.th, true).then(u => { if (u) d.style.backgroundImage = `url("${u}")`; })); }
const empty = (i, t, p, b = '') => `<div class="empty">${icon(i)}<h2>${t}</h2><p>${p}</p>${b}</div>`;

// --- Notes
const tools = () => `<button class="chip" data-f="sort">${icon('caret')}<span>${{ edited: 'Edited', created: 'Created', title: 'Title' }[S.local.sort || 'edited']}</span></button><button class="ib vw" data-f="view" aria-label="${S.local.view === 'list' ? 'Show as grid' : 'Show as list'}" title="Grid or list">${icon(S.local.view === 'list' ? 'grid' : 'list')}</button>`;
function notesPage(p) {
  p.innerHTML = head('Notes') + `<div class="find"><label class="sbox">${icon('search')}<input id="q" type="search" placeholder="Search notes" aria-label="Search notes" autocomplete="off" enterkeyhint="search"><button class="ib cl" aria-label="Clear search">${icon('x')}</button></label><div class="filters"></div></div><div class="res"></div>`;
  const q = $('#q', p); q.value = F.q; q.oninput = debounce(() => { F.q = q.value; render(); }, 60); $('.cl', p).onclick = () => { q.value = F.q = ''; render(); q.focus(); };
  function render() {
    const ws = words(F.q); $('.cl', p).style.visibility = F.q ? '' : 'hidden'; if (F.folder && !store.folder(F.folder)) F.folder = '';
    const fo = store.folder(F.folder), ty = { list: 'With lists', image: 'With pictures', lock: 'Locked' }[F.type];
    $('.filters', p).innerHTML = `<button class="chip" data-f="folder" aria-pressed="${!!fo}">${icon('folder')}<span>${esc(fo ? fo.name : 'Folder')}</span></button><button class="chip" data-f="tag" aria-pressed="${!!(F.tag || F.type)}">${icon('tag')}<span>${esc(F.tag || ty || 'Filter')}</span></button>` + tools();
    const base = [...S.notes.values()].filter(n => !n.tpl && !n.trash), all = base.filter(n => (ws.length ? true : !n.arch) && (!F.folder || n.folder === F.folder) && (!F.tag || n.tags.includes(F.tag)) && (F.type !== 'list' || store.info(n).todo.n) && (F.type !== 'image' || n.imgs.length) && (F.type !== 'lock' || n.lock) && match(n, ws));
    const r = $('.res', p), filt = F.folder || F.tag || F.type;
    if (!all.length) r.innerHTML = ws.length ? empty('search', `Nothing matches “${esc(F.q)}”`, 'Try fewer letters. Locked notes are only searched by title.' + (filt ? ' A filter is also on.' : ''), filt ? '<button class="btn" data-f="clear">Clear filters</button>' : '') : filt ? empty('folder', 'No notes here', 'Nothing fits this filter.', '<button class="btn" data-f="clear">Clear filters</button>')
      : base.some(n => !n.trash) ? empty('archive', 'All tidy', 'Your notes are all in the Archive. You’ll find it in Library.') : empty('notes', 'Your first note is one tap away', 'Write anything, and turn just the lines you want into tick boxes. Moving from another app? Bring your notes with you.', '<div class="two"><button class="btn p" data-go="new">Write a note</button><button class="btn" data-go="import">Import notes</button></div>');
    else if (ws.length) r.innerHTML = `<h2 class="sec">${plural(all.length, 'note')} found</h2>` + wall(order(all, F.q), ws, { where: 1 });
    else { order(all); const pins = all.filter(n => n.pin), rest = all.filter(n => !n.pin); r.innerHTML = (pins.length ? '<h2 class="sec">Pinned</h2>' + wall(pins, ws, {}) : '') + (rest.length ? (pins.length ? '<h2 class="sec">Everything else</h2>' : '') + wall(rest, ws, {}) : ''); }
    thumbs(r); count();
  }
  return render;
}
const sortMenu = () => menu('Sort notes by', [['edited', 'Last edited', 'restore'], ['created', 'Date created', 'plus'], ['title', 'Title, A to Z', 'list']].map(([k, l, i]) => ({ icon: (S.local.sort || 'edited') === k ? 'check' : i, label: l, run: () => { store.setLocal({ sort: k }); refresh(); } })));
function filterMenu() {
  const ts = store.tags(), on = (k, v) => { F.tag = k === 'tag' ? v : ''; F.type = k === 'type' ? v : ''; refresh(); }; const c = b => b ? 'check' : null;
  menu('Show only', [{ icon: c(!F.tag && !F.type) || 'notes', label: 'Everything', run: () => on() }, ...[['list', 'Notes with lists', 'todo'], ['image', 'Notes with pictures', 'image'], ['lock', 'Locked notes', 'lock']].map(([k, l, i]) => ({ icon: c(F.type === k) || i, label: l, run: () => on('type', k) })), ts.length && '-', ...ts.map(([t, n]) => ({ icon: c(F.tag === t) || 'tag', label: t, sub: plural(n, 'note'), run: () => on('tag', t) }))]);
}
const filt = { sort: sortMenu, view() { store.setLocal({ view: S.local.view === 'list' ? 'grid' : 'list' }); refresh(); }, folder: () => E.folderSheet(F.folder, f => { F.folder = f; refresh(); }, 'Show a folder'), tag: filterMenu, clear() { F.folder = F.tag = F.type = ''; refresh(); } };

// --- Library
const tile = (v, i, t, n) => `<button class="tile" data-view="${esc(v)}">${i}<span><b>${esc(t)}</b><small>${n}</small></span>${icon('chev')}</button>`;
function libraryPage(p) {
  p.innerHTML = head('Library') + '<div class="res narrow"></div>';
  return () => {
    const all = [...S.notes.values()], c = f => all.filter(f).length, n = x => plural(x, 'note');
    $('.res', p).innerHTML = `<section><div class="sh2"><h2>Folders</h2><button class="btn sm" data-lib="folder">${icon('plus')}New folder</button></div>${store.folders().length ? `<div class="tiles">${store.folders().map(f => tile('list:folder:' + f.id, `<span class="fe">${f.icon ? esc(f.icon) : icon('folder')}</span>`, f.name, n(c(x => store.visible(x) && x.folder === f.id)))).join('')}</div>` : '<p class="hint">A folder is a note’s one home, like Travel or Work. Make one to start sorting.</p>'}</section>
<section><div class="sh2"><h2>Tags</h2></div>${store.tags().length ? `<div class="tagbox">${store.tags().map(([t, k]) => `<button class="chip" data-view="${esc('list:tag:' + encodeURIComponent(t))}">${icon('tag')}<span>${esc(t)}</span><small>${k}</small></button>`).join('')}</div>` : '<p class="hint">Tags cut across folders. Add them from inside any note.</p>'}</section>
<section><div class="sh2"><h2>Templates</h2><button class="btn sm" data-lib="tpl">${icon('plus')}New template</button></div><div class="tiles">${order(all.filter(x => x.tpl && !x.trash)).sort((a, b) => a.title.localeCompare(b.title)).map(t => `<div class="tile tp2"><button class="mainb" data-usetpl="${esc(t.id)}"><span class="fe">${esc(t.icon || '📄')}</span><span><b>${esc(t.title.replace(/\{date\}/, 'today’s date') || 'Untitled template')}</b><small>Tap to start a note</small></span></button><button class="ib" data-tplmore="${esc(t.id)}" aria-label="Template options">${icon('more')}</button></div>`).join('') || '<p class="hint">No templates left. <button class="lnk" data-lib="tplback">Bring back the built-in ones</button></p>'}</div></section>
<section><div class="sh2"><h2>Put away</h2></div><div class="tiles">${tile('list:archive', `<span class="fe">${icon('archive')}</span>`, 'Archive', n(c(x => x.arch && !x.trash && !x.tpl)))}${tile('list:trash', `<span class="fe">${icon('trash')}</span>`, 'Trash', n(c(x => x.trash)))}</div></section>`;
  };
}
const lib = {
  async folder() { const v = await ask({ title: 'New folder', label: 'Folder name', ok: 'Create', max: 40 }); if (v) store.addFolder(v); },
  tpl() { E.newNote({ tpl: true, title: '', tags: [] }); }, tplback() { store.restoreTemplates(); },
};
function tplMenu(id) { const t = S.notes.get(id); menu(t.title.replace(/\{date\}/, 'today’s date'), [{ icon: 'plus', label: 'Start a note from it', run: () => E.fromTemplate(id) }, { icon: 'edit', label: 'Edit template', sub: '{date} in the title becomes today’s date', run: () => E.openNote(id) }, { icon: 'trash', label: 'Delete template', danger: true, run: () => E.trash([id]) }]); }

// --- one folder, one tag, Archive, Trash
function listPage(p, kind, key) {
  const get = () => [...S.notes.values()].filter(n => kind === 'trash' ? n.trash : kind === 'archive' ? n.arch && !n.trash && !n.tpl : kind === 'folder' ? store.visible(n) && n.folder === key : store.visible(n) && n.tags.includes(decodeURIComponent(key)));
  const name = () => kind === 'folder' ? store.folder(key)?.name || 'Folder' : kind === 'tag' ? decodeURIComponent(key) : kind === 'archive' ? 'Archive' : 'Trash';
  p.innerHTML = head(name(), true, kind === 'archive' ? '' : `<button class="ib" data-pm="${kind}" aria-label="Options">${icon('more')}</button>`) + `<div class="find"><div class="filters">${kind === 'folder' ? `<button class="chip" data-newin="${key}">${icon('plus')}<span>New note here</span></button>` : '<span class="fl"></span>'}<span class="tl"></span></div></div><div class="res"></div>`; p.dataset.kind = kind; p.dataset.key = key || '';
  return () => {
    $('h1', p).textContent = name(); $('.tl', p).innerHTML = tools(); const ns = order(get()), r = $('.res', p); const pins = ns.filter(n => n.pin), rest = ns.filter(n => !n.pin);
    r.innerHTML = (kind === 'trash' && ns.length ? '<p class="hint">Notes here are deleted for good after 30 days.</p>' : '') + (ns.length ? wall([...pins, ...rest], [], { inFolder: kind === 'folder' }) : kind === 'trash' ? empty('trash', 'Trash is empty', 'Deleted notes wait here for 30 days, so you can always change your mind.') : kind === 'archive' ? empty('archive', 'Nothing archived', 'Archive a note to clear it from Notes without deleting it. On your phone, swipe a note to the right.') : empty(kind === 'folder' ? 'folder' : 'tag', 'No notes here yet', kind === 'folder' ? 'Use “New note here”, or move notes in from their menu.' : 'No notes carry this tag any more.')); thumbs(r); count();
  };
}
const pageMenu = {
  folder(id) { const f = store.folder(id); menu(f.name, [{ icon: 'edit', label: 'Rename', run: async () => { const v = await ask({ title: 'Rename folder', label: 'Folder name', value: f.name, max: 40 }); if (v) store.setMisc('f:' + id, { ...f, name: v }); } }, { icon: 'smile', label: 'Choose an emoji', run: () => { E.styleSheet({ color: '', icon: f.icon }, p => { if ('icon' in p) store.setMisc('f:' + id, { ...store.folder(id), icon: p.icon }); }, 'emoji', true); } }, { icon: 'trash', label: 'Delete folder', sub: 'The notes inside are kept', danger: true, run: async () => { const u = store.removeFolder(id); await nav.back(); toast('Folder deleted. Its notes are still in Notes.', u); } }]); },
  tag(k) { const t = decodeURIComponent(k), ids = () => [...S.notes.values()].filter(n => n.tags.includes(t)).map(n => n.id); menu(t, [{ icon: 'edit', label: 'Rename tag', run: async () => { const v = await ask({ title: 'Rename tag', label: 'Tag', value: t, max: 30 }); if (v && v !== t) { const u = store.setMeta(ids(), n => ({ tags: [...new Set(n.tags.map(x => x === t ? v : x))] })); await nav.back(); toast('Tag renamed', u); } } }, { icon: 'trash', label: 'Remove tag', sub: 'From every note. The notes are kept', danger: true, run: async () => { const u = store.setMeta(ids(), n => ({ tags: n.tags.filter(x => x !== t) })); await nav.back(); toast('Tag removed', u); } }]); },
  trash() { const ids = [...S.notes.values()].filter(n => n.trash).map(n => n.id); menu('Trash', [{ icon: 'restore', label: 'Restore everything', run: () => ids.length && E.untrash(ids) }, { icon: 'trash', label: 'Empty Trash', danger: true, run: async () => { if (ids.length && await confirm('Empty Trash?', `${plural(ids.length, 'note')} will be deleted for good, on all your devices.`, 'Delete for good', true)) toast('Trash emptied', store.destroy(ids)); } }]); },
};

// --- card menu, selection, gestures
function noteMenu(id) {
  const n = S.notes.get(id), ids = [id]; if (n.trash) return menu(store.titleOf(n), [{ icon: 'restore', label: 'Restore', run: () => E.untrash(ids) }, { icon: 'trash', label: 'Delete for good', danger: true, run: () => toast('Deleted for good', store.destroy(ids)) }]);
  menu(store.titleOf(n), [{ icon: 'pin', label: n.pin ? 'Unpin' : 'Pin to the top', run: () => { const u = store.setMeta(ids, { pin: !n.pin }); toast(n.pin ? 'Unpinned' : 'Pinned to the top', u); } }, !n.lock && { icon: 'copy', label: 'Copy', sub: 'Text and tick boxes', run: async () => { const l = store.info(n).lines, t = n.title ? n.title + '\n\n' : ''; toast(await copyText(t + toText(l), (n.title ? `<h2>${esc(n.title)}</h2>` : '') + toHtml(l)) ? 'Copied' : 'Copying was blocked by the browser.'); } }, { icon: 'folder', label: 'Folder', run: () => E.folderSheet(n.folder, f => moveTo(ids, f)) }, { icon: 'tag', label: 'Tags', run: () => E.tagSheet(n.tags, t => store.setMeta(ids, { tags: t })) }, { icon: 'look', label: 'Paper, colour and emoji', run: () => E.styleSheet(n, p => store.setMeta(ids, p)) }, '-',
    !n.lock && { icon: 'lock', label: 'Lock with PIN', run: () => E.lockNote(id) }, { icon: 'down', label: 'Export', run: () => E.exportSheet(n) }, { icon: 'select', label: 'Select several', run: () => select(id) }, '-', { icon: 'archive', label: n.arch ? 'Move out of Archive' : 'Archive', run: () => E.archive(ids, !n.arch) }, { icon: 'trash', label: 'Delete', danger: true, run: () => E.trash(ids) }]);
}
const moveTo = (ids, f) => { const u = store.setMeta(ids, { folder: f }); toast(f ? `Moved to ${store.folder(f).name}` : 'Taken out of its folder', u); };
let selEntry;
export function select(id) { if (!sel) { sel = new Set(); selEntry = nav.push({ kind: 'select', onPop() { sel = null; $('#selbar').hidden = true; $$('.card.sel').forEach(c => c.classList.remove('sel')); } }); $('#selbar').hidden = false; } sel.has(id) ? sel.delete(id) : sel.add(id); $$(`.card[data-id="${id}"]`).forEach(c => c.classList.toggle('sel', sel.has(id))); count(); if (!sel.size) nav.close(selEntry); }
function endSelect() { if (sel) { sel = null; $('#selbar').hidden = true; } }
function count() { if (sel) $('#selbar span').textContent = `${sel.size} selected`; }
export async function bulk(k) {
  if (!sel?.size) return; const ids = [...sel], trashy = ids.some(i => S.notes.get(i)?.trash); if (k === 'close') return nav.close(selEntry); await nav.close(selEntry);
  if (trashy) return k === 'trash' ? toast(`${plural(ids.length, 'note')} deleted for good`, store.destroy(ids)) : E.untrash(ids);
  if (k === 'pin') { const on = !ids.every(i => S.notes.get(i).pin); toast(on ? 'Pinned' : 'Unpinned', store.setMeta(ids, { pin: on })); } else if (k === 'folder') E.folderSheet('', f => moveTo(ids, f)); else if (k === 'color') E.styleSheet({ color: '', icon: '' }, p => store.setMeta(ids, p)); else if (k === 'archive') E.archive(ids, !ids.every(i => S.notes.get(i).arch)); else if (k === 'trash') E.trash(ids);
}
function gestures(p) {
  let c = null, x = 0, y = 0, lp = 0, dx = 0, mode = '', skip = 0, scrolled = 0; const stop = () => { clearTimeout(lp); lp = 0; }; const reset = () => { if (c) { c.style.transition = 'transform .18s'; c.style.transform = ''; const k = c; setTimeout(() => { k.style.transition = ''; k.parentElement?.classList.remove('sw'); k.classList.remove('r', 'l'); k.removeAttribute('data-sw'); }, 190); } c = null; mode = ''; dx = 0; stop(); };
  addEventListener('scroll', () => { scrolled = Date.now(); stop(); if (mode !== 'swipe') c = null; }, { passive: true });
  p.addEventListener('pointerdown', e => { const k = e.target.closest('.card'); if (!k || e.pointerType === 'mouse' || e.target.closest('[data-more]')) return; if (!e.isPrimary) return reset(); c = k; x = e.clientX; y = e.clientY; mode = ''; dx = 0; stop(); if (Date.now() - scrolled > 200) lp = setTimeout(() => { lp = 0; if (c && !mode) { skip = Date.now(); navigator.vibrate?.(12); const id = c.dataset.id; c = null; select(id); } }, 550); });
  p.addEventListener('pointermove', e => {
    if (!c || e.pointerType === 'mouse') return; const ax = e.clientX - x, ay = e.clientY - y; if (Math.hypot(ax, ay) > 8) stop();
    if (!mode) { if (Math.abs(ay) > 10 && Math.abs(ay) >= Math.abs(ax)) { mode = 'scroll'; return; } if (Math.abs(ax) > 14 && Math.abs(ax) > Math.abs(ay) * 1.8 && !sel) { mode = 'swipe'; c.setPointerCapture?.(e.pointerId); c.parentElement.classList.add('sw'); } }
    if (mode === 'swipe') { dx = ax; const v = p.dataset.kind, t = v === 'trash' || v === 'archive'; c.style.transform = `translateX(${dx}px)`; c.dataset.sw = dx > 0 ? (t ? 'Restore' : 'Archive') : (v === 'trash' ? '' : 'Trash'); c.classList.toggle('r', dx > 0); c.classList.toggle('l', dx < 0); }
  });
  p.addEventListener('pointerup', () => {
    if (mode === 'swipe') { skip = Date.now(); const id = c.dataset.id, v = p.dataset.kind, far = Math.abs(dx) > Math.min(110, c.offsetWidth * .4), d = dx; reset(); if (far) { if (d > 0) v === 'trash' ? E.untrash([id]) : E.archive([id], v !== 'archive'); else if (v !== 'trash') E.trash([id]); } } else { stop(); c = null; mode = ''; }
  }); p.addEventListener('pointercancel', reset);
  p.addEventListener('contextmenu', e => { const k = e.target.closest('.card'); if (!k) return; e.preventDefault(); if (e.pointerType === 'mouse' || (!isPhone() && !matchMedia('(pointer:coarse)').matches)) noteMenu(k.dataset.id); });
  const openC = async id => { if (sel) return select(id); const n = S.notes.get(id); if (!n) return; if (n.trash) return noteMenu(id); E.openNote(id, { query: current() === 'notes' ? F.q.trim() : '' }); };
  p.addEventListener('click', e => {
    if (Date.now() - skip < 400) { e.preventDefault(); return; } const b = s => e.target.closest(s); let t;
    if ((t = b('[data-more]'))) return sel ? select(t.closest('.card').dataset.id) : noteMenu(t.closest('.card').dataset.id); if ((t = b('.card'))) return e.ctrlKey || e.metaKey ? select(t.dataset.id) : openC(t.dataset.id);
    if ((t = b('[data-f]')) && filt[t.dataset.f]) return filt[t.dataset.f](); if ((t = b('[data-lib]'))) return lib[t.dataset.lib](); if ((t = b('[data-usetpl]'))) return E.fromTemplate(t.dataset.usetpl); if ((t = b('[data-tplmore]'))) return tplMenu(t.dataset.tplmore); if ((t = b('[data-pm]'))) return pageMenu[t.dataset.pm](p.dataset.key); if ((t = b('[data-newin]'))) return E.newNote({ folder: t.dataset.newin });
  });
  p.addEventListener('keydown', e => { const k = e.target.classList?.contains('card') && e.target; if (!k) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openC(k.dataset.id); } else if (e.key === 'Delete') { E.trash([k.dataset.id]); } });
}
export { syncSheet };
