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
      } else if (!sc.eof() && !WORD_END.test(sc.peek())) r.target = sc.readWord();
      else sc.diags.push({ severity: 'error', message: `Redirection '${rm[0]}' has no target.`, start: op.start, end: op.end });
      ensure(op.start).redirects.push(r);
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
    const op = CONTROL_OPS.find(o => src.startsWith(o, sc.i));
    if (op && !(op === '(' && cmd) ) {
      finish();
      items.push({ kind: 'op', raw: op, start: sc.i, end: sc.i + op.length });
      sc.i += op.length;
      expectCommand = true;
      inList = false;
      continue;
    }
    const w = sc.readWord();
    if (w.end === w.start) { sc.i++; continue; } // safety: never loop forever
    if (expectCommand && !w.quoted && RESERVED.has(w.raw)) {
      finish();
      items.push({ kind: 'keyword', raw: w.raw, start: w.start, end: w.end });
      afterFor = w.raw === 'for' || w.raw === 'select';
      expectCommand = !afterFor && w.raw !== 'case';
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
