import * as store from './store.js';
import { S } from './store.js';
import * as nav from './nav.js';
import * as lock from './lock.js';
import { Editor } from './editor.js';
import { pct, numbers, serial, mk, fromBody, toBody, isBlank, todoCount, toText, toMd, toHtml, plain } from './doc.js';
import { icon } from './icons.js';
import { sheet, menu, toast, ask, copyText } from './ui.js';
import { askPin, setPin } from './pin.js';
import { shrink, url, blobOf } from './img.js';
import { openCrop } from './imgedit.js';
import { exportNote } from './exporter.js';
import * as history from './history.js';
import { HUES } from './look.js';
import { PAPERS, paperOf, cls, style, fill } from './papers.js';
import { $, $$, el, esc, whenFull, today, pickFiles, plural, isPhone } from './util.js';
let cur = null, onClosed = () => { }, last = 0; export const setClosed = f => { onClosed = f; };
export const isEditing = () => !!cur;
export const typing = () => cur && Date.now() - last < 1200;
const T = (k, i, label, x = '') => `<button class="tbtn ${x}" data-act="${k}" aria-label="${label}" title="${label}">${/^(H[123]|B|I|U|S|Aa)$/.test(i) ? `<span class="gl gl-${k}">${i}</span>` : icon(i)}</button>`;
const BAR = `<div class="tb" role="toolbar" aria-label="Formatting">${T('todo', 'todo', 'Tick boxes')}${T('ul', 'ul', 'Bullet list')}${T('ol', 'ol', 'Numbered list')}<i class="sp"></i>${T('h1', 'H1', 'Big heading', 'wd')}${T('h2', 'H2', 'Heading', 'wd')}${T('h3', 'H3', 'Small heading', 'wd')}${T('quote', 'quote', 'Quote', 'wd')}<i class="sp wd"></i>${T('bold', 'B', 'Bold')}${T('italic', 'I', 'Italic', 'wd')}${T('underline', 'U', 'Underline', 'wd')}${T('strike', 'S', 'Strikethrough', 'wd')}${T('link', 'link', 'Link', 'wd')}${T('note', 'note', 'Link to another note', 'wd')}<i class="sp wd"></i>${T('out', 'outdent', 'Move left', 'wd')}${T('in', 'indent', 'Move right', 'wd')}${T('fmt', 'Aa', 'More formatting', 'ph')}${T('image', 'image', 'Add a picture')}<i class="sp"></i>${T('undo', 'undo', 'Undo')}${T('redo', 'redo', 'Redo')}</div>`;
const FMT = `<div class="fmt" hidden>${T('h1', 'H1', 'Big heading')}${T('h2', 'H2', 'Heading')}${T('h3', 'H3', 'Small heading')}${T('quote', 'quote', 'Quote')}${T('out', 'outdent', 'Move left')}${T('in', 'indent', 'Move right')}${T('italic', 'I', 'Italic')}${T('underline', 'U', 'Underline')}${T('strike', 'S', 'Strikethrough')}${T('link', 'link', 'Link')}${T('note', 'note', 'Link to another note')}${T('fold', 'fold', 'Collapse or expand this heading')}${T('up', 'arrowup', 'Move line up')}${T('down', 'arrowdown', 'Move line down')}</div>`;
const note = () => cur && (cur.id ? S.notes.get(cur.id) : cur.draft);
function setM(p) { if (cur.id) { const u = store.setMeta(cur.id, p); paint(); return u; } Object.assign(cur.draft, p); paint(); return () => { }; }

export async function openNote(id, o = {}) { const n = S.notes.get(id), under = cur; if (!n || (cur && !o.linked)) return; if (n.lock && !await askPin(n.enc.v)) return; let body; try { body = await lock.readBody(n); } catch { return toast('This locked note could not be opened.'); } if (cur !== under) return; show({ id, title: n.title, body, ...o }); }
export function newNote(p = {}, lines, o = {}) { if (cur) return; show({ id: null, draft: { folder: '', tags: [], color: '', icon: '', pin: false, sink: null, strike: null, imgs: [], ...p }, title: p.title || '', body: toBody(lines || [mk()]), fresh: true, ...o }); }
export function fromTemplate(id, p = {}) { const t = S.notes.get(id); if (t) newNote({ icon: t.icon, color: t.color, paper: t.paper, pp: t.pp, tags: t.tags, sink: t.sink, strike: t.strike, title: t.title.replace(/\{date\}/g, today()), ...p }, fromBody(t.body), { fromTpl: true }); }

