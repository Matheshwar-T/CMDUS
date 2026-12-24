/** Explanations for typed argument values: paths, URLs, modes, hosts, images. */
import type { ArgType } from '../knowledge/schema';
import type { Word } from './script';
import type { Environment } from './types';

const UNIX_DIRS: Record<string, string> = {
  home: 'Directory that usually contains users\' home directories.',
  etc: 'System-wide configuration files.', usr: 'Installed programs, libraries and shared data.', bin: 'Essential executable programs.',
  sbin: 'System administration programs.', var: 'Variable data such as logs, caches and spools.', log: 'Log files.', tmp: 'Temporary files, often cleared on reboot.',
  opt: 'Optional add-on software.', dev: 'Device files.', proc: 'Virtual filesystem with process and kernel information.', sys: 'Virtual filesystem exposing kernel objects.',
  root: 'Home directory of the root user.', mnt: 'Temporary mount points.', media: 'Mount points for removable media.', lib: 'Shared libraries.', boot: 'Boot loader files and kernels.',
  srv: 'Data served by this system.', run: 'Runtime data since last boot.', local: 'Locally installed software (under /usr/local).', share: 'Architecture-independent shared data.',
  Documents: 'The user\'s Documents folder.', Downloads: 'The user\'s Downloads folder.', Desktop: 'The user\'s Desktop folder.', Pictures: 'The user\'s Pictures folder.', Music: 'The user\'s Music folder.', Videos: 'The user\'s Videos folder.',
  Users: 'Directory containing Windows user profiles.', Windows: 'The Windows system directory.', 'Program Files': 'Default install location for 64-bit Windows programs.', System32: 'Core Windows system files.',
  '.venv': 'Conventional name for a Python virtual environment directory.', '.git': 'Git repository metadata.', '.ssh': 'SSH keys and configuration.', '.config': 'Per-user application configuration.',
};

export interface PathPart { start: number; end: number; raw: string; text: string }

