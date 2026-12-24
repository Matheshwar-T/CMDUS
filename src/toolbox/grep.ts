/** Turns a `grep` command into commands of ripgrep, Git, PowerShell and findstr. It only reads the text; nothing runs. */
import { parseBash } from '../engine/bash';
import type { Script, Word } from '../engine/script';

export interface Translation { name: string; env: 'bash' | 'powershell' | 'cmd'; code?: string; notes: string[] }
type Syntax = 'bre' | 'ere' | 'pcre' | 'fixed';
type Target = 'rust' | 'net';

const CLASS: Record<string, string> = { digit: '0-9', alpha: 'a-zA-Z', alnum: 'a-zA-Z0-9', upper: 'A-Z', lower: 'a-z', space: '\\s', blank: ' \\t', xdigit: '0-9A-Fa-f', word: '\\w', punct: '!-\\/:-@\\[-`{-~', cntrl: '\\x00-\\x1f\\x7f', print: '\\x20-\\x7e', graph: '\\x21-\\x7e' };
const literal = (c: string) => (/[\\^$.|?*+()[\]{}]/.test(c) ? `\\${c}` : c);
export const escapeAll = (s: string) => [...s].map(literal).join('');

/** Rewrites basic or extended syntax for the engines of ripgrep (`rust`) or .NET, PCRE and JavaScript (`net`). */
export function convertPattern(p: string, from: 'bre' | 'ere', to: Target): { text: string; back: boolean } {
  const bre = from === 'bre';
  let out = '', i = 0, back = false;
  /** Nothing stands before this place that `*` could repeat. */
  let fresh = true;
  /** The last part was a position, such as the start of a word. */
  let edge = false;
  const put = (s: string, f = false, e = false) => { out += s; fresh = f; edge = e; };
  while (i < p.length) {
    const c = p[i], rest = p.slice(i);
    if (edge && (bre ? /^(?:\\[+?{]|\*)/.test(rest) && !(c === '*' && fresh) : /^[*+?{]/.test(rest))) throw new Error('A position such as `^` or `\\<` cannot be repeated.');
    if (c === '[') {
      let k = i + 1, set = '[';
      if (p[k] === '^') { set += '^'; k++; }
      for (let first = true; k < p.length && (p[k] !== ']' || first); first = false) {
        const named = /^\[:(\w+):\]/.exec(p.slice(k, k + 12)), other = /^\[([.=])(.)\1\]/.exec(p.slice(k, k + 5));
        if (named) {
          if (!Object.hasOwn(CLASS, named[1])) throw new Error(`The class [:${named[1]}:] does not exist.`);
          set += CLASS[named[1]]; k += named[0].length;
        } else if (other) { set += /[\]\\^[&~-]/.test(other[2]) ? `\\${other[2]}` : other[2]; k += 5; }
        else { set += /[\]\\[&~]/.test(p[k]) || p[k] === '^' && set === '[' || p[k] === '-' && (first || p[k + 1] === ']') ? `\\${p[k]}` : p[k]; k++; }
      }
      if (k >= p.length) throw new Error('The closing `]` is missing in the pattern.');
      put(`${set}]`); i = k + 1;
      continue;
    }
    const escaped = c === '\\', x = escaped ? p[i + 1] : c;
    if (x === undefined) throw new Error('A pattern cannot end with a single `\\`.');
    const special = '(){}+?|'.includes(x) && escaped === bre;
    if (special) {
      const count = x === '{' ? (bre ? /^\\\{(\d*)(,?)(\d*)\\\}/ : /^\{(\d*)(,?)(\d*)\}/).exec(rest) : null;
      if (count && (count[1] || count[2]) && !fresh) { put(`{${count[1] || 0}${count[2]}${count[3]}}`); i += count[0].length; continue; }
      if (x === '{' || x === '}') put(`\\${x}`);
      else if ((x === '+' || x === '?') && fresh) put(`\\${x}`);
      else if (x === '(' || x === '|') put(x, true);
      // A second sign after `a*` means "as few as possible" elsewhere.
      else if ((x === '+' || x === '?') && /(?:^|[^\\])(?:\\\\)*[*+?}]$/.test(out)) put(wrapLast(out, x)); else put(x);
      i += escaped ? 2 : 1;
      continue;
    }
    if (!escaped) {
      if (c === '*') { if (fresh) put('\\*'); else if (/(?:^|[^\\])(?:\\\\)*[*+?}]$/.test(out)) put(wrapLast(out, c)); else put('*'); }
      else if (c === '^') { const start = !bre || i === 0 || /\\[(|]$/.test(p.slice(0, i)); put(start ? '^' : '\\^', start, start); }
      else if (c === '$') put(!bre || i === p.length - 1 || /^\$\\[)|]/.test(rest) ? '$' : '\\$', false, !bre || i === p.length - 1 || /^\$\\[)|]/.test(rest));
      else if (c === '.') put('.');
      else { const u = String.fromCodePoint(p.codePointAt(i)!); put(literal(u)); i += u.length; continue; }
      i++;
      continue;
    }
    if (/[1-9]/.test(x)) { back = true; put(`\\${x}`); }
    else if (/[wWsSbB]/.test(x)) put(`\\${x}`, false, /b/i.test(x));
    else if (x === '<') put(to === 'rust' ? '\\b{start}' : '\\b(?=\\w)', false, true);
    else if (x === '>') put(to === 'rust' ? '\\b{end}' : '\\b(?<=\\w)', false, true);
    else if (x === '`') put('^', true, true);
    else if (x === "'") put('$', false, true);
    else put(literal(x));
    i += 2;
  }
  return { text: out, back };

  function wrapLast(all: string, sign: string): string {
    // `a*+` becomes `(?:a*)+`: only the case of one repeated character or set is written this way.
    const m = /(?:\\.|\[(?:\\.|[^\]\\])*\]|[^\\)\]])(?:[*+?]|\{\d*,?\d*\})$/.exec(all);
    if (!m) throw new Error('Two signs such as `*+` after a group cannot be translated.');
    out = all.slice(0, m.index);
    return `(?:${m[0]})${sign}`;
  }
}

