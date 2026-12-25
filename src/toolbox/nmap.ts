/** Writes Nmap commands and reads the results of Nmap. Nothing is run, and no text leaves the browser. */
import { portCount, readPorts, readTarget } from '../engine/nmap';
import { portName } from './netstat';

export type Shell = 'bash' | 'cmd' | 'powershell';
export const TASKS = {
  find: 'Find computers in a network', common: 'Scan the most common ports', ports: 'Scan certain ports', all: 'Scan all TCP ports',
  services: 'Find programs and versions', udp: 'Scan common UDP ports', tls: 'Check the TLS certificate and ciphers', list: 'Only list the addresses, scan nothing',
} as const;
export interface Wish { task: keyof typeof TASKS; targets: string; ports: string; exclude: string; skip: boolean; noNames: boolean; open: boolean; fast: boolean; save: string }

export function buildNmap(w: Wish, shell: Shell): { command: string; notes: string[] } {
  const targets = w.targets.trim().split(/\s+/).filter(Boolean), leave = w.exclude.trim().split(/[\s,]+/).filter(Boolean), notes: string[] = [];
  if (!targets.length) throw new Error('Enter a target, such as 192.168.1.0/24.');
  if (targets.length > 50) throw new Error('Enter at most 50 targets. For more, save them in a file and use -iL.');
  let count = 0, six = 0;
  for (const t of [...targets, ...leave]) {
    const r = readTarget(t);
    if (r.error) throw new Error(r.error.replace(/`/g, ''));
    if (t.startsWith('-')) throw new Error('A target cannot begin with a dash.');
    if (targets.includes(t)) { count += r.count; if (r.kind === 'ipv6') six++; }
  }
  if (six && six < targets.length && targets.some(t => ['address', 'network', 'range'].includes(readTarget(t).kind))) throw new Error('Scan IPv4 and IPv6 addresses with two commands.');
  const args: string[] = [], root = w.task === 'udp', scans = !['find', 'list'].includes(w.task);
  if (w.task === 'find') args.push('-sn');
  if (w.task === 'list') args.push('-sL');
  if (w.task === 'udp') args.push('-sU');
  if (w.task === 'services') args.push('-sV');
  if (w.task === 'tls') args.push('--script', 'ssl-cert,ssl-enum-ciphers');
  if (w.task === 'all') args.push('-p-');
  else if (scans && (w.ports.trim() || w.task === 'ports')) {
    const p = w.ports.replace(/\s+/g, ''), r = readPorts(p);
    if (r.error) throw new Error(r.error.replace(/`/g, ''));
    if (!/^[\w,:[\]*?.-]+$/.test(p)) throw new Error('The ports contain a sign that does not belong there.');
    if (r.parts.some(x => x.proto === 'U') && w.task !== 'udp') throw new Error('For UDP ports, choose “Scan common UDP ports”.');
    if (r.parts.some(x => x.proto && x.proto !== 'U')) throw new Error('Write the ports without T:, S: and P:.');
    args.push('-p', /[[\]*?]/.test(p) ? quote(p, shell) : p);
    if (w.task === 'udp' && portCount(r) > 1000) notes.push('Many UDP ports take hours, because closed ports answer seldom.');
  } else if (w.task === 'tls') args.push('-p', '443');
  else if (w.task === 'udp') args.push('--top-ports', '20');
  if (six) args.push('-6');
  if (w.skip && w.task !== 'list' && w.task !== 'find') args.push('-Pn');
  if (w.noNames) args.push('-n');
  if (w.open && scans) args.push('--open');
  if (w.fast && w.task !== 'list') args.push('-T4');
  if (leave.length) args.push('--exclude', leave.join(','));
  if (w.save.trim()) {
    const f = w.save.trim();
    if (/[\r\n"%!]/.test(f)) throw new Error('The file name contains a sign that does not belong there.');
    if (f.startsWith('-')) throw new Error('The file name cannot begin with a dash.');
    args.push('-oA', /^[\w./\\-]+$/.test(f) && !(shell === 'bash' && f.includes('\\')) ? f : quote(f, shell));
    notes.push(`This saves \`${f}.nmap\`, \`${f}.xml\` and \`${f}.gnmap\`, and replaces older files with these names.`);
  }
  for (const t of targets) args.push(t.includes('*') ? quote(t, shell) : t);
  if (root) notes.push(shell === 'bash' ? 'A UDP scan needs root rights.' : 'A UDP scan needs Npcap, which the setup of Nmap installs.');
  if (w.task === 'find') notes.push(shell === 'bash' ? 'With `sudo`, Nmap finds more computers in the local network, because it can ask with ARP.' : 'Computers that block all requests can be missing.');
  if (w.task === 'common' && !w.ports.trim()) notes.push('Without a list of ports, Nmap scans the 1,000 most common ones.');
  if (w.skip && scans && count >= 256) notes.push('`-Pn` also scans addresses without a computer. For a network, this takes long.');
  if (count >= 65536) notes.push('This is a very large network. Start with a small part.');
  notes.push('Scan only computers that are yours, or for which you have permission.');
  return { command: `${root && shell === 'bash' ? 'sudo ' : ''}nmap ${args.join(' ')}`, notes };
}
const quote = (s: string, shell: Shell) => (shell === 'cmd' ? `"${s}"` : `'${s.replace(/'/g, shell === 'bash' ? `'\\''` : "''")}'`);

export interface FoundPort { proto: string; port: string; state: string; service: string; version: string; reason: string }
export interface Host { address: string; name: string; up: boolean; mac: string; os: string; hidden: string[]; ports: FoundPort[] }
export interface Scan { hosts: Host[]; format: 'normal' | 'grepable' | 'XML'; notes: string[]; states: { name: string; text: string }[] }

export const STATES: Record<string, string> = {
  open: 'A program answers on this port.', closed: 'The computer answers, but no program listens here.', filtered: 'No answer, or a refusal by a firewall. Nmap cannot tell if the port is open.',
  unfiltered: 'The port can be reached, but this scan cannot tell if it is open.', 'open|filtered': 'No answer. The port is open, or a firewall drops the packets. Usual for UDP.', 'closed|filtered': 'The port is closed, or a firewall drops the packets.',
};
/** Services that seldom need to be reachable from other computers. */
const CARE: Record<string, string> = {
  21: 'FTP sends passwords as plain text.', 23: 'Telnet sends everything as plain text. Use SSH.', 69: 'TFTP has no password.', 111: 'RPC should not be reachable from the internet.', 445: 'SMB should not be reachable from the internet.', 512: 'This old remote access has no encryption.', 513: 'This old remote access has no encryption.', 514: 'This old remote access has no encryption.',
  1433: 'A database should not be open to everyone.', 1521: 'A database should not be open to everyone.', 2375: 'Docker without TLS gives full control of the computer.', 2379: 'etcd can contain secrets.', 3306: 'A database should not be open to everyone.', 3389: 'Remote Desktop should not be reachable from the internet.', 5432: 'A database should not be open to everyone.',
  5900: 'VNC is often badly protected.', 6379: 'Redis often has no password.', 9200: 'Elasticsearch often has no password.', 11211: 'Memcached has no password.', 27017: 'MongoDB should not be open to everyone.',
};
export const careText = (p: FoundPort) => (p.state === 'open' && Object.hasOwn(CARE, p.port) && (p.proto === 'tcp' || p.port === '69') ? CARE[p.port] : '');

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const text = (s: string) => s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (m, d, h, n) => { const c = d ? +d : h ? parseInt(h, 16) : -1; return c >= 32 && c <= 0x10ffff ? String.fromCodePoint(c) : c >= 0 ? ' ' : Object.hasOwn(ENTITY, n) ? ENTITY[n] : m; });

function readXml(s: string): Host[] {
  const hosts: Host[] = [];
  let h: Host | undefined, p: FoundPort | undefined;
  for (const m of s.matchAll(/<(\/?)([a-z]+)((?:\s+[\w:-]+="[^"]*")*)\s*\/?>/g)) {
    const [, close, tag, rest] = m;
    if (close) { if (tag === 'host') h = p = undefined; else if (tag === 'port') p = undefined; continue; }
    const a: Record<string, string> = Object.create(null);
    for (const x of rest.matchAll(/([\w:-]+)="([^"]*)"/g)) a[x[1]] = text(x[2]);
    if (tag === 'host') { h = { address: '', name: '', up: true, mac: '', os: '', hidden: [], ports: [] }; hosts.push(h); }
    else if (!h) continue;
    else if (tag === 'status') h.up = a.state !== 'down';
    else if (tag === 'address') { if (a.addrtype === 'mac') h.mac = a.vendor ? `${a.addr} (${a.vendor})` : a.addr; else h.address ||= a.addr ?? ''; }
    else if (tag === 'hostname') h.name ||= a.name ?? '';
    else if (tag === 'extraports') h.hidden.push(`${a.count} ${a.state}`);
    else if (tag === 'port') { p = { proto: a.protocol ?? '', port: a.portid ?? '', state: '', service: '', version: '', reason: '' }; h.ports.push(p); }
    else if (tag === 'state' && p) { p.state = a.state ?? ''; p.reason = a.reason ?? ''; }
    else if (tag === 'service' && p) { p.service = a.tunnel === 'ssl' ? `ssl/${a.name}` : a.name ?? ''; p.version = [a.product, a.version, a.extrainfo && `(${a.extrainfo})`].filter(Boolean).join(' '); }
    else if (tag === 'osmatch') h.os ||= a.name ? `${a.name}${a.accuracy && a.accuracy !== '100' ? ` (${a.accuracy}%)` : ''}` : '';
  }
  return hosts;
}

function readGrepable(s: string): Host[] {
  const hosts = new Map<string, Host>();
  for (const line of s.split('\n')) {
    const m = /^Host: (\S+) \(([^)]*)\)/.exec(line);
    if (!m) continue;
    const h = hosts.get(m[1]) ?? { address: m[1], name: m[2], up: true, mac: '', os: '', hidden: [], ports: [] };
    hosts.set(m[1], h);
    for (const f of line.split('\t').slice(1)) {
      const at = f.indexOf(': '), key = f.slice(0, at), v = f.slice(at + 2).trim();
      if (key === 'Status') h.up = v !== 'Down';
      else if (key === 'OS') h.os = v;
      else if (key === 'Ignored State') { const i = /^(\S+) \((\d+)\)/.exec(v); if (i) h.hidden.push(`${i[2]} ${i[1]}`); }
      // Fields: number/state/protocol/owner/service/rpc/version/
      else if (key === 'Ports') for (const x of v.split(/, (?=\d+\/)/)) { const [port, state, proto, , service, , version] = x.split('/'); if (/^\d+$/.test(port) && state) h.ports.push({ proto: proto ?? '', port, state, service: service ?? '', version: (version ?? '').trim(), reason: '' }); }
    }
  }
  return [...hosts.values()];
}

function readNormal(s: string): Host[] {
  const hosts: Host[] = [];
  let h: Host | undefined, cols: { reason: number; version: number } | undefined;
  for (const raw of s.split('\n')) {
    const line = raw.replace(/\r$/, '').slice(0, 2000), start = /^Nmap scan report for (?:(\S+) \(([^)]+)\)|(\S+))(.*)$/.exec(line);
    if (start) { h = { address: start[2] ?? start[3], name: start[1] ?? '', up: !/host down/.test(start[4]), mac: '', os: '', hidden: [], ports: [] }; hosts.push(h); cols = undefined; continue; }
    if (!h) continue;
    let m: RegExpExecArray | null;
    if ((m = /^MAC Address: (.+)$/.exec(line))) h.mac = m[1];
    else if ((m = /^(?:OS details|Running(?: \(JUST GUESSING\))?): (.+)$/.exec(line))) h.os ||= m[1];
    else if ((m = /^Not shown: (.+)$/.exec(line))) h.hidden.push(...m[1].split(/, (?=\d)/).map(x => x.replace(/ ports?(?= |$)/, '')));
    else if ((m = /^All (\d+) scanned ports on .* are (?:in ignored states|(\S+))/.exec(line))) h.hidden.push(m[2] ? `${m[1]} ${m[2]}` : '');
    else if (/^PORT\s+STATE\s+SERVICE/.test(line)) cols = { reason: line.indexOf('REASON'), version: line.indexOf('VERSION') };
    else if ((m = /^(\d+)\/(tcp|udp|sctp|ip)\s+(\S+)(?:\s+(\S+))?/.exec(line))) {
      // After a long word, the text of a column can begin further right, so look for the words, not only for the place.
      const rest = line.slice(m[0].length).trim(), r = cols && cols.reason > 0 ? /^(\S+)(?: ttl \d+)?\s*/.exec(rest) : null;
      h.ports.push({ proto: m[2], port: m[1], state: m[3], service: m[4] ?? '', reason: r?.[1] ?? '', version: cols && cols.version > 0 ? rest.slice(r?.[0].length ?? 0) : '' });
    }
  }
  return hosts;
}

export function readNmap(input: string): Scan {
  if (input.length > 3_000_000) throw new Error('The text is too long.');
  if (!input.trim()) throw new Error('Paste the result of Nmap.');
  const format = /<nmaprun[\s>]|<host[\s>]/.test(input) ? 'XML' : /^Host: \S+ \(/m.test(input) ? 'grepable' : 'normal';
  const hosts = (format === 'XML' ? readXml(input) : format === 'grepable' ? readGrepable(input) : readNormal(input)).filter(h => h.address);
  if (!hosts.length) throw new Error(/\b0 hosts up\b/.test(input) ? 'This scan found no computer that is on. If it is on, a firewall may block the check: try -Pn.' : 'No result of Nmap found. Paste the lines from “Nmap scan report for” on, or the content of the XML file.');
  for (const h of hosts) h.hidden = h.hidden.filter(Boolean);
  const notes: string[] = [], up = hosts.filter(h => h.up), ports = up.flatMap(h => h.ports), found = [...new Set([...ports.map(p => p.state), ...up.flatMap(h => h.hidden.map(x => x.split(' ')[1]))])];
  if (up.some(h => !h.ports.some(p => p.state === 'open') && h.hidden.length && h.hidden.every(x => x.split(' ')[1] === 'filtered'))) notes.push('If all ports of a computer are `filtered`, a firewall drops the packets.');
  if (ports.some(p => p.service && !p.version) && !ports.some(p => p.version)) notes.push('The services are only guessed from the port number. `-sV` asks the programs themselves.');
  if (!/Nmap done|<runstats>|<\/nmaprun>/.test(input) && format !== 'grepable') notes.push('The end of the result is missing. The scan was stopped, or only a part was copied.');
  return { hosts, format, notes, states: found.filter(s => Object.hasOwn(STATES, s)).map(name => ({ name, text: STATES[name] })) };
}
export const serviceName = (p: FoundPort) => p.service || portName(p.port);

export interface Change { host: string; port: string; was: string; now: string; kind: 'new' | 'gone' | 'changed' }
/** Compares open ports, like `ndiff`. Only computers and ports that are open in at least one of the scans count. */
export function compareScans(a: Scan, b: Scan): Change[] {
  const map = (s: Scan) => { const m = new Map<string, FoundPort | null>(); for (const h of s.hosts) if (h.up) { m.set(`${h.address} `, null); for (const p of h.ports) if (p.state === 'open') m.set(`${h.address} ${p.port}/${p.proto}`, p); } return m; };
  const x = map(a), y = map(b), out: Change[] = [], say = (p: FoundPort | null | undefined) => (p === undefined ? '–' : p === null ? 'on' : ['open', p.service, p.version].filter(Boolean).join(' '));
  for (const k of new Set([...x.keys(), ...y.keys()])) {
    const p = x.get(k), q = y.get(k), [host, port] = k.split(' ');
    if (p !== undefined && q !== undefined && (say(p) === say(q) || !p?.version !== !q?.version)) continue;
    out.push({ host, port, was: say(p), now: say(q), kind: p === undefined ? 'new' : q === undefined ? 'gone' : 'changed' });
  }
  return out;
}
