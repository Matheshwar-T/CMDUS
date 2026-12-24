/**
 * Explainer for Lua 5.1 to 5.5 and LuaJIT: scripts, modules, LÖVE games, Neovim settings, tests and rockspecs.
 * The code is only read, never run. Tokens become a tree with a depth limit, and a second pass explains it.
 */
import { Builder, code, type Out } from './builder';
import { API, ASSERTS, BUSTED, FILE, META, MODULES, ROCKSPEC } from './luaApi';
import { MAX_DEPTH } from './script';
import type { SyntaxKind, SyntaxNode } from './types';

interface At { s: number; e: number }
interface Tok extends At { t: 'name' | 'kw' | 'num' | 'str' | 'op' | 'eof'; v: string; long?: boolean }
interface Id extends At { v: string; attr?: At & { v: string } }
interface Part extends At { name?: string; key?: Expr; args?: Expr[]; method?: string; /** Where the arguments start. */ open?: number }
interface Field extends At { name?: Id; key?: Expr; value: Expr }
interface Fn { params: Id[]; body: Block; end: number }
type Block = Stat[];
type Expr = At & (
  | { k: 'const'; v: string }
  | { k: 'num' | 'bad'; v: string }
  | { k: 'str'; v: string; long: boolean }
  | { k: 'id'; v: string }
  | { k: 'chain'; base: Expr; parts: Part[] }
  | { k: 'table'; fields: Field[] }
  | { k: 'fn'; fn: Fn }
  | { k: 'par'; x: Expr }
  | { k: 'un'; op: Tok; x: Expr }
  | { k: 'bin'; items: Expr[]; ops: Tok[] });
type Stat = At & (
  | { k: 'local'; names: Id[]; values: Expr[]; global?: boolean }
  | { k: 'set'; targets: Expr[]; values: Expr[] }
  | { k: 'def'; where: 'local' | 'global' | ''; path: Id[]; method: boolean; fn: Fn }
  | { k: 'call'; x: Expr }
  | { k: 'if'; clauses: { at: At; cond?: Expr; then?: At; body: Block }[]; end: number }
  | { k: 'while' | 'repeat'; cond: Expr; body: Block; mid: At; end: number }
  | { k: 'for'; names: Id[]; values: Expr[]; numeric: boolean; eq: number; doAt: number; body: Block; end: number }
  | { k: 'do'; body: Block; end: number }
  | { k: 'return'; values: Expr[] }
  | { k: 'break' }
  | { k: 'goto' | 'label'; v: string }
  | { k: 'globals' });

const MAX_PARSE = 110;
const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while']);
const LEVEL: Record<string, number> = { or: 1, and: 2, '<': 3, '>': 3, '<=': 3, '>=': 3, '~=': 3, '==': 3, '|': 4, '~': 5, '&': 6, '<<': 7, '>>': 7, '..': 8, '+': 9, '-': 9, '*': 10, '/': 10, '//': 10, '%': 10, '^': 12 };
const UNARY = 11;
const OPS: Record<string, string> = {
  or: 'The first value if it is neither `false` nor `nil`, otherwise the second. Often used for a default.', and: 'The second value if the first is neither `false` nor `nil`, otherwise the first.',
  '<': 'True if the left value is smaller.', '>': 'True if the left value is larger.', '<=': 'True if the left value is smaller or equal.', '>=': 'True if the left value is larger or equal.', '~=': 'True if the values are different.', '==': 'True if the values are equal. Two tables are equal only if they are the same table.',
  '|': 'Bitwise “or”.', '~': 'Bitwise “exclusive or”.', '&': 'Bitwise “and”.', '<<': 'Moves the bits to the left.', '>>': 'Moves the bits to the right.', '..': 'Joins texts.', '+': 'Adds.', '-': 'Subtracts.', '*': 'Multiplies.', '/': 'Divides. The result can have decimals.', '//': 'Divides and rounds down.', '%': 'Rest of a division.', '^': 'Power.',
};
const PRE: Record<string, string> = { not: 'The opposite: true only for `false` and `nil`.', '-': 'Negative value.', '#': 'Length of a text in bytes, or number of items in a list.', '~': 'Flips all bits.' };
/** Operators of other languages, with the ones of Lua. */
const FOREIGN: Record<string, string> = { '!=': '~=', '&&': 'and', '||': 'or', '!': 'not', '===': '==', '!==': '~=' };

/** `[[`, `[==[`: length of the opening bracket, or 0. */
function long(src: string, i: number): number {
  let j = i + 1;
  while (src[j] === '=') j++;
  return src[i] === '[' && src[j] === '[' ? j - i + 1 : 0;
}

function scan(src: string, b: Builder): { toks: Tok[]; comments: At[] } {
  const toks: Tok[] = [], comments: At[] = [];
  const word = /[A-Za-z_]\w*/y, num = /0[xX][\da-fA-F]*(?:\.[\da-fA-F]*)?(?:[pP][+-]?\d+)?(?:[uU]?[lL][lL])?|(?:\d+(?:\.(?!\.)\d*)?|\.\d+)(?:[eE][+-]?\d+)?(?:[uU]?[lL][lL]|i\b)?/y;
  const op = /===|!==|\.\.\.|\.\.=|\/\/=|\.\.|==|~=|<=|>=|<<|>>|\/\/|::|!=|&&|\|\||\+\+|\+=|-=|\*=|\/=|%=|\^=|[+\-*/%^#&~|<>=(){}[\];:,.!?]/y;
  const at = (r: RegExp, i: number) => { r.lastIndex = i; return r.exec(src)?.[0] ?? ''; };
  const closing = (i: number, n: number) => { const e = src.indexOf(`]${'='.repeat(n - 2)}]`, i + n); return e < 0 ? -1 : e + n; };
  let i = 0;
  if (src.startsWith('#')) { i = b.lineEnd(0); comments.push({ s: 0, e: i }); }
  while (i < src.length) {
    const c = src[i], s = i;
    if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith('--', i)) {
      const n = long(src, i + 2);
      if (n) { const e = closing(i + 2, n); if (e < 0) b.error('This comment is never closed.', i, i + 2 + n); i = e < 0 ? src.length : e; } else i = b.lineEnd(i);
      comments.push({ s, e: i });
      continue;
    }
    const n = long(src, i);
    if (n) {
      const e = closing(i, n);
      if (e < 0) b.error(`This text is never closed with ${code(`]${'='.repeat(n - 2)}]`)}.`, i, i + n);
      i = e < 0 ? src.length : e;
      toks.push({ t: 'str', v: src.slice(s + n, e < 0 ? i : i - n).replace(/^\r?\n/, ''), long: true, s, e: i });
      continue;
    }
    if (c === '"' || c === "'") {
      let v = '';
      i++;
      for (;;) {
        const d = src[i];
        if (d === undefined || d === '\n') { b.error(`This text is never closed with ${code(c)}.`, s, s + 1); break; }
        i++;
        if (d === c) break;
        if (d !== '\\') { v += d; continue; }
        const x = src[i] ?? '';
        if (x === 'z') { i++; while (/\s/.test(src[i] ?? '')) i++; continue; }
        const m = /\d{1,3}|x[\da-fA-F]{2}|u\{[\da-fA-F]+\}|\r?\n|[abfnrtv\\"']/y;
        m.lastIndex = i;
        const g = m.exec(src)?.[0];
        if (!g) { if (x) b.error(`${code(`\\${x}`)} is not valid in a text.${/[dswDSWbB.+*?()[\]]/.test(x) ? ` Lua patterns use ${code(`%${x}`)}.` : ' Write `\\\\` for a backslash.'}`, i - 1, i + 1); continue; }
        v += { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', "'": "'" }[g] ?? '\u0001';
        i += g.length;
      }
      toks.push({ t: 'str', v, s, e: i });
      continue;
    }
    const w = at(word, i);
    if (w) { i += w.length; toks.push({ t: KEYWORDS.has(w) ? 'kw' : 'name', v: w, s, e: i }); continue; }
    const d = /[\d.]/.test(c) ? at(num, i) : '';
    if (d) {
      i += d.length;
      const more = at(word, i);
      if (more || /^0[xX]$/.test(d)) { i += more.length; b.error(`${code(src.slice(s, i))} is not a valid number.`, s, i); } else if (src[i] === '.' && src[i + 1] === '.' && /^\d+$/.test(d)) b.error('Write a space between a number and `..`.', s, i + 2);
      toks.push({ t: 'num', v: d, s, e: i });
      continue;
    }
    const o = at(op, i);
    if (o) {
      i += o.length;
      if (FOREIGN[o]) b.error(`Lua writes ${code(FOREIGN[o])}, not ${code(o)}.`, s, i);
      toks.push({ t: FOREIGN[o] && /^[a-z]/.test(FOREIGN[o]) ? 'kw' : 'op', v: FOREIGN[o] ?? o, s, e: i });
      continue;
    }
    i++;
    b.error(`${code(c)} has no meaning in Lua.`, s, i);
  }
  toks.push({ t: 'eof', v: '', s: src.length, e: src.length });
  return { toks, comments };
}

interface Around { vararg: boolean; loop: boolean; labels: Set<string>; gotos: Tok[] }

class Parser {
  i = 0;
  private depth = 0;
  private stopped = false;
  private around: Around = { vararg: true, loop: false, labels: new Set(), gotos: [] };
  constructor(readonly toks: Tok[], readonly src: string, readonly b: Builder) {}

