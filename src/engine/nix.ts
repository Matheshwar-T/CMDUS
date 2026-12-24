/**
 * Explainer for the Nix language: packages, shells, flakes, NixOS and Home Manager modules.
 * The code is only read, never evaluated. A recursive-descent parser with a depth limit makes a tree, and a second pass explains it.
 */
import { Builder, code, type Out } from './builder';
import { ARGS, BUILTINS, GLOBALS, LIB, NAMES, optionText, OPTIONS, PKGS, ROOTS, TYPES, type Kind } from './nixApi';
import { MAX_DEPTH } from './script';
import type { SyntaxNode } from './types';

interface At { s: number; e: number }
interface Name extends At { name?: string; dyn?: Expr }
interface Bind extends At { path: Name[]; value?: Expr; from?: Expr; inherit?: boolean }
interface Formal extends At { name: string; def?: Expr }
interface Op extends At { op: string }
type Expr = At & (
  | { k: 'id'; name: string }
  | { k: 'num' | 'uri' | 'lookup' | 'bad' }
  | { k: 'str'; indented: boolean; parts: Expr[]; raw: string }
  | { k: 'path'; parts: Expr[] }
  | { k: 'list'; items: Expr[] }
  | { k: 'set'; rec: boolean; binds: Bind[] }
  | { k: 'let'; binds: Bind[]; body: Expr; inAt: number }
  | { k: 'with' | 'assert'; head: Expr; body: Expr; semi: number }
  | { k: 'if'; cond: Expr; yes: Expr; no?: Expr; thenAt: number; elseAt: number }
  | { k: 'lam'; arg?: At & { name: string }; formals?: Formal[]; dots: boolean; head: At; body: Expr }
  | { k: 'call'; fn: Expr; args: Expr[] }
  | { k: 'sel'; base: Expr; path: Name[]; or?: Expr; orAt: number }
  | { k: 'has'; base: Expr; path: Name[] }
  | { k: 'un'; op: string; x: Expr }
  | { k: 'bin'; items: Expr[]; ops: Op[] }
  | { k: 'par'; x: Expr });

