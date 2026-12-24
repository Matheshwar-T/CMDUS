/** Address types and options of socat. Source: the manual of socat 1.8. */

/** Type: names of the values between the colons, what it does. `4` and `6` after the first part of a name choose the IP version. */
const TYPES: Record<string, [string, string]> = {
  '-': ['', 'Standard input and output.'], STDIO: ['', 'Standard input and output.'], STDIN: ['', 'Standard input.'], STDOUT: ['', 'Standard output.'], STDERR: ['', 'Standard error.'],
  FD: ['number', 'File descriptor that is already open.'], 'ACCEPT-FD': ['number', 'Listening socket that is already open.'],
  OPEN: ['file', 'Opens a file.'], CREATE: ['file', 'Creates a file, or empties it.'], GOPEN: ['file', 'Opens a file, device or Unix socket.'], PIPE: ['file?', 'Named pipe, or with no name a pipe that returns everything.'],
  EXEC: ['command', 'Starts a program and connects it, without a shell.'], SYSTEM: ['command', 'Starts a command line with `sh` and connects it.'], SHELL: ['command?', 'Starts a command line with the shell of the user and connects it.'],
  TCP: ['host:port', 'Connects to a TCP port.'], 'TCP-LISTEN': ['port', 'Listens on a TCP port.'],
  UDP: ['host:port', 'Sends to a UDP port and receives from it.'], 'UDP-LISTEN': ['port', 'Waits for a UDP packet and then talks to its sender.'], 'UDP-DATAGRAM': ['address:port', 'Sends UDP packets, also to a broadcast or multicast address.'],
  'UDP-SENDTO': ['host:port', 'Sends UDP packets to this address and receives its answers.'], 'UDP-RECVFROM': ['port', 'Receives one UDP packet and can answer it.'], 'UDP-RECV': ['port', 'Receives UDP packets from everyone, without answers.'],
  SCTP: ['host:port', 'Connects to an SCTP port.'], 'SCTP-LISTEN': ['port', 'Listens on an SCTP port.'], DCCP: ['host:port', 'Connects to a DCCP port.'], 'DCCP-LISTEN': ['port', 'Listens on a DCCP port.'],
  OPENSSL: ['host:port', 'Connects to a TCP port with TLS.'], 'OPENSSL-LISTEN': ['port', 'Listens on a TCP port with TLS.'], 'OPENSSL-DTLS-CLIENT': ['host:port', 'Connects to a UDP port with DTLS.'], 'OPENSSL-DTLS-SERVER': ['port', 'Listens on a UDP port with DTLS.'],
  'UNIX-CONNECT': ['file', 'Connects to a Unix socket.'], 'UNIX-LISTEN': ['file', 'Creates a Unix socket and listens on it.'], 'UNIX-CLIENT': ['file', 'Connects to a Unix socket of any kind.'], 'UNIX-SENDTO': ['file', 'Sends packets to a Unix socket.'], 'UNIX-RECVFROM': ['file', 'Receives one packet on a Unix socket and can answer it.'], 'UNIX-RECV': ['file', 'Receives packets on a Unix socket.'],
  'ABSTRACT-CONNECT': ['name', 'Connects to an abstract Unix socket, which has no file.'], 'ABSTRACT-LISTEN': ['name', 'Listens on an abstract Unix socket, which has no file.'],
  'VSOCK-CONNECT': ['cid:port', 'Connects to a virtual machine or its host.'], 'VSOCK-LISTEN': ['port', 'Listens for connections between virtual machine and host.'],
  PROXY: ['proxy:host:port', 'Connects through an HTTP proxy.'], SOCKS4: ['proxy:host:port', 'Connects through a SOCKS 4 proxy.'], SOCKS4A: ['proxy:host:port', 'Connects through a SOCKS 4a proxy, which looks up the name.'], 'SOCKS5-CONNECT': ['proxy:proxy port?:host:port', 'Connects through a SOCKS 5 proxy.'],
  PTY: ['', 'Creates a virtual terminal, which other programs can use like a serial port.'], READLINE: ['', 'Terminal input with editing and history.'], TUN: ['address/bits?', 'Creates a virtual network card.'], INTERFACE: ['interface', 'Sends and receives raw packets on a network card.'],
  SOCKETPAIR: ['', 'Returns everything that is written to it.'], STALL: ['', 'Never sends or takes data. For tests.'], TEXT: ['text', 'Uses this text as the input.'],
};
const ALIASES: Record<string, string> = {
  'TCP-CONNECT': 'TCP', 'TCP-L': 'TCP-LISTEN', 'UDP-CONNECT': 'UDP', 'UDP-L': 'UDP-LISTEN', 'SCTP-CONNECT': 'SCTP', 'SCTP-L': 'SCTP-LISTEN', 'DCCP-CONNECT': 'DCCP', 'DCCP-L': 'DCCP-LISTEN', 'OPENSSL-CONNECT': 'OPENSSL', SSL: 'OPENSSL', 'SSL-L': 'OPENSSL-LISTEN', 'SSL-LISTEN': 'OPENSSL-LISTEN',
  UNIX: 'UNIX-CONNECT', 'UNIX-L': 'UNIX-LISTEN', FILE: 'GOPEN', ECHO: 'PIPE', FIFO: 'PIPE', 'PROXY-CONNECT': 'PROXY', SOCKS: 'SOCKS4', SOCKS5: 'SOCKS5-CONNECT',
};

