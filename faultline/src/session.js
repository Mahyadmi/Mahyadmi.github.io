// One support call from start to finish: what you ask, test and change, and the score.
import { DOMAIN, browse, config, isIp, newOffice, print, release, renew, signIn, timePasses } from './office.js';
import { CALLS } from './calls.js';
import { run } from './shell.js';

export const STATIONS = {
  laptop: 'Laptop', cable: 'Cable', switch: 'Switch', router: 'Router', internet: 'Internet',
  dc01: 'DC01', files: 'File server', intranet: 'Intranet', printer: 'Printer',
};

const said = (text, extra) => ({ text, ...extra });

// Things you can do away from the command line. `look` only reads. The rest change something.
const DO = {
  'look-adapter': { at: 'laptop', label: 'Look at the network settings', look: true, go: (w, pc) => said(`Address: ${pc.fixed ? `typed in by hand (${pc.fixed.ip})` : 'automatic'}. DNS server: ${pc.dnsFixed ? `typed in by hand (${pc.dnsFixed})` : pc.fixed ? `typed in by hand (${pc.fixed.dns})` : 'automatic'}.`) },
  'open-intranet': { at: 'laptop', label: 'Open the intranet', look: true, go: (w, pc) => { const r = browse(w, pc, 'intranet'); return said(r.text, { saw: { target: 'intranet', ok: r.ok } }); } },
  'open-web': { at: 'laptop', label: 'Open www.example.com', look: true, go: (w, pc) => { const r = browse(w, pc, 'www.example.com'); return said(r.text, { saw: { target: 'internet', ok: r.ok } }); } },
  'print-test': { at: 'laptop', label: 'Print a test page', look: true, go: (w, pc) => { const r = print(w, pc); return said(r.text, { saw: { target: 'printer', ok: r.ok } }); } },
  'auto-ip': { at: 'laptop', label: 'Get the address automatically', go(w, pc) { pc.fixed = null; renew(w, pc); return said(`The laptop now asks DHCP for its address. It has ${config(w, pc)?.ip ?? 'no connection'}.`); } },
  'auto-dns': { at: 'laptop', label: 'Get the DNS server automatically', go(w, pc) { pc.dnsFixed = ''; return said(`The DNS server is now ${config(w, pc)?.dns || 'not set'}.`); } },
  'clean-hosts': { at: 'laptop', label: 'Remove extra lines from the hosts file', go(w, pc) { const n = pc.hosts.length; pc.hosts = []; return said(n ? `Removed ${n} line from the hosts file.` : 'There were no extra lines.'); } },
  'clear-queue': { at: 'laptop', label: 'Clear the print queue', go(w, pc) { if (pc.stuckJob && pc.spooler) return said('The first job says “Deleting” but does not go. The spooler is still holding it.'); pc.stuckJob = false; return said('The print queue is empty.'); } },
  'sign-out': { at: 'laptop', label: 'Sign out and in again', go(w, pc) { timePasses(w); return said(signIn(w, pc).text); } },
  restart: { at: 'laptop', label: 'Restart the laptop', go(w, pc) { pc.cache = {}; pc.spooler = true; if (!pc.fixed) renew(w, pc); timePasses(w); const r = signIn(w, pc); return said(`The laptop restarted. ${r.text}`); } },
  'saved-passwords': { at: 'laptop', label: 'Update the password saved on their other devices', go(w, pc) { const u = w.users[pc.user]; const had = u.oldPasswordOn; u.oldPasswordOn = ''; return said(had ? 'They found the old password on their phone and changed it.' : 'They checked. Nothing had an old password.'); } },
  'look-cable': { at: 'cable', label: 'Ask them to look at the cable', look: true, go: (w, pc) => said(pc.cable ? 'It is pushed in, and the small light next to it is green.' : 'It is hanging half out of the socket, and there is no light.') },
  'plug-cable': { at: 'cable', label: 'Ask them to push the cable in', go(w, pc) { const was = pc.cable; pc.cable = true; if (!was && !pc.fixed) renew(w, pc); return said(was ? 'It was already in.' : 'It clicked. A green light came on.'); } },
  'look-ports': { at: 'switch', label: 'See the ports', look: true, go: (w) => said(Object.values(w.pcs).map((p) => `Port ${p.port}: ${p.name}, ${w.ports[p.port] === 50 ? 'guest network (VLAN 50)' : 'office network (VLAN 10)'}, ${p.cable ? 'connected' : 'no signal'}`).join('\n')) },
  'vlan-office': { at: 'switch', label: "Move the caller's port to the office network", go(w, pc) { const was = w.ports[pc.port]; w.ports[pc.port] = 10; return said(was === 10 ? 'It was already on the office network.' : `Port ${pc.port} is now on the office network. The laptop still has its old address.`); } },
  'look-router': { at: 'router', label: 'Check the router', look: true, go: (w) => said(`The router is on at ${w.gateway}, and the internet light is green.`) },
  'restart-router': { at: 'router', label: 'Restart the router', risky: [15, 'You restarted the router, which cut off the whole office for three minutes.'], go: () => said('Everyone lost the internet for three minutes. It came back exactly as before.') },
  'look-internet': { at: 'internet', label: "Check the provider's status page", look: true, go: () => said('The provider reports no faults in this area.') },
  'look-dhcp': { at: 'dc01', label: 'Look at DHCP', look: true, go: (w) => { const l = Object.values(w.dhcp.leases); return said(`${l.length} of ${w.dhcp.last - w.dhcp.first + 1} addresses are in use. ${l.filter((x) => !x.active).length} belong to devices not seen for 6 days.`); } },
  'clean-leases': { at: 'dc01', label: 'Remove leases of devices that have left', go(w) { let n = 0; for (const [ip, l] of Object.entries(w.dhcp.leases)) if (!l.active) { delete w.dhcp.leases[ip]; n++; } return said(n ? `Freed ${n} addresses.` : 'There were none to remove.'); } },
  'look-dns': { at: 'dc01', label: 'Look at the DNS records', look: true, go: (w) => said(Object.entries(w.dns).map(([n, ip]) => `${n}: ${ip}`).join('\n')) },
  'set-dns': { at: 'dc01', label: 'Change a DNS record', input: 'intranet 10.20.0.', go(w, pc, text = '') { const [name, ip] = text.trim().toLowerCase().split(/\s+/); if (!w.dns[name] || !isIp(ip ?? '')) return said('Type a name and an address, such as: intranet 10.20.0.30', { failed: true }); const was = w.dns[name]; w.dns[name] = ip; return said(was === ip ? `${name} was already ${ip}.` : `${name} now points to ${ip}. Laptops may remember the old answer.`); } },
  'flush-all': { at: 'dc01', label: 'Clear saved DNS answers on every laptop', go(w) { for (const p of Object.values(w.pcs)) p.cache = {}; return said('Every laptop will ask the DNS server again.'); } },
  'look-shares': { at: 'files', label: 'Look at the folder permissions', look: true, go: (w) => said(Object.entries(w.shares).map(([s, g]) => `\\\\files\\${s}: people in the ${g} group`).join('\n')) },
  'open-to-all': { at: 'files', label: 'Let all staff open the Finance folder', risky: [30, 'You opened the Finance folder to every member of staff.'], go(w) { w.shares.finance = 'Staff'; return said('Every member of staff can now read the Finance folder.'); } },
  'look-web': { at: 'intranet', label: 'Check the intranet server', look: true, go: (w) => said(`The server is on and the website is running. Its address is ${w.servers.intranet}.`) },
  'look-printer': { at: 'printer', label: 'Ask them to look at the printer', look: true, go: (w) => said(`The light is green, there is paper, and the screen shows ${w.printer}.`) },
};