function show(o) {
  const w = el(`<div class="edwrap ${S.local.wide ? 'wide' : ''}"><div class="scrim"></div><section class="ed" role="dialog" aria-modal="true" aria-label="Note">
<header class="eh"><button class="ib" data-act="close" aria-label="Close note">${icon('back')}</button><span class="saved" aria-live="polite"></span><button class="ib wdo" data-act="wide" aria-label="Wider or narrower" title="Wider or narrower">${icon('wide')}</button><button class="ib" data-act="color" aria-label="Paper and colour" title="Paper and colour">${icon('look')}</button><button class="ib" data-act="pin" aria-label="Pin" title="Pin" aria-pressed="false">${icon('pin')}</button><button class="ib" data-act="more" aria-label="More" title="More">${icon('more')}</button>
<div class="findbar" hidden><input class="in" type="search" aria-label="Find in this note" placeholder="Find in this note"><span class="fc"></span><button class="ib" data-act="fprev" aria-label="Previous">${icon('arrowup')}</button><button class="ib" data-act="fnext" aria-label="Next">${icon('arrowdown')}</button><button class="ib" data-act="fclose" aria-label="Close find">${icon('x')}</button></div></header>
<div class="es"><div class="ei"><div class="et"><button class="em" data-act="icon" aria-label="Emoji for this note" title="Emoji"></button><textarea class="ti" rows="1" placeholder="Title" aria-label="Title" maxlength="300"></textarea></div>
<div class="mr"><button class="chip" data-act="folder"></button><button class="chip" data-act="tags"></button><button class="chip prog" data-act="lists" aria-label="List options"></button></div>
<div class="body"></div><div class="starter"></div><div class="backs"></div><p class="foot"></p></div></div><div class="lkp" role="listbox" aria-label="Link to a note" hidden></div>${FMT}${BAR}</section></div>`);
  document.body.append(w); const ti = $('.ti', w), root = $('.body', w); const prev = cur; if (prev) commit(); cur = { ...o, openT: o.title, prev, w, ti, savedT: o.title, savedB: o.body, k: 0 };
  const me = cur;
  me.ed = new Editor(root, { onInput() { last = Date.now(); if (cur === me) { queue(); suggest(); } }, onImage: imageLine, onFiles: addImages, onLink: a => a && a.getAttribute('href').startsWith('note:') ? openLinked(a) : linkSheet(a), onState: s => { if (cur === me) { bar(s); if (me.lk) suggest(); } }, onKey: k => cur === me && pickKey(k), onFold: () => saveFolds(me) });
  me.entry = nav.push({ kind: 'editor', onPop() { finish(me); } });
  ti.value = o.title; me.ed.load(fromBody(o.body), false, o.id && S.local.folds?.[o.id] || []); relabel(me); me.ed.hist = [{ b: me.ed.body(), s: null }]; me.ed.at = 0; me.savedB = me.ed.body(); if (o.fromTpl) { me.savedB = null; }
  const grow = () => { ti.style.height = 'auto'; ti.style.height = ti.scrollHeight + 'px'; }; me.grow = grow;
  ti.oninput = () => { ti.value = ti.value.replace(/\n/g, ' '); grow(); last = Date.now(); queue(); }; ti.onkeydown = e => { if (e.key === 'Enter' || (e.key === 'ArrowDown' && ti.selectionStart === ti.value.length)) { e.preventDefault(); me.ed.root.focus(); me.ed.setSel([[0, 0], [0, 0]]); } };
  w.addEventListener('pointerdown', e => { if (e.target.closest('.tb,.fmt,.lkp')) e.preventDefault(); }); w.addEventListener('mousedown', e => { if (e.target.closest('.tb,.fmt,.lkp')) e.preventDefault(); });
  w.addEventListener('click', click); $('.scrim', w).onclick = close; $('.es', w).addEventListener('click', e => { if (e.target.matches('.es,.ei,.foot')) me.ed.focus(true); });
  const f = $('.findbar input', w); f.oninput = () => { cur.hit = 0; hits(); }; f.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); act[e.shiftKey ? 'fprev' : 'fnext'](); } };
  me.ro = new ResizeObserver(() => { if (cur === me) rule(); }); me.ro.observe(root); me.ro.observe(ti);
  paint(); grow(); bar(me.ed.state());
  if (o.query) { openFind(o.query); } else if (o.fresh && !o.fromTpl) { me.ed.root.focus({ preventScroll: true }); me.ed.setSel([[0, 1e6], [0, 1e6]]); } else if (!isPhone()) $('.ed', w).focus?.({ preventScroll: true });
  document.fonts?.ready.then(grow);
}
const lines = () => cur.ed.lines();
function paint() {
  const n = note(); if (!n) return; const w = cur.w, p = store.prefs(), strike = n.strike ?? p.strike; cur.ed.sink = n.sink ?? p.sink; $('.body', w).classList.toggle('strike', strike);
  const pp = paperOf(n); $('.ed', w).className = `ed ${n.color ? 'hued' : ''} ${cls(pp)}`; $('.ed', w).style.cssText = `--hue:${HUES[n.color] || 'transparent'};${pp ? style(pp) : ''}`; fill($('.ed', w), pp); rule(); $('[data-act=pin]', w).setAttribute('aria-pressed', n.pin); $('.em', w).innerHTML = n.icon ? esc(n.icon) : icon('smile'); $('.em', w).classList.toggle('none', !n.icon);
  const f = store.folder(n.folder); $('[data-act=folder]', w).innerHTML = icon('folder') + `<span>${esc(n.tpl ? 'Template' : f ? f.name : 'No folder')}</span>`; $('[data-act=folder]', w).disabled = !!n.tpl;
  $('[data-act=tags]', w).innerHTML = icon('tag') + `<span>${n.tags.length ? esc(n.tags.join(', ')) : 'Add tags'}</span>`;
  $('.foot', w).textContent = cur.id ? `Edited ${whenFull(n.edited)}` : ''; status(cur.id ? (n.lock ? 'Saved and locked' : 'Saved') : ''); progress(); backlinks();
}
// Keep every line of writing sitting on a printed line, whatever the title or pictures measure.
function rule() { if (!cur) return; const b = $('.body', cur.w), on = $('.ed', cur.w).classList.contains('ruled'), P = parseFloat(getComputedStyle(b).lineHeight); $('.ei', cur.w).style.setProperty('--py', b.offsetTop + 'px'); for (const d of $$('.body>[data-t=img]', cur.w)) { const h = d.getBoundingClientRect().height, m = on ? (Math.ceil(h / P - .01) * P - h).toFixed(1) + 'px' : ''; if (d.style.marginBottom !== m) d.style.marginBottom = m; } }
const status = s => { $('.saved', cur.w).textContent = s; };
function progress() { const c = todoCount(lines()), b = $('.prog', cur.w); b.innerHTML = icon('todo') + `<span>${c.n ? `${c.on}/${c.n}` : 'List'}</span>`; b.setAttribute('aria-label', c.n ? `List options, ${c.on} of ${c.n} ticked` : 'List options'); const st = $('.starter', cur.w), blank = !cur.id && !cur.fromTpl && !cur.ti.value && isBlank(lines()) && lines().length === 1 && lines()[0].t === 'p'; if (blank && !st.firstChild) st.innerHTML = '<p>Or start from a template</p>' + [...S.notes.values()].filter(n => n.tpl && !n.trash).slice(0, 8).map(t => `<button class="chip" data-tpl="${esc(t.id)}">${esc(t.icon || '📄')} <span>${esc(t.title.replace(/[,\s]*\{date\}/, ''))}</span></button>`).join(''); st.hidden = !blank; }
function bar(s) { if (!cur) return; cur.st = s; for (const b of $$('.tb [data-act],.fmt [data-act]', cur.w)) { const a = b.dataset.act; if (a === 'undo' || a === 'redo') b.disabled = !s[a]; else if (['todo', 'ul', 'ol', 'h1', 'h2', 'h3', 'quote'].includes(a)) b.setAttribute('aria-pressed', s.t === a); else if (['bold', 'italic', 'underline', 'strike', 'link'].includes(a)) b.setAttribute('aria-pressed', !!s[a]); } }
let qt; function queue() { status(''); progress(); clearTimeout(qt); qt = setTimeout(commit, 400); }

