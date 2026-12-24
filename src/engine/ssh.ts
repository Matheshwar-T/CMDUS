import { SSH_ALGORITHMS, SSH_ALIASES, SSH_EXTRA, SSH_KEYS, SSH_MATCH, SSH_OLD, SSH_VALUES, isWeak, type SshKey } from './sshdata';

export type Side = 'client' | 'server';
export interface Part { start: number; end: number; raw: string }
export interface Hint { severity: 'error' | 'warning' | 'info'; text: string }

const code = (s: string) => `\`${s}\``;

export interface Forward {
  /** What each part means, in order. */
  parts: (Part & { text: string; port: boolean })[];
  listen: { host?: string; port?: string; path?: string };
  /** Missing for a SOCKS proxy. */
  connect?: { host?: string; port?: string; path?: string };
  text: string;
  reach: 'own' | 'all' | 'address';
}

/** Names that every system knows as ports. */
const SERVICES = new Set('ssh http https domain smtp pop3 pop3s imap imaps ldap ldaps ftp telnet ntp sunrpc snmp'.split(' '));
const isPort = (s: string, zero = false) => /^\d+$/.test(s) ? +s <= 65535 && (zero || +s > 0) : SERVICES.has(s);

/** Reads `[address:]port:host:hostport` and its other forms, with the rules of OpenSSH. Returns undefined if ssh would refuse it. */
export function readForward(s: string, kind: 'L' | 'R' | 'D'): Forward | undefined {
  const fields: (Part & { value: string })[] = [];
  for (let i = 0; i <= s.length && fields.length < 5;) {
    const m = /^(?:\[([^\]]*)\]|((?:\\.|[^:\\])*))(?=:|$)/.exec(s.slice(i));
    if (!m) return undefined;
    fields.push({ start: i, end: i + m[0].length, raw: m[0], value: m[1] ?? m[2] });
    i += m[0].length + 1;
  }
  const n = fields.length, path = fields.map(f => f.value.startsWith('/')), v = fields.map(f => f.value);
  const listen: Forward['listen'] = {}, labels: ('lh' | 'lp' | 'ls' | 'ch' | 'cp' | 'cs')[] = [];
  let connect: Forward['connect'];
  if (n === 1) labels.push(path[0] ? 'ls' : 'lp');
  else if (n === 2) labels.push(...(path[0] && path[1] ? ['ls', 'cs'] : path[1] ? ['lp', 'cs'] : ['lh', 'lp']) as typeof labels);
  else if (n === 3) labels.push(...(path[0] ? ['ls', 'ch', 'cp'] : path[2] ? ['lh', 'lp', 'cs'] : ['lp', 'ch', 'cp']) as typeof labels);
  else if (n === 4) labels.push('lh', 'lp', 'ch', 'cp');
  else return undefined;
  labels.forEach((l, i) => {
    const to = l[0] === 'l' ? listen : (connect ??= {});
    to[l[1] === 'h' ? 'host' : l[1] === 'p' ? 'port' : 'path'] = v[i];
  });
  if (kind === 'D' ? !!connect : !connect && kind !== 'R') return undefined;
  if (listen.port !== undefined && !isPort(listen.port, kind === 'R') || connect?.port !== undefined && !isPort(connect.port) || connect?.host === '') return undefined;
  const here = kind === 'R' ? 'the server' : 'your computer', there = kind === 'R' ? 'your computer' : 'the server';
  const reach = listen.path || listen.host === undefined || /^(?:localhost|127\.[\d.]+|::1)$/i.test(listen.host) ? 'own' : ['', '*', '0.0.0.0', '::'].includes(listen.host) ? 'all' : 'address';
  const from = listen.path ? `The socket ${code(listen.path)} on ${here}` : listen.port === '0' ? 'A free port on the server' : `Port ${code(listen.port!)} on ${here}`;
  const target = connect && (connect.path ? `the socket ${code(connect.path)} of ${there}` : `${code(`${connect.host!.includes(':') ? `[${connect.host}]` : connect.host}:${connect.port}`)}, as seen from ${there}`);
  const self = connect?.host && /^(?:localhost|127\.[\d.]+|::1)$/i.test(connect.host) ? ` ${code(connect.host)} is ${there} itself here.` : '';
  const TEXT = {
    lh: `Address of ${here} that listens.${reach === 'all' ? ' This is every address, so other computers can connect.' : reach === 'own' ? ` Only programs on ${here} can connect.` : ''}`, lp: `Port that opens on ${here}.${listen.port === '0' ? ' 0 means any free port.' : ''}`, ls: `Socket that opens on ${here}.`,
    ch: `Target, as seen from ${there}.${self}`, cp: 'Port of the target.', cs: `Socket on the side of ${there}.`,
  };
  return { parts: fields.map((f, i) => ({ start: f.start, end: f.end, raw: f.raw, text: TEXT[labels[i]], port: labels[i][1] === 'p' })), listen, connect, reach, text: target ? `${from} leads to ${target}.${self}` : `${from} becomes a SOCKS proxy. Its connections go out from ${there}.` };
}

