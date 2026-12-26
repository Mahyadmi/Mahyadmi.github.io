// Reads Outlook .msg files. A .msg is a tiny file system in one file (Microsoft calls it
// a compound file): a table of sectors, a list of folders and streams, and the data.
// Outlook stores each part of the message in a stream named after its property number,
// for example __substg1.0_0037001F is property 0037 (subject) as Unicode text.
import { decodeCharset, parseHeaders } from './mime.js';

const SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const END = 0xfffffffa; // values from here up mean "no more sectors"

export const isMsg = (bytes) => SIGNATURE.every((b, i) => bytes[i] === b);

function openCompoundFile(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at) => view.getUint16(at, true);
  const u32 = (at) => view.getUint32(at, true);
  const sectorSize = 1 << u16(30);
  const miniSize = 1 << u16(32);
  const miniLimit = u32(56);
  const offset = (sector) => (sector + 1) * sectorSize;
  const perSector = sectorSize / 4;
  if (sectorSize !== 512 && sectorSize !== 4096) throw new Error('Unexpected sector size');

  // The first 109 table locations are in the header. Large files list more elsewhere.
  const tables = [];
  for (let i = 0; i < 109; i++) tables.push(u32(76 + i * 4));
  const seen = new Set();
  for (let s = u32(68); s < END && !seen.has(s);) {
    seen.add(s);
    for (let i = 0; i < perSector - 1; i++) tables.push(u32(offset(s) + i * 4));
    s = u32(offset(s) + sectorSize - 4);
  }
  const next = [];
  for (const t of tables) {
    if (t >= END) continue;
    for (let i = 0; i < perSector; i++) next.push(u32(offset(t) + i * 4));
  }

  const chain = (first, table) => {
    const list = [];
    // A damaged file can loop for ever, so stop once every sector has been used.
    for (let s = first; s < END && list.length <= table.length; s = table[s] ?? END) list.push(s);
    return list;
  };
  const join = (sectors, from, size, locate) => {
    const out = new Uint8Array(sectors.length * size);
    sectors.forEach((s, i) => out.set(from.subarray(locate(s), locate(s) + size), i * size));
    return out;
  };
  const read = (first) => join(chain(first, next), bytes, sectorSize, offset);

  const folder = read(u32(48));
  const fv = new DataView(folder.buffer);
  const entries = [];
  for (let at = 0; at + 128 <= folder.length; at += 128) {
    const length = Math.min(64, fv.getUint16(at + 64, true));
    entries.push({
      name: length > 2 ? new TextDecoder('utf-16le').decode(folder.subarray(at, at + length - 2)) : '',
      kind: folder[at + 66],
      left: fv.getUint32(at + 68, true), right: fv.getUint32(at + 72, true), child: fv.getUint32(at + 76, true),
      first: fv.getUint32(at + 116, true), size: fv.getUint32(at + 120, true),
    });
  }
  const mini = entries[0] && entries[0].first < END ? read(entries[0].first) : new Uint8Array();
  const miniRaw = u32(60) < END ? read(u32(60)) : new Uint8Array();
  const miniNext = Array.from(new Uint32Array(miniRaw.buffer, 0, miniRaw.length >> 2));

  const contents = (entry) => {
    const data = entry.size < miniLimit
      ? join(chain(entry.first, miniNext), mini, miniSize, (s) => s * miniSize)
      : read(entry.first);
    return data.subarray(0, entry.size);
  };
  const children = (entry) => {
    const out = [];
    const visited = new Set();
    const stack = [entry.child];
    while (stack.length) {
      const id = stack.pop();
      if (id >= entries.length || visited.has(id)) continue;
      visited.add(id);
      out.push(entries[id]);
      stack.push(entries[id].left, entries[id].right);
    }
    return out;
  };
  return { root: entries[0], children, contents };
}

// Reads the properties of one folder: the message itself, or one attachment.
function properties(file, entry) {
  const streams = new Map();
  for (const c of file.children(entry)) {
    const m = /^__substg1\.0_([0-9a-f]{4})([0-9a-f]{4})$/i.exec(c.name);
    if (m && c.kind === 2) streams.set(m[1].toLowerCase(), { type: m[2].toLowerCase(), entry: c });
  }
  return {
    bytes: (id) => (streams.has(id) ? file.contents(streams.get(id).entry) : null),
    text(id) {
      const s = streams.get(id);
      if (!s) return '';
      const raw = file.contents(s.entry);
      return (s.type === '001f' ? new TextDecoder('utf-16le').decode(raw) : decodeCharset(raw, s.type === '001e' ? 'windows-1252' : 'utf-8')).replace(/\0+$/, '');
    },
  };
}

