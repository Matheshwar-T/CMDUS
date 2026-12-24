/** Windows CMD parser: commands, /switches, quoting, %VAR%, ^ escapes, blocks, `if`, `for`, `set`, labels and redirects. */
import { code } from './builder';
import type { Diagnostic, SyntaxKind } from './types';
import { MAX_DEPTH, type Item, type Part, type Script, type SimpleCommand, type Token, type Word } from './script';

const REDIR = /^(\d?)(>>|>&|<&|>|<)/;
const HELP = /^[ \t]*\/\?/;

/** Variables that Windows or cmd.exe sets by itself. */
const KNOWN: Record<string, string> = {
  cd: 'current folder', date: 'current date, in the format of this computer', time: 'current time', random: 'random number from 0 to 32767', errorlevel: 'exit code of the last command; 0 usually means success', cmdcmdline: 'command line that started this Command Prompt', cmdextversion: 'version of the command extensions',
  path: 'folders in which Windows looks for programs', pathext: 'file endings that count as programs', username: 'name of the current user', userprofile: 'folder of the current user', userdomain: 'domain or computer of the current user', computername: 'name of this computer', temp: 'folder for temporary files', tmp: 'folder for temporary files',
  appdata: 'folder for the settings of apps', localappdata: 'folder for the data of apps on this computer', programdata: 'folder for app data of all users', programfiles: 'folder for installed programs', 'programfiles(x86)': 'folder for installed 32-bit programs', public: 'folder that all users share',
  systemroot: 'Windows folder', windir: 'Windows folder', systemdrive: 'drive with Windows', homedrive: 'drive of the user folder', homepath: 'user folder without the drive', comspec: 'path of cmd.exe', os: 'name of the system', prompt: 'format of the prompt', processor_architecture: 'type of the processor, for example AMD64', number_of_processors: 'number of logical processors', logonserver: 'server that checked the sign-in',
};
const MODIFIERS: Record<string, string> = { f: 'full path', d: 'drive', p: 'folder', n: 'file name', x: 'file ending', s: 'short names', a: 'attributes', t: 'date and time', z: 'size in bytes' };

