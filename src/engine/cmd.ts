/** Windows CMD parser: commands, /switches, quoting, %VAR%, ^ escapes, & && || | and redirects. */
import type { Diagnostic } from './types';
import type { Item, Part, Script, SimpleCommand, Word } from './script';

const OPS = ['&&', '||', '&', '|', '\n', '(', ')'];
const REDIR = /^(\d?)(>>|>&|<&|>|<)/;

export function parseCmd(src: string): Script {
  const diags: Diagnostic[] = [];
  const items: Item[] = [];
  let cmd: SimpleCommand | null = null;
  let i = 0;
  const finish = () => { if (cmd) { items.push(cmd); cmd = null; } };
  const ensure = (s: number) => (cmd ??= { kind: 'command', start: s, end: s, assignments: [], words: [], redirects: [] });

  const readWord = (): Word => {
    const start = i;
    const parts: Part[] = [];
    let value = '';
    let quoted = false;
    let lit = -1;
    const flush = () => { if (lit >= 0) { parts.push({ kind: /[*?]/.test(src.slice(lit, i)) ? 'glob' : 'literal', start: lit, end: i, raw: src.slice(lit, i) }); lit = -1; } };
    while (i < src.length) {
      const c = src[i];
      // {{placeholder}} from tldr examples: | and spaces inside it are not syntax.
      const ph = c === '{' ? /^\{\{[^{}\n]+\}\}/.exec(src.slice(i)) : null;
      if (ph) { flush(); parts.push({ kind: 'placeholder', start: i, end: i + ph[0].length, raw: ph[0] }); value += ph[0]; i += ph[0].length; continue; }
      if (/[\s&|<>()]/.test(c)) break;
      // a "/" switch boundary: dir/a/b is valid CMD, but keep paths like C:/x intact
      if (c === '/' && i > start && cmd && (cmd as SimpleCommand).words.length === 0 && /^[a-z]+$/i.test(src.slice(start, i))) break;
      if (c === '^') { flush(); parts.push({ kind: 'escape', start: i, end: Math.min(i + 2, src.length), raw: src.slice(i, Math.min(i + 2, src.length)) }); value += src[i + 1] ?? ''; i = Math.min(i + 2, src.length); continue; }
      if (c === '"') {
        flush(); quoted = true;
        const k = src.indexOf('"', i + 1);
        const s = i;
        if (k < 0) { diags.push({ severity: 'error', message: 'Unclosed double quote.', start: s, end: src.length }); i = src.length; }
        else i = k + 1;
        parts.push({ kind: 'double', start: s, end: i, raw: src.slice(s, i) });
        value += src.slice(s + 1, k < 0 ? src.length : k);
        continue;
      }
      if (c === '%') {
        const m = /^%(~?[\w]*[\w#$]*%|[0-9*]|%~?[a-z])/i.exec(src.slice(i));
        if (m) { flush(); parts.push({ kind: 'variable', start: i, end: i + m[0].length, raw: m[0] }); value += m[0]; i += m[0].length; continue; }
      }
      if (lit < 0) lit = i;
      value += c;
      i++;
    }
    flush();
    return { start, end: i, raw: src.slice(start, i), value, quoted, parts };
  };

  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (!cmd && /^(rem\b|::)/i.test(src.slice(i))) {
      const nl = src.indexOf('\n', i);
      const end = nl < 0 ? src.length : nl;
      items.push({ kind: 'comment', raw: src.slice(i, end), start: i, end });
      i = end;
      continue;
    }
    const rm = REDIR.exec(src.slice(i, i + 4));
    if (rm) {
      const op = { kind: 'op' as const, raw: rm[0], start: i, end: i + rm[0].length };
      i = op.end;
      while (src[i] === ' ') i++;
      const target = i < src.length && !/[&|\n]/.test(src[i]) ? readWord() : undefined;
      if (!target) diags.push({ severity: 'error', message: `Redirection '${rm[0]}' has no target.`, start: op.start, end: op.end });
      ensure(op.start).redirects.push({ op, target });
      continue;
    }
    const op = OPS.find(o => src.startsWith(o, i));
    if (op) {
      finish();
      items.push({ kind: 'op', raw: op, start: i, end: i + op.length });
      i += op.length;
      continue;
    }
    const w = readWord();
    if (w.end === w.start) { i++; continue; }
    const t = ensure(w.start);
    t.words.push(w);
    t.end = w.end;
  }
  finish();
  for (const it of items) if (it.kind === 'command') it.end = Math.max(it.end, ...it.redirects.map(r => (r.target ?? r.op).end));
  return { items, diagnostics: diags };
}
