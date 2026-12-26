// Compares many reported emails: which are worst, and which belong to the same attack?
import { FREEMAIL, FREE_HOSTING, SHORTENERS, brandOwning, defang, inside, mainDomain } from './domains.js';
import { indicators } from './report.js';

// The clues that tie two emails to one sender. Shared services such as Gmail or a link
// shortener prove nothing, so they are left out, or only the full link counts.
// Your own company's domains are left out too, because attackers borrow them.
export function clues(result, own = []) {
  const out = new Map();
  const add = (kind, value) => { if (value) out.set(`${kind}|${value}`, { kind, value }); };
  const ours = (host) => own.some((d) => d && inside(host, d));
  const shared = (host) => FREEMAIL.has(host) || SHORTENERS.has(host) || Boolean(brandOwning(host));
  const hosted = (host) => FREE_HOSTING.some((h) => inside(host, h));

  const { domain, address } = result.from;
  if (domain && !ours(domain)) {
    if (shared(domain)) add('sender', address);
    else add('sender domain', hosted(domain) ? domain : mainDomain(domain));
  }
  if (result.replyTo.domain && result.replyTo.domain !== domain) add('reply address', result.replyTo.address);
  for (const l of result.links) {
    if (!l.host || ours(l.host)) continue;
    if (shared(l.host)) add('link', l.href);
    else add('link site', hosted(l.host) ? l.host : mainDomain(l.host));
  }
  for (const f of result.files) add('attachment', f.sha256);
  return out;
}

// entries: [{ name, result }]. Only emails with warning signs can join an attack.
// Emails linked by a chain of clues (A shares a site with B, B a sender with C) end up together.
export function campaigns(entries, own = []) {
  const risky = entries.filter((e) => e.result.level.id !== 'low');
  const group = new Map(risky.map((e) => [e, e]));
  const top = (e) => { let t = e; while (group.get(t) !== t) t = group.get(t); return t; };
  const holders = new Map();
  for (const e of risky) {
    for (const [key, clue] of clues(e.result, own)) {
      if (!holders.has(key)) holders.set(key, { clue, emails: [] });
      holders.get(key).emails.push(e);
    }
  }
  for (const { emails } of holders.values()) for (const e of emails.slice(1)) group.set(top(e), top(emails[0]));

  const found = new Map();
  for (const e of risky) { const t = top(e); found.set(t, [...(found.get(t) ?? []), e]); }
  return [...found.values()].filter((g) => g.length > 1).map((emails) => ({
    emails,
    links: [...holders.values()].filter((h) => h.emails.length > 1 && emails.includes(h.emails[0]))
      .sort((a, b) => b.emails.length - a.emails.length)
      .map((h) => ({ ...h.clue, count: h.emails.length })),
  })).sort((a, b) => b.emails.length - a.emails.length);
}

export const ranked = (entries) => [...entries].sort((a, b) => b.result.score - a.result.score || a.name.localeCompare(b.name));

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function batchTicket(entries, own = []) {
  const count = (id) => entries.filter((e) => e.result.level.id === id).length;
  const safe = (s) => s.replace(/http(s?):/gi, 'hxxp$1:');
  const lines = [
    `Checked ${plural(entries.length, 'reported email')}`,
    `Likely phishing: ${count('high')}. Suspicious: ${count('medium')}. No strong signs: ${count('low')}.`,
  ];
  for (const [i, c] of campaigns(entries, own).entries()) {
    lines.push('', `Attack ${i + 1}: ${plural(c.emails.length, 'email')}`);
    for (const l of c.links) lines.push(`- Same ${l.kind} in ${l.count}: ${l.kind === 'attachment' ? l.value : defang(l.value)}`);
    lines.push('People who received it:', ...new Set(c.emails.map((e) => `- ${e.result.to.address || 'not shown'}`)));
  }
  lines.push('', 'Emails, highest risk first', ...ranked(entries).map((e) => `- ${e.result.score}/100 ${e.result.level.label}: ${safe(e.result.subject || '(no subject)')}`));
  return lines.join('\n');
}

export function batchCsv(entries) {
  const safe = (v) => `"${(/^[=+\-@\t]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const seen = new Map();
  for (const e of entries.filter((x) => x.result.level.id !== 'low')) {
    for (const { type, value } of indicators(e.result)) {
      const key = `${type}|${value}`;
      seen.set(key, { type, value, count: (seen.get(key)?.count ?? 0) + 1 });
    }
  }
  return ['type,value,emails', ...[...seen.values()].sort((a, b) => b.count - a.count).map((r) => `${safe(r.type)},${safe(r.value)},${r.count}`)].join('\r\n');
}