// --- saving
let chain = Promise.resolve();
export function commit() { clearTimeout(qt); if (!cur) return chain; const c = cur; return save(c, c.ti.value.trim(), c.ed.body()); }
function save(c, title, body) {
  if (title === c.savedT && body === c.savedB) return chain; const blank = !title && isBlank(fromBody(body)); if (!c.id && blank) return chain;
  c.savedT = title; c.savedB = body; const n = c.id && S.notes.get(c.id); if (c.id && !n) return chain;
  if (!c.id) { const x = store.create({ ...c.draft, title, body }); c.id = x.id; }
  else if (n.lock) { chain = chain.then(() => lock.saveLocked(c.id, title, body)).then(() => { if (cur === c) paint(); }); return chain; }
  else store.setContent(c.id, { title, body });
  if (cur === c) paint(); return chain;
}
function finish(c) {
  clearTimeout(qt); const title = c.ti.value.trim(), body = c.ed.body(); const p = save(c, title, body); if (CSS.highlights) { CSS.highlights.delete('find'); CSS.highlights.delete('find-on'); }
  c.ro.disconnect(); c.ed.dispose(); c.w.remove(); cur = c.prev || null;
  if (c.id && !title && isBlank(fromBody(body)) && S.notes.has(c.id) && !S.notes.get(c.id).tpl) { store.destroy(c.id); toast('Empty note removed'); }
  if (c.id && title !== c.openT && S.notes.has(c.id)) store.relink(c.id);
  p.finally(() => onClosed()); onClosed(); if (cur) { pull(cur); relabel(cur); paint(); }
}
export const close = () => cur ? nav.close(cur.entry) : Promise.resolve();
store.onChange((ids, src) => { if (cur?.id && src !== 'local' && (ids.includes(cur.id) || ids[0] === '*')) pull(cur); });
// Bring an open note up to date with what is stored, unless there is unsaved typing in it.
function pull(c) {
  const n = S.notes.get(c.id); if (!c.id) return;
  if (!n) { c.savedT = c.ti.value.trim(); c.savedB = c.ed.body(); nav.close(c.entry); return toast('This note was deleted.'); }
  lock.readBody(n).then(b => { if (cur !== c) return; const mine = c.ed.body() !== c.savedB || c.ti.value.trim() !== c.savedT; if (!mine && (b !== c.savedB || n.title !== c.savedT)) { if (n.title !== c.savedT) { c.ti.value = n.title; c.grow(); } if (b !== c.savedB) { c.ed.load(fromBody(b), true); relabel(c); } c.savedT = n.title; c.savedB = c.ed.body(); } paint(); }).catch(() => nav.close(c.entry));
}
lock.setRelock(() => { let low = null; for (let c = cur; c; c = c.prev) if (c.id && S.notes.get(c.id)?.lock) { c.savedT = c.ti.value.trim(); c.savedB = c.ed.body(); low = c; } if (low) { nav.close(low.entry); toast('Locked again'); } });
function saveFolds(c) { if (!c.id || S.notes.get(c.id)?.lock) return; const k = c.ed.foldKeys(), f = {}; for (const [i, v] of Object.entries(S.local.folds || {})) if (S.notes.has(i)) f[i] = v; if (k.length) f[c.id] = k; else delete f[c.id]; store.setLocal({ folds: f }); }

// --- links between notes
const target = a => S.notes.get(a.getAttribute('href').slice(5));
// Links always show the other note's current title.
function relabel(c) { const as = $$('.body a[href^="note:"]', c.w); if (!as.length) return; const clean = c.ed.body() === c.savedB; for (const a of as) { const n = target(a), gone = !n || n.trash; a.classList.toggle('dead', gone); if (!gone && a.textContent !== store.titleOf(n)) a.textContent = store.titleOf(n); } if (clean) c.savedB = c.ed.body(); }
function openLinked(a) {
  const n = target(a); if (!n) return toast('The linked note no longer exists.');
  if (n.trash) return toast(`“${store.titleOf(n)}” is in Trash.`, () => { store.setMeta(n.id, { trash: 0 }); relabel(cur); }, 'Restore');
  for (let c = cur; c; c = c.prev) if (c.id === n.id) { if (c === cur) return toast('That’s this note.'); let k = cur; while (k.prev !== c) k = k.prev; return nav.close(k.entry); } // already open underneath: go back to it
  cur.ed.root.blur(); openNote(n.id, { linked: true });
}
function backlinks() {
  const b = $('.backs', cur.w), key = `href="note:${cur.id}"`, ns = cur.id ? [...S.notes.values()].filter(n => !n.trash && !n.lock && n.id !== cur.id && n.body.includes(key)) : [];
  b.innerHTML = ns.length ? `<p>Linked from</p>${ns.slice(0, 8).map(n => `<button class="chip" data-back="${esc(n.id)}">${n.icon ? esc(n.icon) : icon('notes')}<span>${esc(store.titleOf(n))}</span></button>`).join('')}` : ''; b.hidden = !ns.length;
}
function suggest() {
  const c = cur, q = c.ed.linkQuery(), box = $('.lkp', c.w); if (!q || c.skip === `${q.k}:${q.from}`) { if (!q) c.skip = null; c.lk = null; box.hidden = true; return; }
  const s = q.q.trim().toLowerCase(), ws = s.split(/\s+/).filter(Boolean), all = [...S.notes.values()].filter(n => !n.tpl && !n.trash && n.id !== c.id), rank = n => { const t = store.titleOf(n).toLowerCase(); return s && t.startsWith(s) ? 0 : ws.every(w => t.includes(w)) ? 1 : 9; };
  const hit = all.map(n => [rank(n), n]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || b[1].edited - a[1].edited).slice(0, isPhone() ? 4 : 6).map(x => ({ id: x[1].id, t: store.titleOf(x[1]), i: x[1].icon, f: store.folder(x[1].folder)?.name || '' }));
  if (s && !all.some(n => store.titleOf(n).toLowerCase() === s)) hit.push({ add: q.q.trim() });
  const key = JSON.stringify(hit); if (c.lk?.key !== key) c.lk = { hit, at: 0, key }; c.lk.q = q;
  box.innerHTML = hit.map((h, i) => `<button role="option" aria-selected="${i === c.lk.at}" data-lk="${i}">${h.add ? icon('plus') : h.i ? `<span class="fe">${esc(h.i)}</span>` : icon('notes')}<span>${h.add ? `New note called “${esc(h.add)}”` : esc(h.t)}</span>${h.f ? `<small>${esc(h.f)}</small>` : ''}</button>`).join('') || '<p>Keep typing a note’s title</p>'; box.hidden = false;
  if (!isPhone()) { const e = $('.ed', c.w).getBoundingClientRect(), w = 320, h = box.offsetHeight, below = q.rect.bottom + 8 + h < innerHeight; box.style.left = Math.max(12, Math.min(e.width - w - 12, q.rect.left - e.left - 14)) + 'px'; box.style.top = (below ? q.rect.bottom + 8 : q.rect.top - h - 8) - e.top + 'px'; } else box.style.left = box.style.top = '';
}
function pickKey(k) {
  const l = cur?.lk; if (!l) return false; if (k === 'Escape') { cur.skip = `${l.q.k}:${l.q.from}`; suggest(); return true; } if (!l.hit.length) return false;
  if (k === 'ArrowDown' || k === 'ArrowUp') { l.at = (l.at + (k === 'ArrowDown' ? 1 : -1) + l.hit.length) % l.hit.length; $$('.lkp [data-lk]', cur.w).forEach((b, i) => b.setAttribute('aria-selected', i === l.at)); return true; }
  pickLink(l.at); return true;
}
function pickLink(i) {
  const c = cur, h = c.lk?.hit[i]; if (!h) return; const q = c.ed.linkQuery() || c.lk.q; let id = h.id, t = h.t; c.lk = null; $('.lkp', c.w).hidden = true;
  if (h.add) { const n = store.create({ title: h.add, folder: note().folder }); id = n.id; t = h.add; toast(`“${t}” created and linked`); } c.ed.putNoteLink(q, id, t);
}