/** Deeper code is not read. This keeps the parser away from the limit of the stack. */
const MAX_PARSE = 120;
const KEYWORDS = new Set(['assert', 'else', 'if', 'in', 'inherit', 'let', 'rec', 'then', 'with']);
const re = {
  id: /[A-Za-z_][\w'-]*/y,
  num: /(?:\d+\.\d*|\.\d+)(?:[eE][+-]?\d+)?|\d+/y,
  uri: /[A-Za-z][A-Za-z0-9+.-]*:[A-Za-z0-9%/?:@&=+$,\-_.!~*']+/y,
  path: /~?[\w.+-]*(?:\/[\w.+-]+)+\/?|~?[\w.+-]*\/(?=\$\{)/y,
  more: /[\w.+/-]+/y,
  lookup: /<[\w.+-]+(?:\/[\w.+-]+)*>/y,
  /** A name with `=` after it starts the next setting. */
  bind: /(?:[A-Za-z_][\w'-]{0,80}|"[^"\n]{0,80}")(?:\s{0,40}\.\s{0,40}(?:[A-Za-z_][\w'-]{0,80}|"[^"\n]{0,80}")){0,12}\s{0,40}=(?!=)/y,
  op: /->|\|>|<\||\+\+|\/\/|==|!=|<=|>=|&&|\|\||[<>+*\/-]/y,
};
/** How strongly an operator binds. A higher number binds less. */
const LEVEL: Record<string, number> = { '++': 5, '*': 6, '/': 6, '+': 7, '-': 7, '//': 9, '<': 10, '>': 10, '<=': 10, '>=': 10, '==': 11, '!=': 11, '&&': 12, '||': 13, '->': 14, '|>': 15, '<|': 15 };
const OPS: Record<string, string> = {
  '++': 'Joins two lists.', '*': 'Multiplies.', '/': 'Divides. Two whole numbers give a whole number.', '+': 'Adds numbers, or joins texts and paths.', '-': 'Subtracts.',
  '//': 'Merges two sets. If both have a name, the value on the right wins. Sets inside them are replaced, not merged.',
  '<': 'True if the left value is smaller.', '>': 'True if the left value is larger.', '<=': 'True if the left value is smaller or equal.', '>=': 'True if the left value is larger or equal.', '==': 'True if both are equal.', '!=': 'True if they are different.',
  '&&': 'True if both are true.', '||': 'True if at least one is true.', '->': 'If the left side is true, the right side must be true too.', '|>': 'Passes the value on the left to the function on the right (experimental).', '<|': 'Passes the value on the right to the function on the left (experimental).',
};

class Parser {
  i = 0;
  /** Comments by the place where they end. */
  comments = new Map<number, At>();
  private depth = 0;
  private stopped = false;
  constructor(readonly src: string, readonly b: Builder) {}

  skip() {
    const { src } = this;
    for (;;) {
      while (/\s/.test(src[this.i] ?? '')) this.i++;
      const s = this.i;
      if (src[s] === '#') this.i = this.b.lineEnd(s);
      else if (src.startsWith('/*', s)) {
        const e = src.indexOf('*/', s + 2);
        this.i = e < 0 ? src.length : e + 2;
        if (e < 0) this.b.error('This comment has no `*/` at its end.', s, s + 2);
      } else return;
      this.comments.set(this.i, { s, e: this.i });
    }
  }
  match(r: RegExp, at = this.i): string { r.lastIndex = at; return r.exec(this.src)?.[0] ?? ''; }
  is(t: string) { return this.src.startsWith(t, this.i); }
  eat(t: string) { if (!this.is(t)) return false; this.i += t.length; return true; }
  word() { return this.match(re.id); }
  kw(w: string) { if (this.word() !== w) return false; this.i += w.length; return true; }
  /** The end of the last piece of code before this position. */
  back(from: number) {
    let e = this.i;
    for (;;) {
      while (e > from && /\s/.test(this.src[e - 1])) e--;
      const c = this.comments.get(e);
      if (!c || c.s < from) return Math.max(e, from);
      e = c.s;
    }
  }
  bad(s = this.i): Expr { return { k: 'bad', s, e: Math.max(s, this.i) }; }

  expr(): Expr {
    this.skip();
    const s = this.i;
    if (this.stopped || this.depth >= MAX_PARSE) {
      if (!this.stopped) this.b.error('This code is nested too deeply to be explained.', s, Math.min(s + 1, this.src.length));
      this.stopped = true;
      this.i = this.src.length;
      return this.bad(s);
    }
    this.depth++;
    try { return this.inner(s); } finally { this.depth--; }
  }

  private inner(s: number): Expr {
    const w = this.word();
    if (w === 'let') {
      this.i += 3; this.skip();
      if (this.is('{')) { const set = this.simple(); return set ?? this.bad(s); }
      const binds = this.binds(true), inAt = this.i;
      if (!this.kw('in')) { this.b.error('`let` needs `in` and an expression after its names.', s, s + 3); return { k: 'let', binds, body: this.bad(), inAt: -1, s, e: this.back(s) }; }
      const body = this.expr();
      if (body.k === 'bad') this.b.error('After `in` an expression must follow.', inAt, inAt + 2);
      return { k: 'let', binds, body, inAt, s, e: body.e };
    }
    if (w === 'with' || w === 'assert') {
      this.i += w.length;
      const head = this.expr();
      this.skip();
      const semi = this.i;
      if (!this.eat(';')) this.b.error(`Write ${code(';')} after the ${w === 'with' ? 'set of `with`' : 'condition of `assert`'}.`, s, Math.max(head.e, s + w.length));
      const body = this.expr();
      return { k: w, head, body, semi, s, e: Math.max(body.e, head.e) };
    }
    if (w === 'if') {
      this.i += 2;
      const cond = this.expr();
      this.skip();
      if (this.is('=') && !this.is('==')) {
        this.b.error('One `=` sets a value. Write `==` to compare.', this.i, this.i + 1);
        this.i++; this.expr(); this.skip();
      }
      const thenAt = this.i;
      if (!this.kw('then')) this.b.error('`if` needs `then` after the condition.', s, s + 2);
      const yes = this.expr();
      this.skip();
      const elseAt = this.i;
      if (!this.kw('else')) { this.b.error('In Nix, `if` always needs `else`, because it must have a value.', s, s + 2); return { k: 'if', cond, yes, thenAt, elseAt: -1, s, e: yes.e }; }
      const no = this.expr();
      return { k: 'if', cond, yes, no, thenAt, elseAt, s, e: no.e };
    }
    // `x: body`, `x@{ a }: body`, `{ a }@x: body`
    if (w && !KEYWORDS.has(w) && !this.match(re.uri)) {
      const p = this.i;
      this.i += w.length;
      const end = this.i;
      this.skip();
      if (this.is(':')) { this.i++; return this.lambda(s, { name: w, s: p, e: end }, undefined, false); }
      if (this.is('@')) { this.i++; this.skip(); if (this.is('{')) { const f = this.formals(); this.colon(s); return this.lambda(s, { name: w, s: p, e: end }, f.list, f.dots); } }
      this.i = p;
    }
    if (this.is('{') && this.isFormals()) {
      const f = this.formals();
      this.skip();
      let arg: (At & { name: string }) | undefined;
      if (this.eat('@')) { this.skip(); const n = this.word(); arg = { name: n, s: this.i, e: this.i + n.length }; this.i += n.length; }
      this.colon(s);
      return this.lambda(s, arg, f.list, f.dots);
    }
    return this.op(15);
  }

  private colon(s: number) { this.skip(); if (!this.eat(':')) this.b.error('After the arguments of a function `:` must follow.', s, this.back(s)); }
  private lambda(s: number, arg: (At & { name: string }) | undefined, formals: Formal[] | undefined, dots: boolean): Expr {
    const head = { s, e: this.i };
    const body = this.expr();
    if (body.k === 'bad') this.b.error('The function has no body after `:`.', s, head.e);
    return { k: 'lam', arg, formals, dots, head, body, s, e: Math.max(body.e, head.e) };
  }

  /** `{` starts the arguments of a function, not a set. */
  private isFormals() {
    const p = this.i;
    this.i++; this.skip();
    let yes = this.is('...');
    if (this.eat('}')) { this.skip(); yes = this.is(':') || this.is('@'); } else if (!yes) {
      const w = this.word();
      if (w && !KEYWORDS.has(w)) { this.i += w.length; this.skip(); yes = this.is(',') || this.is('?') || this.is('}'); }
    }
    this.i = p;
    return yes;
  }
  private formals() {
    const open = this.i, list: Formal[] = [];
    let dots = false;
    this.i++;
    for (;;) {
      this.skip();
      if (this.eat('}')) break;
      const s = this.i;
      if (s >= this.src.length) { this.b.error('This `{` is never closed.', open, open + 1); break; }
      if (this.eat('...')) { dots = true; this.skip(); if (this.is(',')) this.b.error('`...` must be the last argument.', s, s + 3); this.eat(','); continue; }
      const w = this.word();
      if (!w || KEYWORDS.has(w)) { this.i++; this.b.error('Here the name of an argument must stand.', s, s + 1); continue; }
      this.i += w.length;
      const f: Formal = { name: w, s, e: this.i };
      if (list.some(x => x.name === w)) this.b.error(`The argument ${code(w)} is there twice.`, s, this.i);
      this.skip();
      if (this.eat('?')) { f.def = this.expr(); f.e = Math.max(f.def.e, this.i > f.def.e ? f.def.e : this.i); this.skip(); }
      list.push(f);
      if (!this.eat(',') && !this.is('}') && this.i < this.src.length) {
        const c = this.src[this.i];
        this.b.error(c === ';' ? 'Arguments are separated by commas, not semicolons.' : 'A comma is missing between the arguments.', f.s, f.e);
        if (c === ';') this.i++;
      }
    }
    return { list, dots };
  }

  /** Operators, by strength. A chain of the same strength is one node, so long chains do not nest. */
  private op(max: number): Expr {
    this.skip();
    const s = this.i;
    let left: Expr;
    if (this.is('!') && !this.is('!=')) { this.i++; left = this.unary('!', s, 8); } else if (this.is('-') && !this.is('->')) { this.i++; left = this.unary('-', s, 3); } else left = this.app();
    for (;;) {
      this.skip();
      if (this.is('?') && max >= 4 && left.k !== 'bad') {
        this.i++; this.skip();
        const path = this.attrpath();
        left = { k: 'has', base: left, path, s, e: path.at(-1)?.e ?? this.i };
        continue;
      }
      const o = this.match(re.op), lv = LEVEL[o];
      if (!o || lv > max || left.k === 'bad' && lv) return left;
      const items = [left], ops: Op[] = [];
      for (;;) {
        this.skip();
        const n = this.match(re.op);
        if (!n || LEVEL[n] !== lv) break;
        const at = this.i;
        this.i += n.length;
        ops.push({ op: n, s: at, e: this.i });
        this.skip();
        const w = this.word();
        if (/^(if|let|with|assert)$/.test(w)) this.b.error(`Put ${code(w + ' …')} in parentheses after ${code(n)}.`, this.i, this.i + w.length);
        const right = /^(if|let|with|assert)$/.test(w) ? this.expr() : this.op(lv - 1);
        if (right.k === 'bad') this.b.error(`After ${code(n)} a value must follow.`, at, at + n.length);
        items.push(right);
        if (lv >= 10 && lv <= 11 && items.length > 2) this.b.error('Comparisons cannot be chained. Join them with `&&`.', at, at + n.length);
      }
      left = { k: 'bin', items, ops, s, e: Math.max(items.at(-1)!.e, ops.at(-1)!.e) };
    }
  }
  private unary(op: string, s: number, lv: number): Expr {
    if (this.depth >= MAX_PARSE) return this.expr();
    this.depth++;
    const x = this.op(lv);
    this.depth--;
    if (x.k === 'bad') this.b.error(`After ${code(op)} a value must follow.`, s, s + 1);
    return { k: 'un', op, x, s, e: Math.max(x.e, s + 1) };
  }

  private app(): Expr {
    const s = this.i, fn = this.select();
    if (!fn) return this.bad(s);
    const args: Expr[] = [];
    for (;;) {
      this.skip();
      if (this.i > fn.e && this.match(re.bind)) break;
      const a = this.select();
      if (!a) break;
      args.push(a);
      // `map x: x + 1 list`
      this.skip();
      if (this.is(':') && a.k === 'id') {
        this.b.error('Put a function in parentheses when it is an argument.', a.s, this.i + 1);
        this.i++;
        args[args.length - 1] = this.lambda(a.s, { name: a.name, s: a.s, e: a.e }, undefined, false);
      }
    }
    return args.length ? { k: 'call', fn, args, s, e: args.at(-1)!.e } : fn;
  }

  select(): Expr | undefined {
    const s = this.i, base = this.simple();
    if (!base) return undefined;
    const p = this.i;
    this.skip();
    if (!this.is('.') || /[./\d]/.test(this.src[this.i + 1] ?? '')) { this.i = p; return base; }
    this.i++; this.skip();
    const path = this.attrpath();
    if (!path.length) this.b.error('After the dot a name must follow.', s, this.back(s));
    let e = path.at(-1)?.e ?? this.i;
    const q = this.i;
    this.skip();
    const orAt = this.i;
    if (this.kw('or')) {
      this.skip();
      const or = this.select() ?? this.bad();
      if (or.k === 'bad') this.b.error('After `or` the default must follow.', orAt, orAt + 2);
      e = Math.max(or.e, orAt + 2);
      return { k: 'sel', base, path, or, orAt, s, e };
    }
    this.i = q;
    return { k: 'sel', base, path, orAt: -1, s, e };
  }

  /** `a."b c".${d}` */
  attrpath(): Name[] {
    const out: Name[] = [];
    for (;;) {
      const s = this.i, w = this.word();
      if (w) { this.i += w.length; out.push({ name: w, s, e: this.i }); } else if (this.is('"')) {
        const x = this.string();
        out.push({ s, e: x.e, ...(x.k === 'str' && !x.parts.length ? { name: x.raw } : { dyn: x }) });
      } else if (this.is('${')) out.push({ dyn: this.interpolation(), s, e: this.i });
      else break;
      const p = this.i;
      this.skip();
      if (!this.is('.') || /[./]/.test(this.src[this.i + 1] ?? '')) { this.i = p; break; }
      this.i++; this.skip();
    }
    return out;
  }

  private interpolation(): Expr {
    const s = this.i;
    this.i += 2;
    const x = this.expr();
    this.skip();
    if (x.k === 'bad') this.b.error('Between `${` and `}` an expression must stand.', s, s + 2);
    if (!this.eat('}')) {
      this.b.error('This `${` is never closed with `}`.', s, s + 2);
      const e = this.src.indexOf('}', this.i);
      this.i = e < 0 || e > this.b.lineEnd(s) ? this.b.lineEnd(s) : e + 1;
    }
    return x;
  }

  private string(): Expr {
    const { src } = this, s = this.i, indented = src[s] === "'", q = indented ? "''" : '"', parts: Expr[] = [];
    this.i += q.length;
    let raw = '';
    for (;;) {
      if (this.i >= src.length) { this.b.error(`This text is never closed with ${code(q)}.`, s, s + q.length); break; }
      const c = src[this.i];
      if (indented && this.is("''")) {
        if (this.is("''$") || this.is("'''")) { this.i += 3; continue; }
        if (this.is("''\\")) { this.i += 4; continue; }
        this.i += 2; break;
      }
      if (!indented && c === '\\') { raw += src[this.i + 1] ?? ''; this.i += 2; continue; }
      if (!indented && c === '"') { this.i++; break; }
      if (this.is('$$')) { raw += '$$'; this.i += 2; continue; }
      if (this.is('${')) { const p = this.i, x = this.interpolation(); parts.push({ k: 'par', x, s: p, e: this.i }); continue; }
      raw += c; this.i++;
    }
    this.i = Math.min(this.i, src.length);
    return { k: 'str', indented, parts, raw, s, e: this.i };
  }

  simple(): Expr | undefined {
    const s = this.i, c = this.src[s];
    if (c === undefined) return undefined;
    if (c === '"' || this.is("''")) return this.string();
    if (c === '(') {
      this.i++;
      const x = this.expr();
      this.skip();
      if (x.k === 'bad') this.b.error('There is nothing in the parentheses.', s, s + 1);
      if (!this.eat(')')) {
        this.b.error('This `(` is never closed.', s, s + 1);
        return { k: 'par', x, s, e: Math.max(x.e, s + 1) };
      }
      return { k: 'par', x, s, e: this.i };
    }
    if (c === '[') return this.list();
    if (c === '{') return this.set(s, false);
    if (c === '<') { const m = this.match(re.lookup); if (!m) return undefined; this.i += m.length; return { k: 'lookup', s, e: this.i }; }
    const u = this.match(re.uri);
    if (u) { this.i += u.length; return { k: 'uri', s, e: this.i }; }
    const p = this.match(re.path);
    if (p) {
      this.i += p.length;
      const parts: Expr[] = [];
      while (this.is('${')) { const at = this.i, x = this.interpolation(); parts.push({ k: 'par', x, s: at, e: this.i }); this.i += this.match(re.more).length; }
      return { k: 'path', parts, s, e: this.i };
    }
    const n = this.match(re.num);
    if (n) { this.i += n.length; return { k: 'num', s, e: this.i }; }
    const w = this.word();
    if (w === 'rec') {
      this.i += 3; this.skip();
      if (this.is('{')) return this.set(s, true);
      this.b.error('After `rec` a set in `{ }` must follow.', s, s + 3);
      return this.bad(s);
    }
    if (!w || KEYWORDS.has(w)) return undefined;
    this.i += w.length;
    return { k: 'id', name: w, s, e: this.i };
  }

  private list(): Expr {
    const s = this.i, items: Expr[] = [];
    this.i++;
    let comma = false;
    if (this.depth >= MAX_PARSE) return this.expr();
    this.depth++;
    for (;;) {
      this.skip();
      if (this.eat(']')) break;
      const at = this.i;
      if (at >= this.src.length || /[;})]/.test(this.src[at])) { this.b.error('This `[` is never closed.', s, s + 1); break; }
      if (this.eat(',')) { if (!comma) this.b.error('Items of a list are separated by spaces, not by commas.', at, at + 1); comma = true; continue; }
      const x = this.select();
      if (x) {
        this.skip();
        if (x.k === 'id' && this.is(':')) { this.b.error('Put a function in parentheses when it is an item of a list.', x.s, this.i + 1); this.i++; items.push(this.lambda(x.s, { name: x.name, s: x.s, e: x.e }, undefined, false)); } else items.push(x);
        continue;
      }
      const w = this.word(), o = this.match(re.op);
      if (w) { this.b.error(`Put ${code(w + ' …')} in parentheses when it is an item of a list.`, at, at + w.length); items.push(this.expr()); if (this.i === at) this.i += w.length; } else {
        this.i += o.length || 1;
        this.b.error(o ? 'Put a calculation in parentheses when it is an item of a list.' : `${code(this.src.slice(at, this.i))} has no meaning in a list.`, at, this.i);
      }
    }
    this.depth--;
    return { k: 'list', items, s, e: this.i };
  }

  private set(s: number, rec: boolean): Expr {
    const open = this.i;
    this.i++;
    if (this.depth >= MAX_PARSE) return this.expr();
    this.depth++;
    const binds = this.binds(false);
    this.depth--;
    if (!this.eat('}')) this.b.error('This `{` is never closed.', open, open + 1);
    return { k: 'set', rec, binds, s, e: Math.max(this.back(s), s + 1) };
  }

  /** `a = 1; inherit b;` up to `}`, `in` or the end. */
  binds(inLet: boolean): Bind[] {
    const out: Bind[] = [];
    for (;;) {
      this.skip();
      const s = this.i;
      if (s >= this.src.length || this.is('}') || this.word() === 'in') return out;
      if (/[)\]]/.test(this.src[s])) { this.b.error(`${code(this.src[s])} without a partner.`, s, s + 1); this.i++; continue; }
      if (this.kw('inherit')) {
        this.skip();
        const from = this.is('(') ? this.simple() : undefined;
        const path: Name[] = [];
        for (;;) {
          this.skip();
          const at = this.i, w = this.word();
          if (w && !KEYWORDS.has(w)) { this.i += w.length; path.push({ name: w, s: at, e: this.i }); if (this.is('.')) { this.b.error(`\`inherit\` takes only simple names. Write ${code(`inherit (${w}) …;`)}.`, at, this.i + 1); while (this.is('.')) { this.i++; this.i += this.word().length; } } } else if (this.is('"')) { const x = this.string(); path.push({ s: at, e: x.e, ...(x.k === 'str' && !x.parts.length ? { name: x.raw } : { dyn: x }) }); } else if (this.is(',')) { this.b.error('Names after `inherit` are separated by spaces, not by commas.', at, at + 1); this.i++; } else break;
          this.skip();
          if (this.is('=')) { path.pop(); this.i = at; break; }
        }
        const e = this.semi(s, 'inherit');
        out.push({ path, from, inherit: true, s, e });
        continue;
      }
      const path = this.attrpath();
      this.skip();
      if (!path.length) {
        this.i = Math.max(this.i, s + 1);
        this.b.error(this.src[s] === ';' ? 'This `;` is not needed here.' : this.src[s] === ',' ? 'Entries of a set end with `;`, not with a comma.' : `Here a name with ${code('=')} must stand.`, s, s + 1);
        continue;
      }
      const end = path.at(-1)!.e, label = code(this.src.slice(s, end));
      if (this.is('=') && !this.is('==')) this.i++;
      else if (this.is(':')) { this.b.error(`Write ${code('=')} after ${label}, not a colon.`, this.i, this.i + 1); this.i++; } else {
        this.b.error(inLet && !this.is(';') ? `After ${label} ${code('=')} and a value must follow.` : `${label} needs ${code('= value;')}.`, s, end);
        this.eat(';');
        out.push({ path, s, e: end });
        continue;
      }
      const value = this.expr();
      if (value.k === 'bad') this.b.error(`${label} has no value.`, s, end);
      this.skip();
      if (this.is('=')) { this.b.error('One `=` sets a value. Write `==` to compare.', this.i, this.i + 1); this.i++; this.eat('='); this.expr(); }
      out.push({ path, value, s, e: this.semi(s, label) });
    }
  }
  /** Eats the `;` of an entry and returns its end. */
  private semi(s: number, label: string): number {
    const { src } = this;
    this.skip();
    if (this.eat(';')) return this.i;
    const e = this.back(s);
    if (this.is(',')) { this.b.error('Entries of a set end with `;`, not with a comma.', this.i, this.i + 1); this.i++; return e; }
    if (this.i < src.length && !this.is('}') && this.word() !== 'in' && !this.match(re.bind) && this.word() !== 'inherit') {
      const at = this.i;
      this.b.error(`${code(src.slice(at, Math.min(at + 12, this.b.lineEnd(at))))} does not fit here.`, at, at + 1);
      // Go on after the end of this entry.
      const next = /[;}]/g;
      next.lastIndex = at;
      this.i = next.exec(src)?.index ?? src.length;
      this.eat(';');
      return this.back(s);
    }
    this.b.error(`A ${code(';')} is missing at the end of ${label === 'inherit' ? '`inherit`' : label}.`, Math.max(s, e - 1), e);
    return e;
  }
}

