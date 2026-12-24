/** Explains a `sed` script such as `s/a+/b/g` or `/^#/d`. The script is only read, never run. */
import { Builder, code, type Out } from './builder';
import { readRegex, type Flavor } from './regex';
import type { SyntaxNode } from './types';

const PLAIN: Record<string, string> = {
  d: 'Deletes the line.', D: 'Deletes the first line of the text in memory and starts again.', p: 'Prints the line.', P: 'Prints the first line of the text in memory.', '=': 'Prints the line number.',
  n: 'Prints the line and reads the next one.', N: 'Adds the next line to the text in memory.', g: 'Replaces the line by the text in the second memory.', G: 'Adds the text of the second memory after the line. If nothing is stored, this is an empty line.',
  h: 'Copies the line to the second memory.', H: 'Adds the line to the second memory.', x: 'Swaps the line with the second memory.', z: 'Empties the line.', F: 'Prints the file name.', l: 'Prints the line with signs for invisible characters.', q: 'Prints the line and stops.', Q: 'Stops without printing.',
};
const TEXT: Record<string, string> = { a: 'Adds this text after the line.', i: 'Adds this text before the line.', c: 'Replaces the line by this text.' };
const FILE: Record<string, string> = { r: 'Adds the content of this file after the line.', R: 'Adds the next line of this file after the line.', w: 'Writes the line to this file.', W: 'Writes the first line of the text in memory to this file.' };
const JUMP: Record<string, string> = { b: 'Jumps to this label, or to the end of the script.', t: 'Jumps to this label, or to the end, if an `s` before has replaced something.', T: 'Jumps to this label, or to the end, if no `s` before has replaced something.', ':': 'Label for jumps.' };

/** `undefined` if the script has a form that is not known here. */
export function sed(src: string, flavor: Flavor): Out | undefined {
  const b = new Builder(src);
  let i = 0;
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
  while (i < src.length) {
    if (/[\s;]/.test(src[i])) { i++; continue; }
    if (src[i] === '#') { const e = b.lineEnd(i); b.add('comment', i, e, 'Comment.', open.at(-1)); i = e; continue; }
    if (src[i] === '}') { i++; const n = open.pop(); if (!n) return undefined; n.end = i; n.raw = src.slice(n.start, i); continue; }
    const s = i, up: SyntaxNode = { id: `s${i}`, kind: 'clause', start: i, end: i, raw: '', confidence: 'verified', children: [], parent: open.at(-1)?.id };
    let where = '';
    if (address(up, false)) {
      where = 'Only in the lines that the address names';
      while (src[i] === ' ') i++;
      if (src[i] === ',') { i++; while (src[i] === ' ') i++; if (!address(up, true)) return undefined; where = 'Only from the first address to the second'; }
      while (src[i] === ' ') i++;
    }
    if (src[i] === '!') { b.add('operator', i, i + 1, 'Not: for all other lines.', up); i++; where = 'Only in all other lines'; while (src[i] === ' ') i++; }
    const at = i, c = src[i++] ?? '';
    let text: string;
    if (c === '{') {
      if (open.length > 10) return undefined;
      up.explanation = `${where ? `${where}: ` : ''}${where ? 'runs' : 'Runs'} the commands in the braces.`;
      (open.at(-1)?.children ?? b.nodes).push(up);
      open.push(up);
      continue;
    }
    if (c === 's' || c === 'y') {
      const delim = src[i] ?? '', from = i + 1;
      if (!delim || /[\s\\\w]/.test(delim)) return undefined;
      const mid = part(from, delim, c === 's'), e = mid < 0 ? -1 : part(mid + 1, delim, false);
      if (e < 0) { b.error(`The command ${code(c)} needs the sign ${code(delim)} three times: ${code(`${c}${delim}old${delim}new${delim}`)}.`, at, src.length); i = src.length; b.add('unknown', s, i, 'Command that is not complete.', open.at(-1)); break; }
      b.add('keyword', at, at + 1, c === 's' ? 'Replaces text.' : 'Replaces single characters.', up);
      i = e + 1;
      if (c === 'y') {
        b.add('string', from, mid, 'Characters to replace.', up);
        b.add('string', mid + 1, e, 'New characters, in the same order.', up);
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
        const f = /^(?:[gpiIeEmM]|\d+)*/.exec(src.slice(i, i + 20))![0], n = /\d+/.exec(f)?.[0];
        if (f) b.add('option', i, i + f.length, `${[f.includes('g') ? (n ? `Every match from number ${n} on in a line` : 'All matches in a line, not only the first') : n ? `Only match number ${n} in a line` : '', /i/i.test(f) ? 'ignore capital and small letters' : '', f.includes('p') ? 'print the line if something was replaced' : '', /m/i.test(f) ? '`^` and `$` also match at line breaks' : '', /e/.test(f) ? 'run the result as a command' : ''].filter(Boolean).join('; ').replace(/^./, x => x.toUpperCase())}.`, up);
        i += f.length;
        if (src[i] === 'w' && src[i + 1] === ' ') { const end = b.lineEnd(i); b.add('path', i + 2, end, 'Changed lines also go to this file.', up); i = end; }
        text = !to ? `Removes ${f.includes('g') ? 'every match' : n ? `match ${n}` : 'the first match'} in each line.` : `Replaces ${f.includes('g') ? 'every match' : n ? `match ${n}` : 'the first match'} in each line.`;
      }
    } else if (TEXT[c]) {
      const m = /^\\?\s*/.exec(src.slice(i, i + 200))!, from = i + m[0].length;
      let e = b.lineEnd(from);
      while (e < src.length && src[e - 1] === '\\') e = b.lineEnd(e + 1);
      b.add('string', from, e, 'The text.', up);
      i = e; text = TEXT[c];
    } else if (FILE[c]) {
      const e = b.lineEnd(i);
      b.add('path', i, e, 'File.', up);
      i = e; text = FILE[c];
    } else if (JUMP[c]) {
      const m = /^ *([^\s;}]*)/.exec(src.slice(i, i + 100))!;
      if (m[1]) b.add('identifier', i, i + m[0].length, `Label ${code(m[1])}.`, up);
      i += m[0].length; text = JUMP[c];
    } else if (PLAIN[c]) {
      const m = /^[qQlL] *(\d+)/.exec(src.slice(at, at + 20));
      if (m) { b.add('number', i, at + m[0].length, c === 'l' ? 'Length of a line.' : 'Exit status.', up); i = at + m[0].length; }
      text = PLAIN[c];
    } else return undefined;
    if (!/^\s*(?:$|[;}#\n])/.test(src.slice(i, i + 60)) && i < src.length) return undefined;
    up.end = i; up.raw = src.slice(s, i);
    up.explanation = where ? `${where}: ${text[0].toLowerCase()}${text.slice(1)}` : text;
    (open.at(-1)?.children ?? b.nodes).push(up);
  }
  return open.length ? undefined : b;
}