  get tok() { return this.toks[this.i]; }
  peek(n = 1) { return this.toks[Math.min(this.i + n, this.toks.length - 1)]; }
  is(v: string) { return this.tok.v === v && (this.tok.t === 'op' || this.tok.t === 'kw'); }
  eat(v: string) { if (!this.is(v)) return false; this.i++; return true; }
  /** End of the token before this one. */
  back(s = 0) { return Math.max(s, this.i ? this.toks[this.i - 1].e : 0); }
  show(t = this.tok) { return t.t === 'eof' ? 'the end of the code' : code(this.src.slice(t.s, Math.min(t.e, t.s + 30))); }
  deeper<T>(run: () => T, other: () => T): T {
    if (this.stopped || this.depth >= MAX_PARSE) {
      if (!this.stopped) this.b.error('This code is nested too deeply to be explained.', this.tok.s, this.tok.e);
      this.stopped = true;
      this.i = this.toks.length - 1;
      return other();
    }
    this.depth++;
    try { return run(); } finally { this.depth--; }
  }
  id(what: string): Id | undefined {
    const t = this.tok;
    if (t.t === 'name') { this.i++; return { v: t.v, s: t.s, e: t.e }; }
    if (!this.stopped) this.b.error(t.t === 'kw' ? `${code(t.v)} is a word of Lua and cannot be ${what}.` : `Here ${what} must stand, not ${this.show()}.`, t.s, Math.max(t.e, t.s));
    if (t.t === 'kw' && !/^(do|end|then|in|else|elseif|until)$/.test(t.v)) this.i++;
    return undefined;
  }
  /** Closes a block and points at its start if `end` is missing. */
  close(word: string, open: Tok, what: string): number {
    const t = this.tok;
    if (this.eat(word)) return t.s;
    if (!this.stopped) this.b.error(`${what} needs ${code(word)}.`, open.s, open.e);
    return -1;
  }
  expect(word: string, open: At, message: string): At | undefined {
    const t = this.tok;
    if (this.eat(word)) return { s: t.s, e: t.e };
    if (!this.stopped) this.b.error(message, open.s, open.e);
    return undefined;
  }

  file(): Block {
    const out = this.block();
    while (this.tok.t !== 'eof') {
      const t = this.tok;
      this.b.error(`${code(t.v)} without a partner.${t.v === 'end' ? ' There is one `end` too many.' : ''}`, t.s, t.e);
      this.i++;
      out.push(...this.block());
    }
    this.gotos();
    return out;
  }
  private gotos() { for (const g of this.around.gotos) if (!this.around.labels.has(g.v)) this.b.error(`The label ${code(`::${g.v}::`)} does not exist here.`, g.s, g.e); }

  block(): Block {
    const out: Block = [];
    for (;;) {
      const t = this.tok;
      if (t.t === 'eof' || t.t === 'kw' && /^(end|else|elseif|until)$/.test(t.v)) return out;
      if (this.eat(';')) continue;
      const last = out.at(-1), at = this.i;
      if (last?.k === 'return') this.b.error('Nothing can follow `return` in the same block.', last.s, last.s + 6);
      const st = this.deeper(() => this.stat(), () => undefined);
      if (st) out.push(st);
      if (this.i === at) this.i = Math.min(this.i + 1, this.toks.length - 1);
    }
  }
  private loop(): Block {
    const old = this.around.loop;
    this.around.loop = true;
    const body = this.block();
    this.around.loop = old;
    return body;
  }

  private stat(): Stat | undefined {
    const t = this.tok, s = t.s;
    const done = <T extends object>(x: T) => ({ ...x, s, e: this.back(t.e) });
    if (t.t === 'kw') {
      switch (t.v) {
        case 'local':
          this.i++;
          if (this.is('function')) { this.i++; const n = this.id('the name of the function'); return done({ k: 'def' as const, where: 'local' as const, path: n ? [n] : [], method: false, fn: this.fn(t) }); }
          return done({ k: 'local' as const, ...this.names() });
        case 'function': return this.def(t, '');
        case 'if': return this.cond(t);
        case 'while': {
          this.i++;
          const cond = this.test(), mid = this.expect('do', t, '`while` needs `do` after the condition.') ?? { s: -1, e: -1 }, body = this.loop();
          const end = this.close('end', t, 'This `while`');
          return done({ k: 'while' as const, cond, body, mid, end });
        }
        case 'repeat': {
          this.i++;
          const body = this.loop(), mid = this.expect('until', t, '`repeat` needs `until` with a condition.');
          return done({ k: 'repeat' as const, cond: mid ? this.test() : this.bad(), body, mid: mid ?? { s: -1, e: -1 }, end: -1 });
        }
        case 'for': return this.for(t);
        case 'do': {
          this.i++;
          const body = this.block(), end = this.close('end', t, 'This `do`');
          return done({ k: 'do' as const, body, end });
        }
        case 'return': {
          this.i++;
          const values = this.starts() ? this.list() : [];
          this.eat(';');
          return done({ k: 'return' as const, values });
        }
        case 'break':
          this.i++;
          if (!this.around.loop) this.b.error('`break` works only inside a loop.', s, t.e);
          return done({ k: 'break' as const });
        case 'then': case 'in':
          this.i++;
          this.b.error(`${code(t.v)} does not fit here.`, s, t.e);
          return undefined;
        default:
      }
    }
    if (this.is('::')) {
      this.i++;
      const n = this.id('a label');
      if (n) this.around.labels.add(n.v);
      if (!this.eat('::')) this.b.error('A label is written `::name::`.', s, this.back());
      return done({ k: 'label' as const, v: n?.v ?? '' });
    }
    const next = this.peek();
    if (t.t === 'name' && t.v === 'goto' && next.t === 'name') { this.i += 2; this.around.gotos.push(next); return done({ k: 'goto' as const, v: next.v }); }
    // Lua 5.5: `global x = 1`, `global function f() end`, `global *`
    if (t.t === 'name' && t.v === 'global' && (next.t === 'name' || next.t === 'kw' && next.v === 'function' || next.v === '*' || next.v === '<')) {
      this.i++;
      if (this.is('function')) { this.i++; const n = this.id('the name of the function'); return done({ k: 'def' as const, where: 'global' as const, path: n ? [n] : [], method: false, fn: this.fn(t) }); }
      if (next.v === '<' && this.peek().t === 'name' && this.peek(2).v === '>') { if (this.peek(3).v !== '*') { this.i += 3; return done({ k: 'local' as const, ...this.names(), global: true }); } this.i += 3; }
      if (this.eat('*')) return done({ k: 'globals' as const });
      return done({ k: 'local' as const, ...this.names(), global: true });
    }
    if (t.t === 'op' && (t.v === '//' || t.v === '/') || t.t === 'op' && t.v === '#') {
      this.b.error('A comment starts with `--` in Lua.', s, t.e);
      const e = this.b.lineEnd(s);
      while (this.tok.t !== 'eof' && this.tok.s < e) this.i++;
      return undefined;
    }
    const x = this.expr(0);
    if (x.k === 'bad') { this.i += this.tok.t === 'eof' ? 0 : 1; if (!this.stopped) this.b.error(`${this.show(t)} does not fit here.`, s, t.e); return undefined; }
    if (this.is('=') || this.is(',')) {
      const targets = [x];
      while (this.eat(',')) targets.push(this.expr(0));
      for (const y of targets) if (!(y.k === 'id' || y.k === 'chain' && !y.parts.at(-1)!.args)) this.b.error(y.k === 'chain' ? 'The result of a call cannot get a value. Write `==` to compare.' : 'Only a variable or a field can get a value.', y.s, y.e);
      if (!this.eat('=')) { this.b.error('Here `=` and a value must follow.', s, this.back()); return done({ k: 'set' as const, targets, values: [] }); }
      return done({ k: 'set' as const, targets, values: this.list() });
    }
    const o = this.tok;
    if (o.t === 'op' && (/^(\+|-|\*|\/|\/\/|%|\^|\.\.)=$/.test(o.v) || o.v === '++')) {
      const name = this.src.slice(x.s, x.e).slice(0, 40), sign = o.v.replace(/=$/, '');
      this.b.error(o.v === '++' ? `Lua has no ${code('++')}. Write ${code(`${name} = ${name} + 1`)}.` : `Lua has no ${code(o.v)}. Write ${code(`${name} = ${name} ${sign} …`)}.`, o.s, o.e);
      this.i++;
      return done({ k: 'set' as const, targets: [x], values: o.v === '++' ? [] : this.list() });
    }
    if (x.k === 'id' && x.v === 'continue') this.b.error('Lua has no `continue`. Put `goto continue` here and the label `::continue::` at the end of the loop.', x.s, x.e);
    else if (!(x.k === 'chain' && x.parts.at(-1)!.args) && !this.stopped) this.b.error(x.k === 'id' && (this.tok.t === 'name' || this.tok.t === 'num') ? `${code(x.v)} is not a word of Lua. For a call, put the arguments in parentheses.` : 'A value alone is not a statement. Call a function or set a variable with it.', x.s, x.e);
    return done({ k: 'call' as const, x });
  }