/** Names that can be used at a place. */
interface Scope { names?: Map<string, string>; with?: string; lib?: boolean; pkgs?: boolean; up?: Scope }
/** What is known about the set that is explained. */
interface Where { kind?: Kind; /** Names above this set. */ path: string[] }
const NOWHERE: Where = { path: [] };

class Explain {
  constructor(readonly src: string, readonly b: Builder) {}
  raw(x: At) { return this.src.slice(x.s, x.e); }

  /** The dotted name of an expression: `pkgs.lib.mkIf`. */
  dotted(x: Expr): string[] | undefined {
    if (x.k === 'par') return this.dotted(x.x);
    if (x.k === 'id') return [x.name];
    if (x.k !== 'sel') return undefined;
    const base = this.dotted(x.base) ?? ['?'];
    return [...base, ...x.path.map(p => p.name ?? '*')];
  }
  find(name: string, sc: Scope | undefined): string | undefined {
    for (let s = sc; s; s = s.up) { const t = s.names?.get(name); if (t !== undefined) return t; }
    return undefined;
  }
  withs(sc: Scope | undefined): Scope[] { const out: Scope[] = []; for (let s = sc; s; s = s.up) if (s.with !== undefined) out.push(s); return out; }

  /** Known meaning of a dotted name. */
  known(d: string[], sc?: Scope): { text: string; kind?: Kind } | undefined {
    const last = d[d.length - 1];
    const bi = d.indexOf('builtins');
    if (bi >= 0 && bi === d.length - 2) {
      const b = Object.hasOwn(BUILTINS, last) ? BUILTINS[last] : undefined;
      return b ? { text: `${b[1]}${b[0] ? ` Use: ${code(`${last} ${b[0]}`)}.` : ''}`, kind: /^fetch/.test(last) ? 'fetch' : undefined } : undefined;
    }
    if (d.length === 1 && GLOBALS.has(last) && !this.find(last, sc)) return { text: `${BUILTINS[last][1]} Use: ${code(`${last} ${BUILTINS[last][0]}`)}.`, kind: /^fetch/.test(last) ? 'fetch' : undefined };
    if (d.length === 1 && Object.hasOwn(BUILTINS, last) && this.withs(sc)[0]?.with === 'builtins' && !this.find(last, sc)) return this.known(['builtins', last], sc);
    const ti = d.lastIndexOf('types');
    if (ti >= 0 && ti === d.length - 2 && Object.hasOwn(TYPES, last) && (ti > 0 || this.find('types', sc) !== undefined || this.withs(sc).some(s => s.lib))) return { text: `Type of an option: ${TYPES[last]}.` };
    if (d.length === 1 && this.withs(sc)[0]?.with?.endsWith('types') && Object.hasOwn(TYPES, last)) return { text: `Type of an option: ${TYPES[last]}.` };
    const own = d.length === 1 ? this.find(last, sc) : undefined;
    const isLib = d.slice(0, -1).some(x => x === 'lib' || x === 'l') || d.length === 1 && (own === undefined && this.withs(sc).some(s => s.lib) || own?.startsWith(FROM_LIB)) || d.length > 1 && Object.hasOwn(LIB, d[0]) && this.find(d[0], sc) === undefined && this.withs(sc).some(s => s.lib);
    if (isLib) {
      if (d.includes('licenses')) return last === 'licenses' ? { text: LIB.licenses } : { text: `License ${code(last)}.` };
      if (d.includes('maintainers') && last !== 'maintainers') return { text: `Person ${code(last)}, who looks after packages in Nixpkgs.` };
      if (d.includes('platforms') && last !== 'platforms') return { text: `Group of systems: ${code(last)}.` };
      if (!Object.hasOwn(LIB, last) && Object.hasOwn(BUILTINS, last) && (d.length > 1 || own !== undefined)) return { text: BUILTINS[last][1] };
      if (Object.hasOwn(LIB, last)) return { text: LIB[last], kind: last === 'mkOption' ? 'option' : last === 'nixosSystem' ? 'system' : undefined };
    }
    if (Object.hasOwn(PKGS, last) && (d.length > 1 || own === undefined || !own.startsWith('Value'))) return { text: PKGS[last][0], kind: PKGS[last][1] };
    return undefined;
  }
  /** Meaning of a name such as `git`, `x` or `config`. */
  id(name: string, sc: Scope | undefined): { text: string; sure: boolean } {
    if (name === 'true' || name === 'false') return { text: name === 'true' ? 'Yes.' : 'No.', sure: true };
    if (name === 'null') return { text: 'No value.', sure: true };
    const k = this.known([name], sc);
    const own = this.find(name, sc);
    if (own !== undefined) return { text: k ? `${k.text} ${own}` : own, sure: !!k || /: the /.test(own) };
    if (k) return { text: k.text, sure: true };
    if (name === 'builtins') return { text: 'The built-in functions of Nix.', sure: true };
    const w = this.withs(sc);
    if (w.length) return { text: w[0].pkgs ? `Package ${code(name)}, taken from ${w.map(x => code(x.with!)).join(' or ')} by \`with\`.` : `Taken from ${w.map(x => code(x.with!)).join(' or ')} by \`with\`.`, sure: false };
    if (Object.hasOwn(ARGS, name)) return { text: `Usually ${ARGS[name]}. It is not defined in this code.`, sure: false };
    return { text: `Name ${code(name)}. It is not defined in this code.`, sure: false };
  }

