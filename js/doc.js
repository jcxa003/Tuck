// A note body is a flat list of lines. Each line knows its own type, which is
// what lets tick boxes sit between ordinary paragraphs in the same note.
// line = { t, i, on, h, img, w, ar }   t: p h1 h2 h3 ul ol todo quote img hr
import { esc } from './util.js';
export const TYPES = ['p', 'h1', 'h2', 'h3', 'ul', 'ol', 'todo', 'quote', 'img', 'hr'];
export const LISTS = ['ul', 'ol', 'todo'];
export const mk = (t = 'p', h = '', x = {}) => ({ t, i: 0, on: false, h, ...x });
const TAG = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', INS: 'u', S: 's', STRIKE: 's', DEL: 's', CODE: 'code' };
const okHref = h => /^(https?:|mailto:|tel:)|^note:[\w-]+$/i.test(h || '') ? h : '';
const parse = html => new DOMParser().parseFromString('<!doctype html><body>' + html, 'text/html').body;

export function cleanInline(node) {
  let out = '';
  for (const c of node.childNodes) {
    if (c.nodeType === 3) out += esc(c.data.replace(/\u00a0/g, ' ').replace(/\u200b/g, '')).replace(/\n/g, '<br>');
    else if (c.nodeType === 1) {
      const inner = cleanInline(c), t = TAG[c.tagName];
      if (c.tagName === 'BR') out += '<br>';
      else if (/^(SCRIPT|STYLE|TEMPLATE|SVG|IMG|INPUT|BUTTON)$/i.test(c.tagName)) continue;
      else if (c.tagName === 'A' && okHref(c.getAttribute('href')) && inner) out += `<a href="${esc(c.getAttribute('href'))}">${inner}</a>`;
      else if (t && inner) out += `<${t}>${inner}</${t}>`;
      else out += inner;
    }
  }
  return out;
}
const tidy = h => h.replace(/<\/(b|i|u|s|code)><\1>/g, '').replace(/<(b|i|u|s|code)><\/\1>/g, '');

export const serial = l => {
  let a = `data-t="${l.t}"`;
  if (l.i) a += ` data-i="${l.i}"`;
  if (l.t === 'todo' && l.on) a += ' data-on="1"';
  if (l.t === 'img') a += ` data-img="${esc(l.img)}" data-w="${l.w || 'l'}" data-ar="${l.ar || 1.5}"`;
  return `<div ${a}>${l.t === 'img' || l.t === 'hr' ? '' : l.h}</div>`;
};
// Picture width as a percentage of the note. Full width is stored as "l".
export const pct = w => ({ s: 34, m: 62, l: 100 }[w]) || Math.min(100, Math.max(10, parseInt(w) || 100));
export const toW = n => n >= 100 ? 'l' : String(Math.max(10, Math.round(n)));
export const toBody = lines => lines.map(serial).join('');
export function readLine(d) {
  const g = k => d.getAttribute('data-' + k);
  let t = g('t'); if (!TYPES.includes(t)) t = 'p';
  const l = mk(t, '', { i: Math.max(0, Math.min(6, parseInt(g('i')) || 0)), on: t === 'todo' && g('on') === '1' });
  if (t === 'img') { l.img = (g('img') || '').replace(/[^\w-]/g, ''); l.w = /^([sml]|[1-9]\d)$/.test(g('w')) ? g('w') : 'l'; l.ar = Math.min(20, Math.max(.05, parseFloat(g('ar')) || 1.5)); return l; }
  if (t === 'hr') return l;
  l.h = tidy(cleanInline(d)).replace(/<br>$/, '');
  return l;
}
export function fromBody(html) {
  if (!html) return [mk()];
  const out = [];
  for (const d of parse(html).children) { const l = readLine(d); if (l.t !== 'img' || l.img) out.push(l); }
  return out.length ? out : [mk()];
}
export const lineText = l => {
  if (!l.h) return '';
  if (!/[<&]/.test(l.h)) return l.h;
  return l.h.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
};
export const plain = lines => lines.map(lineText).filter(Boolean).join('\n');
export const images = lines => [...new Set(lines.filter(l => l.t === 'img').map(l => l.img))];
export const isBlank = lines => lines.every(l => l.t !== 'img' && l.t !== 'hr' && !lineText(l).trim());

