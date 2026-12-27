import { CALLS, STATIONS, Session, actionsAt } from '../src/session.js';
import { DC_COMMANDS, PC_COMMANDS } from '../src/shell.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const LEVELS = ['', 'Easy', 'Medium', 'Hard'];
const HELPDESK = 'https://helpdesk.mahyad.uk';

let best = {};
try { best = JSON.parse(localStorage.getItem('faultline') ?? '{}') ?? {}; } catch { /* storage is blocked, so scores last until the page closes */ }
const save = () => { try { localStorage.setItem('faultline', JSON.stringify(best)); } catch { /* see above */ } };

let s, station, history, place;

function show(name) {
  for (const id of ['home', 'game', 'end']) $(id).hidden = id !== name;
  scrollTo(0, 0);
  $(name).querySelector('h1')?.focus({ preventScroll: true });
}

// ---------- Home ----------

function home() {
  const done = CALLS.filter((c) => c.id in best);
  $('progress').textContent = done.length ? `${done.length} of ${CALLS.length} taken, ${Math.round(done.reduce((n, c) => n + best[c.id], 0) / done.length)} average score` : `${CALLS.length} calls, from easy to hard`;
  $('calls').replaceChildren(...CALLS.map((c) => {
    const w = new Session(c.id);
    return el('li', {}, el('a', { href: `#call=${c.id}` }, el('span', {}, LEVELS[c.level]), el('b', {}, c.title), el('span', {}, w.caller),
      c.id in best ? el('span', { className: 'done' }, `${best[c.id]} of 100`) : el('span', { className: 'wait' }, 'Waiting')));
  }));
  const next = CALLS.find((c) => !(c.id in best));
  $('start').href = `#call=${(next ?? CALLS[0]).id}`;
  $('start').textContent = !done.length ? 'Take the first call' : next ? 'Take the next call' : 'Play again';
  document.title = 'Faultline IT support practice';
  show('home');
}

// ---------- A call ----------

function open(id) {
  s = new Session(id);
  [station, history, place] = ['laptop', [], 0];
  $('who').textContent = `${s.caller}, ${s.call.impostor ? 'says he is the Finance Director' : s.w.users[s.call.user].job}. ${LEVELS[s.call.level]} call.`;
  $('call-title').textContent = s.call.title;
  $('chat').replaceChildren();
  say('them', s.call.says);
  $('questions').replaceChildren(...s.call.questions.map((q) => el('button', { type: 'button', onclick(e) {
    say('you', q.q); say('them', s.ask(q.id));
    const next = e.target.nextElementSibling ?? e.target.previousElementSibling;
    e.target.remove();
    $('ask-title').hidden = !$('questions').children.length;
    (next ?? $('check')).focus({ preventScroll: true });
  } }, q.q)));
  $('ask-title').hidden = false;
  $('pcname').textContent = `Caller's laptop (${s.pc.name})`;
  document.querySelector('[name=where][value=pc]').checked = true;
  $('screen').replaceChildren(el('pre', {}, 'You are connected as an administrator.\nType help to see the commands.'));
  $('line').value = '';
  terminal(); drawMap(); drawPanel();
  document.title = `${s.call.title} - Faultline`;
  show('game');
}

function say(who, text) {
  const p = el('p', { className: who }, text);
  $('chat').append(p);
  if (p.previousSibling) p.scrollIntoView({ block: 'nearest' });
}

// Positions on the map, in percent. The first five stops are the way out to the internet.
const SPOTS = { laptop: [10, 24], cable: [30, 24], switch: [50, 24], router: [70, 24], internet: [90, 24], dc01: [20, 74], files: [43, 74], intranet: [66, 74], printer: [89, 74] };
const xy = (id) => SPOTS[id].map((n, i) => n * [10, 3.3][i]);

function drawMap() {
  const ns = 'http://www.w3.org/2000/svg';
  const segment = (from, to) => {
    const [[x1, y1], [x2, y2]] = [xy(from), xy(to)];
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', y1 === y2 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}V${(y1 + y2) / 2}H${x2}V${y2}`);
    p.setAttribute('class', s.proof[to] ?? '');
    return p;
  };
  const lines = [['laptop', 'cable'], ['cable', 'switch'], ['switch', 'router'], ['router', 'internet'], ...['dc01', 'files', 'intranet', 'printer'].map((t) => ['switch', t])].map(([a, b]) => segment(a, b));
  const order = ['', 'ok', 'bad'];
  $('map').querySelector('svg').replaceChildren(...lines.sort((a, b) => order.indexOf(a.getAttribute('class')) - order.indexOf(b.getAttribute('class'))));
  for (const [id, label] of Object.entries(STATIONS)) {
    let b = $(`at-${id}`);
    if (!b) {
      b = el('button', { type: 'button', id: `at-${id}`, onclick() { station = id; drawMap(); drawPanel(); } }, el('i', { ariaHidden: 'true' }), el('span', {}, label));
      [b.style.left, b.style.top] = SPOTS[id].map((n) => `${n}%`);
      $('map').append(b);
    }
    const proof = s.proof[id];
    b.className = `station ${proof ?? ''}`;
    b.firstChild.textContent = { ok: '✓', bad: '✕' }[proof] ?? '';
    b.setAttribute('aria-pressed', station === id);
    b.setAttribute('aria-label', `${label}${{ ok: ', a test got through', bad: ', the last test failed' }[proof] ?? ''}`);
  }
}