  /** One sentence about a value. */
  what(x: Expr, sc: Scope | undefined): string {
    switch (x.k) {
      case 'par': return this.what(x.x, sc);
      case 'set': return x.binds.length ? `Set with ${x.binds.length === 1 ? '1 entry' : `${x.binds.length} entries`}${x.rec ? ' that can use each other' : ''}.` : 'Empty set.';
      case 'list': return x.items.length ? `List with ${x.items.length} item${x.items.length === 1 ? '' : 's'}.` : 'Empty list.';
      case 'str': return x.indented && !this.raw(x).includes('\n') ? `Text between ${code("''")}, where quotes need no backslash.${x.parts.length ? ' Values are filled in at `${…}`.' : ''}` : x.indented ? `Text over several lines.${x.parts.length ? ' Values are filled in at `${…}`.' : ''} The common spaces at the start of the lines are removed.` : !x.raw && !x.parts.length ? 'Empty text.' : x.parts.length ? 'Text. Values are filled in at `${…}`.' : 'Text.';
      case 'num': return 'Number.';
      case 'uri': return 'Address without quotes. This is an old form: write it in quotes.';
      case 'lookup': { const n = this.raw(x).slice(1, -1); return `${/^nixpkgs$/.test(n) ? 'The Nixpkgs that a channel or the variable `NIX_PATH` provides' : `Path of ${code(n)}, looked up with the variable \`NIX_PATH\``}. It can be another version on another computer.`; }
      case 'path': {
        const r = this.raw(x);
        return /^\w+\/\w+$/.test(r) ? 'Path from the folder of this file. For a division, write spaces around `/`.' : `${/^[/~]/.test(r) ? 'Path on this computer' : 'Path from the folder of this file'}.${x.parts.length ? ' Values are filled in at `${…}`.' : ''}`;
      }
      case 'id': return this.id(x.name, sc).text;
      case 'sel': {
        const d = this.dotted(x)!, k = this.known(d, sc), root = d[0], last = d[d.length - 1];
        const or = x.or ? ' If it does not exist, the value after `or` is used.' : '';
        if (k) return k.text + or;
        if (d.includes('legacyPackages')) return (last === '*' ? 'The packages of Nixpkgs for this system.' : `Package ${code(last)} from Nixpkgs.`) + or;
        if (root === 'pkgs' && last !== '*') return (last === 'lib' ? 'The function library of Nixpkgs.' : `Package ${code(d.slice(1).join('.'))} from Nixpkgs.`) + or;
        if (root === 'config') { const t = optionText(d.slice(1)); return `Final value of the option ${code(d.slice(1).join('.'))}.${t ? ` ${t}` : ''}` + or; }
        if (root === 'cfg' && last !== '*') return `Setting ${code(d.slice(1).join('.'))} of this module.${or}`;
        if (root === 'builtins' && !Object.hasOwn(BUILTINS, last)) return `There is no known built-in function ${code(last)}.`;
        return `Value ${code(x.path.map(p => this.raw(p)).join('.'))} of ${x.base.k === 'id' ? code(x.base.name) : 'this expression'}.` + or;
      }
      case 'call': {
        const d = this.dotted(x.fn), k = d && this.known(d, sc);
        if (d?.length === 1 && d[0] === 'import' && x.args[0]?.k === 'lookup') return 'Loads Nixpkgs, the collection of packages.';
        return k ? k.text : `Result of the function ${d ? code(d.join('.')) : ''}`.trim() + '.';
      }
      case 'lam': return `Function with ${x.formals ? (x.formals.length ? `the argument${x.formals.length > 1 ? 's' : ''} ${x.formals.slice(0, 6).map(f => code(f.name)).join(', ')}${x.formals.length > 6 ? ' and others' : ''}` : 'a set as argument') : `the argument ${code(x.arg?.name ?? '')}`}.${x.formals && x.dots ? ' Further arguments are allowed.' : ''}`;
      case 'let': return `${this.what(x.body, sc)} It uses names that are defined with \`let\`.`;
      case 'with': return this.what(x.body, { with: this.raw(x.head), pkgs: this.isPkgs(x.head), lib: this.isLib(x.head), up: sc });
      case 'assert': return `${this.what(x.body, sc)} A condition is checked first.`;
      case 'if': return 'Depends on a condition.';
      case 'has': return `True if ${code(this.raw(x.base))} has ${code(x.path.map(p => this.raw(p)).join('.'))}.`;
      case 'un': return x.op === '!' ? 'The opposite of the condition.' : 'Negative number.';
      case 'bin': return x.ops.length === 1 || x.ops.every(o => o.op === x.ops[0].op) ? OPS[x.ops[0].op] : 'Result of a calculation.';
      case 'bad': return 'Not valid Nix code.';
    }
  }
  isPkgs(x: Expr): boolean {
    const y = x.k === 'par' ? x.x : x;
    if (y.k === 'call') { const d = this.dotted(y.fn); return d?.[0] === 'import' && /nixpkgs/.test(this.raw(y)); }
    const d = this.dotted(y);
    return !!d && (d.at(-1) === 'pkgs' || d[0] === 'pkgs' && d.at(-1) !== 'lib' || d.includes('legacyPackages') || /(Packages|Plugins|Extensions)$/.test(d.at(-1)!));
  }
  isLib(x: Expr): boolean { const d = this.dotted(x); return !!d && (d.at(-1) === 'lib' || d.includes('lib')); }

