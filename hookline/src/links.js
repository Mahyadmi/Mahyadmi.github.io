// Finds every link in an email, along with the words the reader would click.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', pound: '£', euro: '€', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·', zwnj: '\u200c', zwj: '\u200d', shy: '\u00ad' };

export function unescapeHtml(s) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);?/gi, (whole, code) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole;
    const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  });
}

// Cuts everything between two markers. Written as a loop, not a regular expression,
// because a hostile email with thousands of unclosed tags made the regex version hang.
function cut(html, open, close) {
  const lower = html.toLowerCase();
  let out = '';
  let at = 0;
  for (;;) {
    const start = lower.indexOf(open, at);
    const end = start < 0 ? -1 : lower.indexOf(close, start + open.length);
    if (end < 0) return out + html.slice(at);
    out += `${html.slice(at, start)} `;
    at = end + close.length;
  }
}
const withoutComments = (html) => cut(html, '<!--', '-->');

export function htmlToText(html) {
  const shown = ['script', 'style', 'title'].reduce((h, tag) => cut(h, `<${tag}`, `</${tag}>`), withoutComments(html));
  return unescapeHtml(
    shown
      .replace(/<br\s*\/?>|<\/(p|div|tr|h[1-6]|li|table)\s*>/gi, '\n')
      .replace(/<[^<>]*>/g, ' '),
  ).replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const attribute = (tag, name) => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? unescapeHtml(m[1] ?? m[2] ?? m[3]).trim() : '';
};

// Domains with non-English letters travel as "xn--..." (punycode). This is RFC 3492 decoding.
export function decodePunycode(host) {
  return host.split('.').map((label) => {
    if (!label.startsWith('xn--')) return label;
    const input = label.slice(4);
    const cut = input.lastIndexOf('-');
    const out = cut > 0 ? [...input.slice(0, cut)] : [];
    let n = 128; let i = 0; let bias = 72;
    for (let at = cut > 0 ? cut + 1 : 0; at < input.length;) {
      const start = i;
      for (let w = 1, k = 36; ; k += 36) {
        const c = input.charCodeAt(at++);
        const digit = c >= 48 && c <= 57 ? c - 22 : c >= 97 && c <= 122 ? c - 97 : NaN;
        if (Number.isNaN(digit)) return label;
        i += digit * w;
        const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
        if (digit < t) break;
        w *= 36 - t;
      }
      const size = out.length + 1;
      let delta = start === 0 ? Math.floor(i / 700) : (i - start) >> 1;
      delta += Math.floor(delta / size);
      let k = 0;
      for (; delta > 455; k += 36) delta = Math.floor(delta / 35);
      bias = k + Math.floor((36 * delta) / (delta + 38));
      n += Math.floor(i / size);
      i %= size;
      if (n > 0x10ffff) return label;
      out.splice(i++, 0, String.fromCodePoint(n));
    }
    return out.join('');
  }).join('.');
}

// Microsoft and others rewrite links for scanning. Read the real one inside.
export function unwrapLink(href) {
  try {
    const url = new URL(href);
    if (url.hostname.endsWith('safelinks.protection.outlook.com')) return url.searchParams.get('url') || href;
    if (/^urldefense\.(com|us)$/.test(url.hostname)) {
      const v3 = /\/v3\/__(.+?)__;/.exec(href);
      if (v3) return v3[1].replace(/^(https?:\/)([^/])/, '$1/$2');
    }
  } catch { /* not a full address */ }
  return href;
}

export function readLink(href) {
  const real = unwrapLink(href.replace(/[\s\u200b-\u200d]+/g, ''));
  try {
    const url = new URL(real);
    return { href: real, scheme: url.protocol.replace(':', ''), host: decodePunycode(url.hostname), rawHost: url.hostname, url };
  } catch {
    return { href: real, scheme: '', host: '', rawHost: '', url: null };
  }
}

export function findLinks(email) {
  const links = [];
  const seen = new Set();
  const add = (href, text, kind) => {
    if (!href || href.startsWith('#') || /^(mailto|tel|cid|sms):/i.test(href)) return;
    const link = { ...readLink(href), text: text.trim(), kind };
    if (!link.scheme) return;
    const key = `${link.href}|${link.text}`;
    if (!seen.has(key)) { seen.add(key); links.push(link); }
  };
  const html = withoutComments(email.html);
  for (const m of html.matchAll(/<a\s([^<>]*)>/gi)) {
    const rest = html.slice(m.index + m[0].length, m.index + m[0].length + 5000);
    add(attribute(m[1], 'href'), htmlToText(rest.split(/<\/a\s*>|<a\s/i, 1)[0]), 'link');
  }
  for (const m of html.matchAll(/<area\s([^<>]*)>/gi)) add(attribute(m[1], 'href'), '', 'image map');
  for (const m of html.matchAll(/<form\s([^<>]*)>/gi)) add(attribute(m[1], 'action'), '', 'form');
  for (const m of email.text.matchAll(/\bhttps?:\/\/[^\s<>"'\])]+/gi)) {
    const href = m[0].replace(/[.,;:!?]+$/, '');
    if (!links.some((l) => l.href === readLink(href).href)) add(href, href, 'link');
  }
  return links;
}

// If the clickable words are themselves a web address, which site do they claim?
export function claimedHost(text) {
  const m = /^(?:https?:\/\/)?((?:[\p{L}\d-]+\.)+[a-z]{2,})(?:[/?#]\S*)?$/iu.exec(text.trim());
  return m ? m[1].toLowerCase() : '';
}