// Outlook often keeps the body only as compressed RTF (the LZFu format, MS-OXRTFCP).
const RTF_START = '{\\rtf1\\ansi\\mac\\deff0\\deftab720{\\fonttbl;}{\\f0\\fnil \\froman \\fswiss \\fmodern \\fscript \\fdecor MS Sans SerifSymbolArialTimes New RomanCourier{\\colortbl\\red0\\green0\\blue0\r\n\\par \\pard\\plain\\f0\\fs20\\b\\i\\u\\tab\\tx';
export function unpackRtf(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = Math.min(view.getUint32(4, true), 32 * 1024 * 1024);
  if (view.getUint32(8, true) !== 0x75465a4c) return bytes.subarray(16, 16 + size);
  const memory = new Uint8Array(4096);
  let write = RTF_START.length;
  for (let i = 0; i < write; i++) memory[i] = RTF_START.charCodeAt(i);
  const out = new Uint8Array(size);
  let n = 0;
  const put = (b) => { out[n++] = b; memory[write] = b; write = (write + 1) % 4096; };
  for (let at = 16; at < bytes.length && n < size;) {
    const flags = bytes[at++];
    for (let bit = 0; bit < 8 && at < bytes.length && n < size; bit++) {
      if (!(flags & (1 << bit))) { put(bytes[at++]); continue; }
      const pair = (bytes[at] << 8) | bytes[at + 1];
      at += 2;
      const from = pair >> 4;
      if (from === write) return out.subarray(0, n);
      for (let i = 0; i < (pair & 15) + 2 && n < size; i++) put(memory[(from + i) % 4096]);
    }
  }
  return out.subarray(0, n);
}

// When an HTML email is stored as RTF, the original tags sit inside \htmltag groups and
// anything Outlook added for its own display is switched off with \htmlrtf.
export function rtfToBody(bytes) {
  let rtf = '';
  for (let i = 0; i < bytes.length; i += 8192) rtf += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  const isHtml = /\\fromhtml1/.test(rtf.slice(0, 2000));
  const charset = `windows-${/\\ansicpg(\d+)/.exec(rtf)?.[1] ?? '1252'}`;
  const out = [];
  let pending = [];
  const flush = () => { if (pending.length) { out.push(decodeCharset(new Uint8Array(pending), charset)); pending = []; } };
  let state = { skip: false, tag: false, off: false, uc: 1 };
  const stack = [];
  let ignore = 0;
  const add = (s) => { if ((!state.skip || state.tag) && !state.off) { flush(); out.push(s); } };
  const token = /\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi;
  for (const m of rtf.matchAll(token)) {
    const [, word, value, hex, symbol, brace, plain] = m;
    if (brace === '{') { stack.push({ ...state }); continue; }
    if (brace === '}') { state = stack.pop() ?? state; continue; }
    if (hex) { if (ignore) ignore--; else if ((!state.skip || state.tag) && !state.off) pending.push(parseInt(hex, 16)); continue; }
    if (symbol) {
      if (symbol === '*') state.skip = true;
      else if ('\\{}'.includes(symbol)) add(symbol);
      else if (symbol === '~') add('\u00a0');
      continue;
    }
    if (plain) { const s = plain.slice(ignore); ignore = Math.max(0, ignore - plain.length); if (s) add(s); continue; }
    if (!word) continue;
    if (word === 'htmltag' || word === 'mhtmltag') { state.tag = word === 'htmltag'; state.skip = true; }
    else if (word === 'htmlrtf') state.off = value !== '0';
    else if (/^(fonttbl|colortbl|stylesheet|info|pict|object|themedata|generator)$/.test(word)) state.skip = true;
    else if (word === 'uc') state.uc = Number(value);
    else if (word === 'u') { add(String.fromCharCode(Number(value) & 0xffff)); ignore = state.uc; }
    else if (word === 'par' || word === 'line') add('\n');
    else if (word === 'tab') add('\t');
  }
  flush();
  return isHtml ? { html: out.join(''), text: '' } : { html: '', text: out.join('') };
}

export function parseMsg(bytes) {
  const file = openCompoundFile(bytes);
  const main = properties(file, file.root);

  // Real headers are there when the email came from outside. Otherwise rebuild the basics.
  const headers = parseHeaders(main.text('007d'));
  const have = (key) => headers.some((h) => h.key === key);
  const add = (name, value) => { if (value && !have(name.toLowerCase())) headers.push({ name, key: name.toLowerCase(), value }); };
  const address = [main.text('5d01'), main.text('0c1f'), main.text('0065')].find((a) => a.includes('@')) ?? '';
  add('From', address ? `${main.text('0c1a')} <${address}>` : main.text('0c1a'));
  add('To', main.text('0e04'));
  add('Subject', main.text('0037'));

  const out = { headers, text: main.text('1000'), html: '', attachments: [] };
  const html = main.bytes('1013');
  if (html) out.html = main.text('1013');
  if (html && !out.html.includes('<')) out.html = decodeCharset(html, 'utf-8');
  const rtf = main.bytes('1009');
  if (!out.html && rtf?.length > 16) {
    const body = rtfToBody(unpackRtf(rtf));
    out.html = body.html;
    out.text ||= body.text;
  }

  for (const entry of file.children(file.root)) {
    if (!/^__attach_version1\.0_/i.test(entry.name)) continue;
    const a = properties(file, entry);
    const data = a.bytes('3701') ?? new Uint8Array();
    out.attachments.push({
      name: a.text('3707') || a.text('3704') || a.text('3001') || '(no name)',
      type: a.text('370e') || 'application/octet-stream',
      bytes: data,
      size: data.length,
      inline: Boolean(a.text('3712')) && /^image\//.test(a.text('370e')),
    });
  }
  return out;
}
