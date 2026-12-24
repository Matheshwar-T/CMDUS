/**
 * Explainer for regular expressions, also inside `grep`, `sed` and similar commands.
 * The pattern is only read here, never run. One pass with a stack of open groups, so the time grows with the length only.
 */
import { Builder, code, type Out } from './builder';
import { MAX_DEPTH } from './script';
import type { SyntaxKind, SyntaxNode } from './types';

/**
 * How the special signs are written. `bre`: grep and sed; `ere`: grep -E and sed -E; `pcre`: grep -P, ag, ack;
 * `rust`: rg, fd, sd; `any`: not known, so what differs is named in the explanation.
 */
export type Flavor = 'any' | 'bre' | 'ere' | 'pcre' | 'rust';

/** What an item of the pattern needs at least, to find patterns that can take very long. */
interface Level {
  node?: SyntaxNode; open: number; bodyAt: number; quantifiable: boolean; noted: string;
  /** Every item of the current alternative can repeat or be left out, and one repeats without limit. */
  loose: boolean; endless: boolean; risky: boolean; empty: boolean;
  /** `(?x)` holds until the end of the group. */
  spaced: boolean;
  bars: number;
}

const NO_JS = ' Not in JavaScript.';
const NO_RE2 = ' Not in Go, Rust and other engines without backtracking.';
const ESC: Record<string, string> = {
  d: 'A digit', D: 'A character that is not a digit', w: 'A letter, digit or `_`', W: 'A character that is not a letter, digit or `_`', s: 'A space, tab or line break', S: 'A character that is not a space, tab or line break',
  n: 'A line break', t: 'A tab', r: 'A carriage return', f: 'A form feed', v: 'A vertical tab',
};
const PCRE: Record<string, string> = { h: 'A space or tab', H: 'A character that is not a space or tab', R: 'A line break of any kind, e.g. `\\n` or `\\r\\n`', X: 'One visible character, also if it consists of several code points', N: 'Any character except a line break', V: 'A character that is not a vertical space', a: 'The bell character', e: 'The escape character' };
const ANCHOR: Record<string, string> = {
  b: 'Border of a word: between a letter, digit or `_` and something else.', B: 'A place that is not the border of a word.',
  A: `Start of the text, also in multiline mode.${NO_JS}`, z: `End of the text.${NO_JS}`, Z: `End of the text. In most engines a last line break may follow.${NO_JS}`, G: `The place where the last match ended.${NO_JS}`,
  K: `Drops everything matched so far from the result. The text before must still be there.${NO_JS}`,
};
const POSIX: Record<string, string> = { alpha: 'letters', digit: 'digits', alnum: 'letters and digits', upper: 'capital letters', lower: 'small letters', space: 'spaces, tabs and line breaks', blank: 'spaces and tabs', punct: 'punctuation marks', print: 'visible characters and spaces', graph: 'visible characters', cntrl: 'control characters', xdigit: 'hexadecimal digits', word: 'letters, digits and `_`', ascii: 'ASCII characters' };
const PROPS: Record<string, string> = { L: 'letter', Letter: 'letter', Alphabetic: 'letter', Alpha: 'letter', Lu: 'capital letter', Uppercase_Letter: 'capital letter', Uppercase: 'capital letter', Upper: 'capital letter', Ll: 'small letter', Lowercase_Letter: 'small letter', Lowercase: 'small letter', Lower: 'small letter', M: 'accent or other mark', N: 'digit or other number', Number: 'digit or other number', Nd: 'decimal digit', Digit: 'digit', P: 'punctuation mark', Punctuation: 'punctuation mark', Punct: 'punctuation mark', S: 'symbol', Symbol: 'symbol', Sc: 'currency sign', Sm: 'mathematical sign', Z: 'space or separator', Zs: 'space', C: 'control or other invisible character', Cc: 'control character', Emoji: 'emoji, digit, `#` or `*`', Emoji_Presentation: 'emoji', Extended_Pictographic: 'emoji', White_Space: 'space', ASCII: 'ASCII character', Any: 'character' };
const FLAGS: Record<string, string> = { g: 'find all matches', i: 'ignore capital and small letters', m: '`^` and `$` also match at line breaks', s: '`.` also matches line breaks', u: 'full Unicode', v: 'full Unicode with sets in sets', y: 'match only at the current position', d: 'also give the position of the groups', x: 'ignore spaces and comments in the pattern', n: 'plain parentheses do not capture', U: 'quantifiers take as little as possible', J: 'group names may repeat', A: 'match only at the start', D: '`$` matches only at the very end' };
const flagText = (f: string) => [...f].map(c => `${code(c)} ${FLAGS[c] ?? 'has a meaning that depends on the engine'}`).join(', ');
const ENDINGS = /^(?:com|org|net|io|de|dev|edu|gov|txt|log|js|ts|json|html?|csv|jpe?g|png|gif|pdf|exe|php|py|md|xml|ya?ml|css|sh|conf|zip)(?![\w-])/;