  put(x: At, kind: Parameters<Builder['add']>[0], text: string, up?: SyntaxNode, sure = true) { return this.b.add(kind, x.s, x.e, text, up, sure ? 'verified' : 'structural'); }

  /** Explains an expression as one node with its parts below. */
  emit(x: Expr, up: SyntaxNode | undefined, sc: Scope | undefined, at: Where, depth: number) {
    if (x.k === 'bad') return;
    if (x.k === 'par') { this.emit(x.x, up, sc, at, depth); return; }
    const sure = x.k === 'id' ? this.id(x.name, sc).sure : x.k !== 'sel' && x.k !== 'call' || !!this.known(this.dotted(x.k === 'call' ? x.fn : x) ?? ['?'], sc);
    const kind = { id: /^(true|false|null)$/.test(this.raw(x)) ? 'keyword' : 'identifier', num: 'number', uri: 'url', lookup: 'path', path: 'path', str: 'string', list: 'scriptblock', set: 'scriptblock', let: 'clause', with: 'clause', assert: 'clause', if: 'clause', lam: 'scriptblock', call: 'substitution', sel: 'identifier', has: 'clause', un: 'clause', bin: 'clause', bad: 'unknown' } as const;
    const n = this.put(x, kind[x.k], this.what(x, sc), up, sure);
    if (n) this.parts(x, n, sc, at, depth + 1);
  }

  /** Explains what is inside an expression. */
  parts(x: Expr, up: SyntaxNode, sc: Scope | undefined, at: Where, depth: number): void {
    if (depth > MAX_DEPTH) return;
    switch (x.k) {
      case 'par': this.parts(x.x, up, sc, at, depth); return;
      case 'str': case 'path':
        for (const p of x.parts) {
          const y = p.k === 'par' ? p.x : p, n = this.put(p, 'substitution', `Filled in: ${this.what(y, sc)}`, up, false);
          if (n) this.parts(y, n, sc, NOWHERE, depth + 1);
        }
        return;
      case 'list': {
        this.checkList(x, sc);
        const mods = /^(modules|imports)$/.test(at.path.at(-1) ?? ''), where: Where = mods ? { kind: 'module', path: [] } : { path: at.path.length ? [...at.path, '*'] : [] };
        for (const i of x.items) this.emit(i, up, sc, where, depth);
        return;
      }
      case 'set': this.binds(x.binds, up, sc, at, depth, x.rec ? 'rec' : 'set'); return;
      case 'let': {
        const inner = this.binds(x.binds, up, sc, NOWHERE, depth, 'let');
        if (x.inAt >= 0) this.b.add('keyword', x.inAt, x.inAt + 2, 'Here the expression begins that can use the names from `let`.', up);
        this.body(x.body, up, inner, at, depth);
        return;
      }
      case 'with': {
        const inner: Scope = { with: this.raw(x.head).slice(0, 60), pkgs: this.isPkgs(x.head), lib: this.isLib(x.head), up: sc };
        this.b.add('keyword', x.s, x.s + 4, `Names of ${code(this.raw(x.head))} can be used without writing it in front.`, up);
        this.emit(x.head, up, sc, NOWHERE, depth);
        this.body(x.body, up, inner, at, depth);
        return;
      }
      case 'assert':
        this.b.add('keyword', x.s, x.s + 6, 'Stops with an error if the condition is false.', up);
        this.emit(x.head, up, sc, NOWHERE, depth);
        this.body(x.body, up, sc, at, depth);
        return;
      case 'if':
        this.b.add('keyword', x.s, x.s + 2, 'Chooses between two values.', up);
        this.emit(x.cond, up, sc, NOWHERE, depth);
        if (this.src.startsWith('then', x.thenAt)) this.b.add('keyword', x.thenAt, x.thenAt + 4, 'The value if the condition is true.', up);
        this.emit(x.yes, up, sc, at, depth);
        if (x.no) { this.b.add('keyword', x.elseAt, x.elseAt + 4, 'The value if the condition is false.', up); this.emit(x.no, up, sc, at, depth); }
        return;
      case 'lam': this.lambda(x, up, sc, at, depth); return;
      case 'call': this.call(x, up, sc, at, depth); return;
      case 'sel':
        if (!this.dotted(x.base)) this.emit(x.base, up, sc, NOWHERE, depth);
        else if (x.base.k === 'par') this.parts(x.base, up, sc, NOWHERE, depth);
        for (const p of x.path) if (p.dyn && p.dyn.k !== 'bad') this.b.add('substitution', p.s, p.e, 'The name comes from this value.', up, 'structural');
        if (x.or) { this.b.add('keyword', x.orAt, x.orAt + 2, 'The default if the name does not exist.', up); this.emit(x.or, up, sc, NOWHERE, depth); }
        return;
      case 'has': this.emit(x.base, up, sc, NOWHERE, depth); return;
      case 'un': this.emit(x.x, up, sc, NOWHERE, depth); return;
      case 'bin':
        x.items.forEach((y, k) => {
          this.emit(y, up, sc, x.ops[0].op === '//' || x.ops[0].op === '++' ? at : NOWHERE, depth);
          if (x.ops[k]) this.put(x.ops[k], 'operator', OPS[x.ops[k].op], up);
        });
        return;
      default:
    }
  }
  /** The result of `let`, `with` or a function: a set or list is not wrapped in one more node. */
  body(x: Expr, up: SyntaxNode, sc: Scope | undefined, at: Where, depth: number) {
    if (x.k === 'set' && x.binds.length || x.k === 'let' || x.k === 'lam') this.parts(x, up, sc, at, depth); else this.emit(x, up, sc, at, depth);
  }

