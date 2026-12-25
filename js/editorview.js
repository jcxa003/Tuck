import * as store from './store.js';
import { S } from './store.js';
import * as nav from './nav.js';
import * as lock from './lock.js';
import { Editor } from './editor.js';
import { pct, mk, fromBody, toBody, isBlank, todoCount, toText, toMd, toHtml, plain } from './doc.js';
import { icon } from './icons.js';
import { sheet, menu, toast, ask, copyText } from './ui.js';
import { askPin, setPin } from './pin.js';
import { shrink, url, blobOf } from './img.js';
import { openCrop } from './imgedit.js';
import { exportNote } from './exporter.js';
import { HUES } from './look.js';
import { PAPERS, paperOf, cls, style, fill } from './papers.js';
import { $, $$, el, esc, whenFull, today, pickFiles, plural, isPhone } from './util.js';
let cur = null, onClosed = () => { }, last = 0; export const setClosed = f => { onClosed = f; };
export const isEditing = () => !!cur;
export const typing = () => cur && Date.now() - last < 1200;
const T = (k, i, label, x = '') => `<button class="tbtn ${x}" data-act="${k}" aria-label="${label}" title="${label}">${/^(H[123]|B|I|U|S|Aa)$/.test(i) ? `<span class="gl gl-${k}">${i}</span>` : icon(i)}</button>`;
const BAR = `<div class="tb" role="toolbar" aria-label="Formatting">${T('todo', 'todo', 'Tick boxes')}${T('ul', 'ul', 'Bullet list')}${T('ol', 'ol', 'Numbered list')}<i class="sp"></i>${T('h1', 'H1', 'Big heading', 'wd')}${T('h2', 'H2', 'Heading', 'wd')}${T('h3', 'H3', 'Small heading', 'wd')}${T('quote', 'quote', 'Quote', 'wd')}<i class="sp wd"></i>${T('bold', 'B', 'Bold')}${T('italic', 'I', 'Italic', 'wd')}${T('underline', 'U', 'Underline', 'wd')}${T('strike', 'S', 'Strikethrough', 'wd')}${T('link', 'link', 'Link', 'wd')}<i class="sp wd"></i>${T('out', 'outdent', 'Move left', 'wd')}${T('in', 'indent', 'Move right', 'wd')}${T('fmt', 'Aa', 'More formatting', 'ph')}${T('image', 'image', 'Add a picture')}<i class="sp"></i>${T('undo', 'undo', 'Undo')}${T('redo', 'redo', 'Redo')}</div>`;
const FMT = `<div class="fmt" hidden>${T('h1', 'H1', 'Big heading')}${T('h2', 'H2', 'Heading')}${T('h3', 'H3', 'Small heading')}${T('quote', 'quote', 'Quote')}${T('out', 'outdent', 'Move left')}${T('in', 'indent', 'Move right')}${T('italic', 'I', 'Italic')}${T('underline', 'U', 'Underline')}${T('strike', 'S', 'Strikethrough')}${T('link', 'link', 'Link')}${T('up', 'arrowup', 'Move line up')}${T('down', 'arrowdown', 'Move line down')}</div>`;
const note = () => cur && (cur.id ? S.notes.get(cur.id) : cur.draft);
function setM(p) { if (cur.id) { const u = store.setMeta(cur.id, p); paint(); return u; } Object.assign(cur.draft, p); paint(); return () => { }; }

export async function openNote(id, o = {}) { const n = S.notes.get(id); if (!n || cur) return; if (n.lock && !await askPin(n.enc.v)) return; let body; try { body = await lock.readBody(n); } catch { return toast('This locked note could not be opened.'); } if (cur) return; show({ id, title: n.title, body, ...o }); }
export function newNote(p = {}, lines, o = {}) { if (cur) return; show({ id: null, draft: { folder: '', tags: [], color: '', icon: '', pin: false, sink: null, strike: null, imgs: [], ...p }, title: p.title || '', body: toBody(lines || [mk()]), fresh: true, ...o }); }
export function fromTemplate(id, p = {}) { const t = S.notes.get(id); if (t) newNote({ icon: t.icon, color: t.color, paper: t.paper, pp: t.pp, tags: t.tags, sink: t.sink, strike: t.strike, title: t.title.replace(/\{date\}/g, today()), ...p }, fromBody(t.body), { fromTpl: true }); }