function drawPanel(result = '') {
  const act = (a, input) => {
    const text = s.do(a.id, input);
    drawMap(); drawPanel(text);
    $(`do-${a.id}`)?.focus({ preventScroll: true });
  };
  $('panel').replaceChildren(el('h3', {}, STATIONS[station]), el('div', { className: 'acts' }, ...actionsAt(station).map((a) => {
    if (!a.input) return el('button', { type: 'button', id: `do-${a.id}`, onclick: () => act(a) }, a.label);
    const box = el('input', { id: `do-${a.id}`, value: a.input, ariaLabel: `${a.label}: name and new address`, autocomplete: 'off', spellcheck: false });
    return el('form', { onsubmit(e) { e.preventDefault(); act(a, box.value); } }, box, el('button', {}, a.label));
  })));
  if (result) $('panel').append(el('output', {}, result));
}

// ---------- Command line ----------

const where = () => document.querySelector('[name=where]:checked').value;
const prompt = () => (where() === 'pc' ? 'C:\\>' : 'PS DC01>');

function terminal() {
  $('ps').textContent = prompt();
  $('chips').replaceChildren(...(where() === 'pc' ? PC_COMMANDS : DC_COMMANDS).map(([c, d]) => {
    const line = s.call.user === 'ella.brookes' ? c : c.replace('ella.brookes', s.call.user);
    return el('button', { type: 'button', title: d, onclick() { $('line').value = line; $('line').focus(); } }, line);
  }));
  $('chips').scrollLeft = 0;
}
for (const r of document.querySelectorAll('[name=where]')) r.addEventListener('change', terminal);

$('prompt').addEventListener('submit', (e) => {
  e.preventDefault();
  const line = $('line').value.trim();
  if (!line) return;
  if (/^(cls|clear)$/i.test(line)) $('screen').replaceChildren();
  else {
    const { out } = s.run(line, where());
    const block = el('pre', {}, el('b', {}, `${prompt()} ${line}`), out);
    $('screen').append(block);
    $('screen').scrollTop = block.offsetTop - $('screen').offsetTop - 8;
  }
  history.push(line); place = history.length;
  $('line').value = '';
  drawMap();
  if (s.stage === 'done') finish();
});
$('line').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  e.preventDefault();
  place = Math.max(0, Math.min(history.length, place + (e.key === 'ArrowUp' ? -1 : 1)));
  $('line').value = history[place] ?? '';
});

// ---------- Finishing ----------

$('check').addEventListener('click', () => {
  say('you', 'Could you try again now, please?');
  const r = s.check();
  if (r.ok) return cause(`${s.caller} can work again.`, r.text);
  say('them', s.call.impostor ? r.text : `Still not working. ${r.text}`);
});
$('hint').addEventListener('click', () => say('info', `Hint: ${s.hint()}`));
$('refuse').addEventListener('click', () => {
  const r = s.refuse();
  if (r.ok) cause('You ended the call.', r.text); else say('info', r.text);
});

function cause(title, text) {
  // Spread the answers out the same way each time, so the right one is not always first.
  const n = CALLS.indexOf(s.call);
  const causes = s.call.causes.map((c, i, a) => a[(i + n + 1) % a.length]);
  $('end').replaceChildren(el('h1', { tabIndex: -1 }, title), el('p', { className: 'lead' }, `${text} What was the cause?`),
    el('div', { className: 'choices' }, ...causes.map((c) => el('button', { type: 'button', onclick() { s.answer(c); finish(); } }, c))));
  show('end');
}

function finish() {
  const r = s.result();
  const { call } = s;
  best[call.id] = Math.max(best[call.id] ?? 0, r.score);
  save();
  const next = CALLS[CALLS.indexOf(call) + 1];
  const note = el('textarea', { id: 'note', rows: 14, readOnly: true, value: s.ticket() });
  const copy = el('button', { type: 'button', async onclick() {
    try { await navigator.clipboard.writeText(note.value); copy.textContent = 'Copied'; } catch { note.select(); copy.textContent = 'Selected. Copy it now'; }
    setTimeout(() => { copy.textContent = 'Copy the note'; }, 2000);
  } }, 'Copy the note');
  const fields = new URLSearchParams({ title: `${s.caller}: ${call.title}`, details: note.value, category: call.category, impact: 'Low', urgency: 'Medium' });
  $('end').replaceChildren(...[
    el('h1', { tabIndex: -1 }, r.solved ? (r.score >= 90 ? 'Excellent call.' : r.score >= 60 ? 'Solved, with room to improve.' : 'Solved, but not safely.') : 'That was a scam.'),
    el('p', { className: 'score' }, String(r.score), el('small', {}, 'out of 100')),
    r.lost.length ? el('ul', { className: 'lost' }, ...r.lost.map((l) => el('li', {}, el('b', {}, `−${l.points}`), l.text))) : el('p', { className: 'lead' }, 'You asked, tested, fixed and checked. That is the whole job.'),
    el('div', { className: 'lesson' }, el('h2', {}, `Cause: ${call.causes[0].charAt(0).toLowerCase()}${call.causes[0].slice(1)}`), el('p', {}, call.lesson)),
    el('div', { className: 'row' }, el('a', { className: 'button', href: next ? `#call=${next.id}` : '#' }, next ? `Next call: ${next.title}` : 'Back to all calls'), el('button', { type: 'button', onclick: () => open(call.id) }, 'Try this one again')),
    el('h2', { id: 'note-title' }, 'Your ticket note'), note,
    el('div', { className: 'row' }, copy, el('a', { href: `${HELPDESK}/tickets/new#ticket&${fields}`, target: '_blank', rel: 'noopener' }, 'Open it in Patchbay, my helpdesk project')),
  ]);
  $('note-title').style.marginTop = '44px';
  note.setAttribute('aria-labelledby', 'note-title');
  show('end');
}

// ---------- Links ----------

function route() {
  const id = location.hash.match(/^#call=([\w-]+)$/)?.[1];
  if (CALLS.some((c) => c.id === id)) open(id); else home();
}
addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