// --- actions
function click(e) { const lk = e.target.closest('[data-lk]'); if (lk) return pickLink(+lk.dataset.lk); const bk = e.target.closest('[data-back]'); if (bk) { const a = document.createElement('a'); a.setAttribute('href', 'note:' + bk.dataset.back); return openLinked(a); } const t = e.target.closest('[data-tpl]'); if (t) { const id = t.dataset.tpl, d = cur.draft; return close().then(() => fromTemplate(id, { folder: d.folder, tags: d.tags })); } const b = e.target.closest('[data-act]'); if (b && !b.disabled) act[b.dataset.act]?.(); }
const act = {
  close, todo: () => cur.ed.type('todo'), ul: () => cur.ed.type('ul'), ol: () => cur.ed.type('ol'), h1: () => cur.ed.type('h1'), h2: () => cur.ed.type('h2'), h3: () => cur.ed.type('h3'), quote: () => cur.ed.type('quote'),
  bold: () => { if (!/^h/.test(cur.st?.t)) cur.ed.inline('bold'); }, italic: () => cur.ed.inline('italic'), underline: () => cur.ed.inline('underline'), strike: () => cur.ed.inline('strikeThrough'), link: () => linkSheet(cur.ed.linkAt()),
  in: () => cur.ed.indent(1), out: () => cur.ed.indent(-1), up: () => cur.ed.move(-1), down: () => cur.ed.move(1), undo: () => cur.ed.undo(), redo: () => cur.ed.redo(),
  note() { const ed = cur.ed; ed.ensure(); cur.skip = null; const r = ed.range(); if (r && !r.collapsed) { r.collapse(false); ed.select(r); } ed.edit(() => ed.putText('[[')); suggest(); },
  fold() { const ed = cur.ed; let l = ed.picked()[0]; while (l && !l.dataset.has) l = l.previousElementSibling; if (l) ed.fold(l); else toast('Put a heading above some lines first. Then you can collapse it.'); },
  fmt() { const f = $('.fmt', cur.w); f.hidden = !f.hidden; $('[data-act=fmt]', cur.w).setAttribute('aria-pressed', !f.hidden); },
  wide() { store.setLocal({ wide: !S.local.wide }); cur.w.classList.toggle('wide', S.local.wide); cur.grow(); },
  async image() { const f = await pickFiles('image/*', true); if (f.length) addImages(f); },
  pin() { const on = !note().pin; setM({ pin: on }); toast(on ? 'Pinned to the top' : 'Unpinned'); },
  color: () => styleSheet(note(), p => setM(p)), icon: () => styleSheet(note(), p => setM(p), 'emoji'), folder: () => folderSheet(note().folder, f => setM({ folder: f })), tags: () => tagSheet(note().tags, t => setM({ tags: t })), lists: listSheet, more: moreSheet,
  fnext: () => jump(1), fprev: () => jump(-1), fclose() { $('.findbar', cur.w).hidden = true; cur.ed.find(''); },
};
export function shortcut(e) { if (cur?.ed.pic && nav.top() === cur.entry && ['Escape', 'Delete', 'Backspace'].includes(e.key) && e.target !== cur.ti && !e.target.closest?.('.findbar')) { e.preventDefault(); if (e.key === 'Escape') cur.ed.pickPic(null); else dropPic(cur, cur.ed.pic); return true; } if (cur && e.key === 'Escape' && nav.top() === cur.entry) { if (!$('.findbar', cur.w).hidden) act.fclose(); else close(); return true; } if (cur && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && nav.top() === cur.entry) { e.preventDefault(); openFind(); return true; } return !!cur && nav.top() === cur.entry; }
function openFind(q) { const b = $('.findbar', cur.w), i = $('input', b); b.hidden = false; if (q) i.value = q; cur.hit = 0; hits(); if (!q) i.focus(); }
function hits() { const n = cur.ed.find($('.findbar input', cur.w).value); $('.fc', cur.w).textContent = n ? `${cur.hit + 1} of ${n}` : 'None'; if (n) cur.ed.showHit(cur.hit); return n; }
function jump(d) { const n = cur.ed.hits?.length; if (!n) return; cur.ed.find($('.findbar input', cur.w).value); cur.hit = (cur.hit + d + n) % n; $('.fc', cur.w).textContent = `${cur.hit + 1} of ${n}`; cur.ed.showHit(cur.hit); }

