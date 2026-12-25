/** Reads the values of Nmap: ports, targets, scripts and times. Checked against nmap.cc and scan_lists.cc of Nmap 7.99. */
import { portName } from '../toolbox/netstat';

export type Proto = 'T' | 'U' | 'S' | 'P';
export interface PortPart { proto?: Proto; from?: number; to?: number; name?: string; listed: boolean; start: number; end: number }
export interface Ports { parts: PortPart[]; error?: string }

export const PROTO: Record<Proto, string> = { T: 'TCP', U: 'UDP', S: 'SCTP', P: 'IP protocol' };
const code = (s: string) => `\`${s.replace(/`/g, "'").slice(0, 80)}\``;
const list = (a: string[], last = 'and') => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${last} ${a[a.length - 1]}`);

/** `22,80-90,U:53,http*,[1-1024]`. `protocols` is for -sO, where the numbers go to 255. */
export function readPorts(s: string, protocols = false): Ports {
  const parts: PortPart[] = [];
  let proto: Proto | undefined = protocols ? 'P' : undefined, listed = false, at = 0;
  const fail = (error: string): Ports => ({ parts, error });
  while (at < s.length) {
    if (/\s/.test(s[at]) || s[at] === ',') { at++; continue; }
    if (s[at + 1] === ':') {
      if (!/[TUSP]/.test(s[at])) return fail(`${code(s.slice(at, at + 2))} is not a kind of port. Use ${code('T:')}, ${code('U:')}, ${code('S:')} or ${code('P:')}, in capital letters.`);
      proto = s[at] as Proto; at += 2; continue;
    }
    if (s[at] === '[') { if (listed) return fail('Brackets cannot be inside brackets.'); listed = true; at++; continue; }
    if (s[at] === ']') { if (!listed) return fail('A bracket is closed that was never opened.'); listed = false; at++; continue; }
    const piece = /^[^,\]\s]+/.exec(s.slice(at))![0], start = at, max = proto === 'P' ? 255 : 65535;
    at += piece.length;
    if (/^[a-z*?]/.test(piece)) { parts.push({ proto, name: piece, listed, start, end: at }); continue; }
    const m = /^(\d*)(-?)(\d*)$/.exec(piece);
    if (!m || !m[1] && !m[2]) return fail(`${code(piece)} is not a port. Write ports as ${code('22,80,8000-8100')}.`);
    const from = m[1] ? +m[1] : max === 255 ? 0 : 1, to = m[3] ? +m[3] : m[2] ? max : from;
    if (from > max || to > max) return fail(max === 255 ? 'IP protocols go from 0 to 255.' : 'Ports go from 0 to 65535.');
    if (to < from) return fail(`The range is backwards. Write ${code(`${to}-${from}`)}.`);
    parts.push({ proto, from, to, listed, start, end: at });
  }
  return parts.length ? { parts } : fail('No port is named.');
}

const PROTOCOLS: Record<number, string> = { 1: 'ICMP', 2: 'IGMP', 4: 'IP in IP', 6: 'TCP', 17: 'UDP', 41: 'IPv6', 47: 'GRE', 50: 'ESP', 51: 'AH', 58: 'ICMPv6', 89: 'OSPF', 132: 'SCTP' };
export function partText(p: PortPart): string {
  const kind = p.proto === 'P' ? 'protocol' : `${p.proto ? `${PROTO[p.proto]} ` : ''}port`, Kind = kind[0].toUpperCase() + kind.slice(1);
  const known = p.listed ? ' Only those that Nmap has a name for.' : '';
  if (p.name !== undefined) return /[*?]/.test(p.name) ? `${Kind}s of all services with a name like ${code(p.name)}.` : `${Kind}s of the service ${code(p.name)}.`;
  if (p.from === p.to) { const n = p.proto === 'P' ? PROTOCOLS[p.from!] : portName(String(p.from)); return `${Kind} ${p.from}${n ? `: ${n}` : ''}.${known}`; }
  if (p.proto !== 'P' && p.from! <= 1 && p.to === 65535) return `All ${kind}s, from ${p.from} to 65535.${known}`;
  return `${Kind}s from ${p.from} to ${p.to}.${known}`;
}
export const portCount = (r: Ports) => r.parts.reduce((n, p) => n + (p.from === undefined ? 1 : p.to! - p.from + 1), 0);

export interface Target { kind: 'address' | 'network' | 'range' | 'name' | 'ipv6'; count: number; text: string; error?: string }
const NUM = new Intl.NumberFormat('en-US');
export const many = (n: number) => NUM.format(n);

const int = (n: number) => [24, 16, 8, 0].map(b => Math.floor(n / 2 ** b) % 256).join('.');
/** 10.0.0.0/8, 192.168.1.1-20, 10.0-3.0.*, example.com/24, fe80::1%eth0. */
export function readTarget(s: string): Target {
  const bad = (error: string): Target => ({ kind: 'name', count: 0, text: 'Computer or network to scan.', error });
  const url = /^[a-z][a-z\d+.-]*:\/\/(?:[^/@]*@)?(\[[^\]]*\]|[^/:?#]*)/i.exec(s);
  if (url) return bad(`Nmap takes no web address. Write only the name: ${code(url[1].replace(/^\[|\]$/g, '') || 'example.com')}.`);
  const slash = s.lastIndexOf('/'), host = slash < 0 ? s : s.slice(0, slash), mask = slash < 0 ? undefined : s.slice(slash + 1);
  const v6 = /^[\da-f:.]*:[\da-f:.]*:[\da-f:.]*(?:%[\w.-]+)?$/i.test(host);
  if (mask !== undefined) {
    if (/^\d+\.\d+\.\d+\.\d+$/.test(mask)) return bad(`Nmap wants the size of the network as a number of bits, such as ${code('/24')}, not as a mask.`);
    if (!/^\d+$/.test(mask)) return bad(`After ${code('/')} comes a number of bits, such as ${code('/24')}. ${/[a-z]/i.test(mask) ? 'A path of a website does not belong here.' : ''}`.trim());
    if (+mask > (v6 ? 128 : 32)) return bad(`The number after ${code('/')} goes from 0 to ${v6 ? 128 : 32}.`);
  }
  if (v6) return { kind: 'ipv6', count: mask === undefined ? 1 : 2 ** (128 - +mask), text: mask === undefined || mask === '128' ? 'An IPv6 address.' : `An IPv6 network with ${+mask < 98 ? `2^${128 - +mask}` : many(2 ** (128 - +mask))} addresses.` };
  if (/^[\d.,*-]+$/.test(host) && /\d/.test(host)) {
    const o = host.split('.');
    if (o.length !== 4) return bad(`An IPv4 address has four numbers with dots. ${code(s)} has ${o.length}.${host.includes(',') ? ' Separate targets with spaces.' : ''}`);
    let count = 1, plain = 0;
    const low: number[] = [], high: number[] = [];
    for (const x of o) {
      const set = new Set<number>();
      for (const y of (x === '*' ? '-' : x).split(',')) {
        const m = /^(\d{0,3})(-?)(\d{0,3})$/.exec(y);
        if (!m || !y) return bad(`${code(x)} is not a number or a range from 0 to 255.`);
        const a = m[1] ? +m[1] : 0, b = m[3] ? +m[3] : m[2] ? 255 : a;
        if (a > 255 || b > 255) return bad(`${code(y)} is too large. Each number of an address goes from 0 to 255.`);
        if (b < a) return bad(`The range ${code(y)} is backwards.`);
        for (let i = a; i <= b; i++) set.add(i);
      }
      count *= set.size; plain += set.size === 1 ? 1 : 0; low.push(Math.min(...set)); high.push(Math.max(...set));
    }
    if (mask !== undefined && plain === 4) {
      const size = 2 ** (32 - +mask), n = low.reduce((a, b) => a * 256 + b, 0), first = Math.floor(n / size) * size;
      return size === 1 ? { kind: 'address', count: 1, text: 'One address.' } : { kind: 'network', count: size, text: +mask === 0 ? 'The whole IPv4 internet.' : `Network with ${many(size)} addresses, from ${int(first)} to ${int(first + size - 1)}.` };
    }
    if (mask !== undefined) return bad(`A range and ${code('/')} do not go together. Use one of them.`);
    return count === 1 ? { kind: 'address', count: 1, text: `One address${/^127\./.test(host) ? ': this computer itself' : ''}.` } : { kind: 'range', count, text: `${many(count)} addresses, from ${low.join('.')} to ${high.join('.')}.` };
  }
  const port = /^([\w.-]+):(\d+)$/.exec(host);
  if (port) return bad(`A target has no port. Write ${code(`${port[1]} -p ${port[2]}`)}.`);
  if (host.includes(',')) return bad('Separate targets with spaces, not with commas.');
  if (!/^[\w.-]+$/.test(host)) return bad(`${code(s)} is not a name or an address.`);
  if (mask !== undefined && +mask < 32) return { kind: 'network', count: 2 ** (32 - +mask), text: `All ${many(2 ** (32 - +mask))} addresses in the network of the computer ${code(host)}. They can belong to other people.` };
  return { kind: 'name', count: 1, text: host === 'localhost' ? 'This computer itself.' : `The computer with the name ${code(host)}.${host === 'scanme.nmap.org' ? ' The Nmap project allows test scans of it.' : ''}` };
}

/** 500ms, 30s, 5m, 1.5h. A number alone is seconds. */
export function readTime(s: string): number | undefined {
  const m = /^(\d+(?:\.\d*)?|\.\d+)(ms|[smh])?$/i.exec(s);
  return m ? +m[1] * { ms: 0.001, s: 1, m: 60, h: 3600 }[(m[2] ?? 's').toLowerCase()]! : undefined;
}
export function timeText(s: string): string {
  const m = /^([\d.]+)(ms|[smh])?$/i.exec(s);
  if (!m || readTime(s) === undefined) return '';
  const unit = { ms: 'millisecond', s: 'second', m: 'minute', h: 'hour' }[(m[2] ?? 's').toLowerCase()]!;
  return `${+m[1]} ${unit}${+m[1] === 1 ? '' : 's'}`;
}

export const SPEEDS = [
  ['paranoid', 'waits 5 minutes between two packets. Even one computer takes days.'], ['sneaky', 'waits 15 seconds between two packets. Very slow.'],
  ['polite', 'waits 0.4 seconds between two packets. Often ten times slower than normal.'], ['normal', 'the default.'],
  ['aggressive', 'faster, for a good and modern network.'], ['insane', 'as fast as possible. It can miss open ports, and gives up on a computer after 15 minutes.'],
] as const;
export function speedText(s: string): string | undefined {
  const n = /^[0-5]/.test(s) && s.length === 1 ? +s : SPEEDS.findIndex(x => x[0] === s.toLowerCase());
  return n < 0 ? undefined : `Speed ${n} (${SPEEDS[n][0]}): ${SPEEDS[n][1]}`;
}

/** The categories of scripts.db. */
export const CATEGORIES: Record<string, string> = {
  auth: 'Checks logins, such as anonymous access.', broadcast: 'Asks the whole local network, to find more computers.', brute: 'Tries many passwords. Accounts can get locked.',
  default: 'The normal set, also run by `-sC` and `-A`.', discovery: 'Finds out more about the network and its services.', dos: 'Can make a service crash.',
  exploit: 'Really attacks a known hole.', external: 'Sends data to other companies, such as a whois server.', fuzzer: 'Sends unexpected data, to find errors. Can crash a service.',
  intrusive: 'Can disturb or load the target, or look like an attack.', malware: 'Looks for signs of malware.', safe: 'Made not to disturb the target.',
  version: 'Helps `-sV`. Nmap runs these only together with `-sV`.', vuln: 'Checks for known holes.',
};
const RISKY = ['dos', 'exploit', 'brute', 'fuzzer', 'intrusive', 'all'];
export const SCRIPTS: Record<string, string> = {
  'banner': 'Shows the first text that a service sends.', 'dns-brute': 'Guesses names below a domain.', 'ftp-anon': 'Checks if FTP allows access without a password.', 'http-enum': 'Looks for known folders of web programs.',
  'http-headers': 'Shows the headers of a web server.', 'http-methods': 'Shows which HTTP methods a web server allows.', 'http-robots.txt': 'Shows what `robots.txt` hides from search engines.', 'http-title': 'Shows the title of the start page of a web server.',
  'mysql-info': 'Shows details of a MySQL server.', 'nbstat': 'Shows the NetBIOS names of a Windows computer.', 'ntp-info': 'Shows the time and details of a time server.', 'redis-info': 'Shows details of a Redis server.',
  'smb-enum-shares': 'Lists the shared folders of a computer.', 'smb-os-discovery': 'Asks for the operating system by SMB.', 'smb-protocols': 'Shows which versions of SMB a computer supports.', 'smb2-security-mode': 'Shows if SMB messages must be signed.',
  'ssh-auth-methods': 'Shows how one can log in with SSH.', 'ssh-brute': 'Tries many passwords for SSH.', 'ssh-hostkey': 'Shows the host keys of an SSH server.', 'ssh2-enum-algos': 'Lists the algorithms of an SSH server.',
  'ssl-cert': 'Shows the certificate of a TLS server.', 'ssl-enum-ciphers': 'Lists the TLS versions and ciphers of a server, and rates them.', 'vulners': 'Lists known holes for the versions that `-sV` found. Sends the versions to vulners.com.', 'whois-domain': 'Looks up who owns the domain.',
};
export interface Scripts { text: string; risky: string[]; unknown?: string }
export function readScripts(s: string): Scripts {
  const words = (s.match(/[^\s,()]+/g) ?? []).slice(0, 200), names: string[] = [], risky: string[] = [], not: string[] = [];
  let off = false;
  for (const w of words) {
    if (/^(and|or)$/i.test(w)) { off = false; continue; }
    if (/^not$/i.test(w)) { off = true; continue; }
    const n = w.replace(/^\+/, '').replace(/\.nse$/, '');
    (off ? not : names).push(n);
    if (!off && (RISKY.includes(n) || /(^|-)(brute|dos)$/.test(n))) risky.push(n);
    off = false;
  }
  const rule = /\b(and|or|not)\b|[()]/i.test(s);
  if (/(?:^|[\s(])not[\s(]/i.test(s) && risky.length === 0 && names.length === 0 && /^\s*not\s/i.test(s) && !/intrusive/.test(s)) risky.push('all others');
  const one = names.length + not.length === 1 && names.length ? names[0] : '';
  const text = one ? one === 'all' ? 'Every script that Nmap has.' : Object.hasOwn(CATEGORIES, one) ? `Category ${code(one)}. ${CATEGORIES[one]}` : Object.hasOwn(SCRIPTS, one) ? SCRIPTS[one] : /[*?]/.test(one) ? `All scripts with a name like ${code(one)}.` : /[/\\]$/.test(one) ? 'All scripts in this folder.' : ''
    : rule ? 'A rule that picks scripts by category and name.' : `${names.length} scripts or categories: ${list(names.slice(0, 8).map(code))}${names.length > 8 ? ' and more' : ''}.`;
  return { text, risky, unknown: one && !text ? one : undefined };
}

export const SCANS: Record<string, string> = { S: '-sS', T: '-sT', A: '-sA', W: '-sW', M: '-sM', N: '-sN', F: '-sF', X: '-sX', U: '-sU', Y: '-sY', Z: '-sZ', O: '-sO', n: '-sn', P: '-sP', L: '-sL', V: '-sV', R: '-sR', C: '-sC' };
/** Only one of these at a time. */
export const TCP_SCANS = ['-sA', '-b', '-sT', '-sF', '-sI', '-sM', '-sN', '-sS', '-sW', '-sX'];
/** These end with an error without root rights (Linux, macOS). */
export const NEEDS_ROOT = ['-sS', '-sU', '-sA', '-sF', '-sI', '-sO', '-sM', '-sN', '-sW', '-sX', '-sY', '-sZ', '-O', '-D', '-f', '-ff', '--mtu', '-PU', '-PY', '-PO', '--traceroute'];
export const TIMES = ['--min-rtt-timeout', '--max-rtt-timeout', '--initial-rtt-timeout', '--host-timeout', '--script-timeout', '--scan-delay', '--max-scan-delay', '--stats-every'];
/** Limits of number options, from nmap.cc. */
export const LIMITS: Record<string, [number, number]> = { '--version-intensity': [0, 9], '--max-os-tries': [1, 50], '--top-ports': [1, 65535], '--ttl': [0, 255], '--source-port': [0, 65535] };