export class RegexReader {
  groups = 0;
  readonly names = new Set<string>();
  private readonly refs: { n: string; s: number; e: number }[] = [];
  private readonly stack: Level[] = [];
  private i: number;
  constructor(readonly b: Builder, start: number, readonly end: number, readonly flavor: Flavor, private readonly root?: SyntaxNode, private readonly flags = '') { this.i = start; }

  private get level() { return this.stack[this.stack.length - 1]; }
  private has(s: string) { return this.i + s.length <= this.end && this.b.src.startsWith(s, this.i); }
  private match(r: RegExp): RegExpExecArray | null { r.lastIndex = this.i; const m = r.exec(this.b.src); return m && this.i + m[0].length <= this.end ? m : null; }

  /** Spaces count in a pattern, so the range is not trimmed as in `Builder.add`. */
  private put(kind: SyntaxKind, start: number, end: number, text: string): SyntaxNode | undefined {
    if (this.stack.length > MAX_DEPTH) return undefined;
    const up = this.level.node ?? this.root, n: SyntaxNode = { id: `r${start}-${end}-${this.stack.length}`, kind, start, end, raw: this.b.src.slice(start, end), explanation: text, confidence: 'verified', children: [], parent: up?.id };
    (up ? up.children : this.b.nodes).push(n);
    return n;
  }
  private push(open: number, bodyAt: number, node?: SyntaxNode, quantifiable = true, spaced = false) {
    this.stack.push({ node, open, bodyAt, quantifiable, noted: '', loose: true, endless: false, risky: false, empty: true, spaced, bars: 0 });
  }
  /** Remembers what the item means for the time that a repeated group can take. */
  private item(min: number, max: number, kept = false) {
    const l = this.level;
    l.empty = false;
    if (max === Infinity && !kept) l.endless = true; else if (min > 0) l.loose = false;
  }
  private alternative() { const l = this.level; if (l.loose && l.endless) l.risky = true; l.loose = true; l.endless = false; }

  /** `*`, `+`, `{2,3}` with `?` or `+` after it. */
  private quantifier(): { s: number; e: number; text: string; min: number; max: number; kept: boolean } | undefined {
    const bre = this.flavor === 'bre', s = this.i;
    const m = this.match(bre ? /\*|\\[+?]|\\\{(\d*)(,?)(\d*)\\\}/y : /[*+?]|\{(\d*)(,?)(\d*)\}/y);
    if (!m) return undefined;
    const op = m[0].replace('\\', '');
    let min = 0, max = Infinity, text: string;
    if (op[0] === '{') {
      if (!m[1] && !m[3]) return undefined;
      min = Number(m[1] || 0); max = m[2] ? (m[3] ? Number(m[3]) : Infinity) : min;
      text = !m[2] ? `exactly ${m[1]} times` : !m[3] ? `${m[1]} times or more` : m[1] ? `${m[1]} to ${m[3]} times` : `at most ${m[3]} times`;
      if (!m[2] && m[1] === '1') text = 'exactly once';
      if (!m[1] && this.flavor === 'any') text += ' (JavaScript and Go need `{0,…}`)';
      if (max < min) this.b.error(`The first number in ${code(m[0])} must not be larger than the second.`, s, s + m[0].length);
    } else if (op === '*') text = 'any number of times or not at all';
    else if (op === '+') { min = 1; text = 'once or more'; } else { max = 1; text = 'once or not at all'; }
    this.i += m[0].length;
    let kept = false;
    if (!bre && this.has('?')) {
      this.i++;
      if (this.flavor === 'ere') this.b.warn('Basic and extended syntax have no “as few as possible”. Use `grep -P`, or a set such as `[^"]*`.', s, this.i);
      else text += min === max ? '' : ', as few as possible';
    } else if (this.has('+') && (this.flavor === 'any' || this.flavor === 'pcre')) { this.i++; kept = true; text += `, without giving anything back${this.flavor === 'any' ? ' (not in JavaScript, Go and Rust)' : ''}`; }
    return { s, e: this.i, text, min, max, kept };
  }

  /** Adds an item with the quantifier after it. */
  private atom(kind: SyntaxKind, s: number, text: string, note = ''): SyntaxNode | undefined {
    const q = this.quantifier();
    this.item(q?.min ?? 1, q?.max ?? 1, q?.kept);
    return this.put(kind, s, this.i, `${text}${q ? `, ${q.text}` : ''}.${note}`);
  }
  private anchor(s: number, text: string) {
    this.put('keyword', s, this.i, text);
    if (this.flavor !== 'ere' && this.flavor !== 'bre') this.repeated();
  }
  /** A quantifier that has nothing to repeat. */
  private repeated() {
    const s = this.i, q = this.flavor === 'bre' ? undefined : this.quantifier();
    if (!q) return;
    this.b.error(`Nothing stands before ${code(this.b.src.slice(s, this.i))} that can repeat. Write \`\\\` before it for the character itself.`, s, this.i);
    this.put('operator', s, this.i, 'Quantifier without anything to repeat.');
  }