  private names(): { names: Id[]; values: Expr[] } {
    const names: Id[] = [];
    do {
      const n = this.id('the name of a variable');
      if (!n) break;
      if (this.is('<')) {
        const s = this.tok.s;
        this.i++;
        const a = this.id('`const` or `close`');
        if (a && !/^(const|close)$/.test(a.v)) this.b.error('Only `<const>` and `<close>` can stand here.', a.s, a.e);
        this.eat('>');
        n.attr = { v: a?.v ?? '', s, e: this.back() };
      }
      names.push(n);
    } while (this.eat(','));
    if (this.is(':') && this.peek().t === 'name') { this.b.error('Lua has no types for variables. Only its relatives Luau and Teal have them.', this.tok.s, this.peek().e); this.i += 2; }
    if (this.is('==')) { this.b.error('One `=` sets a value. `==` compares.', this.tok.s, this.tok.e); this.i++; return { names, values: this.list() }; }
    if (this.tok.t === 'op' && /^[+\-*/.]+=$/.test(this.tok.v)) { this.b.error(`A new variable gets its value with ${code('=')}.`, this.tok.s, this.tok.e); this.i++; return { names, values: this.list() }; }
    return { names, values: this.eat('=') ? this.list() : [] };
  }

  private def(t: Tok, where: 'local' | 'global' | ''): Stat {
    this.i++;
    const path: Id[] = [];
    let method = false;
    if (!this.is('(')) {
      let n = this.id('the name of the function');
      while (n) {
        path.push(n);
        if (method) break;
        if (this.eat('.')) n = this.id('a name'); else if (this.eat(':')) { method = true; n = this.id('a name'); } else break;
      }
    } else this.b.error('A function that is a statement needs a name.', t.s, t.e);
    const fn = this.fn(t);
    return { k: 'def', where, path, method, fn, s: t.s, e: this.back(t.e) };
  }

  /** Arguments, body and `end`. */
  private fn(open: Tok): Fn {
    const params: Id[] = [];
    if (this.expect('(', open, 'After `function` and its name the arguments must follow in parentheses.')) {
      while (!this.is(')') && this.tok.t !== 'eof') {
        const t = this.tok;
        if (this.eat('...')) { params.push({ v: '...', s: t.s, e: t.e }); if (this.tok.t === 'name') this.i++; if (!this.is(')')) this.b.error('`...` must be the last argument.', t.s, t.e); } else { const n = this.id('the name of an argument'); if (!n) break; params.push(n); }
        if (this.is('=')) { this.b.error(`Lua has no default values here. Write ${code(`${params.at(-1)!.v} = ${params.at(-1)!.v} or …`)} in the function.`, this.tok.s, this.tok.e); this.i++; this.expr(0); }
        if (!this.eat(',')) break;
      }
      if (!this.eat(')')) this.b.error('The arguments of this function need `)`.', open.s, open.e);
    }
    if (this.is('{')) this.b.error('A function has no braces in Lua. It ends with `end`.', this.tok.s, this.tok.e);
    const old = this.around;
    this.around = { vararg: params.some(p => p.v === '...'), loop: false, labels: new Set(), gotos: [] };
    const body = this.block();
    this.gotos();
    this.around = old;
    return { params, body, end: this.close('end', open, 'This function') };
  }

  /** A condition. Reports `=` instead of `==`. */
  private test(): Expr {
    const x = this.expr(0), t = this.tok;
    if (x.k === 'bad' && !this.stopped) this.b.error(`Here a condition must stand, not ${this.show()}.`, t.s, t.e);
    if (this.is('=')) { this.b.error('One `=` sets a value. Write `==` to compare.', t.s, t.e); this.i++; this.expr(0); }
    return x;
  }

  private cond(t: Tok): Stat {
    const clauses: (Stat & { k: 'if' })['clauses'] = [];
    let at: Tok = t, chained = false;
    this.i++;
    for (;;) {
      const cond = this.test(), then = this.expect('then', at, `${code(at.v)} needs ${code('then')} after the condition.`);
      if (!then) this.eat('do');
      clauses.push({ at, cond, then, body: this.block() });
      if (this.is('elseif')) { at = this.tok; this.i++; continue; }
      if (this.is('else')) {
        at = this.tok;
        this.i++;
        chained = this.is('if') && this.tok.s <= this.b.lineEnd(at.s);
        const from = this.i;
        clauses.push({ at, body: this.block() });
        if (chained && !this.is('end') && this.toks[from]) { this.b.error('`else if` starts a second `if`, which needs its own `end`. Write `elseif`.', at.s, this.toks[from].e); return { k: 'if', clauses, end: -1, s: t.s, e: this.back(t.e) }; }
        if (this.is('else') || this.is('elseif')) { this.b.error('`else` must be the last part of `if`.', at.s, at.e); at = this.tok; this.i++; if (at.v === 'elseif') continue; clauses.push({ at, body: this.block() }); }
      }
      break;
    }
    const end = this.close('end', t, 'This `if`');
    return { k: 'if', clauses, end, s: t.s, e: this.back(t.e) };
  }

  private for(t: Tok): Stat {
    this.i++;
    const names: Id[] = [];
    do { const n = this.id('the name of a variable'); if (!n) break; names.push(n); } while (this.eat(','));
    const eq = this.tok.s, numeric = this.is('=');
    if (!numeric && !this.is('in')) this.b.error('Write `for i = 1, 10 do` to count, or `for key, value in pairs(t) do` for a table.', t.s, t.e); else this.i++;
    const values = this.list();
    if (numeric && names.length && (values.length < 2 || values.length > 3) && !this.stopped) this.b.error(values.length < 2 ? 'Counting needs a start and an end: `for i = 1, 10 do`.' : 'Counting takes only start, end and step.', t.s, this.back());
    const doAt = this.expect('do', t, '`for` needs `do` before its body.')?.s ?? -1, body = this.loop(), end = this.close('end', t, 'This `for`');
    return { k: 'for', names, values, numeric, eq, doAt, body, end, s: t.s, e: this.back(t.e) };
  }

