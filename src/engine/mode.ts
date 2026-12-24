/**
 * Permissions of files: modes of `chmod`, `umask` and `find -perm`, owners, access control lists, attributes and
 * capabilities. The rules for modes follow modechange.c of GNU. Nothing here touches a file.
 */
export interface Part { start: number; end: number; text: string }
export interface Reading { text: string; parts?: Part[]; error?: string }

const code = (s: string) => `\`${s.replace(/`/g, "'").slice(0, 80)}\``;
const list = (a: string[], last = 'and') => (a.length < 2 ? a[0] ?? '' : `${a.slice(0, -1).join(', ')} ${last} ${a[a.length - 1]}`);

const ALL = 0o7777, SETUID = 0o4000, SETGID = 0o2000, STICKY = 0o1000;
export interface Change { op: '+' | '-' | '='; kind: 'set' | 'copy' | 'X'; affected: number; value: number; mentioned: number; start: number; end: number; who: string; what: string }

/** Reads a mode such as `755`, `u+x,go-w` or `=644`. The result is undefined if chmod would refuse it. */
export function parseMode(s: string): Change[] | undefined {
  if (/^[0-7]/.test(s)) {
    if (!/^[0-7]+$/.test(s) || parseInt(s, 8) > ALL) return undefined;
    const value = parseInt(s, 8);
    return [{ op: '=', kind: 'set', affected: ALL, value, mentioned: s.length < 5 ? value & (SETUID | SETGID) | STICKY | 0o777 : ALL, start: 0, end: s.length, who: '', what: s }];
  }
  const out: Change[] = [];
  let at = 0;
  for (const clause of s.split(',')) {
    const m = /^([ugoa]*)((?:[-+=](?:[0-7]+|[ugo]|[rwxXst]*))+)$/.exec(clause);
    if (!m) return undefined;
    let affected = 0;
    for (const c of m[1]) affected |= { u: SETUID | 0o700, g: SETGID | 0o070, o: STICKY | 0o007, a: ALL }[c]!;
    let i = at + m[1].length, first = true;
    for (const a of m[2].matchAll(/([-+=])([^-+=]*)/g)) {
      const op = a[1] as Change['op'], what = a[2], start = first ? at : i, end = i + a[0].length;
      let value = 0, kind: Change['kind'] = 'set', mentioned: number | undefined, on = affected;
      if (/^\d/.test(what)) {
        value = parseInt(what, 8);
        if (value > ALL || m[1] || end !== at + clause.length) return undefined;
        on = mentioned = ALL;
      } else if (/^[ugo]$/.test(what)) { kind = 'copy'; value = { u: 0o700, g: 0o070, o: 0o007 }[what]!; }
      else for (const c of what) { if (c === 'X') kind = 'X'; else value |= { r: 0o444, w: 0o222, x: 0o111, s: SETUID | SETGID, t: STICKY }[c]!; }
      out.push({ op, kind, affected: on, value, mentioned: mentioned ?? (on ? on & value : value), start, end, who: m[1], what });
      i = end; first = false;
    }
    at += clause.length + 1;
  }
  return out;
}

/** The permissions after a change. `dir`: the file is a folder. */
export function applyMode(changes: Change[], old: number, dir = false, umask = 0o022): number {
  let mode = old & ALL;
  for (const c of changes) {
    const keep = (dir ? SETUID | SETGID : 0) & ~c.mentioned;
    let value = c.value;
    if (c.kind === 'copy') { value &= mode; value |= (value & 0o444 ? 0o444 : 0) | (value & 0o222 ? 0o222 : 0) | (value & 0o111 ? 0o111 : 0); }
    if (c.kind === 'X' && (mode & 0o111 || dir)) value |= 0o111;
    value &= (c.affected || ~umask) & ~keep;
    if (c.op === '=') mode = mode & ((c.affected ? ~c.affected : 0) | keep) | value;
    else if (c.op === '+') mode |= value;
    else mode &= ~value;
  }
  return mode & ALL;
}