export const SOCAT_OPTIONS: Record<string, string> = {
  fork: 'Handles each connection in its own process and keeps listening.', reuseaddr: 'The port can be used again at once after a restart.', reuseport: 'Several programs can listen on the same port.', bind: 'Own address to use.', range: 'Only these addresses can connect, e.g. `192.168.0.0/24`.', backlog: 'How many connections can wait.', 'max-children': 'Most processes at the same time.', 'accept-timeout': 'Stops after this many seconds without a connection.',
  'connect-timeout': 'Gives up after this many seconds.', sourceport: 'Own port to use.', lowport: 'Uses an own port below 1024.', pf: 'Version of IP, e.g. `ip4` or `ip6`.', 'protocol-family': 'Version of IP, e.g. `ip4` or `ip6`.', tcpwrap: 'Checks the lists of allowed and denied hosts.', 'allow-table': 'File with the allowed hosts.', 'deny-table': 'File with the denied hosts.',
  retry: 'How often to try again.', interval: 'Seconds between the attempts.', forever: 'Tries again without end.', nodelay: 'Sends small packets at once.', keepalive: 'Checks now and then if the other side is still there.', keepidle: 'Seconds without data before the first check.', keepintvl: 'Seconds between the checks.', keepcnt: 'How many checks can fail.', linger: 'Seconds to wait at the end for data that is still on its way.', mss: 'Largest size of a TCP segment.', cork: 'Sends only full packets.',
  broadcast: 'Allows broadcasts.', ttl: 'Highest number of hops for packets.', tos: 'Type of service for the packets.', 'ip-add-membership': 'Joins this multicast group.', 'ip-multicast-ttl': 'Highest number of hops for multicast packets.', 'ip-multicast-if': 'Network card for multicast.', 'ipv6-v6only': 'Accepts only IPv6.', 'so-bindtodevice': 'Uses only this network card.', sndbuf: 'Size of the send buffer.', rcvbuf: 'Size of the receive buffer.',
  user: 'Owner of the file or socket.', group: 'Group of the file or socket.', mode: 'Permissions of the file or socket.', 'user-early': 'Changes the owner before the access.', 'group-early': 'Changes the group before the access.', 'perm-early': 'Changes the permissions before the access.', 'unlink-early': 'Deletes an old file before the start.', 'unlink-close': 'Deletes the file at the end.', unlink: 'Deletes the file first.',
  append: 'Writes at the end of the file.', creat: 'Creates the file if it is missing.', create: 'Creates the file if it is missing.', trunc: 'Empties the file first.', excl: 'Stops if the file exists.', rdonly: 'Opens only for reading.', wronly: 'Opens only for writing.', rdwr: 'Opens for reading and writing.', nonblock: 'Does not wait when opening.', seek: 'Starts at this position.', 'seek-end': 'Starts at this distance from the end.', ftruncate: 'Cuts the file at this position.',
  pty: 'The program gets a virtual terminal.', ctty: 'The terminal controls the program.', setsid: 'Starts a new session.', stderr: 'Also passes on error messages.', pipes: 'Uses pipes instead of a socket.', nofork: 'Starts the program in the same process.', login: 'Starts the program as a login shell.', path: 'Folders to search for the program.', setuid: 'Runs as this user.', setgid: 'Runs as this group.', su: 'Runs as this user with their groups.', 'su-d': 'Runs as this user, looked up first.', chroot: 'Uses this folder as the root.', chdir: 'Changes to this folder.', cd: 'Changes to this folder.', umask: 'Permissions that new files do not get.', netns: 'Uses this network namespace.',
  raw: 'Passes on all keys unchanged. Outdated: use `rawer`.', rawer: 'Passes on all keys unchanged, without echo.', cfmakeraw: 'Passes on all keys unchanged.', echo: 'Shows typed characters. `echo=0` turns that off.', icanon: 'Reads line by line. `icanon=0` turns that off.', sane: 'Resets the terminal to normal settings.', escape: 'Character code that ends the input.', link: 'Creates this link to the terminal.', 'wait-slave': 'Waits until a program opens the terminal.', waitslave: 'Waits until a program opens the terminal.', ispeed: 'Speed of incoming data.', ospeed: 'Speed of outgoing data.', crtscts: 'Hardware flow control.', cs8: 'Uses 8 bits for a character.', parenb: 'Uses a parity bit.', cstopb: 'Uses two stop bits.', clocal: 'Ignores the modem lines.',
  crnl: 'Changes line ends between LF and CR LF.', crlf: 'Changes line ends between LF and CR LF.', cr: 'Changes line ends between LF and CR.', ignoreeof: 'Goes on reading after the end, like `tail -f`.', 'null-eof': 'An empty packet means the end.', 'shut-none': 'Does not close the sending side.', 'shut-down': 'Closes the sending side at the end.', readbytes: 'Reads only this many bytes.', lockfile: 'Stops if this file exists.', waitlock: 'Waits until this file is gone.', 'end-close': 'Closes the connection at the end without ending it for others.',
  cert: 'File with the own certificate.', certificate: 'File with the own certificate.', key: 'File with the private key.', cafile: 'File with the certificates to trust.', capath: 'Folder with the certificates to trust.', verify: 'Checks the certificate of the other side. `verify=0` turns that off.', commonname: 'Name that the certificate must have.', cn: 'Name that the certificate must have.', snihost: 'Host name to ask for (SNI).', cipher: 'Allowed ciphers.', ciphers: 'Allowed ciphers.', 'openssl-min-proto-version': 'Lowest version of TLS.', 'min-proto-version': 'Lowest version of TLS.', 'openssl-max-proto-version': 'Highest version of TLS.', 'max-proto-version': 'Highest version of TLS.', dhparams: 'File with Diffie-Hellman parameters.', dhparam: 'File with Diffie-Hellman parameters.', compress: 'Turns compression on or off.', fips: 'Uses only FIPS algorithms.',
  proxyport: 'Port of the HTTP proxy. Default: 8080.', 'proxy-authorization': 'Login for the proxy, as `user:password`.', proxyauth: 'Login for the proxy, as `user:password`.', 'proxy-authorization-file': 'File with the login for the proxy.', resolve: 'Looks up the name here, not on the proxy.', socksport: 'Port of the SOCKS proxy. Default: 1080.', socksuser: 'User name for the SOCKS proxy.', sockspass: 'Password for the SOCKS proxy.',
  history: 'File with the history of the input.', prompt: 'Text in front of the input.', noprompt: 'Shows no prompt.', noecho: 'Hides the input after a prompt that matches this pattern.', 'tun-name': 'Name of the network card.', 'tun-type': 'Kind of the network card: `tun` or `tap`.', 'iff-up': 'Turns the network card on.', 'iff-no-pi': 'Leaves out extra information about packets.',
};