  private starts() { const t = this.tok; return t.t === 'name' || t.t === 'num' || t.t === 'str' || t.t === 'kw' && /^(nil|true|false|not|function)$/.test(t.v) || t.t === 'op' && /^([({#~-]|\.\.\.)$/.test(t.v); }
  private list(): Expr[] {
    const out: Expr[] = [];
    do {
      const t = this.tok, x = this.expr(0);
      if (x.k === 'bad') { if (!this.stopped) this.b.error(`Here a value must stand, not ${this.show(t)}.`, t.s, t.e); break; }
      out.push(x);
    } while (this.eat(','));
    return out;
  }
  private bad(): Expr { return { k: 'bad', v: '', s: this.tok.s, e: this.tok.s }; }

  expr(min: number): Expr { return this.deeper(() => this.binary(min), () => this.bad()); }
  private binary(min: number): Expr {
    const t = this.tok, s = t.s;
    let left: Expr;
    if (this.is('not') || this.is('-') || this.is('#') || this.is('~')) {
      this.i++;
      const x = this.expr(UNARY);
      if (x.k === 'bad') { if (!this.stopped) this.b.error(`After ${code(t.v)} a value must follow.`, s, t.e); return x; }
      left = { k: 'un', op: t, x, s, e: x.e };
    } else left = this.suffixed();
    if (left.k === 'bad') return left;
    for (;;) {
      const lv = this.tok.t === 'op' || this.tok.t === 'kw' ? LEVEL[this.tok.v] ?? 0 : 0;
      if (!lv || lv <= min) return left;
      const items = [left], ops: Tok[] = [];
      while ((this.tok.t === 'op' || this.tok.t === 'kw') && LEVEL[this.tok.v] === lv) {
        const o = this.tok;
        this.i++;
        const x = this.expr(lv === 12 ? UNARY - 1 : lv);
        if (x.k === 'bad') { if (!this.stopped) this.b.error(`After ${code(o.v)} a value must follow.`, o.s, o.e); break; }
        ops.push(o); items.push(x);
      }
      if (!ops.length) return left;
      if (lv === 3 && items.length > 2) {
        if (ops.slice(1).every(o => o.v === '==' || o.v === '~=')) { if (!items.slice(2).every(y => y.k === 'const')) this.b.warn('This compares the result of the first comparison, `true` or `false`, with the next value. To compare all of them, join with `and`.', ops[1].s, ops[1].e); } else this.b.error('Comparisons cannot be chained. Join them with `and`.', ops[1].s, ops[1].e);
      }
      left = { k: 'bin', items, ops, s, e: items.at(-1)!.e };
    }
  }

  private suffixed(): Expr {
    const t = this.tok, s = t.s;
    let base: Expr;
    if (t.t === 'name') { this.i++; base = { k: 'id', v: t.v, s, e: t.e }; } else if (this.is('(')) {
      this.i++;
      const x = this.expr(0);
      if (x.k === 'bad' && !this.stopped) this.b.error('There is nothing in the parentheses.', s, t.e);
      if (!this.eat(')') && !this.stopped) this.b.error('This `(` is never closed.', s, t.e);
      base = { k: 'par', x, s, e: this.back(t.e) };
    } else return this.simple();
    const parts: Part[] = [];
    for (;;) {
      const p = this.tok;
      if (this.is('.')) { this.i++; const n = this.id('the name of a field'); if (!n) break; parts.push({ name: n.v, s: p.s, e: n.e }); } else if (this.is('[')) {
        this.i++;
        const key = this.expr(0);
        if (key.k === 'bad' && !this.stopped) this.b.error('Between `[` and `]` a key must stand.', p.s, p.e);
        if (!this.eat(']') && !this.stopped) this.b.error('This `[` is never closed.', p.s, p.e);
        parts.push({ key, s: p.s, e: this.back() });
      } else if (this.is(':')) {
        this.i++;
        const n = this.id('the name of a method');
        if (!n) break;
        const args = this.args();
        if (!args) { this.b.error(`After ${code(`:${n.v}`)} the arguments must follow. Write a dot for a field.`, p.s, n.e); parts.push({ name: n.v, s: p.s, e: n.e }); break; }
        parts.push({ method: n.v, args, open: n.e, s: p.s, e: this.back() });
      } else { const args = this.args(); if (!args) break; parts.push({ args, open: p.s, s: p.s, e: this.back() }); }
    }
    return parts.length ? { k: 'chain', base, parts, s, e: parts.at(-1)!.e } : base;
  }
  /** `(a, b)`, `"text"` or `{ table }` */
  private args(): Expr[] | undefined {
    const t = this.tok;
    if (t.t === 'str' || this.is('{')) return [this.simple()];
    if (!this.eat('(')) return undefined;
    const out = this.is(')') ? [] : this.list();
    if (!this.eat(')') && !this.stopped) this.b.error('This `(` is never closed.', t.s, t.e);
    return out;
  }

  private simple(): Expr {
    const t = this.tok, { s, e } = t;
    if (t.t === 'num') { this.i++; return { k: 'num', v: t.v, s, e }; }
    if (t.t === 'str') { this.i++; return { k: 'str', v: t.v, long: !!t.long, s, e }; }
    if (t.t === 'kw' && /^(nil|true|false)$/.test(t.v)) { this.i++; return { k: 'const', v: t.v, s, e }; }
    if (this.is('...')) {
      this.i++;
      if (!this.around.vararg) this.b.error('`...` works only in a function that has `...` as its last argument.', s, e);
      return { k: 'const', v: '...', s, e };
    }
    if (this.is('function')) { this.i++; if (this.tok.t === 'name') { this.b.error('A function that is a value has no name.', this.tok.s, this.tok.e); this.i++; } const fn = this.fn(t); return { k: 'fn', fn, s, e: this.back(e) }; }
    if (this.is('{')) return this.deeper(() => this.table(t), () => this.bad());
    return this.bad();
  }

  private table(t: Tok): Expr {
    const fields: Field[] = [];
    this.i++;
    while (!this.is('}')) {
      const f = this.tok, s = f.s;
      if (f.t === 'eof') break;
      if (f.t === 'name' && this.peek().t === 'op' && /^(=|:)$/.test(this.peek().v) && !(this.peek().v === ':' && this.peek(3).v === '(')) {
        if (this.peek().v === ':') this.b.error(`Write ${code('=')} after a name in a table, not a colon.`, this.peek().s, this.peek().e);
        this.i += 2;
        const value = this.expr(0);
        if (value.k === 'bad' && !this.stopped) this.b.error(`${code(f.v)} has no value.`, s, f.e);
        fields.push({ name: { v: f.v, s, e: f.e }, value, s, e: Math.max(this.back(), f.e) });
      } else if (this.is('[')) {
        this.i++;
        const key = this.expr(0);
        if (!this.eat(']') && !this.stopped) this.b.error('This `[` is never closed.', s, f.e);
        if (!this.eat('=') && !this.stopped) this.b.error('After `[key]` in a table, `=` and a value must follow.', s, this.back());
        fields.push({ key, value: this.expr(0), s, e: this.back() });
      } else {
        const value = this.expr(0);
        if (value.k === 'bad') { if (!this.stopped) this.b.error(`${this.show()} does not fit into a table.`, s, f.e); if (f.t === 'kw' && /^(end|then|do|local|return)$/.test(f.v)) break; this.i = Math.min(this.i + 1, this.toks.length - 1); continue; }
        if (value.k === 'str' && (this.is('=') || this.is(':'))) { this.b.error(`A text as key stands in brackets: ${code(`["${value.v}"] =`)}.`, s, this.tok.e); this.i++; fields.push({ key: value, value: this.expr(0), s, e: this.back() }); } else fields.push({ value, s, e: value.e });
      }
      if (!this.eat(',') && !this.eat(';') && !this.is('}') && this.tok.t !== 'eof') {
        if (this.tok.t === 'kw' && /^(end|local|return|then|do)$/.test(this.tok.v)) break;
        if (!this.stopped) this.b.error('A comma is missing between the entries of the table.', Math.max(s, this.back() - 1), this.back());
        if (!this.starts() && !this.is('[')) this.i = Math.min(this.i + 1, this.toks.length - 1);
      }
    }
    if (!this.eat('}') && !this.stopped) this.b.error('This `{` is never closed.', t.s, t.e);
    return { k: 'table', fields, s: t.s, e: this.back(t.e) };
  }
}

/** What is known about a name. */
interface Var { text: string; /** Name in the library that it stands for. */ api?: string; type?: 'string' | 'file' | 'table' | 'list'; fixed?: boolean }
interface Scope { names: Map<string, Var>; up?: Scope }

const own = <T,>(o: Record<string, T>, k: string): T | undefined => (Object.hasOwn(o, k) ? o[k] : undefined);
const s_ = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : one.endsWith('y') ? '' : 's'}`;
const names = (list: Id[]) => list.slice(0, 6).map(p => code(p.v)).join(', ') + (list.length > 6 ? ' and others' : '');

class Explain {
  constructor(readonly src: string, readonly b: Builder, readonly rockspec: boolean) {}
  raw(x: At) { return this.src.slice(x.s, x.e); }
  find(n: string, sc: Scope | undefined): Var | undefined { for (let s = sc; s; s = s.up) { const v = s.names.get(n); if (v) return v; } return undefined; }

  /** `string.format` for a name with fields, also through `local fmt = string.format`. */
  path(base: Expr, parts: Part[], sc: Scope): string | undefined {
    if (base.k !== 'id' || parts.some(p => !p.name)) return undefined;
    const v = this.find(base.v, sc);
    if (v && !v.api) return undefined;
    return [v?.api ?? base.v, ...parts.map(p => p.name)].join('.').replace(/^_G\./, '');
  }
  known(path: string | undefined): [string | null, string] | undefined {
    if (path === undefined) return undefined;
    if (/^assert\../.test(path)) { const w = path.split('.').slice(1).filter(x => x !== 'are' && x !== 'is' && x !== 'has').join('_').replace(/^not_|^no_/, ''), a = own(ASSERTS, w) ?? own(ASSERTS, `is_${w}`) ?? own(ASSERTS, w.replace(/s$/, '')); return a ? ['', `Test of busted${/\.(is_not|are_not|has_no|not)\b/.test(path) ? ', turned around by “not”' : ''}: ${a}.`] : undefined; }
    return own(API, path) ?? own(BUSTED, path);
  }
  /** The type of a value, if the code shows it. */
  typeOf(x: Expr | undefined, sc: Scope): Var['type'] {
    if (!x) return undefined;
    if (x.k === 'par') return this.typeOf(x.x, sc);
    if (x.k === 'str') return 'string';
    if (x.k === 'table') return x.fields.length && x.fields.every(f => !f.name && !f.key) ? 'list' : 'table';
    if (x.k === 'bin') return x.ops[0].v === '..' ? 'string' : undefined;
    if (x.k === 'id') return this.find(x.v, sc)?.type;
    if (x.k === 'chain' && x.parts.at(-1)!.args) {
      const p = this.path(x.base, x.parts.slice(0, -1), sc);
      if (p === 'assert') return this.typeOf(x.parts.at(-1)!.args![0], sc);
      if (p && /^(io\.(open|popen|tmpfile))$/.test(p)) return 'file';
      if (p && /^(tostring|string\.(format|rep|sub|lower|upper|reverse|char|gsub)|table\.concat|os\.(date|tmpname))$/.test(p)) return 'string';
    }
    return undefined;
  }

  id(n: string, sc: Scope): { text: string; sure: boolean } {
    const v = this.find(n, sc);
    if (v) { const k = v.api ? this.known(v.api) : undefined; return { text: k ? `${v.text} ${k[1]}` : v.text, sure: !!k }; }
    const k = this.known(n);
    if (k) return { text: k[1], sure: true };
    if (n === 'self') return { text: 'The object that a method belongs to. It is defined only in functions with a colon in the name.', sure: true };
    return { text: `Global variable ${code(n)}. This code does not define it before.`, sure: false };
  }

  what(x: Expr, sc: Scope): string {
    switch (x.k) {
      case 'par': return this.what(x.x, sc);
      case 'const': return { nil: 'No value.', true: 'Yes.', false: 'No.', '...': 'All further arguments.' }[x.v]!;
      case 'num': return 'Number.';
      case 'str': return x.long ? 'Text in long brackets: line breaks stay, and backslashes have no meaning.' : x.v ? 'Text.' : 'Empty text.';
      case 'id': return this.id(x.v, sc).text;
      case 'table': {
        const items = x.fields.filter(f => !f.name && !f.key).length, keys = x.fields.length - items;
        return !x.fields.length ? 'Empty table.' : !keys ? `List with ${s_(items, 'item')}.` : `Table with ${keys === 1 ? '1 key' : `${keys} keys`}${items ? ` and ${s_(items, 'list item')}` : ''}.`;
      }
      case 'fn': return `Function ${this.takes(x.fn)}.`;
      case 'un': return PRE[x.op.v];
      case 'bin': {
        const o = x.ops[0].v;
        if (x.items.length === 3 && x.ops[0].v === 'and' && x.ops[1].v === 'or') return 'A choice.';
        if (o === 'or' && x.items.length === 2 && x.items[0].k === 'bin' && x.items[0].ops[0].v === 'and') return 'A choice: the value after `and` if the condition is true, otherwise the value after `or`.';
        return x.ops.every(y => y.v === o) ? OPS[o] : 'Result of a calculation.';
      }
      case 'chain': return this.chain(x, sc).text;
      case 'bad': return 'Not valid Lua code.';
    }
  }
  takes(f: Fn) { return f.params.length ? `with the argument${f.params.length > 1 ? 's' : ''} ${names(f.params)}` : 'without arguments'; }

  chain(x: Expr & { k: 'chain' }, sc: Scope): { text: string; sure: boolean } {
    const last = x.parts.at(-1)!, before = x.parts.slice(0, -1);
    if (last.method !== undefined) {
      const m = last.method, t = before.length ? undefined : this.typeOf(x.base, sc), str = own(API, `string.${m}`);
      const io = x.base.k === 'id' && before.length === 1 && /^(stdin|stdout|stderr)$/.test(before[0].name ?? '');
      if ((t === 'file' || io) && own(FILE, m)) return { text: FILE[m], sure: true };
      if (t === 'string' && str) return { text: `${str[1]} The text before the colon is the first argument.`, sure: true };
      const obj = code(this.src.slice(x.s, last.s));
      return { text: `Calls the method ${code(m)} of ${obj}. The function gets ${obj} as its first argument.${str && !t ? ` If it is a text: ${str[1]}` : ''}`, sure: false };
    }
    if (last.args) {
      const p = this.path(x.base, before, sc), k = this.known(p);
      if (p === 'require' && last.args[0]?.k === 'str') { const m = last.args[0].v, d = own(MODULES, m); return { text: d ? `Loads ${d}.` : own(API, m) ? `Loads ${code(m)}. ${API[m][1]}` : `Loads the module ${code(m)}${/^[\w.]+$/.test(m) ? `, e.g. from the file ${code(`${m.replace(/\./g, '/')}.lua`)}` : ''}.`, sure: true }; }
      if (k) return { text: k[1], sure: true };
      const v = x.base.k === 'id' && !before.length ? this.find(x.base.v, sc) : undefined;
      const f = this.src.slice(x.s, last.s).trim();
      return { text: before.at(-1)?.args ? 'Calls the function that the call before returns.' : x.base.k === 'par' && !before.length ? 'Calls the function in the parentheses.' : `Calls the function ${code(f)}${v ? '' : before.length ? '' : ', which this code does not define before'}.`, sure: false };
    }
    const p = this.path(x.base, x.parts, sc), k = this.known(p);
    if (k) return { text: k[1], sure: true };
    if (p && /^vim\.(opt|o|bo|wo|opt_local)\../.test(p)) return { text: `Setting ${code(last.name!)} of Neovim. In Neovim, ${code(`:help '${last.name}'`)} explains it.`, sure: false };
    if (p && /^vim\.fn\../.test(p)) return { text: `Function ${code(last.name!)} of Vim script.`, sure: false };
    if (p && /^package\.loaded\../.test(p)) return { text: `The loaded module ${code(last.name!)}.`, sure: true };
    const obj = code(this.src.slice(x.s, last.s));
    if (last.name !== undefined) return own(META, last.name) ? { text: META[last.name], sure: true } : { text: `Field ${code(last.name)} of ${obj}.`, sure: false };
    const key = last.key!;
    return { text: key.k === 'num' ? `Item ${key.v} of ${obj}.${key.v === '0' ? ' Lists start at 1 in Lua.' : ''}` : key.k === 'str' ? `Field ${code(key.v)} of ${obj}.` : key.k === 'un' && key.op.v === '#' ? `Last item of ${obj}.` : `The value in ${obj} whose key is ${code(this.raw(key))}.`, sure: true };
  }

  put(x: At, kind: SyntaxKind, text: string, up: SyntaxNode | undefined, sure = true) { return this.b.add(kind, x.s, x.e, text, up, sure ? 'verified' : 'structural'); }
  word(s: number, w: string, text: string, up: SyntaxNode | undefined) { if (s >= 0) this.b.add('keyword', s, s + w.length, text, up); }

  emit(x: Expr, up: SyntaxNode | undefined, sc: Scope, depth: number): void {
    if (x.k === 'bad' || depth > MAX_DEPTH) return;
    if (x.k === 'par') { this.emit(x.x, up, sc, depth); return; }
    const sure = x.k === 'id' ? this.id(x.v, sc).sure : x.k === 'chain' ? this.chain(x, sc).sure : true;
    const kind: Record<Expr['k'], SyntaxKind> = { const: 'keyword', num: 'number', bad: 'unknown', str: 'string', id: 'identifier', chain: x.k === 'chain' && x.parts.at(-1)!.args ? 'substitution' : 'identifier', table: 'scriptblock', fn: 'scriptblock', par: 'clause', un: 'clause', bin: 'clause' };
    const n = this.put(x, kind[x.k], this.what(x, sc), up, sure);
    if (n && !(x.k === 'chain' && this.plain(x))) this.parts(x, n, sc, depth + 1);
  }
  /** Nothing inside needs a node of its own. */
  plain(x: Expr): boolean { return x.k === 'const' || x.k === 'num' || x.k === 'str' || x.k === 'id' || x.k === 'par' && this.plain(x.x) || x.k === 'chain' && this.plain(x.base) && x.parts.every(p => !p.args && (!p.key || p.key.k === 'num' || p.key.k === 'str')) || x.k === 'table' && !x.fields.length; }

  parts(x: Expr, up: SyntaxNode, sc: Scope, depth: number, path = ''): void {
    if (depth > MAX_DEPTH) return;
    switch (x.k) {
      case 'par': this.parts(x.x, up, sc, depth, path); return;
      case 'un':
        this.put(x.op, 'operator', PRE[x.op.v], up);
        this.emit(x.x, up, sc, depth);
        return;
      case 'bin':
        this.check(x);
        x.items.forEach((y, i) => { this.emit(y, up, sc, depth); if (x.ops[i]) this.put(x.ops[i], 'operator', OPS[x.ops[i].v], up); });
        return;
      case 'fn': this.fn(x.fn, up, sc, depth); return;
      case 'table': {
        for (const f of x.fields) {
          if (!f.name && !f.key) { this.emit(f.value, up, sc, depth); continue; }
          const name = f.name?.v ?? (f.key!.k === 'str' ? f.key!.v : undefined), full = path ? `${path}.${name}` : name;
          const doc = name === undefined ? undefined : own(META, name) ?? (this.rockspec && path ? own(ROCKSPEC, full!) : undefined);
          const n = this.put(f, 'assignment', `${doc ?? (name !== undefined ? `Field ${code(name)}.` : `Entry with the key ${code(this.raw(f.key!))}.`)} ${doc && f.value.k === 'str' ? '' : this.what(f.value, sc)}`.trim(), up, !!doc);
          if (!n) continue;
          if (f.key && !this.plain(f.key)) this.emit(f.key, n, sc, depth + 1);
          if (!this.plain(f.value)) this.parts(f.value, n, sc, depth + 1, full);
        }
        const seen = new Set<string>();
        for (const f of x.fields) { const k = f.name?.v ?? (f.key?.k === 'str' ? f.key.v : undefined); if (k === undefined) continue; if (seen.has(k)) this.b.warn(`The key ${code(k)} is in this table twice. The last value counts.`, f.s, f.name?.e ?? f.key!.e); seen.add(k); }
        return;
      }
      case 'chain': this.links(x, up, sc, depth); return;
      default:
    }
  }

  /** The parts of `a.b(c):d(e)`. */
  links(x: Expr & { k: 'chain' }, up: SyntaxNode, sc: Scope, depth: number) {
    const start = x.parts.findIndex(p => p.args || p.key && !this.plain(p.key));
    const head = start < 0 ? x.parts.length : start;
    if (x.base.k === 'par') this.emit(x.base, up, sc, depth);
    else {
      const first = x.parts[start], e = head ? x.parts[head - 1].e : x.base.e;
      const pre: Expr = head ? { ...x, parts: x.parts.slice(0, head), e } : x.base;
      const p = this.path(x.base, x.parts.slice(0, head), sc), k = this.known(p);
      const text = k && first?.args && first.method === undefined ? `Function ${code(p!)}.${k[0] ? ` Use: ${code(`${p}(${k[0]})`)}.` : ''}` : pre.k === 'chain' ? this.chain(pre, sc).text : this.what(pre, sc);
      this.b.add('identifier', x.s, e, text, up, k || pre.k === 'id' && this.id(pre.v, sc).sure ? 'verified' : 'structural');
    }
    x.parts.forEach((p, i) => {
      if (i < head) return;
      if (p.name !== undefined) this.b.add('identifier', p.s, p.e, `Field ${code(p.name)} of the value before.`, up, 'structural');
      if (p.key && p.key.k !== 'bad') this.emit(p.key, up, sc, depth);
      if (!p.args) return;
      const link: Expr & { k: 'chain' } = { ...x, parts: x.parts.slice(0, i + 1), e: p.e };
      if (p.method !== undefined) { const c = this.chain(link, sc); this.b.add('identifier', p.s, p.open!, c.text, up, c.sure ? 'verified' : 'structural'); }
      const f = p.method !== undefined ? `string.${p.method}` : this.path(x.base, x.parts.slice(0, i), sc);
      const n = up.children.length;
      for (const a of p.args) this.emit(a, up, sc, depth);
      this.strings(f, p.args, up.children.slice(n), p.method !== undefined && this.typeOf(x.base, sc) !== 'file' ? 0 : 1);
      if (p.method === undefined) this.call(f, p.args, p);
    });
  }

  /** Explains patterns and format texts in arguments. */
  strings(f: string | undefined, args: Expr[], nodes: SyntaxNode[], at: number) {
    const kind = f === 'string.format' ? 'format' : f && /^string\.(find|match|gmatch|gsub)$/.test(f) ? 'pattern' : f === 'os.date' ? 'date' : undefined;
    if (!kind) return;
    const x = args[kind === 'pattern' ? at : 0];
    if (!x || x.k !== 'str' || x.long || kind === 'format' && at === 0) return;
    if (f === 'string.find' && args[at + 2]?.k === 'const' && (args[at + 2] as { v: string }).v === 'true') return;
    const n = nodes.find(y => y.start === x.s);
    if (!n) return;
    n.explanation = { format: 'Text with places for the other values.', pattern: 'Lua pattern. It is simpler than a regular expression: `%` is the special sign, and there is no `|`.', date: 'Format of the date.' }[kind];
    const list = kind === 'pattern' ? pattern(this.src, x.s + 1, x.e - 1) : places(this.src, x.s + 1, x.e - 1, kind);
    for (const p of list) this.put(p, kind === 'pattern' ? 'glob' : 'placeholder', p.text, n);
    if (kind === 'format') {
      const want = list.filter(p => p.text !== PERCENT).length, open = args.slice(1).some((a, i, l) => i === l.length - 1 && (a.k === 'const' && a.v === '...' || a.k === 'chain' && a.parts.at(-1)!.args));
      if (!open && args.length - 1 < want) this.b.error(`The text has ${s_(want, 'place')} for values, but ${args.length === 1 ? 'no value follows' : `only ${args.length - 1} ${args.length === 2 ? 'follows' : 'follow'}`}.`, x.s, x.e);
    }
  }

  /** Common mistakes in calls. */
  call(f: string | undefined, args: Expr[], p: At) {
    const joined = (x: Expr | undefined) => x?.k === 'bin' && x.ops[0].v === '..' && x.items.some(i => i.k !== 'str');
    if ((f === 'os.execute' || f === 'io.popen') && joined(args[0])) this.b.warn('If a part of this command comes from someone else, they can run any command. Check the values first.', p.s, p.e);
    if (f === 'table.concat' && args[0]?.k === 'str') this.b.error('The first argument of `table.concat` is the list, the second the separator.', args[0].s, args[0].e);
  }

  /** Common mistakes in calculations. */
  check(x: Expr & { k: 'bin' }) {
    x.ops.forEach((o, i) => {
      const l = x.items[i], r = x.items[i + 1];
      const text = [l, r].find(y => y.k === 'str' && !/\d/.test(y.v));
      if (o.v === '+' && text) this.b.error('`+` only adds numbers. Join texts with `..`.', o.s, o.e);
      if ((o.v === '==' || o.v === '~=') && l.k === 'un' && l.op.v === 'not' && !(r.k === 'const' && r.v !== 'nil') && !(r.k === 'un' && r.op.v === 'not')) this.b.warn(`This compares ${code(this.raw(l))} with the right value. Write ${code(o.v === '==' ? '~=' : '==')}, or use parentheses.`, l.s, r.e);
      if ((o.v === '==' || o.v === '~=') && (l.k === 'table' || r.k === 'table')) this.b.warn('A new table is never equal to another one. Compare the contents, or use `next(t) == nil` for an empty table.', l.s, r.e);
      if (o.v === 'or' && i === x.ops.length - 1 && r.k === 'str' && l.k === 'bin' && l.ops[0].v === '==' && l.items[1].k === 'str') this.b.warn('A text is always true, so this condition is always true. Repeat the comparison: `x == "a" or x == "b"`.', r.s, r.e);
    });
  }

  fn(f: Fn, up: SyntaxNode, sc: Scope, depth: number, method = false, doc?: string | null) {
    const inner: Scope = { names: new Map(), up: sc }, given = doc ? doc.split(', ') : [];
    if (method) inner.names.set('self', { text: 'The object that the method was called on.' });
    f.params.forEach((p, i) => {
      const text = p.v === '...' ? 'Any number of further arguments.' : p.v === 'self' ? 'The object that the method was called on.' : p.v === '_' ? 'Argument that is not used.' : given[i] && given[i] !== p.v ? `Argument ${code(p.v)}: ${given[i]}.` : `Argument ${code(p.v)} of the function.`;
      this.put(p, 'variable', text, up, p.v === '...' || p.v === 'self');
      if (p.v !== '...') inner.names.set(p.v, { text });
    });
    this.block(f.body, up, inner, depth);
    this.word(f.end, 'end', 'End of the function.', up);
  }

  block(list: Block, up: SyntaxNode | undefined, sc: Scope, depth: number) { for (const x of list) this.stat(x, up, sc, depth); }
  inner(list: Block, up: SyntaxNode | undefined, sc: Scope, depth: number) { this.block(list, up, { names: new Map(), up: sc }, depth); }

  variable(n: string, x: Expr | undefined, sc: Scope, where: string, fixed = false): Var {
    const v: Var = { text: `${where} variable ${code(n)}.`, type: this.typeOf(x, sc), fixed };
    if (x?.k === 'chain' && !x.parts.some(p => p.args || p.key) || x?.k === 'id') {
      const p = x.k === 'id' ? this.path(x, [], sc) : this.path(x.base, x.parts, sc);
      if (p && this.known(p)) { v.api = p; v.text = `Short name for ${code(p)}.`; }
    }
    if (x?.k === 'chain' && x.parts.length === 1 && this.path(x.base, [], sc) === 'require' && x.parts[0].args?.[0]?.k === 'str') {
      const m = x.parts[0].args[0].v;
      if (own(API, m)) v.api = m;
      v.text = `The module ${code(m)}${own(MODULES, m) ? `: ${MODULES[m]}` : ''}.`;
    }
    if (x?.k === 'fn') v.text = `${where} function ${code(n)}.`;
    return v;
  }

  stat(x: Stat, up: SyntaxNode | undefined, sc: Scope, depth: number): void {
    if (depth > MAX_DEPTH) return;
    const d = depth + 1;
    switch (x.k) {
      case 'local': {
        const where = x.global ? 'Global' : 'Local', one = x.names.length === 1 ? x.names[0] : undefined, v = x.values[0];
        const attr = one?.attr ? (one.attr.v === 'const' ? ' It cannot be changed.' : one.attr.v === 'close' ? ' It is closed when the block ends.' : '') : '';
        const head = one ? `${v ? 'Makes' : 'Declares'} the ${where.toLowerCase()} variable ${code(one.v)}.${attr}` : `Makes the ${where.toLowerCase()} variables ${names(x.names)}.`;
        const n = this.put(x, 'assignment', `${head} ${!v ? (x.global ? '' : 'Its value is `nil` for now.') : x.values.length === 1 && one ? this.what(v, sc) : x.values.length === 1 && !one ? `One call or value fills them. ${this.what(v, sc)}` : ''}`.trim(), up, true);
        // The names are known only after the statement: `local x = x`.
        const vars = x.names.map((m, i) => this.variable(m.v, x.values[i], sc, where, m.attr?.v === 'const' || m.attr?.v === 'close'));
        if (n) for (const y of x.values) if (x.values.length > 1 || !one) this.emit(y, n, sc, d); else if (!this.plain(y)) this.parts(y, n, sc, d);
        x.names.forEach((m, i) => { if (!x.global || v || !this.known(m.v)) sc.names.set(m.v, vars[i]); });
        return;
      }
      case 'set': {
        const t = x.targets[0], v = x.values[0], one = x.targets.length === 1;
        for (const y of x.targets) {
          const old = y.k === 'id' ? this.find(y.v, sc) : undefined;
          if (old?.fixed) this.b.error(`${code((y as { v: string }).v)} was made with ${code('<const>')} or ${code('<close>')} and cannot be changed.`, y.s, y.e);
        }
        const p = t.k === 'id' ? this.path(t, [], sc) : t.k === 'chain' ? this.path(t.base, t.parts, sc) : undefined, k = this.known(p), rock = this.rockspec && !up && t.k === 'id' ? own(ROCKSPEC, t.v) : undefined;
        const last = t.k === 'chain' ? t.parts.at(-1)! : undefined, meta = last?.name ? own(META, last.name) : undefined, label = code(this.raw(t));
        const appends = last?.key?.k === 'bin' && last.key.ops[0].v === '+' && last.key.items[0].k === 'un' && last.key.items[0].op.v === '#';
        const head = !one ? `Sets ${x.targets.slice(0, 6).map(y => code(this.raw(y))).join(', ')} at the same time.`
          : rock ?? (v?.k === 'const' && v.v === 'nil' ? (t.k === 'id' ? `Clears ${label}.` : `Removes ${label} from its table.`)
            : appends ? `Adds a value at the end of ${code(this.src.slice(t.s, last!.s))}.` : meta ? `${label}: ${meta}` : k && p!.includes('.') ? `${label}: ${k[1]}`
              : t.k === 'id' && !this.find(t.v, sc) ? `Sets the global variable ${label}. Without \`local\`, all code can see it.` : t.k === 'id' ? `Changes ${label}.` : t.k === 'chain' && p?.startsWith('vim.') ? this.chain(t, sc).text : `Sets ${label}.`);
        const n = this.put(x, 'assignment', `${head} ${one && v && !(v.k === 'const' && v.v === 'nil') && !(rock && v.k === 'str') ? this.what(v, sc) : ''}`.trim(), up, true);
        if (n) {
          if (one) { if (t.k === 'chain' && !this.plain(t)) this.parts(t, n, sc, d); if (v && !this.plain(v)) { if (v.k === 'fn') this.fn(v.fn, n, sc, d, false, k?.[0]); else this.parts(v, n, sc, d, rock && t.k === 'id' ? t.v : ''); } } else {
            for (const y of x.targets) this.emit(y, n, sc, d);
            for (const y of x.values) this.emit(y, n, sc, d);
          }
        }
        x.targets.forEach((y, i) => { if (y.k !== 'id') return; const old = this.find(y.v, sc); if (!old) root(sc).names.set(y.v, this.variable(y.v, x.values[i], sc, 'Global')); else if (!old.api) old.type = this.typeOf(x.values[i], sc); });
        return;
      }
      case 'def': {
        const label = x.path.map(p => p.v).join('.').replace(/\.(\w+)$/, x.method ? ':$1' : '.$1'), first = x.path[0], last = x.path.at(-1);
        const p = first ? this.path({ k: 'id', v: first.v, s: first.s, e: first.e }, x.path.slice(1).map(y => ({ name: y.v, s: y.s, e: y.e })), sc) : undefined, k = x.where ? undefined : this.known(p), meta = last && x.path.length > 1 ? own(META, last.v) : undefined;
        if (first && x.path.length === 1) (x.where === 'local' ? sc : root(sc)).names.set(first.v, { text: `${x.where === 'local' ? 'Local function' : 'Function'} ${code(first.v)}.` });
        const n = this.put(x, 'assignment', `${k && p!.includes('.') ? k[1] : meta ?? ''} Defines the ${x.where ? `${x.where} ` : ''}${x.method ? 'method' : 'function'} ${code(label)} ${this.takes(x.fn)}.${x.method ? ' The colon adds the argument `self`.' : ''}`.trim(), up, true);
        if (n) this.fn(x.fn, n, sc, d, x.method, k?.[0]);
        return;
      }
      case 'call': this.emit(x.x, up, sc, depth); return;
      case 'if': {
        const n = this.put(x, 'clause', x.clauses.length === 1 ? 'Runs the code only if the condition is true.' : x.clauses.length === 2 && !x.clauses[1].cond ? 'Runs the first part if the condition is true, otherwise the second.' : 'Runs the first part whose condition is true.', up);
        if (!n) return;
        for (const c of x.clauses) {
          const w = this.raw(c.at);
          this.word(c.at.s, w, w === 'if' ? 'Checks a condition. Only `false` and `nil` count as false; `0` and empty text are true.' : w === 'elseif' ? 'Next condition, if the ones before were false.' : 'Runs if no condition was true.', n);
          if (c.cond) this.emit(c.cond, n, sc, d);
          if (c.then) this.word(c.then.s, 'then', 'Start of the code for this condition.', n);
          this.inner(c.body, n, sc, d);
        }
        this.word(x.end, 'end', 'End of the `if`.', n);
        return;
      }
      case 'while': {
        const n = this.put(x, 'clause', 'Repeats the code as long as the condition is true.', up);
        if (!n) return;
        this.word(x.s, 'while', 'Checks the condition before each round.', n);
        this.emit(x.cond, n, sc, d);
        this.word(x.mid.s, 'do', 'Start of the loop.', n);
        this.inner(x.body, n, sc, d);
        this.word(x.end, 'end', 'End of the loop.', n);
        return;
      }
      case 'repeat': {
        const n = this.put(x, 'clause', 'Repeats the code until the condition is true. It runs at least once.', up);
        if (!n) return;
        const inner: Scope = { names: new Map(), up: sc };
        this.word(x.s, 'repeat', 'Start of the loop.', n);
        this.block(x.body, n, inner, d);
        this.word(x.mid.s, 'until', 'Ends the loop when this condition is true.', n);
        this.emit(x.cond, n, inner, d);
        return;
      }
      case 'for': {
        const inner: Scope = { names: new Map(), up: sc }, v = x.values, f = v[0]?.k === 'chain' && v[0].parts.at(-1)!.args ? this.path(v[0].base, v[0].parts.slice(0, -1), sc) : undefined;
        const name = x.names[0] ? code(x.names[0].v) : 'a variable', step = v[2];
        let text: string;
        if (x.numeric) {
          text = `Counts ${name} from ${v[0] ? code(this.raw(v[0])) : '?'} to ${v[1] ? code(this.raw(v[1])) : '?'}, both included${step ? `, in steps of ${code(this.raw(step))}` : ''}.`;
          if (step?.k === 'num' && Number(step.v) === 0) this.b.error('A step of 0 never reaches the end.', step.s, step.e);
          const n = (y: Expr | undefined): number => (y?.k === 'num' ? Number(y.v) : y?.k === 'un' && y.op.v === '-' && y.x.k === 'num' ? -Number(y.x.v) : NaN);
          if (!step && n(v[0]) > n(v[1])) this.b.warn('The start is larger than the end, so the loop never runs. Add the step `-1` to count down.', v[0].s, v[1].e);
          if (v.length === 2 && n(v[0]) === 0 && v[1].k === 'un' && v[1].op.v === '#') this.b.warn('Lists start at 1 in Lua, so item 0 is `nil`.', v[0].s, v[0].e);
        } else {
          text = f === 'pairs' ? `Goes through all entries of a table: ${name} is the key${x.names[1] ? `, ${code(x.names[1].v)} the value` : ''}.` : f === 'ipairs' ? `Goes through a list in order: ${name} is the number${x.names[1] ? `, ${code(x.names[1].v)} the item` : ''}.` : f === 'io.lines' ? 'Goes through the lines of a file.' : f === 'string.gmatch' ? 'Goes through all matches of a pattern.' : `Repeats the code for each result of ${v[0] ? code(this.raw(v[0])) : 'the function'}.`;
          const t = v.length === 1 ? this.typeOf(v[0], sc) : undefined;
          if (t === 'table' || t === 'list') this.b.error(`A table alone does not work after \`in\`. Write ${code(`${t === 'list' ? 'ipairs' : 'pairs'}(${this.raw(v[0]).slice(0, 30)})`)}.`, v[0].s, v[0].e);
        }
        const n = this.put(x, 'clause', text, up);
        if (!n) return;
        this.word(x.s, 'for', 'Loop with its own variables.', n);
        x.names.forEach((m, i) => {
          const t = m.v === '_' ? 'Value that is not used.' : x.numeric ? `Counter ${code(m.v)} of the loop.` : f === 'pairs' && i < 2 ? `${i ? 'Value' : 'Key'} of the current entry.` : f === 'ipairs' && i < 2 ? `${i ? 'Current item' : 'Number of the current item'}.` : `Variable ${code(m.v)} of the loop.`;
          this.put(m, 'variable', t, n);
          inner.names.set(m.v, { text: t });
        });
        if (!x.numeric && this.src.startsWith('in', x.eq)) this.word(x.eq, 'in', 'What the loop goes through follows.', n);
        for (const y of v) this.emit(y, n, sc, d);
        this.word(x.doAt, 'do', 'Start of the loop.', n);
        this.block(x.body, n, inner, d);
        this.word(x.end, 'end', 'End of the loop.', n);
        return;
      }
      case 'do': {
        const n = this.put(x, 'clause', 'Block. Local variables in it end with it.', up);
        if (!n) return;
        this.word(x.s, 'do', 'Start of the block.', n);
        this.inner(x.body, n, sc, d);
        this.word(x.end, 'end', 'End of the block.', n);
        return;
      }
      case 'return': {
        const v = x.values[0], module = !up;
        const n = this.put(x, 'clause', !v ? (module ? 'Ends the file.' : 'Ends the function.') : `${module ? 'The result of this file, which `require` gives.' : x.values.length > 1 ? `Ends the function and gives back ${x.values.length} values.` : 'Ends the function and gives back a value.'}${x.values.length === 1 ? ` ${this.what(v, sc)}` : ''}`, up);
        if (n && x.values.length === 1 && !this.plain(v)) this.parts(v, n, sc, d);
        else if (n && x.values.length > 1) for (const y of x.values) this.emit(y, n, sc, d);
        return;
      }
      case 'break': this.put(x, 'keyword', 'Leaves the loop.', up); return;
      case 'goto': this.put(x, 'keyword', x.v === 'continue' ? 'Jumps to the label `::continue::`. At the end of a loop this starts the next round.' : `Jumps to the label ${code(`::${x.v}::`)}.`, up); return;
      case 'label': this.put(x, 'identifier', `Label ${code(x.v)}, a target for \`goto\`.`, up); return;
      case 'globals': this.put(x, 'keyword', 'Allows all global variables (Lua 5.5).', up);
    }
  }
}
function root(sc: Scope): Scope { let s = sc; while (s.up) s = s.up; return s; }