export const octal = (mode: number) => mode.toString(8).padStart(mode > 0o777 ? 4 : 3, '0');
/** `rwxr-xr-x` as in `ls -l`. */
export function letters(mode: number): string {
  const s = [6, 3, 0].map(k => { const n = mode >> k; return [n & 4 ? 'r' : '-', n & 2 ? 'w' : '-', n & 1 ? 'x' : '-']; });
  if (mode & SETUID) s[0][2] = mode & 0o100 ? 's' : 'S';
  if (mode & SETGID) s[1][2] = mode & 0o010 ? 's' : 'S';
  if (mode & STICKY) s[2][2] = mode & 0o001 ? 't' : 'T';
  return s.flat().join('');
}
/** The mode of nine letters, or undefined. */
export function fromLetters(s: string): number | undefined {
  if (!/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(s)) return undefined;
  let mode = 0;
  [...s].forEach((c, i) => { if (/[rwxst]/.test(c)) mode |= 0o400 >> i; });
  return mode | (/s/i.test(s[2]) ? SETUID : 0) | (/s/i.test(s[5]) ? SETGID : 0) | (/t/i.test(s[8]) ? STICKY : 0);
}
/** The mode in letters for chmod, such as `u=rwx,go=rx`. */
export function symbolic(mode: number): string {
  const groups = new Map<string, string>();
  [['u', 6, SETUID, 's'], ['g', 3, SETGID, 's'], ['o', 0, STICKY, 't']].forEach(([who, k, bit, letter]) => {
    const n = mode >> (k as number), what = `${n & 4 ? 'r' : ''}${n & 2 ? 'w' : ''}${n & 1 ? 'x' : ''}${mode & (bit as number) ? letter : ''}`;
    groups.set(what, (groups.get(what) ?? '') + who);
  });
  return [...groups].map(([what, who]) => `${who === 'ugo' ? 'a' : who}=${what}`).join(',');
}

const rights = (n: number) => list([n & 4 ? 'read' : '', n & 2 ? 'write' : '', n & 1 ? 'execute' : ''].filter(Boolean)) || 'nothing';
const SPECIAL: [number, string][] = [[SETUID, 'setuid (the program runs with the rights of its owner)'], [SETGID, 'setgid (the program runs with the rights of the group; in a folder, new files get its group)'], [STICKY, 'sticky bit (in a folder, only the owner of a file can delete it)']];
/** `rwxr-xr-x`: what each class may do. */
export function describe(mode: number, short = false): string {
  const classes = ['owner', 'group', 'others'].map((who, k) => `${who} ${rights(mode >> (6 - 3 * k) & 7)}`).filter(c => !short || !c.endsWith('nothing'));
  const special = SPECIAL.filter(([bit]) => mode & bit).map(x => x[1]);
  return `${code(letters(mode))}: ${classes.length ? `${classes.join('; ')}.` : ''}${special.length ? `${classes.length ? ' Also: ' : ''}${list(special)}.` : ''}`;
}

const WHO: Record<string, string> = { u: 'the owner', g: 'the group', o: 'others', a: 'everybody' };
const people = (who: string) => (/a/.test(who) || /u/.test(who) && /g/.test(who) && /o/.test(who) ? 'everybody' : list([...new Set(who)].map(c => WHO[c])));
function changeText(c: Change, umask: boolean): string {
  if (/^[0-7]/.test(c.what)) return c.op === '=' ? `Sets exactly ${describe(c.value)}` : `${c.op === '+' ? 'Adds' : 'Takes away'} these bits: ${describe(c.value)}`;
  const who = c.who ? people(c.who) : umask ? 'everybody, except for the bits in the umask' : 'everybody';
  if (c.kind === 'copy') { const from = WHO[c.what]; return c.op === '=' ? `Gives ${who} the same rights as ${from}.` : `${c.op === '+' ? 'Adds the rights that' : 'Takes away the rights that'} ${from} ${from === 'others' ? 'have' : 'has'}, for ${who}.`; }
  const names = [...new Set(c.what)].map(l => ({
    r: 'read', w: 'write', x: 'execute', X: 'execute (only for folders, and for files that somebody can execute already)',
    s: `${/a/.test(c.who) || !c.who || /u/.test(c.who) && /g/.test(c.who) ? 'setuid and setgid' : /u/.test(c.who) ? 'setuid' : /g/.test(c.who) ? 'setgid' : '`s` (no effect for others)'}`,
    t: /[oa]/.test(c.who) || !c.who ? 'the sticky bit' : '`t` (no effect without `o` or `a`)',
  })[l]!);
  if (!names.length) return c.op === '=' ? `Takes away all rights from ${who}.` : 'Changes nothing.';
  return c.op === '=' ? `Sets the rights of ${who} to exactly ${list(names)}.` : c.op === '+' ? `Adds ${list(names)} for ${who}.` : `Takes ${list(names)} away from ${who}.`;
}

