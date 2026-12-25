// Just enough ZIP to read Google Takeout and Word files, and to write exports.
import { utf8, fromUtf8 } from './util.js';
export async function unzip(blob) {
  const b = new Uint8Array(await blob.arrayBuffer()), v = new DataView(b.buffer); let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This zip file could not be read. It may be incomplete.');
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const out = [];
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break; const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), name = fromUtf8(b.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl; if (name.endsWith('/')) continue;
    out.push({ name, async data() { const s = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = b.subarray(s, s + cs); if (m === 0) return raw; if (m !== 8) throw new Error('Unsupported compression in ' + name); return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }, async text() { return fromUtf8(await this.data()); } });
  }
  return out;
}
const T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = u => { let c = ~0; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(files) {
  const parts = [], dir = []; let off = 0, dl = 0; const d = new Date(), dt = (d.getHours() << 11) | (d.getMinutes() << 5), dd = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const n = utf8(f.name), u = typeof f.data === 'string' ? utf8(f.data) : f.data, c = crc(u), h = new DataView(new ArrayBuffer(30)), g = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, c, true); h.setUint32(18, u.length, true); h.setUint32(22, u.length, true); h.setUint16(26, n.length, true);
    g.setUint32(0, 0x02014b50, true); g.setUint16(4, 20, true); g.setUint16(6, 20, true); g.setUint16(8, 0x800, true); g.setUint16(12, dt, true); g.setUint16(14, dd, true); g.setUint32(16, c, true); g.setUint32(20, u.length, true); g.setUint32(24, u.length, true); g.setUint16(28, n.length, true); g.setUint32(42, off, true);
    parts.push(h.buffer, n, u); dir.push(g.buffer, n); off += 30 + n.length + u.length; dl += 46 + n.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dl, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
}