export interface Target { user?: Part; host: Part; port?: Part; path?: Part; uri: boolean }

/** `user@host`, `ssh://user@host:port`, and with `file` also `user@host:path`. */
export function readTarget(s: string, file = false): Target | undefined {
  const at = (start: number, raw: string): Part => ({ start, end: start + raw.length, raw });
  const uri = /^(?:ssh|scp|sftp):\/\/(?:([^@/]*)@)?(\[[^\]]+\]|[^:/@]+)(?::(\d+))?(\/.*)?$/.exec(s);
  if (uri) {
    let p = s.indexOf('//') + 2;
    const user = uri[1] !== undefined ? at(p, uri[1]) : undefined; if (user) p = user.end + 1;
    const host = at(p, uri[2]); p = host.end;
    const port = uri[3] ? at(p + 1, uri[3]) : undefined; if (port) p = port.end;
    return { user, host, port, path: uri[4] ? at(p, uri[4]) : undefined, uri: true };
  }
  let rest = s, path: Part | undefined;
  if (file) {
    const m = /^((?:[^@:/\\]*@)?(?:\[[^\]]+\]|[^:/\\[\]]+)):([^]*)$/.exec(s);
    if (!m) return undefined;
    rest = m[1]; path = at(m[1].length + 1, m[2]);
  }
  const cut = rest.lastIndexOf('@');
  if (cut === rest.length - 1) return undefined;
  return { user: cut >= 0 ? at(0, rest.slice(0, cut)) : undefined, host: at(cut + 1, rest.slice(cut + 1)), path, uri: false };
}

const LEVELS = ['quiet', 'fatal', 'error', 'info', 'verbose', 'debug', 'debug1', 'debug2', 'debug3'];
const FACILITIES = ['daemon', 'user', 'auth', 'authpriv', ...'01234567'.split('').map(n => `local${n}`)];
const isTime = (s: string) => /^(?:\d+[smhdw]|\d*\.\d+s)*(?:\d+|\d*\.\d+)?$/i.test(s) && s !== '' && (s.match(/s|\d$/gi) ?? []).length < 2;