function badMode(s: string): string {
  if (/^\d+$/.test(s)) return /[89]/.test(s) ? `${code(s)} is not a mode: digits go from 0 to 7.` : `${code(s)} is not a mode: there are at most four digits, for example ${code('0755')}.`;
  if (/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(s)) { const m = fromLetters(s)!; return `${code(s)} is the form of ${code('ls -l')}. For chmod, write ${code(octal(m))} or ${code(symbolic(m))}.`; }
  if (/\s/.test(s)) return 'A mode has no spaces. Write commas between the parts, for example `u=rw,go=r`.';
  const bad = s.split(',').find(c => !parseMode(c));
  if (bad === '') return 'There is a comma too many in the mode.';
  if (bad && /^[ugoarwxXst]+$/.test(bad)) return `${code(bad)} needs ${code('+')}, ${code('-')} or ${code('=')}, for example ${code(/^[ugoa]+[rwxXst]+$/.test(bad) ? bad.replace(/^([ugoa]+)/, '$1+') : /^[rwxXst]+$/.test(bad) ? `u+${bad}` : `${bad}+r`)}.`;
  const letter = bad && /[^ugoarwxXst0-7=+,-]/.exec(bad)?.[0];
  return letter ? `${code(letter)} is not possible in a mode. Who: ${code('u')}, ${code('g')}, ${code('o')}, ${code('a')}. What: ${code('r')}, ${code('w')}, ${code('x')}, ${code('X')}, ${code('s')}, ${code('t')}.` : `${code(bad ?? s)} is not a mode. The form is ${code('u+x')}, ${code('go-w')} or ${code('644')}.`;
}

function digitParts(s: string): Part[] {
  const names = ['Special bits', 'Owner', 'Group', 'Others'];
  return [...s].slice(-4).map((d, i, a) => {
    const k = i + 4 - a.length, n = +d, at = s.length - a.length + i;
    const sum = [4, 2, 1].filter(b => n & b), text = k ? rights(n) : list(['setuid', 'setgid', 'sticky bit'].filter((_, b) => n & 4 >> b)) || 'none';
    return { start: at, end: at + 1, text: `${names[k]}: ${text}${sum.length > 1 ? ` (${sum.join(' + ')})` : ''}.` };
  });
}

/** The mode of `chmod`, `mkdir -m` and `install -m`. */
export function readMode(s: string): Reading {
  const c = parseMode(s);
  if (!c) return { text: '', error: badMode(s) };
  if (/^\d/.test(s)) return { text: `${describe(c[0].value)}`, parts: digitParts(s) };
  if (c.length === 1) return { text: changeText(c[0], true) };
  return { text: 'Several changes, from left to right.', parts: c.map(x => ({ start: x.start, end: x.end, text: changeText(x, true) })) };
}

