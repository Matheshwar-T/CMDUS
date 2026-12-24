/** Explains a `sed` script such as `s/a+/b/g` or `/^#/d`. The script is only read, never run. */
import { Builder, code, type Out } from './builder';
import { readRegex, type Flavor } from './regex';
import type { SyntaxNode } from './types';

/** `commands`: what the script uses, without braces. `always`: commands that run for every line. */
export interface Sed extends Out { commands: Set<string>; always: Set<string>; print?: SyntaxNode; breaks?: { start: number; end: number }; silent: boolean; writes: boolean }

const PLAIN: Record<string, string> = {
  d: 'Deletes the line.', D: 'Deletes the first line of the text in memory and starts again.', p: 'Prints the line.', P: 'Prints the first line of the text in memory.', '=': 'Prints the line number.',
  n: 'Prints the line and reads the next one.', N: 'Adds the next line to the text in memory.', g: 'Replaces the line by the text in the second memory.', G: 'Adds the text of the second memory after the line. If nothing is stored, this is an empty line.',
  h: 'Copies the line to the second memory.', H: 'Adds the line to the second memory.', x: 'Swaps the line with the second memory.', z: 'Empties the line.', F: 'Prints the file name.', l: 'Prints the line with signs for invisible characters.', q: 'Prints the line and stops.', Q: 'Stops without printing.',
};
const TEXT: Record<string, string> = { a: 'Adds this text after the line.', i: 'Adds this text before the line.', c: 'Replaces the line by this text.' };
const FILE: Record<string, string> = { r: 'Adds the content of this file after the line.', R: 'Adds the next line of this file after the line.', w: 'Writes the line to this file.', W: 'Writes the first line of the text in memory to this file.' };
const JUMP: Record<string, string> = { b: 'Jumps to this label, or to the end of the script.', t: 'Jumps to this label, or to the end, if an `s` before has replaced something.', T: 'Jumps to this label, or to the end, if no `s` before has replaced something.', ':': 'Label for jumps.' };