const sh = (s: string) => (/^[\w./:=@%+,-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`);
const ps = (s: string) => `'${s.replace(/'/g, "''")}'`;

const LONG: Record<string, string> = {
  'extended-regexp': 'E', 'fixed-strings': 'F', 'basic-regexp': 'G', 'perl-regexp': 'P', regexp: 'e', file: 'f', 'ignore-case': 'i', 'invert-match': 'v', 'word-regexp': 'w', 'line-regexp': 'x', count: 'c', 'files-with-matches': 'l', 'files-without-match': 'L', 'max-count': 'm', 'only-matching': 'o', quiet: 'q', silent: 'q', 'no-messages': 's', 'byte-offset': 'b', 'with-filename': 'H', 'no-filename': 'h', 'line-number': 'n', 'initial-tab': 'T', null: 'Z', 'after-context': 'A', 'before-context': 'B', context: 'C', text: 'a', recursive: 'r', 'dereference-recursive': 'R', binary: 'U', 'null-data': 'z', 'line-buffered': 'line-buffered', color: 'color', colour: 'color', include: 'include', exclude: 'exclude', 'exclude-dir': 'exclude-dir', directories: 'd', devices: 'D', 'binary-files': 'binary-files', label: 'label', 'exclude-from': 'exclude-from', 'group-separator': 'group-separator', 'no-group-separator': 'no-group-separator',
};
const VALUE = new Set(['e', 'f', 'm', 'A', 'B', 'C', 'd', 'D', 'include', 'exclude', 'exclude-dir', 'binary-files', 'label', 'exclude-from', 'group-separator']);

export interface Grep { syntax: Syntax; patterns: string[]; files: string[]; flags: Set<string>; values: Record<string, string[]> }