function show(o) {
  const w = el(`<div class="edwrap ${S.local.wide ? 'wide' : ''}"><div class="scrim"></div><section class="ed" role="dialog" aria-modal="true" aria-label="Note">
<header class="eh"><button class="ib" data-act="close" aria-label="Close note">${icon('back')}</button><span class="saved" aria-live="polite"></span><button class="ib wdo" data-act="wide" aria-label="Wider or narrower" title="Wider or narrower">${icon('wide')}</button><button class="ib" data-act="color" aria-label="Paper and colour" title="Paper and colour">${icon('look')}</button><button class="ib" data-act="pin" aria-label="Pin" title="Pin" aria-pressed="false">${icon('pin')}</button><button class="ib" data-act="more" aria-label="More" title="More">${icon('more')}</button>
<div class="findbar" hidden><input class="in" type="search" aria-label="Find in this note" placeholder="Find in this note"><span class="fc"></span><button class="ib" data-act="fprev" aria-label="Previous">${icon('arrowup')}</button><button class="ib" data-act="fnext" aria-label="Next">${icon('arrowdown')}</button><button class="ib" data-act="fclose" aria-label="Close find">${icon('x')}</button></div></header>
<div class="es"><div class="ei"><div class="et"><button class="em" data-act="icon" aria-label="Emoji for this note" title="Emoji"></button><textarea class="ti" rows="1" placeholder="Title" aria-label="Title" maxlength="300"></textarea></div>
<div class="mr"><button class="chip" data-act="folder"></button><button class="chip" data-act="tags"></button><button class="chip prog" data-act="lists" aria-label="List options"></button></div>
<div class="body"></div><div class="starter"></div><p class="foot"></p></div></div>${FMT}${BAR}</section></div>`);
  document.body.append(w); const ti = $('.ti', w), root = $('.body', w); cur = { ...o, w, ti, savedT: o.title, savedB: o.body, k: 0 };
  const me = cur;
  me.ed = new Editor(root, { onInput() { last = Date.now(); if (cur === me) queue(); }, onImage: imageLine, onFiles: addImages, onLink: linkSheet, onState: bar });
  me.entry = nav.push({ kind: 'editor', onPop() { finish(me); } });
  ti.value = o.title; me.ed.load(fromBody(o.body)); me.savedB = me.ed.body(); if (o.fromTpl) { me.savedB = null; }
  const grow = () => { ti.style.height = 'auto'; ti.style.height = ti.scrollHeight + 'px'; }; me.grow = grow;
  ti.oninput = () => { ti.value = ti.value.replace(/\n/g, ' '); grow(); last = Date.now(); queue(); }; ti.onkeydown = e => { if (e.key === 'Enter' || (e.key === 'ArrowDown' && ti.selectionStart === ti.value.length)) { e.preventDefault(); me.ed.root.focus(); me.ed.setSel([[0, 0], [0, 0]]); } };
  w.addEventListener('pointerdown', e => { if (e.target.closest('.tb,.fmt')) e.preventDefault(); }); w.addEventListener('mousedown', e => { if (e.target.closest('.tb,.fmt')) e.preventDefault(); });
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
  $('.foot', w).textContent = cur.id ? `Edited ${whenFull(n.edited)}` : ''; status(cur.id ? (n.lock ? 'Saved and locked' : 'Saved') : ''); progress();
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
  c.ro.disconnect(); c.ed.dispose(); c.w.remove(); cur = null;
  if (c.id && !title && isBlank(fromBody(body)) && S.notes.has(c.id) && !S.notes.get(c.id).tpl) { store.destroy(c.id); toast('Empty note removed'); }
  p.finally(() => onClosed()); onClosed();
}
export const close = () => cur ? nav.close(cur.entry) : Promise.resolve();
store.onChange((ids, src) => {
  if (!cur?.id || src === 'local' || !(ids.includes(cur.id) || ids[0] === '*')) return; const n = S.notes.get(cur.id), c = cur;
  if (!n) { c.savedT = c.ti.value.trim(); c.savedB = c.ed.body(); close(); return toast('This note was deleted on your other device.'); }
  lock.readBody(n).then(b => { if (cur !== c) return; const mine = c.ed.body() !== c.savedB || c.ti.value.trim() !== c.savedT; if (!mine && (b !== c.savedB || n.title !== c.savedT)) { if (n.title !== c.savedT) { c.ti.value = n.title; c.grow(); } if (b !== c.savedB) c.ed.load(fromBody(b), true); c.savedT = n.title; c.savedB = c.ed.body(); } paint(); }).catch(() => close());
});
lock.setRelock(() => { if (cur && note()?.lock) { const c = cur; c.savedT = c.ti.value.trim(); c.savedB = c.ed.body(); nav.close(c.entry); toast('Locked again'); } });