/** Settings whose values have a form of their own. The values are joined with spaces. */
const FORMS: Record<string, [RegExp, string]> = {
  escapechar: [/^(?:[^]|\^[^]|none)$/, 'one character, `^` and a letter, or `none`'],
  ipqos: [/^(?:none|af[1-4][1-3]|cs[0-7]|ef|le|va|lowdelay|throughput|reliability|1?\d?\d|2[0-4]\d|25[0-5])(?: (?:none|af[1-4][1-3]|cs[0-7]|ef|le|va|lowdelay|throughput|reliability|1?\d?\d|2[0-4]\d|25[0-5]))?$/i, 'one or two names such as `af21`, `cs1` or `none`'],
  obscurekeystroketiming: [/^(?:yes|no|true|false|interval:(?:[1-9]\d{0,2}|1000))$/, '`yes`, `no` or `interval:80`'],
  rekeylimit: [/^(?:default|0|1[6-9]|[2-9]\d|\d{3,}|\d+(?:\.\d+)?[kmgtpe])b?(?: (?:none|(?:\d+[smhdw])*\d*))?$/i, 'an amount such as `1G`, and after it a time if you want'],
  permitremoteopen: [/^(?:any|none|(?:(?:\*|\[[^\]]+\]|[^\s:/]+):(?:\d+|\*)(?: |$))+)$/, '`any`, `none` or `host:port`'],
  permitopen: [/^(?:any|none|(?:(?:\*|\[[^\]]+\]|[^\s:/]+):(?:\d+|\*)(?: |$))+)$/, '`any`, `none` or `host:port`'],
  tunneldevice: [/^(?:\d+|any)(?::(?:\d+|any))?$/i, 'numbers of tunnel devices such as `0:0`, or `any`'],
  streamlocalbindmask: [/^[0-7]{1,4}$/, 'an octal number such as `0177`'],
  sendenv: [/^[^=]+$/, 'only names, without a value. To set a value, use `SetEnv`'],
  proxyjump: [/^(?:ssh:\/\/[^/]+\/?|[^/]+)$/, '`user@host:port`'],
};

export function findKey(name: string, side: Side): { key?: SshKey; id: string; alias: boolean; old: boolean; extra?: string } {
  const low = name.toLowerCase(), own = (o: object) => Object.hasOwn(o, low), id = SSH_KEYS[side].has(low) ? low : own(SSH_ALIASES) ? SSH_ALIASES[low] : low;
  return { key: SSH_KEYS[side].get(id), id, alias: id !== low, old: SSH_OLD[side].includes(low), extra: own(SSH_EXTRA) ? SSH_EXTRA[low] : undefined };
}

/** Pattern with `*` and `?`. Each star takes as little as possible, so long patterns stay fast. */
const glob = (p: string) => ({ test: (s: string) => {
  const a = p.toLowerCase(), b = s.toLowerCase();
  let i = 0, j = 0, star = -1, from = 0;
  while (j < b.length) {
    if (a[i] === '*') { star = i++; from = j; } else if (i < a.length && (a[i] === '?' || a[i] === b[j])) { i++; j++; } else if (star >= 0) { i = star + 1; j = ++from; } else return false;
  }
  while (a[i] === '*') i++;
  return i === a.length;
} });
const list = (a: string[]) => a.map(code).join(', ');

