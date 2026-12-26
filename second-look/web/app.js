import { analyse } from '../src/analyse.js';
import { defang } from '../src/domains.js';
import { withoutInvisible } from '../src/disguise.js';
import { EVENTS, actions, indicators, indicatorsCsv, priority, reply, ticket } from '../src/report.js';

const SAMPLES = {
  'password-expiry': ['Your password expires today', 'From “IT Service Desk”'],
  'invoice-attachment': ['Overdue invoice and new bank details', 'From a supplier'],
  'manager-favour': ['Quick favour', 'From “the director”'],
  'normal-newsletter': ['January rides and the winter social', 'From a cycling club'],
};
// Advice a person can follow. The ticket keeps the technical wording.
const ADVICE = { high: 'Don’t trust this email', medium: 'Be careful with this email', low: 'No strong warning signs' };
const SAMPLE_COMPANY = 'larkfield.example';
const MAX_BYTES = 25 * 1024 * 1024;

const $ = (id) => document.getElementById(id);
let current = null;
let source = null;
let event = 'none';
let practice = false;
let guess = '';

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
  )) : [el('li', { className: 'none' }, 'Nothing matched the checks. If the email was unexpected, confirm it with the sender by phone before trusting it.')]));
}

function drawResponse() {
  $('priority').textContent = `${priority(current, event)} priority`;
  $('steps').replaceChildren(...actions(current, event).map((a, i) => el('li', {}, el('label', {}, el('input', { type: 'checkbox', id: `step-${i}` }), el('span', {}, a)))));
  $('ticket').value = ticket(current, event);
  $('reply').value = reply(current, event);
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

const hiding = () => practice && !guess;
const GUESSES = { high: 'Phishing', medium: 'Not sure', low: 'Looks fine' };

// In practice mode the answer stays hidden until the person has made their own choice.
function drawPractice() {
  document.body.classList.toggle('hiding', hiding());
  $('guesses').hidden = !hiding();
  const same = guess === current.level.id;
  $('compare').textContent = !practice || !guess ? '' : same
    ? `You said “${GUESSES[guess]}”, and Second Look agrees.`
    : `You said “${GUESSES[guess]}”. Compare your reasons with the signs below.`;
}

function draw() {
  const r = current;
  drawPractice();
  if (hiding()) {
    $('verdict').dataset.level = 'hidden';
    $('level').textContent = 'What do you think?';
    $('summary').textContent = 'Read the email below, then choose. The warning signs appear after you answer.';
    drawEmail();
    return;
  }
  $('verdict').dataset.level = r.level.id;
  $('level').textContent = ADVICE[r.level.id];
  const areas = [...new Set(r.findings.map((f) => f.area.toLowerCase()))];
  $('summary').textContent = r.findings.length
    ? `Risk score ${r.score} out of 100, from problems with the ${areas.join(', ').replace(/, ([^,]*)$/, ' and $1')}.${r.proven ? ` The sender was confirmed as ${r.proven}, which lowers the score.` : ''}`
    : 'Nothing matched, but that does not prove it is safe.';
  $('needle').style.left = `${Math.min(r.score, 99)}%`;
  drawEmail(); drawFindings(); drawResponse(); drawTechnical();
}

function fail(message) { $('error').textContent = message; $('error').hidden = !message; }

async function check(bytes, sampleName = '', scroll = true) {
  fail('');
  if (bytes.length > MAX_BYTES) return fail('That file is over 25 MB. Save the email without its attachments and try again.');
  const own = $('own').value.split(',');
  if (sampleName) own.push(SAMPLE_COMPANY);
  let result = null;
  try { result = await analyse(bytes, { ownDomains: own }); } catch { /* damaged file */ }
  if (!result?.looksLikeEmail) return fail('That file could not be read as an email. Save the message as .msg or .eml, or paste its full source below.');
  result.findings.forEach((f, i) => { f.n = i + 1; });
  current = result;
  guess = '';
  source = { bytes, sampleName };
  const first = document.body.classList.replace('start', 'result');
  for (const b of document.querySelectorAll('#samples button')) b.setAttribute('aria-pressed', b.dataset.name === sampleName);
  draw();
  if (first || scroll) $('verdict').scrollIntoView({ block: 'start' });
}
async function openFile(file) {
  if (!file) return;
  await check(new Uint8Array(await file.arrayBuffer()));
}
async function openSample(name) {
  const res = await fetch(`samples/${name}.eml`);
  if (!res.ok) return fail('The example could not be loaded. Reload the page and try again.');
  await check(new Uint8Array(await res.arrayBuffer()), name);
}

$('samples').append(...Object.entries(SAMPLES).map(([name, [subject, from]]) => el('button', { type: 'button', 'data-name': name, 'aria-pressed': 'false', onclick: () => openSample(name) }, el('b', {}, subject), el('span', {}, from))));
$('home').addEventListener('click', () => { document.body.classList.replace('result', 'start'); fail(''); scrollTo({ top: 0 }); });
$('events').append(...Object.entries(EVENTS).map(([id, label]) => el('label', {}, el('input', { type: 'radio', name: 'event', id: `event-${id}`, checked: id === event, onchange: () => { event = id; drawResponse(); } }), el('span', {}, label))));
for (const bar of document.querySelectorAll('[data-w]')) bar.style.setProperty('--w', bar.dataset.w);

$('guesses').append(...Object.entries(GUESSES).map(([id, label]) => el('button', { type: 'button', onclick: () => { guess = id; draw(); $('level').focus(); } }, label)));
$('practice').addEventListener('change', (e) => { practice = e.target.checked; guess = ''; if (current) draw(); });

$('file').addEventListener('change', (e) => { openFile(e.target.files[0]); e.target.value = ''; });
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('over'); });
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('over'); openFile(e.dataTransfer.files[0]); });
$('check').addEventListener('click', async () => { await check(new TextEncoder().encode($('paste').value)); if (!$('error').hidden) $('error').scrollIntoView({ block: 'center' }); });
$('own').value = remember.get();
$('own').addEventListener('change', () => { remember.set($('own').value); if (source) check(source.bytes, source.sampleName, false); });

async function copy(button, text) {
  const label = button.dataset.label ??= button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Copy failed'; }
  setTimeout(() => { button.textContent = label; }, 1600);
}
for (const b of document.querySelectorAll('[data-copy]')) b.addEventListener('click', () => copy(b, $(b.dataset.copy).value));
$('csv').addEventListener('click', () => copy($('csv'), indicatorsCsv(current)));