export interface SocatPart { start: number; end: number; raw: string }
export interface SocatAddress {
  /** Full name of the type; missing if socat does not know the word. */
  type?: string; what?: string; ip?: '4' | '6';
  name: SocatPart; params: (SocatPart & { label: string })[]; options: (SocatPart & { name: string; value: string })[];
  /** Fewer or more values than the type needs. */
  wrong?: string;
}

const CLOSE: Record<string, string> = { '(': ')', '{': '}', '[': ']', "'": "'", '"': '"' };

/** Splits at `:` and `,`, but not inside quotes and brackets. */
function split(s: string): { sep: string; start: number; end: number }[] {
  const out = [{ sep: '', start: 0, end: s.length }], stack: string[] = [];
  let options = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i], top = stack[stack.length - 1];
    if (c === '\\') { i++; continue; }
    if (top) { if (c === top) stack.pop(); else if (top !== "'" && top !== '"' && Object.hasOwn(CLOSE, c)) stack.push(CLOSE[c]); continue; }
    if (Object.hasOwn(CLOSE, c)) { stack.push(CLOSE[c]); continue; }
    if (c === ',' || c === ':' && !options) { out[out.length - 1].end = i; out.push({ sep: c, start: i + 1, end: s.length }); if (c === ',') options = true; }
  }
  return out;
}