/** What OpenSSH would say about the value of a setting, plus advice. */
export function checkSetting(key: SshKey, args: string[], side: Side): Hint[] {
  const out: Hint[] = [], id = key.name.toLowerCase(), k = key.kind, v = args[0], low = v?.toLowerCase();
  const bad = (text: string) => { out.push({ severity: 'error', text }); return out; };
  const add = (severity: Hint['severity'], text: string) => { out.push({ severity, text }); };
  if (v === undefined || v === '' && k !== 'c') return bad(`${code(key.name)} needs a value.`);
  if (!/^[+c?LR]$/.test(k) && !k.startsWith('+') && args.length > 1) return bad(`${code(key.name)} takes only one value. Put a value with spaces in double quotes.`);
  if (k === 'f' && !(side === 'client' ? ['yes', 'no', 'true', 'false'] : ['yes', 'no']).includes(low)) return bad(`${code(key.name)} must be ${code('yes')} or ${code('no')}.`);
  if (k.startsWith('e:')) { const ok = k.slice(2).split(','); if (!ok.includes(low)) return bad(`${code(v)} does not work for ${code(key.name)}. Possible: ${list(ok.filter(x => !/^(?:true|false)$/.test(x)))}.`); }
  if ((k === 't' || k === 'T') && !isTime(v) && !(k === 'T' && v === 'none')) return bad(`${code(key.name)} needs a time, such as ${code('30')}, ${code('10m')} or ${code('1h30m')}.`);
  if (k === 'n' && !/^\d+$/.test(v)) return bad(`${code(key.name)} needs a number.`);
  if (k === 'p' && !isPort(v)) return bad('Ports go from 1 to 65535.');
  if (k === 'l' && !LEVELS.includes(low)) return bad(`${code(v)} is not a log level. Possible: ${list(LEVELS.map(x => x.toUpperCase()))}.`);
  if (k === 'y' && !FACILITIES.includes(low)) return bad(`${code(v)} is not a log facility.`);
  if (/^[LRD]$/.test(k) && !/\$\{/.test(args.join())) {
    const f = readForward(args.join(':'), k as 'L');
    if (!f) return bad(k === 'D' ? `${code(key.name)} needs a port, such as ${code('1080')}.` : `${code(key.name)} needs a port and a target, such as ${code(`${key.name} 8080 localhost:80`)}.`);
    if (f.reach === 'all' && k !== 'R') add('warning', 'Every computer that can reach yours can use this port.');
  }
  if (k.startsWith('a:')) {
    const known = SSH_ALGORITHMS[k.slice(2)], names = v.replace(/^[+^-]/, '').split(','), removes = v.startsWith('-');
    const odd = removes ? [] : names.filter(n => !(/[*?]/.test(n) ? known.some(k => glob(n).test(k)) : known.includes(n))), weak = names.filter(isWeak);
    if (odd.length) add('info', `CMDUS does not know ${list(odd)}. If ssh does not know it either, it stops. ${code(`ssh -Q ${{ cipher: 'cipher', mac: 'mac', kex: 'kex', sig: 'sig' }[k.slice(2)]}`)} lists the names.`);
    if (weak.length && !removes) add('warning', `Old and weak: ${list(weak)}. Use this only for an old device that knows nothing better, and only for that host.`);
  }
  if (Object.hasOwn(FORMS, id) && !FORMS[id][0].test(args.join(' '))) return bad(`${code(key.name)} needs ${FORMS[id][1]}.`);
  if (id === 'controlpersist' && args.length > 1 || id === 'addkeystoagent' && args.length > 1 && (low !== 'confirm' || args.length > 2 || !isTime(args[1]))) return bad(`${code(key.name)} takes only one value${id === 'addkeystoagent' ? `, or ${code('confirm')} and a time` : ''}.`);
  if (id === 'channeltimeout' && !(args.length === 1 && v === 'none') && args.some(a => !/^[^=]+=./.test(a) || !isTime(a.slice(a.indexOf('=') + 1)) && !a.endsWith('=none'))) bad(`${code(key.name)} needs a kind and a time, such as ${code('session=10m')}.`);
  if (id === 'canonicaldomains' && args.some(a => !/^[a-z\d_][\w.-]*$/i.test(a)) && v !== 'none') bad('These must be names of domains.');
  if (id === 'canonicalizepermittedcnames' && v !== 'none' && args.some(a => !/^[^:]+:[^:]+$/.test(a))) bad(`${code(key.name)} needs the form ${code('*.a.example.com:*.b.example.com')}.`);
  if (id === 'addkeystoagent' && !/^(?:yes|no|true|false|ask|confirm)$/i.test(v) && !isTime(v)) bad(`${code(key.name)} must be ${list(['yes', 'no', 'ask', 'confirm'])} or a time.`);
  if (id === 'controlpersist' && !/^(?:yes|no|true|false)$/.test(v) && !isTime(v)) bad(`${code(key.name)} must be ${list(['yes', 'no'])} or a time.`);
  if (id === 'setenv' && args.some(a => !a.includes('='))) bad(`${code('SetEnv')} needs ${code('NAME=value')}.`);
  if (side === 'client') {
    if (id === 'stricthostkeychecking' && /^(?:no|off|false)$/.test(low)) add('warning', `ssh no longer notices if somebody pretends to be the server. ${code('accept-new')} also asks nothing, but still refuses a changed key.`);
    if (id === 'userknownhostsfile' && args.includes('/dev/null')) add('warning', 'ssh forgets the key of the server each time, so it cannot notice a wrong server.');
    if (id === 'forwardagent' && !/^(?:no|false)$/.test(low)) add('info', `The administrator of the server can use your keys while you are connected. To go on to another server, ${code('ProxyJump')} (${code('-J')}) is safer.`);
    if (id === 'gatewayports' && /^(?:yes|true)$/.test(low)) add('warning', 'Other computers can use your forwarded ports.');
  } else {
    if (id === 'permitrootlogin' && low === 'yes') add('warning', `Everybody can guess the password of root. Better: ${code('prohibit-password')} or ${code('no')}.`);
    if (id === 'passwordauthentication' && low === 'yes') add('info', 'Passwords can be guessed. Keys are safer. Test the login with a key before you turn passwords off.');
    if (id === 'permitemptypasswords' && low === 'yes') add('warning', 'Accounts without password are open to everybody.');
    if (id === 'pubkeyauthentication' && low === 'no') add('warning', 'This turns off the safest kind of login.');
    if (id === 'strictmodes' && low === 'no') add('warning', 'The server then accepts key files that other users could change.');
    if (id === 'permituserenvironment' && low === 'yes') add('warning', 'Users can get around limits this way, for example with `LD_PRELOAD`.');
    if (id === 'gatewayports' && low === 'yes') add('warning', 'Forwarded ports are open for every computer that reaches the server.');
    if (id === 'loglevel' && low.startsWith('debug')) add('info', 'Debug levels write private data of users to the log. Use them only for a short time.');
  }
  return out;
}

export interface Token extends Part { value: string }

/** Splits a line like OpenSSH: name, an optional `=`, then values with quotes. `#` starts a comment. */
export function splitLine(line: string): { name?: Token; args: Token[]; open: boolean } {
  const m = /^\s*([^\s=#"']+)(?:\s*=\s*|\s+|$)/.exec(line);
  if (!m) return { args: [], open: false };
  const start = m[0].indexOf(m[1]), name = { start, end: start + m[1].length, raw: m[1], value: m[1] }, args: Token[] = [];
  let i = m[0].length, open = false;
  while (i < line.length) {
    if (/\s/.test(line[i])) { i++; continue; }
    if (line[i] === '#') break;
    const from = i;
    let value = '', q = '';
    for (; i < line.length && (q || !/\s/.test(line[i])); i++) {
      const c = line[i];
      if (c === '\\' && (/["'\\]/.test(line[i + 1] ?? '') || !q && line[i + 1] === ' ')) value += line[++i];
      else if (q ? c === q : c === '"' || c === "'") q = q ? '' : c;
      else value += c;
    }
    open ||= !!q;
    args.push({ start: from, end: i, raw: line.slice(from, i), value });
  }
  return { name, args, open };
}

/** What a value means, in words. */
export function valueText(key: SshKey, args: string[]): string {
  const id = key.name.toLowerCase(), low = args[0]?.toLowerCase() ?? '', known = Object.hasOwn(SSH_VALUES, id) ? SSH_VALUES[id] : undefined, same = low === 'true' ? 'yes' : low === 'false' ? 'no' : low;
  if (known && Object.hasOwn(known, same)) return known[same];
  if (/^[LRD]$/.test(key.kind)) return readForward(args.join(':'), key.kind as 'L')?.text ?? '';
  if (key.kind.startsWith('a:')) return low.startsWith('+') ? 'Adds these to the normal list.' : low.startsWith('-') ? 'Removes these from the normal list.' : low.startsWith('^') ? 'Puts these first in the normal list.' : 'Uses only these.';
  if (key.kind === 'f' && args.length === 1) return same === 'yes' ? 'Turned on.' : same === 'no' ? 'Turned off.' : '';
  return '';
}

export interface ConfigLine { line: number; raw: string; name: string; value: string; text: string; hints: Hint[]; block?: string }
export interface Config { lines: ConfigLine[]; notes: Hint[] }

const REPEAT = new Set(['host', 'match', 'include', 'identityfile', 'certificatefile', 'localforward', 'remoteforward', 'dynamicforward', 'port', 'listenaddress', 'hostkey', 'hostcertificate', 'subsystem']);

export function readConfig(src: string, side: Side): Config {
  if (/-----BEGIN [A-Z ]*PRIVATE KEY/.test(src)) throw new Error('This is a private key. Do not paste it anywhere.');
  if (src.length > 200_000) throw new Error('The text is too long.');
  const lines: ConfigLine[] = [], notes: Hint[] = [], seen: { id: string; line: number; block: number }[] = [], unknown: { test(s: string): boolean }[] = [];
  let block: string | undefined, no = 0, every = true, inMatch = false;
  const set = new Map<string, string>();
  src.split(/\r?\n/).slice(0, 5000).forEach((raw, i) => {
    const { name, args, open } = splitLine(raw);
    if (!name) { if (/^\s*[="']/.test(raw)) lines.push({ line: i + 1, raw, name: '', value: '', text: 'This line has no name of a setting.', hints: [{ severity: 'error', text: 'A line must start with the name of a setting.' }], block }); return; }
    const { key, id, alias, old, extra } = findKey(name.value, side), hints: Hint[] = [], v = args.map(a => a.value);
    const isBlock = id === 'match' || id === 'host' && side === 'client';
    let text = key ? key.text : '';
    if (isBlock) { block = `${key!.name} ${args.map(a => a.raw).join(' ')}`; no++; every = id === 'host' ? v.length === 1 && v[0] === '*' : v.length === 1 && v[0]?.toLowerCase() === 'all'; inMatch = id === 'match'; }
    if (open) hints.push({ severity: 'error', text: 'A quotation mark is not closed.' });
    if (key) {
      hints.push(...checkSetting(key, v, side));
      if (alias) hints.push({ severity: 'info', text: `Old name. Today: ${code(key.name)}.` });
      if (id === 'match' && v.length) hints.push(...checkMatch(v, side));
      else if (id === 'host') text = v.length === 1 && v[0] === '*' ? 'Block for all servers.' : `Block for ${list(v.filter(x => !x.startsWith('!')))}${v.some(x => x.startsWith('!')) ? `, but not for ${list(v.filter(x => x.startsWith('!')).map(x => x.slice(1)))}` : ''}. The names are those you type after ${code('ssh')}.`;
      else if (!hints.some(h => h.severity === 'error')) { const t = valueText(key, v); if (t) text += ` ${t}`; }
      if (id === 'include') hints.push({ severity: 'info', text: 'CMDUS does not see these files.' });
      if (id === 'ignoreunknown') unknown.push(...v.join(',').split(',').slice(0, 50).map(glob));
      if (side === 'server' && inMatch && !isBlock && !key.match) hints.push({ severity: 'error', text: `${code(key.name)} is not allowed after ${code('Match')}. Move it above the first ${code('Match')}.` });
      if (!isBlock && !REPEAT.has(id) && !key.kind.startsWith('+')) {
        const before = seen.find(s => s.id === id && (s.block === no || s.block === -1));
        if (before && !(side === 'server' && inMatch && before.block !== no)) hints.push({ severity: 'warning', text: `No effect: line ${before.line} already sets this, and the first value wins.${side === 'client' && before.block !== no ? ` Put ${code('Host *')} at the end of the file.` : ''}` });
        else seen.push({ id, line: i + 1, block: every && side === 'client' ? -1 : no });
      }
      if (!inMatch && !set.has(id)) set.set(id, v[0]?.toLowerCase() ?? '');
    } else if (old) { text = 'Setting without effect.'; hints.push({ severity: 'info', text: 'OpenSSH no longer uses this setting. You can delete the line.' }); }
    else if (extra) { text = extra; if (!unknown.some(r => r.test(name.value))) hints.push({ severity: 'warning', text: `Other versions stop with an error here.${side === 'client' ? ` To avoid it, write ${code(`IgnoreUnknown ${name.value}`)} above.` : ''}` }); }
    else {
      const other = findKey(name.value, side === 'client' ? 'server' : 'client').key;
      text = other ? other.text : 'CMDUS does not know this setting.';
      if (!unknown.some(r => r.test(name.value))) hints.push({ severity: 'error', text: other ? `This belongs into the configuration of the ${side === 'client' ? 'server (`sshd_config`)' : 'client (`ssh_config`)'}.` : `OpenSSH stops with "Bad configuration option".${near(id, side)}` });
    }
    lines.push({ line: i + 1, raw, name: name.raw, value: args.map(a => a.raw).join(' '), text, hints, block: isBlock ? undefined : block });
  });
  if (side === 'server') {
    if (set.get('passwordauthentication') === 'no' && set.get('kbdinteractiveauthentication') !== 'no' && set.get('usepam') === 'yes') notes.push({ severity: 'warning', text: `Passwords can still work: with ${code('UsePAM yes')}, also set ${code('KbdInteractiveAuthentication no')}.` });
    if (set.get('passwordauthentication') === 'no' && set.get('pubkeyauthentication') === 'no') notes.push({ severity: 'warning', text: 'Neither passwords nor keys are allowed. You can lock yourself out.' });
    if (lines.length) notes.push({ severity: 'info', text: `Test the file with ${code('sudo sshd -t')} before you restart the server, and keep your present connection open until a new login works.` });
  } else if (lines.length) notes.push({ severity: 'info', text: `${code('ssh -G name')} shows the settings that ssh really uses for a server. It does not connect.` });
  return { lines, notes };
}

function checkMatch(v: string[], side: Side): Hint[] {
  const known = SSH_MATCH[side], out: Hint[] = [], single = side === 'client' ? ['all', 'canonical', 'final'] : ['all', 'invalid-user'];
  for (let i = 0; i < v.length; i++) {
    const eq = v[i].indexOf('='), name = (eq > 0 ? v[i].slice(0, eq) : v[i]).replace(side === 'client' ? /^!/ : /^$/, '').toLowerCase();
    if (!Object.hasOwn(known, name)) { out.push({ severity: 'error', text: `${code(v[i])} is not a condition of ${code('Match')}. Possible: ${list(Object.keys(known))}.` }); break; }
    if (name === 'all' && v.length > 1 && !(side === 'client' && v.length === 2 && i === 1 && /^(?:canonical|final)$/i.test(v[0]))) { out.push({ severity: 'error', text: `${code('all')} must stand alone.` }); break; }
    if (single.includes(name)) continue;
    if (eq > 0 ? eq === v[i].length - 1 : v[++i] === undefined) out.push({ severity: 'error', text: `${code(name)} needs a value.` });
  }
  return out;
}

/** Suggests a name with one or two different letters. */
function near(id: string, side: Side): string {
  if (id.length > 40) return '';
  let best = '', least = 3;
  for (const [k, key] of SSH_KEYS[side]) {
    if (Math.abs(k.length - id.length) >= least) continue;
    let row = Array.from({ length: k.length + 1 }, (_, i) => i);
    for (let i = 1; i <= id.length; i++) row = row.reduce<number[]>((r, _, j) => { r.push(j ? Math.min(r[j - 1] + 1, row[j] + 1, row[j - 1] + (id[i - 1] === k[j - 1] ? 0 : 1)) : i); return r; }, []);
    if (row[k.length] < least) { least = row[k.length]; best = key.name; }
  }
  return best ? ` Did you mean ${code(best)}?` : '';
}
