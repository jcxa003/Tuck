// The writing surface. Every line is its own block with its own type, so ordinary text
// and tick boxes mix freely, and one selection can run across all of them.
import { pct, toW, readLine, fromBody, toBody, mk, numbers, lineText, toText, toHtml, fromHtml, fromText, LISTS, autolink } from './doc.js';

export class Editor {
  constructor(root, { onInput, onImage, onFiles, onLink, onState, onKey, onFold }) {
    this.root = root; this.cb = { onInput, onImage, onFiles, onLink, onState, onKey, onFold };
    root.contentEditable = 'true'; root.spellcheck = true; root.setAttribute('role', 'textbox'); root.setAttribute('aria-multiline', 'true'); root.setAttribute('aria-label', 'Note');
    this.hist = []; this.at = -1; this.sink = false; this.composing = false;
    const on = (t, f, o) => root.addEventListener(t, f, o);
    on('beforeinput', e => this.before(e)); on('input', e => this.after(e)); on('keydown', e => this.key(e));
    on('compositionstart', () => { this.composing = true; }); on('compositionend', () => { this.composing = false; });
    on('copy', e => this.copy(e)); on('cut', e => { if (this.copy(e)) this.edit(() => this.removeRange()); }); on('paste', e => this.paste(e));
    on('mousedown', e => { if (this.gutter(e) || this.foldAt(e) || e.target.closest?.('[data-t=img],[data-t=hr]')) e.preventDefault(); });
    on('pointerdown', e => this.grab(e)); this.off_ = e => { if (this.pic && !e.target.closest?.('.pic')) this.pickPic(null); }; document.addEventListener('pointerdown', this.off_, true);
    on('click', e => this.click(e));
    on('dragstart', e => e.preventDefault()); on('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
    on('drop', e => { e.preventDefault(); const f = [...(e.dataTransfer?.files || [])]; if (f.length) { const r = document.caretRangeFromPoint?.(e.clientX, e.clientY); if (r && root.contains(r.startContainer)) this.select(r); this.cb.onFiles(f); } });
    this.sel = () => { if (root.contains(getSelection().anchorNode)) { this.lastSel = this.getSel(); this.cb.onState?.(this.state()); } };
    document.addEventListener('selectionchange', this.sel);
  }
  dispose() { document.removeEventListener('pointerdown', this.off_, true); document.removeEventListener('selectionchange', this.sel); clearTimeout(this.ht); }

  // --- load and read
  load(lines, keep = false, keys) {
    const s = keep && this.getSel(); keys = keys || this.foldKeys(); this.root.replaceChildren(...lines.map(l => this.make(l))); this.setFolds(keys); this.refresh();
    if (s && document.activeElement === this.root) this.setSel(s);
    this.hist = [{ b: this.body(), s: s || null }]; this.at = 0;
  }
  make(l) {
    const d = document.createElement('div'); d.className = 'ln'; d.dataset.t = l.t; if (l.i) d.dataset.i = l.i; if (l.on) d.dataset.on = '1';
    if (l.t === 'img') { d.contentEditable = 'false'; Object.assign(d.dataset, { img: l.img, w: l.w || 'l', ar: l.ar || 1.5 }); this.cb.onImage?.(d); }
    else if (l.t === 'hr') { d.contentEditable = 'false'; d.innerHTML = '<hr>'; }
    else d.innerHTML = l.h || '<br>';
    return d;
  }
  lines() { return [...this.root.children].map(readLine); }
  body() { return toBody(this.lines()); }
  el(n) { while (n && n.parentNode !== this.root) n = n.parentNode; return n; }

  // Repair whatever the browser did natively, then renumber.
  refresh() {
    const r = this.root;
    for (const n of [...r.childNodes]) {
      if (n.nodeType === 3) { if (!n.data.trim()) { n.remove(); continue; } const d = this.make(mk()); n.replaceWith(d); d.replaceChildren(n); }
      else if (n.nodeType !== 1) n.remove();
      else if (!n.dataset.t) { const d = this.make(mk()); n.replaceWith(d); if (n.tagName !== 'BR') { d.replaceChildren(...(n.tagName === 'DIV' || n.tagName === 'P' ? n.childNodes : [n])); if (!d.firstChild) d.innerHTML = '<br>'; } }
      else if (n.dataset.t !== 'img' && n.dataset.t !== 'hr') {
        n.className = 'ln';
        for (const inner of n.querySelectorAll('div,p')) { inner.replaceWith(...inner.childNodes); }
        if (!this.composing) for (const sp of n.querySelectorAll('span,font')) sp.replaceWith(...sp.childNodes);
        if (!n.firstChild) n.innerHTML = '<br>';
      }
    }
    if (!r.firstChild) r.append(this.make(mk()));
    const lastT = r.lastElementChild.dataset.t; if (lastT === 'img' || lastT === 'hr') r.append(this.make(mk()));
    const ls = [...r.children], fake = ls.map(d => ({ t: d.dataset.t, i: +d.dataset.i || 0 })); numbers(fake).forEach((n, k) => { if (n) ls[k].dataset.n = n + '.'; else delete ls[k].dataset.n; });
    this.folds();
    r.classList.toggle('blank', ls.length === 1 && ls[0].dataset.t === 'p' && !ls[0].textContent && !ls[0].querySelector('br + br'));
  }

  // --- collapsible headings. What is folded is only how this device shows the note; the text is untouched.
  heads() { const n = {}; return [...this.root.children].filter(l => /^h\d/.test(l.dataset.t)).map(l => { const k = l.textContent.trim(); n[k] = (n[k] || 0) + 1; return [l, k + '\u0001' + n[k]]; }); }
  foldKeys() { return this.heads().filter(([l]) => l.dataset.fold).map(x => x[1]); }
  setFolds(keys) { const s = new Set(keys); this.heads().forEach(([l, k]) => { if (s.has(k)) l.dataset.fold = '1'; else delete l.dataset.fold; }); }
  folds() {
    let lv = 0, again = false; const up = []; const end = n => { while (up.length && up[up.length - 1].n >= n) { const h = up.pop(); if (h.lines) h.l.dataset.has = '1'; else { delete h.l.dataset.has; if (h.l.dataset.fold) { delete h.l.dataset.fold; again = true; } } const t = h.all ? `${h.on}/${h.all}` : h.lines === 1 ? '1 line' : `${h.lines} lines`; if (h.l.dataset.sum !== t) h.l.dataset.sum = t; } };
    for (const l of this.root.children) {
      const m = /^h(\d)/.exec(l.dataset.t), n = m && +m[1]; if (m) { end(n); if (lv && n <= lv) lv = 0; } else { delete l.dataset.fold; delete l.dataset.has; }
      if (lv) l.dataset.hid = '1'; else delete l.dataset.hid;
      const full = l.dataset.t === 'img' || l.dataset.t === 'hr' || !!l.textContent.trim(); if (full) for (const h of up) { h.lines++; if (l.dataset.t === 'todo') { h.all++; if (l.dataset.on) h.on++; } }
      if (m) { up.push({ l, n, lines: 0, all: 0, on: 0 }); if (!lv && l.dataset.fold) lv = n; }
    }
    end(0); if (again) this.folds(); // a folded heading lost its last line, so nothing should stay hidden
  }
  foldAt(e) { const l = e.target.closest?.('.ln'); return l && l.dataset.has && e.clientX > l.getBoundingClientRect().right - 48 ? l : null; }
  fold(l, on = !l.dataset.fold) { if (on) { l.dataset.fold = '1'; const r = this.range(); this.folds(); if (r && this.el(r.startContainer)?.dataset.hid) this.root.blur(); } else delete l.dataset.fold; this.folds(); this.cb.onFold?.(); }
  foldAll(on) { this.root.blur(); this.heads().forEach(([l]) => { if (on && l.dataset.has) l.dataset.fold = '1'; else delete l.dataset.fold; }); this.folds(); this.cb.onFold?.(); }
  // Open whatever is hiding a line
  show(l) { let any = false; while (l?.dataset.hid) { let h = l; while (h && !(h.dataset.fold && !h.dataset.hid)) h = h.previousElementSibling; if (!h) break; delete h.dataset.fold; this.folds(); any = true; } if (any) this.cb.onFold?.(); return any; }
  // A folded heading moves together with everything under it.
  block(l) { const b = [l]; if (l.dataset.fold) for (let n = l.nextElementSibling; n?.dataset.hid; n = n.nextElementSibling) b.push(n); return b; }

  // --- links to other notes: what is being typed after [[
  linkQuery() { const r = this.range(); if (!r?.collapsed) return null; const l = this.el(r.startContainer); if (!l || l.contentEditable === 'false') return null; const x = document.createRange(); x.setStart(l, 0); x.setEnd(r.startContainer, r.startOffset); const m = /\[\[([^\[\]\n]{0,60})$/.exec(x.toString()); if (!m) return null; const k = [...this.root.children].indexOf(l), to = this.off(l, r.startContainer, r.startOffset); return { k, from: to - m[0].length, to, q: m[1], rect: r.getClientRects()[0] || l.getBoundingClientRect() }; }
  putNoteLink(q, id, title) {
    this.root.focus({ preventScroll: true }); this.edit(() => { const l = this.root.children[q.k], r = document.createRange(); r.setStart(...this.point([q.k, q.from])); r.setEnd(...this.point([q.k, q.to])); r.deleteContents(); const a = document.createElement('a'); a.setAttribute('href', 'note:' + id); a.textContent = title; r.insertNode(a); const n = a.nextSibling; if (n?.nodeName === 'BR' && !n.nextSibling) n.remove(); const sp = document.createTextNode(' '); if (!(a.nextSibling?.nodeType === 3 && /^\s/.test(a.nextSibling.data))) a.after(sp); const t = a.nextSibling, c = document.createRange(); c.setStart(t, 1); c.collapse(true); this.select(c); });
  }

  // --- selection as line + character offsets, which survives rebuilding the page
  range() { const s = getSelection(); return s.rangeCount && this.root.contains(s.getRangeAt(0).commonAncestorContainer) ? s.getRangeAt(0) : null; }
  select(r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  off(line, node, o) { const r = document.createRange(); r.selectNodeContents(line); try { r.setEnd(node, o); } catch { return 0; } const f = r.cloneContents(); return f.textContent.length + f.querySelectorAll('br').length; }
  pos(node, o) { if (node === this.root) { const k = Math.min(o, this.root.children.length - 1); return [k, o > k ? 1e6 : 0]; } const l = this.el(node); return l ? [[...this.root.children].indexOf(l), this.off(l, node, o)] : [0, 0]; }
  getSel() { const r = this.range(); return r && [this.pos(r.startContainer, r.startOffset), this.pos(r.endContainer, r.endOffset)]; }
  point([k, o]) {
    const l = this.root.children[Math.max(0, Math.min(k, this.root.children.length - 1))]; if (l.contentEditable === 'false') return [this.root, [...this.root.children].indexOf(l)];
    let left = o, res = null; const w = document.createTreeWalker(l, 5); let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) { if (left <= n.length) return [n, left]; left -= n.length; res = [n, n.length]; }
      else if (n.tagName === 'BR') { const ix = [...n.parentNode.childNodes].indexOf(n); if (left === 0) return [n.parentNode, ix]; left--; if (n.nextSibling) res = [n.parentNode, ix + 1]; else res = res || [n.parentNode, ix]; }
    }
    return res || [l, 0];
  }
  setSel(s) { if (!s) return; const r = document.createRange(), a = this.point(s[0]), b = this.point(s[1]); r.setStart(...a); r.setEnd(...b); this.select(r); }
  caret(line, o = 0) { const k = [...this.root.children].indexOf(line); this.setSel([[k, o], [k, o]]); }
  focus(end) { if (end) this.show(this.root.lastElementChild); this.root.focus({ preventScroll: !end }); if (end) { const k = this.root.children.length - 1; this.setSel([[k, 1e6], [k, 1e6]]); } else if (this.lastSel) this.setSel(this.lastSel); }
  ensure() { if (!this.range()) { if (this.lastSel) { this.root.focus(); this.setSel(this.lastSel); } else this.focus(true); } }
  picked() {
    const r = this.range(); if (!r) return []; const all = [...this.root.children]; let [a, ao] = this.pos(r.startContainer, r.startOffset), [b, bo] = this.pos(r.endContainer, r.endOffset);
    if (b > a && bo === 0) b--; return all.slice(a, b + 1);
  }
  state() {
    const p = this.picked(), l = p[0], q = c => { try { return document.queryCommandState(c); } catch { return false; } };
    return { t: l?.dataset.t || 'p', i: +l?.dataset.i || 0, bold: q('bold') && !/^h\d/.test(l?.dataset.t), italic: q('italic'), underline: q('underline'), strike: q('strikeThrough'), link: !!this.linkAt(), undo: this.at > 0 || this.dirtyHist, redo: this.at < this.hist.length - 1 };
  }

  // --- history
  record() {
    clearTimeout(this.ht); this.dirtyHist = false; const b = this.body(); if (this.hist[this.at]?.b === b) { this.hist[this.at].s = this.getSel() || this.hist[this.at].s; return; }
    this.hist.length = this.at + 1; this.hist.push({ b, s: this.getSel() }); if (this.hist.length > 150) this.hist.shift(); this.at = this.hist.length - 1;
  }
  step(d) {
    this.record(); const n = this.at + d; if (n < 0 || n >= this.hist.length) return; this.at = n; const h = this.hist[n];
    const keys = this.foldKeys(); this.root.replaceChildren(...fromBody(h.b).map(l => this.make(l))); this.setFolds(keys); this.refresh(); if (document.activeElement === this.root) this.setSel(h.s || [[0, 0], [0, 0]]); this.changed();
  }
  undo() { this.step(-1); } redo() { this.step(1); }
  edit(f) { this.record(); f(); this.refresh(); this.record(); this.changed(); this.reveal(); }
  changed() { this.cb.onInput(); this.cb.onState?.(this.state()); }
  reveal() { const r = this.range(); if (!r || document.activeElement !== this.root) return; const l = this.el(r.startContainer); l?.scrollIntoView({ block: 'nearest' }); }

  // --- typing
  before(e) {
    const t = e.inputType, r = this.range(); if (!r) return;
    const stop = () => { if (e.cancelable) { e.preventDefault(); return true; } return false; };
    if (t === 'historyUndo') { stop(); return this.undo(); } if (t === 'historyRedo') { stop(); return this.redo(); }
    if (t === 'insertParagraph') { if (this.cb.onKey?.('Enter')) { stop(); return; } if (stop()) this.edit(() => this.split()); return; }
    if (t === 'insertFromDrop') { stop(); return; }
    const many = !r.collapsed && this.el(r.startContainer) !== this.el(r.endContainer) || (!r.collapsed && r.startContainer === this.root);
    if (many && /^delete/.test(t)) { if (stop()) this.edit(() => this.removeRange()); return; }
    if (many && t === 'insertText' && e.data) { if (stop()) this.edit(() => { this.removeRange(); this.putText(e.data); }); return; }
    if (!r.collapsed) return;
    const line = this.el(r.startContainer); if (!line) return;
    const o = this.off(line, r.startContainer, r.startOffset), len = this.off(line, line, line.childNodes.length) - (/<br>$/.test(line.innerHTML) ? 1 : 0);
    if (/^delete(Content|Word|SoftLine|HardLine)Backward$/.test(t) && o === 0) {
      const T = line.dataset.t, prev = line.previousElementSibling;
      if (T === 'p' && !(+line.dataset.i) && !prev) return stop();
      if (!stop()) return; if (T === 'p' && !(+line.dataset.i) && prev.dataset.hid) { this.show(prev); return; }
      this.edit(() => {
        if (+line.dataset.i) return this.setIndent([line], -1);
        if (T !== 'p') { line.dataset.t = 'p'; delete line.dataset.on; return; }
        if (prev.contentEditable === 'false') { prev.remove(); return; }
        this.join(prev, line);
      });
    } else if (/^delete(Content|Word)Forward$/.test(t) && o >= len) {
      const next = line.nextElementSibling; if (!next) return stop(); if (!stop()) return; if (next.dataset.hid) { this.show(next); return; }
      this.edit(() => { if (next.contentEditable === 'false') next.remove(); else this.join(line, next); });
    }
  }
  join(a, b) {
    if (a.lastChild?.nodeName === 'BR') a.lastChild.remove(); const n = this.off(a, a, a.childNodes.length);
    if (!(b.childNodes.length === 1 && b.firstChild.nodeName === 'BR')) a.append(...b.childNodes); if (!a.firstChild) a.innerHTML = '<br>'; b.remove(); this.caret(a, n);
  }
  after() {
    if (!this.composing) { this.shortcut(); this.refresh(); } this.dirtyHist = true; clearTimeout(this.ht); this.ht = setTimeout(() => this.record(), 500); this.changed();
  }
  // Typing "# ", "- ", "1. ", "[] " or "> " at the start of a line formats it.
  shortcut() {
    const r = this.range(); if (!r?.collapsed || r.startContainer.nodeType !== 3) return; const line = this.el(r.startContainer), T = line?.dataset.t; if (T !== 'p' && T !== 'ul') return;
    const o = this.off(line, r.startContainer, r.startOffset); if (o < 2 || o > 4) return;
    const s = line.textContent.slice(0, o).replace(/\u00a0/g, ' '), m = /^(#{1,3}|[-*]|\[ ?\]|\[[xX]\]|1[.)]|>) $/.exec(s); if (!m) return;
    const k = m[1], t = k[0] === '#' ? 'h' + k.length : k[0] === '[' ? 'todo' : k === '>' ? 'quote' : k[0] === '1' ? 'ol' : 'ul'; if (T === 'ul' && t !== 'todo') return;
    this.record(); const d = document.createRange(); d.setStart(line, 0); d.setEnd(r.startContainer, r.startOffset); d.deleteContents(); if (!line.textContent && !line.querySelector('br')) line.innerHTML = '<br>';
    line.dataset.t = t; if (/x/i.test(k)) line.dataset.on = '1'; this.caret(line, 0);
  }
  split() {
    let r = this.range(); if (!r.collapsed) { this.removeRange(); r = this.range(); }
    const line = this.el(r.startContainer); if (!line || line.contentEditable === 'false') { const p = this.make(mk()); (line || this.root.lastElementChild).after(p); return this.caret(p); }
    delete line.dataset.fold; const T = line.dataset.t, list = LISTS.includes(T), empty = !line.textContent.trim();
    if (empty && list) { if (+line.dataset.i) return this.setIndent([line], -1); line.dataset.t = 'p'; delete line.dataset.on; return this.caret(line); }
    if (T === 'p' && /^(---|\*\*\*)$/.test(line.textContent.trim())) { const h = this.make(mk('hr')), p = this.make(mk()); line.replaceWith(h); h.after(p); return this.caret(p); }
    const o = this.off(line, r.startContainer, r.startOffset);
    const cut = document.createRange(); cut.setStart(r.startContainer, r.startOffset); cut.setEnd(line, line.childNodes.length); const tail = cut.extractContents();
    this.linkify(line);
    const n = this.make(mk(list || T === 'quote' ? T : (o === 0 ? T : 'p'), '', { i: list ? +line.dataset.i || 0 : 0 })); n.replaceChildren(tail);
    if (!n.textContent && !n.querySelector('br')) n.innerHTML = '<br>'; if (!line.textContent && !line.querySelector('br')) line.innerHTML = '<br>';
    if (o === 0 && line.dataset.on) { n.dataset.on = '1'; delete line.dataset.on; } if (o === 0 && /^h/.test(T)) line.dataset.t = 'p';
    line.after(n); this.caret(n);
  }
  linkify(line) { const h = readLine(line).h, x = autolink(h); if (x !== h) line.innerHTML = x; }
  putText(s) { const r = this.range(), n = document.createTextNode(s); r.insertNode(n); const b = n.nextSibling; if (b?.nodeName === 'BR' && !b.nextSibling) b.remove(); r.setStartAfter(n); r.collapse(true); this.select(r); }
  removeRange() {
    const r = this.range(); if (!r || r.collapsed) return; const [[a, ao], [b, bo]] = this.getSel(), ls = [...this.root.children], A = ls[a], B = ls[b];
    if (A === B && A.contentEditable !== 'false') { r.deleteContents(); if (!A.textContent && !A.querySelector('br')) A.innerHTML = '<br>'; return this.caret(A, ao); }
    const fixedA = A.contentEditable === 'false', fixedB = B.contentEditable === 'false', x = document.createRange();
    if (!fixedA) { x.setStart(...this.point([a, ao])); x.setEnd(A, A.childNodes.length); x.deleteContents(); }
    if (!fixedB) { x.setStart(B, 0); x.setEnd(...this.point([b, bo])); if (bo) x.deleteContents(); }
    ls.slice(a + 1, b).forEach(l => l.remove());
    if (fixedB && (bo > 0)) B.remove();
    if (fixedA) { if (ao === 0) A.remove(); if (B.isConnected && !fixedB) return this.caret(B, 0); const p = this.make(mk()); const at = this.root.children[a]; at ? at.before(p) : this.root.append(p); return this.caret(p); }
    if (!fixedB) { if (!A.firstChild) A.innerHTML = '<br>'; if (ao === 0 && !A.textContent && bo === 0) { } this.join(A, B); } else { if (!A.textContent) A.innerHTML = '<br>'; this.caret(A, ao); }
  }
  key(e) {
    if (['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(e.key) && !e.isComposing && this.cb.onKey?.(e.key)) { e.preventDefault(); e.stopPropagation(); return; }
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.key === 'Tab') { const p = this.picked(); if (p.some(l => LISTS.includes(l.dataset.t))) { e.preventDefault(); this.edit(() => this.setIndent(p, e.shiftKey ? -1 : 1)); } return; }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); return this.move(e.key === 'ArrowUp' ? -1 : 1); }
    if (!mod) return; const go = f => { e.preventDefault(); f(); };
    if (e.key === '.') { let l = this.picked()[0]; while (l && !l.dataset.has) l = l.previousElementSibling; if (l) go(() => this.fold(l)); return; }
    if (k === 'z') go(() => e.shiftKey ? this.redo() : this.undo()); else if (k === 'y') go(() => this.redo());
    else if (k === 'k') go(() => this.cb.onLink()); else if (e.key === 'Enter') go(() => { const t = this.picked().filter(l => l.dataset.t === 'todo'); if (t.length) this.edit(() => this.tick(t)); });
    else if (e.shiftKey && e.code === 'Digit7') go(() => this.type('ol')); else if (e.shiftKey && e.code === 'Digit8') go(() => this.type('ul')); else if (e.shiftKey && e.code === 'Digit9') go(() => this.type('todo'));
  }

  // --- formatting
  type(t) {
    this.ensure(); this.edit(() => {
      let p = this.picked().filter(l => l.contentEditable !== 'false'); if (p.length > 1) { const full = p.filter(l => l.textContent.trim()); if (full.length) p = full; }
      const all = p.every(l => l.dataset.t === t), s = this.getSel(); p.forEach(l => { l.dataset.t = all ? 'p' : t; if (l.dataset.t !== 'todo') delete l.dataset.on; if (!LISTS.includes(l.dataset.t)) delete l.dataset.i; }); this.setSel(s);
    });
  }
  inline(cmd) { this.ensure(); this.record(); document.execCommand('styleWithCSS', false, false); document.execCommand(cmd); this.refresh(); if (!this.range()?.collapsed) this.record(); this.changed(); }
  setIndent(p, d) { p.filter(l => LISTS.includes(l.dataset.t) || d < 0).forEach(l => { const i = Math.max(0, Math.min(6, (+l.dataset.i || 0) + d)); if (i) l.dataset.i = i; else delete l.dataset.i; }); }
  indent(d) { this.ensure(); this.edit(() => this.setIndent(this.picked(), d)); }
  move(d) {
    const p0 = this.picked(); if (!p0.length) return; const s = this.getSel(), p = [...p0.slice(0, -1), ...this.block(p0[p0.length - 1])]; let n = d < 0 ? p[0].previousElementSibling : p[p.length - 1].nextElementSibling; if (!n) return;
    while (n.dataset.hid) n = n.previousElementSibling; const b = this.block(n); this.edit(() => { d < 0 ? p[p.length - 1].after(...b) : p[0].before(...b); this.setSel(s.map(([k, o]) => [k + d * b.length, o])); });
  }
  linkAt() { const r = this.range(); let n = r?.startContainer; while (n && n !== this.root) { if (n.tagName === 'A') return n; n = n.parentNode; } return null; }
  setLink(a, url, text) {
    this.edit(() => {
      if (a) { if (!url) a.replaceWith(...a.childNodes); else { a.setAttribute('href', url); if (text) a.textContent = text; } return; }
      this.ensure(); if (!url) return; const r = this.range(), n = document.createElement('a'); n.setAttribute('href', url);
      if (r.collapsed || this.el(r.startContainer) !== this.el(r.endContainer)) { r.collapse(false); n.textContent = text || url; r.insertNode(n); } else { n.append(r.extractContents()); n.querySelectorAll('a').forEach(x => x.replaceWith(...x.childNodes)); if (text && text !== n.textContent) n.textContent = text; r.insertNode(n); }
      const b = n.nextSibling; if (b?.nodeName === 'BR' && !b.nextSibling) b.remove(); if (!n.nextSibling) n.after(' '); const c = document.createRange(); c.setStart(n.nextSibling, n.nextSibling.nodeType === 3 ? Math.min(1, n.nextSibling.length) : 0); c.collapse(true); this.select(c);
    });
  }

  // --- tick boxes
  gutter(e) { const l = e.target.closest?.('.ln'); if (!l || l.dataset.t !== 'todo') return null; const x = l.getBoundingClientRect().left + parseFloat(getComputedStyle(l).paddingLeft); return e.clientX < x && e.clientX > x - 44 ? l : null; }
  click(e) {
    const fh = this.foldAt(e); if (fh) { e.preventDefault(); return this.fold(fh); }
    const g = this.gutter(e); if (g) { e.preventDefault(); return this.edit(() => this.tick([g])); }
    const im = e.target.closest?.('[data-t=img]'); if (im) { if (this.dragged) { this.dragged = false; return; } if (e.target.closest('.popt') || !e.target.closest('.pic')) return e.target.closest('.popt') ? this.cb.onImage?.(im, true) : null; return this.pickPic(im); }
    const a = e.target.closest?.('a'); if (a) { e.preventDefault(); if ((e.ctrlKey || e.metaKey) && !a.getAttribute('href').startsWith('note:')) open(a.getAttribute('href'), '_blank', 'noopener'); else this.cb.onLink(a); }
  }
  // --- pictures: tap to select, drag a corner to resize
  pickPic(d) { this.pic?.classList.remove('on'); this.pic = d; if (d) { this.root.blur(); d.classList.add('on'); d.querySelector('.psize').textContent = pct(d.dataset.w) + '%'; } }
  setPic(d, n) { const w = toW(n); d.dataset.w = w; const s = d.querySelector('.pic'); if (s) { s.style.width = pct(w) + '%'; d.querySelector('.psize').textContent = pct(w) + '%'; } }
  resizePic(d, n) { this.edit(() => this.setPic(d, n)); }
  removePic(d) { this.pickPic(null); this.edit(() => d.remove()); }
  grab(e) {
    const h = e.target.closest?.('.hd'); if (!h) return; e.preventDefault(); const d = h.closest('.ln'), s = d.querySelector('.pic'), full = d.clientWidth, w0 = s.offsetWidth, r = s.offsetHeight / w0, x0 = e.clientX, y0 = e.clientY, sx = h.dataset.h[1] === 'e' ? 1 : -1, sy = h.dataset.h[0] === 's' ? 1 : -1, was = d.dataset.w; let n = pct(was);
    h.setPointerCapture(e.pointerId); d.classList.add('sizing'); this.record();
    const mv = m => { const a = (m.clientX - x0) * sx, b = (m.clientY - y0) * sy / r, w = w0 + (Math.abs(a) > Math.abs(b) ? a : b); n = Math.min(100, Math.max(10, 6400 / full, w / full * 100)); for (const k of [25, 50, 75, 100]) if (Math.abs(n - k) < 1.6) n = k; this.setPic(d, n); };
    const end = c => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', stop); d.classList.remove('sizing'); this.dragged = true; setTimeout(() => { this.dragged = false; }, 60); if (c) this.setPic(d, pct(was)); this.refresh(); this.record(); this.changed(); }, up = () => end(false), stop = () => end(true);
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', stop);
  }
  // The run of tick boxes around a line, and a line together with its indented children
  run(l) { const r = [l]; let p = l; while ((p = p.previousElementSibling)?.dataset.t === 'todo') r.unshift(p); p = l; while ((p = p.nextElementSibling)?.dataset.t === 'todo') r.push(p); return r; }
  tick(ls) {
    const on = !ls.every(l => l.dataset.on); const s = this.getSel();
    for (const l of ls) { if (on) l.dataset.on = '1'; else delete l.dataset.on; if (this.sink) this.sinkRun(l); }
    if (!this.sink && s) this.setSel(s);
  }
  sinkRun(l) {
    const run = this.run(l), groups = []; for (const x of run) { const i = +x.dataset.i || 0; if (!groups.length || i <= groups[0].i) groups.push({ i, ls: [x] }); else groups[groups.length - 1].ls.push(x); }
    const after = run[run.length - 1].nextElementSibling; [...groups.filter(g => !g.ls[0].dataset.on), ...groups.filter(g => g.ls[0].dataset.on)].forEach(g => g.ls.forEach(x => this.root.insertBefore(x, after)));
  }
  todos(f) { this.edit(() => { const t = [...this.root.children].filter(l => l.dataset.t === 'todo'); f(t); }); }
  untickAll() { this.todos(t => t.forEach(l => delete l.dataset.on)); }
  removeTicked() { this.todos(t => t.forEach(l => { if (l.dataset.on) l.remove(); })); }
  sinkAll() { this.todos(t => { const seen = new Set(); t.forEach(l => { if (!seen.has(l)) { this.run(l).forEach(x => seen.add(x)); this.sinkRun(l); } }); }); }

  // --- clipboard: whole lists copy with their boxes
  cut2lines() {
    const r = this.range(); if (!r || r.collapsed) return null; const s = this.getSel(), all = [...this.root.children]; let [a, ao] = s[0], [b, bo] = s[1]; if (b > a && bo === 0) { b--; bo = 1e6; }
    return all.slice(a, b + 1).map((d, k, arr) => {
      if (d.contentEditable === 'false') return readLine(d); const len = this.off(d, d, d.childNodes.length), full = readLine(d), f0 = k === 0 ? ao : 0, f1 = k === arr.length - 1 ? bo : 1e6;
      if (f0 === 0 && f1 >= len) return full; const x = document.createRange(); x.setStart(...this.point([a + k, f0])); x.setEnd(...this.point([a + k, Math.min(f1, len)])); const c = document.createElement('div'); c.dataset.t = f0 === 0 && arr.length > 1 ? full.t : 'p'; if (f0 === 0 && arr.length > 1) { if (full.i) c.dataset.i = full.i; if (full.on) c.dataset.on = '1'; } c.append(x.cloneContents()); return readLine(c);
    });
  }
  copy(e) {
    const l = this.cut2lines(); if (!l || !e.clipboardData) return false; e.preventDefault();
    e.clipboardData.setData('text/plain', l.length === 1 ? lineText(l[0]) : toText(l)); e.clipboardData.setData('text/html', toHtml(l)); return true;
  }
  paste(e) {
    e.preventDefault(); const c = e.clipboardData, files = [...c.files].filter(f => f.type.startsWith('image/')), html = c.getData('text/html'), text = c.getData('text/plain');
    if (files.length && !text) return this.cb.onFiles(files);
    let ls = html ? fromHtml(html) : fromText(text); if (html && !/data-tuck/.test(html) && (/[☐☑]|\[[ x]\]/.test(text) || !ls.length)) ls = fromText(text);
    if (ls.length) this.edit(() => this.insert(ls));
  }
  insert(ls) {
    this.ensure(); this.removeRange(); let line = this.el(this.range().startContainer) || this.root.lastElementChild; delete line.dataset.fold; const T = line.dataset.t;
    while (ls.length > 1 && ls[ls.length - 1].t === 'p' && !ls[ls.length - 1].h) ls.pop();
    // Plain lines dropped into a list become items of that list.
    if (LISTS.includes(T) && ls.every(l => l.t === 'p')) { ls = ls.filter(l => l.h); if (ls.length > 1 || !line.textContent) ls = ls.map(l => ({ ...l, t: T, i: +line.dataset.i || 0 })); }
    if (!ls.length) return;
    if (ls.length === 1 && ls[0].t !== 'img' && ls[0].t !== 'hr' && line.textContent && line.contentEditable !== 'false') {
      const r = this.range(), t = document.createElement('template'); t.innerHTML = ls[0].h; const last = t.content.lastChild; r.insertNode(t.content); if (last) { r.setStartAfter(last); r.collapse(true); this.select(r); } return;
    }
    const els = ls.map(l => this.make(l)); let tail = null;
    if (line.contentEditable === 'false') line.after(...els);
    else if (!line.textContent) line.replaceWith(...els);
    else {
      const r = this.range(), x = document.createRange(); x.setStart(r.startContainer, r.startOffset); x.setEnd(line, line.childNodes.length); const f = x.extractContents(); if (!line.firstChild) line.innerHTML = '<br>';
      if (f.textContent) { tail = this.make(mk(T, '', { i: +line.dataset.i || 0 })); tail.replaceChildren(f); }
      const at0 = !line.textContent; line.after(...els, ...(tail ? [tail] : [])); if (at0) line.remove();
    }
    let l = els[els.length - 1]; if (l.contentEditable === 'false') { let n = l.nextElementSibling; if (!n) { n = this.make(mk()); l.after(n); } this.caret(n, 0); } else this.caret(l, 1e6);
  }
  // Paint search matches without touching the text.
  find(q) {
    this.hits = []; if (!CSS.highlights) return 0; CSS.highlights.delete('find'); CSS.highlights.delete('find-on'); const words = q.toLowerCase().trim(); if (!words) return 0;
    const w = document.createTreeWalker(this.root, 4); let n; const list = words.includes(' ') && !this.root.textContent.toLowerCase().includes(words) ? words.split(/\s+/) : [words];
    while ((n = w.nextNode())) { const s = n.data.toLowerCase(); for (const t of list) { let i = -1; while ((i = s.indexOf(t, i + 1)) >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + t.length); this.hits.push(r); } } }
    this.hits.sort((a, b) => a.compareBoundaryPoints(0, b)); if (this.hits.length) CSS.highlights.set('find', new Highlight(...this.hits)); return this.hits.length;
  }
  showHit(k) { const r = this.hits?.[k]; if (!r) return; this.show(this.el(r.startContainer)); CSS.highlights.set('find-on', new Highlight(r)); (r.startContainer.parentElement).scrollIntoView({ block: 'center' }); }
}
