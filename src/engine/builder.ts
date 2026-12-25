/** Node builder shared by the language explainers. */
import type { CommandSummary, Confidence, Diagnostic, RiskTag, SyntaxKind, SyntaxNode } from './types';

export interface Out { nodes: SyntaxNode[]; diagnostics: Diagnostic[]; /** Shell commands inside of the text. */ programs?: CommandSummary[]; risks?: RiskTag[]; flow?: string[] }

export class Builder {
  nodes: SyntaxNode[] = [];
  diagnostics: Diagnostic[] = [];
  /** Nesting of inline collections; deeper than MAX_DEPTH they are shown whole. */
  depth = 0;
  private n = 0;
  constructor(readonly src: string) {}
  /** Adds a node; surrounding whitespace is trimmed off its range. */
  add(kind: SyntaxKind, start: number, end: number, text: string, parent?: SyntaxNode, confidence: Confidence = 'verified'): SyntaxNode | undefined {
    while (start < end && /\s/.test(this.src[start])) start++;
    while (end > start && /\s/.test(this.src[end - 1])) end--;
    if (start >= end) return undefined;
    const node: SyntaxNode = { id: `n${this.n++}`, kind, start, end, raw: this.src.slice(start, end), explanation: text, confidence, children: [], parent: parent?.id };
    (parent ? parent.children : this.nodes).push(node);
    return node;
  }
  error(message: string, start: number, end: number) { this.diagnostics.push({ severity: 'error', message, start, end }); }
  warn(message: string, start: number, end: number) { this.diagnostics.push({ severity: 'warning', message, start, end }); }
  lineEnd(i: number) { const e = this.src.indexOf('\n', i); return e < 0 ? this.src.length : e; }
}

export const code = (s: string) => `\`${s.replace(/`/g, "'").replace(/\s+/g, ' ').trim().slice(0, 80)}\``;