export function explainPath(w: Word, env: Environment): PathPart[] {
  const parts: PathPart[] = [];
  const raw = w.raw;
  // Only split simple unquoted or fully quoted paths so offsets stay exact.
  let body = raw;
  let off = w.start;
  if (/^(["']).*\1$/s.test(raw)) { body = raw.slice(1, -1); off += 1; }
  else if (/["'$`]/.test(raw)) return parts;
  const win = env !== 'bash';
  const sepRe = win ? /[\\/]/ : /\//;
  let i = 0;
  const push = (s: number, e: number, text: string) => parts.push({ start: off + s, end: off + e, raw: body.slice(s, e), text });
  if (win && /^\\\\[^\\]/.test(body)) {
    const m = /^\\\\([^\\]+)\\?([^\\]*)/.exec(body)!;
    push(0, 2, 'UNC prefix: the path is on a network share.');
    push(2, 2 + m[1].length, `Server name '${m[1]}'.`);
    if (m[2]) push(3 + m[1].length, 3 + m[1].length + m[2].length, `Share name '${m[2]}'.`);
    i = 3 + m[1].length + m[2].length;
  } else if (win && /^[A-Za-z]:/.test(body)) {
    push(0, 2, `Drive ${body.slice(0, 2).toUpperCase()}.`);
    i = 2;
    if (sepRe.test(body[2] ?? '')) { push(2, 3, 'Root of the drive.'); i = 3; }
  } else if (body.startsWith('/')) {
    push(0, 1, win ? 'Root of the current drive.' : 'Root directory: the top of the filesystem tree.');
    i = 1;
  } else if (body.startsWith('~')) {
    const m = /^~([A-Za-z0-9_.-]*)/.exec(body)!;
    push(0, m[0].length, m[1] ? `Home directory of user '${m[1]}'.` : 'Tilde: the current user\'s home directory ($HOME).');
    i = m[0].length;
    if (body[i] === '/') i++;
  }
  const segs: { s: number; e: number }[] = [];
  let start = i;
  for (let k = i; k <= body.length; k++) {
    if (k === body.length || (sepRe.test(body[k]) && body[k - 1] !== '\\')) {
      if (k > start) segs.push({ s: start, e: k });
      start = k + 1;
    }
  }
  segs.forEach((g, idx) => {
    const name = body.slice(g.s, g.e);
    const last = idx === segs.length - 1;
    let text: string;
    if (name === '..') text = 'Parent directory (one level up).';
    else if (name === '.') text = 'Current directory.';
    else if (name === '*') text = 'Wildcard: every name in this directory.';
    else if (/[*?[]/.test(name)) text = `Glob pattern '${name}' matching several names.`;
    else if (UNIX_DIRS[name]) text = `${name}: ${UNIX_DIRS[name]}`;
    else if (/\\ /.test(name)) text = `'${name.replace(/\\ /g, ' ')}' (the backslash escapes the space).`;
    else if (last) text = /\.[A-Za-z0-9]{1,6}$/.test(name) && !name.startsWith('.') ? `'${name}': the target file.` : `'${name}': the target.`;
    else text = `'${name}': a directory in the path.`;
    if (!last && parts.length === 1 && parts[0].raw === '/' && name === 'home') text = UNIX_DIRS.home;
    if (idx === 1 && body.startsWith('/home/') ) text = `'${name}': a user's home directory (here, user '${name}').`;
    push(g.s, g.e, text);
  });
  if (segs.length === 0 && parts.length === 0 && body === '-') push(0, 1, 'Dash: the previous directory or standard input, depending on the command.');
  if (parts.length === 1 && parts[0].raw === body && !/^(\.\.?|~|\/|-)$/.test(body)) return [];
  return parts;
}

export function explainSpecial(value: string, type: ArgType, env: Environment): string | null {
  if (type === 'mode') {
    if (/^[0-7]{3,4}$/.test(value)) {
      const d = value.slice(-3).split('').map(Number);
      const who = ['owner', 'group', 'others'];
      const perm = (n: number) => [n & 4 ? 'read' : '', n & 2 ? 'write' : '', n & 1 ? 'execute' : ''].filter(Boolean).join('+') || 'no access';
      return `Octal ${value}: ${d.map((n, k) => `${who[k]} ${perm(n)}`).join(', ')}.`;
    }
    if (/^[ugoa]*[+=-][rwxXst]+/.test(value)) return 'Symbolic mode: who (u owner, g group, o others, a all), then + add, - remove or = set, then permissions (r w x).';
  }
  if (type === 'user-host') {
    const m = /^(?:([^@:]+)@)([^:]+)(?::(.*))?$/.exec(value);
    if (m) return `Logs in as user '${m[1]}' on host '${m[2]}'${m[3] && !/^\d+$/.test(m[3]) ? `, path '${m[3]}'` : ''}.`;
  }
  if (type === 'url') {
    try {
      const u = new URL(value);
      return `Scheme ${u.protocol.replace(':', '')}, host ${u.hostname}${u.port ? `, port ${u.port}` : ''}${u.pathname !== '/' ? `, path ${u.pathname}` : ''}${u.search ? ', with a query string' : ''}.`;
    } catch { return null; }
  }
  if (type === 'image') {
    const m = /^(?:(.+)\/)?([^/:@]+)(?::([^@]+))?(?:@(.+))?$/.exec(value);
    if (m) return `Image '${m[2]}'${m[1] ? ` from '${m[1]}'` : ''}${m[3] ? `, tag '${m[3]}'` : ', tag latest (default)'}${m[4] ? `, pinned by digest` : ''}.`;
  }
  if (type === 'port' && /^\d+$/.test(value)) {
    const p = Number(value);
    if (p < 1 || p > 65535) return 'Out of range: ports are 1-65535.';
    const known: Record<number, string> = { 22: 'SSH default', 80: 'HTTP', 443: 'HTTPS', 3306: 'MySQL', 5432: 'PostgreSQL', 6379: 'Redis', 8080: 'common alternate HTTP', 2222: 'a common alternate SSH port' };
    return known[p] ? `Port ${p} (${known[p]}).` : `Port ${p}.`;
  }
  if (type === 'host') {
    if (/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(value)) return value.includes('/') ? 'IPv4 network in CIDR notation.' : 'IPv4 address.';
    if (/^[0-9a-f:]+:[0-9a-f:]*$/i.test(value)) return 'IPv6 address.';
  }
  if (type === 'directory' && value === '-' && env === 'bash') return 'The previous directory ($OLDPWD).';
  return null;
}