/** What new files and folders get with a umask. */
export const withUmask = (mask: number) => ({ file: 0o666 & ~mask, dir: 0o777 & ~mask });
export function readUmask(s: string): Reading {
  const c = parseMode(s);
  if (!c || /^\d/.test(s) && c[0].value > 0o777) return { text: '', error: c ? 'The umask has at most three digits after a zero, for example `022`.' : badMode(s) };
  const after = (mask: number) => { const n = withUmask(mask); return `New files get ${code(letters(n.file))} (${octal(n.file)}), new folders ${code(letters(n.dir))} (${octal(n.dir)}).`; };
  if (/^\d/.test(s)) {
    const taken = ['the owner', 'the group', 'others'].map((who, k) => [who, c[0].value >> (6 - 3 * k) & 7] as const).filter(x => x[1]).map(([who, n]) => `${rights(n)} from ${who}`);
    return { text: `Takes away ${taken.length ? list(taken) : 'nothing'}. ${after(c[0].value)}` };
  }
  const known = ['u', 'g', 'o'].every(w => c.some(x => x.op === '=' && x.kind === 'set' && (x.who.includes(w) || /a|^$/.test(x.who))));
  return { text: `In letters, the umask says what stays allowed.${known ? ` ${after(0o777 & ~applyMode(c, 0, false, 0))}` : ''}`, parts: c.length > 1 ? c.map(x => ({ start: x.start, end: x.end, text: changeText(x, false) })) : undefined };
}

/** `644`, `-u=w` or `/222` after `find -perm`. */
export function readPerm(s: string): Reading {
  if (/^\+[0-7ugoa]/.test(s) && !/^\+[ugoa]*[-+=]/.test(s)) return { text: '', error: `${code('-perm +…')} was removed from GNU find. Write ${code(`-perm /${s.slice(1)}`)}: at least one of the bits is set.` };
  const sign = /^[-/]/.exec(s)?.[0] ?? '', c = parseMode(s.slice(sign.length));
  if (!c) return { text: '', error: badMode(s.slice(sign.length)) };
  const mode = applyMode(c, 0, false, 0);
  return { text: `${sign === '-' ? 'All of these bits must be set, others can be set too' : sign === '/' ? mode ? 'At least one of these bits must be set' : 'Fits every file' : 'The mode must be exactly this'}: ${describe(mode, sign !== '')}` };
}

/** `user:group` of chown. */
export function readOwner(s: string): Reading {
  const who = (x: string, kind: string) => (/^\+?\d+$/.test(x) ? `the ${kind} with the number ${x.replace('+', '')}` : `the ${kind} ${code(x)}`);
  const m = /^([^:]*)(:?)([^:]*)$/.exec(s);
  if (!m) return { text: '', error: 'The form is `user`, `user:group` or `:group`.' };
  const [, user, colon, group] = m;
  if (!user && !group) return { text: 'Changes nothing: there is no name.' };
  if (!colon) return { text: `New owner: ${who(user, 'user')}. The group stays.` };
  if (!group) return { text: `New owner: ${who(user, 'user')}. The group becomes the login group of this user, because of the colon.` };
  return { text: user ? `New owner: ${who(user, 'user')}. New group: ${who(group, 'group')}.` : `New group: ${who(group, 'group')}. The owner stays.`, parts: user ? [{ start: 0, end: user.length, text: 'User.' }, { start: user.length + 1, end: s.length, text: 'Group.' }] : undefined };
}

/** Entries of `setfacl -m` and `-x`: `u:lisa:rw,g:dev:r-x`. */
export function readAcl(s: string): Reading {
  const parts: Part[] = [];
  let at = 0;
  for (const raw of s.split(',')) {
    const start = at, entry = raw.trim();
    at += raw.length + 1;
    if (!entry) return { text: '', error: 'There is a comma too many in the list.' };
    const p = entry.split(':').map(x => x.trim());
    const preset = /^d(efault)?$/.test(p[0]) && p.length > 1;
    if (preset) p.shift();
    const kind = /^u(ser)?$/.test(p[0]) ? 'user' : /^g(roup)?$/.test(p[0]) ? 'group' : /^m(ask)?$/.test(p[0]) ? 'mask' : /^o(ther)?$/.test(p[0]) ? 'other' : '';
    if (kind && p.length > 1) p.shift();
    else if (kind === 'mask' || kind === 'other') p.shift();
    // `u::rwx`, `m::rx` and `m:rx` are all allowed.
    let name = '', perms: string | undefined;
    if (kind === 'mask' || kind === 'other') { if (p.length > 1 && !p[0]) p.shift(); perms = p.shift(); }
    else { name = p.shift() ?? ''; perms = p.shift(); }
    if (p.length || perms !== undefined && !/^([rwxX-]*|[0-7])$/.test(perms)) return { text: '', error: `${code(entry)} is not an entry. The form is ${code('u:name:rwx')}, ${code('g:name:r-x')}, ${code('o::r')} or ${code('m::rx')}.` };
    const target = kind === 'mask' ? 'Mask, the most that groups and named users can get' : kind === 'other' ? 'Others' : kind === 'group' ? (name ? `Group ${code(name)}` : 'Group of the file') : name ? `User ${code(name)}` : 'Owner of the file';
    const n = perms && /^\d$/.test(perms) ? +perms : [...perms ?? ''].reduce((a, c) => a | ({ r: 4, w: 2, x: 1 }[c] ?? 0), 0);
    const what = perms === undefined ? '' : /X/.test(perms) ? `${n ? `${rights(n)}, and ` : ''}execute only for folders and programs` : rights(n);
    parts.push({ start, end: start + raw.length, text: `${preset ? 'For new files in this folder. ' : ''}${target}${what ? `: ${what}` : ''}.` });
  }
  return parts.length === 1 ? { text: parts[0].text } : { text: 'Entries of the access control list.', parts };
}