const PERCENT = 'A percent sign.';
/** Letters of `string.format` or `os.date`. */
function places(src: string, s: number, e: number, kind: 'format' | 'date'): (At & { text: string })[] {
  const out: (At & { text: string })[] = [], re = kind === 'format' ? /%([-+ #0]*)(\d*)(?:\.(\d*))?([a-zA-Z%])/g : /%([a-zA-Z%])/g;
  const form: Record<string, string> = { d: 'Whole number', i: 'Whole number', s: 'Text', f: 'Number with decimals', g: 'Number in its shortest form', e: 'Number with exponent', x: 'Whole number as hexadecimal', X: 'Whole number as hexadecimal in capitals', o: 'Whole number as octal', c: 'Character from its code', q: 'Text in quotes that Lua can read again', a: 'Number as hexadecimal with exponent', u: 'Whole number without sign', p: 'Address of a value' };
  const date: Record<string, string> = { Y: 'Year with four digits.', y: 'Year with two digits.', m: 'Month from 01 to 12.', d: 'Day of the month.', H: 'Hour from 00 to 23.', I: 'Hour from 01 to 12.', M: 'Minute.', S: 'Second.', p: 'Morning or afternoon.', A: 'Name of the weekday.', a: 'Short name of the weekday.', B: 'Name of the month.', b: 'Short name of the month.', c: 'Date and time.', x: 'Date.', X: 'Time.', j: 'Day of the year.', Z: 'Time zone.', z: 'Distance to UTC.', w: 'Number of the weekday, Sunday is 0.', F: 'Date as year-month-day.', T: 'Time as hour:minute:second.' };
  const text = src.slice(s, e);
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const c = m.at(-1)!, t = c === '%' ? PERCENT : kind === 'date' ? date[c] : form[c] && `${form[c]}${m[2] ? `, at least ${m[2]} characters wide${m[1].includes('0') ? ' and filled with zeros' : ''}` : ''}${m[3] ? (/[fe]/.test(c) ? `, with ${m[3]} decimals` : c === 's' ? `, at most ${m[3]} characters` : '') : ''}.`;
    if (t) out.push({ s: s + m.index, e: s + m.index + m[0].length, text: t });
  }
  return out;
}
/** The special signs of a Lua pattern. */
function pattern(src: string, s: number, e: number): (At & { text: string })[] {
  const cls: Record<string, string> = { a: 'letter', d: 'digit', s: 'space', w: 'letter or digit', l: 'lower-case letter', u: 'upper-case letter', p: 'punctuation mark', c: 'control character', x: 'hexadecimal digit', g: 'visible character' };
  const many: Record<string, string> = { '+': ', once or more', '*': ', any number of times, as many as possible', '-': ', any number of times, as few as possible', '?': ', once or not at all' };
  const out: (At & { text: string })[] = [], text = src.slice(s, e), re = /%b(..)|%f(?=\[)|%(\d)|%(.)|\[\^?\]?(?:%.|[^\]%])*\]|[().^$]|\\.|[^%[().^$\\]/gs;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let t: string, len = m[0].length;
    const c = m[0];
    if (m[1]) t = `Text from ${code(m[1][0])} to the matching ${code(m[1][1])}.`;
    else if (c === '%f') t = 'Border: the place where the following set starts.';
    else if (m[2]) t = `The same text as part ${m[2]} in parentheses.`;
    else if (c === '^' && m.index === 0) t = 'Start of the text.';
    else if (c === '$' && m.index === text.length - 1) t = 'End of the text.';
    else if (c === '(') t = text[m.index + 1] === ')' ? 'Start of an empty part: it gives the position.' : 'Start of a part that is returned.';
    else if (c === ')') t = 'End of the part.';
    else {
      const l = m[3]?.toLowerCase(), one = c === '.' ? 'Any character' : m[3] ? (l && cls[l] ? (l === m[3] ? `One ${cls[l]}` : `One character that is not a ${cls[l]}`) : `The character ${code(m[3])}`) : c[0] === '[' ? (c[1] === '^' ? 'One character that is not in this set' : 'One character of this set') : '';
      const q = many[text[m.index + len]];
      if (!one && !q) continue;
      if (q) { len++; re.lastIndex = m.index + len; }
      t = `${one || `The character ${code(c)}`}${q ?? ''}.`;
    }
    out.push({ s: s + m.index, e: s + m.index + len, text: t });
  }
  return out;
}

