/**
 * POSIX/Bash lexer and parser. Hand-written recursive scanner that tracks
 * quoting, nested substitutions, redirections, control operators and reserved
 * words while preserving exact source offsets.
 */
import type { Diagnostic } from './types';
import { MAX_DEPTH, type Item, type Part, type Redirect, type Script, type SimpleCommand, type Token, type Word } from './script';

const CONTROL_OPS = ['&&', '||', ';;', '|&', '|', ';', '&', '\n', '(', ')'];
const REDIRECT_RE = /^(\d*)(&>>|&>|>>|>&|<&|<<<|<<-|<<|<>|>\||>|<)/;
export const RESERVED = new Set(['if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'until', 'case', 'esac', 'function', 'select', '{', '}', '!', '[[', ']]', 'time']);
const WORD_END = /[\s|&;()<>]/;

class Scanner {
  i: number;
  diags: Diagnostic[] = [];
  constructor(readonly src: string, readonly from: number, readonly to: number, readonly depth: number) {
    this.i = from;
  }
  peek(n = 0) { return this.src[this.i + n] ?? ''; }
  eof() { return this.i >= this.to; }

  /** Find the index of the matching closer for a $( or <( group, honouring quotes. */
  matchParen(open: number): number {
    let depth = 1;
    let j = open;
    while (j < this.to) {
      const c = this.src[j];
      if (c === '\\') { j += 2; continue; }
      if (c === "'") { const k = this.src.indexOf("'", j + 1); if (k < 0 || k >= this.to) return -1; j = k + 1; continue; }
      if (c === '"') { j = this.skipDouble(j + 1); if (j < 0) return -1; continue; }
      if (c === '(') depth++;
      else if (c === ')') { depth--; if (depth === 0) return j; }
      j++;
    }
    return -1;
  }
  skipDouble(j: number): number {
    while (j < this.to) {
      const c = this.src[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '"') return j + 1;
      if (c === '$' && this.src[j + 1] === '(') { const k = this.matchParen(j + 2); if (k < 0) return -1; j = k + 1; continue; }
      j++;
    }
    return -1;
  }

  nested(start: number, end: number, kind: Part['kind'], partStart: number, partEnd: number): Part {
    const raw = this.src.slice(partStart, partEnd);
    if (this.depth >= MAX_DEPTH) {
      this.diags.push({ severity: 'warning', message: 'Nesting too deep; inner content not analysed.', start: partStart, end: partEnd });
      return { kind, start: partStart, end: partEnd, raw };
    }
    const inner = parseBashRange(this.src, start, end, this.depth + 1);
    this.diags.push(...inner.diagnostics);
    return { kind, start: partStart, end: partEnd, raw, inner };
  }

  readVariable(parts: Part[]): void {
    const s = this.i;
    if (this.peek(1) === '{') {
      const k = this.src.indexOf('}', this.i + 2);
      if (k < 0 || k >= this.to) {
        this.diags.push({ severity: 'error', message: 'Unclosed ${ parameter expansion.', start: s, end: this.to });
        this.i = this.to;
      } else this.i = k + 1;
    } else if (/[A-Za-z_]/.test(this.peek(1))) {
      this.i++;
      while (/[A-Za-z0-9_]/.test(this.peek())) this.i++;
    } else if (/[0-9@*#?$!-]/.test(this.peek(1))) this.i += 2;
    else { this.i++; parts.push({ kind: 'literal', start: s, end: this.i, raw: '$' }); return; }
    parts.push({ kind: 'variable', start: s, end: this.i, raw: this.src.slice(s, this.i) });
  }

  /** The regular expression after `=~`: it may contain `(`, `|` and quoted text. */
  readPattern(): Word {
    const start = this.i;
    let depth = 0;
    while (!this.eof()) {
      const c = this.peek();
      if (c === '\\') { this.i = Math.min(this.i + 2, this.to); continue; }
      if (c === "'" || c === '"') { const k = c === '"' ? this.skipDouble(this.i + 1) : this.src.indexOf("'", this.i + 1) + 1; if (k > 0 && k <= this.to) { this.i = k; continue; } }
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (/\s/.test(c) && depth <= 0 || c === '\n') break;
      this.i++;
    }
    const raw = this.src.slice(start, this.i);
    return { start, end: this.i, raw, value: raw, quoted: false, parts: [{ kind: 'literal', start, end: this.i, raw }] };
  }

  readWord(): Word {
    const start = this.i;
    const parts: Part[] = [];
    let value = '';
    let quoted = false;
    let lit = -1;
    const flushLit = () => {
      if (lit >= 0) { parts.push({ kind: /[*?[]/.test(this.src.slice(lit, this.i)) ? 'glob' : 'literal', start: lit, end: this.i, raw: this.src.slice(lit, this.i) }); lit = -1; }
    };
    // {{placeholder}} as used in tldr examples
    while (!this.eof()) {
      const c = this.peek();
      // name=(one two): a list of values
      if (c === '(' && !quoted && /^[A-Za-z_]\w*(\[[^\]]*\])?\+?=$/.test(value)) {
        const close = this.matchParen(this.i + 1);
        if (close >= 0) { flushLit(); parts.push({ kind: 'literal', start: this.i, end: close + 1, raw: this.src.slice(this.i, close + 1) }); value += this.src.slice(this.i, close + 1); this.i = close + 1; continue; }
      }
      if (WORD_END.test(c)) {
        if (c === '<' && this.peek(1) === '(' && this.i === start) { /* process substitution as a word */ }
        else if (c === '>' && this.peek(1) === '(' && this.i === start) { /* >(...) */ }
        else break;
        flushLit();
        const close = this.matchParen(this.i + 2);
        if (close < 0) { this.diags.push({ severity: 'error', message: 'Unclosed process substitution.', start: this.i, end: this.to }); this.i = this.to; break; }
        parts.push(this.nested(this.i + 2, close, 'procsubst', this.i, close + 1));
        value += this.src.slice(this.i, close + 1);
        this.i = close + 1;
        continue;
      }
      if (c === '{' && this.peek(1) === '{') {
        const k = this.src.indexOf('}}', this.i + 2);
        if (k >= 0 && k < this.to) {
          flushLit();
          parts.push({ kind: 'placeholder', start: this.i, end: k + 2, raw: this.src.slice(this.i, k + 2) });
          value += this.src.slice(this.i + 2, k);
          this.i = k + 2;
          continue;
        }
      }
      if (c === '\\') {
        flushLit();
        const s = this.i;
        this.i = Math.min(this.i + 2, this.to);
        parts.push({ kind: 'escape', start: s, end: this.i, raw: this.src.slice(s, this.i) });
        value += this.src[s + 1] === '\n' ? '' : (this.src[s + 1] ?? '');
        continue;
      }
      if (c === "'") {
        flushLit(); quoted = true;
        const k = this.src.indexOf("'", this.i + 1);
        const s = this.i;
        if (k < 0 || k >= this.to) {
          this.diags.push({ severity: 'error', message: 'Unclosed single quote.', start: s, end: this.to });
          this.i = this.to;
        } else this.i = k + 1;
        parts.push({ kind: 'single', start: s, end: this.i, raw: this.src.slice(s, this.i) });
        value += this.src.slice(s + 1, k < 0 ? this.to : k);
        continue;
      }
      if (c === '"') {
        flushLit(); quoted = true;
        const s = this.i;
        const k = this.skipDouble(this.i + 1);
        if (k < 0) {
          this.diags.push({ severity: 'error', message: 'Unclosed double quote.', start: s, end: this.to });
          this.i = this.to;
        } else this.i = k;
        const part: Part = { kind: 'double', start: s, end: this.i, raw: this.src.slice(s, this.i) };
        // substitutions inside double quotes
        const body = this.src.slice(s, this.i);
        const m = body.indexOf('$(');
        if (m >= 0 && k >= 0) {
          const open = s + m + 2;
          const close = this.matchParen(open);
          if (close > 0 && close < this.i) part.inner = parseBashRange(this.src, open, close, this.depth + 1);
        }
        parts.push(part);
        value += this.src.slice(s + 1, k < 0 ? this.to : k - 1);
        continue;
      }
      if (c === '$' && this.peek(1) === '(') {
        flushLit();
        const arith = this.peek(2) === '(';
        const close = this.matchParen(this.i + 2);
        if (close < 0) { this.diags.push({ severity: 'error', message: 'Unclosed $( command substitution.', start: this.i, end: this.to }); this.i = this.to; break; }
        if (arith) parts.push({ kind: 'arith', start: this.i, end: close + 1, raw: this.src.slice(this.i, close + 1) });
        else parts.push(this.nested(this.i + 2, close, 'subst', this.i, close + 1));
        value += this.src.slice(this.i, close + 1);
        this.i = close + 1;
        continue;
      }
      if (c === '`') {
        flushLit();
        const k = this.src.indexOf('`', this.i + 1);
        if (k < 0 || k >= this.to) { this.diags.push({ severity: 'error', message: 'Unclosed backtick substitution.', start: this.i, end: this.to }); this.i = this.to; break; }
        parts.push(this.nested(this.i + 1, k, 'backtick', this.i, k + 1));
        value += this.src.slice(this.i, k + 1);
        this.i = k + 1;
        continue;
      }
      if (c === '$') { flushLit(); const s = this.i; this.readVariable(parts); value += this.src.slice(s, this.i); continue; }
      if (lit < 0) lit = this.i;
      value += c;
      this.i++;
    }
    flushLit();
    return { start, end: this.i, raw: this.src.slice(start, this.i), value, quoted, parts };
  }
}

export function parseBash(src: string): Script {
  return parseBashRange(src, 0, src.length, 0);
}

export function parseBashRange(src: string, from: number, to: number, depth: number): Script {
  const sc = new Scanner(src, from, to, depth);
  const items: Item[] = [];
  let cmd: SimpleCommand | null = null;
  let expectCommand = true;
  let afterFor = false;
  let inList = false;
  /** Open `case` statements, innermost last: which part comes next. */
  const cases: ('word' | 'in' | 'pattern' | 'body')[] = [];
  /** Here-documents whose text begins after this line. */
  let heres: { end: string; tabs: boolean }[] = [];
  const finish = () => { if (cmd) { cmd.end = Math.max(cmd.end, ...[...cmd.words, ...cmd.assignments, ...cmd.redirects.map(r => r.target ?? r.op)].map(w => w.end)); items.push(cmd); cmd = null; } };
  const ensure = (start: number): SimpleCommand => (cmd ??= { kind: 'command', start, end: start, assignments: [], words: [], redirects: [] });

  while (!sc.eof()) {
    const c = sc.peek();
    if (c === ' ' || c === '\t' || c === '\r') { sc.i++; continue; }
    if (c === '\\' && sc.peek(1) === '\n') { sc.i += 2; continue; }
    if (c === '#' && (sc.i === from || /\s/.test(src[sc.i - 1]))) {
      finish();
      const nl = src.indexOf('\n', sc.i);
      const end = nl < 0 || nl > to ? to : nl;
      items.push({ kind: 'comment', raw: src.slice(sc.i, end), start: sc.i, end });
      sc.i = end;
      continue;
    }
    // Documentation placeholder such as <file location> (not a redirection).
    const ph = /^<[A-Za-z][A-Za-z0-9_ -]*[A-Za-z0-9_]>(?=\s|$)/.exec(src.slice(sc.i, to));
    if (ph && (ph[0].includes(' ') || ((cmd as SimpleCommand | null)?.words.length ?? 0) > 0)) {
      const s = sc.i;
      sc.i += ph[0].length;
      const w: Word = { start: s, end: sc.i, raw: ph[0], value: ph[0].slice(1, -1), quoted: false, parts: [{ kind: 'placeholder', start: s, end: sc.i, raw: ph[0] }] };
      if (!ph[0].includes(' ')) sc.diags.push({ severity: 'info', message: `'${ph[0]}' was read as a placeholder. If you meant input/output redirection, add spaces: < file.`, start: s, end: sc.i });
      ensure(s).words.push(w);
      expectCommand = false;
      continue;
    }
    const part = cases[cases.length - 1];
    if (part === 'pattern' && !/^\n/.test(c) && !/^esac(?![\w-])/.test(src.slice(sc.i, sc.i + 5))) {
      const open = sc.i;
      if (c === '(') sc.i++;
      let depth = 0;
      while (!sc.eof() && !(depth === 0 && /[\s)]/.test(sc.peek()) && (sc.peek() === ')' || sc.peek() === '\n'))) {
        const s = sc.i;
        if (/\s/.test(sc.peek())) { sc.i++; continue; }
        if (sc.peek() === '|') { sc.i++; items.push({ kind: 'op', raw: '|', start: s, end: sc.i, as: 'operator', text: 'Or: another pattern.' }); continue; }
        while (!sc.eof() && !(depth === 0 && /[\s|)]/.test(sc.peek()))) {
          const q = sc.peek();
          if (q === '\\') { sc.i = Math.min(sc.i + 2, to); continue; }
          if (q === "'" || q === '"') { const k = q === '"' ? sc.skipDouble(sc.i + 1) : src.indexOf("'", sc.i + 1) + 1; if (k > 0 && k <= to) { sc.i = k; continue; } }
          if (q === '(') depth++; else if (q === ')') depth--;
          sc.i++;
        }
        const raw = src.slice(s, sc.i);
        items.push({ kind: 'word', raw, start: s, end: sc.i, as: /[*?[]/.test(raw) ? 'glob' : 'argument', text: raw === '*' ? 'Matches everything: the branch for all other cases.' : 'Pattern: this branch runs if the value matches it.' });
      }
      if (sc.peek() === ')') { items.push({ kind: 'op', raw: ')', start: sc.i, end: sc.i + 1, as: 'operator', text: 'Ends the pattern. The commands of the branch follow.' }); sc.i++; }
      else sc.diags.push({ severity: 'error', message: 'A `)` is missing after the pattern.', start: open, end: Math.max(sc.i, open + 1) });
      cases[cases.length - 1] = 'body';
      expectCommand = true;
      continue;
    }
    const rest = src.slice(sc.i, Math.min(to, sc.i + 8));
    const rm = REDIRECT_RE.exec(rest);
    if (rm && !(rm[2] === '<' && sc.peek(rm[0].length) === '(') && !(rm[2] === '>' && sc.peek(rm[0].length) === '(' && !rm[1])) {
      const op: Token = { kind: 'op', raw: rm[0], start: sc.i, end: sc.i + rm[0].length };
      sc.i = op.end;
      while (sc.peek() === ' ' || sc.peek() === '\t') sc.i++;
      const r: Redirect = { op };
      if (/[&]/.test(rm[2]) && /^\d|-/.test(sc.peek())) {
        const s = sc.i;
        while (/[\d-]/.test(sc.peek())) sc.i++;
        r.target = { start: s, end: sc.i, raw: src.slice(s, sc.i), value: src.slice(s, sc.i), quoted: false, parts: [{ kind: 'literal', start: s, end: sc.i, raw: src.slice(s, sc.i) }] };
      } else if (!sc.eof() && (!WORD_END.test(sc.peek()) || /^[<>]\(/.test(src.slice(sc.i, sc.i + 2)))) r.target = sc.readWord();
      else sc.diags.push({ severity: 'error', message: `Redirection '${rm[0]}' has no target.`, start: op.start, end: op.end });
      ensure(op.start).redirects.push(r);
      if (rm[2].startsWith('<<') && rm[2] !== '<<<' && r.target?.value) heres.push({ end: r.target.value, tabs: rm[2] === '<<-' });
      continue;
    }
    // ((expression)): an arithmetic command, or the header of a C-style for loop.
    if (src.startsWith('((', sc.i) && !cmd && (expectCommand || afterFor)) {
      const end = arithEnd(src, sc.i, to);
      if (end > 0) {
        items.push({ kind: 'arith', raw: src.slice(sc.i, end), start: sc.i, end });
        sc.i = end;
        expectCommand = afterFor;
        afterFor = false;
        continue;
      }
    }
    const next = /^;;?&/.exec(src.slice(sc.i, sc.i + 3))?.[0];
    const op = part === 'body' && next ? next : CONTROL_OPS.find(o => src.startsWith(o, sc.i));
    // name() { ... }: the definition of a function.
    const own = cmd as SimpleCommand | null;
    if (op === '(' && own && own.words.length === 1 && !own.assignments.length && !own.redirects.length && !own.words[0].quoted) {
      const m = /^\([ \t]*\)/.exec(src.slice(sc.i, Math.min(to, sc.i + 20)));
      if (m) {
        const name = own.words[0];
        sc.i += m[0].length;
        items.push({ kind: 'keyword', raw: src.slice(name.start, sc.i), start: name.start, end: sc.i, as: 'keyword', text: `Defines the shell function \`${name.value.replace(/`/g, "'")}\`. The commands run when it is called.` });
        cmd = null;
        expectCommand = true;
        continue;
      }
    }
    if (op && !(op === '(' && cmd) ) {
      finish();
      items.push({ kind: 'op', raw: op, start: sc.i, end: sc.i + op.length });
      sc.i += op.length;
      if (part === 'body' && op.startsWith(';') && op !== ';') cases[cases.length - 1] = 'pattern';
      if (op === '\n') {
        for (const h of heres) {
          let p = sc.i, stop = -1;
          while (p < to) {
            const nl = src.indexOf('\n', p), e = nl < 0 || nl > to ? to : nl, line = src.slice(p, e).replace(/\r$/, '');
            if ((h.tabs ? line.replace(/^\t+/, '') : line) === h.end) { stop = p; break; }
            p = e + 1;
          }
          const body = stop < 0 ? to : stop;
          if (src.slice(sc.i, body).trim()) items.push({ kind: 'word', raw: src.slice(sc.i, body), start: sc.i, end: body, as: 'string', text: 'Text of the here-document.' });
          if (stop < 0) { if (sc.i < to) sc.diags.push({ severity: 'warning', message: `The here-document has no end: a line with only '${h.end}'.`, start: sc.i, end: to }); sc.i = to; break; }
          const nl = src.indexOf('\n', stop), e = nl < 0 || nl > to ? to : nl;
          items.push({ kind: 'word', raw: src.slice(stop, e), start: stop, end: e, as: 'keyword', text: 'Ends the here-document.' });
          sc.i = e;
        }
        heres = [];
      }
      expectCommand = true;
      inList = false;
      continue;
    }
    const test = (cmd as SimpleCommand | null)?.words;
    const w = test?.[test.length - 1]?.raw === '=~' ? sc.readPattern() : sc.readWord();
    if (w.end === w.start) { sc.i++; continue; } // safety: never loop forever
    if (part === 'word') {
      items.push({ kind: 'word', raw: w.raw, start: w.start, end: w.end, as: w.quoted ? 'string' : 'argument', text: 'Value to compare with the patterns.' });
      cases[cases.length - 1] = 'in';
      continue;
    }
    if (part === 'in' && w.raw === 'in') {
      items.push({ kind: 'keyword', raw: w.raw, start: w.start, end: w.end, as: 'keyword', text: 'Introduces the patterns.' });
      cases[cases.length - 1] = 'pattern';
      continue;
    }
    if (expectCommand && !w.quoted && RESERVED.has(w.raw)) {
      finish();
      items.push({ kind: 'keyword', raw: w.raw, start: w.start, end: w.end });
      afterFor = w.raw === 'for' || w.raw === 'select';
      expectCommand = !afterFor && w.raw !== 'case';
      if (w.raw === 'case') cases.push('word');
      if (w.raw === 'esac') cases.pop();
      continue;
    }
    if (!cmd && afterFor) {
      items.push({ kind: 'keyword', raw: w.raw, start: w.start, end: w.end });
      afterFor = false;
      expectCommand = false;
      continue;
    }
    if (inList) { items.push({ kind: 'word', raw: w.raw, start: w.start, end: w.end }); continue; }
    if (!expectCommand && !cmd && (w.raw === 'in' || w.raw === 'do')) {
      items.push({ kind: 'keyword', raw: w.raw, start: w.start, end: w.end });
      expectCommand = w.raw === 'do';
      inList = w.raw === 'in';
      continue;
    }
    const target = ensure(w.start);
    if (target.words.length === 0 && /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(w.raw)) target.assignments.push(w);
    else target.words.push(w);
    expectCommand = false;
  }
  finish();
  checkStructure(items, sc.diags);
  return { items, diagnostics: sc.diags };
}

/** Index after the `))` that closes the `((` at i, or -1 if this is not an arithmetic command. */
function arithEnd(src: string, i: number, to: number): number {
  let depth = 0;
  for (let k = i; k < to; k++) {
    if (src[k] === '(') depth++;
    else if (src[k] === ')' && --depth === 1) return src[k + 1] === ')' && k + 1 < to ? k + 2 : -1;
  }
  return -1;
}

function checkStructure(items: Item[], diags: Diagnostic[]) {
  const pairs: Record<string, string> = { if: 'fi', case: 'esac', do: 'done', '(': ')', '{': '}' };
  const stack: Token[] = [];
  let prevOp: Token | null = null;
  for (const it of items) {
    if (it.kind === 'command') { prevOp = null; continue; }
    if (it.kind === 'comment') continue;
    if (it.text) { prevOp = null; continue; }
    if (pairs[it.raw]) stack.push(it);
    else if (Object.values(pairs).includes(it.raw)) {
      const top = stack.pop();
      if (!top || pairs[top.raw] !== it.raw) diags.push({ severity: 'error', message: `Unexpected '${it.raw}'.`, start: it.start, end: it.end });
    }
    if (it.kind === 'op' && ['|', '||', '&&', '|&'].includes(it.raw)) {
      if (prevOp || items[0] === it) diags.push({ severity: 'error', message: `'${it.raw}' is missing a command on its left side.`, start: it.start, end: it.end });
      prevOp = it;
    } else if (it.kind === 'op' && it.raw !== '\n') prevOp = null;
  }
  const last = [...items].reverse().find(i => i.kind !== 'comment' && !(i.kind === 'op' && i.raw === '\n'));
  if (last && last.kind === 'op' && ['|', '||', '&&', '|&'].includes(last.raw)) diags.push({ severity: 'error', message: `'${last.raw}' is missing a command on its right side.`, start: last.start, end: last.end });
  for (const t of stack) diags.push({ severity: 'error', message: `'${t.raw}' is never closed (expected '${pairs[t.raw]}').`, start: t.start, end: t.end });
}