const ACE: Record<string, string> = {
  delete: 'delete it', readattr: 'read its basic attributes', writeattr: 'write its basic attributes', readextattr: 'read its extended attributes', writeextattr: 'write its extended attributes', readsecurity: 'read its access list', writesecurity: 'change its permissions and owner', chown: 'change its owner',
  list: 'list the folder', search: 'look up names in the folder', add_file: 'add files', add_subdirectory: 'add folders', delete_child: 'delete things in the folder', read: 'read', write: 'write', append: 'append', execute: 'execute',
  file_inherit: 'new files inherit this', directory_inherit: 'new folders inherit this', limit_inherit: 'only one level inherits this', only_inherit: 'counts only for what inherits it',
};
/** An entry of macOS: `admin allow read,write`. */
export function readAce(s: string): Reading {
  const m = /^(?:(user|group):)?(.+?)[\s:]+(allow|deny)[\s:]+([\w,\s]+)$/.exec(s.trim());
  if (!m) return { text: '', error: `The form is ${code('name allow read,write')} or ${code('name deny delete')}.` };
  const words = m[4].split(/[,\s]+/).filter(Boolean), bad = words.find(w => !Object.hasOwn(ACE, w));
  if (bad) return { text: '', error: `${code(bad)} is not a right of access lists on macOS. Examples: ${code('read')}, ${code('write')}, ${code('delete')}, ${code('list')}.` };
  return { text: `${m[3] === 'allow' ? 'Allows' : 'Forbids'} ${m[1] === 'group' ? 'the group ' : m[1] === 'user' ? 'the user ' : ''}${code(m[2])}: ${words.map(w => ACE[w]).join(', ')}.` };
}

export const ATTRIBUTES: Record<string, string> = {
  a: 'append only: writing can only add to the end', A: 'the time of the last access is not saved', c: 'compressed on the disk', C: 'no copy-on-write', d: 'skipped by backups with `dump`', D: 'changes in the folder are written at once', e: 'uses extents', F: 'names in the folder ignore capital letters', i: 'immutable: nobody can change, rename or delete it', j: 'data goes through the journal', m: 'never compressed', P: 'the folder passes on its project number', s: 'blocks are overwritten with zeros on deletion', S: 'changes are written at once', t: 'no tail-merging', T: 'top of a folder hierarchy, for the placement on the disk', u: 'content is kept on deletion', x: 'direct access without cache (DAX)',
};
/** `+i` or `-a` of chattr. */
export function readAttributes(s: string): Reading {
  const m = /^([-+=])([A-Za-z]*)$/.exec(s), bad = m && [...m[2]].find(c => !Object.hasOwn(ATTRIBUTES, c));
  if (!m) return { text: '', error: 'The form is `+i`, `-i` or `=ie`.' };
  if (bad) return { text: '', error: /[EINV]/.test(bad) ? `${code(bad)} can only be shown by ${code('lsattr')}, not changed.` : `${code(bad)} is not an attribute of chattr.` };
  if (!m[2]) return { text: m[1] === '=' ? 'Takes away all attributes.' : 'Changes nothing.' };
  return { text: `${m[1] === '+' ? 'Adds' : m[1] === '-' ? 'Takes away' : 'Sets exactly'}: ${[...m[2]].map(c => ATTRIBUTES[c]).join('; ')}.` };
}

