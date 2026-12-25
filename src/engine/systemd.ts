/** Unit files of systemd: `.service`, `.timer`, `.socket` and the like. The checks follow systemd 263. */
import { Builder, code, type Out } from './builder';
import type { CommandSummary, Explanation, SyntaxNode } from './types';
import { readMode } from './mode';
import { near } from './tmux';
import { calendarText, calendarWords, readCalendar, readSpan, spanText } from './systemdtime';
import { KNOWN_UNITS, OLD, SECTIONS, SPECIFIERS, UNIT_TYPES, VALUES, type Setting } from './systemddata';

type RunShell = (text: string, shell: 'bash') => Explanation;
export interface UnitWord { start: number; end: number; value: string; quoted: boolean }
export interface Entry { section: string; name: string; value: string; start: number; end: number; from: number; to: number }

const HEADER = /^\[([^\]\n]*)\]\s*$/, UNIT_NAME = /^[\w:.\\@%-]+$/;
const YES = /^(1|yes|y|true|t|on)$/i, NO = /^(0|no|n|false|f|off)$/i;
/** Sections of other files that look the same. */
const FOREIGN: Record<string, string> = {
  Match: 'systemd-networkd or udev', Network: 'systemd-networkd', NetDev: 'systemd-networkd', Link: 'systemd-networkd or udev', Address: 'systemd-networkd', Route: 'systemd-networkd', DHCPv4: 'systemd-networkd', DHCPv6: 'systemd-networkd', Journal: 'the log (`journald.conf`)', Login: 'the logins (`logind.conf`)', Manager: 'systemd itself (`system.conf`)', Resolve: 'systemd-resolved (`resolved.conf`)', Time: 'the clock (`timesyncd.conf`)', Sleep: 'sleep (`sleep.conf`)', Coredump: 'crashes (`coredump.conf`)', OOM: 'systemd-oomd', Exec: 'systemd-nspawn', Files: 'systemd-nspawn', Partition: 'systemd-repart', Transfer: 'systemd-sysupdate',
  Container: 'Podman (Quadlet)', Pod: 'Podman (Quadlet)', Volume: 'Podman (Quadlet)', Kube: 'Podman (Quadlet)', Image: 'Podman (Quadlet)', Build: 'Podman (Quadlet)', 'Desktop Entry': 'a desktop (`.desktop`)', 'D-BUS Service': 'D-Bus',
};
const SIGNALS: Record<string, string> = { HUP: 'often: read the settings again', INT: 'like Ctrl+C', QUIT: 'end with a memory image', KILL: 'end at once, without a chance to save', TERM: 'please end', ABRT: 'end with a memory image', USR1: 'meaning depends on the program', USR2: 'meaning depends on the program', STOP: 'pause', CONT: 'go on', WINCH: 'the window has a new size; some servers use it for a slow end', PIPE: 'nobody reads the output any more', ALRM: 'an alarm', CHLD: 'a child process has ended', TSTP: 'pause, like Ctrl+Z', SEGV: 'memory error', TRAP: 'stop of a debugger', BUS: 'memory error', FPE: 'calculation error', ILL: 'invalid instruction', URG: 'urgent data', XCPU: 'too much processor time', XFSZ: 'file too large', VTALRM: 'an alarm', PROF: 'an alarm', IO: 'data is there', PWR: 'power is failing', SYS: 'forbidden system call', STKFLT: 'memory error', TTIN: 'read without a terminal', TTOU: 'write without a terminal' };
const signal = (v: string): string | undefined => { const s = v.replace(/^SIG/, ''); if (Object.hasOwn(SIGNALS, s)) return `Signal ${code(`SIG${s}`)}: ${SIGNALS[s]}.`; return /^RTMIN(\+\d+)?$|^RTMAX(-\d+)?$/.test(s) ? 'Signal without a fixed meaning.' : /^\d+$/.test(v) && +v > 0 && +v < 65 ? `Signal number ${v}.` : undefined; };
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Several lines of these add up. An empty value removes the earlier ones. */
const SINGLE = /^(b|t|n|s|%|m|g|=)$/;

/** What a unit name means: `nginx` is a service, `backup@home.timer` an instance of a template. */
export function unitText(name: string, file = false): { text: string; error?: string } {
  const dot = name.lastIndexOf('.'), type = dot < 0 ? '' : name.slice(dot + 1), at = name.indexOf('@');
  if (Object.hasOwn(KNOWN_UNITS, name)) return { text: `${upper(KNOWN_UNITS[name])}.` };
  if (!Object.hasOwn(UNIT_TYPES, type)) return file ? { text: 'Unit without a type.', error: `${code(name)} needs an ending, for example ${code(`${name}${/^(network|network-online|multi-user|graphical|default|timers|sockets|local-fs|remote-fs|basic|sysinit)$/.test(name) ? '.target' : '.service'}`)}.` } : { text: name.startsWith('/') ? `Unit of the path ${code(name)}.` : `Service ${code(name)}.` };
  const base = name.slice(0, at < 0 ? dot : at), what = type === 'service' ? 'Service' : upper(UNIT_TYPES[type]);
  if (at > 0) { const instance = name.slice(at + 1, dot); return { text: instance ? `${what}: ${code(base)} for ${/^%[iI]$/.test(instance) ? 'the same instance' : code(instance)}, made from the template ${code(`${base}@.${type}`)}.` : `${what}: the template ${code(name)}. It starts only with a name after ${code('@')}.` }; }
  return { text: `${what} ${code(base)}.` };
}