/** One of several `-e` parts can end inside of braces, and jump to labels of another part: then `alone` is false. */
export function sed(src: string, flavor: Flavor, alone = true): Sed | undefined {
  const b = new Builder(src), commands = new Set<string>(), always = new Set<string>(), labels = new Set<string>(), jumps: [string, number, number][] = [];
  let i = 0, stop = false, writes = false, print: SyntaxNode | undefined, breaks: Sed['breaks'];
  const fail = (message: string, from: number, end = src.length) => { b.error(message, from, Math.max(end, from + 1)); stop = true; };
  /** End of the part before the next delimiter, or -1. */
  const part = (from: number, delim: string, pattern: boolean): number => {
    let set = false;
    for (let p = from; p < src.length; p++) {
      const c = src[p];
      if (c === '\\') p++;
      else if (pattern && c === '[' && !set) { set = true; if (src[p + 1] === '^') p++; if (src[p + 1] === ']') p++; } else if (set && c === '[' && src[p + 1] === ':') { const e = src.indexOf(':]', p); if (e > 0) p = e + 1; } else if (set && c === ']') set = false;
      else if (c === delim && !set) return p;
      else if (c === '\n' && pattern) return -1;
    }
    return -1;
  };
  const address = (up: SyntaxNode, second: boolean): boolean => {
    const s = i, m = /^(?:(\d+)(?:~(\d+))?|\$|([+~])(\d+))/.exec(src.slice(i, i + 30));
    if (m && (second || !m[3])) {
      i += m[0].length;
      b.add('number', s, i, m[0] === '$' ? 'The last line.' : m[2] ? `Line ${m[1]} and then every ${m[2]} lines.` : m[3] === '+' ? `${m[4]} more lines.` : m[3] ? `Up to the next line whose number is a multiple of ${m[4]}.` : m[1] === '0' ? 'Before the first line, so that the end can also match in line 1.' : `Line ${m[1]}.`, up);
      return true;
    }
    if (src[i] !== '/' && src[i] !== '\\') return false;
    const from = src[i] === '\\' ? i + 2 : i + 1, e = part(from, src[from - 1], true);
    if (e < 0) return false;
    i = e + 1;
    const f = /^[IM]+/.exec(src.slice(i, i + 3))?.[0] ?? '';
    i += f.length;
    const n = b.add('string', s, i, `${second ? 'Up to the next line that matches' : 'Lines that match'} this pattern.${f.includes('I') ? ' `I` ignores capital and small letters.' : ''}`, up);
    if (n && e > from) readRegex(b, from, e, flavor, n);
    return true;
  };
  const open: SyntaxNode[] = [];
  const silent = /^#n(?:\n|$)/.test(src);
  if (silent) { b.add('comment', 0, 2, 'As the first line, `#n` means the same as the option `-n`: print only what `p` prints.'); i = 2; }
  while (i < src.length && !stop) {
    if (/[\s;]/.test(src[i])) { i++; continue; }
    if (src[i] === '#') { const e = b.lineEnd(i); b.add('comment', i, e, 'Comment.', open.at(-1)); i = e; continue; }
    if (src[i] === '}') { i++; const n = open.pop();
      if (!n) { if (!alone) return undefined; fail('This `}` closes nothing.', i - 1, i); break; }
      n.end = i; n.raw = src.slice(n.start, i);
      if (!/^\s*(?:$|[;}#\n])/.test(src.slice(i, i + 60)) && i < src.length) fail('After `}`, a `;` or a line break must follow.', i);
      continue;
    }
    const s = i, up: SyntaxNode = { id: `s${i}`, kind: 'clause', start: i, end: i, raw: '', confidence: 'verified', children: [], parent: open.at(-1)?.id };
    let where = '';
    if (address(up, false)) {
      where = 'Only in the lines that the address names';
      while (src[i] === ' ') i++;
      if (src[i] === ',') { i++; while (src[i] === ' ') i++; if (!address(up, true)) { fail('After the comma, the second address is missing: a line number, `$` or `/pattern/`.', i); break; } where = 'Only from the first address to the second'; }
      while (src[i] === ' ') i++;
    }
    const from = src.slice(s, i), zero = /^0(?!~)(.*)$/s.exec(from), pair = /^(\d+) *, *(\d+)$/.exec(from);
    if (zero && !/^ *, *[/\\]/.test(zero[1])) { fail('There is no line 0. It works only as `0,/pattern/`.', s, i); break; }
    if (pair && Number(pair[2]) < Number(pair[1])) b.warn(`The end is before the start, so this means only line ${pair[1]}.`, s, i);
    if (src[i] === '!') { b.add('operator', i, i + 1, 'Not: for all other lines.', up); i++; where = 'Only in all other lines'; while (src[i] === ' ') i++; }
    const at = i, c = src[i++] ?? '';
    let text: string;
    if (!c) { fail('A command must follow the address, e.g. `p` or `d`.', s); break; }
    if (c === '!') { fail('One `!` is enough.', at, i); break; }
    if (c === ',' || c === '+' || c === '~') { fail(c === ',' ? 'An address must stand before the comma: a line number, `$` or `/pattern/`.' : `${code(c)} works only in the second address, e.g. ${code('/a/,+2')}.`, at, i); break; }
    if (c === '/') { fail('The pattern of the address has no closing `/`.', at); break; }
    commands.add(c);
    if (!where && !open.length) always.add(c);
    if (c === 'p') print ??= up;
    if (/[qQ]/.test(c) && from.includes(',') && !/^[/\\]/.test(from)) { fail(`${code(c)} takes only one address.`, s, i); break; }
    if (c === '{') {
      if (open.length > 10) return undefined;
      up.explanation = `${where ? `${where}: ` : ''}${where ? 'runs' : 'Runs'} the commands in the braces.`;
      (open.at(-1)?.children ?? b.nodes).push(up);
      open.push(up);
      continue;
    }
    if (c === 's' || c === 'y') {
      const delim = src[i] ?? '', from = i + 1;
      if (!delim) { fail(`${code(c)} needs two parts: ${code(`${c}/old/new/`)}.`, at); break; }
      if (/[\s\\\w]/.test(delim)) return undefined;
      const mid = part(from, delim, c === 's'), e = mid < 0 ? -1 : part(mid + 1, delim, false);
      if (e < 0) { b.error(`The command ${code(c)} needs the sign ${code(delim)} three times: ${code(`${c}${delim}old${delim}new${delim}`)}.`, at, src.length); i = src.length; b.add('unknown', s, i, 'Command that is not complete.', open.at(-1)); break; }
      b.add('keyword', at, at + 1, c === 's' ? 'Replaces text.' : 'Replaces single characters.', up);
      i = e + 1;
      if (c === 'y') {
        b.add('string', from, mid, 'Characters to replace.', up);
        b.add('string', mid + 1, e, 'New characters, in the same order.', up);
        const units = (t: string) => (/\\(?![\\n]|$)/.test(t.split(`\\${delim}`).join('_')) ? -1 : [...t.split(`\\${delim}`).join('_').replace(/\\./g, '_')].length);
        const have = units(src.slice(from, mid)), need = units(src.slice(mid + 1, e));
        if (have >= 0 && need >= 0 && have !== need) b.error(`Both lists of ${code('y')} must have the same length. Here it is ${have} and ${need}.`, from, e);
        text = 'Replaces each character of the first list by the one at the same place in the second.';
      } else {
        const p = b.add('string', from, mid, 'Pattern to look for.', up);
        const r = p ? readRegex(b, from, mid, flavor, p) : undefined;
        const to = b.add('string', mid + 1, e, 'New text.', up);
        if (to) {
          for (const m of src.slice(mid + 1, e).matchAll(/\\(?:([0-9])|([ULEul])|(n)|[\s\S])|&/g)) {
            const x = mid + 1 + m.index;
            if (m[0] === '&' || m[1] === '0') b.add('variable', x, x + m[0].length, 'The whole text that was found.', to);
            else if (m[1]) {
              b.add('variable', x, x + 2, `The text of group ${m[1]}.`, to);
              if (r && Number(m[1]) > r.groups) b.error(`There is no group ${m[1]} in the pattern.${flavor === 'bre' ? ' In basic syntax a group is written `\\(…\\)`. Or use `sed -E`.' : ''}`, x, x + 2);
            } else if (m[2]) b.add('keyword', x, x + 2, { U: 'Capital letters from here.', L: 'Small letters from here.', E: 'End of the change to capital or small letters.', u: 'The next letter becomes a capital.', l: 'The next letter becomes small.' }[m[2]]!, to);
            else if (m[3]) b.add('keyword', x, x + 2, 'A line break.', to);
          }
        }
        if (/^(?:[^\\]|\\[^\\])*\\n/.test(src.slice(from, mid))) breaks ??= { start: from, end: mid };
        const f = /^(?:[gpiIeEmM ]|\d+)*/.exec(src.slice(i, i + 20))![0], n = /\d+/.exec(f)?.[0];
        if (f) b.add('option', i, i + f.length, `${[f.includes('g') ? (n ? `Every match from number ${n} on in a line` : 'All matches in a line, not only the first') : n ? `Only match number ${n} in a line` : '', /i/i.test(f) ? 'ignore capital and small letters' : '', f.includes('p') ? 'print the line if something was replaced' : '', /m/i.test(f) ? '`^` and `$` also match at line breaks' : '', /e/.test(f) ? 'run the result as a command' : ''].filter(Boolean).join('; ').replace(/^./, x => x.toUpperCase())}.`, up);
        i += f.length;
        if (/^0+$/.test(n ?? '')) b.error('Matches are counted from 1.', i - f.length, i);
        for (const x of 'gp') if (f.split(x).length > 2) b.error(`${code(x)} can stand here only once.`, i - f.length, i);
        if (f.includes('e')) b.warn('`e` runs the line as a shell command after the replacement. Never use it with text from others.', i - f.length, i);
        if (f.includes('p')) commands.add('p');
        if (src[i] === 'w' && !/^w[ \t]*\S/.test(src.slice(i, i + 100))) { fail('After `w`, the file name is missing.', i, i + 1); }
        else if (src[i] && !/[\s;}#w]/.test(src[i])) fail(`${code(src[i])} is not a setting of ${code('s')}.${delim === '/' ? ' If the text itself has a `/`, write it as `\\/`, or use another sign: `s|old|new|`.' : ` If the text itself has a ${code(delim)}, write a backslash before it.`}`, i);
        if (f.includes('e')) commands.add('e');
        if (!stop && src[i] === 'w') { writes = true; const end = b.lineEnd(i); b.add('path', i + 1, end, 'Changed lines also go to this file.', up); i = end; }
        text = !to ? `Removes ${f.includes('g') ? 'every match' : n ? `match ${n}` : 'the first match'} in each line.` : `Replaces ${f.includes('g') ? 'every match' : n ? `match ${n}` : 'the first match'} in each line.`;
      }
    } else if (TEXT[c]) {
      const m = /^\\?\s*/.exec(src.slice(i, i + 200))!, from = i + m[0].length;
      let e = b.lineEnd(from);
      while (e < src.length && src[e - 1] === '\\') e = b.lineEnd(e + 1);
      if (from >= src.length && alone && !/^\\/.test(src.slice(i))) { fail(`After ${code(c)}, the text is missing: ${code(`${c} text`)}.`, at); break; }
      b.add('string', from, e, 'The text.', up);
      i = e; text = TEXT[c];
    } else if (FILE[c]) {
      const e = b.lineEnd(i);
      if (!src.slice(i, e).trim()) { fail(`After ${code(c)}, the file name is missing.`, at, i); break; }
      b.add('path', i, e, 'File.', up);
      i = e; text = FILE[c];
    } else if (JUMP[c]) {
      const m = /^ *([^\s;}]*)/.exec(src.slice(i, i + 100))!;
      if (c === ':' && !m[1]) { fail('After `:`, the name of the label is missing.', at, i); break; }
      if (c === ':' && where) { fail('A label cannot have an address.', s, i); break; }
      if (c === ':') labels.add(m[1]); else if (m[1]) jumps.push([m[1], i, i + m[0].length]);
      if (m[1]) b.add('identifier', i, i + m[0].length, `Label ${code(m[1])}.`, up);
      i += m[0].length; text = JUMP[c];
    } else if (PLAIN[c]) {
      const m = /^[qQlL] *(\d+)/.exec(src.slice(at, at + 20));
      if (m) { b.add('number', i, at + m[0].length, c === 'l' ? 'Length of a line.' : 'Exit status.', up); i = at + m[0].length; }
      text = PLAIN[c];
    } else if (c === 'e') {
      const e = b.lineEnd(i);
      b.warn('`e` runs a shell command.', at, e);
      b.add('string', i, e, 'The shell command.', up);
      text = src.slice(i, e).trim() ? 'Runs this shell command and prints its output before the line.' : 'Runs the line itself as a shell command and puts its output in place of the line.';
      i = e;
    } else if (c === 'v') {
      const m = /^ *[\d.]*/.exec(src.slice(i, i + 40))!;
      b.add('number', i, i + m[0].length, 'Oldest version of GNU sed that will do.', up);
      i += m[0].length; text = 'Stops with an error if this is not GNU sed, or if it is too old.';
    } else { fail(`sed has no command ${code(c)}.`, at, i); break; }
    if (!stop && !/^\s*(?:$|[;}#\n])/.test(src.slice(i, i + 60)) && i < src.length) fail(`After this command, a ${code(';')} or a line break must follow.`, i);
    up.end = i; up.raw = src.slice(s, i);
    up.explanation = where ? `${where}: ${text[0].toLowerCase()}${text.slice(1)}` : text;
    (open.at(-1)?.children ?? b.nodes).push(up);
  }
  if (!stop && open.length && !alone) return undefined;
  if (!stop && open.length) b.error('The closing `}` is missing.', open.at(-1)!.start, src.length);
  for (const n of open) { n.end = src.length; n.raw = src.slice(n.start); }
  if (!stop && alone) for (const [name, from, end] of jumps) if (!labels.has(name)) b.error(`There is no label ${code(name)} in the script.`, from, end);
  return Object.assign(b, { commands, always, print, breaks, silent, writes });
}