export function readSocat(s: string): SocatAddress {
  const all = split(s), part = (p: { start: number; end: number }) => ({ start: p.start, end: p.end, raw: s.slice(p.start, p.end) });
  const cut = all.findIndex(p => p.sep === ','), head = cut < 0 ? all : all.slice(0, cut), first = part(head[0]);
  const options = (cut < 0 ? [] : all.slice(cut)).filter(p => p.end > p.start).map(p => { const x = part(p), eq = x.raw.indexOf('='); return { ...x, name: (eq < 0 ? x.raw : x.raw.slice(0, eq)).toLowerCase(), value: eq < 0 ? '' : x.raw.slice(eq + 1) }; });
  // A path or a number works without a type.
  if (/^[^:,]*\//.test(first.raw)) return { type: 'GOPEN', what: TYPES.GOPEN[1], name: { ...first, end: first.start, raw: '' }, params: [{ ...part({ start: 0, end: head[head.length - 1].end }), label: 'file' }], options };
  if (/^\d+$/.test(first.raw) && head.length === 1) return { type: 'FD', what: TYPES.FD[1], name: { ...first, end: first.start, raw: '' }, params: [{ ...first, label: 'number' }], options };
  let key = first.raw.toUpperCase(), ip: '4' | '6' | undefined;
  const v = /^(TCP|UDP|SCTP|DCCP)([46])(-.+)?$/.exec(key);
  if (v) { key = v[1] + (v[3] ?? ''); ip = v[2] as '4' | '6'; }
  if (Object.hasOwn(ALIASES, key)) key = ALIASES[key];
  const known = Object.hasOwn(TYPES, key) ? TYPES[key] : undefined, labels = known?.[0] ? known[0].split(':') : [];
  let given = head.slice(1);
  // The command of EXEC, and text, can contain colons.
  if (labels.length === 1 && /^(?:command|text|file)/.test(labels[0]) && given.length > 1) given = [{ ...given[0], end: given[given.length - 1].end }];
  const need = labels.filter(l => !l.endsWith('?')), use = given.length >= labels.length ? labels : need;
  const params = given.map((p, i) => ({ ...part(p), label: (use[i] ?? 'value').replace(/\?$/, '') }));
  const wrong = known && (given.length < need.length || given.length > labels.length || params.some(p => !p.raw)) ? `${labels.length ? `${key}:${labels.map(l => `<${l.replace(/\?$/, '')}>`).join(':')}` : key}` : undefined;
  return { type: known ? key : undefined, what: known?.[1], ip, name: first, params, options, wrong };
}