/** Reads one grep command. */
export function readGrep(src: string): Grep {
  const cmd = src.trim().replace(/^\$ /, '');
  if (!cmd) throw new Error('Enter a grep command.');
  if (cmd.length > 5000) throw new Error('The command is too long.');
  const words = splitWords(cmd), name = words.shift()!.replace(/^.*\//, '');
  if (!/^(g?[ef]?grep|rgrep)$/.test(name)) throw new Error('The command needs to begin with `grep`.');
  const flags = new Set<string>(), values: Record<string, string[]> = {}, rest: string[] = [];
  const set = (f: string, v?: string) => {
    if ('EFGP'.includes(f)) for (const x of 'EFGP') flags.delete(x);
    flags.add(f);
    if (v !== undefined) (values[f] ??= []).push(v);
  };
  if (name.includes('egrep')) set('E');
  if (name.includes('fgrep')) set('F');
  if (name === 'rgrep') set('r');
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === '--') { rest.push(...words.slice(i + 1)); break; }
    if (w.startsWith('--')) {
      const eq = w.indexOf('='), long = w.slice(2, eq < 0 ? undefined : eq);
      const f = Object.hasOwn(LONG, long) ? LONG[long] : undefined;
      if (!f) throw new Error(`The option --${long} is not known here.`);
      if (!VALUE.has(f)) { set(f, eq < 0 ? undefined : w.slice(eq + 1)); continue; }
      const v = eq < 0 ? words[++i] : w.slice(eq + 1);
      if (v === undefined) throw new Error(`--${long} needs a value.`);
      set(f, v);
    } else if (/^-\d+$/.test(w)) set('C', w.slice(1));
    else if (w.startsWith('-') && w.length > 1) {
      for (let k = 1; k < w.length; k++) {
        const f = w[k] === 'y' ? 'i' : w[k];
        if (!/[EFGPefivwxcLlmoqsbHhnTZABCarRUzIdD]/.test(f)) throw new Error(`The option -${f} is not known here.`);
        if (!VALUE.has(f)) { set(f); continue; }
        const v = w.slice(k + 1) || words[++i];
        if (v === undefined) throw new Error(`-${f} needs a value.`);
        set(f, v);
        break;
      }
    } else rest.push(w);
  }
  const syntax: Syntax = flags.has('F') ? 'fixed' : flags.has('E') ? 'ere' : flags.has('P') ? 'pcre' : 'bre';
  if (flags.has('R')) flags.add('r');
  if (values.d?.at(-1) === 'recurse') flags.add('r');
  const patterns = values.e ?? [];
  if (!patterns.length && !flags.has('f')) { const p = rest.shift(); if (p === undefined) throw new Error('The pattern is missing.'); patterns.push(p); }
  for (const f of ['m', 'A', 'B', 'C']) for (const v of values[f] ?? []) if (!/^\d{1,9}$/.test(v)) throw new Error(`-${f} needs a number.`);
  return { syntax, patterns, files: rest, flags, values };
}

/** Words of a script that is one plain command. */
function firstWords(s: Script): Word[] | undefined {
  const c = s.items.length === 1 ? s.items[0] : undefined;
  return c?.kind === 'command' && !c.redirects.length && !c.assignments.length && c.words.length ? c.words : undefined;
}