  read(): void {
    this.push(this.i, this.i, undefined, true, this.flags.includes('x'));
    if (!(this.flavor === 'bre' || this.flavor === 'ere')) this.repeated();
    while (this.i < this.end) this.step();
    this.alternative();
    this.wide(this.stack[0].bodyAt);
    for (const l of this.stack.splice(1)) {
      this.b.error(`This ${code(this.flavor === 'bre' ? '\\(' : '(')} is never closed.`, l.open, l.bodyAt);
      if (l.node) { l.node.end = this.end; l.node.raw = this.b.src.slice(l.node.start, this.end); }
    }
    for (const r of this.refs) {
      if (/^\d+$/.test(r.n) ? Number(r.n) > this.groups : !this.names.has(r.n)) this.b.error(`There is no group ${code(r.n)} in this pattern.${this.flavor === 'bre' && !this.groups ? ' In basic syntax a group is written `\\(…\\)`. Or use `-E`.' : ''}`, r.s, r.e);
    }
  }

  private step() {
    const src = this.b.src, s = this.i, c = src[s], bre = this.flavor === 'bre', posix = bre || this.flavor === 'ere', l = this.level;
    if (l.spaced) {
      const m = this.match(/\s+/y);
      if (m) { this.i += m[0].length; return; }
      if (c === '#') { this.i = Math.min(this.b.lineEnd(s), this.end); this.put('comment', s, this.i, 'Comment. The engine ignores it.'); return; }
    }
    if (bre) {
      if (this.has('\\(')) { this.open(2, `Group ${++this.groups}: remembers the text that it matches.`); return; }
      if (this.has('\\)')) { this.close(2); return; }
      if (this.has('\\|')) { this.bar(2); return; }
    } else {
      if (c === '(') { this.group(); return; }
      if (c === ')') { this.close(1); return; }
      if (c === '|') { this.bar(1); return; }
    }
    if (c === '[') { this.set(); return; }
    if (c === '^' && (!bre || s === l.bodyAt)) { this.i++; this.anchor(s, this.flavor === 'any' ? 'Start of the text, or of each line in multiline mode.' : 'Start of the line.'); return; }
    if (c === '$' && (!bre || s + 1 === this.end || src.startsWith('\\)', s + 1) || src.startsWith('\\|', s + 1))) { this.i++; this.anchor(s, this.flavor === 'any' ? 'End of the text, or of each line in multiline mode.' : 'End of the line.'); return; }
    if (c === '.') {
      this.i++;
      const q = /[*+?{\\]/.test(src[this.i] ?? ''), before = src[s - 1] ?? '';
      if (!q && s > l.bodyAt && /[\w\]+*]/.test(before) && ENDINGS.test(src.slice(this.i, Math.min(this.i + 6, this.end)))) this.b.warn('This `.` matches any character. Write `\\.` for a real dot.', s, this.i);
      this.atom('keyword', s, this.flags.includes('s') || this.flavor === 'bre' || this.flavor === 'ere' ? 'Any character' : 'Any character except a line break');
      return;
    }
    if (c === '\\') {
      if (s + 1 >= this.end) { this.i++; this.b.error('A pattern cannot end with a single `\\`. Write `\\\\` for the character itself.', s, this.i); this.put('unknown', s, this.i, 'Not complete.'); return; }
      if (this.escape(posix)) return;
    }
    this.literal();
  }