async function addImages(files) {
  const c = cur, n = note(); toast(files.length > 1 ? `Adding ${files.length} pictures…` : 'Adding picture…'); const out = [];
  for (const f of files) try { const s = await shrink(f), vid = n.lock && n.enc.v; out.push(mk('img', '', { img: vid ? await lock.lockedImage(s.blob, vid, s.w, s.h) : await store.addImage(s), w: 'l', ar: +(s.w / s.h).toFixed(3) })); } catch (e) { toast(e.message); }
  if (cur !== c || !out.length) return; c.ed.edit(() => c.ed.insert(out)); $('#toast')?.remove();
}
export function fillImage(d) {
  const id = d.dataset.img, w = pct(d.dataset.w); d.innerHTML = `<span class="pic" style="width:${w}%"><span class="ph" style="aspect-ratio:${+d.dataset.ar || 1.5}"><em>Picture still on its way</em></span>${['nw', 'ne', 'sw', 'se'].map(h => `<i class="hd" data-h="${h}"></i>`).join('')}<span class="pbar"><b class="psize">${w}%</b><button class="popt" type="button">Options</button></span></span>`;
  url(id).then(u => { if (u) { const i = new Image(); i.alt = 'Picture'; i.src = u; i.style.aspectRatio = d.dataset.ar; i.draggable = false; $('.ph', d)?.replaceWith(i); } });
}
addEventListener('tuck-image', e => { if (cur) for (const d of $$(`.body [data-img="${e.detail}"]`, cur.w)) fillImage(d); if (cur && note()?.pp?.img === e.detail) paint(); });
function dropPic(c, d) { c.ed.removePic(d); toast('Picture removed', () => cur === c && c.ed.undo()); }
async function imageLine(d, clicked) {
  if (!clicked) return fillImage(d); const u = await url(d.dataset.img), c = cur; if (!u || !c) return;
  const s = sheet({ title: 'Picture', cls: 'pic', body: `<img class="big" src="${u}" alt="Picture"><label class="sl"><span>Size in the note <b class="pv2">${pct(d.dataset.w)}%</b></span><input type="range" class="pw" min="10" max="100" value="${pct(d.dataset.w)}"></label><div class="seg quick">${[[25, 'Small'], [50, 'Half'], [75, 'Large'], [100, 'Full']].map(([k, l]) => `<button type="button" data-n="${k}">${l}</button>`).join('')}</div>`, foot: `<button class="btn ghost rm">Remove</button><button class="btn ghost sv">Save a copy</button><button class="btn ghost cr">Crop</button>` });
  const size = n => { $('.pw', s.el).value = n; $('.pv2', s.el).textContent = n + '%'; }; $('.pw', s.el).oninput = e => { size(+e.target.value); c.ed.setPic(d, +e.target.value); }; $('.pw', s.el).onchange = e => c.ed.resizePic(d, +e.target.value);
  $('.seg', s.el).onclick = e => { const b = e.target.closest('button'); if (b) { size(+b.dataset.n); c.ed.resizePic(d, +b.dataset.n); } };
  $('.rm', s.foot).onclick = async () => { await s.close(); dropPic(c, d); };
  $('.sv', s.foot).onclick = async () => { const b = await blobOf(d.dataset.img); const a = document.createElement('a'); a.href = u; a.download = 'picture.' + (b.type.split('/')[1] || 'webp'); a.click(); };
  $('.cr', s.foot).onclick = async () => { const b = await blobOf(d.dataset.img); await s.close(); const r = await openCrop({ blob: b, title: 'Crop and adjust', aspect: null }); if (!r || cur !== c) return; const n = note(), vid = n.lock && n.enc.v, id = vid ? await lock.lockedImage(r.blob, vid, r.w, r.h) : await store.addImage({ blob: r.blob, w: r.w, h: r.h }); c.ed.edit(() => { d.dataset.img = id; d.dataset.ar = (r.w / r.h).toFixed(3); fillImage(d); }); };
}
async function linkSheet(a) {
  const c = cur, ed = c.ed, sel = ed.getSel() || ed.lastSel, r = ed.range(), text = a ? a.textContent : r && !r.collapsed ? r.toString() : ''; let done = null;
  const s = sheet({ title: 'Link', cls: 'small', body: `<form class="fm"><label>Address<input class="in u" type="text" inputmode="url" placeholder="https://" value="${esc(a?.getAttribute('href') || '')}" autocomplete="off"></label><label>Text to show<input class="in t" value="${esc(text)}" autocomplete="off"></label><p class="hint msg"></p><button hidden></button></form>`, foot: `${a ? '<button class="btn ghost un">Remove link</button><button class="btn ghost op">Open</button>' : '<button class="btn ghost ca">Cancel</button>'}<button class="btn p">Save</button>`, onClose() { if (cur !== c || !done) return; ed.root.focus({ preventScroll: true }); ed.setSel(sel); done(); } });
  const go = e => { e?.preventDefault(); let u = $('.u', s.el).value.trim(); if (!u) return; if (/^[^\s@]+@[^\s@]+\.\w+$/.test(u)) u = 'mailto:' + u; else if (!/^(https?:|mailto:|tel:)/i.test(u)) u = 'https://' + u; const t = $('.t', s.el).value.trim(); done = () => ed.setLink(a, u, t); s.close(); };
  $('form', s.el).onsubmit = go; $('.p', s.foot).onclick = go; if (a) { $('.un', s.foot).onclick = () => { done = () => ed.setLink(a, ''); s.close(); }; $('.op', s.foot).onclick = () => open(a.getAttribute('href'), '_blank', 'noopener'); if (isPhone()) return; } else $('.ca', s.foot).onclick = s.close; $('.u', s.el).focus();
}
function listSheet() {
  const c = todoCount(lines()), n = note(), p = store.prefs(), ed = cur.ed;
  menu(c.n ? `List: ${c.on} of ${c.n} ticked` : 'List options', [
    c.n && { icon: 'undo', label: 'Untick everything', sub: 'Use the same list again next time', run: () => { ed.untickAll(); toast('All unticked', () => ed.undo()); } },
    c.on && { icon: 'x', label: 'Remove ticked items', run: () => { ed.removeTicked(); toast(`${plural(c.on, 'item')} removed`, () => ed.undo()); } },
    c.n && { icon: 'copy', label: 'Copy only what’s left', sub: `${plural(c.n - c.on, 'unticked item')}`, run: async () => { const l = lines().filter(x => x.t === 'todo' && !x.on); await copyText(toText(l), toHtml(l)); toast('Copied'); } }, c.n && '-',
    { icon: 'check', label: 'Cross out ticked items', sub: 'Just for this note', on: n.strike ?? p.strike, run: v => setM({ strike: v }) },
    { icon: 'arrowdown', label: 'Move ticked items to the bottom', sub: 'Of their own list, in this note', on: n.sink ?? p.sink, run: v => { setM({ sink: v }); if (v && c.on) ed.sinkAll(); } }]);
}
function copySheet() {
  const l = lines(), t = cur.ti.value.trim(), pre = t ? t + '\n\n' : '', go = async (x, h) => toast(await copyText(x, h) ? 'Copied' : 'Copying was blocked by the browser. Select the text and use Copy instead.');
  menu('Copy this note', [{ icon: 'todo', label: 'With tick boxes', sub: 'Pastes as ☐ and ☑ anywhere', run: () => go(pre + toText(l), (t ? `<h2>${esc(t)}</h2>` : '') + toHtml(l)) }, { icon: 'notes', label: 'Text only', sub: 'No boxes', run: () => go(pre + toText(l, { boxes: false })) }, { icon: 'file', label: 'As Markdown', run: () => go((t ? `# ${t}\n\n` : '') + toMd(l)) }]);
}
async function moreSheet() {
  await commit(); const n = note(), id = cur.id, saved = !!id, leave = async f => { await close(); f(); };
  menu('This note', [
    { icon: 'copy', label: 'Copy', run: copySheet }, { icon: 'search', label: 'Find in this note', run: () => openFind() },
    cur.ed.heads().some(([l]) => l.dataset.has) && (cur.ed.foldKeys().length ? { icon: 'fold', label: 'Expand all headings', run: () => cur.ed.foldAll(false) } : { icon: 'fold', label: 'Collapse all headings', sub: 'Just how it looks on this device', run: () => cur.ed.foldAll(true) }),
    saved && { icon: 'restore', label: 'Version history', sub: 'See or bring back earlier text', run: historySheet },
    saved && navigator.share && { icon: 'share', label: 'Share', run: () => navigator.share({ title: n.title, text: (n.title ? n.title + '\n\n' : '') + toText(lines()) }).catch(() => { }) },
    saved && { icon: 'down', label: 'Export', sub: 'PDF, Markdown or text', run: () => exportSheet(S.notes.get(id)) }, saved && '-',
    saved && !n.tpl && (n.lock ? { icon: 'unlock', label: 'Remove lock', run: async () => { await commit(); await lock.unlockNote(id); await reload(); toast('Lock removed'); } } : { icon: 'lock', label: 'Lock with PIN', run: () => lockNote(id) }),
    saved && { icon: 'file', label: 'Duplicate', run: () => leave(() => duplicate(id)) }, saved && !n.tpl && !n.lock && { icon: 'template', label: 'Save as template', run: () => { store.create({ title: n.title || 'My template', body: n.body, icon: n.icon, color: n.color, paper: n.paper, pp: n.pp, tags: n.tags, tpl: true, sink: n.sink, strike: n.strike }); toast('Saved to your templates'); } }, saved && '-',
    saved && !n.tpl && { icon: 'archive', label: n.arch ? 'Move out of Archive' : 'Archive', run: () => leave(() => archive([id], !n.arch)) }, saved && { icon: 'trash', label: 'Delete', danger: true, run: () => leave(() => trash([id])) }]);
}
// --- version history
const dayName = t => { const d = new Date(t), n = new Date(), k = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return k === 0 ? 'Today' : k === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); };
const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const readV = async v => v.lock ? { ...v, body: await lock.readBody(v) } : v;
function still(ls, mark) { const box = el('<div class="body ro"></div>'), num = numbers(ls); ls.forEach((l, i) => { const d = document.createElement('div'); d.className = 'ln' + (mark(l) ? ' chg' : ''); d.dataset.t = l.t; if (l.i) d.dataset.i = l.i; if (l.on) d.dataset.on = '1'; if (num[i]) d.dataset.n = num[i] + '.'; if (l.t === 'img') { Object.assign(d.dataset, { img: l.img, w: l.w, ar: l.ar }); fillImage(d); } else d.innerHTML = l.t === 'hr' ? '<hr>' : l.h || '<br>'; box.append(d); }); return box; }
async function historySheet() {
  await commit(); await chain; const c = cur, now = c.ed.lines(); let vs = []; for (const v of await history.list(c.id)) try { vs.push(await readV(v)); } catch { /* locked with a different PIN */ }
  const here = new Set(now.map(serial)); vs = vs.filter(v => v.title !== c.ti.value.trim() || v.body !== c.savedB);
  const gap = v => { const o = fromBody(v.body).filter(l => l.t === 'img' || l.h), then = new Set(o.map(serial)), gone = o.filter(l => !here.has(serial(l))).length, more = now.filter(l => (l.t === 'img' || l.h) && !then.has(serial(l))).length; return [gone && `${plural(gone, 'line')} changed or removed since`, more && `${plural(more, 'line')} new or different now`][gone ? 0 : 1] || (v.title !== c.ti.value.trim() ? 'Different title' : 'Only spacing or order changed'); };
  let day = ''; const s = sheet({ title: 'Version history', cls: 'menu', body: vs.length ? `<div class="ml">${vs.map((v, i) => { const d = dayName(v.at), h = d !== day ? `<h3 class="vday">${d}</h3>` : ''; day = d; return `${h}<button class="mi" data-v="${i}">${icon('restore')}<span><b>${clock(v.at)}</b><small>${gap(v)}</small></span>${icon('chev')}</button>`; }).join('')}</div><p class="hint vnote">Kept on this device for 30 days: every version from the last two days, then one a day.</p>` : '<p class="hint vnote">No earlier versions yet. Tuck keeps one whenever you come back to a note and change it, starting from this update.</p>' });
  s.body.onclick = e => { const b = e.target.closest('[data-v]'); if (b) versionSheet(c, vs[b.dataset.v], here, s); };
}
function versionSheet(c, v, here, list) {
  const ls = fromBody(v.body), box = el('<div></div>'); if (v.title) box.append(el(`<h3 class="vt2">${esc(v.title)}</h3>`)); box.append(still(ls, l => (l.t === 'img' || l.h) && !here.has(serial(l))));
  const s = sheet({ title: `${dayName(v.at)}, ${clock(v.at)}`, cls: 'ver', body: box, foot: '<span class="key">Highlighted lines aren’t in the note now</span><button class="btn ghost cp">Copy</button><button class="btn p rs">Restore</button>' }); if ((note()?.strike ?? store.prefs().strike)) $('.body', s.el).classList.add('strike'); $$('.popt,.hd,.pbar', s.el).forEach(x => x.remove());
  $('.cp', s.foot).onclick = async () => toast(await copyText((v.title ? v.title + '\n\n' : '') + toText(ls), toHtml(ls)) ? 'Copied' : 'Copying was blocked by the browser.');
  $('.rs', s.foot).onclick = async () => {
    await nav.close(list.entry); if (cur !== c) return; await commit(); await chain; const n = S.notes.get(c.id), t0 = c.ti.value; await history.remember(n, true); const set = (t, f) => { c.ti.value = t; c.grow(); f(); commit(); };
    set(v.title, () => c.ed.edit(() => c.ed.root.replaceChildren(...ls.map(l => c.ed.make(l))))); relabel(c); toast('Restored. The text it replaced is in the history too.', () => cur === c && set(t0, () => c.ed.undo()));
  };
}
async function reload() { const c = cur, n = note(); if (!c) return; const b = await lock.readBody(n); c.ed.load(fromBody(b)); c.ti.value = n.title; c.savedT = n.title; c.savedB = c.ed.body(); paint(); }
export async function lockNote(id) {
  if (!lock.hasPin()) { if (!await setPin()) return; } else if (!await askPin()) return; if (cur) await commit(); await lock.lockNote(id); if (cur?.id === id) await reload(); toast('Locked. Its earlier unlocked versions were removed.');
}
export const exportSheet = async n => { if (n.lock && !await askPin(n.enc.v)) return; menu('Export', [{ icon: 'print', label: 'PDF', sub: 'Choose “Save as PDF” in the print window', run: () => exportNote(n, 'pdf') }, { icon: 'file', label: 'Markdown (.md)', sub: 'Keeps headings and tick boxes. Pictures come along in a zip', run: () => exportNote(n, 'md') }, { icon: 'notes', label: 'Plain text (.txt)', run: () => exportNote(n, 'txt') }]); };

