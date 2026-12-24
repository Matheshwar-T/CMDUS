/** Explains the files of Git: `.gitignore`, `.gitattributes`, `.gitconfig` and `.gitmodules`. */
import type { RunShell } from './actions';
import { Builder, code, type Out } from './builder';
import { settingRisk, settingText } from './git';
import { ATTRIBUTES } from './gitdata';
import { check, readRules, type Rule } from './gitignore';
import type { SyntaxNode } from './types';

export type GitFile = 'ignore' | 'attributes' | 'config';
const SECTION = /^[ \t]*\[[ \t]*([\w.-]+)(?:[ \t]+"(?:[^"\\\n]|\\.)*")?[ \t]*\]/;
const KNOWN = /^(user|author|committer|core|init|clone|pull|push|fetch|merge|mergetool|rebase|rerere|commit|tag|branch|remote|submodule|diff|difftool|log|format|status|stash|color|column|pager|credential|https?|url|include|includeif|gpg|filter|lfs|safe|protocol|help|advice|interactive|sequence|gc|maintenance|index|feature|extensions|pack|transfer|receive|blame|grep|checkout|apply|am|web|gui|sendemail|notes|trailer|alias|delta|versionsort)$/i;
const ATTR = /^(?:[-!]?(?:text|eol|crlf|binary|diff|merge|filter|whitespace|ident|export-ignore|export-subst|delta|working-tree-encoding|conflict-marker-size|encoding|lockable|linguist-[a-z]+|gitlab-generated))(?:=\S+)?$/;

