import { header, headerAll, parseAddress, parseEmail, toBytes } from './mime.js';
import { isMsg, parseMsg } from './msg.js';
import { plainWords } from './disguise.js';
import { FREEMAIL, brandOwning, inside } from './domains.js';
import { findLinks, htmlToText } from './links.js';
import { RULES } from './rules.js';

export const LEVELS = [
  { min: 50, id: 'high', label: 'Likely phishing' },
  { min: 25, id: 'medium', label: 'Suspicious' },
  { min: 0, id: 'low', label: 'No strong signs' },
];

// Wording alone should never be enough to call an email phishing.
const AREA_LIMITS = { Wording: 45 };
const PROVEN_BRAND = 25;

function readAuth(email, from) {
  // The top header is written by the last server, which is the one we can trust.
  const all = headerAll(email, 'authentication-results');
  const line = all.find((v) => /\b(spf|dkim|dmarc)\s*=/i.test(v)) ?? headerAll(email, 'arc-authentication-results')[0] ?? '';
  const result = (name) => (new RegExp(`\\b${name}\\s*=\\s*(\\w+)`, 'i').exec(line)?.[1] ?? '').toLowerCase();
  const spfHeader = header(email, 'received-spf').split(/[\s(]/)[0].toLowerCase();
  const signer = /\bdkim\s*=\s*pass[^;]*?header\.(?:d|i)\s*=\s*@?([\w.-]+)/i.exec(line)?.[1]?.toLowerCase() ?? '';
  const clean = (v) => (v === 'bestguesspass' ? 'none' : v);
  return {
    spf: result('spf') || spfHeader,
    dkim: result('dkim'),
    dmarc: clean(result('dmarc')),
    signer,
    dkimAligned: Boolean(signer && from.domain && (inside(from.domain, signer) || inside(signer, from.domain))),
    checked: Boolean(line || spfHeader),
  };
}

// Each server adds a Received line at the top, so the journey reads from the bottom up.
function readRoute(email) {
  const hops = headerAll(email, 'received').reverse().map((value) => {
    const when = new Date(value.slice(value.lastIndexOf(';') + 1).replace(/\([^)]*\)/g, '').trim());
    return {
      from: /^from\s+([^\s;]+)/i.exec(value)?.[1] ?? '',
      by: /\bby\s+([^\s;]+)/i.exec(value)?.[1] ?? '',
      ip: /[[(](?:IPv6:)?(\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f]*:[0-9a-f:]{4,})[\])]/i.exec(value)?.[1] ?? '',
      time: Number.isNaN(when.getTime()) ? null : when,
    };
  });
  return hops.map((h, i) => ({ ...h, delay: h.time && hops[i - 1]?.time ? Math.round((h.time - hops[i - 1].time) / 1000) : null }));
}

export async function sha256(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function analyse(input, options = {}) {
  const bytes = toBytes(input);
  const email = isMsg(bytes) ? parseMsg(bytes) : parseEmail(bytes);
  const from = parseAddress(header(email, 'from'));
  const visible = [email.html ? htmlToText(email.html) : '', email.text].filter(Boolean);
  const body = visible[0] ?? '';
  const subject = header(email, 'subject');

  const message = {
    email,
    from,
    replyTo: parseAddress(header(email, 'reply-to')),
    to: parseAddress(header(email, 'to')),
    subject,
    date: header(email, 'date'),
    isList: Boolean(header(email, 'list-id') || header(email, 'list-post') || /^(list|bulk)$/i.test(header(email, 'precedence'))),
    ownDomains: (options.ownDomains ?? []).map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean),
    auth: readAuth(email, from),
    links: findLinks(email),
    files: email.attachments.filter((a) => !a.inline && a.name !== '(no name)'),
    visible: body,
    // Wording rules read the text with any disguise removed.
    words: plainWords(`${subject}\n${visible.join('\n')}`.slice(0, 60000)),
  };

  const skip = new Set(options.skipRules ?? []);
  const findings = RULES.filter((r) => !skip.has(r.id)).flatMap(({ test, ...rule }) => {
    const hit = test(message);
    return hit ? [{ ...rule, ...hit }] : [];
  }).sort((a, b) => b.points - a.points);

  const areas = {};
  for (const f of findings) areas[f.area] = Math.min(AREA_LIMITS[f.area] ?? Infinity, (areas[f.area] ?? 0) + f.points);
  let score = Object.values(areas).reduce((a, b) => a + b, 0);

  const brand = FREEMAIL.has(from.domain) ? null : brandOwning(from.domain);
  const proven = Boolean(brand && message.auth.dmarc === 'pass');
  // Scammers also misuse real services, so bad links or files cancel the benefit.
  const trusted = proven && !areas.Attachments && !areas.Links;
  if (trusted) score -= PROVEN_BRAND;
  score = Math.max(0, Math.min(100, score));

  return {
    score,
    level: LEVELS.find((l) => score >= l.min),
    findings,
    proven: trusted ? brand.name : '',
    from,
    replyTo: message.replyTo,
    to: message.to,
    subject,
    date: message.date,
    body,
    auth: message.auth,
    links: message.links.map(({ url, ...l }) => l),
    files: await Promise.all(message.files.map(async (f) => ({ name: f.name, type: f.type, size: f.size, sha256: await sha256(f.bytes) }))),
    route: readRoute(email),
    looksLikeEmail: email.headers.some((h) => ['from', 'subject', 'received', 'date'].includes(h.key)),
  };
}