/** `%name%`, `%1`, `%~dp0`, `%%a`, `!name!` */
export function cmdVariable(raw: string): string {
  if (raw === '%%') return 'One percent sign. Batch files need two of them.';
  if (raw === '%*') return 'All arguments of the batch file or label.';
  if (/^%~dp0$/i.test(raw)) return 'Folder of this batch file with its drive, ending in `\\`.';
  const m = /^(%%?)(~([a-z]*)(\$\w+:)?)?([0-9A-Za-z#])$/i.exec(raw);
  if (m) {
    const what = /\d/.test(m[5]) && m[1] === '%' ? (m[5] === '0' ? 'Name with which the batch file was called' : `Argument ${m[5]} of the batch file or label`) : `Loop variable ${code(raw.replace(/~.*(?=.$)/, ''))}`;
    if (!m[2]) return `${what}.`;
    const mods = [...(m[3] ?? '').toLowerCase()].map(c => MODIFIERS[c]);
    return `${what}, without quotes${mods.length ? `. Takes only: ${mods.join(', ')}` : ''}${m[4] ? `. Looks for the file in the folders of ${code(m[4].slice(1, -1))}` : ''}.`;
  }
  const v = /^[%!]([^:]*)(?::(.*))?[%!]$/s.exec(raw);
  if (!v) return 'Variable.';
  const name = v[1], known = KNOWN[name.toLowerCase()], late = raw[0] === '!' ? ' The exclamation marks read it when the line runs, not when the block is read.' : '';
  const base = `Value of the variable ${code(name)}${known ? `: ${known}` : ''}`;
  if (v[2] === undefined) return `${base}.${late}`;
  const cut = /^~(-?\d+)?(?:,(-?\d+)?)?$/.exec(v[2]);
  if (cut) {
    const from = Number(cut[1] ?? 0), len = cut[2] === undefined ? undefined : Number(cut[2]);
    return `${base}. Takes only a part: ${from < 0 ? `the last ${-from} characters` : from === 0 ? 'from the start' : `without the first ${from} characters`}${len === undefined ? '' : len < 0 ? `, without the last ${-len}` : `, at most ${len} characters`}.${late}`;
  }
  const eq = v[2].indexOf('=');
  if (eq > 0) return `${base}. ${v[2][0] === '*' ? `Replaces everything up to the first ${code(v[2].slice(1, eq))}` : `Replaces every ${code(v[2].slice(0, eq))}`} with ${eq === v[2].length - 1 ? 'nothing' : code(v[2].slice(eq + 1))}.${late}`;
  return `${base}.${late}`;
}

const COMPARE: Record<string, string> = { equ: 'Equal.', neq: 'Not equal.', lss: 'Less than.', leq: 'Less than or equal.', gtr: 'Greater than.', geq: 'Greater than or equal.' };
const MATH: Record<string, string> = {
  '+': 'Adds.', '-': 'Subtracts.', '*': 'Multiplies.', '/': 'Divides. The result has no fraction.', '%': 'Remainder of the division.', '%%': 'Remainder of the division. Batch files need two percent signs.', '=': 'Assigns the result.', ',': 'Separates two calculations.', '(': 'Starts a group.', ')': 'Ends a group.', '~': 'Flips all bits.', '!': 'Logical not: 1 for 0, otherwise 0.',
  '<<': 'Moves the bits to the left.', '>>': 'Moves the bits to the right.', '&': 'Bitwise and.', '|': 'Bitwise or.', '^': 'Bitwise exclusive or.',
  '+=': 'Adds to the variable.', '-=': 'Subtracts from the variable.', '*=': 'Multiplies the variable.', '/=': 'Divides the variable.', '%=': 'Keeps the remainder.', '%%=': 'Keeps the remainder.', '&=': 'Bitwise and with the variable.', '|=': 'Bitwise or with the variable.', '^=': 'Bitwise exclusive or with the variable.', '<<=': 'Moves the bits of the variable to the left.', '>>=': 'Moves the bits of the variable to the right.',
};
const JOIN: Record<string, string> = { '|': 'Pipe: sends the output of the left command into the right command.', '&': 'Runs the next command after the previous one, whatever its result.', '&&': 'Runs the next command only if the previous one succeeded.', '||': 'Runs the next command only if the previous one failed.' };

class Parser {
  readonly items: Item[] = [];
  readonly diags: Diagnostic[] = [];
  private i = 0;
  private cmd: SimpleCommand | null = null;
  /** Starts of the open blocks. */
  private readonly blocks: number[] = [];
  /** Variables that were set in the open block. */
  private readonly set = new Set<string>();
  private readonly loop = new Set<string>();
  /** The command belongs to an `if` without a block. */
  private bareIf = false;
  private readonly delayed: boolean;
  private readonly script: boolean;
  private readonly labels = new Set<string>();
  private readonly gotos = new Set<string>();
  /** The commands before this place always leave it. */
  private left = false;

  constructor(private readonly src: string) {
    this.delayed = /\bsetlocal\b[^\r\n]*\benabledelayedexpansion\b|\bcmd(\.exe)?\b[^\r\n]*\/v(:on)?\b/i.test(src);
    this.script = /\n/.test(src.trim());
    for (const m of src.matchAll(/^[ \t]*:([^\s:+&|<>(),;=]+)/gm)) this.labels.add(m[1].toLowerCase());
    for (const m of src.matchAll(/\bgoto\s*:?([^\s:+&|<>(),;=]+)/gi)) this.gotos.add(m[1].toLowerCase());
  }

  private report(severity: Diagnostic['severity'], message: string, start: number, end: number) { this.diags.push({ severity, message, start, end }); }
  private token(as: SyntaxKind, start: number, end: number, text: string, conf: Token['conf'] = 'verified', inside = false): Token {
    const t: Token = { kind: 'word', raw: this.src.slice(start, end), start, end, as, text, conf };
    if (inside) t.children = this.variables(start, end);
    if (end > start) this.items.push(t);
    return t;
  }
  private space(end: number) {
    for (;;) {
      const m = /^(?:[ \t\r]+|\^\r?\n)/.exec(this.src.slice(this.i, Math.min(end, this.i + 400)));
      if (!m) return;
      this.i += m[0].length;
    }
  }
  private finish() {
    const c = this.cmd;
    if (!c) return;
    this.cmd = null;
    this.items.push(c);
    c.end = Math.max(c.end, ...c.redirects.map(r => (r.target ?? r.op).end));
    const name = c.words[0]?.value.toLowerCase();
    this.left = name === 'exit';
    if (/^(cd|chdir)$/.test(name) && c.words[1] && /^[a-z]:\\/i.test(c.words[1].value)) this.report('info', `From another drive, ${code(name)} does not switch to this folder. Write ${code(`${name} /d`)}.`, c.words[1].start, c.words[1].end);
    const text = name === 'find' ? c.words.slice(1).find(w => !w.raw.startsWith('/')) : undefined;
    if (text && !text.raw.startsWith('"') && !/^[-.]/.test(text.raw)) this.report('error', '`find` needs the text in double quotes.', text.start, text.end);
    const other = this.bareIf && c.words.slice(1).find(w => /^else$/i.test(w.raw));
    if (other) this.report('error', '`else` needs parentheses before it: `if ... (command) else command`.', other.start, other.end);
    this.bareIf = false;
  }

  /** Length of the variable at this place, or 0. */
  private variable(i: number, end: number): number {
    const c = this.src[i];
    if (c !== '%' && c !== '!') return 0;
    const s = this.src.slice(i, Math.min(end, i + 300));
    if (c === '!') return this.delayed ? /^![A-Za-z_][\w().$#-]*(?::[^!\r\n]+)?!/.exec(s)?.[0].length ?? 0 : 0;
    let m = /^%%~[fdpnxsatz]*(?:\$\w+:)?[A-Za-z#]/i.exec(s);
    if (m) return m[0].length;
    m = /^%%([A-Za-z#])/.exec(s);
    if (m && (this.loop.has(m[1]) || !/^%%.\w/.test(s))) return 3;
    if (s.startsWith('%%')) return 2;
    m = /^%~[fdpnxsatz]*(?:\$\w+:)?[0-9]|^%[0-9*]/i.exec(s);
    if (m) return m[0].length;
    m = /^%[A-Za-z_][\w().$#{} -]*(?::[^%\r\n]+)?%/.exec(s);
    if (m) return m[0].length;
    m = /^%(?:~[fdpnxsatz]*(?:\$\w+:)?)?([A-Za-z#])/i.exec(s);
    return m && this.loop.has(m[1]) ? m[0].length : 0;
  }
  /** Warns when a block reads a variable that it has set itself. */
  private read(i: number, end: number) {
    const m = /^%([^:%]+)[:%]/.exec(this.src.slice(i, end));
    if (m && this.blocks.length && this.set.has(m[1].toLowerCase())) this.report('warning', `Windows reads ${code(`%${m[1]}%`)} before the block runs, so this is the old value. Use ${code(`!${m[1]}!`)} with ${code('setlocal EnableDelayedExpansion')}.`, i, end);
  }
  private variables(start: number, end: number): Token[] {
    const out: Token[] = [];
    for (let i = start; i < end;) {
      const n = this.variable(i, end);
      if (n) { this.read(i, i + n); const raw = this.src.slice(i, i + n); out.push({ kind: 'word', raw, start: i, end: i + n, as: 'variable', text: cmdVariable(raw), conf: 'verified' }); i += n; }
      else if (this.src[i] === '^' && i + 1 < end && /[\^&|<>()%!"]/.test(this.src[i + 1])) { out.push({ kind: 'word', raw: this.src.slice(i, i + 2), start: i, end: i + 2, as: 'operator', text: `Shows ${code(this.src[i + 1])} as text.`, conf: 'verified' }); i += 2; }
      else {
        const m = this.src[i] === '!' && !this.delayed ? /^!([A-Za-z_]\w*)!/.exec(this.src.slice(i, Math.min(end, i + 80))) : null;
        if (m && this.script) { this.report('warning', `${code(m[0])} needs ${code('setlocal EnableDelayedExpansion')} before it. Without that, it is plain text.`, i, i + m[0].length); i += m[0].length; } else i++;
      }
    }
    return out;
  }

  private word(end: number, stop: RegExp): Word {
    const { src } = this;
    const start = this.i, parts: Part[] = [];
    let value = '', quoted = false, lit = -1, i = start;
    const flush = () => { if (lit >= 0) { const raw = src.slice(lit, i); parts.push({ kind: /[*?]/.test(raw) ? 'glob' : 'literal', start: lit, end: i, raw }); lit = -1; } };
    while (i < end) {
      const c = src[i];
      // {{placeholder}} from tldr examples: | and spaces inside it are not syntax.
      const ph = c === '{' ? /^\{\{[^{}\n]+\}\}/.exec(src.slice(i, end)) : null;
      if (ph) { flush(); parts.push({ kind: 'placeholder', start: i, end: i + ph[0].length, raw: ph[0] }); value += ph[0]; i += ph[0].length; continue; }
      if (stop.test(c) || c === ')' && this.blocks.length) break;
      // dir/a/b is valid CMD, but C:/x is a path.
      if (c === '/' && i > start && this.cmd && !this.cmd.words.length && /^[a-z]+$/i.test(src.slice(start, i)) && !(this.i === start && /^(bin|scripts?|vendor)\/[a-z]{3}/i.test(src.slice(start, start + 16)))) break;
      if (c === '^') {
        flush();
        const e = Math.min(i + 2, end);
        parts.push({ kind: 'escape', start: i, end: e, raw: src.slice(i, e) }); value += src.slice(i + 1, e); i = e; continue;
      }
      if (c === '"') {
        flush(); quoted = true;
        const nl = src.indexOf('\n', i), line = nl < 0 || nl > end ? end : nl;
        let k = src.indexOf('"', i + 1);
        if (k < 0 || k >= line) { this.report('error', 'Unclosed double quote.', i, line); k = line; }
        const e = Math.min(k + 1, line);
        parts.push({ kind: 'double', start: i, end: e, raw: src.slice(i, e) }, ...this.variables(i, e).filter(t => t.as === 'variable').map((t): Part => ({ kind: 'variable', start: t.start, end: t.end, raw: t.raw })));
        value += src.slice(i + 1, k); i = e; continue;
      }
      const n = this.variable(i, end);
      if (n) { flush(); this.read(i, i + n); parts.push({ kind: 'variable', start: i, end: i + n, raw: src.slice(i, i + n) }); value += src.slice(i, i + n); i += n; continue; }
      if (lit < 0) lit = i;
      value += c; i++;
    }
    flush();
    this.i = i;
    return { start, end: i, raw: src.slice(start, i), value, quoted, parts };
  }

  /** End of the text of `echo` or `set`: an operator, the line, or the end of the block. */
  private textEnd(end: number): number {
    const { src } = this;
    let quoted = false, i = this.i;
    for (; i < end && src[i] !== '\n'; i++) {
      if (src[i] === '"') quoted = !quoted;
      else if (quoted) continue;
      else if (src[i] === '^') i++;
      else if (/[&|<>]/.test(src[i]) || src[i] === ')' && this.blocks.length) break;
    }
    i = Math.min(i, end);
    // `echo a 2>nul`: the number belongs to the redirect.
    if (/[<>]/.test(src[i] ?? '') && /\s\d$/.test(src.slice(Math.max(0, i - 2), i))) i--;
    while (i > this.i && /\s/.test(src[i - 1])) i--;
    return i;
  }

  private start(at: number, length: number) {
    this.cmd = { kind: 'command', start: at, end: at + length, assignments: [], words: [], redirects: [] };
    const raw = this.src.slice(at, at + length);
    this.cmd.words.push({ start: at, end: at + length, raw, value: raw, quoted: false, parts: [{ kind: 'literal', start: at, end: at + length, raw }] });
    this.i = at + length;
  }

  private echo(end: number) {
    // The dot in `echo.` keeps `echo` from telling its state.
    const dot = /^[.:,;/\\([+=]/.exec(this.src.slice(this.i, end));
    this.finish();
    if (dot && this.src[this.i] !== '/' || dot && !HELP.test(this.src.slice(this.i, end))) { this.token('operator', this.i, this.i + 1, 'Prints an empty line when no text follows, and also prints texts such as `on`.'); this.i++; }
    this.space(end);
    const e = this.textEnd(end), text = this.src.slice(this.i, e);
    if (/^(on|off)$/i.test(text) && !dot) this.token('argument', this.i, e, /^on$/i.test(text) ? 'Shows each command before it runs.' : 'Does not show the commands before they run.');
    else this.token('string', this.i, e, 'Text to print.', 'verified', true);
    this.i = e;
  }

  private setCommand(end: number) {
    const { src } = this;
    this.space(end);
    const sw = /^\/([ap])(?=[^a-z]|$)/i.exec(src.slice(this.i, end));
    if (sw) { const w = this.word(Math.min(end, this.i + 2), /[^/ap]/i); this.cmd!.words.push(w); this.cmd!.end = w.end; }
    this.finish();
    this.space(end);
    let e = this.textEnd(end);
    if (sw && /a/i.test(sw[1])) { this.math(this.i, e); this.i = e; return; }
    const next = e;
    let s = this.i;
    if (src[s] === '"') { const q = src.lastIndexOf('"', e - 1); if (q > s) { s++; e = q; } }
    const eq = src.indexOf('=', s);
    if (eq < 0 || eq >= e) { this.token('variable', s, e, sw ? 'Name of the variable.' : 'Lists all variables that start with this text.', 'verified', true); if (sw && e > s) this.report('error', '`set /p` needs `name=question`.', s, e); this.i = next; return; }
    const name = src.slice(s, eq);
    this.token('variable', s, eq, 'Name of the variable.', 'verified', true);
    if (/\s$/.test(name) && name.trim()) this.report('warning', `The space belongs to the name, so ${code(`%${name.trim()}%`)} stays empty. Write no spaces around \`=\`.`, s, eq + 1);
    this.token('operator', eq, eq + 1, sw ? 'Ask for the value with this question.' : eq + 1 >= e ? 'Deletes the variable, because no value follows.' : 'Gives the variable this value.');
    this.token('string', eq + 1, e, sw ? 'Question for the user. Their answer is the value.' : 'Value. It is always text.', 'verified', true);
    if (this.blocks.length) this.set.add(name.trim().toLowerCase());
    this.i = next;
  }

  private math(s: number, e: number) {
    const { src } = this, re = /(\d\w*)|([A-Za-z_][\w.]*)|(\^?<\^?<=?|\^?>\^?>=?|%%=?|[-+*/%&|^]=|[-+*/%&|^=,()~!])|(["\s])|(.)/gsy;
    re.lastIndex = s;
    for (let m = re.exec(src); m && m.index < e; m = re.exec(src)) {
      const at = m.index, stop = at + m[0].length, v = m[0][0] === '%' || m[0][0] === '!' ? this.variable(at, e) : 0;
      if (v > 2) { this.read(at, at + v); this.token('variable', at, at + v, cmdVariable(src.slice(at, at + v))); re.lastIndex = at + v; continue; }
      if (m[1]) { this.token('number', at, stop, /^0x/i.test(m[0]) ? 'Hexadecimal number.' : /^0\d/.test(m[0]) ? 'Octal number, because it starts with 0.' : 'Number.'); if (/^0\d*[89]/.test(m[0])) this.report('error', `Numbers that start with 0 are octal, so ${code(m[0])} is not valid.`, at, stop); if (/^\d+$/.test(src.slice(at, stop)) && src[stop] === '.' && /\d/.test(src[stop + 1] ?? '')) this.report('error', '`set /a` knows only whole numbers.', at, stop + 2); }
      else if (m[2]) { const to = /^\s*([-+*/&|^]|%%?|<<|>>)?=/.test(src.slice(stop, e)); this.token('variable', at, stop, to ? 'Variable for the result.' : 'Variable. Its value is used as a number; 0 if it is not set.'); if (to && this.blocks.length) this.set.add(m[0].toLowerCase()); }
      else if (m[3]) { const op = m[3].length > 1 ? m[3].replace(/\^(?=[<>])/g, '') : m[3]; this.token('operator', at, stop, MATH[op] ?? 'Operator.'); }
      else if (m[5]) this.token('unknown', at, stop, 'Not part of a calculation.', 'structural');
    }
  }

  private value(end: number, stop: RegExp, text: string, as: SyntaxKind = 'argument'): Word {
    const w = this.word(end, stop);
    this.token(as, w.start, w.end, text, 'verified', true);
    return w;
  }

  private condition(end: number) {
    const { src } = this, stop = /[\s&|<>=()]/;
    const take = (re: RegExp, text: string, as: SyntaxKind = 'keyword') => {
      this.space(end);
      const m = re.exec(src.slice(this.i, end));
      if (m) { this.token(as, this.i, this.i + m[0].length, text); this.i += m[0].length; }
      return m;
    };
    this.bareIf = true;
    take(/^\/i\b/i, 'Ignores the difference between capital and small letters.', 'option');
    take(/^not\b/i, 'Turns the condition around.');
    take(/^\/i\b/i, 'Ignores the difference between capital and small letters.', 'option');
    if (take(/^exist\b/i, 'True when the file or folder exists.')) { this.space(end); this.value(end, /[\s&|<>]/, 'File, folder or pattern to look for.', 'path'); return; }
    if (take(/^defined\b/i, 'True when the variable has a value.')) {
      this.space(end);
      const w = this.value(end, stop, 'Name of the variable, without percent signs.', 'variable');
      if (/^%[^%]+%$/.test(w.raw)) this.report('warning', `${code('defined')} needs the name: ${code(w.raw.slice(1, -1))}. With percent signs, it tests the variable that is named by the value.`, w.start, w.end);
      return;
    }
    if (take(/^errorlevel\b(?!\s*(==|equ|neq|lss|leq|gtr|geq))/i, 'True when the exit code of the last command is this number or higher.')) {
      this.space(end);
      const w = this.value(end, stop, 'Lowest exit code.', 'number');
      if (w.raw === '0') this.report('warning', 'This is true for 0 and for every higher code, so also after errors. Use `if %errorlevel% equ 0`.', w.start, w.end);
      return;
    }
    if (take(/^cmdextversion\b/i, 'True when the command extensions have this version or a higher one.')) { this.space(end); this.value(end, stop, 'Lowest version.', 'number'); return; }
    this.space(end);
    // A quoted text can hold every sign.
    const left = this.value(end, /[\s&|<>=]/, 'Left side of the comparison.', 'string');
    this.space(end);
    const same = src.startsWith('==', this.i), op = same ? ['=='] : /^(equ|neq|lss|leq|gtr|geq)\b/i.exec(src.slice(this.i, Math.min(end, this.i + 5)));
    if (!op) {
      if (src[this.i] === '=') { this.report('error', 'A comparison needs two equals signs: `==`.', this.i, this.i + 1); this.token('operator', this.i, ++this.i, 'Not complete: `==` compares.', 'structural'); this.space(end); this.value(end, /[\s&|<>]/, 'Right side of the comparison.', 'string'); }
      else this.report('error', '`if` needs a comparison, `exist`, `defined` or `errorlevel`.', left.start, Math.max(left.end, left.start + 1));
      return;
    }
    this.token('operator', this.i, this.i + op[0].length, same ? 'True when both texts are equal.' : COMPARE[op[0].toLowerCase()]);
    this.i += op[0].length;
    this.space(end);
    this.value(end, /[\s&|<>]/, 'Right side of the comparison.', 'string');
    if (same && /^%(\d|~\w*\d|[^%]+%)$/.test(left.raw) && !/^%(errorlevel|random|cd|date|time)%$/i.test(left.raw)) this.report('warning', `If ${code(left.raw)} is empty or has a space, this line is an error. Put quotes around both sides.`, left.start, left.end);
  }

  private forLoop(end: number, depth: number) {
    const { src } = this;
    let how = '', option = '';
    for (;;) {
      this.space(end);
      const m = /^\/([dflr])\b/i.exec(src.slice(this.i, end));
      if (!m) break;
      how += m[1].toLowerCase();
      this.token('option', this.i, this.i + 2, { d: 'Goes through folders instead of files.', r: 'Goes through this folder and all folders below it.', l: 'Counts through numbers.', f: 'Reads lines from files, a text or the output of a command.' }[how[how.length - 1]]!);
      this.i += 2;
      this.space(end);
      if (how.endsWith('r') && !/[%/]/.test(src[this.i] ?? '%') || how.endsWith('r') && /^%[^%\s]+%/.test(src.slice(this.i, end))) this.value(end, /[\s&|<>]/, 'Folder in which the search starts. Without it, the current folder.', 'path');
      if (how.endsWith('f') && src[this.i] === '"') {
        const q = src.indexOf('"', this.i + 1), e = q < 0 || q > end ? end : q + 1;
        if (e === end && q !== end - 1) this.report('error', 'Unclosed double quote.', this.i, e);
        option = src.slice(this.i + 1, e - 1);
        const t = this.token('string', this.i, e, 'How each line is split.'), base = this.i + 1;
        t.children = [...option.matchAll(/\b(usebackq)\b|\b(eol|skip|tokens)=(\S*)|\b(delims)=(.*?)(?=\s+(?:tokens|skip|eol|usebackq)\b|$)/gi)].map((x): Token => {
          const key = (x[1] ?? x[2] ?? x[4]).toLowerCase(), v = x[3] ?? x[5] ?? '';
          const text = { usebackq: 'Quotes stand for file names, and backquotes for a command.', eol: `Skips lines that start with ${code(v)}.`, skip: `Skips the first ${v} lines.`, tokens: `Takes these parts of each line: ${code(v)}.${v.endsWith('*') ? ' The star takes the rest of the line.' : ''}`, delims: v ? `Splits the line at each of these signs: ${code(v)}.` : 'Does not split the line.' }[key]!;
          return { kind: 'word', raw: x[0], start: base + x.index, end: base + x.index + x[0].length, as: 'option-value', text, conf: 'verified' };
        });
        this.i = e;
      }
    }
    const v = /^(%{1,2})([A-Za-z#0-9])/.exec(src.slice(this.i, end));
    if (!v) { this.report('error', '`for` needs a loop variable such as `%%a`.', this.i, Math.min(this.i + 1, end)); return; }
    if (v[1] === '%' && this.script) this.report('error', `In a batch file, write ${code(`%%${v[2]}`)}. One percent sign works only at the prompt.`, this.i, this.i + v[0].length);
    // Each further token of /f gets the next letter.
    let more = 0;
    const list = /\btokens=(\S*)/i.exec(option)?.[1];
    if (list) for (const p of list.replace(/\*$/, ',*').split(',')) { const r = /^(\d+)-(\d+)$/.exec(p); if (r) more += Math.min(26, Math.max(1, Number(r[2]) - Number(r[1]) + 1)); else if (p) more++; }
    const names = Array.from({ length: Math.min(26, Math.max(1, more)) }, (_, k) => String.fromCharCode(v[2].charCodeAt(0) + k));
    names.forEach(n => this.loop.add(n));
    this.token('variable', this.i, this.i + v[0].length, names.length > 1 ? `Loop variable for the first part. The next parts go into ${names.slice(1).map(n => code(v[1] + n)).join(', ')}.` : 'Loop variable. It holds the current item.');
    this.i += v[0].length;
    this.space(end);
    const word = (re: RegExp, text: string, need: string) => {
      this.space(end);
      const m = re.exec(src.slice(this.i, end));
      if (!m) { this.report('error', need, this.i, Math.min(this.i + 1, end)); return false; }
      this.token('keyword', this.i, this.i + m[0].length, text); this.i += m[0].length;
      return true;
    };
    if (!word(/^in\b/i, 'The items follow in parentheses.', '`for` needs `in (...)` after the variable.')) return;
    this.space(end);
    if (src[this.i] !== '(') { this.report('error', '`for` needs `in (...)` after the variable.', this.i, Math.min(this.i + 1, end)); return; }
    this.token('operator', this.i, ++this.i, 'Starts the list of items.');
    // A command in quotes can hold parentheses.
    this.space(end);
    const quote = how.includes('f') ? /^['"`]/.exec(src[this.i] ?? '')?.[0] : undefined;
    let close = -1;
    if (quote) { const m = new RegExp(`${quote}\\s*\\)\\s*do\\b`, 'i').exec(src.slice(this.i + 1, end)); if (m) close = this.i + 1 + m.index; }
    const back = /\busebackq\b/i.test(option);
    if (quote && close >= 0) {
      const from = this.i;
      if (quote === (back ? '`' : "'")) {
        this.token('operator', from, from + 1, 'Runs the command inside and reads its output line by line.');
        this.inner(from + 1, close, depth);
        this.token('operator', close, close + 1, 'End of the command.');
      } else this.token(back && quote === '"' ? 'path' : 'string', from, close + 1, back && quote === '"' ? 'File to read, line by line.' : 'Text to split, instead of a file.', 'verified', true);
      this.i = close + 1;
    } else {
      const text = how.includes('l') ? ['First number.', 'Step between the numbers.', 'Last number.'] : how.includes('f') ? ['File to read, line by line.'] : how.includes('d') ? ['Folder pattern.'] : [''];
      for (let k = 0; this.i < end && src[this.i] !== ')'; k++) {
        const w = this.word(end, /[\s,;=()]/);
        if (w.end === w.start) { if (src[this.i] === '(') break; this.i++; k--; continue; }
        this.token(how.includes('l') ? 'number' : /[*?]/.test(w.raw) ? 'glob' : how.includes('f') ? 'path' : 'argument', w.start, w.end, text[Math.min(k, text.length - 1)] || (/[*?]/.test(w.raw) ? 'Every file that matches this pattern.' : 'Item of the list.'), 'verified', true);
      }
    }
    this.space(end);
    if (src[this.i] !== ')') { this.report('error', 'The list of `for` is not closed.', this.i - 1, this.i); return; }
    this.token('operator', this.i, ++this.i, 'Ends the list of items.');
    word(/^do\b/i, 'Runs the next command for every item.', '`for` needs `do` before the command.');
  }

  /** Runs over a command inside `for /f`. Its operators are escaped: `^|`. */
  private inner(from: number, to: number, depth: number) {
    if (depth >= MAX_DEPTH) { this.token('unknown', from, to, 'Nested too deeply to explain.', 'structural'); return; }
    this.i = from;
    this.run(to, depth + 1, true);
  }

  private label(end: number, call: boolean) {
    this.space(end);
    const colon = this.src[this.i] === ':';
    const m = /^:?([^\s:+&|<>(),;=]+)/.exec(this.src.slice(this.i, end));
    if (!m) { this.report('error', `${code(call ? 'call' : 'goto')} needs a label.`, this.i, Math.min(this.i + 1, end)); return; }
    const name = m[1], at = this.i, stop = at + m[0].length, eof = colon && /^eof$/i.test(name);
    this.token('identifier', at, stop, eof ? 'End of the batch file. After `call :label`, it goes back to the caller.' : `Label ${code(name)}. The line ${code(`:${name}`)} marks it.`, 'verified', true);
    this.i = stop;
    if (!eof && this.script && !/[%!]/.test(name) && !this.labels.has(name.toLowerCase())) this.report('error', `This script has no label ${code(`:${name}`)}.`, at, stop);
  }

  private run(end: number, depth: number, escaped = false) {
    const { src } = this, STOP = /[\s&|<>]/;
    let lineStart = this.i === 0;
    while (this.i < end) {
      const c = src[this.i], at = this.i;
      if (c === '^' && /^\^\r?\n/.test(src.slice(at, at + 3))) { this.i = src.indexOf('\n', at) + 1; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { this.i++; continue; }
      if (c === '\n') { this.finish(); this.items.push({ kind: 'op', raw: c, start: at, end: at + 1 }); this.i++; lineStart = true; continue; }
      const esc = escaped && c === '^' ? /^\^(\|\|?|&&?|[<>])/.exec(src.slice(at, at + 3)) : null;
      if (esc && JOIN[esc[1]]) { this.finish(); this.token(esc[1] === '|' ? 'pipe' : 'operator', at, at + esc[0].length, `${JOIN[esc[1]]} The \`^\` keeps it for the inner command.`); this.i += esc[0].length; continue; }
      const rm = REDIR.exec(src.slice(at, at + 4));
      if (rm || esc) {
        const len = (rm ?? esc!)[0].length, op = { kind: 'op' as const, raw: rm ? rm[0] : esc![1], start: at, end: at + len };
        this.i = op.end;
        while (src[this.i] === ' ') this.i++;
        const target = this.i < end && !/[&|\n]/.test(src[this.i]) ? this.word(end, STOP) : undefined;
        if (!target) this.report('error', `Redirection '${op.raw}' has no target.`, op.start, op.end);
        (this.cmd ??= { kind: 'command', start: at, end: at, assignments: [], words: [], redirects: [] }).redirects.push({ op, target });
        lineStart = false; continue;
      }
      const op = /^(&&|\|\||&|\|)/.exec(src.slice(at, at + 2))?.[0];
      if (op) { this.finish(); this.items.push({ kind: 'op', raw: op, start: at, end: at + op.length }); this.i += op.length; continue; }
      if (c === ')' && (this.blocks.length || !this.cmd)) {
        this.finish();
        if (this.blocks.length) { this.blocks.pop(); this.token('operator', at, ++this.i, 'Ends the block.'); } else { this.report('warning', 'This parenthesis closes nothing.', at, at + 1); this.token('operator', at, ++this.i, 'Closing parenthesis without a block.', 'structural'); }
        if (!this.blocks.length) this.set.clear();
        // `else` must stand right after the block.
        const m = /^([ \t]*)(\r?\n\s*)?else\b/i.exec(src.slice(this.i, Math.min(end, this.i + 200)));
        if (m) { const e = this.i + m[0].length; if (m[2]) this.report('error', '`else` must stand on the same line as the `)` before it.', e - 4, e); this.token('keyword', e - 4, e, 'Runs the next command when the condition is false.'); this.i = e; }
        this.left = false; lineStart = false; continue;
      }
      if (!this.cmd) {
        const rest = src.slice(at, Math.min(end, at + 40));
        if (c === '@') { this.token('operator', at, ++this.i, 'Does not show this command before it runs.'); continue; }
        if (c === '(') { this.blocks.push(at); this.bareIf = false; this.token('operator', at, ++this.i, 'Starts a block of commands.'); lineStart = false; continue; }
        if (/[,;=]/.test(c)) { this.i++; continue; }
        const nl = src.indexOf('\n', at), line = nl < 0 || nl > end ? end : nl;
        if (/^(rem(?=[\s/]|$)|::)/i.test(rest) && !/^rem\s+\/\?/i.test(rest)) {
          this.items.push({ kind: 'comment', raw: src.slice(at, line).trimEnd(), start: at, end: at + src.slice(at, line).trimEnd().length });
          if (c === ':' && this.blocks.length) this.report('warning', '`::` can cause errors inside a block. Use `rem`.', at, line);
          this.bareIf = false; this.i = line; continue;
        }
        const lab = lineStart && c === ':' ? /^:([^\s:+&|<>(),;=]+)/.exec(rest) : null;
        if (lab) {
          const name = lab[1].toLowerCase(), s = at + lab[0].length;
          this.token('identifier', at, s, `Label ${code(lab[1])}. ${code('goto')} and ${code('call')} can jump to it.`);
          if (!this.left && !this.blocks.length && !this.gotos.has(name) && new RegExp(`\\bcall\\s+:${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![^\\s&|<>)])`, 'i').test(src)) this.report('warning', `The script also runs into ${code(lab[0])} without a ${code('call')}. Put ${code('exit /b')} before it.`, at, s);
          const more = src.slice(s, line);
          if (more.trim()) { const x = s + more.length - more.trimStart().length; this.token('comment', x, x + more.trim().length, 'Windows ignores the rest of a label line.'); }
          this.left = false; this.i = line; continue;
        }
        lineStart = false;
        const key = /^(if|for|goto|call|set|echo)(?=[^\w-]|$)/i.exec(rest)?.[1].toLowerCase();
        if (key && !HELP.test(src.slice(at + key.length, end))) {
          const s = at + key.length;
          if (key === 'set' || key === 'echo') { this.start(at, s - at); if (key === 'set') this.setCommand(end); else this.echo(end); this.bareIf = false; continue; }
          this.i = s;
          this.bareIf = false; this.left = false;
          if (key === 'if') { this.token('keyword', at, s, 'Runs the next command only when the condition is true.'); this.condition(end); continue; }
          if (key === 'for') { this.token('keyword', at, s, 'Loop: runs a command for every item of a list.'); this.forLoop(end, depth); continue; }
          if (key === 'goto') { this.token('keyword', at, s, 'Continues at a label of the batch file. It does not come back.'); this.label(end, false); this.left = true; continue; }
          this.space(end);
          const toLabel = src[this.i] === ':';
          this.token('keyword', at, s, toLabel ? 'Runs the lines after a label and then comes back here.' : 'Runs another batch file and then comes back here. Without `call`, the script would end there.');
          if (toLabel) {
            this.label(end, true);
            for (let k = 1; ; k++) { this.space(end); if (this.i >= end || /[\n&|<>]/.test(src[this.i]) || src[this.i] === ')' && this.blocks.length) break; const from = this.i; this.value(end, /[\s&|<>]/, `Argument ${k}. The label reads it as ${code(k < 10 ? `%${k}` : '%*')}.`); if (this.i === from) this.i++; }
          }
          continue;
        }
      }
      const cmd = (this.cmd ??= { kind: 'command', start: at, end: at, assignments: [], words: [], redirects: [] });
      const w = this.word(end, STOP);
      if (w.end === w.start) { this.i++; continue; }
      // `xcopy a b /s/e` has two switches.
      if (cmd.words.length && /^(\/[a-z?]{1,3}(:[\w-]+)?){2,}$/i.test(w.raw)) for (const m of w.raw.matchAll(/\/[^/]+/g)) { const s = w.start + m.index; cmd.words.push({ start: s, end: s + m[0].length, raw: m[0], value: m[0], quoted: false, parts: [{ kind: 'literal', start: s, end: s + m[0].length, raw: m[0] }] }); }
      else cmd.words.push(w);
      cmd.end = w.end;
    }
    this.finish();
  }

  parse(): Script {
    this.run(this.src.length, 0);
    for (const s of this.blocks) this.report('error', 'This block has no closing parenthesis.', s, s + 1);
    return { items: this.items, diagnostics: this.diags };
  }
}

export const parseCmd = (src: string): Script => new Parser(src).parse();

const BATCH = /^\s*@?echo\s+off\b|^\s*@?setlocal\b|%%~?[a-z]+\b|%~[a-z]*\d|^\s*@?for\s+(\/[dflr]\s.*)?%{1,2}\w\s+in\s*\(|\bif\s+(\/i\s+)?(not\s+)?(exist|defined|errorlevel)\s|\bgoto\s+:?\w+\s*$|\bcall\s+:\w|^\s*rem\s|>\s*nul\b|^\s*set\s+(\/[ap]\s|"\w+=)|\bexit\s+\/b\b/im;
export const looksLikeBatch = (src: string) => BATCH.test(src.slice(0, 6000));