/** Splits a value into words, as systemd does: quotes keep words together. */
export function unitWords(text: string, base = 0): UnitWord[] {
  const out: UnitWord[] = [];
  for (let i = 0; i < text.length;) {
    if (/\s/.test(text[i])) { i++; continue; }
    const start = i;
    let value = '', quote = '', quoted = false;
    for (; i < text.length && (quote || !/\s/.test(text[i])); i++) {
      if (text[i] === quote) quote = '';
      else if (!quote && /["']/.test(text[i])) { quote = text[i]; quoted = true; }
      else if (text[i] === '\\' && i + 1 < text.length) value += text[++i];
      else value += text[i];
    }
    out.push({ start: base + start, end: base + i, value, quoted });
  }
  return out;
}

const listenText = (v: string): string | undefined => {
  if (/^\d+$/.test(v)) return +v > 0 && +v < 65536 ? `Port ${v} on all addresses.${+v < 1024 ? ' systemd may open it, so the service does not need `root`.' : ''}` : undefined;
  if (v.startsWith('/')) return `Socket file ${code(v)}.`;
  if (v.startsWith('@')) return 'Name of a socket without a file.';
  if (/^vsock:/.test(v)) return 'Connection between a virtual machine and its host.';
  const m = /^(\[[\da-f:.%\w]+\]|[\d.]+|\*):(\d+)$/i.exec(v);
  if (!m || +m[2] > 65535 || !+m[2]) return undefined;
  return /^(127\.|\[::1\])/.test(m[1]) ? `Port ${m[2]}, only for this computer.` : /^(0\.0\.0\.0|\[::\])$/.test(m[1]) ? `Port ${m[2]} on all ${m[1][0] === '[' ? 'addresses' : 'IPv4 addresses'}.` : `Port ${m[2]} on the address ${m[1]}.`;
};
const sizeText = (v: string): string | undefined => {
  if (v === 'infinity') return 'No limit.';
  const p = /^(\d+(?:\.\d+)?)%$/.exec(v);
  if (p) return `${p[1]} % of the memory.`;
  const m = /^(\d+(?:\.\d+)?)([BKMGTPE]?)$/.exec(v);
  return m ? `${m[1]} ${{ '': 'bytes', B: 'bytes', K: 'KiB', M: 'MiB', G: 'GiB', T: 'TiB', P: 'PiB', E: 'EiB' }[m[2]]}.` : undefined;
};
const RANGE: Record<string, [number, number]> = { Nice: [-20, 19], OOMScoreAdjust: [-1000, 1000], IOSchedulingPriority: [0, 7], CPUSchedulingPriority: [1, 99], IOWeight: [1, 10000], StartupIOWeight: [1, 10000], SuccessActionExitStatus: [0, 255], FailureActionExitStatus: [0, 255] };
/** Values in form of a path that do not start with `/`. */
const LOOSE = /^(What|PIDFile|ExecSearchPath|USBFunction\w+|RequiresMountsFor|WantsMountsFor|RootVerity|BPFProgram)$/;

/** What one value means. `error`: systemd would ignore the line or refuse the unit. */
export function valueText(s: Setting, value: string): { text?: string; error?: string } {
  const v = value.trim(), name = s.name.replace(/^(Condition|Assert)/, ''), own = Object.hasOwn(VALUES, name) ? VALUES[name] : name === 'StandardError' ? VALUES.StandardOutput : undefined;
  if (/%[a-zA-Z]|\{\{/.test(v) && s.type !== '%') return {};
  const wanted = (what: string) => ({ error: `${code(`${s.name}=`)} needs ${what}, and not ${code(v)}.` });
  const known = own && (Object.hasOwn(own, v.toLowerCase()) ? own[v.toLowerCase()] : YES.test(v) ? own.yes : NO.test(v) ? own.no : undefined);
  switch (s.type) {
    case 'b': case 'b=':
      if (known) return { text: known };
      if (YES.test(v)) return { text: 'Yes.' };
      if (NO.test(v)) return { text: 'No.' };
      return s.choices.includes(v) ? { text: `${upper(v)}.` } : wanted(`${code('yes')} or ${code('no')}${s.choices.length ? ` or ${s.choices.slice(0, 6).map(code).join(', ')}${s.choices.length > 6 ? ' and others' : ''}` : ''}`);
    case '=':
      if (known) return { text: known };
      return s.choices.includes(v) ? {} : { error: `${code(`${s.name}=`)} does not know ${code(v)}.${near(v, s.choices) || ` Possible: ${s.choices.slice(0, 12).map(code).join(', ')}${s.choices.length > 12 ? ' and others' : ''}.`}` };
    case '+=': case 'b+=': {
      if (s.type === 'b+=' && (YES.test(v) || NO.test(v))) return { text: YES.test(v) ? 'Yes.' : 'No.' };
      const bad = v.replace(/^~/, '').split(/\s+/).find(x => x && !s.choices.includes(x));
      if (bad && s.name === 'RestrictAddressFamilies' && /^AF_[A-Z\d]+$/.test(bad)) return {};
      return bad ? { error: `${code(`${s.name}=`)} does not know ${code(bad)}.${near(bad, s.choices)}` } : { text: v.startsWith('~') ? 'Forbids these.' : undefined };
    }
    case 't': {
      const t = readSpan(v, s.name === 'TimerSlackNSec' ? 0.001 : 1e6);
      if (t === undefined) return wanted(`a time such as ${code('30s')} or ${code('1h 30min')}`);
      if (!t && /^Start(LimitInterval)/.test(s.name)) return { text: 'No limit for starts.' };
      return { text: s.name === 'TimerSlackNSec' ? undefined : `${upper(spanText(t))}.${/^\d+$/.test(v) && v !== '0' ? ' Without a unit, seconds are meant.' : ''}` };
    }
    case 'n': {
      if (!/^[-+]?\d+$/.test(v) && !(v === 'infinity' && /Burst|Max/.test(s.name)) && !/^0x[\da-f]+$/i.test(v)) return wanted('a number');
      const r = Object.hasOwn(RANGE, s.name) ? RANGE[s.name] : undefined;
      return r && (+v < r[0] || +v > r[1]) ? wanted(`a number from ${r[0]} to ${r[1]}`) : {};
    }
    case 's': { const t = sizeText(v); return t ? { text: t } : /^\d+(\.\d+)?\s*([kmgt]i?b?|[KMGT]i?B)$/.test(v) ? { error: `Write the size as ${code(v.replace(/[\sibB]/g, '').toUpperCase())}.` } : v.includes(' ') ? {} : wanted(`a size such as ${code('512M')}`); }
    case '%': return /^\d+(\.\d+)?(%|‰|‱)$/.test(v) ? { text: s.name === 'CPUQuota' && v.endsWith('%') ? `${+v.slice(0, -1) / 100} ${+v.slice(0, -1) === 100 ? 'core' : 'cores'}.` : undefined } : wanted(`a share such as ${code('50%')}`);
    case 'l': {
      if (!/^(infinity|[\d.]+\s*[a-zA-Z]*)(:(infinity|[\d.]+\s*[a-zA-Z]*))?$/.test(v) && !/^[+-]\d+$/.test(v)) return wanted('a number');
      return { text: v.includes(':') ? `The program can raise the limit itself up to ${code(v.split(':')[1])}.` : v === 'infinity' ? 'No limit.' : undefined };
    }
    case 'm': { const r = readMode(v); if (s.name === 'UMask' && /^[0-7]{1,4}$/.test(v)) { const off = parseInt(v, 8), o = (n: number) => `0${(n & ~off).toString(8).padStart(3, '0')}`; return { text: `New files get at most ${code(o(0o666))}, new folders ${code(o(0o777))}.` }; } return /^[0-7]{1,5}$/.test(v) && !r.error ? { text: r.text } : wanted(`a mode such as ${code('0750')}`); }
    case 'g': { const t = signal(v); return t ? { text: t } : { error: `${code(v)} is no signal.${near(v, Object.keys(SIGNALS).map(x => `SIG${x}`))}` }; }
    case 'k': try { const c = readCalendar(v), full = calendarText(c); return { text: `${calendarWords(c)}${full === v ? '' : ` Complete form: ${code(full)}.`}` }; } catch (e) { return { error: (e as Error).message }; }
    case 'a': { const t = listenText(v); return t ? { text: t } : { error: `${code(v)} is no port, address or path. Examples: ${code('8080')}, ${code('127.0.0.1:8080')}, ${code('/run/app.sock')}.` }; }
    case 'x':
      if (/^Standard(Output|Error|Input)$/.test(s.name)) {
        if (known) return { text: known };
        const m = /^(file|append|truncate|fd|socket)(?::(.*))?$/.exec(v);
        if (m && /^(file|append|truncate)$/.test(m[1])) return m[2]?.startsWith('/') ? { text: s.name === 'StandardInput' ? `Reads the file ${code(m[2])}.` : m[1] === 'append' ? `Adds to the end of ${code(m[2])}.` : m[1] === 'truncate' ? `Empties ${code(m[2])} at each start and writes to it.` : `Writes to ${code(m[2])} from its beginning, over what is there. ${code('append:')} adds to the end.` } : wanted(`a full path after ${code(`${m[1]}:`)}`);
        if (m || /^broker/.test(v)) return {};
        if (/^syslog/.test(v)) return { text: 'Old name of `journal`.' };
        return v.startsWith('/') ? { error: `Write ${code(`append:${v}`)} to write into a file.` } : { error: `${code(`${s.name}=`)} does not know ${code(v)}.${near(v, Object.keys(VALUES.StandardOutput))}` };
      }
      if (s.name === 'TasksMax') return /^(\d+|infinity|\d+%)$/.test(v) ? {} : wanted('a number');
      if (/^(Startup)?CPUWeight$/.test(s.name)) return v === 'idle' ? { text: 'Runs only when nobody else needs the processor.' } : /^\d+$/.test(v) && +v > 0 && +v <= 10000 ? {} : wanted('a number from 1 to 10000');
      return known ? { text: known } : {};
  }
  return {};
}

/** Reads the lines of a unit file. A backslash at the end joins lines; comments between them are left out. */
export function unitEntries(src: string): { entries: Entry[]; headers: { name: string; start: number; end: number }[]; comments: [number, number][]; bad: [number, number][] } {
  const entries: Entry[] = [], headers: { name: string; start: number; end: number }[] = [], comments: [number, number][] = [], bad: [number, number][] = [];
  let section = '';
  for (let i = 0; i < src.length;) {
    const e = src.indexOf('\n', i), eol = e < 0 ? src.length : e, line = src.slice(i, eol).replace(/\r$/, ''), t = line.trim(), start = i + line.length - line.trimStart().length;
    if (!t) { i = eol + 1; continue; }
    if (/^[#;]/.test(t)) { comments.push([start, start + t.length]); i = eol + 1; continue; }
    const h = HEADER.exec(t);
    if (h) { section = h[1]; headers.push({ name: section, start, end: start + t.length }); i = eol + 1; continue; }
    // Joined lines keep their length, so that places in the text stay right.
    const parts: string[] = [];
    let at = i, end = eol;
    for (;;) {
      const n = src.indexOf('\n', at), stop = n < 0 ? src.length : n, l = src.slice(at, stop), body = l.replace(/\s+$/, ''), skip = parts.length > 0 && /^\s*[#;]/.test(l);
      const more = skip || body.endsWith('\\');
      parts.push(skip ? ' '.repeat(l.length) : body.endsWith('\\') ? `${body.slice(0, -1)}${' '.repeat(l.length - body.length + 1)}` : l);
      end = stop;
      if (!more || n < 0) break;
      at = stop + 1;
    }
    const full = parts.join(' '), eq = full.indexOf('=');
    if (eq < 1 || /\s\S/.test(full.slice(0, eq).trim())) bad.push([start, i + full.trimEnd().length]);
    else {
      const value = full.slice(eq + 1), from = i + eq + 1 + value.length - value.trimStart().length;
      entries.push({ section, name: full.slice(0, eq).trim(), value: value.trim(), start, end: Math.max(i + eq + 1, i + full.trimEnd().length), from: value.trim() ? from : i + eq + 1, to: value.trim() ? from + value.trim().length : i + eq + 1 });
    }
    i = end + 1;
  }
  return { entries, headers, comments, bad };
}

export const looksLikeUnit = (src: string): boolean => {
  if (!/^\s*(?:[#;][^\n]*\n\s*)*\[(Unit|Service|Socket|Timer|Path|Mount|Automount|Swap|Slice|Scope|Install)\][ \t\r]*(\n|$)/.test(src.slice(0, 6000))) return false;
  const { entries } = unitEntries(src.slice(0, 20000));
  return !entries.length || entries.some(e => Object.hasOwn(SECTIONS, e.section) && SECTIONS[e.section].settings.has(e.name));
};

const PREFIX: Record<string, string> = { '-': 'A failure does not count.', '@': 'The second word is the name that the program sees for itself.', ':': 'Variables such as `$HOME` stay as they are.', '+': 'Runs with full rights, without `User=` and the protection.', '!': 'Runs with the rights of systemd, but keeps the other protection.', '|': 'Runs through the shell of the user.' };
const GIVEN: Record<string, string> = { MAINPID: 'the number of the main process', SERVICE_RESULT: 'how the service ended, for example `success` or `timeout`', EXIT_CODE: 'how the program ended, for example `exited` or `killed`', EXIT_STATUS: 'the exit code or the signal', INVOCATION_ID: 'the ID of this run', RUNTIME_DIRECTORY: 'the folder from `RuntimeDirectory=`', STATE_DIRECTORY: 'the folder from `StateDirectory=`', CACHE_DIRECTORY: 'the folder from `CacheDirectory=`', LOGS_DIRECTORY: 'the folder from `LogsDirectory=`', CONFIGURATION_DIRECTORY: 'the folder from `ConfigurationDirectory=`', CREDENTIALS_DIRECTORY: 'the folder with the credentials' };
const SECRET = /(PASS(WORD|WD)?|SECRET|TOKEN|API_?KEY|PRIVATE_?KEY|CREDENTIALS?)$/i;
const SHELL_WORD = /^(\||\|\||&&|&|<|<<|\d*>>?|&>>?|\d*>&\d+|\d*>>?\/\S+|&>>?\S+)$/;

export function systemd(src: string, shell?: RunShell): Out {
  const b = new Builder(src), programs: CommandSummary[] = [], { entries, headers, comments, bad } = unitEntries(src);
  const once = (severity: 'error' | 'warning' | 'info', message: string, e: { start: number; end: number }) => { if (!b.diagnostics.some(d => d.message === message)) b.diagnostics.push({ severity, message, start: e.start, end: e.end }); };
  const error = (m: string, e: { start: number; end: number }) => b.error(m, e.start, e.end), warn = (m: string, e: { start: number; end: number }) => b.warn(m, e.start, e.end);

  const specifiers = (from: number, to: number, up: SyntaxNode) => {
    for (const m of src.slice(from, to).matchAll(/%(.)/g)) {
      const at = from + m.index, w = { start: at, end: at + 2 };
      let into = up;
      for (let next: SyntaxNode | undefined = up; next; next = into.children.find(c => c.start <= at && c.end >= at + 2)) into = next;
      if (Object.hasOwn(SPECIFIERS, m[1])) { if (!(into.start === at && into.end === at + 2 && into.kind === 'placeholder')) b.add('placeholder', at, at + 2, m[1] === '%' ? 'A percent sign.' : `systemd fills in: ${SPECIFIERS[m[1]]}.`, into); }
      else if (/[a-zA-Z]/.test(m[1])) error(`systemd replaces ${code('%')} itself and does not know ${code(m[0])}. Write ${code(`%${m[0]}`)}.`, w);
    }
  };

  const command = (e: Entry, parent: SyntaxNode) => {
    const text = e.value;
    let from = 0;
    // ` ; ` divides several commands.
    const cuts = unitWords(text).filter(w => w.value === ';' && !w.quoted && text.slice(w.start, w.end) === ';');
    for (const cut of [...cuts, { start: text.length, end: text.length }]) {
      let i = from;
      while (/\s/.test(text[i] ?? '')) i++;
      from = cut.end;
      while (i < cut.start && Object.hasOwn(PREFIX, text[i])) { b.add('operator', e.from + i, e.from + i + 1, PREFIX[text[i]], parent); i++; }
      const part = text.slice(i, cut.start), base = e.from + i, words = unitWords(part, base);
      if (cut.start < text.length) b.add('operator', e.from + cut.start, e.from + cut.end, 'Next command.', parent);
      if (!words.length) continue;
      const first = words[0], isShell = /(^|\/)(ba|da|z|k|a)?sh$/.test(first.value);
      if (/^\.{1,2}\/|^~|^[^/%$\s]+\//.test(first.value)) error(`systemd needs the full path of the program, for example ${code(`/usr/local/bin/${first.value.split('/').pop()}`)}.`, first);
      const odd = words.find((w, k) => k > 0 && !w.quoted && SHELL_WORD.test(src.slice(w.start, w.end)));
      let line = part;
      if (odd) {
        const sign = src.slice(odd.start, odd.end);
        error(sign === '&' ? 'systemd runs no shell, and the service does not need `&`: it runs in the background anyway.' : /^(\d*>|&>)/.test(sign) ? `systemd runs no shell, so ${code(sign)} only is a word for the program. Use ${code('StandardOutput=append:/path')} or ${code("/bin/sh -c '…'")}.` : `systemd runs no shell, so ${code(sign)} only is a word for the program. Write ${code(`/bin/sh -c '${part.replace(/\s+/g, ' ').slice(0, 50)}${part.length > 50 ? '…' : ''}'`)}${sign === '&&' ? `, or several ${code(`${e.name}=`)} lines with ${code('Type=oneshot')}` : ''}.`, odd);
        line = part.slice(0, odd.start - base);
      }
      const star = !odd && words.find((w, k) => k > 0 && !w.quoted && /(^|\/)[^=?]*\*[^=]*$/.test(w.value) && /[\w/]/.test(w.value) && !/:\/\/|:\*|\*:/.test(w.value));
      if (star) warn(`systemd runs no shell, so ${code('*')} is not replaced by file names here.`, star);
      const home = !odd && words.find((w, k) => k > 0 && !w.quoted && /^~(\/|$)/.test(w.value));
      if (home) error(`systemd runs no shell, so ${code('~')} is no folder here. Write the full path, or ${code('%h')} in a service of the user.`, home);
      const inner = !isShell && words.find(w => /\$\(|`/.test(w.value));
      if (inner) error(`systemd runs no shell, so the command inside of ${code(inner.value)} does not run. Write ${code("/bin/sh -c '…'")}.`, inner);
      if (/^(\/usr\/bin\/|\/bin\/)?(sudo|nohup)$/.test(first.value)) warn(/sudo$/.test(first.value) ? 'A service does not need `sudo`. `User=` sets who runs the program.' : 'A service does not need `nohup`. It has no terminal.', first);
      if (isShell && !words.some(w => /^-\w*c/.test(w.value)) && words[1] && /[|;&]/.test(words.slice(1).map(w => w.value).join(' '))) warn(`The shell needs ${code('-c')} and the command in quotes.`, first);
      if (!shell || !line.trim()) { words.forEach((w, k) => b.add(k ? 'argument' : 'program', w.start, w.end, k ? 'Argument of the program.' : 'Program to run.', parent, 'structural')); continue; }
      // Signs that only a shell knows stand for themselves here, so the shell explainer gets others of the same length.
      let quote = '', plain = '';
      for (let k = 0; k < line.length; k++) {
        const c = line[k], hide = () => { plain += String.fromCharCode(0xe000 + line.charCodeAt(k)); };
        if (quote) { if (c === quote) { quote = ''; plain += c; } else if (c === '\\' && quote === '"' && k + 1 < line.length) plain += c + line[++k]; else if (c === '$' && line[k + 1] === '$' || c === '%' && line[k + 1] === '%') { hide(); if (c === '$' && !isShell) { k++; hide(); } } else if (c === '`' && !isShell) hide(); else plain += c; }
        else if (/["']/.test(c)) { quote = c; plain += c; }
        else if (c === '\\' && k + 1 < line.length) plain += c + line[++k];
        else if (c === '$' && line[k + 1] === '$') { hide(); k++; hide(); }
        else if (c === '$' && line[k + 1] === '{') { const end = line.indexOf('}', k); if (end < 0) hide(); else { plain += line.slice(k, end + 1); k = end; } }
        else if (c === '%' && line[k + 1] === '%' || /[#()&|<>;*?[\]{}~!`\n]/.test(c) || c === '$' && !/\w/.test(line[k + 1] ?? '')) hide();
        else plain += c;
      }
      const back = (s: string) => s.replace(/[\uE000-\uE0FF]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xe000)), folder = /^\/(?:usr\/(?:local\/)?)?s?bin\/(?=[\w.+-]+(\s|$))/.exec(plain)?.[0].length ?? 0;
      // `/usr/bin/curl` is explained like `curl`, if CMDUS knows it.
      let r = shell(plain.slice(folder), 'bash'), skip = folder;
      if (folder && r.nodes[0]?.confidence === 'unknown') { r = shell(plain, 'bash'); skip = 0; }
      const zero = base + skip;
      const graft = (x: SyntaxNode, up: SyntaxNode) => { const own = x.kind === 'variable' ? /^\$\{?(\w+)\}?$/.exec(back(plain.slice(skip).slice(x.start, x.end)))?.[1] ?? '' : '', m = b.add(x.kind, x.start === 0 ? base : zero + x.start, zero + x.end, Object.hasOwn(GIVEN, own) ? `systemd fills in: ${GIVEN[own]}.` : back(x.explanation ?? ''), up, x.confidence); if (m) { m.command = x.command; m.role = x.role; m.docUrl = x.docUrl; for (const c of x.children) graft(c, m); } };
      for (const x of r.nodes) graft(x, parent);
      if (odd) words.filter(w => w.start >= odd.start).forEach(w => b.add('argument', w.start, w.end, 'Only a word for the program, without a shell.', parent));
      b.diagnostics.push(...r.diagnostics.filter(d => d.severity !== 'info').map(d => ({ ...d, message: back(d.message), start: d.start + zero, end: d.end + zero })));
      programs.push(...r.commands.map(c => ({ ...c, start: c.start + zero, end: c.end + zero })));
    }
  };

  const words = (e: Entry, parent: SyntaxNode, f: (w: UnitWord) => void) => { for (const w of unitWords(e.value, e.from)) f(w); void parent; };
  const value = (e: Entry, s: Setting, parent: SyntaxNode) => {
    if (!e.value) { if (!SINGLE.test(s.type)) parent.explanation += ' Empty: removes the values from before.'; return; }
    if (s.type === 'c') { command(e, parent); return; }
    if (/^(Condition|Assert)/.test(s.name)) {
      const m = /^(\|?)(\s*!?)\s*/.exec(e.value)!, rest = e.value.slice(m[0].length);
      if (m[1]) b.add('operator', e.from, e.from + 1, 'Enough if one of the conditions with `|` is true.', parent);
      if (m[2].trim()) b.add('operator', e.from + m[1].length, e.from + m[1].length + m[2].length, 'Not: the opposite must be true.', parent);
      const r = valueText(s, rest);
      if (s.type === 'p' && rest && !/^[/%]/.test(rest)) r.error = `${code(`${s.name}=`)} needs a full path.`;
      b.add(s.type === 'p' ? 'path' : 'option-value', e.from + m[0].length, e.to, r.text && s.type !== 'b' && !s.type.startsWith('b=') ? r.text : `${s.name.replace(/^(Condition|Assert)/, '')}: ${code(rest)}.`, parent, r.error ? 'unknown' : 'verified');
      if (r.error) error(r.error, { start: e.from, end: e.to });
      return;
    }
    if (s.type === 'u') {
      words(e, parent, w => {
        const r = unitText(w.value, true), comma = w.value.includes(',');
        b.add('argument', w.start, w.end, r.text, parent, r.error || comma ? 'unknown' : 'verified');
        if (comma) error('systemd divides units with spaces, and not with commas.', w);
        else if (r.error && !/[{}]|^%[nN]/.test(w.value)) error(r.error, w);
        else if (!UNIT_NAME.test(w.value) && !/[{}]/.test(w.value)) error(`${code(w.value)} is no name of a unit.`, w);
        else if (s.name === 'Slice' && !w.value.endsWith('.slice')) error(`${code('Slice=')} needs a name that ends in ${code('.slice')}.`, w);
      });
      return;
    }
    if (s.type === 'e') {
      words(e, parent, w => {
        const eq = w.value.indexOf('='), name = eq < 0 ? w.value : w.value.slice(0, eq);
        const bad = eq < 1 || !/^[A-Za-z_%][\w%]*$/.test(name);
        b.add('assignment', w.start, w.end, bad ? 'Not a variable.' : `${code(name)} becomes ${code(w.value.slice(eq + 1)) === '``' ? 'empty' : code(w.value.slice(eq + 1))}.`, parent, bad ? 'unknown' : 'verified');
        if (eq < 1) error(e.value.includes('=') && w.start > e.from ? `${code(w.value)} does not belong to the value before. Write quotes around the whole: ${code('"NAME=value with spaces"')}.` : `Write ${code(`${s.name}=NAME=value`)}.`, w);
        else if (bad) error(`${code(name)} is no name for a variable.`, w);
        else if (s.name === 'Environment' && SECRET.test(name) && eq < w.value.length - 1) once('warning', 'Every user of the computer can read this secret with `systemctl show`. Use `LoadCredential=`, or `EnvironmentFile=` with a file that only `root` can read.', w);
        else if (s.name === 'Environment' && /\$\w|\$\{/.test(w.value) ) once('info', '`Environment=` does not replace variables such as `$PATH`. The text stays as it is.', w);
      });
      return;
    }
    if (s.type === 'p' || s.type === 'd') {
      const many = !/^(WorkingDirectory|RootDirectory|RootImage|RootMStack|EnvironmentFile|What|Where|PIDFile|TTYPath|SourcePath|Listen\w+|\w+NamespacePath|Path\w+|DirectoryNotEmpty)$/.test(s.name);
      for (const w of many ? unitWords(e.value, e.from) : [{ start: e.from, end: e.to, value: e.value, quoted: false }]) {
        const lead = s.type === 'p' && !/^(What|Where)$/.test(s.name) ? /^[-+!|:]*/.exec(w.value)![0] : '', p = w.value.slice(lead.length);
        const n = b.add('path', w.start, w.end, `${s.type === 'd' ? `${code(p.split(':')[0])}.` : p === '~' ? 'Home folder of the user.' : `${code(p)}.`}${lead.includes('-') ? ' With `-`, it may be missing.' : ''}`, parent);
        if (s.type === 'd' && p.startsWith('/')) error(`${code(`${s.name}=`)} takes only a name such as ${code(p.split('/').filter(Boolean).pop() ?? 'app')}. systemd adds the folder in front.`, w);
        else if (s.type === 'p' && p && !LOOSE.test(s.name) && !/^[/%$@{]/.test(p) && !(p === '~' && s.name === 'WorkingDirectory')) {
          if (n) n.confidence = 'unknown';
          error(/^["']/.test(p) ? `${code(`${s.name}=`)} takes the path without quotes.` : `${code(`${s.name}=`)} needs a full path that starts with ${code('/')}${p.startsWith('~') ? `. ${code('%h')} is the home folder in a service of the user` : ''}.`, w);
        }
      }
      return;
    }
    if (s.type === 'q' || s.type === 'v') {
      words(e, parent, w => {
        const sig = s.type === 'q' ? signal(/^\d/.test(w.value) ? '' : w.value) : undefined, number = /^\d+(-\d+)?$/.test(w.value);
        b.add(number ? 'number' : 'argument', w.start, w.end, s.type === 'v' ? `Variable ${code(w.value)}.` : sig ?? (number ? `Exit code ${w.value}.` : `Exit code with the name ${code(w.value)}.`), parent);
        if (s.type === 'q' && number && +w.value.split('-').pop()! > 255) error('Exit codes go from 0 to 255.', w);
      });
      return;
    }
    const r = valueText(s, e.value);
    b.add(/^[nts%l]$/.test(s.type) ? 'number' : 'option-value', e.from, e.to, r.text ?? (r.error ? 'Not possible here.' : `Value: ${code(e.value)}.`), parent, r.error ? 'unknown' : 'verified');
    if (r.error && s.type === 'k') error(r.error, { start: e.from, end: e.to });
    else if (r.error) error(/\s[#;]/.test(e.value) ? 'A comment needs a line of its own. Here, systemd reads it as part of the value.' : /^["']/.test(e.value) ? `${code(`${s.name}=`)} takes the value without quotes.` : r.error, { start: e.from, end: e.to });
  };

  const nodes: [number, () => void][] = comments.map(([s, e]) => [s, () => { b.add('comment', s, e, 'Comment: systemd ignores it.'); }]);
  for (const [s, e] of bad) nodes.push([s, () => {
    const t = src.slice(s, e), template = /^\{[{%]/.test(t);
    b.add(template ? 'placeholder' : 'unknown', s, e, template ? 'Placeholder of a template.' : 'Not a setting.', undefined, template ? 'structural' : 'unknown');
    if (!template) b.error(t.startsWith('[') ? `A section looks like ${code('[Service]')}.` : /^\w+\s*:/.test(t) ? `Write ${code('=')} between the name and the value, and not ${code(':')}.` : 'systemd expects `Name=value` here.', s, e);
  }]);
  for (const h of headers) nodes.push([h.start, () => {
    if (Object.hasOwn(SECTIONS, h.name)) { b.add('keyword', h.start, h.end, SECTIONS[h.name].text); return; }
    if (h.name.startsWith('X-')) { b.add('keyword', h.start, h.end, 'Section for other programs. systemd ignores it.'); return; }
    if (Object.hasOwn(FOREIGN, h.name)) { b.add('keyword', h.start, h.end, `Section for ${FOREIGN[h.name]}.`, undefined, 'structural'); once('info', `The section ${code(`[${h.name}]`)} is for ${FOREIGN[h.name]}, and not for unit files. CMDUS does not know its settings.`, h); return; }
    b.add('keyword', h.start, h.end, 'Unknown section. systemd ignores it.', undefined, 'unknown');
    const same = Object.keys(SECTIONS).find(x => x.toLowerCase() === h.name.trim().toLowerCase());
    b.error(`systemd does not know the section ${code(`[${h.name}]`)}.${same ? ` Write ${code(`[${same}]`)}.` : near(h.name, Object.keys(SECTIONS))}`, h.start, h.end);
  }]);
  for (const e of entries) nodes.push([e.start, () => {
    const add = (text: string, sure: 'verified' | 'structural' | 'unknown') => b.add('assignment', e.start, e.end, text, undefined, sure)!;
    if (!e.section) { add(`Setting ${code(e.name)}.`, 'unknown'); once('error', 'A setting needs a section such as `[Service]` above it. systemd ignores this line.', e); return; }
    if (e.section.startsWith('X-') || e.name.startsWith('X-')) { add('For other programs. systemd ignores it.', 'verified'); return; }
    if (!Object.hasOwn(SECTIONS, e.section)) { add(`Setting ${code(e.name)}.`, 'unknown'); return; }
    const known = SECTIONS[e.section].settings, s = known.get(e.name);
    if (!s) {
      if (e.section === 'Service' && /^(StartLimit(Interval|Burst|Action)|FailureAction|RebootArgument)$/.test(e.name)) {
        const real = SECTIONS.Unit.settings.get(e.name === 'StartLimitInterval' ? 'StartLimitIntervalSec' : e.name)!, n = add(real.text, 'verified');
        value(e, real, n);
        once('info', `${code(`${real.name}=`)} belongs to ${code('[Unit]')} today. The old place still works.`, e);
        return;
      }
      if (Object.hasOwn(OLD, e.name)) {
        const now = OLD[e.name], real = now ? known.get(now) : undefined;
        add(real ? `Old name of ${code(`${now}=`)}. ${real.text}` : 'Old setting without an effect today.', 'verified');
        warn(now ? `${code(`${e.name}=`)} is old. Write ${code(`${now}=`)}.` : `${code(`${e.name}=`)} has no effect any more. Remove the line.`, e);
        return;
      }
      add('Unknown setting. systemd ignores it.', 'unknown');
      const other = Object.keys(SECTIONS).filter(k => SECTIONS[k].settings.has(e.name)), home = headers.find(h => other.includes(h.name))?.name ?? other[0], same = [...known.keys()].find(k => k.toLowerCase() === e.name.toLowerCase());
      b.error(home ? `${code(`${e.name}=`)} belongs to ${code(`[${home}]`)}, and not to ${code(`[${e.section}]`)}. systemd ignores it here.` : `systemd does not know ${code(`${e.name}=`)} in ${code(`[${e.section}]`)}.${same ? ` Write ${code(`${same}=`)}.` : near(e.name, known.keys())}`, e.start, e.end);
      return;
    }
    const n = add(s.text, 'verified');
    value(e, s, n);
    if (e.value && !(s.type === 'x' && /^SystemCall/.test(s.name)) && !/^(StandardInputText|StandardInputData)$/.test(s.name)) specifiers(e.from, e.to, n);
    if (e.name === 'Description' && /^(["']).*\1$/.test(e.value)) once('info', 'The quotes appear in the name too. Leave them out.', e);
  }]);
  nodes.sort((x, y) => x[0] - y[0]).forEach(([, f]) => f());

  /* What does not fit together. */
  const has = (name: string) => headers.some(h => h.name === name), head = (name: string) => headers.find(h => h.name === name)!;
  const all = (section: string, name: string) => { let list: Entry[] = []; for (const e of entries) if (e.section === section && e.name === name) { if (e.value) list.push(e); else list = []; } return list; };
  const last = (section: string, name: string) => { const l = all(section, name); return l[l.length - 1]; };
  // A file without a name and without `[Install]` can be an addition to another one.
  const whole = entries.some(e => e.name === 'Description') || has('Install');
  const yes = (e: Entry | undefined) => !!e && YES.test(e.value);
  const type = last('Service', 'Type')?.value ?? '', starts = all('Service', 'ExecStart');
  if (has('Service')) {
    const runs = starts.length;
    if (whole && !runs && !entries.some(e => e.section === 'Service' && e.name === 'ExecStart' && !e.value)) {
      if (!/^oneshot$/.test(type) || !last('Service', 'ExecStop') && !last('Unit', 'SuccessAction') || !yes(last('Service', 'RemainAfterExit')) && !last('Unit', 'SuccessAction')) error('The service has no `ExecStart=`. systemd refuses to start it.', head('Service'));
    }
    if (runs > 1 && type !== 'oneshot') error(`Only ${code('Type=oneshot')} can have several ${code('ExecStart=')} lines. systemd refuses this service.`, starts[1]);
    const restart = last('Service', 'Restart');
    if (type === 'oneshot' && restart && /^(always|on-success)$/.test(restart.value)) error(`${code('Type=oneshot')} does not work with ${code(`Restart=${restart.value}`)}. systemd refuses this service.${restart.value === 'always' ? ' For a repeated task, use a timer.' : ''}`, restart);
    if (type === 'oneshot' && last('Service', 'RuntimeMaxSec')) warn('`RuntimeMaxSec=` has no effect with `Type=oneshot`. Use `TimeoutStartSec=`.', last('Service', 'RuntimeMaxSec')!);
    if (type === 'dbus' && !last('Service', 'BusName')) error('`Type=dbus` needs `BusName=`. systemd refuses this service.', last('Service', 'Type')!);
    if (type === 'forking') {
      if (!last('Service', 'PIDFile')) once('info', '`Type=forking` is only for programs that go to the background themselves. If the program stays in the foreground, use `Type=exec`. If not, `PIDFile=` helps to find the main process.', last('Service', 'Type')!);
    }
    if (last('Service', 'KillMode')?.value === 'none') warn('`KillMode=none` is not recommended: processes can stay behind after a stop.', last('Service', 'KillMode')!);
    if (type !== 'oneshot' && type !== 'forking' && starts.length === 1 && /(^|\s)(--daemon(ize)?|--detach)(\s|$)/.test(starts[0].value) && !/^\S*docker\s/.test(starts[0].value)) once('info', 'This program may go to the background. Then systemd thinks that the service has ended. Start it in the foreground, or use `Type=forking`.', starts[0]);
    if (whole && has('Unit') && !has('Install') && !entries.some(e => e.name === 'RefuseManualStart') && runs) once('info', 'Without `[Install]`, `systemctl enable` does not work. That is fine if a timer, a socket or another unit starts this service.', head('Service'));
  }
  if (has('Timer')) {
    const on = entries.filter(e => e.section === 'Timer' && /^On[A-Z]/.test(e.name) && e.value);
    if (whole && !on.length && !entries.some(e => e.section === 'Timer' && /^On[A-Z]/.test(e.name))) error('The timer has no time, for example `OnCalendar=daily`. systemd refuses to start it.', head('Timer'));
    const keep = last('Timer', 'Persistent');
    if (yes(keep) && on.length && !on.some(e => e.name === 'OnCalendar')) warn('`Persistent=` works only with `OnCalendar=`.', keep!);
    if (on.length && on.every(e => /^OnUnit/.test(e.name))) warn(`${code(`${on[0].name}=`)} counts from the last run, so the timer never runs for the first time. Add ${code('OnBootSec=')} or ${code('OnActiveSec=')}.`, on[0]);
    const wanted = all('Install', 'WantedBy'), wrong = wanted.find(e => /^(multi-user|graphical|default)\.target$/.test(e.value));
    if (wrong) once('info', 'Timers usually belong to `timers.target`.', wrong);
  }
  if (has('Socket') && whole && !entries.some(e => e.section === 'Socket' && /^Listen/.test(e.name))) error('The socket has no `ListenStream=` or similar. systemd refuses to start it.', head('Socket'));
  if (yes(last('Socket', 'Accept')) && last('Socket', 'Service')) error('With `Accept=yes`, `Service=` is not allowed. systemd uses the template with the name of the socket.', last('Socket', 'Service')!);
  const units = (name: string) => all('Unit', name).flatMap(e => e.value.split(/\s+/)), pulls = [...units('Wants'), ...units('Requires'), ...units('BindsTo'), ...units('Upholds'), ...units('Requisite')], after = [...units('After'), ...units('Before')];
  const online = all('Unit', 'After').find(e => /\bnetwork-online\.target\b/.test(e.value));
  if (online && !pulls.includes('network-online.target')) warn('`After=` alone does not start `network-online.target`. Add `Wants=network-online.target`.', online);
  const loose = [...all('Unit', 'Requires'), ...all('Unit', 'BindsTo')].find(e => e.value.split(/\s+/).some(u => /\.service$/.test(u) && !after.includes(u)));
  if (loose && whole) { const u = loose.value.split(/\s+/).find(x => /\.service$/.test(x) && !after.includes(x))!; once('info', `${code(`${loose.name}=`)} does not wait. Add ${code(`After=${u}`)} so that this unit starts after it.`, loose); }
  const both = [...units('Wants'), ...units('Requires')].find(u => units('Conflicts').includes(u));
  if (both) warn(`${code(both)} is wanted and in conflict at the same time.`, all('Unit', 'Conflicts')[0]);
  if (new Set(headers.filter(h => /^(Service|Socket|Timer|Path|Mount|Automount|Swap|Slice|Scope)$/.test(h.name)).map(h => h.name)).size > 1) once('error', 'Each unit needs a file of its own, for example `app.service` and `app.timer`.', headers.filter(h => !/^(Unit|Install)$/.test(h.name))[1]);
  if (has('Install') && !entries.some(e => e.section === 'Install')) once('info', 'The section is empty, so `systemctl enable` does nothing.', head('Install'));
  return { nodes: b.nodes, diagnostics: b.diagnostics, programs };
}
