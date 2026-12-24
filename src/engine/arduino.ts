/** Explains Arduino sketches: C++ with the Arduino functions. Reads the code only; nothing is compiled or run. */
import { CLASSES, CONSTANTS, FUNCTIONS, HEADERS, LIBRARIES, OBJECTS, TYPES, type Fn } from './arduinoApi';
import { Builder, code, type Out } from './builder';
import { build, type Note } from './js';
import type { Confidence, SyntaxKind } from './types';

type Kind = 'id' | 'num' | 'str' | 'chr' | 'op';
interface Token { t: Kind; s: number; e: number; v: string }

const API = 'pinMode|digitalWrite|digitalRead|analogRead|analogWrite|attachInterrupt|delayMicroseconds|Serial\\d?\\.(?:begin|print|println)';
const SKETCH = new RegExp(`^[ \\t]*void\\s+(?:setup|loop)\\s*\\(\\s*(?:void\\s*)?\\)|^[ \\t]*(?:${API})\\s*\\(|^[ \\t]*#[ \\t]*include\\s*[<"](?:Arduino|Servo|Wire|SPI|EEPROM|SoftwareSerial|LiquidCrystal|Keyboard|Mouse|Stepper)\\.h[>"]|^[ \\t]*delay\\(\\w+\\);|^[ \\t]*ISR\\(\\w+_vect\\)`, 'm');
export const looksLikeArduino = (src: string) => SKETCH.test(src);

