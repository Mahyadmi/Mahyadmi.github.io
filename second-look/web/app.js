import { analyse } from '../src/analyse.js';
import { defang } from '../src/domains.js';
import { withoutInvisible } from '../src/disguise.js';
import { TRAINING, score, shuffle } from './training.js';
import { batchCsv, batchTicket, campaigns, ranked } from '../src/batch.js';
import { EVENTS, actions, helpdeskLink, indicators, indicatorsCsv, priority, reply, ticket, ticketLink } from '../src/report.js';

const SAMPLES = {
  'password-expiry': ['Your password expires today', 'From “IT Service Desk”'],
  'invoice-attachment': ['Overdue invoice and new bank details', 'From a supplier'],
  'manager-favour': ['Quick favour', 'From “the director”'],
  'normal-newsletter': ['January rides and the winter social', 'From a cycling club'],
};
// Advice a person can follow. The ticket keeps the technical wording.
const ADVICE = { high: 'Don’t trust this email', medium: 'Be careful with this email', low: 'No strong warning signs' };
const HELPDESK = 'https://helpdesk.mahyad.uk';
const SAMPLE_COMPANY = 'larkfield.example';
const MANY = ['password-expiry', 'password-expiry-2', 'mailbox-full', 'parcel-fee', 'manager-favour', 'genuine-order', 'normal-newsletter'];
const MAX_FILES = 300;
const MAX_BYTES = 25 * 1024 * 1024;

const $ = (id) => document.getElementById(id);
let current = null;
let source = null;
let event = 'none';
let many = null; // several reports opened together: { entries, own }
let test = null; // the training test in progress: { emails, at, answers }

// Every value from an email is added as text, never as HTML, so nothing inside it can run.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in node) node[k] = v; else node.setAttribute(k, v);
  }
  node.append(...children.filter((c) => c !== null && c !== ''));
  return node;
}

const remember = {
  get() { try { return localStorage.getItem('second-look.own') ?? ''; } catch { return ''; } },
  set(v) { try { localStorage.setItem('second-look.own', v); } catch { /* storage is off */ } },
};

// Wraps each finding's quote in a numbered highlight. `left` holds the findings not yet placed.
function annotate(text, left) {
  const spots = [];
  for (const f of [...left]) {
    const pattern = f.quote.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
    const hit = new RegExp(pattern, 'i').exec(text);
    if (!hit || !hit[0]) continue;
    const at = { start: hit.index, end: hit.index + hit[0].length, items: [f] };
    const same = spots.find((s) => at.start < s.end && s.start < at.end);
    if (same) { same.items.push(f); same.start = Math.min(same.start, at.start); same.end = Math.max(same.end, at.end); } else spots.push(at);
    left.splice(left.indexOf(f), 1);
  }
  const out = [];
  let at = 0;
  for (const s of spots.sort((a, b) => a.start - b.start)) {
    const words = text.slice(s.start, s.end);
    out.push(text.slice(at, s.start), el('mark', {}, words), ...s.items.map(number));
    const link = current.links.find((l) => l.text && l.text.replace(/\s+/g, ' ') === words.replace(/\s+/g, ' '));
    if (link && s.items.some((f) => f.area === 'Links') && link.host !== words) out.push(el('span', { className: 'dest' }, ` opens ${defang(link.host)} `));
    at = s.end;
  }
  out.push(text.slice(at));
  return out.filter((x) => x !== '');
}
const number = (f) => el('a', { className: 'num', href: `#sign-${f.n}`, 'aria-label': `Warning sign ${f.n}` }, String(f.n));

