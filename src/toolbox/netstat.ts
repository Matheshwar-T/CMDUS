/** Reads the output of `netstat` (Windows, Linux, macOS) and `ss`. The text stays in this browser; nothing is run or sent. */
export interface Socket { proto: 'TCP' | 'UDP'; address: string; port: string; remote: string; remotePort: string; state: string; listens: boolean; reach?: 'computer' | 'network' | 'address'; program: string; pid: string }
export interface Report { listening: Socket[]; open: Socket[]; states: { name: string; count: number; text: string }[]; notes: string[] }

/** What the port is registered or known for. Another program can use it all the same. */
const PORTS: Record<string, string> = {
  20: 'FTP data', 21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP (mail)', 53: 'DNS', 67: 'DHCP server', 68: 'DHCP client', 80: 'HTTP', 88: 'Kerberos', 110: 'POP3 (mail)', 111: 'RPC (portmapper)', 123: 'NTP (time)', 135: 'Windows RPC', 137: 'NetBIOS names', 138: 'NetBIOS datagrams', 139: 'NetBIOS sessions', 143: 'IMAP (mail)',
  161: 'SNMP', 389: 'LDAP', 443: 'HTTPS', 445: 'SMB (Windows file sharing)', 465: 'SMTP with TLS', 500: 'IKE (VPN)', 514: 'Syslog', 546: 'DHCPv6 client', 587: 'SMTP (sending mail)', 631: 'IPP (printing)', 636: 'LDAP with TLS', 853: 'DNS over TLS', 873: 'rsync', 993: 'IMAP with TLS', 995: 'POP3 with TLS', 1194: 'OpenVPN', 1433: 'Microsoft SQL Server', 1521: 'Oracle Database', 1883: 'MQTT', 1900: 'SSDP (finding devices)',
  2049: 'NFS', 2375: 'Docker without TLS', 2376: 'Docker with TLS', 2379: 'etcd', 3306: 'MySQL or MariaDB', 3389: 'Remote Desktop', 4500: 'IPsec (VPN)', 5353: 'mDNS (finding devices)', 5355: 'LLMNR (names in the local network)', 5432: 'PostgreSQL', 5672: 'RabbitMQ', 5900: 'VNC', 5985: 'WinRM', 5986: 'WinRM with TLS', 6379: 'Redis', 6443: 'Kubernetes API', 9092: 'Kafka', 9200: 'Elasticsearch', 10250: 'kubelet', 11211: 'Memcached', 27017: 'MongoDB', 51820: 'WireGuard',
};
export const portName = (p: string) => (Object.hasOwn(PORTS, p) ? PORTS[p] : '');
/** Ports that seldom need to be open to a whole network. */
const RISKY = new Set(['23', '1433', '1521', '2375', '2379', '3306', '5432', '5900', '6379', '9200', '11211', '27017']);

const STATES: Record<string, string> = {
  LISTEN: 'A program waits for connections.', ESTABLISHED: 'The connection is open.', SYN_SENT: 'This computer asks for a connection and has no answer yet.', SYN_RECEIVED: 'Another computer asks for a connection, which is not complete yet.', FIN_WAIT_1: 'This side has closed the connection. The other side has not confirmed it yet.', FIN_WAIT_2: 'This side has closed the connection and waits for the other side to close it.',
  TIME_WAIT: 'The connection is closed. The system waits a little for late packets. This is normal and goes away by itself.', CLOSE_WAIT: 'The other side has closed the connection. The program on this computer has not closed its side yet.', LAST_ACK: 'Both sides have closed the connection. Only the last confirmation is missing.', CLOSING: 'Both sides closed the connection at the same time.', CLOSED: 'The connection is not in use.', BOUND: 'A program has reserved the port, but does not listen.',
};
const SAME: Record<string, string> = { LISTENING: 'LISTEN', ESTAB: 'ESTABLISHED', SYN_RECV: 'SYN_RECEIVED', SYN_RCVD: 'SYN_RECEIVED', FIN_WAIT1: 'FIN_WAIT_1', FIN_WAIT2: 'FIN_WAIT_2', CLOSE: 'CLOSED' };
const stateOf = (s: string) => { const u = s.toUpperCase().replace(/-/g, '_'); return Object.hasOwn(SAME, u) ? SAME[u] : u; };

/** `[::1]:80`, `:::80`, `*:*` and, on macOS, `127.0.0.1.80`. */
function split(s: string, dots: boolean): [string, string] {
  const at = s.lastIndexOf(dots ? '.' : ':');
  return at < 0 ? [s, ''] : [s.slice(0, at).replace(/^\[(.*)\]$/, '$1'), s.slice(at + 1)];
}
function reachOf(address: string): Socket['reach'] {
  const a = address.replace(/^\[|\]?(?:%.*)?$/g, '').toLowerCase();
  if (/^(127\.|localhost)/.test(a) || a === '::1' || a.startsWith('::ffff:127.')) return 'computer';
  return ['0.0.0.0', '::', '*', ''].includes(a) ? 'network' : 'address';
}

