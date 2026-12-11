/** Shared intermediate representation for every parser adapter. */

export type Environment = 'bash' | 'powershell' | 'cmd' | 'sql';

export type SyntaxKind =
  | 'program' | 'subcommand' | 'option' | 'option-value' | 'argument' | 'path' | 'path-part'
  | 'operator' | 'pipe' | 'redirect' | 'variable' | 'assignment' | 'substitution' | 'string'
  | 'keyword' | 'comment' | 'glob' | 'url' | 'number' | 'placeholder' | 'scriptblock'
  | 'identifier' | 'clause' | 'unknown';

export type Confidence = 'verified' | 'structural' | 'inferred' | 'unknown';

export interface Diagnostic {
  severity: 'error' | 'warning' | 'info';
  message: string;
  start: number;
  end: number;
}

export interface SyntaxNode {
  id: string;
  kind: SyntaxKind;
  raw: string;
  start: number;
  end: number;
  parent?: string;
  children: SyntaxNode[];
  /** Name of the program this node belongs to (command context). */
  command?: string;
  role?: string;
  explanation?: string;
  confidence: Confidence;
  docUrl?: string;
}

export type RiskTag =
  | 'read-only' | 'network' | 'file-modification' | 'system-modification'
  | 'elevated' | 'data-loss' | 'privacy' | 'unknown';

export interface CommandSummary {
  program: string;
  start: number;
  end: number;
  title?: string;
  description?: string;
  known: boolean;
  docUrl?: string;
  related: string[];
  risks: RiskTag[];
}

export interface EnvironmentGuess {
  env: Environment;
  score: number;
  reason: string;
}

export interface Explanation {
  source: string;
  env: Environment;
  candidates: EnvironmentGuess[];
  nodes: SyntaxNode[];
  commands: CommandSummary[];
  diagnostics: Diagnostic[];
  risks: RiskTag[];
  secrets: { kind: string; start: number; end: number }[];
  /** Plain-language narration of control flow (pipes, &&, ||, ;). */
  flow: string[];
}