const CAPS: Record<string, string> = {
  chown: 'change the owner of any file', dac_override: 'ignore the permissions of files', dac_read_search: 'read every file and folder', fowner: 'act like the owner of any file', fsetid: 'keep setuid and setgid bits', kill: 'send signals to every process', setgid: 'change its groups', setuid: 'change its user', setpcap: 'change capabilities', linux_immutable: 'set the attributes `i` and `a`',
  net_bind_service: 'use ports below 1024', net_broadcast: 'broadcast and multicast', net_admin: 'change the network settings', net_raw: 'use raw sockets, for example for ping', ipc_lock: 'lock memory', ipc_owner: 'ignore permissions of shared memory', sys_module: 'load kernel modules', sys_rawio: 'talk to the hardware directly', sys_chroot: 'use chroot', sys_ptrace: 'watch and change other processes', sys_pacct: 'use process accounting', sys_admin: 'do many tasks of the administrator, almost like root', sys_boot: 'restart the computer', sys_nice: 'change priorities', sys_resource: 'pass over limits', sys_time: 'set the clock', sys_tty_config: 'set up terminals',
  mknod: 'make device files', lease: 'use leases on files', audit_write: 'write to the audit log', audit_control: 'change the audit settings', setfcap: 'set capabilities of files', mac_override: 'ignore the rules of a security module', mac_admin: 'change the rules of a security module', syslog: 'read the kernel log', wake_alarm: 'wake up the computer', block_suspend: 'keep the computer awake', audit_read: 'read the audit log', perfmon: 'measure the performance of the system', bpf: 'load BPF programs', checkpoint_restore: 'save and restore processes',
};
/** `cap_net_bind_service=+ep` of setcap. */
export function readCaps(s: string): Reading {
  if (s === '-') return { text: 'Reads the capabilities from the standard input.' };
  const out: string[] = [];
  for (const clause of s.trim().split(/\s+/)) {
    const m = /^([a-z_,]*)((?:[-+=][eip]*)+)$/i.exec(clause);
    if (!m) return { text: '', error: `The form is ${code('cap_net_bind_service=+ep')}.` };
    const names = m[1].toLowerCase().split(',').filter(Boolean), bad = names.find(n => n !== 'all' && !Object.hasOwn(CAPS, n.replace(/^cap_/, '')) || n !== 'all' && !n.startsWith('cap_'));
    if (bad) return { text: '', error: `${code(bad)} is not a capability. The names start with ${code('cap_')}, for example ${code('cap_net_raw')}.` };
    const flags = [...new Set(m[2].replace(/[-+=]/g, ''))].map(f => ({ e: 'active from the start', p: 'permitted', i: 'inherited' }[f]!));
    out.push(`${names.length ? names.map(n => (n === 'all' ? 'all rights of root' : CAPS[n.slice(4)])).join('; ') : 'all capabilities'}${flags.length ? ` (${list(flags)})` : ' (none active)'}`);
  }
  return { text: `The program may: ${out.join('. ')}.` };
}