  lambda(x: Expr & { k: 'lam' }, up: SyntaxNode, sc: Scope | undefined, at: Where, depth: number) {
    const names = new Map<string, string>();
    const inputs = at.kind === 'outputs';
    const text = (n: string) => Object.hasOwn(ARGS, n) ? `Argument: ${ARGS[n]}.` : inputs ? `Argument: the input ${code(n)} of the flake.` : `Argument ${code(n)} of the function.`;
    if (x.arg) names.set(x.arg.name, inputs && x.formals ? 'Argument: the set with all inputs.' : x.formals ? 'Argument: the whole set of arguments.' : text(x.arg.name));
    for (const f of x.formals ?? []) names.set(f.name, text(f.name));
    // `self: super: { }` is an overlay, not a flake.
    if (x.arg?.name === 'self' && !x.formals && x.body.k === 'lam' && /^(super|prev)$/.test(x.body.arg?.name ?? '')) names.set('self', 'Argument: the package set with all overlays applied (old name).');
    const inner: Scope = { names, up: sc };
    if (x.arg?.name) this.put(x.arg, 'variable', names.get(x.arg.name)!, up, Object.hasOwn(ARGS, x.arg.name));
    for (const f of x.formals ?? []) {
      const n = this.put(f, 'variable', `${names.get(f.name)!}${f.def ? ' It has a default and can be left out.' : ''}`, up, Object.hasOwn(ARGS, f.name));
      if (n && f.def) this.emit(f.def, n, inner, NOWHERE, depth + 1);
    }
    this.body(x.body, up, inner, at, depth);
  }

  call(x: Expr & { k: 'call' }, up: SyntaxNode, sc: Scope | undefined, at: Where, depth: number) {
    const d = this.dotted(x.fn), last = d?.at(-1), k = d && this.known(d, sc);
    if (d) {
      const n = this.put(x.fn, 'identifier', k ? `Function ${code(d.join('.'))}.` : this.what(x.fn, sc), up, !!k || d.length === 1 && this.id(d[0], sc).sure);
      if (n) this.parts(x.fn, n, sc, NOWHERE, depth + 1);
    } else {
      if (/^(num|str|list)$/.test(x.fn.k)) this.b.error(`${{ num: 'A number', str: 'A text', list: 'A list' }[x.fn.k as 'num']} is not a function, so nothing can follow it. An operator or ${code(';')} may be missing.`, x.fn.s, x.args[0].s + 1);
      this.emit(x.fn, up, sc, NOWHERE, depth);
    }
    if (d?.[0] === 'builtins' && d.length === 2 || d?.length === 1 && last && GLOBALS.has(last)) {
      const a = x.args[0], y = a?.k === 'par' ? a.x : a;
      if (/^fetch(Tarball|url)$/.test(last!) && (y?.k === 'str' || y?.k === 'uri')) this.b.warn('Without a hash, Nix takes whatever the address has at that moment. Give a set with `url` and `sha256`. Flakes refuse this form.', x.s, x.e);
      if (last === 'getEnv') this.b.warn('Flakes and the new `nix` commands get an empty text here, unless you use `--impure`.', x.s, x.e);
    }
    if (d?.length === 1 && Object.hasOwn(BUILTINS, last!) && !GLOBALS.has(last!) && !Object.hasOwn(PKGS, last!) && !this.find(last!, sc) && !this.withs(sc).length) this.b.warn(`Only a few functions work without ${code('builtins.')}. Write ${code(`builtins.${last}`)}.`, x.fn.s, x.fn.e);
    const wraps = !!last && /^(mk(If|Merge|Default|Force|Override|Before|After|Order)|optionalAttrs|optionals?|recursiveUpdate)$/.test(last);
    const isImport = last === 'import' && d!.length === 1 && x.args[0] && /nixpkgs|<nixpkgs>/.test(this.raw(x.args[0]));
    // `(finalAttrs: { ... })` and `system: { ... }` keep the meaning of the set.
    const flakeFn = !!last && /^(eachDefaultSystem|eachSystem|genAttrs|forAllSystems|forEachSystem|mkFlake|eachSystemMap|mapAttrs|forSystems|forEachSupportedSystem|perSystem|recursiveUpdate)$/.test(last);
    x.args.forEach((a, i) => {
      const kind: Kind | undefined = isImport && i > 0 ? 'nixpkgs' : k?.kind ?? (last === 'overrideAttrs' || last === 'overridePythonAttrs' ? 'drv' : isPackage(a) ? 'drv' : undefined);
      const where: Where = kind ? { kind, path: [] } : wraps || flakeFn && (at.kind === 'outputs' || at.path.length) ? at : NOWHERE;
      this.emit(a, up, sc, where, depth);
    });
  }

  /** `[ callPackage ./x.nix { } ]` has three items. */
  checkList(x: Expr & { k: 'list' }, sc: Scope | undefined) {
    for (let i = 0; i + 1 < x.items.length; i++) {
      const f = x.items[i], a = x.items[i + 1];
      if (f.k !== 'id' && f.k !== 'sel') continue;
      const d = this.dotted(f)!, last = d.at(-1)!;
      const isFn = last === 'callPackage' || last === 'import' && d.length === 1 || last === 'withPackages' || /^(override(Attrs)?|write\w+|fetch\w+|mk(If|Default|Force|Shell|Derivation)|optional\w*|runCommand\w*)$/.test(last) && this.known(d, sc);
      if (isFn && (last !== 'import' || a.k === 'path' || a.k === 'lookup')) this.b.warn(`In a list, ${code(last)} and the word after it are two separate items. Put the call in parentheses: ${code(`(${last} …)`)}.`, f.s, a.e);
    }
  }