// --- shared by the editor, cards and selection
export function trash(ids) { const tpl = ids.every(i => S.notes.get(i)?.tpl), u = store.setMeta(ids, { trash: Date.now(), pin: false }); toast(ids.length > 1 ? `${ids.length} notes moved to Trash` : tpl ? 'Template moved to Trash' : 'Moved to Trash', u); }
export function untrash(ids) { const u = store.setMeta(ids, { trash: 0 }); toast(ids.length > 1 ? `${ids.length} notes restored` : 'Restored', u); }
export function archive(ids, on = true) { const u = store.setMeta(ids, { arch: on, ...(on ? { pin: false } : {}) }); toast(on ? (ids.length > 1 ? `${ids.length} notes archived` : 'Archived') : 'Moved back to Notes', u); }
export async function duplicate(id) { const n = S.notes.get(id); if (n.lock) return toast('Remove the lock first, then duplicate.'); const c = store.create({ ...n, id: undefined, title: n.title ? n.title + ' (copy)' : '', pin: false, created: Date.now(), edited: Date.now() }); toast('Duplicated', () => store.destroy(c.id)); }
const EMO = '📝 📌 ⭐ ❤️ ✅ 💡 🔥 🎯 📅 ⏰ 🗓️ 📓 📚 📖 🎓 💼 🏢 💻 📞 ✉️ 💰 🧾 💳 🏦 🛒 🛍️ 🥬 🍎 🍞 🍳 🍜 🍰 ☕ 🍷 🧳 ✈️ 🚆 🚗 🗺️ 🏖️ ⛰️ 🏨 🛂 📷 🎵 🎬 🎮 ⚽ 🏃 🧘 💊 🏥 🦷 👶 👨‍👩‍👧 🐶 🐱 🌱 🌸 ☀️ 🌧️ 🏠 🛋️ 🔧 🧹 🔑 🔒 🎁 🎂 🎄 🎉 💍 👗 👟 🧠 🙏 🌙 🚀 ⚠️ ❓'.split(' ');
export function styleSheet(n, on, tab = 'paper', only) {
  let c = n.color, i = n.icon, pp = n.paper || '', mine = n.pp; const tabs = [['paper', 'Paper'], ['color', 'Colour'], ['emoji', 'Emoji']];
  // Pictures already used on other notes can be picked again with one tap.
  const pics = () => { const m = new Map(); if (mine) m.set(mine.img, mine); for (const x of [...S.notes.values()].sort((a, b) => b.mm - a.mm)) if (x.pp && x.paper === 'photo' && m.size < 6 && !m.has(x.pp.img)) m.set(x.pp.img, x.pp); return [...m.values()]; };
  const tile = (attr, on, p, name, inner) => `<button role="radio" ${attr} aria-checked="${on}"><span class="pap ${p ? cls(p) : 'none'}" style="${p ? esc(style(p)) : ''}">${inner}</span><em>${name}</em></button>`;
  const pane = { paper: () => `<div class="paps" role="radiogroup" aria-label="Paper">${tile('data-p=""', !pp, null, 'Plain', icon('x'))}<button data-addp><span class="pap none">${icon('image')}</span><em>Add picture</em></button>${pics().map(q => { const p = paperOf({ paper: 'photo', pp: q }), on = pp === 'photo' && mine?.img === q.img; return tile(`data-ph="${q.img}"`, on, p, on ? 'Adjust' : 'Your picture', on ? icon('edit') : 'Aa'); }).join('')}${PAPERS.map(p => tile(`data-p="${p.id}"`, pp === p.id, p, p.name, 'Aa')).join('')}</div>${n.lock ? '<p class="hint">A background picture isn’t locked with the note, so don’t use a private one here.</p>' : ''}`,
    color: () => `<div class="hues" role="radiogroup" aria-label="Colour"><button role="radio" data-c="" aria-label="No colour" aria-checked="${!c}" class="hue nil"></button>${Object.keys(HUES).map(k => `<button role="radio" data-c="${k}" aria-label="${k}" aria-checked="${c === k}" class="hue" style="--h:${HUES[k]}"></button>`).join('')}</div><p class="hint">Colour also tints lined, grid and dotted paper. Scenes keep their own colours.</p>`,
    emoji: () => `<div class="emos"><button data-e="" class="no" aria-label="No emoji">${icon('x')}</button>${EMO.map(e => `<button data-e="${e}" aria-pressed="${e === i}">${e}</button>`).join('')}</div><label class="fm">Any other emoji<input class="in oe" maxlength="16" placeholder="Type or paste one" autocomplete="off"></label>` };
  const s = sheet({ title: only ? 'Choose an emoji' : 'Paper, colour and emoji', cls: 'styles', body: `${only ? '' : `<div class="seg" role="radiogroup" aria-label="Choose what to change">${tabs.map(([k, l]) => `<button role="radio" data-tab2="${k}">${l}</button>`).join('')}</div>`}<div class="pane"></div>` });
  const draw = () => { $('.pane', s.el).innerHTML = pane[tab](); if (tab === 'paper') { const ps = pics(); $$('[data-ph]', s.el).forEach(b => fill($('.pap', b), paperOf({ paper: 'photo', pp: ps.find(q => q.img === b.dataset.ph) }), true)); } $$('[data-tab2]', s.el).forEach(b => b.setAttribute('aria-checked', b.dataset.tab2 === tab)); const o = $('.oe', s.el); if (o) o.oninput = e => { const v = [...new Intl.Segmenter().segment(e.target.value.trim())].map(x => x.segment).pop() || ''; if (v) on({ icon: v }); }; }; draw();
  const choose = q => { const y = $('.pane', s.el)?.scrollTop; mine = q; pp = 'photo'; on({ paper: 'photo', pp: q }); if (s.el.isConnected) { draw(); $('.pane', s.el).scrollTop = y; } };
  const crop = async (blob, src, old) => { const r = await openCrop({ blob, title: 'Note background', aspect: 3 / 4, out: 1500, crop: old?.crop, bright: old?.bright, note: { fade: old?.fade }, hint: 'Drag to move, pinch or scroll to zoom. A wide laptop window shows the middle part.' }); if (!r) return; choose({ img: await store.addImage({ blob: r.blob, w: r.w, h: r.h }), src: src || await store.addImage(await shrink(blob, 2000, .82)), bg: r.bg, ink: r.ink, fade: r.fade, bright: r.bright, crop: r.crop }); };
  const addPaper = async () => { const [f] = await pickFiles('image/*'); if (!f) return; try { (await createImageBitmap(f)).close(); } catch { return toast('That picture could not be opened. Try a JPG or PNG.'); } crop(f); };
  const adjust = async () => { const b = await blobOf(mine.src); if (!b) return toast('The original picture is still on its way from Drive.'); crop(b, mine.src, mine); };
  s.body.onclick = e => {
    const b = x => e.target.closest(x), pick = (x, a, v) => $$(x, s.el).forEach(y => y.setAttribute(a, y === v)); let t;
    if ((t = b('[data-tab2]'))) { tab = t.dataset.tab2; draw(); } else if (b('[data-addp]')) addPaper(); else if ((t = b('[data-ph]'))) { const q = pics().find(x => x.img === t.dataset.ph); if (pp === 'photo' && mine?.img === q.img) return adjust(); choose(q); }
    else if ((t = b('[data-p]'))) { const y = $('.pane', s.el).scrollTop; pp = t.dataset.p; on({ paper: pp || undefined }); draw(); $('.pane', s.el).scrollTop = y; }
    else if ((t = b('[data-c]'))) { c = t.dataset.c; pick('[data-c]', 'aria-checked', t); on({ color: c }); } else if ((t = b('[data-e]'))) { i = t.dataset.e; pick('[data-e]', 'aria-pressed', t); on({ icon: i }); }
  };
}
export function folderSheet(curF, on, title = 'Put in a folder') {
  const fs = store.folders(); const s = sheet({ title, cls: 'menu', body: `<div class="ml"><button class="mi" data-f="">${icon('x')}<span><b>No folder</b></span>${!curF ? icon('check') : ''}</button>${fs.map(f => `<button class="mi" data-f="${f.id}"><span class="fe">${f.icon ? esc(f.icon) : icon('folder')}</span><span><b>${esc(f.name)}</b></span>${curF === f.id ? icon('check') : ''}</button>`).join('')}</div><form class="addrow"><input class="in" placeholder="New folder name" aria-label="New folder name" maxlength="40" autocomplete="off"><button class="btn p">Add</button></form>` });
  s.body.onclick = async e => { const b = e.target.closest('[data-f]'); if (b) { await s.close(); on(b.dataset.f); } }; $('form', s.el).onsubmit = async e => { e.preventDefault(); const v = $('input', s.el).value.trim(); if (!v) return; const f = store.addFolder(v); await s.close(); on(f.id); };
}
export function tagSheet(have, on) {
  let t = [...have]; const s = sheet({ title: 'Tags', body: `<form class="addrow"><input class="in" placeholder="Add a tag" aria-label="Add a tag" maxlength="30" autocomplete="off"><button class="btn p">Add</button></form><div class="tagbox"></div>` });
  const draw = () => { const all = [...new Set([...t, ...store.tags().map(x => x[0])])].sort((a, b) => a.localeCompare(b)); $('.tagbox', s.el).innerHTML = all.length ? all.map(x => `<button class="chip" aria-pressed="${t.includes(x)}" data-t="${esc(x)}">${icon(t.includes(x) ? 'check' : 'tag')}<span>${esc(x)}</span></button>`).join('') : '<p class="hint">Tags cut across folders. Try “urgent” or “ideas”.</p>'; }; draw();
  $('.tagbox', s.el).onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; const x = b.dataset.t; t = t.includes(x) ? t.filter(y => y !== x) : [...t, x]; on(t); draw(); }; $('form', s.el).onsubmit = e => { e.preventDefault(); const i = $('input', s.el), v = i.value.trim().replace(/^#/, '').replace(/,/g, ' '); if (v && !t.includes(v)) { t = [...t, v]; on(t); } i.value = ''; draw(); };
}
export { act };