const FILE_STAT: Record<string, string> = {
  a: 'permissions in digits', A: 'permissions in letters', b: 'number of blocks', B: 'size of these blocks', C: 'SELinux context', d: 'device number', D: 'device number in hex', f: 'raw mode in hex', F: 'kind of file', g: 'number of the group', G: 'name of the group', h: 'number of hard links', i: 'inode number', m: 'mount point', n: 'name', N: 'quoted name, with the target of a link', o: 'best size for reading and writing', s: 'size in bytes', r: 'device type', R: 'device type in hex', t: 'major device type in hex', T: 'minor device type in hex', u: 'number of the owner', U: 'name of the owner',
  w: 'time of creation', W: 'time of creation in seconds since 1970', x: 'last access', X: 'last access in seconds since 1970', y: 'last change of the content', Y: 'last change of the content in seconds since 1970', z: 'last change of the content or the permissions', Z: 'last change of the content or the permissions, in seconds since 1970',
};
const SYSTEM_STAT: Record<string, string> = { a: 'free blocks for normal users', b: 'blocks in total', c: 'inodes in total', d: 'free inodes', f: 'free blocks', i: 'ID of the file system in hex', l: 'longest possible name', n: 'name', s: 'block size', S: 'basic block size', t: 'type in hex', T: 'type of the file system' };
/** `%a %n` of GNU stat. */
export function readStat(s: string, system = false): Reading {
  const table = system ? SYSTEM_STAT : FILE_STAT, parts: Part[] = [];
  for (const m of s.matchAll(/%([-#0 +']*)(\d*)(?:\.(\d+))?([HLQ]?)([A-Za-z%])/g)) {
    const known = m[5] === '%' ? 'A percent sign.' : Object.hasOwn(table, m[5]) ? `${table[m[5]][0].toUpperCase()}${table[m[5]].slice(1)}.` : '';
    if (!known) return { text: '', error: `${code(m[0])} is not a value of ${code('stat')} here.` };
    parts.push({ start: m.index, end: m.index + m[0].length, text: `${m[4] === 'H' ? 'Major part. ' : m[4] === 'L' ? 'Minor part. ' : m[4] === 'Q' ? 'Quoted. ' : ''}${known}` });
  }
  return { text: 'Values that start with `%` are filled in.', parts };
}

export const READERS: Record<string, (s: string) => Reading> = { mode: readMode, umask: readUmask, perm: readPerm, owner: readOwner, acl: readAcl, ace: readAce, attributes: readAttributes, capabilities: readCaps, 'stat-format': s => readStat(s) };

export interface Listing { type: string; mode: number; extra: string; owner?: string; group?: string; name?: string }
const TYPES: Record<string, string> = { '-': 'file', d: 'folder', l: 'symbolic link', b: 'block device', c: 'character device', p: 'named pipe', s: 'socket', D: 'door' };
/** A line of `ls -l`, or only its first word. */
export function readListing(line: string): Listing | undefined {
  const m = /^([bcdlpsD-])([r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-])([.+@]?)(?:\s+(.*))?$/.exec(line.trim().slice(0, 2000));
  if (!m) return undefined;
  const w = /^\d+\s+(\S+)\s+(\S+)\s+(?:\d+,\s*)?\S+\s+(?:\d{4}-\d\d-\d\d\s+(?:\d\d:\d\d\S*(?:\s+[+-]\d{4})?\s+)?|\S+\s+\S+\s+[\d:]+\s+)(.+)$/.exec(m[4] ?? '');
  return { type: TYPES[m[1]], mode: fromLetters(m[2])!, extra: { '+': 'There is also an access control list: `getfacl` shows it (macOS: `ls -le`).', '@': 'The file has extended attributes (macOS): `ls -l@` shows them.', '.': 'The file has an SELinux context: `ls -Z` shows it.' }[m[3]] ?? '', owner: w?.[1], group: w?.[2], name: w?.[3] };
}

export interface Hint { severity: 'error' | 'warning' | 'info'; message: string; word: number; risk?: 'data-loss' }
const SYSTEM = /^(?:\/|\/\*|\/(?:etc|usr|bin|sbin|lib|lib64|var|boot|dev|sys|proc|home|root|opt|System|Library)(?:\/\*?)?)$/;
const KEY = /(?:^|\/)(?:id_(?:rsa|dsa|ecdsa|ed25519)(?:_sk)?|[^/]+\.(?:pem|key))$/;

/** Mistakes in a line of chmod, chown and their relatives. `mode` is the place of the mode in `words`. */
export function hints(name: string, words: { value: string }[], mode: number, files: number[], recursive: boolean): Hint[] {
  const out: Hint[] = [], v = words[mode]?.value ?? '', add = (severity: Hint['severity'], message: string, word = mode, risk?: Hint['risk']) => { out.push({ severity, message, word, risk }); };
  const whole = files.find(i => SYSTEM.test(words[i].value));
  if (recursive && /^(chmod|chown|chgrp|setfacl|chattr)$/.test(name) && whole !== undefined) add('warning', `This changes ${code(words[whole].value)} with everything inside. It can make the system unusable: programs such as ${code('sudo')} and ${code('ssh')} need exact owners and permissions, and there is no undo.`, whole, 'data-loss');
  if (name === 'chown') {
    if (mode >= 0 && /^[A-Za-z_][\w-]*\.[A-Za-z_][\w-]*$/.test(v)) add('warning', `Write a colon between user and group: ${code(v.replace('.', ':'))}. The dot is an old form, and names can have dots themselves.`);
    return out;
  }
  if (name !== 'chmod' || mode < 0) return out;
  const c = parseMode(v);
  if (!c) {
    const other = files.find(i => parseMode(words[i].value) && /^[0-7]{3,4}$|[-+=]/.test(words[i].value));
    if (other !== undefined && /[./]|^[\w-]{3,}$/.test(v) && !/^\d+$/.test(v)) add('error', `The mode comes before the file: ${code(`chmod ${words[other].value} ${v}`)}.`);
    return out;
  }
  if (v === '-r' && files.length > 0 && /^[0-7]{3,4}$/.test(words[files[0]].value)) { add('warning', `${code('-r')} takes away the right to read. For all files in a folder, write a capital letter: ${code('-R')}.`); return out; }
  const digits = /^[0-7]+$/.test(v), exact = digits || c.every(x => x.op === '='), result = applyMode(c, 0, false, 0o022);
  if (digits && v.length < 3) add('warning', `Missing digits count as zeros at the start: ${code(v)} means ${code(v.padStart(3, '0'))}, ${code(letters(c[0].value))}.`);
  const open = c.some(x => x.op !== '-' && x.kind === 'set' && x.affected & 2 && x.value & 2);
  if (open && result & 2 && !(result & STICKY)) add('warning', `Everybody on this computer can then ${files.some(i => /\/$/.test(words[i].value)) ? 'add and delete files here' : 'change it'}${digits ? `. Usually ${code('644')} is enough for files and ${code('755')} for folders and programs` : ''}. If a program has no access, change the owner with ${code('chown')} instead.`);
  if (recursive && exact && !/X/.test(v) && !(result & 2)) {
    if (result & 0o111) add('info', `This also makes every normal file executable. Better: ${code(`chmod -R ${symbolic(result & 0o666).replace(/([ugoa]+=)([rw]*)/g, (_, w: string, r: string) => w + r + ([...w].some(k => result >> ({ u: 6, g: 3, o: 0, a: 0 }[k] ?? 9) & 1) ? 'X' : ''))}`)}. The capital ${code('X')} is for folders and programs only.`);
    else if (result & 0o444) add('warning', `Without ${code('x')}, nobody can enter the folders inside, and the command itself can stop there. Use ${code(`${symbolic(result).replace(/([ugoa]+=)([rw]*r[rw]*)/g, '$1$2X')}`)}: the capital ${code('X')} is for folders and programs only.`);
  }
  for (const i of files) if (exact && KEY.test(words[i].value) && result & 0o077) { add('warning', `ssh refuses a private key that others can read. Use ${code('600')}.`, i); break; }
  if (c.length === 1 && c[0].op === '+' && !c[0].who && /w/.test(c[0].what)) add('info', `Without a letter in front, the umask counts. With the usual ${code('022')}, only the owner gets the right to write. For the group: ${code('g+w')}.`);
  if (result & SETUID && files.some(i => /\.(sh|py|pl|rb|bash)$/.test(words[i].value))) add('warning', 'Linux ignores setuid for scripts.');
  else if (result & SETUID && c.some(x => x.value & SETUID && x.op !== '-')) add('info', 'A program with setuid runs with the rights of its owner, whoever starts it. If the owner is root, an error in the program gives everybody the rights of root.');
  return out;
}
