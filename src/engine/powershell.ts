/**
 * PowerShell tokenizer/parser for pipelines of commands. Handles -Parameters,
 * -Param:value, quoting (' " and backtick escapes), $variables, $(subexpr),
 * { script blocks } (parsed recursively), @(...) arrays, comparison operators,
 * statement separators and redirects.
 */
import type { Diagnostic } from './types';
import { MAX_DEPTH, type Item, type Part, type Script, type SimpleCommand, type Word } from './script';

const OPS = ['&&', '||', '|', ';', '\n'];
const REDIR = /^(\d|\*)?(>>|>)(&\d)?/;

function matchBrace(src: string, open: number, to: number, o: string, c: string): number {
  let d = 0;
  for (let j = open; j < to; j++) {
    const ch = src[j];
    if (ch === '`') { j++; continue; }
    if (ch === "'" || ch === '"') { const k = src.indexOf(ch, j + 1); if (k < 0 || k >= to) return -1; j = k; continue; }
    if (ch === o) d++;
    else if (ch === c && --d === 0) return j;
  }
  return -1;
}

export function parsePowerShell(src: string): Script {
  return parseRange(src, 0, src.length, 0);
}

function parseRange(src: string, from: number, to: number, depth: number): Script {
  const diags: Diagnostic[] = [];
  const items: Item[] = [];
  let cmd: SimpleCommand | null = null;
  let i = from;
  const finish = () => { if (cmd) { items.push(cmd); cmd = null; } };
  const ensure = (s: number) => (cmd ??= { kind: 'command', start: s, end: s, assignments: [], words: [], redirects: [] });

  const group = (kind: Part['kind'], open: string, close: string, startAt: number, bodyFrom: number): Part | null => {
    const k = matchBrace(src, bodyFrom - 1, to, open, close);
    if (k < 0) { diags.push({ severity: 'error', message: `Unclosed '${open}'.`, start: startAt, end: to }); i = to; return null; }
    const part: Part = { kind, start: startAt, end: k + 1, raw: src.slice(startAt, k + 1) };
    if (depth < MAX_DEPTH) { part.inner = parseRange(src, bodyFrom, k, depth + 1); diags.push(...part.inner.diagnostics); }
    i = k + 1;
    return part;
  };

  const readWord = (): Word => {
    const start = i;
    const parts: Part[] = [];
    let value = '';
    let quoted = false;
    let lit = -1;
    const flush = () => { if (lit >= 0) { parts.push({ kind: /[*?]/.test(src.slice(lit, i)) ? 'glob' : 'literal', start: lit, end: i, raw: src.slice(lit, i) }); lit = -1; } };
    while (i < to) {
      const c = src[i];
      if (/[\s|;]/.test(c) || (c === '}' || c === ')')) break;
      if (c === '`') { flush(); parts.push({ kind: 'escape', start: i, end: Math.min(i + 2, src.length), raw: src.slice(i, i + 2) }); value += src[i + 1] ?? ''; i = Math.min(i + 2, src.length); continue; }
      if (c === "'" || c === '"') {
        flush(); quoted = true;
        const s = i;
        let k = i + 1;
        while (k < to) {
          if (src[k] === c) { if (src[k + 1] === c) { k += 2; continue; } break; }
          k += c === '"' && src[k] === '`' && k + 1 < src.length ? 2 : 1;
        }
        if (k >= to) { diags.push({ severity: 'error', message: `Unclosed ${c === '"' ? 'double' : 'single'} quote.`, start: s, end: to }); i = to; }
        else i = k + 1;
        parts.push({ kind: c === '"' ? 'double' : 'single', start: s, end: i, raw: src.slice(s, i) });
        value += src.slice(s + 1, k >= to ? to : k);
        continue;
      }
      // {{placeholder}} from tldr examples; a real nested block starts with a space.
      const ph = c === '{' ? /^\{\{(?!\s)[^{}\n]+\}\}/.exec(src.slice(i, to)) : null;
      if (ph) { flush(); parts.push({ kind: 'placeholder', start: i, end: i + ph[0].length, raw: ph[0] }); value += ph[0]; i += ph[0].length; continue; }
      if (c === '{') { flush(); const p = group('scriptblock', '{', '}', i, i + 1); if (p) { parts.push(p); value += p.raw; } continue; }
      if ((c === '$' || c === '@') && src[i + 1] === '(') { flush(); const p = group('subst', '(', ')', i, i + 2); if (p) { parts.push(p); value += p.raw; } continue; }
      if (c === '(') { flush(); const p = group('subst', '(', ')', i, i + 1); if (p) { parts.push(p); value += p.raw; } continue; }
      if (c === '$') {
        flush();
        const m = /^\$(\{[^}]*\}|[\w:]+|[$?^_])/.exec(src.slice(i, to));
        const len = m ? m[0].length : 1;
        parts.push({ kind: 'variable', start: i, end: i + len, raw: src.slice(i, i + len) });
        value += src.slice(i, i + len);
        i += len;
        continue;
      }
      if (lit < 0) lit = i;
      value += c;
      i++;
    }
    flush();
    return { start, end: i, raw: src.slice(start, i), value, quoted, parts };
  };

  while (i < to) {
    const c = src[i];
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '#') {
      const nl = src.indexOf('\n', i);
      const end = nl < 0 || nl > to ? to : nl;
      finish();
      items.push({ kind: 'comment', raw: src.slice(i, end), start: i, end });
      i = end;
      continue;
    }
    if (c === '}' || c === ')') { diags.push({ severity: 'error', message: `Unexpected '${c}'.`, start: i, end: i + 1 }); i++; continue; }
    const rm = REDIR.exec(src.slice(i, i + 5));
    if (rm) {
      const op = { kind: 'op' as const, raw: rm[0], start: i, end: i + rm[0].length };
      i = op.end;
      while (src[i] === ' ') i++;
      const target = rm[3] ? undefined : i < to ? readWord() : undefined;
      if (!target && !rm[3]) diags.push({ severity: 'error', message: `Redirection '${rm[0]}' has no target.`, start: op.start, end: op.end });
      ensure(op.start).redirects.push({ op, target });
      continue;
    }
    const op = OPS.find(o => src.startsWith(o, i));
    if (op) { finish(); items.push({ kind: 'op', raw: op, start: i, end: i + op.length }); i += op.length; continue; }
    const w = readWord();
    if (w.end === w.start) { i++; continue; }
    const t = ensure(w.start);
    t.words.push(w);
    t.end = w.end;
  }
  finish();
  for (const it of items) if (it.kind === 'command') it.end = Math.max(it.end, ...it.redirects.map(r => (r.target ?? r.op).end));
  const last = [...items].reverse().find(x => x.kind !== 'comment');
  if (last && last.kind === 'op' && last.raw === '|') diags.push({ severity: 'error', message: "'|' is missing a command on its right side.", start: last.start, end: last.end });
  return { items, diagnostics: diags };
}