/** Words of a single command. The parser of the explainer finds quotes and escapes. */
function splitWords(cmd: string): string[] {
  const script = parseBash(cmd);
  const bad = script.diagnostics.find(d => d.severity === 'error');
  if (bad) throw new Error(bad.message);
  const words = firstWords(script);
  if (!words) throw new Error('Enter a single command, without pipes, redirects or `;`.');
  const variable = words.find(w => w.parts.some(p => !['literal', 'single', 'double', 'glob', 'escape'].includes(p.kind) || p.kind === 'double' && /(^|[^\\])[$`]/.test(p.raw)));
  if (variable) throw new Error(`${variable.raw} depends on the shell. Write the value itself.`);
  return words.map(w => w.value);
}

export function translate(src: string): Translation[] {
  const g = readGrep(src);
  return [ripgrep(g), git(g), powershell(g), findstr(g)];
}

const last = (g: Grep, f: string) => g.values[f]?.at(-1);
/** Options that change little. They are left out with a note. */
function skipped(g: Grep, known: string): string[] {
  const minor: Record<string, string> = { b: '`-b` (position in bytes)', T: '`-T`', U: '`-U`', z: '`-z` (lines that end with a zero byte)', Z: '`-Z`', f: '`-f` (patterns from a file)', 'exclude-from': '`--exclude-from`', D: '`-D`', label: '`--label`', 'line-buffered': '`--line-buffered`', 'group-separator': '`--group-separator`', 'no-group-separator': '`--no-group-separator`', 'binary-files': '`--binary-files`', o: '`-o`', L: '`-L`', m: '`-m`', x: '`-x`', a: '`-a`', s: '`-s`' };
  const list = Object.keys(minor).filter(f => g.flags.has(f) && !known.split(' ').includes(f)).map(f => minor[f]);
  return list.length ? [`Not translated: ${list.join(', ')}.`] : [];
}

function ripgrep(g: Grep): Translation {
  const notes = skipped(g, 'b z Z f line-buffered o L m x a s'), a = ['rg'], v = g.flags;
  let pats = g.patterns, perl = g.syntax === 'pcre';
  if (g.syntax === 'fixed') a.push('-F');
  else if (g.syntax !== 'pcre') {
    const from = g.syntax;
    perl = pats.some(p => convertPattern(p, from, 'rust').back);
    pats = pats.map(p => convertPattern(p, from, perl ? 'net' : 'rust').text);
    if (perl) notes.push('The pattern uses `\\1`, so ripgrep needs `-P`.');
  }
  if (perl) a.push('-P');
  for (const f of ['i', 'v', 'w', 'x', 'c', 'l', 'o', 'q', 'n', 'H', 'a', 'b']) if (v.has(f)) a.push(`-${f}`);
  if (v.has('h')) a.push('-I');
  if (v.has('L')) a.push('--files-without-match');
  if (v.has('s')) a.push('--no-messages');
  if (v.has('Z')) a.push('-0');
  if (v.has('z')) a.push('--null-data');
  if (v.has('line-buffered')) a.push('--line-buffered');
  if (v.has('R')) a.push('-L');
  for (const f of ['m', 'A', 'B', 'C']) if (last(g, f)) a.push(`-${f}`, last(g, f)!);
  for (const x of g.values.include ?? []) a.push('-g', sh(x));
  for (const x of g.values.exclude ?? []) a.push('-g', sh(`!${x}`));
  for (const x of g.values['exclude-dir'] ?? []) a.push('-g', sh(`!${x.replace(/\/+$/, '')}/`));
  for (const f of g.values.f ?? []) a.push('-f', sh(f));
  if (pats.length === 1 && !g.values.f && !pats[0].startsWith('-')) a.push(sh(pats[0])); else for (const p of pats) a.push('-e', sh(p));
  a.push(...g.files.map(sh));
  if (v.has('r')) notes.push('ripgrep skips hidden files and files that `.gitignore` ignores. `-uu` searches them too.');
  if (!v.has('r') && !g.files.length) notes.push('Without a file and without a pipe, ripgrep searches the current folder.');
  if (v.has('c')) notes.push('ripgrep leaves out files with the count 0. `--include-zero` shows them.');
  return { name: 'ripgrep', env: 'bash', code: a.join(' '), notes };
}

function git(g: Grep): Translation {
  const notes = skipped(g, 'f o L m x a Z'), a = ['git grep'], v = g.flags;
  let pats = g.patterns, syntax = g.syntax;
  if (v.has('x')) {
    if (syntax === 'fixed') { pats = pats.map(escapeAll); syntax = 'ere'; }
    pats = pats.map(p => (syntax === 'bre' ? `^\\(${p}\\)$` : `^(${p})$`));
  }
  if (syntax !== 'bre') a.push({ ere: '-E', pcre: '-P', fixed: '-F' }[syntax]);
  for (const f of ['i', 'v', 'w', 'c', 'l', 'L', 'o', 'q', 'n', 'H', 'h', 'a', 'I']) if (v.has(f)) a.push(`-${f}`);
  if (v.has('Z')) a.push('-z');
  for (const f of ['m', 'A', 'B', 'C']) if (last(g, f)) a.push(`-${f}`, last(g, f)!);
  for (const f of g.values.f ?? []) a.push('-f', sh(f));
  if (pats.length === 1 && !g.values.f && !pats[0].startsWith('-')) a.push(sh(pats[0])); else for (const p of pats) a.push('-e', sh(p));
  const roots = g.files.filter(f => !/^\.\/?$/.test(f)).map(f => f.replace(/\/+$/, '')), include = g.values.include ?? [];
  const paths = include.length ? (roots.length ? roots : ['']).flatMap(r => include.map(x => (r ? `${r}/${x}` : x))) : [...roots];
  for (const x of g.values.exclude ?? []) paths.push(`:!${x}`);
  for (const x of g.values['exclude-dir'] ?? []) paths.push(`:(exclude,glob)**/${x.replace(/\/+$/, '')}/**`);
  if (paths.length) a.push('--', ...paths.map(sh));
  notes.push('It searches only files that Git knows, in the current folder and below.');
  return { name: 'Git', env: 'bash', code: a.join(' '), notes };
}

function powershell(g: Grep): Translation {
  const notes = skipped(g, 'o m x a s'), v = g.flags, name = 'PowerShell';
  if (v.has('f')) return { name, env: 'powershell', notes: ['Patterns from a file need a script of their own.'] };
  if (v.has('L')) return { name, env: 'powershell', notes: ['There is no short form for `-L`.'] };
  let simple = g.syntax === 'fixed', pats = g.patterns;
  if (g.syntax === 'pcre') notes.push('.NET and Perl syntax are almost the same. `\\K` and `a++` do not work in .NET.');
  else if (!simple) { const from = g.syntax === 'bre' ? 'bre' : 'ere'; pats = pats.map(p => convertPattern(p, from, 'net').text); }
  if (simple && (v.has('w') || v.has('x'))) { pats = pats.map(escapeAll); simple = false; }
  if (v.has('x')) pats = pats.map(p => `^(?:${p})$`);
  else if (v.has('w')) pats = pats.map(p => `(?<!\\w)(?:${p})(?!\\w)`);
  const select = [`Select-String -Pattern ${pats.map(ps).join(', ')}`];
  if (simple) select.push('-SimpleMatch');
  if (!v.has('i')) select.push('-CaseSensitive');
  if (v.has('v')) select.push('-NotMatch');
  const after = last(g, 'A') ?? last(g, 'C'), before = last(g, 'B') ?? last(g, 'C');
  if (after || before) select.push(`-Context ${before ?? 0},${after ?? 0}`);
  const only = v.has('o') && !v.has('c') && !v.has('l');
  if (only) select.push('-AllMatches');
  if (v.has('l')) select.push('-List');
  if (v.has('q')) select.push('-Quiet');
  let from = '';
  if (v.has('r')) {
    from = `Get-ChildItem -Path ${(g.files.length ? g.files : ['.']).map(f => (/^[\w./\\-]+$/.test(f) ? f : ps(f))).join(', ')} -Recurse -File${v.has('R') ? ' -FollowSymlink' : ''}`;
    if (g.values.include) from += ` -Include ${g.values.include.map(ps).join(', ')}`;
    if (g.values.exclude) from += ` -Exclude ${g.values.exclude.map(ps).join(', ')}`;
    for (const d of g.values['exclude-dir'] ?? []) {
      const name = escapeAll(d.replace(/\/+$/, '')).replace(/\\\*/g, '[^\\\\/]*').replace(/\\\?/g, '[^\\\\/]');
      from += ` | Where-Object FullName -NotMatch ${ps(`[\\\\/]${name}[\\\\/]`)}`;
    }
    from += ' | ';
    notes.push('Hidden files are left out. `-Force` after `Get-ChildItem` adds them.');
  } else if (g.files.length) select.splice(1, 0, `-Path ${g.files.map(f => (/^[\w./\\*?-]+$/.test(f) ? f : ps(f))).join(', ')}`);
  else notes.push('Without a file, put this behind a pipe, e.g. `Get-Content log.txt | …`.');
  let out = from + select.join(' ');
  if (v.has('q')) { /* The answer is True or nothing. */ }
  else if (v.has('l')) out += ' | ForEach-Object Path';
  else if (only) out += ' | ForEach-Object { $_.Matches.Value }';
  if (last(g, 'm') && !v.has('q')) { out += ` | Select-Object -First ${last(g, 'm')}`; if (g.files.length !== 1 || v.has('r')) notes.push('The limit of `-m` counts for all files together here.'); }
  if (v.has('c') && !v.has('q') && !v.has('l')) { out = `(${out} | Measure-Object).Count`; if (g.files.length !== 1 || v.has('r')) notes.push('This is the number for all files together. For each file, use `Group-Object Path`.'); }
  return { name, env: 'powershell', code: out, notes };
}

