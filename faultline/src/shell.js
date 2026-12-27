// A small command line. Output follows the layout of the Windows tools, and every
// line is worked out from the office, not written in advance.
import { DOMAIN, askDns, browse, config, fullName, isIp, openShare, reach, release, renew, resolve } from './office.js';

const row = (label, value) => `   ${`${label} `.padEnd(34, '. ')}: ${value}`;
const words = (line) => (line.match(/"[^"]*"|\S+/g) ?? []).map((s) => s.replace(/^"|"$/g, ''));

export const PC_COMMANDS = [
  ['ipconfig /all', 'Show the network settings'],
  ['ping intranet', 'Test whether a computer answers'],
  ['nslookup intranet', 'Ask the DNS server for an address'],
  ['tracert www.example.com', 'Show each step on the way'],
  ['ipconfig /release', 'Give the address back'],
  ['ipconfig /renew', 'Ask for a new address'],
  ['ipconfig /flushdns', 'Forget saved DNS answers'],
  ['ipconfig /displaydns', 'Show saved DNS answers'],
  ['type hosts', 'Read the hosts file'],
  ['dir \\\\files\\public', 'Open a shared folder'],
  ['whoami /groups', 'Show the groups this sign-in has'],
  ['net user ella.brookes /domain', 'Show details of an account'],
  ['Get-Service spooler', 'Check the print service'],
  ['Get-PrintJob', 'Show the print queue'],
  ['net stop spooler', 'Stop the print service'],
  ['net start spooler', 'Start the print service'],
  ['Restart-Service spooler', 'Restart the print service'],
];

export const DC_COMMANDS = [
  ['Get-ADUser ella.brookes', 'Show an account'],
  ['Search-ADAccount -LockedOut', 'List locked accounts'],
  ['Get-WinEvent 4740', 'See which device locked an account'],
  ['Unlock-ADAccount ella.brookes', 'Unlock an account'],
  ['Set-ADAccountPassword ella.brookes', 'Reset a password'],
  ['Get-ADGroupMember Finance', 'List the people in a group'],
  ['Add-ADGroupMember Finance -Members ella.brookes', 'Add someone to a group'],
  ['Get-DhcpServerv4ScopeStatistics', 'See how many addresses are free'],
  ['Get-DhcpServerv4Lease', 'List who has each address'],
  ['Get-DnsServerResourceRecord', 'List the DNS records'],
  ['ping intranet', 'Test whether a computer answers'],
];

const closest = (name, list) => list.find((c) => c[0].toLowerCase().startsWith(name.slice(0, 3)))?.[0];

/** Runs one line. Returns { out, tests, change }: what to print, what it proved, and what it changed. */
export function run(w, pc, line, where = 'pc') {
  const [first = '', ...args] = words(line.trim());
  const name = first.toLowerCase().replace(/\.exe$/, '');
  const list = where === 'dc' ? DC_COMMANDS : PC_COMMANDS;
  if (!name) return { out: '' };
  if (name === 'help' || name === '?') return { out: list.map(([c, d]) => `${c.padEnd(38)} ${d}`).join('\n') };
  const [here, other] = where === 'dc' ? [dc, pcCommands] : [pcCommands, dc];
  const command = Object.hasOwn(here, name) && here[name];
  if (command) return command(w, pc, args, line);
  if (Object.hasOwn(other, name)) return { out: `${first} belongs on the ${where === 'dc' ? "caller's laptop" : 'server DC01'}. Switch the command line to use it.` };
  const guess = closest(name, list);
  return { out: `'${first}' is not recognized as a command here.${guess ? ` Did you mean: ${guess}` : ''}\nType help to see the commands you can use.` };
}

const pcCommands = {
  hostname: (w, pc) => ({ out: pc.name }),

  whoami: (w, pc, [flag]) => ({ out: /^\/groups$/i.test(flag ?? '')
    ? `Groups in this sign-in for ${pc.user}\n${pc.token.map((g) => `   LARKFIELD\\${g}`).join('\n') || '   none'}`
    : `larkfield\\${pc.user}`, tests: true }),

  ipconfig(w, pc, [flag = '']) {
    const f = flag.toLowerCase();
    if (f === '/flushdns') { pc.cache = {}; return { out: 'Windows IP Configuration\n\nSuccessfully flushed the DNS Resolver Cache.', change: 'Cleared the saved DNS answers' }; }
    if (f === '/displaydns') return { out: `Windows IP Configuration\n\n${[...pc.hosts.map((h) => [fullName(h.name), `${h.ip} (from the hosts file)`]), ...Object.entries(pc.cache)].map(([n, ip]) => `   ${n}\n${row('A (Host) Record', ip)}`).join('\n\n') || '   No saved answers.'}`, tests: true };
    if (f === '/release' || f === '/renew') {
      if (!pc.cable) return { out: `Windows IP Configuration\n\nNo operation can be performed on Ethernet while it has its media disconnected.`, tests: true };
      if (pc.fixed) return { out: 'Windows IP Configuration\n\nThe operation failed as no adapter is in the state permissible for this operation.', tests: true };
      if (f === '/release') { release(w, pc); return { out: 'Windows IP Configuration\n\nThe address was given back.', change: 'Released the address' }; }
      renew(w, pc);
      if (!pc.lease) return { out: 'Windows IP Configuration\n\nAn error occurred while renewing interface Ethernet : unable to contact your DHCP server. Request has timed out.', tests: true };
      return { out: pcCommands.ipconfig(w, pc, []).out, change: 'Asked for a new address' };
    }
    if (f && f !== '/all') return { out: 'Error: unrecognized or incomplete command line.\nTry: ipconfig, ipconfig /all, /release, /renew, /flushdns or /displaydns' };
    const c = config(w, pc);
    const all = f === '/all';
    const lines = ['Windows IP Configuration', '', ...(all ? [row('Host Name', pc.name), ''] : []), 'Ethernet adapter Ethernet:', ''];
    if (!c) return { out: [...lines, row('Media State', 'Media disconnected'), ...(all ? [row('Physical Address', pc.mac)] : [])].join('\n'), tests: true };
    lines.push(row('Connection-specific DNS Suffix', c.suffix ?? ''));
    if (all) lines.push(row('Physical Address', pc.mac), row('DHCP Enabled', c.automatic ? 'Yes' : 'No'));
    if (c.duplicate) lines.push(row('IPv4 Address', `${c.duplicate}(Duplicate)`));
    lines.push(row(c.selfMade ? 'Autoconfiguration IPv4 Address' : 'IPv4 Address', c.ip), row('Subnet Mask', c.selfMade ? '255.255.0.0' : '255.255.255.0'), row('Default Gateway', c.gateway));
    if (all && c.automatic && !c.selfMade) lines.push(row('DHCP Server', c.gateway === w.gateway ? w.servers.dc01 : c.gateway));
    if (all) lines.push(row('DNS Servers', c.dns));
    return { out: lines.join('\n'), tests: true };
  },

  ping(w, pc, args) {
    const target = args.find((a) => !/^[-/]/.test(a));
    if (!target) return { out: 'Usage: ping name or address' };
    const found = resolve(w, pc, target);
    if (!found.ip) return { out: `Ping request could not find host ${target}. Please check the name and try again.`, tests: true, saw: { target, ok: false } };
    const r = reach(w, pc, found.ip);
    const reply = r.ok ? `Reply from ${found.ip}: bytes=32 time=${r.hops.length > 1 ? 14 : 1}ms TTL=${r.hops.length > 1 ? 54 : 128}`
      : { 'no-link': 'PING: transmit failed. General failure.', 'no-route': 'PING: transmit failed. General failure.', 'no-answer': `Reply from ${r.from}: Destination host unreachable.`, 'timed-out': 'Request timed out.' }[r.why];
    const got = r.ok || r.why === 'no-answer' ? 4 : 0;
    return {
      out: `Pinging ${isIp(target) ? target : `${found.full} [${found.ip}]`} with 32 bytes of data:\n${Array(4).fill(reply).join('\n')}\n\nPing statistics for ${found.ip}:\n    Packets: Sent = 4, Received = ${got}, Lost = ${4 - got} (${got ? 0 : 100}% loss),`,
      tests: true, saw: { target: found.ip, ok: r.ok },
    };
  },

  nslookup(w, pc, [name, server]) {
    if (!name) return { out: 'Usage: nslookup name [server]' };
    let at = server;
    if (server && !isIp(server)) at = resolve(w, pc, server).ip;
    const a = askDns(w, pc, name, at);
    if (a.why === 'no-server') return { out: '*** No DNS servers are set on this laptop.', tests: true };
    if (a.why === 'no-reply') return { out: `DNS request timed out.\n    timeout was 2 seconds.\nServer:  UnKnown\nAddress:  ${a.server}\n\n*** Request to UnKnown timed-out`, tests: true, saw: { target: a.server, ok: false } };
    const from = a.server === w.servers.dc01 ? `dc01.${DOMAIN}` : 'dns.google';
    const head = `Server:  ${from}\nAddress:  ${a.server}\n\n`;
    return { out: head + (a.ip ? `Name:    ${a.full}\nAddress:  ${a.ip}` : `*** ${from} can't find ${name}: Non-existent domain`), tests: true, saw: { target: a.server, ok: true } };
  },

  tracert(w, pc, args) {
    const target = args.find((a) => !/^[-/]/.test(a));
    if (!target) return { out: 'Usage: tracert name or address' };
    const found = resolve(w, pc, target);
    if (!found.ip) return { out: `Unable to resolve target system name ${target}.`, tests: true };
    const r = reach(w, pc, found.ip);
    const hops = (r.hops ?? []).map((h, i) => `  ${i + 1}     ${i * 6 + 1} ms     ${i * 6 + 1} ms     ${i * 6 + 1} ms  ${h}`);
    if (!r.ok) hops.push(r.why === 'timed-out' ? `  ${hops.length + 1}     *        *        *     Request timed out.` : `  1  ${r.from ? `${r.from}  reports: Destination host unreachable.` : 'General failure.'}`);
    return { out: `Tracing route to ${found.full} [${found.ip}]\nover a maximum of 30 hops:\n\n${hops.join('\n')}\n\nTrace complete.`, tests: true, saw: { target: found.ip, ok: r.ok } };
  },

  type(w, pc, [path = '']) {
    if (!/hosts$/i.test(path)) return { out: 'The system cannot find the file specified. The one worth reading here is: type hosts' };
    return { out: ['# C:\\Windows\\System32\\drivers\\etc\\hosts', '# Names listed here are used before DNS is asked.', '', ...pc.hosts.map((h) => `${h.ip.padEnd(16)}${h.name}${h.note ? `   # ${h.note}` : ''}`)].join('\n'), tests: true };
  },

  dir(w, pc, [path = '']) {
    const share = path.match(/^\\\\files(?:\.larkfield\.example)?\\(\w+)/i)?.[1]?.toLowerCase();
    if (!share) return { out: `Try a shared folder: ${Object.keys(w.shares).map((s) => `\\\\files\\${s}`).join(', ')}` };
    const r = openShare(w, pc, share);
    return { out: r.text, tests: true, saw: { target: 'files', ok: r.ok } };
  },

  curl(w, pc, [url = '']) {
    const host = url.replace(/^https?:\/\//i, '').split('/')[0];
    if (!host) return { out: 'Usage: curl name' };
    const r = browse(w, pc, host);
    return { out: r.text, tests: true, saw: { target: host, ok: r.ok } };
  },

  net(w, pc, args) {
    const [verb = '', what = ''] = args.map((a) => a.toLowerCase());
    if (verb === 'user') return account(w, what);
    if ((verb === 'start' || verb === 'stop') && what === 'spooler') return spooler(pc, verb);
    return { out: 'Try: net start spooler, net stop spooler, or net user ella.brookes /domain' };
  },

  'get-service': (w, pc) => ({ out: `Status   Name       DisplayName\n------   ----       -----------\n${(pc.spooler ? 'Running' : 'Stopped').padEnd(9)}Spooler    Print Spooler`, tests: true }),
  'start-service': (w, pc) => spooler(pc, 'start'),
  'stop-service': (w, pc) => spooler(pc, 'stop'),
  'restart-service'(w, pc) {
    pc.spooler = true;
    return { out: `WARNING: Waiting for service 'Print Spooler (Spooler)' to start...\nThe service is running.${pc.stuckJob ? '\nThe queue still has the same job in it.' : ''}`, change: 'Restarted the print spooler' };
  },
  'get-printjob': (w, pc) => ({ out: pc.stuckJob ? 'Id   Document               Status\n--   --------               ------\n12   Site plan A0.pdf       Error, Printing\n13   Delivery notes.docx    Waiting' : 'There are no print jobs.', tests: true }),
};

function spooler(pc, verb) {
  const start = verb === 'start';
  if (pc.spooler === start) return { out: `The Print Spooler service is ${start ? 'already running' : 'not started'}.` };
  pc.spooler = start;
  return { out: `The Print Spooler service was ${start ? 'started' : 'stopped'} successfully.`, change: `${start ? 'Started' : 'Stopped'} the print spooler` };
}

const findUser = (w, args) => args.map((a) => a.toLowerCase()).find((a) => w.users[a]);
const noUser = (w) => ({ out: `Cannot find that account. Accounts here: ${Object.keys(w.users).join(', ')}` });

function account(w, id) {
  const u = w.users[id];
  if (!u) return noUser(w);
  return { out: [`User name                    ${id}`, `Full Name                    ${u.name}`, `Account active               ${u.locked ? 'Locked' : u.enabled ? 'Yes' : 'No'}`, `Global Group memberships     ${u.groups.map((g) => `*${g}`).join('  ')}`].join('\n'), tests: true };
}

function serverPing(w, pc, args) {
  const target = args.find((a) => !/^[-/]/.test(a)) ?? '';
  const full = fullName(target);
  const ip = isIp(target) ? target : w.dns[full.replace(`.${DOMAIN}`, '')];
  if (!ip) return { out: `Ping request could not find host ${target}. Please check the name and try again.`, tests: true };
  const ok = [w.printer, w.gateway, ...Object.values(w.servers)].includes(ip) || Object.values(w.pcs).some((p) => config(w, p)?.ip === ip && w.ports[p.port] === 10);
  return { out: `Pinging ${ip} from DC01:\n${ok ? `Reply from ${ip}: bytes=32 time<1ms TTL=128` : `Reply from ${w.servers.dc01}: Destination host unreachable.`}`, tests: true };
}

const dc = {
  ping: serverPing,
  hostname: () => ({ out: 'DC01' }),
  'get-aduser': (w, pc, args) => {
    const id = findUser(w, args);
    const u = w.users[id];
    return u ? { out: [`Name           : ${u.name}`, `Title          : ${u.job}`, `EmployeeNumber : ${u.staffNo}`, `SamAccountName : ${id}`, `Enabled        : ${u.enabled}`, `LockedOut      : ${u.locked}`, `MemberOf       : ${u.groups.join(', ')}`].join('\n'), tests: true } : noUser(w);
  },
  'search-adaccount': (w) => ({ out: Object.entries(w.users).filter(([, u]) => u.locked).map(([id, u]) => `${u.name.padEnd(18)}${id.padEnd(18)}LockedOut: True`).join('\n') || 'No accounts are locked.', tests: true }),
  'get-winevent': (w) => ({ out: Object.entries(w.users).filter(([, u]) => u.oldPasswordOn).map(([id, u]) => `Id 4740  A user account was locked out.\n   Account Name         : ${id}\n   Caller Computer Name : ${u.oldPasswordOn}`).join('\n') || 'No account lockout events today.', tests: true }),
  'unlock-adaccount': (w, pc, args) => {
    const id = findUser(w, args);
    if (!id) return noUser(w);
    w.users[id].locked = false;
    return { out: `${id} is unlocked.`, change: `Unlocked ${id}`, account: id };
  },
  'set-adaccountpassword': (w, pc, args) => {
    const id = findUser(w, args);
    return id ? { out: `A temporary password was set for ${id}. They must change it when they next sign in.`, change: `Reset the password for ${id}`, account: id, reset: id } : noUser(w);
  },
  'get-adgroupmember': (w, pc, args) => {
    const g = group(w, args);
    return g ? { out: Object.entries(w.users).filter(([, u]) => u.groups.includes(g)).map(([id, u]) => `${u.name.padEnd(18)}${id}`).join('\n'), tests: true } : { out: 'Groups here: Staff, Sales, Finance, Warehouse, Directors' };
  },
  'add-adgroupmember': (w, pc, args) => {
    const g = group(w, args);
    const id = findUser(w, args);
    if (!g || !id) return { out: 'Usage: Add-ADGroupMember Finance -Members ella.brookes' };
    if (!w.users[id].groups.includes(g)) w.users[id].groups.push(g);
    return { out: `${id} is now in ${g}. It takes effect the next time they sign in.`, change: `Added ${id} to ${g}`, account: id, access: g };
  },
  'get-dhcpserverv4scopestatistics': (w) => {
    const size = w.dhcp.last - w.dhcp.first + 1;
    const used = Object.keys(w.dhcp.leases).length;
    return { out: `ScopeId      Free   InUse   PercentageInUse\n-------      ----   -----   ---------------\n10.20.0.0    ${String(size - used).padEnd(7)}${String(used).padEnd(8)}${Math.round((used / size) * 100)}`, tests: true };
  },
  'get-dhcpserverv4lease': (w) => ({ out: Object.entries(w.dhcp.leases).map(([ip, l]) => `${ip.padEnd(14)}${l.who.padEnd(20)}${l.active ? 'Active' : 'Not seen for 6 days'}`).join('\n') || 'No leases.', tests: true }),
  'get-dnsserverresourcerecord': (w) => ({ out: Object.entries(w.dns).map(([n, ip]) => `${n.padEnd(12)}A     ${ip}`).join('\n'), tests: true }),
};

const group = (w, args) => ['Staff', 'Sales', 'Finance', 'Warehouse', 'Directors'].find((g) => args.some((a) => a.toLowerCase() === g.toLowerCase()));
