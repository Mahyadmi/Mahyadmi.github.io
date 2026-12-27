// The simulated office. Everything the player sees is worked out from this state,
// so a call is only solved when the office really works again.

// Tables that are looked up with typed text, so words like "constructor" must find nothing.
const table = (o = {}) => Object.assign(Object.create(null), o);

export const DOMAIN = 'larkfield.example';
export const INTERNET = table({ 'www.example.com': '203.0.113.80', 'example.com': '203.0.113.80' });
export const PUBLIC_DNS = '8.8.8.8';
const OUTSIDE = new Set([...Object.values(INTERNET), PUBLIC_DNS]);

const person = (name, job, staffNo, groups) => ({ name, job, staffNo, groups: ['Staff', ...groups], locked: false, enabled: true, oldPasswordOn: '' });

const laptop = (name, user, port, mac) => ({
  name, user, port, mac, cable: true, fixed: null, dnsFixed: '', lease: null, hosts: [], cache: table(), spooler: true, stuckJob: false, token: [],
});

export function newOffice() {
  const w = {
    pcs: {
      'LAP-001': laptop('LAP-001', 'ella.brookes', 1, '02-1A-7C-00-10-01'),
      'LAP-004': laptop('LAP-004', 'owen.pritchard', 4, '02-1A-7C-00-10-04'),
      'LAP-009': laptop('LAP-009', 'ruth.salt', 9, '02-1A-7C-00-10-09'),
    },
    users: table({
      'ella.brookes': person('Ella Brookes', 'Sales', '4417', ['Sales']),
      'owen.pritchard': person('Owen Pritchard', 'Finance', '4082', ['Finance']),
      'ruth.salt': person('Ruth Salt', 'Warehouse', '4260', ['Warehouse']),
      'marcus.reid': person('Marcus Reid', 'Finance Director', '4003', ['Finance', 'Directors']),
    }),
    ports: { 1: 10, 4: 10, 9: 10 },
    dhcp: { first: 100, last: 119, leases: {} },
    dns: table({ dc01: '10.20.0.10', files: '10.20.0.20', intranet: '10.20.0.30', printer: '10.20.0.50' }),
    servers: { dc01: '10.20.0.10', files: '10.20.0.20', intranet: '10.20.0.30' },
    printer: '10.20.0.50',
    gateway: '10.20.0.1',
    shares: table({ finance: 'Finance', sales: 'Sales', public: 'Staff' }),
  };
  for (const pc of Object.values(w.pcs)) { renew(w, pc); signIn(w, pc); }
  return w;
}

const net = (ip) => ip.split('.').slice(0, 3).join('.');
export const isIp = (s) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split('.').every((n) => Number(n) < 256);

// ---------- Addresses ----------

export function release(w, pc) {
  if (pc.lease) delete w.dhcp.leases[pc.lease.ip];
  pc.lease = null;
}

export function renew(w, pc) {
  release(w, pc);
  if (!pc.cable) return;
  if (w.ports[pc.port] === 50) {
    pc.lease = { ip: '10.20.50.23', gateway: '10.20.50.1', dns: PUBLIC_DNS };
    return;
  }
  for (let n = w.dhcp.first; n <= w.dhcp.last; n++) {
    const ip = `10.20.0.${n}`;
    if (w.dhcp.leases[ip]) continue;
    w.dhcp.leases[ip] = { who: pc.name, active: true };
    pc.lease = { ip, gateway: w.gateway, dns: w.servers.dc01, suffix: DOMAIN };
    return;
  }
}

/** What the laptop is really using now, or null when no cable is connected. */
export function config(w, pc) {
  if (!pc.cable) return null;
  const own = `169.254.${pc.port * 11 + 40}.${pc.port * 7 + 3}`;
  const base = pc.fixed
    ? { ...pc.fixed, automatic: false }
    : pc.lease
      ? { ...pc.lease, automatic: true }
      : { ip: own, gateway: '', dns: '', automatic: true, selfMade: true };
  if (pc.dnsFixed) base.dns = pc.dnsFixed;
  if (pc.fixed && usedByOther(w, pc, base.ip)) return { ...base, duplicate: base.ip, ip: own, gateway: '', selfMade: true };
  return base;
}

function usedByOther(w, pc, ip) {
  if ([w.printer, w.gateway, ...Object.values(w.servers)].includes(ip)) return true;
  const lease = w.dhcp.leases[ip];
  return Boolean(lease?.active && lease.who !== pc.name);
}

// ---------- Reaching other machines ----------