  /** Escapes with a meaning of their own. The rest is a normal character. */
  private escape(posix: boolean): boolean {
    const s = this.i, src = this.b.src, x = src[s + 1];
    const take = (n: number) => { this.i += n; };
    if (posix) {
      if (/[sSwW]/.test(x)) { take(2); this.atom('keyword', s, ESC[x]); return true; }
      if (/[bB]/.test(x)) { take(2); this.anchor(s, ANCHOR[x]); return true; }
      if (x === '<' || x === '>') { take(2); this.anchor(s, x === '<' ? 'Start of a word.' : 'End of a word.'); return true; }
      if (x === '`' || x === "'") { take(2); this.anchor(s, x === '`' ? 'Start of the text.' : 'End of the text.'); return true; }
      if (/[1-9]/.test(x)) return this.reference(2, x);
      if (/[dD]/.test(x)) {
        take(2);
        this.b.warn(`Basic and extended syntax do not know ${code(`\\${x}`)}. Write ${code(x === 'd' ? '[0-9]' : '[^0-9]')}, or use \`grep -P\`.`, s, this.i);
        this.atom('keyword', s, `Meant as ${x === 'd' ? 'a digit' : 'a character that is not a digit'}, but GNU grep and sed do not know it without \`-P\``);
        return true;
      }
      if (x === 'n' || x === 't') { take(2); this.atom('keyword', s, ESC[x]); return true; }
      return false;
    }
    if (ESC[x]) { take(2); this.atom('keyword', s, ESC[x]); return true; }
    if (/[1-9]/.test(x)) { const m = this.match(/\\(\d{1,2})/y)!; return this.reference(m[0].length, m[1]); }
    let m = this.match(/\\k(?:<([^<>\s]{1,60})>|'([^'\s]{1,60})'|\{([^{}\s]{1,60})\})|\(\?P=(\w{1,60})\)|\\g\{?(-?\d+|\w{1,60})\}?/y);
    if (m && (x === 'k' || x === 'g')) return this.reference(m[0].length, m[1] ?? m[2] ?? m[3] ?? m[5]);
    if (/[bBAzZGK]/.test(x)) {
      take(2);
      if (x === 'b' || x === 'B') this.anchor(s, ANCHOR[x]); else this.anchor(s, this.flavor === 'any' ? ANCHOR[x] : ANCHOR[x].replace(NO_JS, ''));
      return true;
    }
    if (PCRE[x] && !(x === 'N' && src[s + 2] === '{')) { take(2); this.atom('keyword', s, PCRE[x], this.flavor === 'any' ? NO_JS : ''); return true; }
    m = this.match(/\\([pP])(?:\{(\^?)([^{}]{1,60})\}|([A-Z]))/y);
    if (m) { take(m[0].length); this.atom('keyword', s, property(m[3] ?? m[4], (m[1] === 'P') !== (m[2] === '^'))); return true; }
    m = this.match(/\\x\{([\da-fA-F]{1,6})\}|\\x([\da-fA-F]{2})|\\u\{([\da-fA-F]{1,6})\}|\\u([\da-fA-F]{4})|\\U([\da-fA-F]{8})|\\0([0-7]{0,2})/y);
    if (m) {
      const n = parseInt(m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5] ?? (m[6] || '0'), m[6] === undefined ? 16 : 8);
      take(m[0].length); this.atom('keyword', s, `The character ${charName(n)}`); return true;
    }
    m = this.match(/\\c([A-Za-z])/y);
    if (m) { take(3); this.atom('keyword', s, `The control character Ctrl+${m[1].toUpperCase()}`); return true; }
    if (x === 'Q') {
      const e = src.indexOf('\\E', s + 2), stop = e < 0 || e >= this.end ? this.end : e;
      this.i = stop === this.end ? stop : stop + 2;
      this.item(1, 1);
      this.put('string', s, this.i, `The text ${code(src.slice(s + 2, stop))}. Between \`\\Q\` and \`\\E\` no sign has a special meaning.${this.flavor === 'any' ? NO_JS : ''}`);
      return true;
    }
    if (x === '<' || x === '>') { take(2); this.anchor(s, `${x === '<' ? 'Start' : 'End'} of a word in ${this.flavor === 'rust' ? 'Rust' : 'grep, sed, Vim and Rust. In most other engines it is the character itself'}.`); return true; }
    return false;
  }

  private reference(len: number, n: string): boolean {
    const s = this.i;
    this.i += len;
    if (n.startsWith('-')) n = String(this.groups + 1 + Number(n));
    this.refs.push({ n, s, e: this.i });
    if (this.flavor === 'rust') this.b.error('This engine has no references to groups. In `rg`, the option `-P` turns on an engine that has them.', s, this.i);
    this.atom('variable', s, `The same text that group ${code(n)} matched`, this.flavor === 'any' ? NO_RE2 : '');
    return true;
  }

  private literal() {
    const src = this.b.src, bre = this.flavor === 'bre', s = this.i, spaced = this.level.spaced;
    let v = '', last = s;
    while (this.i < this.end) {
      const c = src[this.i];
      let len = 1, ch = c;
      if (c === '\\') {
        const x = src[this.i + 1];
        if (this.i + 1 >= this.end || (bre ? /[(){}|1-9<>sSwWbBdDnt`'+?]/ : /[\w<>]/).test(x) && !(this.i === s && !/[1-9]/.test(x))) break;
        len = x >= '\ud800' && x <= '\udbff' ? 3 : 2; ch = src.slice(this.i + 1, this.i + len);
      } else if (this.i > s && (bre ? /[[.*]/ : /[[(|^.*+?)]/).test(c) || this.i > s && c === '$') break;
      else if (!bre && c === '{' && this.i > s && this.match(/\{(?:\d+,?\d*|,\d+)\}/y)) break;
      else if (spaced && /[\s#]/.test(c)) break;
      else if (c >= '\ud800' && c <= '\udbff' && this.i + 1 < this.end) { len = 2; ch = src.slice(this.i, this.i + 2); }
      // A quantifier repeats only the last character.
      const after = this.i;
      this.i += len;
      const q = this.i < this.end && this.match(bre ? /\*|\\[+?]|\\\{\d*,?\d*\\\}/y : /[*+?]|\{(?:\d+,?\d*|,\d+)\}/y);
      if (q && after > s) { this.i = after; break; }
      v += ch; last = this.i;
      if (q) break;
    }
    if (this.i === s) { this.i = Math.min(s + 2, this.end); v = src.slice(s, this.i); } else this.i = last;
    const raw = src.slice(s, this.i);
    if (bre) this.meant(raw, s);
    const one = [...v].length === 1;
    this.atom('string', s, /^\s+$/.test(v) ? (one ? (v === ' ' ? 'A space' : 'A tab or line break') : `${[...v].length} spaces`) : /^\\[A-Za-z]$/.test(raw) ? `The character ${code(v)}. This escape has no special meaning in most engines` : `The ${one ? 'character' : 'text'} ${code(v)}`);
  }
  /** Signs that need `\` or `-E` in basic syntax. */
  private meant(raw: string, s: number) {
    const m = /[\w)]\|[\w(]|^[+?](?=$|\W)|^\{\d+(?:,\d*)?\}/.exec(raw);
    if (!m) return;
    const sign = m[0].includes('|') ? '|' : m[0][0], before = this.b.src[s - 1] ?? '';
    if (sign !== '|' && (s === this.stack[0].bodyAt || !/[\].\w)]/.test(before))) return;
    this.b.warn(`In basic syntax ${code(sign)} is a normal character. Use the option \`-E\`, or write ${code(`\\${sign}`)}.`, s + m.index, s + m.index + m[0].length);
  }

  private bar(len: number) {
    const s = this.i, l = this.level;
    this.alternative();
    l.bars++;
    this.i += len;
    this.put('operator', s, this.i, 'Or: the part before or the part after.');
    if (this.flavor !== 'bre' && this.flavor !== 'ere') this.repeated();
  }

  private open(len: number, text: string, quantifiable = true, spaced = this.level.spaced) {
    const s = this.i;
    this.i += len;
    this.push(s, this.i, undefined, quantifiable, spaced);
    // The node belongs to the level around it; its end follows when the group is closed.
    const own = this.stack.pop()!;
    own.node = this.put('clause', s, this.end, text);
    own.noted = text;
    this.stack.push(own);
    if (this.flavor !== 'bre' && this.flavor !== 'ere') this.repeated();
  }

  private group() {
    const s = this.i, rust = this.flavor === 'rust', any = this.flavor === 'any';
    if (this.flavor === 'ere') {
      if (this.has('(?')) this.b.warn('Extended syntax has no `(?…)`. Use `grep -P`.', s, s + 2);
      this.open(1, `Group ${++this.groups}: remembers the text that it matches.`);
      return;
    }
    if (this.has('(*')) {
      const m = this.match(/\(\*[A-Z_]+(?:[:=][^()]{0,60})?\)/y);
      if (m) { this.i += m[0].length; this.put('keyword', s, this.i, `Instruction for the engine PCRE.${any ? NO_JS : ''}`); return; }
    }
    if (!this.has('(?')) { this.open(1, `Group ${++this.groups}: remembers the text that it matches.`); return; }
    const look = (len: number, text: string) => {
      if (rust) this.b.error('This engine has no look-ahead and look-behind. In `rg`, the option `-P` turns on an engine that has them.', s, s + len);
      this.open(len, `${text}${any ? NO_RE2 : ''}`, false);
    };
    let m: RegExpExecArray | null;
    if (this.has('(?:')) { this.open(3, 'Group that only holds parts together. It remembers nothing.'); return; }
    if (this.has('(?=')) { look(3, 'Look ahead: this must follow here, but it does not become part of the match.'); return; }
    if (this.has('(?!')) { look(3, 'Look ahead: this must not follow here.'); return; }
    if (this.has('(?<=')) { look(4, 'Look behind: this must stand before this place, but it does not become part of the match.'); return; }
    if (this.has('(?<!')) { look(4, 'Look behind: this must not stand before this place.'); return; }
    if (this.has('(?>')) { this.open(3, `Group that does not give back what it has matched.${any ? ' Not in JavaScript, Go and Rust.' : ''}`); return; }
    if (this.has('(?|')) { this.open(3, `Group whose alternatives number their groups in the same way.${any ? ' Only in PCRE and Perl.' : ''}`); return; }
    if (this.has('(?#')) { const e = this.b.src.indexOf(')', s), stop = e < 0 || e >= this.end ? this.end : e + 1; this.i = stop; if (stop === this.end && this.b.src[stop - 1] !== ')') this.b.error('This comment is never closed.', s, s + 3); this.put('comment', s, stop, 'Comment. The engine ignores it.'); return; }
    m = this.match(/\(\?(P?)<([A-Za-z_$][\w$]*)>|\(\?'(\w+)'/y);
    if (m) {
      const name = m[2] ?? m[3];
      if (this.names.has(name)) this.b.warn(`The name ${code(name)} is used twice. Most engines do not allow this.`, s, s + m[0].length);
      this.names.add(name);
      this.open(m[0].length, `Group ${++this.groups} with the name ${code(name)}: remembers the text that it matches.${any && m[1] ? ' JavaScript writes `(?<name>`, without `P`.' : ''}`);
      return;
    }
    m = this.match(/\(\?P=(\w+)\)/y);
    if (m) { this.reference(m[0].length, m[1]); return; }
    m = this.match(/\(\?(?:R|[+-]?\d+|&\w+|P>\w+)\)/y);
    if (m) {
      const to = m[0].slice(2, -1).replace(/^(?:&|P>)/, '');
      this.i += m[0].length;
      if (/^\w+$/.test(to) && to !== 'R' && to !== '0') this.refs.push({ n: to, s, e: this.i });
      this.atom('keyword', s, to === 'R' || to === '0' ? 'The whole pattern again, inside itself' : `The pattern of group ${code(to)} again`, any ? ' Only in PCRE, Perl and Ruby.' : '');
      return;
    }
    m = this.match(/\(\?\((\d+|<\w+>|'\w+'|\w+)\)/y);
    if (m) { this.open(m[0].length, `Condition: if group ${code(m[1].replace(/\W/g, ''))} has matched, the part before \`|\`, otherwise the part after it.${any ? NO_JS : ''}`); return; }
    m = this.match(/\(\?(\^?)([a-zA-Z]*)(?:-([a-zA-Z]+))?([:)])/y);
    if (m && (m[1] || m[2] || m[3])) {
      const on = m[2] ? `turns on ${flagText(m[2])}` : '', off = m[3] ? `turns off ${flagText(m[3])}` : '', text = [m[1] ? 'sets all flags back' : '', on, off].filter(Boolean).join(' and '), spaced = m[2].includes('x') || this.level.spaced && !m[3]?.includes('x');
      if (m[4] === ':') { this.open(m[0].length, `Group that ${text} inside. It remembers nothing.`, true, spaced); return; }
      this.i += m[0].length;
      this.level.spaced = spaced;
      this.put('option', s, this.i, `From here it ${text}.${any ? ' JavaScript sets flags after the pattern.' : ''}`);
      return;
    }
    this.b.error(`${code(this.b.src.slice(s, Math.min(s + 4, this.end)))} is not a known kind of group.`, s, Math.min(s + 2, this.end));
    this.open(2, 'Group of an unknown kind.');
  }

  private close(len: number) {
    const s = this.i;
    if (this.stack.length < 2) {
      this.i += len;
      if (this.flavor === 'ere') { this.atom('string', s, 'The character `)`'); return; }
      this.b.error(`This ${code(this.b.src.slice(s, this.i))} closes nothing. Write \`\\)\` for the character itself.`, s, this.i);
      this.put('unknown', s, this.i, 'Nothing is open here.');
      return;
    }
    this.alternative();
    const l = this.stack.pop()!;
    this.i += len;
    const q = this.quantifier();
    if (l.node) {
      l.node.end = this.i;
      l.node.raw = this.b.src.slice(l.node.start, this.i);
      if (q) {
        l.node.explanation = `${l.noted} It is there ${q.text}.`;
        this.stack.push(l);
        this.put('operator', q.s, q.e, `The group is there ${q.text}.`);
        this.stack.pop();
      }
    }
    if (q && q.max === Infinity && !q.kept && l.risky && (this.flavor === 'any' || this.flavor === 'pcre') && !this.b.src.startsWith('(?>', l.open)) {
      this.b.warn('A repeated part inside a repeated group can take extremely long on a text that does not match. Make only one of them repeat, or put a fixed character between the parts.', l.open, this.i);
      this.level.risky = true;
    }
    if (!l.quantifiable) return;
    // `((a+))*` is as slow as `(a+)*`.
    if (q) this.item(q.min, q.max, q.kept); else if (l.risky) { this.level.empty = false; this.level.endless = true; } else this.item(1, 1);
  }

  /** `^a|b$` means `(^a)|(b$)`. */
  private wide(from: number) {
    const src = this.b.src, l = this.stack[0];
    if (!l.bars || src[from] !== '^' || src[this.end - 1] !== '$' || src[this.end - 2] === '\\') return;
    const top = (this.root?.children ?? this.b.nodes).filter(n => n.start >= from);
    const parts: SyntaxNode[][] = [[]];
    for (const n of top) if (n.raw === '|' || n.raw === '\\|') parts.push([]); else parts[parts.length - 1].push(n);
    if (parts.some((p, i) => i > 0 && p[0]?.raw === '^') || parts.some((p, i) => i < parts.length - 1 && p.at(-1)?.raw === '$')) return;
    this.b.warn('`^` belongs only to the first alternative and `$` only to the last. Put the alternatives into a group: `^(a|b)$`.', from, this.end);
  }

  /** `[a-z_]` */
  private set() {
    const src = this.b.src, s = this.i, posix = this.flavor === 'bre' || this.flavor === 'ere', nested = this.flavor === 'rust';
    let p = s + 1;
    const not = src[p] === '^' && p < this.end;
    if (not) p++;
    const from = p;
    // `[]a]`: a first `]` is a normal character. JavaScript reads `[]` as a set that matches nothing.
    if (src[p] === ']' && src.indexOf(']', p + 1) > 0 && src.indexOf(']', p + 1) < this.end) p++;
    let depth = 0;
    while (p < this.end) {
      const c = src[p];
      if (c === '[' && /[:.=]/.test(src[p + 1] ?? '')) { const e = src.indexOf(`${src[p + 1]}]`, p + 2); if (e > 0 && e < this.end && e - p < 30) { p = e + 2; continue; } }
      if (c === '\\' && !posix) { p += 2; continue; }
      if (nested && c === '[') depth++;
      if (c === ']') { if (!depth) break; depth--; }
      p++;
    }
    if (p >= this.end) {
      this.i = this.end;
      this.b.error('This `[` is never closed. Write `\\[` for the character itself.', s, s + 1);
      this.put('unknown', s, this.end, 'Set of characters that is never closed.');
      return;
    }
    const parts = this.members(from, p, posix), body = src.slice(from, p);
    this.i = p + 1;
    if (/[A-Za-z]{2,}\|[A-Za-z]{2,}/.test(body)) this.b.warn(`A set matches a single character, so ${code('|')} has no special meaning in it. Write ${code(`(${body.replace(/^\(|\)$/g, '')})`)} for one of these words.`, s, this.i);
    if (/^:[a-z]+:$/.test(body)) this.b.error(`Write two brackets: ${code(`[[${body}]]`)}.`, s, this.i);
    const list = parts.slice(0, 8).map(x => x.name).join(', ') + (parts.length > 8 ? ' and others' : '');
    const node = this.atom('glob', s, !parts.length ? (not ? 'Any character, also a line break (JavaScript)' : 'Matches nothing (JavaScript)') : `One character ${not ? 'that is not one of these' : 'of these'}: ${list}`);
    if (!node || parts.length < 2 || this.stack.length + 1 > MAX_DEPTH) return;
    for (const x of parts.slice(0, 60)) node.children.push({ id: `r${x.s}-${x.e}-c`, kind: x.kind, start: x.s, end: x.e, raw: src.slice(x.s, x.e), explanation: `${x.name[0].toUpperCase()}${x.name.slice(1)}.`, confidence: 'verified', children: [], parent: node.id });
  }

  private members(from: number, to: number, posix: boolean): { s: number; e: number; name: string; kind: SyntaxKind }[] {
    const src = this.b.src, out: { s: number; e: number; name: string; kind: SyntaxKind; v?: string }[] = [];
    let p = from;
    const one = (): { v?: string; name?: string; e: number } => {
      const c = src[p];
      if (c === '[' && src[p + 1] === ':') { const m = /^\[:(\^?)(\w+):\]/.exec(src.slice(p, p + 20)); if (m) return { name: POSIX[m[2]] ? `${m[1] ? 'everything except ' : ''}${POSIX[m[2]]}` : `the class ${code(m[2])}, which is not known`, e: p + m[0].length }; }
      if (c === '\\' && !posix && p + 1 < to) {
        const x = src[p + 1], m = /^\\(?:([pP])(?:\{(\^?)([^{}]{1,60})\}|([A-Z]))|x([\da-fA-F]{2})|[xu]\{([\da-fA-F]{1,6})\}|u([\da-fA-F]{4}))/.exec(src.slice(p, Math.min(p + 70, to)));
        if (m?.[1]) return { name: lower(property(m[3] ?? m[4], (m[1] === 'P') !== (m[2] === '^'))), e: p + m[0].length };
        if (m) return { v: String.fromCodePoint(Math.min(parseInt(m[5] ?? m[6] ?? m[7], 16), 0x10ffff)), e: p + m[0].length };
        if (x === 'b') return { name: 'the backspace character', e: p + 2 };
        if (/[dDwWsS]/.test(x)) return { name: lower(ESC[x]), e: p + 2 };
        if (/[hHRNV]/.test(x)) return { name: lower(PCRE[x]), e: p + 2 };
        const ctl = { n: '\n', t: '\t', r: '\r', f: '\f', v: '\v', 0: '\0', e: '\x1b', a: '\x07' }[x];
        return { v: ctl ?? x, e: p + 2 };
      }
      const v = String.fromCodePoint(src.codePointAt(p)!);
      return { v, e: p + v.length };
    };
    while (p < to) {
      const s = p, a = one();
      p = a.e;
      if (a.v !== undefined && src[p] === '-' && p + 1 < to) {
        const mid = p;
        p++;
        const z = one();
        if (z.v !== undefined) {
          p = z.e;
          const x = a.v.codePointAt(0)!, y = z.v.codePointAt(0)!;
          if (x > y) this.b.error(`The range ${code(src.slice(s, p))} is the wrong way round.`, s, p);
          if (x >= 65 && x <= 90 && y >= 97 && y <= 122) this.b.warn(`${code(src.slice(s, p))} also contains the characters \`[\`, \`\\\`, \`]\`, \`^\`, \`_\` and the backtick between \`Z\` and \`a\`. Write \`A-Za-z\`.`, s, p);
          out.push({ s, e: p, kind: 'glob', name: a.v === '0' && z.v === '9' ? 'the digits 0 to 9' : a.v === 'a' && z.v === 'z' ? 'the small letters a to z' : a.v === 'A' && z.v === 'Z' ? 'the capital letters A to Z' : `${show(a.v)} to ${show(z.v)}` });
          continue;
        }
        p = mid;
      }
      if (a.name) out.push({ s, e: p, name: a.name, kind: 'keyword' });
      else out.push({ s, e: p, name: show(a.v!), kind: 'string' });
    }
    return out;
  }
}

const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const show = (c: string) => (c === ' ' ? 'a space' : c === '\n' ? 'a line break' : c === '\t' ? 'a tab' : c === '\r' ? 'a carriage return' : c === '`' ? 'a backtick' : c < ' ' || c > '\ufffd' && c < '\u{10000}' ? charName(c.codePointAt(0)!) : code(c));
function charName(n: number): string {
  const hex = `U+${n.toString(16).toUpperCase().padStart(4, '0')}`;
  return n > 0x10ffff ? `${hex}, which does not exist` : n > 32 && n < 127 || n > 160 && !(n >= 0xd800 && n < 0xf900) ? `${code(String.fromCodePoint(n))} (${hex})` : hex;
}
function property(p: string, not: boolean): string {
  const m = /^(?:Script(?:_Extensions)?|scx?|sc)=(\w+)$/i.exec(p), key = p.replace(/^(?:General_Category|gc)=/, '').replace(/^Is(?=[A-Z])/, '');
  const name = m ? `character of the script ${m[1]}` : Object.hasOwn(PROPS, key) ? PROPS[key] : `character with the Unicode property ${code(p)}`;
  return not ? `A character that is not a ${name}` : `${/^[aeiou]/.test(name) ? 'An' : 'A'} ${name}`;
}

/** Explains the pattern between two places of the source, below `root` if it is given. */
export function readRegex(b: Builder, start: number, end: number, flavor: Flavor, root?: SyntaxNode, flags = ''): RegexReader {
  const r = new RegexReader(b, start, end, flavor, root, flags);
  r.read();
  return r;
}

/** `/pattern/flags` as in JavaScript, Perl, Ruby or PHP. */
const LITERAL = /^\s*\/((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+)\/([a-zA-Z]*)\s*;?\s*$/;

export function regex(src: string): Out {
  const b = new Builder(src);
  const line = (s: number, e: number) => {
    const text = src.slice(s, e), m = text.length < 4000 ? LITERAL.exec(text) : null;
    if (!m || !/^[a-zA-Z]{0,8}$/.test(m[2]) || m[2] === '' && !/[\\[(^$*+?|]/.test(m[1])) { readRegex(b, s, e, 'any'); return; }
    const at = s + text.indexOf('/');
    const all = b.add('clause', at, at + m[1].length + 2 + m[2].length, 'Regular expression between slashes, as in JavaScript, Perl, Ruby or PHP.')!;
    readRegex(b, at + 1, at + 1 + m[1].length, 'any', all, m[2]);
    const f = at + m[1].length + 2;
    if (m[2]) b.add('option', f, f + m[2].length, `Flags: ${flagText(m[2])}.`, all);
  };
  // With `(?x)` the lines belong together. Otherwise each line is a pattern of its own.
  if (/^\s*\(\?[a-z]*x[a-z]*[:)]/.test(src)) readRegex(b, 0, src.length, 'any');
  else for (let p = 0; p < src.length;) { const e = b.lineEnd(p), end = src[e - 1] === '\r' ? e - 1 : e; if (src.slice(p, end).trim()) line(p, end); p = e + 1; }
  return b;
}

/** A single line that can only be a pattern, e.g. `^\d{3}-\d{4}$` or `/a+/gi`. */
export function looksLikeRegex(src: string): boolean {
  const t = src.trim();
  if (!t || t.length > 2000 || t.includes('\n')) return false;
  const signs = /\\[dDwWsSbB]|\[[^\]\s]+\]|\(\?(?:[:=!>]|<[=!\w]|P<)|[^\s*/][*+]|\{\d+(?:,\d*)?\}/;
  const m = LITERAL.exec(t);
  if (m) return signs.test(m[1]) && /^[dgimsuvyx]*$/.test(m[2]) && (m[2] !== '' || /\\[dDwWsSbB]|\(\?|^\^|\$$/.test(m[1]));
  if (/^\^\S.*\$$/.test(t) && !/^\^[\w-]+\$$/.test(t)) return signs.test(t) || /[|()]/.test(t);
  if (/^\(\?[imsx]+\)\S/.test(t) || /^\(\?(?:[:=!>]|<[=!]|P?<\w+>)/.test(t)) return true;
  // Signs that no command has, in a text without spaces.
  if (!/[\s;=]|^[A-Za-z]:\\|^\\\\/.test(t) && (/\\[dwsDWS][+*?{)]|\[\^?[^\]]+\](?:\+|\{\d)|\(\[\^/.test(t) || /^\([^()]*[+*]\)[+*]/.test(t))) return true;
  // Without anchors: no word may stand alone as in a command.
  return !/\s/.test(t) && /^(?:\\[bdwsDWS]|\[(?:\^?[\w\\]-?[\w\\]|\^[^\]]))/.test(t) && signs.test(t) && !/^\[[\w-]+[~|^$*]?=/.test(t) && !/^\[[\w\s,."'-]*\]$/.test(t) && !/^\[[\w.-]+\]/.test(t.replace(/^\[[^\]]*-[^\]]*\]/, '')) && !/^\\\w+\\/.test(t.replace(/\\[bdwsDWS](?=[\\+*?{([.@-]|$)/g, ''));
}
