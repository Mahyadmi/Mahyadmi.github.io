// Writes the parts a support technician would otherwise type by hand.
import { defang } from './domains.js';

export const EVENTS = {
  none: 'Only received it',
  clicked: 'Clicked a link',
  password: 'Typed a password',
  opened: 'Opened an attachment',
  paid: 'Sent money or card details',
};

export function indicators(result) {
  const rows = [];
  const add = (type, value) => { if (value && !rows.some((r) => r.type === type && r.value === value)) rows.push({ type, value }); };
  add('sender', result.from.address);
  add('sender domain', result.from.domain);
  if (result.replyTo.domain !== result.from.domain) add('reply address', result.replyTo.address);
  for (const l of result.links) { add('link domain', l.rawHost); add('link', l.href); }
  for (const f of result.files) { add('file name', f.name); add('file sha256', f.sha256); }
  return rows;
}

export function priority(result, event) {
  if (['password', 'opened', 'paid'].includes(event) && result.level.id !== 'low') return 'Critical';
  if (event !== 'none' && result.level.id !== 'low') return 'High';
  return { high: 'Medium', medium: 'Medium', low: 'Low' }[result.level.id];
}

export function actions(result, event = 'none') {
  const list = [];
  const risky = result.level.id !== 'low';
  if (event === 'password') {
    list.push('Reset the user’s password now, from a different device.');
    list.push('Sign them out everywhere (revoke sessions in Microsoft Entra ID).');
    list.push('Check that their multi-factor sign-in methods are all their own.');
    list.push('Check their mailbox for new forwarding or inbox rules.');
    list.push('Review recent sign-ins for places or devices they do not recognise.');
  }
  if (event === 'opened') {
    list.push('Disconnect the computer from Wi-Fi and the network. Leave it switched on.');
    list.push('Escalate to security and run a full antivirus scan before it is used again.');
  }
  if (event === 'paid') {
    list.push('Ask the user to phone their bank now, on the number printed on their card (or 159 in the UK).');
    list.push('Tell the finance manager if company money was involved.');
  }
  if (event === 'clicked') {
    list.push('Ask what the page showed, and whether they typed or downloaded anything.');
    list.push('Run an antivirus scan on the computer.');
  }
  if (risky) {
    list.push('Search other mailboxes for the same sender, subject or links, and remove copies.');
    if (result.from.domain) list.push(`Block the sender${result.links.length ? ' and the link domains' : ''} in the mail filter. Do not block a shared service such as Gmail outright.`);
    list.push('Forward the email to report@phishing.gov.uk (the UK’s National Cyber Security Centre).');
    list.push('Tell the user the result and thank them for reporting it.');
  } else {
    list.push('Confirm with the user whether they were expecting it.');
    list.push('If anything feels wrong, check with the sender by phone, using a number you already have.');
  }
  return list;
}

const safeText = (s) => s.replace(/http(s?):/gi, 'hxxp$1:');

export function ticket(result, event = 'none') {
  const lines = [
    safeText(`Reported email: ${result.subject || '(no subject)'}`),
    `Result: ${result.level.label} (${result.score}/100)`,
    `Priority: ${priority(result, event)}`,
    `User action: ${EVENTS[event]}`,
    '',
    `From: ${result.from.name ? `${result.from.name} ` : ''}<${defang(result.from.address)}>`,
    `To: ${result.to.address || 'not shown'}`,
    `Date: ${result.date || 'not shown'}`,
    `Checks: SPF ${result.auth.spf || 'not recorded'}, DKIM ${result.auth.dkim || 'not recorded'}, DMARC ${result.auth.dmarc || 'not recorded'}`,
    '',
    'What was found',
    ...(result.findings.length ? result.findings.map((f) => `- ${f.title}. ${neutral(f.evidence, result)}`) : ['- No warning signs matched.']),
    '',
    'Next steps',
    ...actions(result, event).map((a) => `[ ] ${a}`),
  ];
  const iocs = indicators(result);
  if (iocs.length && result.level.id !== 'low') lines.push('', 'Indicators (made safe, not clickable)', ...iocs.slice(0, 20).map((i) => `- ${i.type}: ${i.type === 'file sha256' ? i.value : defang(i.value).slice(0, 180)}`));
  return lines.join('\n');
}

// Defang any address mentioned inside a sentence.
function neutral(sentence, result) {
  const names = new Set([result.from.domain, result.from.address, result.replyTo.address, ...result.links.map((l) => l.host)]);
  return [...names].filter(Boolean).sort((a, b) => b.length - a.length)
    .reduce((s, n) => s.split(n).join(defang(n)), sentence);
}

export function reply(result, event = 'none') {
  const top = result.findings.slice(0, 2).map((f) => `- ${f.title}.`);
  const open = 'Hi,\n\nThank you for reporting this email.';
  if (result.level.id === 'low') {
    return `${open} I checked it and did not find strong signs of phishing. That is not a guarantee, so if you were not expecting it, please check with the sender by phone before you click anything or reply.\n\nKind regards,\nIT Support`;
  }
  const verdict = result.level.id === 'high' ? 'It is very likely a phishing email.' : 'It looks suspicious, so please treat it as unsafe.';
  const next = {
    none: 'You do not need to do anything else. Please delete it, and do not click its links or reply.',
    clicked: 'Because you clicked the link, please tell me what you saw on the page and whether you typed or downloaded anything. I will also scan your computer.',
    password: 'Because you typed your password, I am resetting it now and signing you out of all devices. If you use the same password anywhere else, please change it there too.',
    opened: 'Because you opened the attachment, please disconnect your computer from the network now and leave it switched on. I will contact you straight away.',
    paid: 'Because you sent money or card details, please phone your bank now, using the number on your card. You can also reach most UK banks by dialling 159.',
  }[event];
  return `${open} ${verdict}\n\nWhat gave it away:\n${top.join('\n')}\n\n${next}${event === 'none' ? '' : '\n\nYou have done the right thing by telling us, and quickly.'}\n\nKind regards,\nIT Support`;
}

// A link that opens a ready-filled ticket in Patchbay (github.com/Mahyadmi/patchbay).
// The text goes after the #, which browsers never send to a server.
export function ticketLink(base, { title, details, level }) {
  // A stolen password or infected computer can harm the whole team, so it is not a one-person problem.
  const [impact, urgency] = { Critical: ['High', 'High'], High: ['Medium', 'High'], Medium: ['Medium', 'Medium'], Low: ['Low', 'Low'] }[level];
  const fields = new URLSearchParams({ title: safeText(title).slice(0, 150), details: details.slice(0, 12000), category: 'Security', impact, urgency });
  return `${base}/tickets/new#ticket&${fields}`;
}
export const helpdeskLink = (result, event, base) => ticketLink(base, {
  title: `Reported email: ${result.subject || '(no subject)'}`,
  details: ticket(result, event),
  level: priority(result, event),
});

export function indicatorsCsv(result) {
  const safe = (v) => `"${(/^[=+\-@\t]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  return ['type,value', ...indicators(result).map((r) => `${safe(r.type)},${safe(r.value)}`)].join('\r\n');
}