  binds(list: Bind[], up: SyntaxNode | undefined, sc: Scope | undefined, at: Where, depth: number, form: 'set' | 'rec' | 'let' | 'top'): Scope | undefined {
    const names = new Map<string, string>();
    if (form === 'let' || form === 'rec') for (const b of list) for (const p of b.inherit ? b.path : b.path.slice(0, 1)) {
      if (p.name === undefined) continue;
      const src = b.inherit && b.from ? this.raw(b.from).slice(1, -1).trim() : '';
      names.set(p.name, b.inherit ? (src ? (/(^|\.)lib$/.test(src) ? `${FROM_LIB} ${code(src)}.` : `Taken from ${code(src)}.`) : this.find(p.name, sc) ?? `Name ${code(p.name)} from outside.`) : `Value ${code(p.name)} from ${form === 'let' ? 'the `let` above' : 'the same set'}.`);
    }
    const inner: Scope | undefined = names.size ? { names, up: sc } : sc;
    const seen = new Map<string, Bind>();
    for (const b of list) {
      if (b.inherit) { this.inherits(b, up, sc, inner, depth); for (const p of b.path) if (p.name) this.twice(seen, [p.name], b, p); continue; }
      const own = b.path.map(p => p.name ?? '*'), path = [...at.path, ...own], last = own[own.length - 1];
      if (!b.path.some(p => p.dyn)) this.twice(seen, own, b, { s: b.path[0].s, e: b.path.at(-1)!.e });
      const v = b.value?.k === 'par' ? b.value.x : b.value;
      if ((form === 'let' || form === 'rec') && own.length === 1 && v?.k === 'id' && v.name === last) this.b.error(`${code(last)} refers to itself here, which never ends. Write ${code(`inherit ${last};`)} before ${form === 'let' ? '`let`' : '`rec`'}, or use another name.`, b.s, b.e);
      this.hints(b, v, own, path, at);
      const { text, next } = this.entry(path, own, at, form);
      const label = `${code(b.path.map(p => this.raw(p)).join('.'))}`;
      const say = text ?? (form === 'let' ? `Defines ${label}.` : `Sets ${label}.`);
      const vt = v && v.k !== 'bad' ? ` ${this.what(v, inner)}` : '';
      const n = this.put(b, 'assignment', `${say}${/^(num|str)$/.test(v?.k ?? '') && !(v as { parts?: Expr[] }).parts?.length && text && v!.k === 'str' && !(v as { indented: boolean }).indented ? '' : vt}`, up, !!text);
      if (!n || !v) continue;
      for (const p of b.path) if (p.dyn && p.dyn.k !== 'bad') this.b.add('substitution', p.s, p.e, `The name comes from this value. ${this.what(p.dyn, inner)}`, n, 'structural');
      // A simple value is explained by the entry itself.
      if (v.k === 'num' || v.k === 'id' || (v.k === 'str' || v.k === 'path') && !v.parts.length || v.k === 'lookup' || v.k === 'uri' || v.k === 'sel' && !v.or && this.dotted(v.base) && !v.path.some(p => p.dyn)) continue;
      this.parts(v, n, inner, next, depth + 1);
    }
    return inner;
  }

  /** The meaning of an entry, and what is known about the set in it. */
  entry(path: string[], own: string[], at: Where, form: string): { text?: string; next: Where } {
    const last = own[own.length - 1], { kind } = at;
    const table = kind && NAMES[kind], hit = table && Object.hasOwn(table, path.length === 1 || kind !== 'flake' ? last : path[0]) ? table[last] : undefined;
    if (form === 'let') return { next: { path: [], kind: undefined } };
    if (kind === 'flake') {
      if (path[0] === 'inputs') {
        if (path.length === 1) return { text: hit, next: { kind, path } };
        const t = path.length > 2 && Object.hasOwn(NAMES.input!, last) ? NAMES.input![last] : path.length === 2 ? `Input ${code(path[1])} of the flake.` : path.at(-2) === 'inputs' ? `Input ${code(last)} of the input ${code(path[1])}.` : undefined;
        return { text: t, next: { kind, path } };
      }
      return { text: path.length === 1 ? NAMES.flake![last] : undefined, next: { kind: path[0] === 'outputs' ? 'outputs' : undefined, path: [] } };
    }
    if (kind === 'outputs') {
      const known = NAMES.outputs!, top = path[0], sys = last === '*' || /^(x86_64|aarch64|i686|armv7l|riscv64)-(linux|darwin)$/.test(last);
      const what = path.find(p => /^(packages|devShells|apps|checks|formatter|nixosConfigurations|homeConfigurations|darwinConfigurations|overlays|templates|nixosModules|homeModules|homeManagerModules)$/.test(p));
      const text = path.length === 1 && Object.hasOwn(known, last) ? known[last] : last === 'default' && what ? known.default : sys && path.length > 1 ? `For the system ${last === '*' ? 'in the name' : code(last)}.` : what && path.length > 1 && what !== last ? `${{ packages: 'Package', devShells: 'Environment', apps: 'Program', checks: 'Test', nixosConfigurations: 'NixOS system', homeConfigurations: 'Home Manager configuration', darwinConfigurations: 'macOS system', overlays: 'Overlay', templates: 'Template' }[what] ?? 'Entry'} ${code(last)}.` : Object.hasOwn(known, last) ? known[last] : undefined;
      return { text, next: /^(nixosModules|homeModules|homeManagerModules)$/.test(top) && path.length > 1 ? { kind: 'module', path: [] } : { kind, path } };
    }
    if (kind === 'module' || !kind && path.length && ROOTS.has(path[0])) {
      const p = path[0] === 'config' && path.length > 1 ? path.slice(1) : path;
      if (path[0] === 'options') return { text: path.length === 1 ? OPTIONS.options : `Declares the option ${code(path.slice(1).join('.'))}.`, next: { kind, path } };
      const text = optionText(p);
      return { text: text ?? (ROOTS.has(p[0]) && p.length > 1 ? `Option ${code(p.join('.'))}.` : undefined), next: { kind: 'module', path: p[0] === 'home-manager' && p[1] === 'users' && p.length === 3 || p[0] === 'containers' && p[2] === 'config' ? [] : last === 'config' && path.length === 1 ? [] : p } };
    }
    const next: Where = last === 'meta' && (kind === 'drv' || !kind) ? { kind: 'meta', path: [] } : kind === 'nixpkgs' || kind === 'image' ? { kind, path } : kind === 'system' && last === 'modules' ? { path: ['modules'] } : { path: kind === undefined && at.path.length ? path : [] };
    return { text: hit, next };
  }

  twice(seen: Map<string, Bind>, own: string[], b: Bind, at: At) {
    const key = own.join('\0'), old = seen.get(key);
    if (old && !(old.value?.k === 'set' && b.value?.k === 'set')) this.b.error(`${code(own.join('.'))} is set twice in this set.`, at.s, at.e);
    if (!old) seen.set(key, b);
  }

  /** Common mistakes in a value. */
  hints(b: Bind, v: Expr | undefined, own: string[], path: string[], at: Where) {
    const last = own[own.length - 1];
    if (v?.k === 'str' && !v.parts.length) {
      if (/^(hash|sha256|sha512|cargoHash|vendorHash|npmDepsHash|narHash)$/.test(last) && !v.raw && at.kind) this.b.warn('The hash is empty. The build fails and shows the right one; copy it here.', b.s, b.e);
      if (/^(password|initialPassword|passwordHash|secret|token|apiKey|secretKey)$/i.test(last) && v.raw && (at.kind === 'module' || ROOTS.has(path[0]))) this.b.warn('Everybody on this computer can read the Nix store, and this text is copied there. Keep secrets in a file outside of it.', b.s, b.e);
      if (/^(true|false)$/.test(v.raw) && /^(enable|openFirewall|allowUnfree|isNormalUser|doCheck)$/.test(last)) this.b.error(`Write ${code(v.raw)} without quotes. In quotes it is a text.`, v.s, v.e);
    }
    if (last === 'experimental-features' && v?.k === 'str' && /,/.test(v.raw)) this.b.warn('The features are separated by spaces, not by commas.', v.s, v.e);
    if (path.join('.').endsWith('trusted-users') && v?.k === 'list' && v.items.some(i => i.k === 'str' && i.raw === '*')) this.b.warn('With `*`, every user of this computer can get administrator rights.', b.s, b.e);
  }