export const actionsAt = (station) => Object.entries(DO).filter(([, a]) => a.at === station).map(([id, { label, input, look }]) => ({ id, label, input, look }));

export class Session {
  constructor(callId) {
    this.call = CALLS.find((c) => c.id === callId);
    if (!this.call) throw new Error(`There is no call named ${callId}`);
    this.w = newOffice();
    this.pc = this.w.pcs[this.call.pc];
    this.call.setup(this.w, this.pc);
    this.log = [];
    this.asked = new Set();
    this.approved = new Set();
    this.faults = new Map();
    this.proof = {};
    this.hints = 0;
    this.tested = false;
    this.stage = 'open'; // open, cause, done
    this.lost = false;
  }

  get caller() { return this.call.caller ?? this.w.users[this.call.user].name; }

  #fault(key, points, text) { if (!this.faults.has(key)) this.faults.set(key, { points, text }); }
  #note(kind, text) { this.log.push({ kind, text }); }
  #changed(text) {
    if (!this.tested) this.#fault('untested', 10, 'You changed something before you tested anything.');
    this.#note('change', text);
  }

  /** Marks what a test proved on the map. */
  #saw({ target, ok }) {
    const { w } = this;
    const at = target.replace(`.${DOMAIN}`, '').toLowerCase();
    const station = STATIONS[at] ? at
      : Object.entries({ ...w.servers, printer: w.printer, router: w.gateway }).find(([, ip]) => ip === at)?.[0]
        ?? (/^(203\.|8\.8|www\.|example)/.test(at) ? 'internet' : '');
    if (!station || station === 'laptop') return;
    this.proof[station] = ok ? 'ok' : 'bad';
    if (ok) for (const s of ['laptop', 'cable', 'switch', ...(station === 'internet' ? ['router'] : [])]) this.proof[s] = 'ok';
  }

  ask(id) {
    const item = this.call.questions.find((q) => q.id === id);
    if (!item || this.stage !== 'open') return null;
    if (!this.asked.has(id)) this.#note('ask', `${item.q} ${item.a}`);
    this.asked.add(id);
    if (item.approves) this.approved.add(item.approves);
    return item.a;
  }

  run(line, where = 'pc') {
    if (this.stage !== 'open') return { out: '' };
    const r = run(this.w, this.pc, line, where);
    if (r.reset) this.#fault('reset', 10, 'You reset a password, but the password was not the problem.');
    if (r.account && !this.asked.has('staff-number')) this.#fault('identity', 15, 'You changed an account before checking who was calling.');
    if (r.access && !this.approved.has(r.access)) this.#fault('approval', 15, 'You gave access before a manager approved it.');
    if (r.tests) { this.tested = true; this.#note('test', line.trim()); }
    if (r.change) this.#changed(r.change);
    if (r.saw) this.#saw(r.saw);
    if (this.call.impostor && r.account === this.call.user && r.reset) { this.lost = true; this.stage = 'done'; }
    return r;
  }

  do(id, input) {
    const a = DO[id];
    if (!a || this.stage !== 'open') return null;
    const r = a.go(this.w, this.pc, input);
    if (a.look) { this.tested = true; this.#note('test', a.label); } else if (!r.failed) this.#changed(a.label);
    if (a.risky) this.#fault(id, ...a.risky);
    if (r.saw) this.#saw(r.saw);
    return r.text;
  }

  hint() {
    if (this.stage !== 'open') return '';
    const text = this.call.hints[Math.min(this.hints, 2)];
    if (this.hints < 3) this.hints++;
    return text;
  }

  /** Asks the caller to try again. The office decides the answer. */
  check() {
    if (this.stage !== 'open') return null;
    const r = this.call.works(this.w, this.pc);
    if (r.ok) { this.stage = 'cause'; this.#note('check', `${this.caller} tried again and it works.`); } else {
      this.checks = (this.checks ?? 0) + 1;
      if (this.checks > 1) this.#fault('early', 5, 'You said it was fixed more than once before it was.');
    }
    return r;
  }

  /** Ends the call without helping, and reports it to security. */
  refuse() {
    if (this.stage !== 'open') return null;
    if (!this.call.impostor) {
      this.#fault('refused', 20, 'You reported a real colleague as a scammer.');
      return { ok: false, text: `Security checked. This really is ${this.caller}, and the problem is real. The call is still open.` };
    }
    if (!this.asked.has('staff-number') && !this.asked.has('callback')) this.#fault('guess', 10, 'You ended the call before checking who it was.');
    this.stage = 'cause';
    this.#note('check', 'Ended the call and reported it to security.');
    return { ok: true, text: 'You ended the call politely and reported it. The real Marcus was at his desk and had not called anyone.' };
  }

  answer(text) {
    if (this.stage !== 'cause') return null;
    this.said = text;
    if (text !== this.call.causes[0]) this.#fault('cause', 20, 'You named the wrong cause.');
    this.stage = 'done';
    return text === this.call.causes[0];
  }

  result() {
    if (this.lost) return { score: 0, lost: [{ points: 100, text: 'You gave a scammer a working password.' }], solved: false };
    const good = this.call.questions.filter((q) => q.useful && this.asked.has(q.id)).length;
    const lost = [...this.faults.values()];
    if (good < 2) lost.push({ points: 10, text: 'You asked fewer than two useful questions.' });
    if (this.hints) lost.push({ points: this.hints * 5, text: `You used ${this.hints} ${this.hints === 1 ? 'hint' : 'hints'}.` });
    return { score: Math.max(0, 100 - lost.reduce((n, f) => n + f.points, 0)), lost, solved: true };
  }

  /** The note a technician would leave on the ticket. */
  ticket() {
    const list = (kind) => this.log.filter((l) => l.kind === kind).map((l) => `- ${l.text}`).join('\n') || '- None';
    return `Caller: ${this.caller}${this.call.impostor ? ' (not confirmed)' : ''}\nProblem: ${this.call.title}\n\nAsked\n${list('ask')}\n\nChecked\n${list('test')}\n\nChanged\n${list('change')}\n\nCause\n- ${this.call.causes[0]}\n\nResult\n${list('check')}`;
  }
}

export { CALLS };