export function readNetstat(text: string): Report {
  if (text.length > 1_000_000) throw new Error('The text is too long.');
  if (!text.trim()) throw new Error('Paste the output of netstat or ss.');
  const all: Socket[] = [];
  let names = false, unread = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim().slice(0, 2000), w = line.split(/\s+/);
    // `netstat -b` writes the program below its connection.
    const exe = /^\[([^\][]+)\]$/.exec(line);
    if (exe && all.length) { all[all.length - 1].program ||= exe[1]; continue; }
    const net = /^(tcp|udp)(?:4|6|46|lite|lite6)?$/i.exec(w[0]), bare = !net && /^(LISTEN|ESTAB|UNCONN|(?:SYN|FIN|TIME|CLOSE|LAST)-[A-Z0-9-]+|CLOSING)$/.test(w[0]);
    if (!net && !bare) continue;
    let state = '', local: string, remote: string, rest: string[];
    const number = (s: string | undefined) => /^\d+$/.test(s ?? '');
    if (bare || /^[A-Z]+(-[A-Z0-9]+)*$/.test(w[1] ?? '') && number(w[2]) && number(w[3])) { const k = bare ? 0 : 1; state = w[k]; [local, remote] = [w[k + 3], w[k + 4]]; rest = w.slice(k + 5); }
    else if (number(w[1]) && number(w[2])) { [local, remote] = [w[3], w[4]]; rest = w.slice(5); }
    else { [local, remote] = [w[1], w[2]]; rest = w.slice(3); }
    if (!local || !remote) { unread++; continue; }
    const dots = !/:(?:\d+|\*|[a-z][\w-]*)$/i.test(local), [address, port] = split(local, dots), [there, remotePort] = split(remote, dots);
    if (!port) { unread++; continue; }
    // The state can be in the language of Windows, so any word is one.
    if (!state && rest[0] && /^[\p{L}][\p{L}\d_-]*$/u.test(rest[0]) && !rest[0].includes('/')) state = rest.shift()!;
    const tail = rest.join(' '), ss = /users:\(\("([^"]*)",pid=(\d+)/.exec(tail), linux = /(?:^| )(\d+)\/(.+)$/.exec(tail);
    let program = '', pid = '';
    if (ss) [, program, pid] = ss; else if (linux) { pid = linux[1]; program = linux[2].replace(/ +(?:off|on|keepalive|timewait|probe) \([\d./]+\)$/, ''); } else if (rest.length === 1 && number(rest[0])) pid = rest[0];
    const proto = net ? (net[1].toUpperCase() as 'TCP' | 'UDP') : state === 'UNCONN' ? 'UDP' : 'TCP';
    const free = /^(0|\*|)$/.test(remotePort), known = stateOf(state);
    const listens = known !== 'BOUND' && (proto === 'UDP' ? free : known === 'LISTEN' || free && !Object.hasOwn(STATES, known) && state !== '');
    if (!number(port) && port !== '*') names = true;
    all.push({ proto, address, port, remote: there, remotePort, state: proto === 'UDP' ? '' : listens ? 'LISTEN' : known, listens, reach: listens ? reachOf(address) : undefined, program, pid });
  }
  if (!all.length) throw new Error('No connections found. Paste the lines that begin with `TCP`, `UDP`, `tcp` or `udp`.');
  const listening = all.filter(s => s.listens).sort((a, b) => Number(a.port) - Number(b.port) || a.proto.localeCompare(b.proto)), open = all.filter(s => !s.listens);
  const count = new Map<string, number>();
  for (const s of open) if (s.state) count.set(s.state, (count.get(s.state) ?? 0) + 1);
  const states = [...count].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, count: n, text: Object.hasOwn(STATES, name) ? STATES[name] : 'CMDUS does not know this state.' }));
  const notes: string[] = [], wide = [...new Set(listening.filter(s => s.reach === 'network' && s.proto === 'TCP' && RISKY.has(s.port)).map(s => s.port))].slice(0, 12);
  if (wide.length) notes.push(`Open to all networks: ${wide.map(p => `port ${p} (${portName(p)})`).join(', ')}. Check if other computers need this. If not, let the program listen on \`127.0.0.1\` only, or block the port in the firewall.`);
  if ((count.get('CLOSE_WAIT') ?? 0) >= 20) notes.push('There are many connections in `CLOSE_WAIT`. Often a program forgets to close its connections.');
  if ((count.get('SYN_SENT') ?? 0) >= 5) notes.push('Many connections in `SYN_SENT` get no answer. The other computer may be off, or a firewall drops the packets.');
  if ((count.get('SYN_RECEIVED') ?? 0) >= 50) notes.push('Many connections in `SYN_RECEIVED` can be a sign of a SYN flood.');
  if (!all.some(s => s.pid || s.program)) notes.push('The programs are missing. `netstat -ano` on Windows and `sudo netstat -tulpn` on Linux show them.');
  if (names) notes.push('Some ports are shown as names. With `-n`, netstat shows numbers and is faster.');
  if (!listening.length) notes.push('No open ports are in this text. `-a` shows them.');
  if (unread) notes.push(`${unread} ${unread === 1 ? 'line' : 'lines'} could not be read.`);
  return { listening, open, states, notes };
}

export const REACH = { computer: 'Only this computer', network: 'All networks', address: 'Only this address' } as const;
