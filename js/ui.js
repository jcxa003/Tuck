import * as nav from './nav.js';
import { $, el, esc } from './util.js';
import { icon } from './icons.js';
export function toast(msg, undo, label = 'Undo') {
  $('#toast')?.remove(); const t = el(`<div id="toast" role="status"><span>${esc(msg)}</span>${undo ? `<button>${esc(label)}</button>` : ''}</div>`);
  document.body.append(t); const off = setTimeout(() => t.remove(), undo ? 7000 : 3500);
  if (undo) t.lastElementChild.onclick = () => { clearTimeout(off); t.remove(); undo(); };
}
export function sheet({ title, body = '', foot = '', cls = '', onClose, head = '' }) {
  const back = document.activeElement, w = el(`<div class="wrap ${cls}"><div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><header class="sh"><h2>${esc(title)}</h2>${head}<button class="ib x" aria-label="Close">${icon('x')}</button></header><div class="sb"></div>${foot ? `<footer class="sf">${foot}</footer>` : ''}</div></div>`);
  const b = $('.sb', w); typeof body === 'string' ? b.innerHTML = body : b.append(body);
  const entry = nav.push({ kind: 'sheet', onPop() { w.remove(); onClose?.(); if (nav.top().kind !== 'editor' && back?.isConnected) back.focus({ preventScroll: true }); } });
  const close = () => nav.close(entry); $('.scrim', w).onclick = close; $('.x', w).onclick = close; document.body.append(w); $('.sheet', w).focus({ preventScroll: true });
  return { el: w, body: b, foot: $('.sf', w), close, entry };
}
// Tab stays inside the open sheet.
addEventListener('keydown', e => {
  if (e.key !== 'Tab') return; const w = [...document.querySelectorAll('.wrap')].pop(); if (!w) return; const f = [...w.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]')].filter(x => !x.disabled && x.offsetParent); if (!f.length) return;
  const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i < 0 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
});
export const row = (o, k) => o === '-' ? '<hr>' : `<button class="mi ${o.danger ? 'danger' : ''}" data-k="${k}" ${o.on !== undefined ? `role="switch" aria-checked="${!!o.on}"` : ''}>${icon(o.icon || 'chev')}<span><b>${esc(o.label)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>${o.on !== undefined ? '<i class="sw"></i>' : ''}</button>`;
export function menu(title, items) {
  items = items.filter(Boolean); const s = sheet({ title, cls: 'menu', body: `<div class="ml">${items.map(row).join('')}</div>` });
  s.body.addEventListener('click', async e => { const b = e.target.closest('.mi'); if (!b) return; const it = items[b.dataset.k]; if (it.on !== undefined) { it.on = !it.on; b.setAttribute('aria-checked', it.on); it.run(it.on); return; } await s.close(); it.run(); });
  return s;
}
export function ask({ title, label = '', value = '', ok = 'Save', type = 'text', hint = '', max = 60, validate }) {
  return new Promise(res => {
    let out = null; const s = sheet({ title, cls: 'small', body: `<form class="fm"><label>${esc(label)}<input class="in" type="${type}" value="${esc(value)}" maxlength="${max}" autocomplete="off"></label><p class="hint msg" aria-live="polite">${esc(hint)}</p></form>`, foot: `<button class="btn ghost c">Cancel</button><button class="btn p">${esc(ok)}</button>`, onClose: () => res(out) });
    const i = $('input', s.el), go = async e => { e?.preventDefault(); const v = i.value.trim(), m = validate ? await validate(v) : v ? '' : 'Type something first.'; if (m) { const h = $('.msg', s.el); h.textContent = m; h.classList.add('bad'); return; } out = v; s.close(); };
    $('form', s.el).onsubmit = go; $('.p', s.foot).onclick = go; $('.c', s.foot).onclick = s.close; i.focus(); i.select();
  });
}
export function confirm(title, text, ok, danger) {
  return new Promise(res => { let out = false; const s = sheet({ title, cls: 'small', body: `<p>${esc(text)}</p>`, foot: `<button class="btn ghost c">Cancel</button><button class="btn ${danger ? 'dan' : 'p'} o">${esc(ok)}</button>`, onClose: () => res(out) }); $('.c', s.foot).onclick = s.close; $('.o', s.foot).onclick = () => { out = true; s.close(); }; });
}
export async function copyText(t, html) {
  try { if (html && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([t], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]); else await navigator.clipboard.writeText(t); return true; }
  catch { const a = document.createElement('textarea'); a.value = t; a.className = 'off'; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; }
}