// --- actions
function click(e) { const t = e.target.closest('[data-tpl]'); if (t) { const id = t.dataset.tpl, d = cur.draft; return close().then(() => fromTemplate(id, { folder: d.folder, tags: d.tags })); } const b = e.target.closest('[data-act]'); if (b && !b.disabled) act[b.dataset.act]?.(); }
const act = {
  close, todo: () => cur.ed.type('todo'), ul: () => cur.ed.type('ul'), ol: () => cur.ed.type('ol'), h1: () => cur.ed.type('h1'), h2: () => cur.ed.type('h2'), h3: () => cur.ed.type('h3'), quote: () => cur.ed.type('quote'),
  bold: () => { if (!/^h/.test(cur.st?.t)) cur.ed.inline('bold'); }, italic: () => cur.ed.inline('italic'), underline: () => cur.ed.inline('underline'), strike: () => cur.ed.inline('strikeThrough'), link: () => linkSheet(cur.ed.linkAt()),
  in: () => cur.ed.indent(1), out: () => cur.ed.indent(-1), up: () => cur.ed.move(-1), down: () => cur.ed.move(1), undo: () => cur.ed.undo(), redo: () => cur.ed.redo(),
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
    saved && navigator.share && { icon: 'share', label: 'Share', run: () => navigator.share({ title: n.title, text: (n.title ? n.title + '\n\n' : '') + toText(lines()) }).catch(() => { }) },
    saved && { icon: 'down', label: 'Export', sub: 'PDF, Markdown or text', run: () => exportSheet(S.notes.get(id)) }, saved && '-',
    saved && !n.tpl && (n.lock ? { icon: 'unlock', label: 'Remove lock', run: async () => { await commit(); await lock.unlockNote(id); await reload(); toast('Lock removed'); } } : { icon: 'lock', label: 'Lock with PIN', run: () => lockNote(id) }),
    saved && { icon: 'file', label: 'Duplicate', run: () => leave(() => duplicate(id)) }, saved && !n.tpl && !n.lock && { icon: 'template', label: 'Save as template', run: () => { store.create({ title: n.title || 'My template', body: n.body, icon: n.icon, color: n.color, paper: n.paper, pp: n.pp, tags: n.tags, tpl: true, sink: n.sink, strike: n.strike }); toast('Saved to your templates'); } }, saved && '-',
    saved && !n.tpl && { icon: 'archive', label: n.arch ? 'Move out of Archive' : 'Archive', run: () => leave(() => archive([id], !n.arch)) }, saved && { icon: 'trash', label: 'Delete', danger: true, run: () => leave(() => trash([id])) }]);
}
async function reload() { const c = cur, n = note(); if (!c) return; const b = await lock.readBody(n); c.ed.load(fromBody(b)); c.ti.value = n.title; c.savedT = n.title; c.savedB = c.ed.body(); paint(); }
export async function lockNote(id) {
  if (!lock.hasPin()) { if (!await setPin()) return; } else if (!await askPin()) return; if (cur) await commit(); await lock.lockNote(id); if (cur?.id === id) await reload(); toast('Locked. It asks for your PIN next time.');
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
