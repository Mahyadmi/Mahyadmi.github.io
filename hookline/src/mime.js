// Turns the raw bytes of an email into headers, text, HTML and attachments.
// Emails are parsed as Latin-1 first, because that keeps every byte intact
// until we know which character set each part really uses.

const latin1 = new TextDecoder('latin1');

export function toBytes(input) {
  if (typeof input === 'string') return new TextEncoder().encode(input);
  return input instanceof Uint8Array ? input : new Uint8Array(input);
}

// Latin-1 in browsers is really windows-1252, which changes bytes 0x80-0x9F,
// so binary data is converted by hand instead.
function binaryString(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  }
  return out;
}

function binaryBytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 255;
  return out;
}

export function decodeCharset(bytes, charset = 'utf-8') {
  const name = charset.trim().toLowerCase() || 'utf-8';
  try {
    // Many emails say us-ascii but contain UTF-8.
    return new TextDecoder(name === 'us-ascii' ? 'utf-8' : name).decode(bytes);
  } catch {
    return latin1.decode(bytes);
  }
}

export function decodeBase64(str) {
  let clean = str.replace(/[^A-Za-z0-9+/]/g, '');
  if (clean.length % 4 === 1) clean = clean.slice(0, -1);
  return binaryBytes(atob(clean));
}

export function decodeQuotedPrintable(str) {
  return binaryBytes(
    str
      .replace(/[ \t]+$/gm, '')
      .replace(/=\r?\n/g, '')
      .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))),
  );
}

// Headers can hide text like =?UTF-8?B?UGF5UGFs?= (this one says "PayPal").
export function decodeWords(value) {
  const joined = value.replace(/(\?=)\s+(=\?)/g, '$1$2');
  const decoded = joined.replace(
    /=\?([^?\s]+)\?([bqBQ])\?([^?]*)\?=/g,
    (_, charset, kind, text) => {
      const bytes = kind.toLowerCase() === 'b'
        ? decodeBase64(text)
        : decodeQuotedPrintable(text.replace(/_/g, ' ').replace(/ $/, '=20'));
      return decodeCharset(bytes, charset.split('*')[0]);
    },
  );
  // Raw UTF-8 in a header is still in one-character-per-byte form here.
  if (decoded === value && /[\x80-\xff]/.test(value) && !/[^\0-\xff]/.test(value)) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(binaryBytes(value)); } catch { return value; }
  }
  return decoded;
}

function splitHead(raw) {
  const gap = /\r?\n\r?\n/.exec(raw);
  if (/^\r?\n/.test(raw)) return ['', raw.replace(/^\r?\n/, '')];
  return gap ? [raw.slice(0, gap.index), raw.slice(gap.index + gap[0].length)] : [raw, ''];
}

export function parseHeaders(head) {
  const headers = [];
  for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const match = /^([!-9;-~]+)\s*:\s*(.*)$/.exec(line);
    if (match) headers.push({ name: match[1], key: match[1].toLowerCase(), value: match[2].trim() });
  }
  return headers;
}

function parameter(value, name) {
  const plain = new RegExp(`(?:^|;)\\s*${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'i').exec(value);
  if (plain) return decodeWords(plain[1] ?? plain[2]);
  // RFC 2231: filename*=UTF-8''invoice%20june.pdf, sometimes in numbered pieces.
  const pieces = [...value.matchAll(new RegExp(`${name}\\*(\\d*)\\*?\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'gi'))];
  if (!pieces.length) return '';
  const joined = pieces
    .sort((a, b) => Number(a[1] || 0) - Number(b[1] || 0))
    .map((p) => p[2] ?? p[3])
    .join('')
    .replace(/^[\w-]*'[\w-]*'/, '');
  try { return decodeURIComponent(joined); } catch { return joined; }
}

function walk(raw, out, depth) {
  const [head, body] = splitHead(raw);
  const headers = parseHeaders(head);
  const get = (key) => headers.find((h) => h.key === key)?.value ?? '';
  const type = (get('content-type') || 'text/plain').split(';')[0].trim().toLowerCase();
  const boundary = parameter(get('content-type'), 'boundary');

  if (type.startsWith('multipart/') && boundary && depth < 12) {
    const marker = `--${boundary}`;
    const chunks = `\n${body}`.split(`\n${marker}`).slice(1);
    for (const chunk of chunks) {
      if (chunk.startsWith('--')) break;
      walk(chunk.replace(/^[ \t]*\r?\n/, '').replace(/\r$/, ''), out, depth + 1);
    }
    return headers;
  }

  const encoding = get('content-transfer-encoding').toLowerCase();
  const bytes = encoding.includes('base64') ? decodeBase64(body)
    : encoding.includes('quoted') ? decodeQuotedPrintable(body)
      : binaryBytes(body);

  const disposition = get('content-disposition');
  const name = parameter(disposition, 'filename') || parameter(get('content-type'), 'name');
  const isBody = /^text\/(plain|html)$/.test(type) && !/^attachment/i.test(disposition) && !name;

  if (isBody) {
    const text = decodeCharset(bytes, parameter(get('content-type'), 'charset') || 'utf-8');
    if (type === 'text/html') out.html += text;
    else out.text += text;
  } else {
    const inline = Boolean(get('content-id')) && type.startsWith('image/');
    out.attachments.push({ name: name || '(no name)', type, bytes, size: bytes.length, inline });
  }
  return headers;
}

export function parseEmail(input) {
  const out = { text: '', html: '', attachments: [] };
  const raw = binaryString(toBytes(input)).replace(/^\s+/, '').replace(/^From [^\n]*\n/, '');
  const headers = walk(raw, out, 0);
  return { headers, ...out };
}

export function header(email, name) {
  const found = email.headers.find((h) => h.key === name.toLowerCase());
  return found ? decodeWords(found.value) : '';
}

export function headerAll(email, name) {
  return email.headers.filter((h) => h.key === name.toLowerCase()).map((h) => decodeWords(h.value));
}

// "Royal Mail <parcels@example.com>" -> { name, address, domain }
export function parseAddress(value) {
  const angled = /<([^<>]*)>\s*$/.exec(value) ?? /<([^<>\s]+@[^<>\s]+)>/.exec(value);
  const address = (angled ? angled[1] : /[^\s"'<>(),;:]+@[^\s"'<>(),;:]+/.exec(value)?.[0] ?? '').trim().toLowerCase();
  const name = angled ? value.slice(0, angled.index).trim().replace(/^"|"$/g, '').replace(/\\(.)/g, '$1').trim() : '';
  return { name, address, domain: address.includes('@') ? address.split('@').pop().replace(/[>.\s]+$/, '') : '' };
}
