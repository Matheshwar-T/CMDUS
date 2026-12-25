/** Shared intermediate representation for every parser adapter. */

export type Environment = 'bash' | 'powershell' | 'cmd' | 'sql' | 'dockerfile' | 'json' | 'yaml' | 'toml' | 'html' | 'css' | 'javascript' | 'vue' | 'nix' | 'lua' | 'vim' | 'arduino' | 'markdown' | 'regex' | 'keys' | 'git' | 'tmux' | 'systemd' | 'nginx' | 'mysql' | 'redis';
/** Every environment, for menus and for validating stored settings. */
export const ENV_LABELS: Record<Environment, string> = {
  bash: 'Bash / POSIX / Zsh', powershell: 'PowerShell', cmd: 'Windows CMD', sql: 'SQL', dockerfile: 'Dockerfile', json: 'JSON', yaml: 'YAML', toml: 'TOML', html: 'HTML', css: 'CSS', javascript: 'JavaScript / TypeScript (React)', vue: 'Vue component', nix: 'Nix', lua: 'Lua', vim: 'Vim', arduino: 'Arduino (C++)', markdown: 'Markdown', regex: 'Regular expression', keys: 'Key sequence', git: 'Git files (.gitignore, .gitconfig, .gitattributes)', tmux: 'tmux (.tmux.conf)', systemd: 'systemd unit file', nginx: 'Nginx configuration', mysql: 'MySQL', redis: 'Redis',
};

export type SyntaxKind =
  | 'program' | 'subcommand' | 'option' | 'option-value' | 'argument' | 'path' | 'path-part'
  | 'operator' | 'pipe' | 'redirect' | 'variable' | 'assignment' | 'substitution' | 'string'
  | 'keyword' | 'type' | 'comment' | 'glob' | 'url' | 'number' | 'placeholder' | 'scriptblock'
  | 'identifier' | 'clause' | 'unknown';

/** `tldr`: taken from an imported tldr page (its description or an example that uses the part). */
export type Confidence = 'verified' | 'tldr' | 'structural' | 'inferred' | 'unknown';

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
  /** Imported page the description comes from, when there is no curated spec. */
  page?: string;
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
  /** What the whole input does, when it matches an imported example. */
  meaning?: { text: string; page: string };
}