const lines = (src: string) => src.split('\n').map(l => l.trim()).filter(Boolean);
const attributes = (src: string) => { const all = lines(src).filter(l => !l.startsWith('#')); return all.length > 0 && all.every(l => { const w = l.replace(/^"(?:[^"\\]|\\.)*"/, 'x').split(/\s+/); return w[0].startsWith('[attr]') || w.length > 1 && w.slice(1).some(x => ATTR.test(x)); }) && !/^\s*(git|sudo|echo|cat|diff|text|file)\s/.test(all[0]); };

/** The kind of file, if the text clearly is one. */
export function looksLikeGitFile(src: string): GitFile | undefined {
  const all = lines(src).filter(l => !/^[#;]/.test(l));
  if (!all.length || all.length > 5000) return undefined;
  const head = /^\[[ \t]*([\w-]+)(?:[ \t]+"|[ \t]*\])/.exec(all[0]);
  if (head && KNOWN.test(head[1])) {
    // TOML puts texts in quotes; in Git settings most values are plain.
    if (/^\[[\w-]+[ \t]+"/.test(all[0])) return 'config';
    const pairs = all.filter(l => /^[A-Za-z][\w-]*[ \t]*=/.test(l));
    if (pairs.length && pairs.some(l => !/=[ \t]*(["'[{]|true\b|false\b|[\d.]+[ \t]*(#|$))/.test(l))) return 'config';
    if (pairs.some(l => settingText(`${head[1]}.${/^[\w-]+/.exec(l)![0]}`))) return 'config';
    return undefined;
  }
  if (attributes(src)) return 'attributes';
  if (all.length < 2 || !all.every(l => /^!?[^\s|&;<>$()`"'={},:%+]+$/.test(l)) || all.some(l => /^[-~.]{1,2}$|^-|^!?\/\w\/|^\/{2}|^\^|\$$|^\w+$/.test(l) && !/^(node_modules|dist|build|out|target|coverage|vendor|venv|bin|obj|logs|tmp|Thumbs)$/.test(l))) return undefined;
  const typical = all.filter(l => /^!?\/?(\*\*\/)?\*\.\w|\/$|^!?\/?\.(env|DS_Store|idea|vscode|venv|cache|next)|^node_modules$|^__pycache__/.test(l));
  return typical.length >= 2 && typical.length * 2 >= all.length ? 'ignore' : undefined;
}
const kindOf = (src: string): GitFile => looksLikeGitFile(src) ?? (src.split('\n').some(l => SECTION.test(l) && !/^[ \t]*\[[^\]]\]/.test(l)) ? 'config' : attributes(src) ? 'attributes' : 'ignore');

/** The parts of a pattern: wildcards and slashes. */
function patternParts(b: Builder, s: number, e: number, up: SyntaxNode, bang: string) {
  const { src } = b;
  let i = s, plain = s;
  const flush = (to: number) => { if (to > plain) b.add('path', plain, to, 'Name.', up); };
  const put = (n: number, text: string) => { flush(i); b.add('glob', i, i + n, text, up); i += n; plain = i; };
  if (src[i] === '!') put(1, bang);
  const first = i;
  while (i < e) {
    const rest = src.slice(i, Math.min(e, i + 200)), open = i === first || src[i - 1] === '/';
    const set = src[i] === '[' ? /^\[[!^]?\]?(?:\[:\w+:\]|\\.|[^\]\\])*\]/.exec(rest) : null;
    if (open && rest.startsWith('**/')) put(3, 'Any number of directories, also none.');
    else if (open && rest === '**') put(2, 'Everything inside, at any depth.');
    else if (src[i] === '*') put(/^\*+/.exec(rest)![0].length, 'Any text without a slash.');
    else if (src[i] === '?') put(1, 'One character, but no slash.');
    else if (set) put(set[0].length, /^\[[!^]/.test(set[0]) ? 'One character that is not in this list.' : 'One character from this list.');
    else if (src[i] === '\\' && i + 1 < e) put(2, `The character ${code(src[i + 1])} itself, without a special meaning.`);
    else if (src[i] === '/' && i === first) put(1, 'The pattern counts from the directory of this file.');
    else if (src[i] === '/' && i === e - 1) put(1, 'Only directories.');
    else i++;
  }
  flush(e);
}

function ignore(src: string): Out {
  const b = new Builder(src), rules = readRules(src), at = new Map(rules.map(r => [r.line, r]));
  let pos = 0;
  src.split('\n').forEach((whole, n) => {
    const s = pos;
    pos += whole.length + 1;
    if (whole.startsWith('#')) { b.add('comment', s, s + whole.length, 'Comment.'); return; }
    const r = at.get(n + 1);
    if (!r) { if (whole.trim()) b.add('unknown', s, s + whole.length, 'A pattern without a name. Git ignores this line.', undefined, 'unknown'); return; }
    const wild = /[*?[]/.test(r.pattern), p = r.pattern, what = r.dirOnly ? wild ? 'directories' : 'the directory' : wild ? 'files and directories' : 'the file or directory';
    const inside = /^(.*)\/\*\*$/.exec(p), own = p.startsWith('**/') && !p.slice(3).includes('/') ? p.slice(3) : undefined;
    const where = inside ? '' : !r.anchored || own ? ', in all directories' : !p.includes('/') ? ', only next to this file' : '';
    const text = `${r.negated ? 'Exception: Git does not ignore' : 'Git ignores'} ${inside ? `everything in ${code(inside[1])}` : wild ? `${what} that match ${code(own ?? p)}` : `${what} ${code(own ?? p)}`}${where}.${r.dirOnly && !r.negated ? ' Everything in it is ignored too.' : ''}`;
    const node = b.add('glob', r.start, r.end, text);
    if (!node) return;
    patternParts(b, node.start, node.end, node, 'Exception: files that an earlier pattern ignores are not ignored after all.');
    const warn = (m: string) => b.warn(m, r.start, r.end);
    if (/^\.{1,2}\//.test(p)) warn('This never matches: patterns cannot begin with `./` or `../`. Write `/` for the directory of this file.');
    else if (/^\S+[ \t]+#/.test(r.raw)) warn('A comment needs a line of its own. Here, `#` and the text belong to the pattern.');
    else if (/\\[A-Za-z]/.test(p)) warn('`\\` does not separate directories in this file. Use `/`, on Windows too.');
    else if (/^~\/|^[A-Za-z]:\//.test(p)) warn('Patterns count from the directory of this file. `~` and drive letters have no meaning here.');
    if (r.negated && !wild && rules.length <= 500) {
      const v = check(rules.filter(x => x.line < r.line), p + (r.dirOnly ? '/' : ''));
      const up = v.parent && check(rules, `${v.parent}/`);
      if (up && up.ignored) warn(`This has no effect: Git does not look into the ignored directory ${code(v.parent!)}. Ignore ${code(`${v.parent}/*`)} instead of the directory.`);
    }
  });
  return b;
}

function attribute(b: Builder, s: number, w: string) {
  const mark = /^[-!]/.exec(w)?.[0] ?? '', eq = w.indexOf('='), name = w.slice(mark.length, eq < 0 ? undefined : eq), value = eq < 0 ? '' : w.slice(eq + 1);
  const known = Object.hasOwn(ATTRIBUTES, name) ? ATTRIBUTES[name] : undefined;
  let text = !known ? 'Attribute that is not known here. It can come from a macro or another program.'
    : mark === '!' ? `Neither set nor unset: earlier lines for ${code(name)} no longer count.` : mark === '-' ? known[1] ?? `Turns ${code(name)} off.` : known[0];
  if (name === 'text' && value === 'auto') text = 'Git decides if this is a text file. Text gets Unix line ends in the repository.';
  if (name === 'eol' && value) text = value === 'lf' ? 'Unix line ends in the working tree.' : value === 'crlf' ? 'Windows line ends in the working tree.' : text;
  const n = b.add('option', s, s + w.length, text, undefined, known ? 'verified' : 'unknown');
  if (n && value) b.add('option-value', s + eq + 1, s + w.length, 'Value.', n);
  if (name === 'eol' && value && !/^(lf|crlf)$/.test(value)) b.error('`eol` can only be `lf` or `crlf`.', s, s + w.length);
  if (name === 'binary' && value) b.warn('`binary` takes no value.', s, s + w.length);
}

function attrs(src: string): Out {
  const b = new Builder(src);
  let pos = 0;
  for (const whole of src.split('\n')) {
    const s = pos, line = whole.replace(/\r$/, '');
    pos += whole.length + 1;
    if (!line.trim()) continue;
    if (/^\s*#/.test(line)) { b.add('comment', s, s + line.length, 'Comment.'); continue; }
    const m = /^\s*("(?:[^"\\]|\\.)*"|\S+)/.exec(line)!, from = s + m[0].length - m[1].length, p = m[1].replace(/^"|"$/g, '');
    if (p.startsWith('[attr]')) b.add('identifier', from, from + m[1].length, `Defines the macro ${code(p.slice(6))}: a short name for the attributes that follow.`);
    else {
      const n = b.add('glob', from, from + m[1].length, p === '*' ? 'For all files:' : `For files that match ${code(p)}${/\/./.test(p) ? '' : ', in all directories'}:`)!;
      if (!m[1].startsWith('"')) patternParts(b, n.start, n.end, n, 'Not allowed here.');
      if (p.startsWith('!')) b.error('Exceptions with `!` are not allowed in `.gitattributes`. Git ignores this line.', n.start, n.end);
      else if (p.endsWith('/') && !/\sexport-ignore\b/.test(line)) b.warn(`This matches no files. For everything in the directory, write ${code(`${p}**`)}.`, n.start, n.end);
    }
    const words = [...line.slice(m[0].length).matchAll(/\S+/g)];
    for (const w of words) attribute(b, s + m[0].length + w.index, w[0]);
    if (!words.length) b.warn('Attributes are missing after the pattern.', from, from + m[1].length);
  }
  return b;
}

/** Condition of `[includeIf "..."]`. */
function condition(c: string): string {
  const m = /^(gitdir(?:\/i)?|onbranch|hasconfig:remote\.\*\.url):(.*)$/.exec(c);
  if (!m) return 'Condition that is not known here.';
  return m[1].startsWith('gitdir') ? `Only for repositories in ${code(m[2])}${m[1].endsWith('i') ? ', with capital and small letters the same' : ''}.` : m[1] === 'onbranch' ? `Only while the branch ${code(m[2])} is checked out.` : `Only for repositories with a remote like ${code(m[2])}.`;
}

function config(src: string, shell?: RunShell): Out {
  const b = new Builder(src);
  let section = '', sub: string | undefined, pos = 0;
  /** Explains a command inside of a value. `cut` characters were added before it. */
  const command = (text: string, start: number, cut: number, up: SyntaxNode) => {
    if (!shell || text.length > 4000) return;
    const r = shell(`${'git '.slice(0, cut)}${text}`, 'bash');
    const copy = (n: SyntaxNode, parent: SyntaxNode) => { const c = b.add(n.kind, n.start - cut + start, n.end - cut + start, n.explanation ?? '', parent, n.confidence); if (c) for (const k of n.children) copy(k, c); };
    for (const n of r.nodes) if (n.start >= cut) copy(n, up);
    for (const d of r.diagnostics) if (d.severity !== 'info' && d.start >= cut) b.diagnostics.push({ ...d, start: d.start - cut + start, end: d.end - cut + start });
  };
  const all = src.split('\n');
  for (let n = 0; n < all.length; n++) {
    let s = pos;
    let line = all[n].replace(/\r$/, '');
    pos += all[n].length + 1;
    const head = /^[ \t]*\[[ \t]*([\w.-]+)(?:([ \t]+)"((?:[^"\\]|\\.)*)")?[ \t]*\]/.exec(line);
    if (head) {
      const dot = head[3] === undefined ? head[1].indexOf('.') : -1;
      section = (dot > 0 ? head[1].slice(0, dot) : head[1]).toLowerCase();
      sub = head[3] ?? (dot > 0 ? head[1].slice(dot + 1) : undefined);
      const name = sub === undefined ? '' : code(sub);
      const special: Record<string, string> = { alias: 'Your own short names for commands.', user: 'Who you are.', include: 'Reads another settings file.' };
      const named: Record<string, string> = { remote: `Settings of the remote ${name}.`, branch: `Settings of the branch ${name}.`, submodule: `Settings of the submodule ${name}.`, url: `Replaces addresses with ${name}.`, filter: `Settings of the filter ${name}.`, diff: `Settings of the diff driver ${name}.`, merge: `Settings of the merge driver ${name}.`, credential: `Passwords for ${name}.`, http: `HTTP settings for ${name}.`, difftool: `Settings of the diff program ${name}.`, mergetool: `Settings of the merge program ${name}.`, color: `Colors for ${name}.`, includeif: `Reads another settings file under a condition. ${sub === undefined ? '' : condition(sub)}` };
      const known = KNOWN.test(section);
      b.add('keyword', s, s + head[0].length, sub !== undefined ? Object.hasOwn(named, section) ? named[section] : `Settings of ${code(section)} for ${name}.` : Object.hasOwn(special, section) ? special[section] : known ? `Settings of ${code(section)}.` : 'Section that is not known here. It can belong to another program.', undefined, known ? 'verified' : 'unknown');
      if (section === 'includeif' && sub === undefined) b.error('The condition is missing: `[includeIf "gitdir:~/work/"]`.', s, s + head[0].length);
      s += head[0].length;
      line = line.slice(head[0].length);
    }
    const body = /^[ \t]*/.exec(line)![0].length;
    if (body === line.length) continue;
    s += body; line = line.slice(body);
    if (/^[#;]/.test(line)) { b.add('comment', s, s + line.length, 'Comment.'); continue; }
    if (line.startsWith('[')) { b.error('This is not a valid section. Write `[name]` or `[name "part"]`.', s, s + line.length); b.add('unknown', s, s + line.length, 'Section that cannot be read.', undefined, 'unknown'); continue; }
    const key = /^[^\s=#;]+/.exec(line)?.[0] ?? '';
    if (!key) { b.error('The name of the setting is missing.', s, s + line.length); b.add('unknown', s, s + line.length, 'Setting without a name.', undefined, 'unknown'); continue; }
    if (!section) b.error('A setting needs a section such as `[user]` above it.', s, s + key.length);
    else if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(key)) b.error('A name can only contain letters, digits and `-`, and begins with a letter.', s, s + key.length);
    const path = `${section}.${sub === undefined ? '' : `${sub}.`}${key}`, text = settingText(path);
    b.add('identifier', s, s + key.length, text ?? (section ? 'Setting that is not known here.' : 'Setting without a section.'), undefined, text ? 'verified' : 'unknown');
    const eq = /^[^\s=#;]+[ \t]*/.exec(line)![0].length;
    if (line[eq] !== '=') {
      if (eq < line.length && !/^[#;]/.test(line.slice(eq))) b.error('`=` is missing between the name and the value.', s + eq, s + line.length);
      else if (eq < line.length) b.add('comment', s + eq, s + line.length, 'Comment.');
      continue;
    }
    b.add('operator', s + eq, s + eq + 1, 'Sets the value.');
    // The value ends at a comment outside of quotes; a backslash at the end continues it.
    const vs = s + eq + 1;
    let i = vs, quoted = false, end = src.length;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '\\' && src[i + 1] === '\r' && src[i + 2] === '\n') { i += 2; n++; pos = i + 1 + (all[n] ?? '').length + 1; continue; }
      if (c === '\\') { if (src[i + 1] === '\n') { n++; pos = i + 2 + (all[n] ?? '').length + 1; } i++; continue; }
      if (c === '\n') { end = i; break; }
      if (c === '"') quoted = !quoted;
      else if (!quoted && /[#;]/.test(c)) { end = i; break; }
    }
    end = Math.min(end, src.length);
    const raw = src.slice(vs, end).trim(), start = vs + src.slice(vs, end).length - src.slice(vs, end).trimStart().length;
    if (raw) {
      const value = raw.replace(/\\\r?\n/g, '').replace(/^"([^"]*)"$/, '$1'), plain = !/["\\\n]/.test(raw), q = /^"[^"\\\n]*"$/.test(raw) ? 1 : 0;
      const alias = section === 'alias';
      const node = b.add(/^\d+$/.test(raw) ? 'number' : /^(true|false|yes|no|on|off)$/i.test(raw) ? 'keyword' : 'string', start, start + raw.length,
        alias ? value.startsWith('!') ? 'The `!` starts a shell command. It runs in the top directory of the repository.' : 'Command of Git, without the word `git`.' : /^(true|yes|on)$/i.test(value) ? 'Turned on.' : /^(false|no|off)$/i.test(value) ? 'Turned off.' : /path|file|directory|dir$/i.test(key) && value.startsWith('~') ? 'Value. `~` is your home directory.' : 'Value.')!;
      if (alias && (plain || q)) { const bang = value.startsWith('!') ? 1 : 0; if (value.slice(bang).trim()) command(raw.slice(q + bang, raw.length - q), start + q + bang, bang ? 0 : 4, node); }
      const risk = settingRisk(path, value);
      if (risk) b.warn(risk, node.start, node.end);
      if (/^(user|author|committer)$/.test(section) && key.toLowerCase() === 'email' && !/[@{<]/.test(value)) b.warn('This is not an email address.', node.start, node.end);
      if (path === 'core.editor' && /^[A-Za-z]:\\/.test(raw)) b.error('`\\` needs to be written as `\\\\`, or use `/`.', node.start, node.end);
      if (quoted) b.error('The closing `"` is missing.', node.start, node.end);
    }
    if (end < src.length && src[end] !== '\n') { const le = b.lineEnd(end); b.add('comment', end, le, 'Comment.'); }
  }
  return b;
}

export function gitFile(src: string, shell?: RunShell): Out {
  const kind = kindOf(src);
  return kind === 'config' ? config(src, shell) : kind === 'attributes' ? attrs(src) : ignore(src);
}
export type { Rule };
