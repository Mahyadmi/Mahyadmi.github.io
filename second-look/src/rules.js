// Every check Second Look makes. Each rule looks at the email and returns
// null (nothing wrong) or { evidence, quote? }:
//   evidence  one sentence with the exact detail found
//   quote     text to highlight in the email, when it is visible there
//
// `points` are how strongly the sign suggests phishing. They were set by judgement,
// then adjusted on the tuning half of the data in eval/, never on the test half.

import {
  BRANDS, FREEMAIL, FREE_HOSTING, ODD_TLDS, SHORTENERS, brandNamedIn, brandOwning, inside, lookalikeOf, mainDomain,
} from './domains.js';
import { claimedHost } from './links.js';
import { disguises, randomFiller } from './disguise.js';
import { WORDS } from './words.js';

const phrase = (text, patterns) => {
  for (const p of patterns) {
    const m = p.exec(text);
    if (m) return m[0].replace(/\s+/g, ' ').trim();
  }
  return '';
};
const words = (patterns, says) => (m) => {
  const quote = phrase(m.words, patterns);
  return quote ? { evidence: `${says}: “${quote}”.`, quote } : null;
};
const toBase64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/=+$/, '');
const extension = (name) => (/\.([a-z0-9]{1,8})$/i.exec(name.trim())?.[1] ?? '').toLowerCase();
const short = (s, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const RUNNABLE = new Set('exe scr com pif bat cmd ps1 vbs vbe js jse wsf wsh hta msi msix jar lnk reg cpl iso img vhd vhdx chm appx dll one url'.split(' '));
const MACRO = new Set('docm xlsm pptm dotm xltm xlam xlsb'.split(' '));
const ARCHIVE = new Set('zip rar 7z gz tar cab ace arj'.split(' '));

// What a file really is, from its first bytes.
export function sniff(bytes) {
  const start = String.fromCharCode(...bytes.subarray(0, 512));
  if (start.startsWith('MZ')) return 'Windows program';
  if (start.startsWith('%PDF')) return 'PDF';
  if (start.startsWith('PK\x03\x04')) return 'ZIP or Office file';
  if (start.startsWith('\xd0\xcf\x11\xe0')) return 'old Office file';
  if (start.startsWith('Rar!')) return 'RAR archive';
  if (start.startsWith('\x89PNG')) return 'PNG image';
  if (start.startsWith('\xff\xd8\xff')) return 'JPEG image';
  if (/^\s*(<!doctype html|<html|<script)/i.test(start)) return 'web page';
  return '';
}
const EXPECTED = { pdf: 'PDF', png: 'PNG image', jpg: 'JPEG image', jpeg: 'JPEG image', docx: 'ZIP or Office file', xlsx: 'ZIP or Office file' };

export const RULES = [
  // ---------- Who sent it ----------
  {
    id: 'dmarc-fail', area: 'Sender', points: 30, technique: 'T1566',
    title: 'The sender address failed its identity check',
    why: 'DMARC checks that an email really came from the domain in its From line. A fail means the address may be forged.',
    test: (m) => (/^(fail|permerror)$/.test(m.auth.dmarc) && !m.auth.dkimAligned
      ? { evidence: `The receiving server recorded dmarc=${m.auth.dmarc} for ${m.from.domain || 'this sender'}.` } : null),
  },
  {
    id: 'spf-fail', area: 'Sender', points: 15, technique: 'T1566',
    title: 'Sent from a server the domain does not allow',
    why: 'SPF is a public list of servers allowed to send for a domain. This server is not on it.',
    test: (m) => (/^(fail|softfail)$/.test(m.auth.spf) && m.auth.dmarc !== 'pass'
      ? { evidence: `The receiving server recorded spf=${m.auth.spf}.` } : null),
  },
  {
    id: 'no-auth', area: 'Sender', points: 15, technique: 'T1566',
    title: 'Nothing proves who sent it',
    why: 'Real organisations sign their email. This one has no valid signature and no list of allowed servers.',
    test: (m) => (m.auth.checked && !/pass/.test(`${m.auth.spf} ${m.auth.dkim} ${m.auth.dmarc}`) && !/fail/.test(m.auth.spf) && m.auth.dmarc !== 'fail'
      ? { evidence: `SPF: ${m.auth.spf || 'none'}. DKIM: ${m.auth.dkim || 'none'}. DMARC: ${m.auth.dmarc || 'none'}.` } : null),
  },
  {
    id: 'brand-sender', area: 'Sender', points: 30, technique: 'T1656',
    title: 'Uses a well-known name from an unrelated address',
    why: 'Mail apps show the name in large text and hide the address, so criminals put the trusted name there.',
    test: (m) => {
      const brand = brandNamedIn(m.from.name);
      if (!brand || !m.from.domain || m.ownDomains.some((d) => inside(m.from.domain, d))) return null;
      const free = FREEMAIL.has(m.from.domain);
      if (!free && (brand.domains.some((d) => inside(m.from.domain, d)) || brandOwning(m.from.domain) === brand)) return null;
      return { evidence: `The name says “${m.from.name}”, but the address is at ${m.from.domain}.`, quote: m.from.domain };
    },
  },
  {
    id: 'address-in-name', area: 'Sender', points: 25, technique: 'T1656',
    title: 'The display name contains a different address',
    why: 'A fake address is typed into the name so that a reader sees it instead of the real one.',
    test: (m) => {
      const shown = /[\w.+-]+@([\w-]+\.[\w.-]+\w)/.exec(m.from.name);
      return shown && m.from.domain && mainDomain(shown[1].toLowerCase()) !== mainDomain(m.from.domain)
        ? { evidence: `It shows ${shown[0]}, but was sent from ${m.from.address}.`, quote: shown[0] } : null;
    },
  },
  {
    id: 'lookalike-sender', area: 'Sender', points: 35, technique: 'T1583.001',
    title: 'The sender’s domain imitates a real one',
    why: 'Criminals register domains that look right at a glance, with a swapped letter or an added word.',
    test: (m) => {
      const hit = m.from.domain && lookalikeOf(m.from.domain, m.ownDomains);
      return hit ? { evidence: `${m.from.domain} ${hit.how} ${hit.name}.`, quote: m.from.domain } : null;
    },
  },
  {
    id: 'reply-elsewhere', area: 'Sender', points: 15, technique: 'T1566',
    title: 'Replies go to a different address',
    why: 'If the From address is forged, the criminal needs replies sent somewhere they can read.',
    test: (m) => {
      const { domain, address } = m.replyTo;
      if (!domain || !m.from.domain || m.isList || mainDomain(domain) === mainDomain(m.from.domain)) return null;
      return { evidence: `It is from ${m.from.domain}, but replies go to ${address}.`, quote: address };
    },
  },
  {
    id: 'reply-freemail', area: 'Sender', points: 10, technique: 'T1566',
    title: 'Replies go to a free personal mailbox',
    why: 'A company does not normally ask you to reply to a free webmail account.',
    test: (m) => (m.replyTo.domain && FREEMAIL.has(m.replyTo.domain) && m.from.domain && !FREEMAIL.has(m.from.domain) && !m.isList
      ? { evidence: `Replies go to ${m.replyTo.address}.` } : null),
  },
  {
    id: 'throwaway-sender', area: 'Sender', points: 25, technique: 'T1585.002',
    title: 'Sent from a throwaway cloud account',
    why: 'Anyone can open a trial Microsoft 365 or Firebase account and send from its default address. An established company uses its own domain.',
    test: (m) => {
      const d = m.from.domain;
      return /(^|\.)onmicrosoft\.com$/.test(d) || FREE_HOSTING.some((h) => inside(d, h))
        ? { evidence: `The sender is at ${d}, a default address given to every new account.`, quote: d } : null;
    },
  },
  {
    id: 'brand-subject', area: 'Sender', points: 15, technique: 'T1656',
    title: 'The subject names a company that did not send it',
    why: 'Check that the company in the subject matches the domain it was sent from.',
    test: (m) => {
      const brand = brandNamedIn(m.subject);
      if (!brand || !m.from.domain || m.isList || brandNamedIn(m.from.name) || /^(re|fwd?):/i.test(m.subject)) return null;
      if (brandOwning(m.from.domain) || m.ownDomains.some((d) => inside(m.from.domain, d))) return null;
      return { evidence: `The subject mentions ${brand.name}, but it came from ${m.from.domain}.`, quote: m.from.domain };
    },
  },
  {
    id: 'odd-sender-domain', area: 'Sender', points: 10, technique: 'T1583.001',
    title: 'The sender uses a domain ending often seen in scams',
    why: 'Some endings are very cheap, so they are used for throwaway domains. Honest sites use them too, so this is a weak sign.',
    test: (m) => (ODD_TLDS.has(m.from.domain.split('.').pop()) ? { evidence: `The sender is at ${m.from.domain}.`, quote: m.from.domain } : null),
  },

  // ---------- Where it leads ----------
  {
    id: 'link-mismatch', area: 'Links', points: 25, technique: 'T1566.002',
    title: 'A link says one site and opens another',
    why: 'The blue text can say anything. Only the address behind it matters.',
    test: (m) => {
      for (const l of m.links) {
        const claimed = claimedHost(l.text);
        if (!claimed || !l.host || mainDomain(claimed) === mainDomain(l.host)) continue;
        // Newsletters send clicks through their own tracker, which is normal.
        if (m.auth.dmarc === 'pass' && mainDomain(l.host) === mainDomain(m.from.domain)) continue;
        const a = brandOwning(claimed);
        if (a && a === brandOwning(l.host)) continue;
        return { evidence: `The text says ${claimed}, but it opens ${l.host}.`, quote: l.text };
      }
      return null;
    },
  },
  {
    id: 'lookalike-link', area: 'Links', points: 30, technique: 'T1583.001',
    title: 'A link goes to an imitation site',
    why: 'The site’s name is built to be mistaken for a real one.',
    test: (m) => {
      for (const l of m.links) {
        const hit = l.host && l.host !== m.from.domain && lookalikeOf(l.host, m.ownDomains);
        if (hit) return { evidence: `${l.host} ${hit.how} ${hit.name}.`, quote: l.text };
      }
      return null;
    },
  },
  {
    id: 'brand-in-link', area: 'Links', points: 20, technique: 'T1566.002',
    title: 'A trusted name is hidden inside another site’s address',
    why: 'Read a web address from the right: the owner is the part just before .com or .co.uk. Anything further left can be made up.',
    test: (m) => {
      for (const l of m.links) {
        if (!l.host || brandOwning(l.host) || lookalikeOf(l.host, m.ownDomains)) continue;
        const left = l.host.slice(0, -mainDomain(l.host).length).toLowerCase();
        const owner = mainDomain(l.host);
        const hit = BRANDS.find((b) => b.domains.some((d) => left.includes(`${d}.`)) || b.words.some((w) => w.length >= 6 && left.includes(w)));
        if (hit) return { evidence: `${l.host} mentions ${hit.name}, but the site belongs to ${owner}.`, quote: l.text };
      }
      return null;
    },
  },
  {
    id: 'link-ip', area: 'Links', points: 30, technique: 'T1566.002',
    title: 'A link goes to a bare number, not a named site',
    why: 'Genuine organisations use a domain name. A raw IP address hides who runs the server.',
    test: (m) => {
      const l = m.links.find((x) => /^\d+\.\d+\.\d+\.\d+$|^\[/.test(x.host));
      return l ? { evidence: `It opens ${l.host}.`, quote: l.text } : null;
    },
  },
  {
    id: 'link-disguised', area: 'Links', points: 25, technique: 'T1566.002',
    title: 'A link is written to disguise where it goes',
    why: 'An @ sign, unusual alphabets or code inside a link are ways to hide the true destination.',
    test: (m) => {
      for (const l of m.links) {
        if (l.url?.username) return { evidence: `Everything before the @ is ignored. It really opens ${l.host}.`, quote: l.text };
        if (/xn--/.test(l.rawHost)) return { evidence: `The address uses look-alike letters from another alphabet: ${l.host} (${l.rawHost}).`, quote: l.text };
        if (/^(javascript|data|vbscript)$/.test(l.scheme)) return { evidence: `The link runs ${l.scheme} code instead of opening a site.`, quote: l.text };
      }
      return null;
    },
  },
  {
    id: 'link-free-host', area: 'Links', points: 18, technique: 'T1583.006',
    title: 'A link goes to a free hosting service',
    why: 'Anyone can put a page there in minutes, and the service’s good name helps it past filters.',
    test: (m) => {
      const l = m.links.find((x) => FREE_HOSTING.some((h) => inside(x.host, h)) && mainDomain(x.host) !== mainDomain(m.from.domain || '-') && !(brandOwning(x.host) && brandOwning(x.host) === brandOwning(m.from.domain)));
      return l ? { evidence: `It opens a page on ${l.host}.`, quote: l.text } : null;
    },
  },
  {
    id: 'link-shortener', area: 'Links', points: 10, technique: 'T1566.002',
    title: 'A shortened link hides the destination',
    why: 'You cannot tell where a short link goes until you open it.',
    test: (m) => {
      const l = m.links.find((x) => SHORTENERS.has(x.host));
      return l ? { evidence: `It uses ${l.host}.`, quote: l.text } : null;
    },
  },
  {
    id: 'link-redirect', area: 'Links', points: 12, technique: 'T1566.002',
    title: 'A link bounces through a trusted site',
    why: 'Some big sites forward visitors to any address. Criminals use that so the link starts with a trusted name.',
    test: (m) => {
      for (const l of m.links) {
        if (!l.url || !brandOwning(l.host) || brandOwning(m.from.domain) === brandOwning(l.host)) continue;
        const inner = /(?:https?:\/\/|https?%3a%2f%2f|\/amp\/s\/)([\w.-]+\.[a-z]{2,})/i.exec(l.url.pathname + l.url.search + l.url.hash);
        if (inner && mainDomain(inner[1]) !== mainDomain(l.host)) return { evidence: `It starts at ${l.host} but forwards to ${inner[1]}.`, quote: l.text };
      }
      return null;
    },
  },
  {
    id: 'link-odd-tld', area: 'Links', points: 10, technique: 'T1583.001',
    title: 'A link uses a domain ending often seen in scams',
    why: 'Cheap endings are popular for throwaway sites. On its own this is a weak sign.',
    test: (m) => {
      const l = m.links.find((x) => ODD_TLDS.has(x.host.split('.').pop()) && !brandOwning(x.host));
      return l ? { evidence: `It opens ${l.host}.`, quote: l.text } : null;
    },
  },
  {
    id: 'link-carries-address', area: 'Links', points: 12, technique: 'T1566.002',
    title: 'The link already contains the reader’s email address',
    why: 'Fake sign-in pages do this to fill in the username, so the page looks familiar.',
    test: (m) => {
      if (!m.to.address) return null;
      const l = m.links.find((x) => {
        let href = x.href.toLowerCase();
        try { href = decodeURIComponent(href); } catch { /* keep as it is */ }
        return (href.includes(m.to.address) || x.href.includes(toBase64(m.to.address))) && !/unsub|preferences|optout|opt-out/.test(href);
      });
      return l ? { evidence: `${m.to.address} is inside a link to ${l.host}.`, quote: l.text } : null;
    },
  },
  {
    id: 'form', area: 'Links', points: 25, technique: 'T1056.003',
    title: 'The email itself asks for a password',
    why: 'Real companies send you to their website to sign in. A form inside an email sends what you type straight to the sender.',
    test: (m) => (/<input\s[^<>]*type\s*=\s*["']?password/i.test(m.email.html)
      ? { evidence: 'The email contains a password box.' } : null),
  },

  // ---------- What it says ----------
  {
    id: 'asks-login', area: 'Wording', points: 15, technique: 'T1598',
    title: 'Asks you to sign in or confirm your details',
    why: 'Stealing a password is the most common goal of a phishing email.',
    test: words([
      /\b(verify|confirm|validate|update|re-?activate|restore|unlock)\s+(?:\w+\s+){0,3}(account|identity|password|details|information|mailbox|billing|payment|wallet)\b/i,
      /\bpassword\s+(?:\w+\s+){0,3}(expir|will expire|has expired|reset required)\w*/i,
      /\b(keep|retain)\s+(?:\w+\s+){0,2}(current|same)\s+password\b/i,
      /\b(recovery|seed|secret)\s+phrase\b/i,
      ...WORDS.login,
    ], 'It says'),
  },
  {
    id: 'threat', area: 'Wording', points: 12, technique: 'T1598',
    title: 'Pushes you to act quickly',
    why: 'A deadline or threat is there to stop you checking.',
    test: words([
      /\b(account|access|mailbox|service|subscription|profile|storage|domain|card)\s+(?:\w+\s+){0,4}(suspended|locked|limited|restricted|terminated|deactivated|disabled|deleted|closed|blocked|on hold)\b/i,
      /\bwithin\s+(?:the\s+next\s+)?(\d+|twenty[- ]four|forty[- ]eight)\s*(hours?|hrs?|minutes?)\b/i,
      /\b(final|last)\s+(notice|warning|reminder|attempt)\b/i,
      /\b(immediate(ly)?|urgent(ly)?)\s+(action|attention|response|required|payment)\b/i,
      /\baction\s+(is\s+)?required\b/i,
      /\b(unusual|suspicious|unauthori[sz]ed)\s+(sign[- ]?in|log[- ]?in|activity|access|transaction|purchase)\b/i,
      ...WORDS.threat,
    ], 'It says'),
  },
  {
    id: 'payment-change', area: 'Wording', points: 22, technique: 'T1657',
    title: 'Asks to change where money is paid',
    why: 'Invoice fraud works by swapping bank details. Always confirm by phoning a number you already had.',
    test: words([
      /\b(new|updated|changed|different|our)\s+(bank(ing)?|account|payment)\s+(details|information|instructions)\b/i,
      /\b(change|update)\s+(?:\w+\s+){0,3}(direct deposit|payroll|bank(ing)? (details|information))\b/i,
      /\b(process|arrange|make)\s+(?:\w+\s+){0,3}(wire|bank) transfer\b/i,
    ], 'It says'),
  },
  {
    id: 'gift-card', area: 'Wording', points: 30, technique: 'T1657',
    title: 'Asks for gift cards',
    why: 'Gift cards cannot be traced or refunded, so scammers ask for them while posing as your manager.',
    test: words([
      /\b(buy|purchase|get|pick up|need|send)\s+(?:\w+\s+){0,6}(gift ?cards?|(amazon|apple|itunes|steam|google play) (cards?|vouchers?))\b/i,
      /\bscratch\s+(?:\w+\s+){0,4}(card|code|back)\b/i,
    ], 'It says'),
  },
  {
    id: 'quiet-request', area: 'Wording', points: 18, technique: 'T1656',
    title: 'Asks you to keep it quiet or avoid a call',
    why: 'Someone posing as your manager does not want you to check with the real one.',
    test: words([
      /\b(are you|you)\s+(available|at your desk|free)\s*(right now|at the moment)?\s*\?/i,
      /\b(can'?t|cannot|unable to)\s+(talk|speak|take calls?|call)\b/i,
      /\bkeep (this|it) (confidential|between us|quiet|private|discreet)\b/i,
      /\bin a meeting\b[^.]{0,60}\b(call|phone|talk|speak)\b/i,
    ], 'It says'),
  },
  {
    id: 'prize', area: 'Wording', points: 25, technique: 'T1566',
    title: 'Promises money or a prize',
    why: 'An unexpected windfall is a very old scam. The next step is a fee, or your details.',
    test: words([
      /\b(you('ve| have)?|has)\s+(?:been\s+)?(won|selected|chosen)\s+(?:\w+\s+){0,5}(prize|winner|reward|gift|lottery|receive|win|exclusive)\b/i,
      /\b(inheritance|next of kin|beneficiary|unclaimed (funds?|money)|lottery|compensation fund|atm card)\b/i,
      /\b(claim|get|receive)\s+(your|the)\s+(free\s+)?(\w+\s+){0,2}(prize|reward|bonus|winnings|gift)\b/i,
      /\b\d+\s+(?:\w+\s+)?free spins\b/i,
      /\b(your|a)\s+(?:\w+\s+){0,3}(reward|prize|winnings|payout)\s+(?:is|are|has)\s+(?:\w+\s+){0,2}(available|waiting|ready|approved|pending|arrived)\b/i,
      /\b(?:deposit|welcome|cash)\s+bonus\b/i,
      /\b(million|thousand)\s+(us\s+|united states\s+)?(dollars|pounds|euros|usd|gbp)\b/i,
      ...WORDS.prize,
    ], 'It says'),
  },
  {
    id: 'extortion', area: 'Wording', points: 40, technique: 'T1657',
    title: 'Threatens you and demands cryptocurrency',
    why: 'These are sent in bulk. The sender almost never has the recordings or files they claim.',
    test: (m) => {
      const threat = phrase(m.words, [/\b(recorded|hacked|infected|compromised|installed)\s+(?:\w+\s+){0,5}(you|your|device|webcam|camera|system|malware|trojan)\b/i]);
      return threat && /\b(bitcoin|btc|usdt|wallet)\b/i.test(m.words)
        ? { evidence: `It says “${threat}” and asks for cryptocurrency.`, quote: threat } : null;
    },
  },
  {
    id: 'parcel-fee', area: 'Wording', points: 15, technique: 'T1598',
    title: 'Says a parcel or payment is stuck',
    why: 'Most people are expecting something. The small fee is an excuse to collect card details.',
    test: words([
      /\b(parcel|package|shipment|delivery)\s+(?:\w+\s+){0,6}(on hold|held|pending|failed|could not|unable|unsuccessful|awaiting|suspended|returned)\b/i,
      /\b(unpaid|outstanding|small)\s+(?:\w+\s+){0,2}(customs|delivery|shipping|redelivery)\s*(fee|charge|duty)?\b/i,
      /\b(tax|vat|council tax)\s+(refund|rebate)\b/i,
      /\bpayment\s+(?:\w+\s+){0,3}(declined|failed|could not be processed|unsuccessful)\b/i,
      ...WORDS.parcel,
    ], 'It says'),
  },
  {
    id: 'stranger-greeting', area: 'Wording', points: 5, technique: 'T1598',
    title: 'Does not know your name',
    why: 'A company you have an account with usually uses your name. This is a weak sign.',
    test: words([/\b(dear|hello|hi|attention)\s+(valued\s+|dear\s+)?(customer|user|client|member|sir|madam|friend|account holder|beneficiary|e-?mail (user|owner))\b/i], 'It starts'),
  },
  {
    id: 'qr-code', area: 'Wording', points: 18, technique: 'T1566.002',
    title: 'Asks you to scan a QR code',
    why: 'A QR code moves the victim to a personal phone, away from the company’s protection.',
    test: words([/\bscan\s+(?:\w+\s+){0,4}(qr|barcode)\b[^.]{0,30}/i, /\bqr\s?code\s+(?:\w+\s+){0,3}(below|attached|to)\b/i], 'It says'),
  },
  {
    id: 'disguised-text', area: 'Wording', points: 25, technique: 'T1027',
    title: 'The words are disguised to get past filters',
    why: 'To a person the text looks almost normal. To a spam filter the words are broken. Honest senders have no reason to do this.',
    test: (m) => {
      const tricks = disguises(`${m.subject}\n${m.visible}`);
      return tricks.length ? { evidence: `It uses ${tricks.join(' and ')}.` } : null;
    },
  },
  {
    id: 'random-filler', area: 'Wording', points: 15, technique: 'T1027',
    title: 'Blocks of random letters are mixed into the text',
    why: 'Random filler makes every copy different, so filters cannot recognise the same message twice.',
    test: (m) => {
      const runs = randomFiller(m.visible);
      return runs.length ? { evidence: `For example: ${short(runs[0], 40)}`, quote: runs[0] } : null;
    },
  },
  {
    id: 'address-as-name', area: 'Wording', points: 10, technique: 'T1598',
    title: 'Uses your email address as if it were your name',
    why: 'The sender only has your address, from a leaked or bought list. A real account would know your name.',
    test: (m) => {
      const a = m.to.address;
      if (!a) return null;
      if (m.subject.toLowerCase().includes(a)) return { evidence: `The subject contains ${a}.`, quote: a };
      const at = m.words.toLowerCase().indexOf(a);
      return at > 0 && /(?:hello|hi|hey|dear|hallo|guten tag|bonjour|cher|hola|estimado|ol[áa]|prezado(?:\(a\))?|beste|geachte)(?: \p{L}+)? ?$/iu.test(m.words.slice(Math.max(0, at - 40), at))
        ? { evidence: `It greets you as ${a}.`, quote: a } : null;
    },
  },
  {
    id: 'picture-only', area: 'Wording', points: 12, technique: 'T1027',
    title: 'Almost everything is a picture',
    why: 'Text inside a picture cannot be read by a spam filter.',
    test: (m) => (/<img\b/i.test(m.email.html) && m.visible.replace(/\s+/g, '').length < 60 && m.links.length
      ? { evidence: 'There is a linked picture and hardly any real text.' } : null),
  },

  // ---------- What is attached ----------
  {
    id: 'file-program', area: 'Attachments', points: 45, technique: 'T1566.001',
    title: 'An attachment can run code',
    why: 'Opening this kind of file can install malware. Nobody needs to email one to a colleague.',
    test: (m) => {
      const f = m.files.find((x) => RUNNABLE.has(extension(x.name)) || sniff(x.bytes) === 'Windows program');
      return f ? { evidence: `${short(f.name)} is a program, script or shortcut.`, quote: f.name } : null;
    },
  },
  {
    id: 'file-double', area: 'Attachments', points: 30, technique: 'T1036.007',
    title: 'A file name has a false ending',
    why: 'Windows hides the last part of a file name by default, so invoice.pdf.exe looks like invoice.pdf.',
    test: (m) => {
      const f = m.files.find((x) => /\.(pdf|docx?|xlsx?|jpe?g|png|txt)\s*\.(\w{2,5})$/i.test(x.name) && !/\.(gz|zip|p7s|asc|sig)$/i.test(x.name));
      return f ? { evidence: `${short(f.name)} pretends to be a document.`, quote: f.name } : null;
    },
  },
  {
    id: 'file-webpage', area: 'Attachments', points: 28, technique: 'T1027.006',
    title: 'A web page is attached',
    why: 'An attached page can show a fake sign-in form without needing a website that could be blocked.',
    test: (m) => {
      const f = m.files.find((x) => /^(html?|shtml|xhtml|svg|mht)$/.test(extension(x.name)));
      return f ? { evidence: `${short(f.name)} opens in a browser.`, quote: f.name } : null;
    },
  },
  {
    id: 'file-macro', area: 'Attachments', points: 28, technique: 'T1204.002',
    title: 'An Office file with macros is attached',
    why: 'Macros are small programs inside documents, and a common way to deliver malware.',
    test: (m) => {
      const f = m.files.find((x) => MACRO.has(extension(x.name)));
      return f ? { evidence: `${short(f.name)} can contain macros.`, quote: f.name } : null;
    },
  },
  {
    id: 'file-wrong-type', area: 'Attachments', points: 25, technique: 'T1036.008',
    title: 'A file is not what its name says',
    why: 'The first bytes of a file show its real type, whatever the name claims.',
    test: (m) => {
      for (const f of m.files) {
        const want = EXPECTED[extension(f.name)];
        const got = sniff(f.bytes);
        if (want && got && got !== want && !(want.includes('image') && got.includes('image'))) return { evidence: `${short(f.name)} is really a ${got}.`, quote: f.name };
      }
      return null;
    },
  },
  {
    id: 'file-locked', area: 'Attachments', points: 22, technique: 'T1027.013',
    title: 'A locked archive comes with its password',
    why: 'Scanners cannot look inside a locked file. Sending the password beside it defeats the point, unless the point is to dodge the scanner.',
    test: (m) => {
      const f = m.files.find((x) => ARCHIVE.has(extension(x.name)));
      const quote = phrase(m.words, [/\bpass(word|code)\s*(is|:|=|-)\s*\S+/i]);
      return f && quote ? { evidence: `${short(f.name)} is attached and the email says “${quote}”.`, quote } : null;
    },
  },
];