  inherits(b: Bind, up: SyntaxNode | undefined, sc: Scope | undefined, inner: Scope | undefined, depth: number) {
    const list = b.path.map(p => code(this.raw(p))).join(', ');
    const n = this.put(b, 'assignment', b.path.length ? `Copies ${list} from ${b.from ? code(this.raw(b.from).slice(1, -1)) : 'the code around'} under the same name${b.path.length > 1 ? 's' : ''}.` : 'Copies nothing, because no name follows.', up);
    if (!n || depth >= MAX_DEPTH) return;
    const base = b.from && this.dotted(b.from);
    if (b.from && !base) this.emit(b.from, n, inner, NOWHERE, depth + 1);
    for (const p of b.path) {
      if (p.name === undefined) continue;
      const k = base ? this.known([...base, p.name], sc) : undefined, own = b.from ? undefined : this.id(p.name, sc);
      this.put(p, 'identifier', k?.text ?? own?.text ?? `Value ${code(p.name)} of ${code(this.raw(b.from!).slice(1, -1))}.`, n, !!k || !!own?.sure);
    }
  }
}
/** `{ pname = …; }`, also as the result of a function: the attributes of a package, whatever function takes them. */
function isPackage(x: Expr): boolean {
  while (x.k === 'par' || x.k === 'lam') x = x.k === 'par' ? x.x : x.body;
  return x.k === 'set' && x.binds.some(b => !b.inherit && b.path.length === 1 && b.path[0].name === 'pname');
}
const FROM_LIB = 'Taken from the function library';

/** Puts each comment below the smallest node that contains it. */
function comments(b: Builder, list: At[]) {
  for (const c of list) {
    let up: SyntaxNode | undefined, level = b.nodes;
    for (;;) {
      const n = level.find(x => x.start <= c.s && x.end >= c.e);
      if (!n || !n.children.length) { if (n) up = undefined; break; }
      up = n; level = n.children;
    }
    if (up || !b.nodes.some(x => x.start <= c.s && x.end >= c.e)) b.add('comment', c.s, c.e, 'Comment. Nix ignores it.', up);
  }
  const sort = (ns: SyntaxNode[]) => { ns.sort((x, y) => x.start - y.start); ns.forEach(n => sort(n.children)); };
  sort(b.nodes);
}

/** What kind of file it is, by its outermost names. */
function rootKind(x: Expr): Kind | undefined {
  let y = x, args: Formal[] | undefined;
  while (y.k === 'lam' || y.k === 'let' || y.k === 'with' || y.k === 'par') { if (y.k === 'lam') args = args ?? y.formals; y = y.k === 'par' ? y.x : y.body; }
  if (y.k !== 'set') return undefined;
  const tops = y.binds.flatMap(b => b.inherit ? [] : [b.path[0]?.name ?? '']);
  if (tops.includes('outputs') && x.k !== 'lam') return 'flake';
  if (tops.some(t => /^(imports|options|config)$/.test(t)) || args?.some(a => /^(config|modulesPath|osConfig)$/.test(a.name)) || tops.some(t => ROOTS.has(t) && t !== 'system') && !tops.includes('outputs')) return 'module';
  return undefined;
}

/** Starts with settings but no braces, like a line from a manual. */
const START = /^(?:[A-Za-z_][\w'-]*|"[^"\n]*")(?:\s*\.\s*(?:[A-Za-z_][\w'-]*|"[^"\n]*"|\$\{[\w.]+\})){0,12}\s*=(?!=)/;

export function nix(src: string): Out {
  const b = new Builder(src), p = new Parser(src, b), x = new Explain(src, b);
  p.skip();
  if (START.test(src.slice(p.i, p.i + 400)) || p.word() === 'inherit') {
    const list: Bind[] = [];
    while (p.i < src.length) {
      list.push(...p.binds(false));
      if (p.i < src.length) { b.error(`${code(p.word() || src[p.i])} without a partner.`, p.i, p.i + Math.max(1, p.word().length)); p.i += Math.max(1, p.word().length); }
    }
    x.binds(list, undefined, undefined, { kind: list.some(l => ROOTS.has(l.path[0]?.name ?? '')) ? 'module' : undefined, path: [] }, 0, 'top');
  } else {
    const e = p.expr();
    p.skip();
    if (e.k === 'bad' && p.i < src.length) b.error(`Nix code cannot start with ${code(p.word() || src[p.i])}.`, p.i, p.i + Math.max(1, p.word().length));
    else if (p.i < src.length) {
      const c = src[p.i], end = p.i + Math.max(1, p.word().length || 1);
      b.error(c === ';' ? 'A file is one expression. No `;` stands at its end.' : c === '}' || c === ')' || c === ']' ? `${code(c)} without a partner.` : c === '=' ? 'Settings with `=` must stand in `{ }`.' : `A file is one expression. ${code(src.slice(p.i, Math.min(p.i + 20, b.lineEnd(p.i))))} does not belong to it.`, p.i, end);
      b.add('unknown', p.i, src.length, 'This part does not belong to the expression before it.', undefined, 'unknown');
    }
    const kind = rootKind(e), at: Where = { kind, path: [] };
    // The outermost set, function or `let` needs no node of its own.
    const root = b.nodes.length;
    if (e.k !== 'bad') {
      const label = kind === 'flake' ? 'Flake: a project with fixed inputs and outputs that others can use.' : kind === 'module' ? 'Module: a part of a NixOS, Home Manager or nix-darwin configuration.' : undefined;
      x.emit(e, undefined, undefined, at, 0);
      const n = b.nodes.slice(root).find(q => q.start === e.s) ?? b.nodes[root];
      if (label && n) n.explanation = `${label} ${n.explanation}`;
    }
  }
  comments(b, [...p.comments.values()]);
  return b;
}

const HEAD = /^(?:\s|#[^\n]*(?:\n|$)|\/\*[^*]*\*+(?:[^/*][^*]*\*+)*\/)*/;
/** Code that only Nix writes like this. */
export function looksLikeNix(src: string): boolean {
  const t = src.slice(HEAD.exec(src.slice(0, 5000))![0].length, 20000).replace(/^[ \t]*#.*$/gm, '').trimStart();
  if (/^\{\s*(?:\}\s*:(?!:)|\.\.\.\s*\})/.test(t)) return true;
  if (/^\{\s*[A-Za-z_][\w'-]*\s*(?:\}\s*(?:@\s*[\w-]+\s*)?:\s|\?\s|,\s*(?:\}|\.\.\.|[A-Za-z_][\w'-]*\s*[,?}]))/.test(t) && /\}\s*(?:@\s*[\w-]+\s*)?:\s/.test(t)) return true;
  if (/^[A-Za-z_][\w'-]*\s*@\s*\{/.test(t) || /^(?:[A-Za-z]\w*:\s+){1,4}(?:(?:rec\s*)?\{\s+[\w.-]+\s+=|import\s*[(<]|\{\s*[\w-]+\s*,|with\s|let\s)/.test(t)) return true;
  if (/^let\s/.test(t)) return /[;}]\s*in\b(?!\s*\()/.test(t) || /;\s*in\s*\(/.test(t);
  if (t.includes(';') && /^(?:rec\s*)?\{\s*(?:(?:#[^\n]*\n)\s*)*(?:inherit\s[\w\s()."'-]*;|(?:[A-Za-z_][\w'-]*|"(?:[^"\\\n]|\\.)*")(?:\.(?:[\w'-]+|"[^"\n]*"|\$\{[\w.]+\}))*\s+=\s)/.test(t)) return true;
  if (/^with\s+(?:import\s+<|\(import\s|(?:pkgs|lib|builtins)\b)[^;]*;/.test(t)) return true;
  if (/^(?:\(\s*)?(?:import\s+<[\w./-]+>|builtins\.\w)/.test(t)) return true;
  if (/^(?:pkgs\.|lib\.|stdenv\.|inputs\.)[\w.'-]+\s+(?:rec\s*)?(?:[{[(]|"|''|\w)/.test(t) && !/^[\w.'-]+\s+(?:=|in|is|and|or|if|as)\b/.test(t) && /[{["(]/.test(t)) return true;
  const m = START.exec(t.slice(0, 400));
  if (m && /;\s*(?:#[^\n]*)?\s*$/.test(t) && !/\b(?:var|const|function|return)\b|=>/.test(t)) {
    const path = m[0].replace(/\s*=$/, '').split(/\s*\.\s*/).map(s => s.replace(/^"|"$/g, ''));
    const value = t.slice(m[0].length).trimStart();
    return path.length > 1 && (optionText(path) !== undefined || ROOTS.has(path[0]) && /^(?:true;|false;|\{\s*[\w."-]+\s*=\s|\[\s|with\s+[\w.]+;|(?:lib|pkgs)\.)/.test(value));
  }
  return false;
}