export function numbers(lines) {
  const n = []; return lines.map(l => {
    if (l.t === 'ol') { n.length = l.i + 1; n[l.i] = (n[l.i] || 0) + 1; return n[l.i]; }
    if (LISTS.includes(l.t)) n.length = Math.min(n.length, l.i); else n.length = 0;
    return 0;
  });
}
export function toText(lines, { boxes = true } = {}) {
  const n = numbers(lines);
  return lines.map((l, k) => {
    const pad = '  '.repeat(l.i), s = lineText(l).replace(/\n/g, '\n' + pad + '   ');
    if (l.t === 'todo') return pad + (boxes ? (l.on ? '☑ ' : '☐ ') : '') + s;
    if (l.t === 'ul') return pad + '• ' + s;
    if (l.t === 'ol') return pad + n[k] + '. ' + s;
    if (l.t === 'hr') return '----------';
    if (l.t === 'img') return null;
    return s;
  }).filter(s => s !== null).join('\n').replace(/\n+$/, '');
}
const mdInline = h => h.replace(/<a href="note:[^"]*">(.*?)<\/a>/g, '[[$1]]').replace(/<a href="([^"]*)">(.*?)<\/a>/g, '[$2]($1)').replace(/<\/?b>/g, '**').replace(/<\/?i>/g, '*').replace(/<\/?s>/g, '~~').replace(/<\/?code>/g, '`').replace(/<br>/g, '  \n')
  .replace(/<(?!\/?u>)[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
export function toMd(lines, imgName = () => null) {
  const n = numbers(lines), out = []; let prev = null;
  lines.forEach((l, k) => {
    const pad = '    '.repeat(l.i), s = mdInline(l.h || '');
    let r;
    if (l.t === 'todo') r = `${pad}- [${l.on ? 'x' : ' '}] ${s}`;
    else if (l.t === 'ul') r = `${pad}- ${s}`;
    else if (l.t === 'ol') r = `${pad}${n[k]}. ${s}`;
    else if (l.t[0] === 'h' && l.t !== 'hr') r = '#'.repeat(+l.t[1]) + ' ' + s;
    else if (l.t === 'hr') r = '---';
    else if (l.t === 'quote') r = '> ' + s;
    else if (l.t === 'img') { const f = imgName(l.img); if (!f) return; r = `![image](${f})`; }
    else r = s;
    const tight = prev && LISTS.includes(prev) && LISTS.includes(l.t) && (l.i > 0 || (prev === 'ol') === (l.t === 'ol'));
    if (prev && !tight && r !== '') out.push('');
    if (r !== '') { out.push(r); prev = l.t; }
  });
  return out.join('\n') + '\n';
}
// HTML for other apps (Word, Docs, email). The original lines travel along in an attribute.
export function toHtml(lines, { carry = true, imgSrc } = {}) {
  const all = lines; lines = lines.map(l => l.h?.includes('href="note:') ? { ...l, h: l.h.replace(/<a href="note:[^"]*">(.*?)<\/a>/g, '$1') } : l); // links between notes mean nothing outside Tuck
  let out = '', open = [];
  const closeTo = d => { while (open.length > d) out += `</li></${open.pop()}>`; };
  for (const l of lines) {
    if (l.t === 'ul' || l.t === 'ol') {
      closeTo(l.i + 1);
      if (open.length === l.i + 1) { if (open[l.i] !== l.t) { closeTo(l.i); } else { out += `</li><li>${l.h}`; continue; } }
      while (open.length < l.i + 1) { open.push(l.t); out += `<${l.t}><li>`; }
      out += l.h; continue;
    }
    closeTo(0);
    if (l.t === 'todo') out += `<p style="margin:0 0 0 ${l.i * 24}px">${l.on ? '☑' : '☐'} ${l.h}</p>`;
    else if (l.t === 'quote') out += `<blockquote>${l.h}</blockquote>`;
    else if (l.t === 'hr') out += '<hr>';
    else if (l.t === 'img') { const s = imgSrc && imgSrc(l.img); if (s) out += `<p><img src="${s}" style="width:${pct(l.w)}%"></p>`; }
    else out += `<${l.t}>${l.h || '<br>'}</${l.t}>`;
  }
  closeTo(0);
  return carry ? `<div data-tuck="${esc(encodeURIComponent(toBody(all)))}">${out}</div>` : out;
}

const URL_RE = /\b(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g;
export const autolink = h => /<a /.test(h) ? h : h.replace(URL_RE, m => `<a href="${m}">${m}</a>`);
function inlineMd(s) {
  const codes = []; let h = esc(s).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0001${codes.length - 1}\u0001`; });
  h = h.replace(/\[([^\]]+)\]\((https?:[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/__(.+?)__/g, '<b>$1</b>').replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>').replace(/~~(.+?)~~/g, '<s>$1</s>');
  return autolink(h).replace(/\u0001(\d+)\u0001/g, (_, k) => `<code>${codes[k]}</code>`);
}
const BOX = /^(\s*)(?:[-*•+]\s+)?(☐|☑|☒|✅|✔️?|✓|□|\[(?: |x|X|)\])\s*(.*)$/u;
const ticked = b => !/^(☐|□|\[ ?\])$/u.test(b);
export function fromText(text, { md = false } = {}) {
  const inl = md ? inlineMd : s => autolink(esc(s)), out = [];
  const lv = s => Math.min(6, Math.floor(s.replace(/\t/g, '    ').length / (md ? 2 : 2) / (/\t| {4}/.test(s) ? 2 : 1)));
  for (const raw of text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n')) {
    let m;
    if ((m = BOX.exec(raw))) out.push(mk('todo', inl(m[3]), { i: lv(m[1]), on: ticked(m[2]) }));
    else if (/^\s*([-*_]\s?){3,}$/.test(raw)) out.push(mk('hr'));
    else if ((m = /^(\s*)[-*•+‣◦·]\s+(.*)$/.exec(raw))) out.push(mk('ul', inl(m[2]), { i: lv(m[1]) }));
    else if ((m = /^(\s*)\d{1,3}[.)]\s+(.*)$/.exec(raw))) out.push(mk('ol', inl(m[2]), { i: lv(m[1]) }));
    else if ((m = /^(#{1,6})\s+(.*)$/.exec(raw))) out.push(mk('h' + Math.min(3, m[1].length), inl(m[2])));
    else if ((m = /^>\s?(.*)$/.exec(raw))) out.push(mk('quote', inl(m[1])));
    else if (md && /^!\[[^\]]*\]\([^)]*\)$/.test(raw.trim())) continue;
    else out.push(mk('p', inl(raw.trimEnd())));
  }
  if (md) { const r = []; out.forEach((l, k) => { if (l.t === 'p' && !l.h && k) return; r.push(l); }); return r.length ? r : [mk()]; }
  return out.length ? out : [mk()];
}

const BLOCK = /^(P|DIV|H[1-6]|LI|UL|OL|BLOCKQUOTE|PRE|TABLE|TBODY|THEAD|TR|SECTION|ARTICLE|HEADER|FOOTER|MAIN|DL|DT|DD|FIGURE|HR)$/;
export function fromHtml(html) {
  const root = parse(html), own = root.querySelector('[data-tuck]');
  if (own) { try { return fromBody(decodeURIComponent(own.getAttribute('data-tuck'))); } catch { /* fall through */ } }
  const out = []; let buf = '', cur = mk();
  const flush = () => { const h = tidy(buf).replace(/^(\s|<br>)+|(\s|<br>)+$/g, ''); if (h) out.push({ ...cur, h }); buf = ''; if (cur.t !== 'p') cur = { ...cur }; };
  const isBox = n => n.matches('[role=checkbox],input[type=checkbox]') ? n : n.querySelector(':scope > input[type=checkbox], :scope > [role=checkbox], :scope > label > input[type=checkbox], :scope > p > input[type=checkbox]');
  (function walk(n, ctx) {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) {
        let s = c.data.replace(/\u00a0/g, ' '); if (!ctx.pre) s = s.replace(/\s+/g, ' ');
        if (!s.trim() && !buf) continue;
        let h = esc(s).replace(/\n/g, '\u0002'); for (const f of ctx.fmt) h = f[0] === '<' ? f + h + '</a>' : `<${f}>${h}</${f}>`;
        h.split('\u0002').forEach((x, k) => { if (k) flush(); buf += x; }); continue;
      }
      if (c.nodeType !== 1 || /^(SCRIPT|STYLE|META|LINK|TITLE|HEAD|BUTTON|SVG|TEMPLATE)$/i.test(c.tagName)) continue;
      if (c.tagName === 'BR') { if (cur.t === 'p') flush(); else buf += '<br>'; continue; }
      if (c.tagName === 'HR') { flush(); out.push(mk('hr')); continue; }
      const x = { ...ctx, fmt: [...ctx.fmt] }, st = c.style || {};
      const add = f => { if (!x.fmt.includes(f)) x.fmt.push(f); };
      if (TAG[c.tagName] && !(c.tagName === 'B' && /normal|400/.test(st.fontWeight))) add(TAG[c.tagName]);
      if (/^(bold|[6-9]00)$/.test(st.fontWeight) && !/^H\d/.test(c.tagName)) add('b');
      if (st.fontStyle === 'italic') add('i');
      if (/line-through/.test(st.textDecoration || st.textDecorationLine)) add('s');
      if (c.tagName === 'A' && okHref(c.getAttribute('href'))) x.fmt.unshift(`<a href="${esc(c.getAttribute('href'))}">`);
      if (!BLOCK.test(c.tagName)) { walk(c, x); if (/^(TD|TH)$/.test(c.tagName)) buf += ' '; continue; }
      flush(); const keep = cur;
      if (/^H[1-6]$/.test(c.tagName)) cur = mk('h' + Math.min(3, +c.tagName[1]));
      else if (c.tagName === 'BLOCKQUOTE') cur = mk('quote');
      else if (c.tagName === 'UL' || c.tagName === 'OL') { x.list = c.tagName.toLowerCase(); x.depth = ctx.list ? ctx.depth + 1 : 0; }
      else if (c.tagName === 'LI') {
        const b = isBox(c), al = parseInt(c.getAttribute('aria-level'));
        cur = mk(ctx.list || 'ul', '', { i: Math.min(6, al ? al - 1 : ctx.depth || 0) });
        if (b || c.getAttribute('role') === 'checkbox') { const q = b || c; cur.t = 'todo'; cur.on = q.checked || q.hasAttribute('checked') || q.getAttribute('aria-checked') === 'true'; }
      } else if (c.tagName === 'PRE') x.pre = true;
      else if (cur.t === 'p') cur = mk();
      walk(c, x); flush(); cur = keep;
    }
  })(root, { fmt: [], list: null, depth: 0, pre: false });
  flush();
  return out.map(l => {
    if (l.t !== 'p' && l.t !== 'ul') return l;
    const m = /^(☐|☑|☒|✅|✔️?|✓|□|\[(?: |x|X|)\])\s*(.*)$/u.exec(l.h);
    return m ? { ...l, t: 'todo', h: m[2], on: ticked(m[1]) } : l;
  });
}

export const todoCount = lines => { let n = 0, on = 0; for (const l of lines) if (l.t === 'todo' && l.h) { n++; if (l.on) on++; } return { n, on }; };

// --- three-way merge, so ticking on the phone and adding on the laptop both survive
function lcs(a, b) {
  const n = a.length, m = b.length, w = m + 1, t = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  const map = new Map(); let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) map.set(i++, j++); else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++; else j++; }
  return map;
}
function mergeLine(o, a, b) {
  if (a === b) return a; if (a === o) return b; if (b === o) return a;
  const [O, A, B] = [o, a, b].map(s => fromBody(s)[0]), r = { ...A };
  for (const k of ['t', 'i', 'on', 'h', 'img', 'w', 'ar']) { if (A[k] === B[k]) continue; if (A[k] === O[k]) r[k] = B[k]; else if (B[k] !== O[k]) return null; }
  return serial(r);
}
export function merge3(baseBody, aBody, bBody) {
  const o = fromBody(baseBody).map(serial), a = fromBody(aBody).map(serial), b = fromBody(bBody).map(serial);
  if (Math.max(o.length, a.length, b.length) > 2500) return null;
  const A = lcs(o, a), B = lcs(o, b), out = []; let i = 0, x = 0, y = 0;
  while (i <= o.length) {
    let k = i; while (k < o.length && !(A.has(k) && B.has(k))) k++;
    const xe = k < o.length ? A.get(k) : a.length, ye = k < o.length ? B.get(k) : b.length;
    const co = o.slice(i, k), ca = a.slice(x, xe), cb = b.slice(y, ye), eq = (p, q) => p.length === q.length && p.every((v, n) => v === q[n]);
    if (eq(ca, cb) || eq(cb, co)) out.push(...ca);
    else if (eq(ca, co)) out.push(...cb);
    else {
      // Same place touched on both: merge line by line; lines added after are all kept.
      const n = co.length; if (ca.length < n || cb.length < n) return null;
      for (let q = 0; q < n; q++) { const r = mergeLine(co[q], ca[q], cb[q]); if (r === null) return null; out.push(r); }
      const ea = ca.slice(n), eb = cb.slice(n); out.push(...ea, ...eb.filter(l => !ea.includes(l)));
    }
    if (k >= o.length) break;
    out.push(o[k]); i = k + 1; x = xe + 1; y = ye + 1;
  }
  return out.join('');
}