function drawEmail() {
  const r = current;
  const left = hiding() ? [] : r.findings.filter((f) => f.quote);
  const line = (label, value) => (value ? el('p', {}, el('span', {}, label), ...annotate(value, left)) : '');
  const full = (a) => [a.name, a.address && `<${a.address}>`].filter(Boolean).join(' ');
  $('email').replaceChildren(
    el('header', {},
      el('h3', {}, ...annotate(r.subject || '(no subject)', left)),
      line('From', full(r.from)), line('Reply to', r.replyTo.address), line('To', full(r.to)), line('Date', r.date)),
    el('pre', { tabIndex: 0 }, ...annotate(withoutInvisible(r.body).slice(0, 20000) || '(no text)', left)),
    ...r.files.map((f) => el('p', { className: 'file' }, 'Attached: ', ...annotate(f.name, left), ` (${size(f.size)})`)),
  );
}
const size = (n) => (n < 1024 ? `${n} bytes` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

function drawFindings() {
  const n = current.findings.length;
  $('count').textContent = n ? `${n} warning sign${n === 1 ? '' : 's'}` : 'No warning signs';
  $('findings').replaceChildren(...(n ? current.findings.map((f) => el('li', { id: `sign-${f.n}` },
    el('span', { className: 'num' }, String(f.n)), el('b', {}, f.title), el('span', { className: 'pts' }, `+${f.points}`),
    el('p', {}, f.evidence),
    el('p', { className: 'why' }, `${f.why} `, el('a', { href: `https://attack.mitre.org/techniques/${f.technique.replace('.', '/')}/`, rel: 'noreferrer', target: '_blank' }, `ATT&CK ${f.technique}`)),
  )) : [el('li', { className: 'none' }, 'Nothing matched the checks. If an email like this is unexpected, confirm it with the sender by phone before trusting it.')]));
}

function drawResponse() {
  $('priority').textContent = `${priority(current, event)} priority`;
  $('steps').replaceChildren(...actions(current, event).map((a, i) => el('li', {}, el('label', {}, el('input', { type: 'checkbox', id: `step-${i}` }), el('span', {}, a)))));
  $('ticket').value = ticket(current, event);
  $('reply').value = reply(current, event);
  $('helpdesk').href = helpdeskLink(current, event, HELPDESK);
}

function drawTechnical() {
  const a = current.auth;
  const meaning = { SPF: 'Was the sending server allowed?', DKIM: 'Is there a valid signature?', DMARC: 'Do they match the From address?' };
  $('auth').replaceChildren(...[['SPF', a.spf], ['DKIM', a.dkim], ['DMARC', a.dmarc]].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', { className: 'is' }, v || 'not recorded'), el('dd', {}, el('small', {}, meaning[k])))));
  $('route').replaceChildren(...(current.route.length ? current.route.map((h) => el('li', {},
    `${h.from || 'Unknown'} `, h.by ? `to ${h.by} ` : '',
    el('small', {}, [h.ip, h.delay !== null && `${h.delay < 0 ? 'clock mismatch' : `after ${wait(h.delay)}`}`].filter(Boolean).join(', '))))
    : [el('li', {}, 'This message has no route information.')]));
  $('iocs').replaceChildren(...indicators(current).map((i) => el('tr', {}, el('td', {}, i.type), el('td', {}, i.type === 'file sha256' ? i.value : defang(i.value)))));
}
const wait = (s) => (s < 120 ? `${s} seconds` : s < 7200 ? `${Math.round(s / 60)} minutes` : `${Math.round(s / 3600)} hours`);

// ---------- Training test ----------
const answered = () => test && test.answers.length > test.at;
const hiding = () => Boolean(test) && !answered();

const showTop = () => (test ? document.querySelector('.progress') : $('verdict')).scrollIntoView({ block: 'start' });

function answer(said) {
  test.answers.push({ ...test.emails[test.at], said });
  draw();
  showTop();
  $('level').focus({ preventScroll: true });
}
function drawTest() {
  const body = document.body.classList;
  body.toggle('testing', Boolean(test));
  body.toggle('hiding', hiding());
  $('choices').hidden = !hiding();
  $('next').hidden = !answered();
  $('hover').hidden = !hiding() || !current.links.length;
  $('compare').textContent = '';
  if (!test) return;
  $('progress').textContent = `Email ${test.at + 1} of ${test.emails.length}`;
  $('progress-bar').value = test.at + (answered() ? 1 : 0);
  $('next').textContent = test.at + 1 === test.emails.length ? 'See my score' : 'Next email';
  // People can hover over a link to see its address, so the test shows it too.
  $('hover-list').replaceChildren(...current.links.map((l) => el('li', {}, `“${l.text || 'picture'}” opens `, el('span', { className: 'dest' }, defang(l.href)))));
}
function drawAnswer() {
  const { real, said, lesson } = test.answers[test.at];
  $('verdict').dataset.level = real === said ? 'fine' : real ? 'low' : 'high';
  $('level').textContent = real === said ? 'Correct' : real ? 'This one was genuine' : 'This one was a scam';
  $('summary').textContent = real === said
    ? (real ? 'You could trust this email.' : 'You were right to report it.')
    : (real ? 'Reporting it did no harm. If you are unsure, it is always fine to ask.' : 'Reporting it would have been the right choice.');
  $('compare').textContent = lesson;
}
async function startTest() {
  many = null;
  test = { emails: shuffle(TRAINING), at: 0, answers: [] };
  document.body.classList.remove('finished');
  await openSample(test.emails[0].name);
}
async function nextEmail() {
  if (test.at + 1 < test.emails.length) { test.at++; await openSample(test.emails[test.at].name); return; }
  const result = score(test.answers);
  document.body.classList.replace('result', 'finished');
  $('score').textContent = `${result.right} out of ${test.answers.length}`;
  $('advice').textContent = result.advice;
  $('answers').replaceChildren(...test.answers.map((a) => el('li', { className: a.real === a.said ? 'right' : 'wrong' },
    el('b', {}, a.subject), el('span', {}, `${a.real ? 'Genuine' : 'Scam'}. ${a.real === a.said ? 'You got it right.' : `You said ${a.said ? 'it looked fine' : 'to report it'}.`}`), a.real === a.said ? '' : el('p', {}, a.lesson))));
  $('score').focus({ preventScroll: true });
  scrollTo({ top: 0 });
}
function goHome() {
  test = null;
  many = null;
  document.body.classList.remove('result', 'finished', 'testing', 'hiding', 'listing', 'one-of-many');
  document.body.classList.add('start');
  fail('');
  scrollTo({ top: 0 });
}

function draw() {
  const r = current;
  drawTest();
  if (hiding()) {
    $('verdict').dataset.level = 'hidden';
    $('level').textContent = 'Would you trust it?';
    $('summary').textContent = 'Read the email below as if it had just arrived in your Larkfield work inbox.';
    drawEmail();
    return;
  }
  drawEmail(); drawFindings();
  if (test) return drawAnswer();
  $('verdict').dataset.level = r.level.id;
  $('level').textContent = ADVICE[r.level.id];
  const areas = [...new Set(r.findings.map((f) => f.area.toLowerCase()))];
  $('summary').textContent = r.findings.length
    ? `Risk score ${r.score} out of 100, from problems with the ${areas.join(', ').replace(/, ([^,]*)$/, ' and $1')}.${r.proven ? ` The sender was confirmed as ${r.proven}, which lowers the score.` : ''}`
    : 'Nothing matched, but that does not prove it is safe.';
  $('needle').style.left = `${Math.min(r.score, 99)}%`;
  drawResponse(); drawTechnical();
}

function fail(message) { $('error').textContent = message; $('error').hidden = !message; }

async function check(bytes, sampleName = '', scroll = true, given = null) {
  fail('');
  if (bytes.length > MAX_BYTES) return fail('That file is over 25 MB. Save the email without its attachments and try again.');
  const own = given ? [...given] : ownDomains();
  if (sampleName) own.push(SAMPLE_COMPANY);
  let result = null;
  try { result = await analyse(bytes, { ownDomains: own }); } catch { /* damaged file */ }
  if (!result?.looksLikeEmail) return fail('That file could not be read as an email. Save the message as .msg or .eml, or paste its full source below.');
  result.findings.forEach((f, i) => { f.n = i + 1; });
  current = result;
  source = { bytes, sampleName };
  document.body.classList.remove('start', 'finished', 'listing');
  document.body.classList.add('result');
  document.body.classList.toggle('one-of-many', Boolean(many));
  for (const b of document.querySelectorAll('#samples button')) b.setAttribute('aria-pressed', b.dataset.name === sampleName);
  draw();
  if (scroll) showTop();
}
const readBytes = async (file) => new Uint8Array(await file.arrayBuffer());
const ownDomains = () => $('own').value.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);

async function openFiles(list) {
  const files = [...list];
  if (!files.length) return;
  test = null;
  many = null;
  if (files.length === 1) return check(await readBytes(files[0]));
  if (files.length > MAX_FILES) return fail(`That is ${files.length} files. Open up to ${MAX_FILES} at a time.`);
  await openMany(files.map((f) => ({ name: f.name, size: f.size, read: () => readBytes(f) })), ownDomains());
}

// ---------- Several reports together ----------
async function openMany(files, own) {
  fail('');
  const entries = [];
  const skipped = [];
  for (const f of files) {
    try {
      if (f.size > MAX_BYTES) throw new Error('too large');
      const bytes = await f.read();
      const result = await analyse(bytes, { ownDomains: own });
      if (!result.looksLikeEmail) throw new Error('not an email');
      entries.push({ name: f.name, bytes, result });
    } catch { skipped.push(f.name); }
  }
  if (!entries.length) return fail('None of those files could be read as emails. Save the messages as .msg or .eml and try again.');
  many = { entries, own };
  drawMany();
  showMany();
  if (skipped.length) fail(`${skipped.length} file${skipped.length === 1 ? '' : 's'} could not be read and ${skipped.length === 1 ? 'was' : 'were'} left out: ${skipped.slice(0, 5).join(', ')}${skipped.length > 5 ? ' and more' : ''}.`);
}
function showMany() {
  document.body.classList.remove('start', 'result', 'finished', 'testing', 'hiding', 'one-of-many');
  document.body.classList.add('listing');
  scrollTo({ top: 0 });
  $('many-title').focus({ preventScroll: true });
}
function drawMany() {
  const { entries, own } = many;
  const attacks = campaigns(entries, own);
  const bad = entries.filter((e) => e.result.level.id !== 'low').length;
  $('many-title').textContent = `${bad} of ${entries.length} need attention`;
  $('many-summary').textContent = attacks.length
    ? `${attacks[0].emails.length} of them look like one attack, so you can deal with them together.`
    : 'No two of them share a sender, link site or attachment.';
  $('attacks').replaceChildren(...attacks.map((a, i) => el('article', { className: 'attack' },
    el('h2', {}, `Attack ${i + 1}: ${a.emails.length} emails`),
    el('ul', {}, ...a.links.slice(0, 5).map((l) => el('li', {}, `Same ${l.kind} in ${l.count}: `, el('span', { className: 'dest' }, l.kind === 'attachment' ? `${l.value.slice(0, 16)}…` : defang(l.value))))),
    el('p', {}, el('b', {}, 'Received by: '), [...new Set(a.emails.map((e) => e.result.to.address || 'not shown'))].join(', ')))));
  $('reports').replaceChildren(...ranked(entries).map((e) => {
    const n = attacks.findIndex((a) => a.emails.includes(e)) + 1;
    return el('li', {}, el('button', { type: 'button', 'data-level': e.result.level.id, onclick: () => check(e.bytes, '', true, own) },
      el('b', { className: 'points' }, String(e.result.score)),
      el('span', {}, el('b', {}, e.result.subject || '(no subject)'), el('small', {}, `${e.result.from.address || e.name}${e.result.to.address ? `, to ${e.result.to.address}` : ''}`)),
      el('span', { className: 'tag' }, n ? `Attack ${n}` : { high: 'High risk', medium: 'Suspicious', low: 'Few signs' }[e.result.level.id])));
  }));
  $('many-ticket').value = batchTicket(entries, own);
  $('many-helpdesk').href = ticketLink(HELPDESK, { title: `${entries.length} reported emails${attacks.length ? `, ${attacks[0].emails.length} from one attack` : ''}`, details: $('many-ticket').value, level: bad ? (attacks.length ? 'High' : 'Medium') : 'Low' });
}

async function openSample(name) {
  const res = await fetch(`samples/${name}.eml`);
  if (!res.ok) return fail('The example could not be loaded. Reload the page and try again.');
  await check(new Uint8Array(await res.arrayBuffer()), name);
}

$('samples').append(...Object.entries(SAMPLES).map(([name, [subject, from]]) => el('button', { type: 'button', 'data-name': name, 'aria-pressed': 'false', onclick: () => { test = null; many = null; openSample(name); } }, el('b', {}, subject), el('span', {}, from))));
for (const id of ['home', 'leave', 'done']) $(id).addEventListener('click', goHome);
for (const id of ['start-test', 'again']) $(id).addEventListener('click', startTest);
$('back').addEventListener('click', showMany);
$('many').addEventListener('click', () => openMany(MANY.map((name) => ({ name, size: 0, read: async () => { const res = await fetch(`samples/${name}.eml`); if (!res.ok) throw new Error('missing'); return new Uint8Array(await res.arrayBuffer()); } })), [SAMPLE_COMPANY]));
$('many-csv').addEventListener('click', () => copy($('many-csv'), batchCsv(many.entries)));
$('next').addEventListener('click', nextEmail);
$('report').addEventListener('click', () => answer(false));
$('trust').addEventListener('click', () => answer(true));
$('events').append(...Object.entries(EVENTS).map(([id, label]) => el('label', {}, el('input', { type: 'radio', name: 'event', id: `event-${id}`, checked: id === event, onchange: () => { event = id; drawResponse(); } }), el('span', {}, label))));
for (const bar of document.querySelectorAll('[data-w]')) bar.style.setProperty('--w', bar.dataset.w);


$('file').addEventListener('change', async (e) => { await openFiles(e.target.files); e.target.value = ''; });
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('over'); });
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('over'); openFiles(e.dataTransfer.files); });
$('check').addEventListener('click', async () => { test = null; many = null; await check(new TextEncoder().encode($('paste').value)); if (!$('error').hidden) $('error').scrollIntoView({ block: 'center' }); });
$('own').value = remember.get();
$('own').addEventListener('change', () => { remember.set($('own').value); if (source && !many) check(source.bytes, source.sampleName, false); });

async function copy(button, text) {
  const label = button.dataset.label ??= button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Copy failed'; }
  setTimeout(() => { button.textContent = label; }, 1600);
}
for (const b of document.querySelectorAll('[data-copy]')) b.addEventListener('click', () => copy(b, $(b.dataset.copy).value));
// The helpdesk form fills itself in. This copy is the backup if it opens empty.
for (const [link, text] of [['helpdesk', 'ticket'], ['many-helpdesk', 'many-ticket']]) $(link).addEventListener('click', () => navigator.clipboard?.writeText($(text).value).catch(() => {}));
$('csv').addEventListener('click', () => copy($('csv'), indicatorsCsv(current)));

// Lets the page open without a connection after the first visit.
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
