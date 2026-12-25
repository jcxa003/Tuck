import * as store from './store.js';
import { S } from './store.js';
import { fromText, fromHtml, toBody, mk } from './doc.js';
import { unzip } from './zip.js';
import { shrink } from './img.js';
import { hash, esc } from './util.js';
const KEEP = { RED: 'red', ORANGE: 'orange', YELLOW: 'yellow', GREEN: 'green', TEAL: 'teal', BLUE: 'blue', CERULEAN: 'blue', PURPLE: 'purple', PINK: 'pink', BROWN: 'brown', GRAY: 'grey' };
export function decodeText(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\ufeff/, ''); } catch { return new TextDecoder('windows-1252').decode(b); }
}
async function docx(entries) {
  const f = entries.find(e => e.name === 'word/document.xml'); const x = new DOMParser().parseFromString(await f.text(), 'text/xml'), W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', q = (n, t) => [...n.getElementsByTagNameNS(W, t)], out = [];
  for (const p of q(x, 'p')) {
    let h = ''; for (const r of q(p, 'r')) { let t = ''; for (const c of r.children) t += c.localName === 't' ? esc(c.textContent) : c.localName === 'tab' ? ' ' : c.localName === 'br' ? '<br>' : ''; if (!t) continue; const on = k => { const e = q(r, k)[0]; return e && !/^(0|false|none)$/.test(e.getAttributeNS(W, 'val') || ''); }; if (on('b')) t = `<b>${t}</b>`; if (on('i')) t = `<i>${t}</i>`; if (on('strike')) t = `<s>${t}</s>`; h += t; }
    const s = q(p, 'pStyle')[0]?.getAttributeNS(W, 'val') || '', nm = q(p, 'numPr')[0], hd = /^(Heading|heading)\s?([1-6])/.exec(s) || (s === 'Title' && [0, 0, 1]);
    const l = mk(hd ? 'h' + Math.min(3, +hd[2]) : /^List\s?Number/i.test(s) ? 'ol' : nm || /^List\s?Bullet/i.test(s) ? 'ul' : 'p', h); if (nm) l.i = Math.min(6, +(q(nm, 'ilvl')[0]?.getAttributeNS(W, 'val') || 0));
    const box = /^(☐|☑|☒|✓|✔)\s*/u.exec(h); if (box) { l.t = 'todo'; l.on = box[1] !== '☐'; l.h = h.slice(box[0].length); } out.push(l);
  }
  return out;
}
async function keepNote(j, files) {
  const lines = []; if (j.textContent) lines.push(...fromText(j.textContent)); if (j.listContent) for (const i of j.listContent) lines.push(mk('todo', fromText(i.text || '').map(l => l.h).join('<br>'), { on: !!i.isChecked }));
  for (const a of j.annotations || []) if (a.url && /^https?:/.test(a.url) && !(j.textContent || '').includes(a.url)) lines.push(mk('p', `<a href="${esc(a.url)}">${esc(a.title || a.url)}</a>`));
  const pics = []; for (const a of j.attachments || []) { const b = a.filePath?.split('/').pop().replace(/\.\w+$/, ''); const f = files.get(b); if (f && /^image\//.test(a.mimetype || '')) pics.push({ f, type: a.mimetype }); }
  const c = Math.round((j.createdTimestampUsec || j.userEditedTimestampUsec || Date.now() * 1000) / 1000), e = Math.round((j.userEditedTimestampUsec || c * 1000) / 1000);
  return { id: 'k' + await hash(`${c}|${j.title}|${(j.textContent || '').slice(0, 200)}|${(j.listContent || []).length}`), title: j.title || '', lines, pics, tags: (j.labels || []).map(l => l.name).filter(Boolean), color: KEEP[j.color] || '', pin: !!j.isPinned, arch: !!j.isArchived, trash: j.isTrashed ? Date.now() : 0, created: c, edited: e };
}
const base = n => n.split('/').pop().replace(/\.[^.]+$/, '');
// Reads files and returns what was found, without saving anything yet.
export async function scan(files) {
  const notes = [], skipped = []; let backup = null, source = '';
  const single = async (name, data, mod) => {
    const ext = name.split('.').pop().toLowerCase(), t = decodeText(data); let lines, title = base(name);
    if (ext === 'json') { let j; try { j = JSON.parse(t); } catch { return skipped.push([name, 'not a readable JSON file']); } if (j.app === 'tuck') { backup = j; return; } if ('textContent' in j || 'listContent' in j || 'userEditedTimestampUsec' in j) { source = 'Google Keep'; return notes.push(await keepNote(j, new Map())); } return skipped.push([name, 'not a note']); }
    if (ext === 'md' || ext === 'markdown') { lines = fromText(t, { md: true }); if (lines[0]?.t === 'h1' && lines.length > 1) { title = lines[0].h.replace(/<[^>]+>/g, ''); const d = document.createElement('textarea'); d.innerHTML = title; title = d.value; lines.shift(); } } else if (/^html?$/.test(ext)) lines = fromHtml(t); else lines = fromText(t);
    notes.push({ id: 't' + await hash(name + '|' + t), title, lines, pics: [], tags: [], color: '', created: mod, edited: mod });
  };
  for (const f of files) {
    const ext = f.name.split('.').pop().toLowerCase();
    try {
      if (['txt', 'text', 'md', 'markdown', 'html', 'htm', 'json', 'log'].includes(ext) || f.type.startsWith('text/')) await single(f.name, new Uint8Array(await f.arrayBuffer()), f.lastModified || Date.now());
      else if (ext === 'docx') { const l = await docx(await unzip(f)); notes.push({ id: 'd' + await hash(f.name + JSON.stringify(l)), title: base(f.name), lines: l, pics: [], tags: [], color: '', created: f.lastModified, edited: f.lastModified }); }
      else if (ext === 'zip') {
        const all = await unzip(f), keep = all.filter(e => /\/Keep\/|^Keep\//.test(e.name) || /Takeout/.test(e.name)), pool = keep.length ? keep : all;
        const pics = new Map(pool.filter(e => /\.(jpe?g|png|gif|webp)$/i.test(e.name)).map(e => [base(e.name), e])), js = pool.filter(e => /\.json$/i.test(e.name)); let got = 0;
        for (const e of js) { let j; try { j = JSON.parse(await e.text()); } catch { continue; } if ('textContent' in j || 'listContent' in j || 'userEditedTimestampUsec' in j) { notes.push(await keepNote(j, pics)); got++; } }
        if (got) source = 'Google Keep'; else for (const e of all.filter(e => /\.(txt|md|html?)$/i.test(e.name))) await single(e.name, await e.data(), f.lastModified);
      }
      else if (ext === 'sdocx' || ext === 'sdoc') skipped.push([f.name, 'Samsung’s private format. In Samsung Notes, use Share, then Text file or Word file']);
      else if (ext === 'pdf') skipped.push([f.name, 'PDFs can’t be turned into notes. Save it as Text or Word instead']);
      else if (ext === 'doc') skipped.push([f.name, 'old Word format. Save it as .docx first']);
      else skipped.push([f.name, 'not a type Tuck can read']);
    } catch (e) { console.warn(e); skipped.push([f.name, e.message]); }
  }
  const fresh = notes.filter(n => !S.notes.has(n.id)); return { notes: fresh, again: notes.length - fresh.length, skipped, backup, source: notes.every(n => n.id[0] === 'k') ? source : '' };
}
export async function bring(found, folder = '', step = () => { }) {
  const ids = []; let k = 0; const byTitle = new Map([...S.notes.values()].filter(n => !n.tpl && !n.trash && n.title).map(n => [n.title.toLowerCase(), n.id])); for (const n of found) if (n.title) byTitle.set(n.title.toLowerCase(), n.id);
  const link = h => h && h.replace(/\[\[([^\[\]|<]+)(?:\|([^\[\]<]+))?\]\]/g, (m, t, as) => { const d = document.createElement('textarea'); d.innerHTML = t; const id = byTitle.get(d.value.trim().toLowerCase()); return id ? `<a href="note:${id}">${as || t}</a>` : m; });
  for (const n of found) {
    const lines = n.lines.map(l => ({ ...l, h: link(l.h) })); while (lines.length > 1 && lines[lines.length - 1].t === 'p' && !lines[lines.length - 1].h) lines.pop();
    for (const p of n.pics) try { const s = await shrink(new Blob([await p.f.data()], { type: p.type })); lines.push(mk('img', '', { img: await store.addImage(s), w: 'l', ar: +(s.w / s.h).toFixed(3) })); } catch (e) { console.warn(e); }
    if (!lines.length) lines.push(mk()); delete S.deleted[n.id];
    store.create({ id: n.id, title: n.title, body: toBody(lines), tags: n.tags, color: n.color, pin: !!n.pin, arch: !!n.arch, trash: n.trash || 0, folder, created: n.created, edited: n.edited }); ids.push(n.id); step(++k);
  }
  return () => store.destroy(ids);
}