function findstr(g: Grep): Translation {
  const v = g.flags, name = 'findstr', no = (why: string): Translation => ({ name, env: 'cmd', notes: [why] });
  for (const [f, why] of [['P', 'Perl syntax'], ['o', '`-o`'], ['c', '`-c`'], ['L', '`-L`'], ['m', '`-m`'], ['A', '`-A`'], ['B', '`-B`'], ['C', '`-C`'], ['w', '`-w`'], ['q', '`-q`'], ['f', '`-f`'], ['exclude', '`--exclude`'], ['exclude-dir', '`--exclude-dir`']]) if (v.has(f)) return no(`findstr has nothing like ${why}.`);
  const plain = g.syntax === 'fixed' || g.patterns.every(p => !/[\\^$.*[\]]/.test(p) && (g.syntax === 'bre' || !/[(){}+?|]/.test(p)));
  if (g.patterns.some(p => /["%\n]|[^\x20-\x7e]|\\$/.test(p))) return no('The pattern has characters that are not safe in the Command Prompt or that findstr reads in another way.');
  if (!plain && g.patterns.some(p => /\\(?![.*^$[\]\\<>])|\[:/.test(p) || g.syntax === 'ere' && /[(){}+?|]/.test(p) || /\[[^\]]*\\/.test(p))) return no('findstr knows only `.`, `*`, `^`, `$`, `[...]`, `\\<` and `\\>`.');
  if (g.patterns.includes('')) return no('findstr cannot search for an empty text.');
  if (plain && g.patterns.some(p => p.includes('\\'))) return no('findstr reads `\\` in plain text in a special way.');
  const a = ['findstr'];
  if (v.has('r')) a.push('/s');
  if (v.has('i')) a.push('/i');
  if (v.has('v')) a.push('/v');
  if (v.has('x')) a.push('/x');
  if (v.has('n')) a.push('/n');
  if (v.has('l')) a.push('/m');
  a.push(plain ? '/l' : '/r', ...g.patterns.map(p => `/c:"${p}"`));
  const win = (f: string) => { const x = f.replace(/^\.\//, '').replace(/\//g, '\\'); return /^[\w.\\*?:-]+$/.test(x) ? x : `"${x}"`; };
  if ([...g.files, ...(g.values.include ?? [])].some(f => /["%\n]/.test(f))) return no('A file name has characters that are not safe in the Command Prompt.');
  const masks = g.values.include ?? ['*'];
  if (v.has('r')) a.push(...(g.files.length ? g.files : ['.']).flatMap(f => { const base = f.replace(/^\.\/?$/, '').replace(/\/+$/, ''); return masks.map(m => win(base ? `${base}/${m}` : m)); }));
  else a.push(...g.files.map(win));
  return { name, env: 'cmd', code: a.join(' '), notes: [...skipped(g, 's x'), ...(v.has('x') || !plain && g.patterns.some(p => p.endsWith('$')) ? ['findstr finds the end of a line only in files with Windows line ends (CRLF).'] : [])] };
}