/** Puts each comment below the smallest node that contains it. */
function comments(b: Builder, list: At[], src: string) {
  for (const c of list) {
    let up: SyntaxNode | undefined, level = b.nodes, inside = false;
    for (;;) {
      const n = level.find(x => x.start <= c.s && x.end >= c.e);
      if (!n) break;
      inside = true;
      if (!n.children.length) { up = undefined; break; }
      up = n; level = n.children;
    }
    if (up && !up.children.some(x => x.start < c.e && x.end > c.s) || !inside) {
      const t = src.slice(c.s, c.e);
      b.add('comment', c.s, c.e, t.startsWith('#') ? 'Names the program that runs this script.' : t.startsWith('---') ? 'Comment for documentation. Editors show it as help.' : /^--\s*luacheck:/.test(t) ? 'Comment with settings for luacheck.' : 'Comment. Lua ignores it.', up);
    }
  }
  const sort = (ns: SyntaxNode[]) => { ns.sort((x, y) => x.start - y.start); ns.forEach(n => sort(n.children)); };
  sort(b.nodes);
}

const ROCK = /^(?:rockspec_format|package)\s*=\s*["'][\s\S]*^(?:source|version|dependencies|build)\s*=/m;

export function lua(src: string): Out {
  const b = new Builder(src), { toks, comments: cs } = scan(src, b), body = new Parser(toks, src, b).file();
  new Explain(src, b, ROCK.test(src)).block(body, undefined, { names: new Map() }, 0);
  comments(b, cs, src);
  b.diagnostics.sort((x, y) => x.start - y.start);
  return b;
}

/** Code that only Lua writes like this. */
export function looksLikeLua(src: string): boolean {
  if (/^#!.*\blua(?:jit)?[\d.]*\s*$/m.test(src.slice(0, 200)) && src.startsWith('#!')) return true;
  let i = 0;
  for (;;) {
    while (/\s/.test(src[i] ?? '')) i++;
    if (!src.startsWith('--', i)) break;
    const n = long(src, i + 2), e = n ? src.indexOf(`]${'='.repeat(n - 2)}]`, i) + n : src.indexOf('\n', i);
    if (e <= i) return !!n;
    i = e;
  }
  const t = src.slice(i, i + 20000), ends = /\bend\b[\s;)]*(?:--[^\n]*)?$/.test(t.trimEnd().slice(-300));
  if (/^local\s+function\s+\w+\s*\(/.test(t) || /^local\s+[A-Za-z_]\w*(?:\s*<\w+>)?(?:\s*,\s*[A-Za-z_]\w*(?:\s*<\w+>)?)*\s+=\s/.test(t) || /^local\s+\w+\s*(?:,\s*\w+\s*)+=/.test(t)) return true;
  if (/^local\s+[A-Za-z_]\w*(?:\s*,\s*\w+)*\s*(?:;|\n)/.test(t) && /\blocal\b[\s\S]*\bend\b/.test(t.slice(5))) return true;
  // A function without braces that ends with `end`, or `local x = ` and `end` on lines of their own.
  if (/\bfunction\s*\([\w\s,.]*\)(?!\s*[{:])/.test(t) && (ends || /\bend\s*[,;)}\]]/.test(t) || /^[ \t]*end\b/m.test(t))) return true;
  if (/^[ \t]*local\s+(?:function\s+\w+\s*\(|\w+\s+=\s)/m.test(t) && /^[ \t]*end\b/m.test(t)) return true;
  if (/^function\s+[A-Za-z_][\w.:]*\s*\([\w\s,.]*\)(?!\s*[{:])/.test(t) && (ends || /\n\s*end\b/.test(t))) return true;
  if (/^(?:if|while)\s[^;{]*?\b(?:then|do)\b/.test(t) && /\bend\b/.test(t) && !/\b(?:fi|done)\b|\bEND\s+IF\b/.test(t) && !/^(?:if|while)\s+(?:\[|test\s)/.test(t)) return true;
  if (/^for\s+\w+\s*,\s*\w+\s+in\b[^\n]*\bdo\b/.test(t) || /^for\s+\w+(?:\s*,\s*\w+)*\s+in\s+(?:i?pairs\b|[\w.]+(?::\w+)?\s*\()[^\n]*\bdo\b/.test(t) || /^for\s+\w+\s*=\s*[^\n;]+,[^\n;]+\bdo\b/.test(t)) return true;
  if (/^repeat\s/.test(t) && /\buntil\s/.test(t)) return true;
  if (/^require\s*(?:"[^"\n]*"|'[^'\n]*'|\(\s*(?:"[^"\n]*"|'[^'\n]*')\s*\)\.setup\b)/.test(t)) return true;
  if (/^return\s*\{\s*(?:--|\{|["'][^"']*["']\s*,|-?\d+\s*,|\[["'\w]|\w+\s*=[^=>])/.test(t)) return true;
  if (/^[A-Za-z_][\w.]*\s*=\s*(?:function\s*\([^)]*\)(?!\s*\{)|setmetatable\s*\(|require\s*["'])/.test(t)) return true;
  if (/^vim\.(?:opt|pack|loader|g|o|bo|wo|keymap|api|cmd|fn|lsp)\b/.test(t)) return true;
  if (/^(?:print|assert)\s*\(/.test(t) && /\.\.|#\w|\bnil\b|~=/.test(t) && !/\.\.\./.test(t)) return true;
  if (ROCK.test(t)) return true;
  const m = /^((?:string|table|math|io|os|coroutine|utf8|debug)\.\w+)\s*[("'{]/.exec(t) ?? /^(setmetatable|pcall|xpcall|ipairs|tostring|tonumber|collectgarbage|dofile|loadstring)\s*\(/.exec(t);
  return !!m && Object.hasOwn(API, m[1]);
}