/** Follows a packet from the laptop to an address. Returns { ok } or { ok: false, why }. */
export function reach(w, pc, ip) {
  if (ip === '127.0.0.1') return { ok: true, hops: [ip] };
  const c = config(w, pc);
  if (!c) return { ok: false, why: 'no-link' };
  if (ip === c.ip) return { ok: true, hops: [ip] };
  const guest = w.ports[pc.port] === 50;

  if (net(ip) === net(c.ip)) {
    const here = guest ? ['10.20.50.1'] : [w.gateway, w.printer, ...Object.values(w.servers)];
    const colleague = !guest && Object.values(w.pcs).some((p) => p !== pc && config(w, p)?.ip === ip);
    return here.includes(ip) || colleague ? { ok: true, hops: [ip] } : { ok: false, why: 'no-answer', from: c.ip };
  }

  if (!c.gateway) return { ok: false, why: 'no-route' };
  if (c.gateway !== (guest ? '10.20.50.1' : w.gateway)) return { ok: false, why: 'no-answer', from: c.ip };
  if (OUTSIDE.has(ip)) return { ok: true, hops: [c.gateway, '198.51.100.1', ip] };
  return { ok: false, why: 'timed-out', hops: [c.gateway] };
}

export const fullName = (name) => (name.includes('.') ? name : `${name}.${DOMAIN}`).toLowerCase();

/** Asks a DNS server directly. This is what nslookup does: no hosts file, no saved answers. */
export function askDns(w, pc, name, server = config(w, pc)?.dns) {
  if (!server) return { why: 'no-server' };
  const isOurs = server === w.servers.dc01;
  if (!reach(w, pc, server).ok || !(isOurs || server === PUBLIC_DNS)) return { why: 'no-reply', server };
  const full = fullName(name);
  const inside = full.endsWith(`.${DOMAIN}`) && w.dns[full.slice(0, -DOMAIN.length - 1)];
  const ip = (isOurs && inside) || INTERNET[full];
  return ip ? { ip, server, full } : { why: 'not-found', server, full };
}

/** Finds an address the way Windows programs do: hosts file, saved answers, then DNS. */
export function resolve(w, pc, name) {
  if (isIp(name)) return { ip: name, full: name };
  if (name.toLowerCase() === 'localhost') return { ip: '127.0.0.1', full: 'localhost' };
  const full = fullName(name);
  const line = pc.hosts.find((h) => fullName(h.name) === full);
  if (line) return { ip: line.ip, full, from: 'hosts file' };
  if (pc.cache[full]) return { ip: pc.cache[full], full, from: 'saved answer' };
  const answer = askDns(w, pc, name);
  if (answer.ip) pc.cache[full] = answer.ip;
  return answer.ip ? { ip: answer.ip, full, from: 'DNS' } : { ...answer, full };
}

// ---------- Things people do at work ----------

export function browse(w, pc, name) {
  const found = resolve(w, pc, name);
  if (!found.ip) return { ok: false, text: `This site can't be reached. The address of ${found.full} could not be found.` };
  if (!reach(w, pc, found.ip).ok) return { ok: false, text: `This site can't be reached. ${found.full} took too long to respond.` };
  const right = found.full === `intranet.${DOMAIN}` ? w.servers.intranet : INTERNET[found.full];
  return found.ip === right ? { ok: true, text: `${found.full} opened normally.` } : { ok: false, text: `This site can't be reached. ${found.full} refused to connect.` };
}

export function openShare(w, pc, share) {
  const path = `\\\\files\\${share}`;
  const found = resolve(w, pc, 'files');
  if (!found.ip || found.ip !== w.servers.files || !reach(w, pc, found.ip).ok) return { ok: false, text: `Windows cannot access ${path}. The network path was not found.` };
  if (w.users[pc.user].locked) return { ok: false, text: 'The referenced account is currently locked out and may not be logged on to.' };
  const group = w.shares[share];
  if (!group) return { ok: false, text: 'The network name cannot be found.' };
  return pc.token.includes(group) ? { ok: true, text: `${path} opened normally.` } : { ok: false, text: `${path} is not accessible. Access is denied.` };
}

export function print(w, pc) {
  if (!pc.spooler) return { ok: false, text: 'The print spooler service is not running.' };
  if (pc.stuckJob) return { ok: false, text: 'The page joined the queue, behind a job that shows an error. Nothing came out.' };
  const found = resolve(w, pc, 'printer');
  if (found.ip !== w.printer || !reach(w, pc, found.ip).ok) return { ok: false, text: 'Windows cannot connect to the printer.' };
  return { ok: true, text: 'The test page printed.' };
}

export function signIn(w, pc) {
  const user = w.users[pc.user];
  if (!user.enabled) return { ok: false, text: 'Your account has been disabled. Please see your system administrator.' };
  if (user.locked) return { ok: false, text: 'The referenced account is currently locked out and may not be logged on to.' };
  pc.token = [...user.groups];
  return { ok: true, text: `${user.name} signed in.` };
}

/** Unlocking is not enough while another device keeps trying an old password. */
export function unlock(user) { user.locked = false; }
export function timePasses(w) {
  for (const user of Object.values(w.users)) if (user.oldPasswordOn) user.locked = true;
}
