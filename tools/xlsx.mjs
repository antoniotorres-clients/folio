// A minimal reader for the first sheet of an .xlsx workbook (Deutsche Börse's ETF list), with no dependency: the
// workbook is a zip read through its central directory and node:zlib, the sheet and its shared strings are read with
// regular expressions. Enough for a plain table of text and numbers; not a general xlsx parser.
import { inflateRawSync } from 'node:zlib';

// The files of a zip: { name: Buffer }.
export function unzip(buf) {
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('não é um ficheiro zip (xlsx)');
  const n = buf.readUInt16LE(e + 10), out = {};
  let p = buf.readUInt32LE(e + 16);
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('diretório do zip ilegível');
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), data = buf.subarray(start, start + size);
    if (method === 0) out[name] = Buffer.from(data);
    else if (method === 8) out[name] = inflateRawSync(data);
    p += 46 + nl + xl + cl;
  }
  return out;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const text = (s) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, h, w) => (d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : ENT[w] ?? m));
const runs = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => text(m[1])).join('');
const col = (ref) => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

// The rows of the first sheet, as arrays of strings indexed by column (A = 0); empty cells are ''.
export function rows(buf) {
  const f = unzip(buf);
  const sheet = Object.keys(f).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  if (!sheet) throw new Error('o livro não tem folhas');
  const ss = f['xl/sharedStrings.xml'] ? [...f['xl/sharedStrings.xml'].toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => runs(m[1])) : [];
  const out = [];
  for (const r of f[sheet].toString('utf8').matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = (c[1].match(/\br="([A-Z]+\d+)"/) || [])[1], type = (c[1].match(/\bt="(\w+)"/) || [])[1], body = c[2] || '';
      if (!ref) continue;
      const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      row[col(ref)] = type === 's' ? ss[Number(v)] ?? '' : type === 'inlineStr' ? runs(body) : v !== undefined ? text(v) : '';
    }
    out.push(Array.from(row, (x) => x ?? ''));
  }
  return out;
}
