/** Neutral parse structures produced by every shell adapter (bash, cmd, powershell). */
import type { Confidence, Diagnostic, SyntaxKind } from './types';

export type PartKind =
  | 'literal' | 'single' | 'double' | 'escape' | 'variable' | 'subst' | 'backtick'
  | 'procsubst' | 'arith' | 'glob' | 'placeholder' | 'scriptblock';

export interface Part {
  kind: PartKind;
  start: number;
  end: number;
  raw: string;
  /** Parsed body of $(...), `...`, <(...), {...} */
  inner?: Script;
}

export interface Word {
  start: number;
  end: number;
  raw: string;
  /** Value after quote removal; expansions kept literally. */
  value: string;
  quoted: boolean;
  parts: Part[];
}

export interface Redirect {
  op: Token;
  target?: Word;
}

export interface SimpleCommand {
  kind: 'command';
  start: number;
  end: number;
  assignments: Word[];
  words: Word[];
  redirects: Redirect[];
}

export interface Token {
  kind: 'op' | 'keyword' | 'comment' | 'word' | 'arith';
  raw: string;
  start: number;
  end: number;
  /** A parser that knows the meaning gives it here. */
  as?: SyntaxKind;
  text?: string;
  conf?: Confidence;
  children?: Token[];
}

export type Item = SimpleCommand | Token;

export interface Script {
  items: Item[];
  diagnostics: Diagnostic[];
}

export const MAX_INPUT = 20000;
export const MAX_DEPTH = 16;

export function isCommand(i: Item): i is SimpleCommand {
  return i.kind === 'command';
}