const QUALIFIERS: Record<string, string> = {
  const: 'cannot change', constexpr: 'is known when compiling and cannot change', static: 'keeps its value between calls', volatile: 'can change at any time, e.g. in an interrupt', extern: 'is defined in another file', inline: 'may be copied to the place of the call', register: 'was once a hint to use a register', unsigned: '', signed: '', mutable: 'can change in constant objects', virtual: 'can be replaced in a derived class', explicit: 'is not used for silent conversions', IRAM_ATTR: 'is kept in fast memory (ESP boards)', ICACHE_RAM_ATTR: 'is kept in fast memory (ESP8266)',
};
const BASE = new Set([...Object.keys(TYPES).flatMap(t => t.split(' ')), 'unsigned', 'signed']);
const CONTROL = new Set(['if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'return', 'break', 'continue', 'goto', 'class', 'struct', 'union', 'enum', 'typedef', 'using', 'namespace', 'template', 'public', 'private', 'protected', 'new', 'delete', 'operator', 'throw', 'try', 'catch', 'static_cast', 'reinterpret_cast', 'const_cast', 'dynamic_cast']);
const OPERATORS: Record<string, string> = {
  '=': 'Stores the value on the right in the variable on the left.', '==': 'Equal to.', '!=': 'Not equal to.', '<': 'Less than.', '>': 'Greater than.', '<=': 'Less than or equal to.', '>=': 'Greater than or equal to.',
  '&&': 'And: both sides must be true.', '||': 'Or: one side must be true.', '!': 'Not: turns true into false and false into true.', '+': 'Adds, or joins text.', '-': 'Subtracts, or changes the sign.', '*': 'Multiplies. Before a pointer: the value that it points to.', '/': 'Divides. With two whole numbers, the rest is dropped.', '%': 'Rest of a division.',
  '++': 'Adds 1.', '--': 'Subtracts 1.', '+=': 'Adds the value to the variable.', '-=': 'Subtracts the value from the variable.', '*=': 'Multiplies the variable by the value.', '/=': 'Divides the variable by the value.', '%=': 'Stores the rest of the division.', '&': 'Bitwise and. Before a name: its address.', '|': 'Bitwise or.', '^': 'Bitwise exclusive or.', '~': 'Flips all bits.',
  '<<': 'Moves the bits to the left.', '>>': 'Moves the bits to the right.', '&=': 'Bitwise and with the variable.', '|=': 'Bitwise or with the variable: sets bits.', '^=': 'Bitwise exclusive or with the variable: flips bits.', '<<=': 'Moves the bits of the variable to the left.', '>>=': 'Moves the bits of the variable to the right.', '?': 'Choice: the first value when the condition is true, else the value after `:`.',
};
const TOKEN = /[A-Za-z_]\w*|(?:0[xX][\da-fA-F']+|0[bB][01']+|(?:\d[\d']*\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)[uUlLfF]*|<<=|>>=|\.\.\.|->|::|\+\+|--|&&|\|\||<<|>>|[-+*/%&|^=!<>]=|[-+*/%&|^=!<>?:;,.(){}[\]~]/y;
/** Deeper brackets are not looked into. */
const DEPTH = 40;
const LOWER = new Map([...Object.keys(FUNCTIONS).filter(k => k !== 'F'), ...Object.keys(OBJECTS), 'setup', 'loop'].map(k => [k.toLowerCase(), k]));

const isType = (v: string) => BASE.has(v);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function arduino(src: string): Out {
  const b = new Builder(src);
  const notes: Note[] = [];
  new Sketch(src, b, notes).run();
  build(b, notes);
  b.diagnostics.sort((x, y) => x.start - y.start);
  return b;
}

class Sketch {
  private toks: Token[] = [];
  /** A bracket is not closed, so the structure below it is a guess. */
  private broken = false;
  /** Index of the matching bracket, or -1. */
  private match: number[] = [];
  private vars = new Map<string, string>();
  private volatiles = new Set<string>();
  private globals = new Set<string>();
  private functions = new Map<string, [from: number, to: number]>();
  private defines = new Map<string, string>();
  private classes = new Set<string>();
  private includes = new Set<string>();
  private interruptFunctions = new Set<string>();
  constructor(private src: string, private b: Builder, private notes: Note[]) {}

  run() {
    this.tokenize();
    this.brackets();
    this.collect();
    this.statements(0, this.toks.length, 0, true);
    this.whole();
  }

  private note(s: number, e: number, kind: SyntaxKind, text: string, conf: Confidence = 'verified') { this.notes.push({ s, e, kind, text, conf }); }
  private span(from: number, to: number): [number, number] { return [this.toks[from].s, this.toks[Math.max(from, to - 1)].e]; }
  private text(from: number, to: number) { return from < to ? this.src.slice(...this.span(from, to)) : ''; }
  private v(i: number) { const t = this.toks[i]; return t && t.t !== 'str' && t.t !== 'chr' ? t.v : ''; }
  private isId(i: number) { return this.toks[i]?.t === 'id'; }

  // ------------------------------------------------------------ words

  private tokenize() {
    const { src, b } = this;
    let i = 0, lineStart = true;
    while (i < src.length) {
      const ch = src[i];
      if (ch === '\n') { lineStart = true; i++; continue; }
      if (/\s/.test(ch)) { i++; continue; }
      if (src.startsWith('//', i)) { const e = b.lineEnd(i); this.note(i, e, 'comment', 'Comment: ignored.'); i = e; continue; }
      if (src.startsWith('/*', i)) {
        const at = src.indexOf('*/', i + 2), e = at < 0 ? src.length : at + 2;
        if (at < 0) b.error('This comment has no end. Close it with `*/`.', i, i + 2);
        this.note(i, e, 'comment', 'Comment: ignored.'); i = e; continue;
      }
      if (ch === '#' && lineStart) { i = this.directive(i); continue; }
      lineStart = false;
      if (ch === '"' || ch === "'") {
        let k = i + 1;
        while (k < src.length && src[k] !== ch && src[k] !== '\n') k += src[k] === '\\' ? 2 : 1;
        const closed = src[k] === ch, e = Math.min(closed ? k + 1 : k, src.length);
        if (!closed) b.error(`This text has no end. Close it with \`${ch}\`.`, i, e);
        this.toks.push({ t: ch === '"' ? 'str' : 'chr', s: i, e, v: src.slice(i, e) }); i = e; continue;
      }
      if (/[“”„‘’]/.test(ch)) b.error('Curly quotes come from a text program. Write straight quotes: `"`.', i, i + 1);
      TOKEN.lastIndex = i;
      const m = TOKEN.exec(src);
      if (!m) { this.note(i, i + 1, 'unknown', 'This character has no meaning here.', 'unknown'); i++; continue; }
      this.toks.push({ t: /[A-Za-z_]/.test(m[0][0]) ? 'id' : /^\.?\d/.test(m[0]) ? 'num' : 'op', s: i, e: i + m[0].length, v: m[0] });
      i += m[0].length;
    }
  }

  private directive(i: number): number {
    const { src, b } = this;
    let e = b.lineEnd(i);
    while (src[e - 1] === '\\' && e < src.length) e = b.lineEnd(e + 1);
    const cut = src.slice(i, e).search(/\/\/|\/\*/), end = cut < 0 || /["<]/.test(src[i + cut - 1] ?? '') ? e : i + cut;
    const line = src.slice(i, end).trimEnd(), m = /^#\s*(\w*)\s*/.exec(line), name = m?.[1] ?? '', rest = m ? line.slice(m[0].length) : '', at = i + (m?.[0].length ?? 0);
    const last = i + line.length;
    if (name === 'include') {
      const f = /^[<"]([^>"]+)[>"]/.exec(rest);
      if (!f) b.error('Write the file in `<…>` or `"…"`.', i, last);
      else {
        this.includes.add(f[1]);
        this.note(i, last, 'keyword', LIBRARIES[f[1]] ? `Loads the library for ${LIBRARIES[f[1]]}.` : rest[0] === '"' ? `Loads the file ${code(f[1])} of this sketch or of a library.` : `Loads the library file ${code(f[1])}.`, LIBRARIES[f[1]] ? 'verified' : 'structural');
        this.note(at, at + f[0].length, 'path', 'Header file with the names of the library.');
        if (/^;/.test(rest.slice(f[0].length).trim())) b.warn('`#include` has no semicolon at the end.', i, last);
      }
    } else if (name === 'define') {
      const d = /^([A-Za-z_]\w*)(\([^)]*\))?\s*/.exec(rest);
      if (!d) b.error('`#define` needs a name.', i, last);
      else {
        const value = rest.slice(d[0].length);
        this.defines.set(d[1], value);
        this.note(i, last, 'keyword', d[2] ? `Defines the macro ${code(d[1])}: each use is replaced with ${code(value)} before compiling.` : value ? `Replaces each ${code(d[1])} with ${code(value)} before compiling.` : `Defines the name ${code(d[1])} without a value, for checks such as \`#ifdef\`.`);
        this.note(at, at + d[1].length, 'variable', 'Name of the macro.');
        if (/;$/.test(value) && !d[2]) b.warn(`The semicolon becomes part of the value of ${code(d[1])}. Remove it.`, i, last);
        else if (/^=/.test(value)) b.warn('`#define` has no `=`. It would become part of the value.', i, last);
      }
    } else {
      const TEXT: Record<string, string> = { undef: 'Removes the definition of', ifdef: 'Uses the following code only when this name is defined:', ifndef: 'Uses the following code only when this name is not defined:', if: 'Uses the following code only when this is true:', elif: 'Otherwise, uses the following code when this is true:', else: 'Uses the following code when the condition above was false', endif: 'End of the conditional code', error: 'Stops compiling with the message', warning: 'Shows a warning while compiling:', pragma: 'Instruction for the compiler:', line: 'Sets the line number for messages:' };
      const t = TEXT[name];
      this.note(i, last, t ? 'keyword' : 'unknown', t ? `${t}${rest && name !== 'else' && name !== 'endif' ? ` ${code(rest)}` : ''}.` : 'Unknown instruction for the preprocessor.', t ? 'verified' : 'unknown');
    }
    return end;
  }

  private brackets() {
    const open: number[] = [], PAIR: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
    this.match = this.toks.map(() => -1);
    this.toks.forEach((t, i) => {
      if (t.t !== 'op') return;
      if ('([{'.includes(t.v)) open.push(i);
      else if (PAIR[t.v]) {
        const o = open[open.length - 1];
        if (o !== undefined && this.toks[o].v === PAIR[t.v]) { open.pop(); this.match[o] = i; this.match[i] = o; } else if (t.v === '}' && open.some(k => this.toks[k].v === '{')) {
          while (this.toks[open[open.length - 1]].v !== '{') { const k = open.pop()!; this.unclosed(k); }
          const k = open.pop()!; this.match[k] = i; this.match[i] = k;
        } else this.b.error(`\`${t.v}\` closes nothing here.`, t.s, t.e);
      }
    });
    open.slice(0, 20).forEach(k => this.unclosed(k));
  }
  private unclosed(k: number) { this.broken = true; const t = this.toks[k], close = { '(': ')', '[': ']', '{': '}' }[t.v]; this.b.error(`This \`${t.v}\` is not closed. A \`${close}\` is missing.`, t.s, t.e); }
  /** Next word on the same level. */
  private next(i: number) { return this.match[i] > i ? this.match[i] + 1 : i + 1; }

  // ------------------------------------------------------------ names

  /** Reads a type at i. Gives the index after it, or -1. */
  private typeAt(i: number): number {
    let k = i, base = false;
    for (;;) {
      const v = this.v(k);
      if (!this.isId(k)) break;
      if (v in QUALIFIERS || v === 'PROGMEM') { if (v === 'unsigned' || v === 'signed') base = true; k++; } else if (['struct', 'enum', 'class', 'union'].includes(v) && !base) k++;
      else if (isType(v) && (!base || ['int', 'long', 'char', 'short', 'double'].includes(v))) { base = true; k++; } else if (!base && !CONTROL.has(v) && !(v in CONSTANTS)) {
        base = true; k++;
        while (this.v(k) === '::' && this.isId(k + 1) && (this.isId(k + 2) || '<*&'.includes(this.v(k + 2) || ' '))) k += 2;
      } else break;
      if (base && this.v(k) === '<') {
        let d = 0, q = k;
        for (; q < this.toks.length && q < k + 40; q++) { const x = this.v(q); if (x === '<') d++; else if (x === '>') { if (--d === 0) break; } else if (x === '>>') { d -= 2; if (d <= 0) break; } else if (!this.isId(q) && this.toks[q].t !== 'num' && ![',', '::', '*', '&'].includes(x)) return -1; }
        if (d > 0) return -1;
        k = q + 1;
      }
    }
    if (!base) return -1;
    while (['*', '&', '&&', 'const'].includes(this.v(k))) k++;
    return k;
  }
  private typeName(i: number, end: number) {
    const w: string[] = [];
    for (let k = i; k < end; k++) { const v = this.v(k); if (!(v in QUALIFIERS) || v === 'unsigned' || v === 'signed') w.push(v); }
    let t = w.filter(x => x !== 'PROGMEM' && x !== 'struct' && x !== 'enum').join(' ').replace(/ ?(::|<|>|,) ?/g, '$1');
    t = t.replace(/^unsigned$/, 'unsigned int').replace(/\b(long|short) int\b/, '$1').replace(/^signed (?!char)/, '');
    return t;
  }

  private collect() {
    const { toks } = this;
    let depth = 0;
    for (let i = 0; i < toks.length; i++) {
      const v = this.v(i);
      if (v === '{') depth++; else if (v === '}') depth = Math.max(0, depth - 1);
      if (['class', 'struct', 'enum', 'union'].includes(v)) { const k = this.v(i + 1) === 'class' ? i + 2 : i + 1; if (this.isId(k)) this.classes.add(this.v(k)); }
      if (v === 'typedef' || v === 'using') { let e = i; while (e < toks.length && this.v(e) !== ';') e = this.next(e); const n = v === 'using' ? i + 1 : e - 1; if (this.isId(n)) this.classes.add(this.v(n)); }
      if (v === 'attachInterrupt' && this.v(i + 1) === '(') { const a = this.args(i + 1); if (a[1] && a[1][1] - a[1][0] === 1) this.interruptFunctions.add(this.v(a[1][0])); }
      const before = this.v(i - 1);
      if (!this.isId(i) || (i > 0 && !['', ';', '{', '}', '(', ',', ':', ')', '>'].includes(before))) continue;
      const end = this.typeAt(i);
      if (end < 0 || !this.isId(end) || CONTROL.has(this.v(end)) || CONTROL.has(v)) {
        // A constructor, or a function without a type.
        if (this.v(i + 1) === '(' && this.match[i + 1] > 0 && this.v(this.match[i + 1] + 1) === '{' && !CONTROL.has(v) && before !== ',' && !(before === ':' && this.v(i - 2) === ')')) this.functions.set(v, [this.match[i + 1] + 1, this.match[this.match[i + 1] + 1]]);
        continue;
      }
      let n = end;
      while (this.v(n + 1) === '::' && this.isId(n + 2)) n += 2;
      const name = this.v(n), after = this.v(n + 1);
      if (after === '(' && this.isFunction(n + 1)) { const q = this.body(n + 1); if (q > 0 || !this.functions.has(name)) this.functions.set(name, q > 0 ? [q, this.match[q]] : [0, 0]); i = n; continue; }
      if (!['=', ';', ',', '[', '(', '{', ')', ':', 'PROGMEM'].includes(after)) continue;
      const type = this.typeName(i, end);
      let k = n;
      // int a = 1, b, c[3];
      for (;;) {
        const nm = this.v(k);
        this.vars.set(nm, this.vars.has(nm) && this.vars.get(nm) !== type ? '' : type);
        if (depth === 0 && before !== '(' && before !== ',') this.globals.add(nm);
        for (let q = i; q < end; q++) if (this.v(q) === 'volatile') this.volatiles.add(nm);
        if (before === '(' || before === ',') break;
        while (k < toks.length && ![',', ';', ')', '}'].includes(this.v(k))) k = this.next(k);
        if (this.v(k) !== ',') break;
        do k++; while (['*', '&'].includes(this.v(k)));
        if (!this.isId(k)) break;
      }
      i = n;
    }
  }
  /** Whether the bracket at i holds parameters (a function) and not values (an object). */
  private isFunction(i: number) {
    const m = this.match[i];
    if (m < 0) return false;
    if (this.body(i) > 0 || m === i + 1) return true;
    if (this.v(i + 1) === 'void' && m === i + 2) return true;
    const e = this.typeAt(i + 1);
    return e > 0 && (this.isId(e) || (isType(this.v(i + 1)) && [',', ')', '['].includes(this.v(e))) || (this.v(i + 1) in QUALIFIERS));
  }
  /** Index of the `{` of a function whose parameters start at i, or -1. */
  private body(i: number) {
    let k = this.match[i] + 1;
    if (k <= 0) return -1;
    while (['const', 'override', 'final', 'noexcept'].includes(this.v(k))) k++;
    if (this.v(k) === ':') { k++; while (this.isId(k) && '({'.includes(this.v(k + 1) || ' ') && this.match[k + 1] > 0) { k = this.match[k + 1] + 1; if (this.v(k) !== ',') break; k++; } }
    return this.v(k) === '{' && this.match[k] > 0 ? k : -1;
  }

  // ------------------------------------------------------------ statements

  private statements(from: number, to: number, depth: number, top = false) {
    for (let i = from; i < to;) i = Math.max(i + 1, this.statement(i, to, depth, top));
  }

  private statement(i: number, to: number, depth: number, top: boolean): number {
    if (i >= to) return to;
    const v = this.v(i), t = this.toks[i];
    if (depth > DEPTH) { this.note(t.s, this.toks[to - 1].e, 'unknown', 'Nested too deeply to explain.', 'structural'); return to; }
    if (v === ';') return i + 1;
    if (v === '{') { const m = this.match[i]; if (m > 0 && m < to) { this.note(t.s, this.toks[m].e, 'scriptblock', 'Block: these lines belong together.'); this.statements(i + 1, m, depth + 1); return m + 1; } return i + 1; }
    if (v === '}' || v === ')' || v === ']') return i + 1;
    if (this.isId(i)) {
      if (CONTROL.has(v)) { const r = this.control(i, to, depth, top); if (r > 0) return r; }
      const d = this.declaration(i, to, depth, top);
      if (d > 0) return d;
      if (this.v(i + 1) === ':' && this.v(i + 2) !== ':') { this.note(t.s, this.toks[i + 1].e, 'keyword', `Label ${code(v)}: a place for \`goto\`.`); return i + 2; }
    }
    const e = this.end(i, to);
    if (top && !this.broken && !this.inSnippet() && !this.defines.has(v)) this.b.error('This line must be inside a function such as `setup` or `loop`.', ...this.span(i, e));
    this.expression(i, e, depth);
    return this.v(e) === ';' ? e + 1 : e;
  }
  /** Code without any function is a part of a sketch, so loose lines are fine. */
  private inSnippet() { return !this.functions.has('setup') && !this.functions.has('loop'); }

  /** Index of the semicolon that ends the statement at i; reports a missing one. */
  private end(i: number, to: number): number {
    let k = i;
    for (; k < to; ) {
      const v = this.v(k);
      if (v === ';') return k;
      const n = this.next(k);
      if (n < to && v !== '}') {
        const a = this.toks[n - 1], z = this.toks[n];
        const value = a.t !== 'op' ? !(a.t === 'id' && (CONTROL.has(a.v) || isType(a.v) || a.v in QUALIFIERS || this.defines.has(a.v))) : a.v === ')' || a.v === ']' || a.v === '++' || a.v === '--';
        if (value && (z.t === 'id' || z.t === 'num') && !(a.t === 'str') && this.src.slice(a.e, z.s).includes('\n')) { this.missing(a); return n; }
        if (value && z.v === '}' && z.t === 'op') { this.missing(a); return n; }
      }
      k = n;
    }
    if (to > i && k >= to) { const a = this.toks[to - 1]; if (a.t !== 'op' || [')', ']', '++', '--'].includes(a.v)) this.missing(a); }
    return Math.min(k, to);
  }
  private missing(a: Token) { this.b.error('A semicolon `;` is missing at the end of this statement.', Math.max(a.s, a.e - 1), a.e); }

  private condition(o: number, what: string, depth: number) {
    const m = this.match[o];
    if (m < 0) return;
    this.expression(o + 1, m, depth + 1);
    for (let k = o + 1; k < m; k = this.next(k)) if (this.v(k) === '=') this.b.warn(`\`=\` stores a value, so this ${what} is not a comparison. Use \`==\` to compare.`, this.toks[k].s, this.toks[k].e);
    if (m === o + 1) this.b.error('The condition is empty.', this.toks[o].s, this.toks[m].e);
  }

  private control(i: number, to: number, depth: number, top: boolean): number {
    const v = this.v(i), s = this.toks[i].s, o = i + 1, m = this.match[o] ?? -1;
    const whole = (e: number, kind: SyntaxKind, text: string) => this.note(s, this.toks[Math.max(i, Math.min(e, to) - 1)].e, kind, text);
    const empty = (k: number, what: string) => { if (this.v(k) === ';') this.b.warn(`This semicolon ends the \`${what}\`, so the next lines do not belong to it.`, this.toks[k].s, this.toks[k].e); };
    if (v === 'if') {
      if (this.v(o) !== '(' || m < 0 || m >= to) { this.b.error('`if` needs a condition in round brackets.', s, this.toks[i].e); return i + 1; }
      this.condition(o, '`if`', depth); empty(m + 1, 'if');
      const e = this.statement(m + 1, to, depth + 1, false);
      whole(e, 'keyword', `If ${code(this.text(o + 1, m))} is true, runs these lines.`);
      return e;
    }
    if (v === 'else') {
      const e = this.statement(i + 1, to, depth + 1, false);
      whole(e, 'keyword', this.v(i + 1) === 'if' ? 'Otherwise, checks one more condition.' : 'Otherwise, runs these lines.');
      return e;
    }
    if (v === 'while') {
      if (this.v(o) !== '(' || m < 0 || m >= to) { this.b.error('`while` needs a condition in round brackets.', s, this.toks[i].e); return i + 1; }
      this.condition(o, '`while`', depth);
      const c = this.text(o + 1, m), e = this.statement(m + 1, to, depth + 1, false);
      whole(e, 'keyword', this.v(m + 1) === ';' ? `Waits here as long as ${code(c)} is true.` : /^(1|true)$/.test(c) ? 'Repeats these lines without end.' : `Repeats these lines as long as ${code(c)} is true.`);
      return e;
    }
    if (v === 'for') {
      if (this.v(o) !== '(' || m < 0 || m >= to) { this.b.error('`for` needs three parts in round brackets.', s, this.toks[i].e); return i + 1; }
      const cut: number[] = [];
      let colon = -1;
      for (let k = o + 1; k < m; k = this.next(k)) { if (this.v(k) === ';') cut.push(k); else if (this.v(k) === ':' && colon < 0) colon = k; }
      let text = 'Repeats these lines.';
      if (cut.length === 2) {
        const [a, z] = cut;
        if (a > o + 1 && this.declaration(o + 1, a + 1, depth + 1, false) < 0) this.expression(o + 1, a, depth + 1);
        this.expression(a + 1, z, depth + 1); this.expression(z + 1, m, depth + 1);
        text = z === a + 1 ? 'Repeats these lines without end.' : `Repeats these lines as long as ${code(this.text(a + 1, z))} is true. ${a > o + 1 ? `Starts with ${code(this.text(o + 1, a))}` : 'Starts without preparation'}${m > z + 1 ? `; after each round: ${code(this.text(z + 1, m))}` : ''}.`;
      } else if (colon > 0) { this.param(o + 1, colon); this.expression(colon + 1, m, depth + 1); text = `Runs these lines for each element of ${code(this.text(colon + 1, m))}.`; } else {
        this.b.error(cut.length ? 'The three parts of `for` are separated by two semicolons.' : 'The parts of `for` are separated by semicolons, not commas.', this.toks[o].s, this.toks[m].e);
      }
      empty(m + 1, 'for');
      const e = this.statement(m + 1, to, depth + 1, false);
      whole(e, 'keyword', text);
      return e;
    }
    if (v === 'do') {
      let e = this.statement(i + 1, to, depth + 1, false);
      if (this.v(e) === 'while' && this.match[e + 1] > 0 && this.match[e + 1] < to) {
        this.condition(e + 1, '`while`', depth);
        const q = this.match[e + 1], c = this.text(e + 2, q);
        e = q + 1; if (this.v(e) === ';') e++; else this.missing(this.toks[q]);
        whole(e, 'keyword', `Runs these lines once, then repeats them as long as ${code(c)} is true.`);
      } else { this.b.error('`do` needs `while (…);` at the end.', s, this.toks[i].e); whole(e, 'keyword', 'Loop that checks its condition at the end.'); }
      return e;
    }
    if (v === 'switch') {
      const q = m + 1;
      if (this.v(o) !== '(' || m < 0 || this.v(q) !== '{' || this.match[q] < 0 || this.match[q] >= to) { this.b.error('`switch` needs a value in round brackets and a block `{…}`.', s, this.toks[i].e); return i + 1; }
      this.expression(o + 1, m, depth + 1); this.statements(q + 1, this.match[q], depth + 1); this.fallThrough(q);
      whole(this.match[q] + 1, 'keyword', `Jumps to the \`case\` with the value of ${code(this.text(o + 1, m))}.`);
      return this.match[q] + 1;
    }
    if (v === 'case' || v === 'default') {
      let k = i + 1;
      while (k < to && this.v(k) !== ':' && this.v(k) !== ';') k = this.next(k);
      if (this.v(k) !== ':' || k >= to) { this.b.error(`\`${v}\` needs a colon \`:\`.`, s, this.toks[i].e); return i + 1; }
      this.expression(i + 1, k, depth + 1);
      whole(k + 1, 'keyword', v === 'case' ? `Continues here when the value is ${code(this.text(i + 1, k))}.` : 'Continues here when no `case` fits.');
      return k + 1;
    }
    if (v === 'return') {
      const e = this.end(i + 1, to);
      this.expression(i + 1, e, depth + 1);
      whole(e, 'keyword', e > i + 1 ? `Ends the function and gives back ${code(this.text(i + 1, e))}.` : 'Ends the function.');
      return this.v(e) === ';' ? e + 1 : e;
    }
    if (v === 'break' || v === 'continue') {
      whole(i + 1, 'keyword', v === 'break' ? 'Leaves the loop or the `switch`.' : 'Skips the rest of this round and starts the next one.');
      if (this.v(i + 1) !== ';') { this.missing(this.toks[i]); return i + 1; }
      return i + 2;
    }
    if (v === 'goto') { const e = this.end(i, to); whole(e, 'keyword', `Jumps to the label ${code(this.v(i + 1))}.`); return this.v(e) === ';' ? e + 1 : e; }
    if (v === 'public' || v === 'private' || v === 'protected') {
      const e = this.v(i + 1) === ':' ? i + 2 : i + 1;
      whole(e, 'keyword', { public: 'The following parts can be used from everywhere.', private: 'The following parts can only be used inside the class.', protected: 'The following parts can be used in the class and in derived classes.' }[v]);
      return e;
    }
    if (v === 'class' || v === 'struct' || v === 'union' || v === 'enum') {
      let k = i + 1;
      while (k < to && !['{', ';', '=', '('].includes(this.v(k))) k++;
      if (this.v(k) !== '{' || this.match[k] < 0 || this.match[k] >= to) return -1;
      const name = this.v(this.v(i + 1) === 'class' ? i + 2 : i + 1), q = this.match[k];
      if (v === 'enum') this.enumeration(k, q, depth); else this.statements(k + 1, q, depth + 1);
      let e = q + 1;
      while (e < to && this.v(e) !== ';' && !(this.isId(e) && this.src.slice(this.toks[e - 1].e, this.toks[e].s).includes('\n')) && (this.isId(e) || [',', '*', '[', '='].includes(this.v(e)))) { if (this.isId(e)) this.note(this.toks[e].s, this.toks[e].e, 'variable', `Variable of this type: ${code(this.v(e))}.`); e = this.next(e); }
      if (this.v(e) === ';') e++; else this.b.error(`A semicolon \`;\` is missing after the \`}\` of \`${v}\`.`, this.toks[q].s, this.toks[q].e);
      const label = this.isId(i + 1) ? ` ${code(name)}` : '';
      whole(e, 'type', { class: `Class${label}: data and functions that belong together.`, struct: `Structure${label}: several values that belong together.`, union: `Union${label}: its parts share the same memory.`, enum: `List of named numbers${label}.` }[v]);
      return e;
    }
    if (v === 'typedef' || v === 'using') {
      let e = i;
      while (e < to && this.v(e) !== ';') e = this.next(e);
      if (v === 'typedef' && ['struct', 'enum', 'union'].includes(this.v(i + 1))) {
        const k = [i + 2, i + 3].find(q => this.v(q) === '{');
        if (k && this.match[k] > 0) { if (this.v(i + 1) === 'enum') this.enumeration(k, this.match[k], depth); else this.statements(k + 1, this.match[k], depth + 1); }
      }
      whole(e + 1, 'type', v === 'typedef' ? `Gives a type the name ${code(this.v(e - 1))}.` : this.v(i + 1) === 'namespace' ? `Uses the names of ${code(this.v(i + 2))} without a prefix.` : `Gives a type the name ${code(this.v(i + 1))}.`);
      return Math.min(e + 1, to);
    }
    if (v === 'template' && this.v(i + 1) === '<') {
      let k = i + 1, d = 0;
      for (; k < to; k++) { if (this.v(k) === '<') d++; else if (this.v(k) === '>' && --d === 0) break; }
      whole(k + 1, 'keyword', 'Pattern: the next function or class works for several types.');
      return k + 1;
    }
    if (v === 'namespace' && this.v(i + 2) === '{' && this.match[i + 2] > 0) { this.statements(i + 3, this.match[i + 2], depth + 1, top); whole(this.match[i + 2] + 1, 'keyword', `Puts these names into the group ${code(this.v(i + 1))}.`); return this.match[i + 2] + 1; }
    return -1;
  }

  private enumeration(k: number, q: number, depth: number) {
    for (const [a, z] of this.args(k)) {
      if (z <= a) continue;
      this.note(this.toks[a].s, this.toks[a].e, 'variable', `Name for a number${this.v(a + 1) === '=' ? '' : ': one more than the one before; the first is 0'}.`);
      if (z > a + 1) this.expression(a + 2, Math.min(z, q), depth + 1);
    }
  }

  /** Warns when a case without `break` runs into the next one. */
  private fallThrough(q: number) {
    let body = false, last = -1;
    const close = this.match[q];
    for (let k = q + 1; k < close; k = this.next(k)) {
      const v = this.v(k);
      if (v === 'case' || v === 'default') {
        const between = last >= 0 ? this.src.slice(this.toks[k - 1].e, this.toks[k].s) : '';
        if (last >= 0 && body && !/fall/i.test(between)) this.b.warn(`No \`break\` before this line, so the lines above also run into this \`${v}\`.`, this.toks[k].s, this.toks[k].e);
        last = k; body = false;
        while (k < close && this.v(k) !== ':') k = this.next(k);
      } else if (['break', 'return', 'continue', 'goto'].includes(v)) { body = false; while (k < close && this.v(k) !== ';') k = this.next(k); } else if (v === '{') body = !/\b(break|return|continue|goto)\b[^;{}]*;\s*}$/.test(this.src.slice(Math.max(this.toks[k].s, this.toks[this.next(k) - 1].e - 200), this.toks[this.next(k) - 1].e)); else if (v !== ';') body = true;
    }
  }

  private param(a: number, z: number) {
    const e = this.typeAt(a);
    if (e < 0) { this.expression(a, z, 1); return; }
    const type = this.typeName(a, Math.min(e, z));
    this.note(this.toks[a].s, this.toks[Math.min(e, z) - 1].e, 'type', this.typeText(type));
    if (e < z && this.isId(e)) this.note(this.toks[e].s, this.toks[e].e, 'variable', `Parameter ${code(this.v(e))}: a value that the function receives.`);
    if (this.v(e + 1) === '=' && e + 2 < z) this.expression(e + 2, z, 1);
  }
  private typeText(type: string): string {
    const base = type.replace(/[*& ]+$/, '').trim(), ptr = /\*/.test(type) ? 'Pointer to: ' : /&/.test(type) ? 'Reference to: ' : '';
    const t = TYPES[base] ?? (CLASSES[base] && !(base in OBJECTS) ? CLASSES[base].text.replace(/\.$/, '') : undefined);
    if (base === 'char' && ptr === 'Pointer to: ') return 'Type: text (address of its first character).';
    return t ? `Type: ${ptr}${t}.` : `Type ${code(type)}${this.classes.has(base) ? ' of this sketch' : ' from a library'}.`;
  }

  private declaration(i: number, to: number, depth: number, top: boolean): number {
    const s = this.toks[i].s, v = this.v(i);
    if (v === 'ISR' && this.v(i + 1) === '(' && this.v(this.match[i + 1] + 1) === '{') {
      const o = this.match[i + 1] + 1, m = this.match[o];
      if (m > 0 && m < to) { this.note(this.toks[i + 2].s, this.toks[i + 2].e, 'identifier', 'Name of the interrupt in the chip.'); this.statements(o + 1, m, depth + 1); this.interruptBody(o, m, code(this.v(i + 2))); this.note(s, this.toks[m].e, 'keyword', `Runs these lines whenever the interrupt ${code(this.v(i + 2))} of the chip occurs.`); return m + 1; }
    }
    // Constructor or destructor: Name(…) {…}, Name::Name(…) {…}, ~Name() {…}
    let n = i;
    while (this.isId(n) && this.v(n + 1) === '::' && (this.isId(n + 2) || this.v(n + 2) === '~')) n += this.v(n + 2) === '~' ? 3 : 2;
    if (this.v(n + 1) === '(' && !CONTROL.has(this.v(n)) && this.body(n + 1) > 0 && this.match[this.body(n + 1)] < to) return this.fn(i, n, '', depth, to);
    const end = this.typeAt(i);
    if (end < 0 || end >= to) return -1;
    n = end;
    while (this.isId(n) && this.v(n + 1) === '::' && this.isId(n + 2)) n += 2;
    if (!this.isId(n) || CONTROL.has(this.v(n)) && this.v(n) !== 'operator') return -1;
    const after = this.v(n + 1);
    if (after === '(' && this.match[n + 1] > 0 && this.match[n + 1] < to && this.isFunction(n + 1) && (this.body(n + 1) > 0 || top || this.v(n + 2) !== ')')) {
      const type = this.typeName(i, end);
      this.note(this.toks[i].s, this.toks[end - 1].e, 'type', type === 'void' ? 'The function gives back no value.' : `The function gives back: ${this.typeText(type).replace(/^Type:? ?/, '')}`);
      return this.fn(i, n, type, depth, to);
    }
    if (!['=', ';', ',', '[', '(', '{', 'PROGMEM', ':'].includes(after) && !(this.src.slice(this.toks[n].e, this.toks[n + 1]?.s ?? this.src.length).includes('\n') || n + 1 >= to)) return -1;
    return this.variables(i, end, n, to, depth);
  }

  private variables(i: number, end: number, n: number, to: number, depth: number): number {
    const type = this.typeName(i, end), base = type.replace(/[*& ]+$/, ''), quals: string[] = [];
    for (let k = i; k < end; k++) if (QUALIFIERS[this.v(k)]) quals.push(this.v(k) === 'static' && depth === 0 ? 'is only visible in this file' : QUALIFIERS[this.v(k)]);
    this.note(this.toks[i].s, this.toks[end - 1].e, 'type', `${this.typeText(type)}${quals.length ? ` The variable ${quals.join(' and ')}.` : ''}`);
    const stop = this.end(n, to), list: string[] = [];
    let k = n;
    while (k < stop) {
      while (['*', '&'].includes(this.v(k))) k++;
      const name = this.v(k);
      if (!this.isId(k)) { this.expression(k, stop, depth + 1); break; }
      let q = k + 1, array = false;
      while (this.v(q) === '[' && this.match[q] > 0) { array = true; this.expression(q + 1, this.match[q], depth + 1); q = this.match[q] + 1; }
      list.push(name);
      const object = base in CLASSES && !(base in OBJECTS) && base !== 'String';
      this.note(this.toks[k].s, this.toks[k].e, 'variable', object ? `${code(name)}: ${CLASSES[base].text}` : array ? `List (array) ${code(name)}. The first element has the number 0.` : `Variable ${code(name)}.`);
      while (this.v(q) === 'PROGMEM') { this.note(this.toks[q].s, this.toks[q].e, 'keyword', 'Keeps the data in the flash memory, which saves RAM. Read it with `pgm_read_…`.'); q++; }
      let e = q;
      while (e < stop && this.v(e) !== ',') e = this.next(e);
      if (this.v(q) === '=') { this.note(this.toks[q].s, this.toks[q].e, 'operator', 'Start value.'); this.expression(q + 1, e, depth + 1); this.startValue(base, type, name, q + 1, e); } else if (q < e) this.expression(q, e, depth + 1);
      k = e + 1;
    }
    this.note(this.toks[i].s, this.toks[Math.max(n, stop - 1)].e, 'assignment', list.length > 1 ? `Creates the variables ${list.slice(0, 6).map(code).join(', ')}${list.length > 6 ? ' and more' : ''}.` : `Creates ${quals.includes(QUALIFIERS.const) || quals.includes(QUALIFIERS.constexpr) ? 'the constant' : base in CLASSES && base !== 'String' ? 'the object' : 'the variable'} ${code(list[0] ?? '')}.`);
    return this.v(stop) === ';' ? stop + 1 : stop;
  }

  private startValue(base: string, type: string, name: string, a: number, e: number) {
    const at = this.span(a, Math.max(a + 1, e));
    const small = ['int', 'byte', 'short', 'uint8_t', 'int16_t', 'uint16_t', 'unsigned int', 'char', 'word'].includes(base);
    if (small && /^(millis|micros)\s*\(\s*\)/.test(this.text(a, e))) this.b.warn(`${code(this.v(a))} becomes too large for \`${base}\`${base.includes('int') && !/\d/.test(base) ? ' on an Uno' : ''}. Use \`unsigned long\`.`, ...at);
    if (e === a + 1 && this.toks[a]?.t === 'num' && !/[*[]/.test(type)) {
      const raw = this.toks[a].v.replace(/'/g, ''), n = Number(raw.replace(/^(0[xXbB].*?|\d+)[uUlL]+$/, '$1'));
      const MAX: Record<string, number> = { byte: 255, uint8_t: 255, int: 32767, short: 32767, int16_t: 32767, uint16_t: 65535, 'unsigned int': 65535, word: 65535, char: 255, int8_t: 127 };
      if (MAX[base] !== undefined && Number.isInteger(n) && n > MAX[base] && !(base === 'int' && n <= 65535 && /^0[xXbB]/.test(raw))) this.b.warn(`${code(raw)} is too large for \`${base}\`${base === 'int' || base === 'unsigned int' || base === 'word' ? ' on an Uno and other AVR boards' : ''}: the limit is ${MAX[base].toLocaleString('en-US')}.`, ...at);
      if (['int', 'long', 'byte'].includes(base) && !/^0[xX]/.test(raw) && /[.]\d*[1-9]/.test(raw)) this.b.warn(`${code(name)} can only store whole numbers, so ${code(raw)} becomes ${Math.trunc(Number(raw.replace(/[fF]$/, '')))}. Use \`float\`.`, ...at);
    }
  }

  private fn(i: number, n: number, type: string, depth: number, to: number): number {
    const name = this.v(n), o = n + 1, m = this.match[o], q = this.body(o);
    this.note(this.toks[n].s, this.toks[n].e, 'program', name === 'setup' ? 'Runs once after the start or a reset.' : name === 'loop' ? 'Runs again and again after `setup`.' : `Name of the function: ${code(name)}.`);
    const params = this.args(o).filter(([a, z]) => z > a && !(z === a + 1 && this.v(a) === 'void'));
    if (depth <= DEPTH) for (const [a, z] of params) this.param(a, z);
    // Start values of a constructor: Button(int p) : pin(p) {}
    if (q > m + 1) for (let k = m + 1; k < q; k = this.next(k)) {
      const g = this.match[k + 1];
      if (!this.isId(k) || g === undefined || g < 0 || g >= q) continue;
      this.note(this.toks[k].s, this.toks[g].e, 'assignment', `Gives ${code(this.v(k))} the start value ${code(this.text(k + 2, g))}.`);
      this.expression(k + 2, g, depth + 1);
    }
    const isr = this.interruptFunctions.has(name);
    let e = m + 1, text: string;
    if (q > 0 && this.match[q] < to) {
      e = this.match[q] + 1;
      this.statements(q + 1, this.match[q], depth + 1);
      text = name === 'setup' ? 'Function `setup`: runs once after the start or a reset. Prepares pins and connections.' : name === 'loop' ? 'Function `loop`: runs again and again as long as the board has power.' : name === 'serialEvent' ? 'Function `serialEvent`: called after `loop` when serial data has arrived. Not all boards support it.'
        : !type && !params.length && this.classes.has(name) || !type ? `Prepares a new object of the class ${code(name.replace('~', ''))} (constructor).` : isr ? `Function ${code(name)}: runs when the interrupt occurs. Keep it short.` : `Function ${code(name)}${params.length ? ` with ${plural(params.length, 'parameter')}` : ''}. It runs only when it is called.`;
      if (isr) this.interruptBody(q, this.match[q], code(name));
      if (type && type !== 'void' && !/\breturn\b/.test(this.text(q, e))) this.b.warn(`${code(name)} should give back a value, but has no \`return\`.`, this.toks[n].s, this.toks[n].e);
      if ((name === 'setup' || name === 'loop') && (type !== 'void' || params.length)) this.b.warn(`Write \`void ${name}()\`: it takes no values and gives none back.`, this.toks[i].s, this.toks[m].e);
      if (this.v(e) === ';') e++;
    } else if (this.v(e) === '{') {
      e++; text = `Function ${code(name)}. Its end is missing.`;
    } else {
      while (e < to && this.v(e) !== ';' && !(this.toks[e].t === 'id' && this.src.slice(this.toks[e - 1].e, this.toks[e].s).includes('\n'))) e = this.next(e);
      text = `Announces the function ${code(name)}, which is defined elsewhere.`;
      if (this.v(e) === ';') e++; else this.missing(this.toks[e - 1]);
    }
    this.note(this.toks[i].s, this.toks[Math.min(e, to) - 1].e, 'scriptblock', text);
    return e;
  }

  /** Things that do not work, or go wrong, inside an interrupt. */
  private interruptBody(o: number, m: number, name: string) {
    const seen = new Set<string>();
    for (let k = o + 1; k < m; k++) {
      const v = this.v(k), at: [number, number] = [this.toks[k].s, this.toks[k].e];
      if (!this.isId(k) || seen.has(v)) continue;
      if (v === 'delay' && this.v(k + 1) === '(') { seen.add(v); this.b.warn(`\`delay\` does not work in an interrupt (${name}). Set a variable here and do the work in \`loop\`.`, ...at); }
      if (OBJECTS[v] === 'Serial') { seen.add(v); this.b.warn(`The serial port needs interrupts, which are off in ${name}. Set a variable here and print in \`loop\`.`, ...at); }
      if (this.globals.has(v) && !this.volatiles.has(v) && (/^([-+*/%&|^]|<<|>>)?=$/.test(this.v(k + 1)) || ['++', '--'].includes(this.v(k + 1)) || ['++', '--'].includes(this.v(k - 1)))) { seen.add(v); this.b.warn(`${code(v)} changes in the interrupt ${name}. Declare it as \`volatile\`, or the rest of the sketch may not see the new value.`, ...at); }
    }
  }

  // ------------------------------------------------------------ values

  /** Ranges between the commas of the bracket at o. */
  private args(o: number): [number, number][] {
    const m = this.match[o], out: [number, number][] = [];
    if (m < 0 || m === o + 1) return out;
    let from = o + 1;
    for (let k = o + 1; k < m; k = this.next(k)) if (this.v(k) === ',') { out.push([from, k]); from = k + 1; }
    if (from < m || out.length) out.push([from, m]);
    return out;
  }

  private expression(from: number, to: number, depth: number) {
    if (from >= to) return;
    if (depth > DEPTH) { this.note(...this.span(from, to), 'unknown', 'Nested too deeply to explain.', 'structural'); return; }
    this.product(from, to);
    for (let i = from; i < to;) {
      const t = this.toks[i], v = t.v, m = this.match[i];
      if (t.t === 'str') { this.note(t.s, t.e, 'string', v.length === 2 ? 'Empty text.' : /\\[nrt]/.test(v) ? 'Text. `\\n` is a line break, `\\t` a tab.' : 'Text.'); i++; continue; }
      if (t.t === 'chr') { this.note(t.s, t.e, 'string', v === "'\\n'" ? 'The character for a line break.' : 'One character.'); if (v.length > 3 && v[1] !== '\\') this.b.warn('Single quotes are for one character. Use `"…"` for text.', t.s, t.e); i++; continue; }
      if (t.t === 'num') { this.number(t); i++; continue; }
      if (t.t === 'op') {
        if (OPERATORS[v]) this.note(t.s, t.e, 'operator', OPERATORS[v]);
        if ((v === '(' || v === '[' || v === '{') && m > i && m < to) {
          const e = this.typeAt(i + 1);
          if (v === '(' && e === m && (isType(this.v(i + 1)) || this.classes.has(this.v(i + 1)))) this.note(t.s, this.toks[m].e, 'type', `Converts the next value to ${code(this.typeName(i + 1, m))}.`);
          else if (v === '{') { this.note(t.s, this.toks[m].e, 'argument', 'List of values.'); this.expression(i + 1, m, depth + 1); } else this.expression(i + 1, m, depth + 1);
          i = m + 1; continue;
        }
        i++; continue;
      }
      i = this.name(i, to, depth);
    }
  }

  private number(t: Token) {
    const raw = t.v.replace(/'/g, ''), hex = /^0x/i.test(raw), bin = /^0b/i.test(raw);
    if (hex || bin) { const n = parseInt(raw.slice(2), hex ? 16 : 2); this.note(t.s, t.e, 'number', `Number ${Number.isSafeInteger(n) ? n : ''} in ${hex ? 'hexadecimal' : 'binary'} form.`.replace('  ', ' ')); return; }
    if (/^0\d+[uUlL]*$/.test(raw)) { const n = parseInt(raw, 8); this.note(t.s, t.e, 'number', `Octal number, because it starts with 0: ${n}.`); this.b.warn(`A number that starts with 0 is octal: ${code(raw)} means ${Number.isNaN(n) ? 'an error' : n}.`, t.s, t.e); return; }
    this.note(t.s, t.e, 'number', /[uUlL]+$/.test(raw) ? `Number. ${/[lL]/.test(raw) ? '`L` makes it a `long`' : ''}${/[lL]/.test(raw) && /[uU]/.test(raw) ? ' and ' : ''}${/[uU]/.test(raw) ? '`U` means without a sign' : ''}.` : /[.eE]/.test(raw) ? 'Decimal number.' : 'Number.');
  }

  /** 60 * 1000 is calculated with 16 bits on an Uno. */
  private product(from: number, to: number) {
    for (let i = from; i + 2 < to; i = this.next(i)) {
      if (this.v(i + 1) !== '*' || this.toks[i].t !== 'num' || (i > from && this.v(i - 1) === '*')) continue;
      let n = 1, k = i;
      for (;; k += 2) { const t = this.toks[k]; if (k >= to || t.t !== 'num' || !/^\d+$/.test(t.v) || +t.v > 32767) { n = 0; break; } n *= +t.v; if (this.v(k + 1) !== '*' || k + 1 >= to) break; }
      if (n > 32767) this.b.warn(`Boards such as the Uno calculate this with 16 bits, and ${n.toLocaleString('en-US')} is too large. Write \`${this.toks[i].v}UL\` for the first number.`, this.toks[i].s, this.toks[k].e);
    }
  }

  private call(fn: Fn, name: string, i: number, o: number, depth: number, extra = ''): number {
    const m = this.match[o], a = this.args(o), [min, max, text] = fn;
    const s = this.toks[i].s, e = this.toks[m].e, values = a.map(([x, y]) => this.text(x, y));
    const wrong = a.length < min || a.length > max;
    if (wrong) this.b.error(`${code(name)} needs ${min === max ? (min ? plural(min, 'value') : 'no value') : max > 50 ? `at least ${plural(min, 'value')}` : `${min} to ${plural(max, 'value')}`}, but has ${a.length || 'none'}.`, s, e);
    this.note(s, e, 'program', (wrong ? `Calls ${code(name)} with the wrong number of values.` : typeof text === 'string' ? text : text(values)) + extra);
    for (const [x, y] of a) this.expression(x, y, depth + 1);
    if (!wrong) this.checkCall(name, a, values);
    return m + 1;
  }

  private checkCall(name: string, a: [number, number][], v: string[]) {
    const at = (k: number) => this.span(...a[k]);
    if (name === 'analogWrite' && /^\d+$/.test(v[1]) && +v[1] > 255) this.b.warn(`\`analogWrite\` takes 0 to 255, and ${v[1]} is larger. Only \`analogWriteResolution\` changes this.`, ...at(1));
    if (name === 'pinMode' && /^(HIGH|LOW)$/.test(v[1])) this.b.warn(`\`pinMode\` takes \`INPUT\`, \`OUTPUT\` or \`INPUT_PULLUP\`, not ${code(v[1])}.`, ...at(1));
    if (name === 'digitalWrite' && /^(INPUT|OUTPUT|INPUT_PULLUP)$/.test(v[1])) this.b.warn(`\`digitalWrite\` takes \`HIGH\` or \`LOW\`, not ${code(v[1])}.`, ...at(1));
    if (name === 'attachInterrupt') {
      if (/^\d+$/.test(v[0])) this.b.warn(`${v[0]} is an interrupt number here, not a pin. Write \`digitalPinToInterrupt(pin)\`.`, ...at(0));
      if (/\(\s*\)$/.test(v[1])) this.b.error(`Write the name without brackets: ${code(v[1].replace(/\s*\(\s*\)$/, ''))}. With brackets, the function runs now.`, ...at(1));
    }
    if (name === 'delayMicroseconds' && /^\d+$/.test(v[0]) && +v[0] > 16383) this.b.warn('`delayMicroseconds` is only exact up to 16,383 µs. Use `delay` for longer times.', ...at(0));
    if (name === 'delay' && /^\d*\.\d+$/.test(v[0])) this.b.warn('`delay` takes whole milliseconds, so the part after the point is lost.', ...at(0));
  }

  private name(i: number, to: number, depth: number): number {
    const t = this.toks[i], v = t.v, o = i + 1, called = this.v(o) === '(' && this.match[o] > 0 && this.match[o] < to;
    const user = this.functions.has(v) || this.vars.has(v) || this.defines.has(v) || this.classes.has(v);
    // object.method(…)
    if ((this.v(o) === '.' || this.v(o) === '->') && this.isId(i + 2) && this.v(i - 1) !== '.' && this.v(i - 1) !== '->') {
      const cls = this.vars.has(v) ? this.vars.get(v)!.replace(/[*& ]+$/, '') : OBJECTS[this.defines.get(v) ?? v], method = this.v(i + 2), c = i + 3;
      const isCall = this.v(c) === '(' && this.match[c] > 0 && this.match[c] < to;
      const def = cls && Object.hasOwn(CLASSES, cls) ? CLASSES[cls] : undefined;
      if (isCall) {
        const fn = def && Object.hasOwn(def.methods, method) ? def.methods[method] : undefined;
        if (fn) {
          const next = this.call(fn, `${v}.${method}`, i, c, depth);
          this.note(t.s, t.e, 'identifier', this.vars.has(v) ? `Object ${code(v)}: ${def!.text}` : def!.text);
          return next;
        }
        const near = def && Object.keys(def.methods).find(k => k.toLowerCase() === method.toLowerCase());
        if (near) this.b.error(`Write ${code(`${v}.${near}`)}: capital and small letters are different.`, this.toks[i + 2].s, this.toks[i + 2].e);
        const m = this.match[c], own = this.functions.has(method), wrong = !user && LOWER.get(v.toLowerCase());
        if (wrong && wrong !== v && wrong in OBJECTS) this.b.error(`Write ${code(wrong)}: capital and small letters are different.`, t.s, t.e);
        this.note(t.s, this.toks[m].e, 'program', own ? `Calls the function ${code(method)} of ${code(v)}.` : `Calls ${code(method)} of ${code(v)}. This function is not in the Arduino reference that CMDUS knows.`, own ? 'structural' : 'unknown');
        this.note(t.s, t.e, 'identifier', cls ? `Object ${code(v)}.` : `Name ${code(v)}.`, 'structural');
        for (const [x, y] of this.args(c)) this.expression(x, y, depth + 1);
        return m + 1;
      }
      this.note(t.s, this.toks[i + 2].e, 'variable', `The part ${code(method)} of ${code(v)}.`, 'structural');
      return i + 3;
    }
    if (called) {
      if (this.v(i - 1) === '.' || this.v(i - 1) === '->') {
        const fn = Object.hasOwn(CLASSES.String.methods, v) ? CLASSES.String.methods[v] : undefined;
        if (fn && !this.functions.has(v)) return this.call(fn, v, i, o, depth);
        this.note(t.s, this.toks[this.match[o]].e, 'program', `Calls ${code(v)} of the value before the dot.`, this.functions.has(v) ? 'structural' : 'unknown');
        this.expression(o + 1, this.match[o], depth + 1); return this.match[o] + 1;
      }
      if (this.functions.has(v) || (this.defines.has(v) && !(v in FUNCTIONS))) {
        this.note(t.s, this.toks[this.match[o]].e, 'program', this.functions.has(v) ? `Calls the function ${code(v)} of this sketch.` : `Uses the macro ${code(v)}.`);
        for (const [x, y] of this.args(o)) this.expression(x, y, depth + 1);
        return this.match[o] + 1;
      }
      if (Object.hasOwn(FUNCTIONS, v)) {
        if (v === 'sizeof') { const e = this.typeAt(o + 1); if (e === this.match[o] && isType(this.v(o + 1))) { this.note(t.s, this.toks[e].e, 'program', `Size of the type ${code(this.typeName(o + 1, e))} in bytes.`); return e + 1; } }
        return this.call(FUNCTIONS[v], v, i, o, depth);
      }
      if (isType(v) || this.classes.has(v) || (v in CLASSES && !(v in OBJECTS)) || v === 'SPISettings') {
        this.note(t.s, this.toks[this.match[o]].e, 'type', v === 'SPISettings' ? 'Settings for the SPI bus: highest speed in Hz, order of the bits and clock mode.' : v === 'String' ? 'Makes a `String` from this value.' : isType(v) ? `Converts the value to ${code(v)}.` : `Creates an object of the class ${code(v)}.`);
        this.expression(o + 1, this.match[o], depth + 1); return this.match[o] + 1;
      }
      const near = LOWER.get(v.toLowerCase());
      if (near && near !== v && !user) this.b.error(`Write ${code(near)}: capital and small letters are different.`, t.s, t.e);
      if (!this.vars.has(v) && !CONTROL.has(v)) {
        this.note(t.s, this.toks[this.match[o]].e, 'program', near && near !== v ? `Meant is probably ${code(near)}.` : `Calls ${code(v)}. It is neither defined in this code nor in the Arduino reference that CMDUS knows.`, 'unknown');
        for (const [x, y] of this.args(o)) this.expression(x, y, depth + 1);
        return this.match[o] + 1;
      }
    }
    const EXTRA: Record<string, string> = { new: 'Creates an object in the memory. Free it with `delete`.', delete: 'Frees the memory of an object.', static_cast: 'Converts a value to another type.', reinterpret_cast: 'Reads the bytes of a value as another type.', const_cast: 'Removes or adds `const`.', PROGMEM: 'Keeps the data in the flash memory, which saves RAM.' };
    if (this.vars.has(v)) this.note(t.s, t.e, 'variable', `Variable ${code(v)}${this.vars.get(v) ? ` (\`${this.vars.get(v)}\`)` : ''}.`);
    else if (this.functions.has(v)) this.note(t.s, t.e, 'identifier', `The function ${code(v)} of this sketch.`);
    else if (this.defines.has(v)) this.note(t.s, t.e, 'variable', this.defines.get(v) ? `Stands for ${code(this.defines.get(v)!)} (\`#define\`).` : `Name from \`#define\`.`);
    else if (Object.hasOwn(CONSTANTS, v)) this.note(t.s, t.e, 'keyword', CONSTANTS[v]);
    else if (/^A\d{1,2}$/.test(v)) this.note(t.s, t.e, 'keyword', `Analog input ${v.slice(1)}: it can measure a voltage.`);
    else if (Object.hasOwn(EXTRA, v)) this.note(t.s, t.e, 'keyword', EXTRA[v]);
    else if (isType(v) || v in QUALIFIERS) this.note(t.s, t.e, 'type', TYPES[v] ? `Type: ${TYPES[v]}.` : 'Part of a type.');
    else if (Object.hasOwn(OBJECTS, v)) this.note(t.s, t.e, 'identifier', CLASSES[OBJECTS[v]].text);
    else if (/^(NOTE_[A-G]S?\d|KEY_\w+)$/.test(v)) this.note(t.s, t.e, 'keyword', v.startsWith('NOTE') ? 'Frequency of a note, usually from the file `pitches.h`.' : 'Code of a key.', 'structural');
    else if (/^(PORT|DDR|PIN)[A-L]$/.test(v)) this.note(t.s, t.e, 'keyword', `Register of an AVR chip: ${v.startsWith('PORT') ? 'switches the outputs' : v.startsWith('DDR') ? 'sets which pins are outputs' : 'shows the inputs'} of port ${v.slice(-1)}, 8 pins at once.`);
    else if (!CONTROL.has(v)) this.note(t.s, t.e, 'identifier', this.v(i - 1) === '.' || this.v(i - 1) === '->' ? `The part ${code(v)} of the value before.` : `Name ${code(v)}. This code does not define it.`, 'structural');
    return i + 1;
  }

  // ------------------------------------------------------------ the whole sketch

  private whole() {
    const { b, functions: f } = this;
    const at = (n: string): [number, number] => { const i = this.toks.findIndex((t, k) => t.v === n && this.v(k + 1) === '('); return i < 0 ? [0, 1] : [this.toks[i].s, this.toks[i].e]; };
    const has = (n: string) => (f.get(n)?.[0] ?? 0) > 0;
    if (has('setup') && !has('loop')) b.warn('A sketch also needs `void loop() {}`, even when it is empty.', ...at('setup'));
    if (has('loop') && !has('setup')) b.warn('A sketch also needs `void setup() {}`, even when it is empty.', ...at('loop'));
    const seen = new Set<string>();
    this.toks.forEach((t, i) => {
      if (t.t !== 'id' || seen.has(t.v) || !has('setup') || this.functions.has(t.v)) return;
      const object = Object.hasOwn(OBJECTS, t.v) && !this.vars.has(t.v), cls = object ? OBJECTS[t.v] : t.v;
      if (object && this.v(i + 1) === '.') {
        seen.add(t.v);
        const begins = this.toks.some((x, k) => x.v === t.v && this.v(k + 1) === '.' && this.v(k + 2) === 'begin');
        if (cls === 'Serial' && !begins) b.warn(`${code(`${t.v}.begin(9600)`)} is missing in \`setup\`, so nothing is sent.`, t.s, t.e);
      }
      if ((object || (this.isId(i + 1) && Object.hasOwn(CLASSES, t.v))) && Object.hasOwn(HEADERS, cls) && ![...this.includes].some(h => h.endsWith(HEADERS[cls]) || !(h in LIBRARIES))) { seen.add(t.v); b.warn(`${code(`#include <${HEADERS[cls]}>`)} is missing at the top.`, t.s, t.e); }
    });
  }
}
