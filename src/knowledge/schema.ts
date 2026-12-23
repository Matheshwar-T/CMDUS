/** Command knowledge schema. Mirrors data/schemas/command.schema.json. */
import type { Environment, RiskTag } from '../engine/types';

export type ArgType =
  | 'path' | 'file' | 'directory' | 'pattern' | 'regex' | 'text' | 'url' | 'host' | 'user-host'
  | 'number' | 'mode' | 'image' | 'command' | 'name' | 'port' | 'any';

export interface OptionSpec {
  /** Every spelling: ["-l", "--long"] or ["/A"] or ["-Path"]. */
  flags: string[];
  /** Name of the value this option takes, if any. */
  arg?: string;
  argType?: ArgType;
  /** Names of further values the option consumes after `arg`, e.g. jq's `--arg name value`. */
  moreArgs?: { name: string; type: ArgType }[];
  description: string;
  risks?: RiskTag[];
  /** The value is written directly after the flag (-Xmx2g). `also`: a separate word works too (mvn -D name). */
  attached?: 'only' | 'also';
}

export interface ArgSpec {
  name: string;
  type: ArgType;
  description: string;
  variadic?: boolean;
  optional?: boolean;
  /** Applies only when no subcommand was given, e.g. `yarn <script>`. */
  topLevel?: boolean;
  /** Known values, e.g. Maven phases. */
  values?: Record<string, string | { description: string; risks?: RiskTag[] }>;
}

export interface CommandSpec {
  name: string;
  aliases?: string[];
  title: string;
  description: string;
  synopsis?: string[];
  envs: Environment[];
  platforms: string[];
  /** e.g. "GNU coreutils", "Windows", "PowerShell 7" */
  implementation?: string;
  category: string;
  options?: OptionSpec[];
  args?: ArgSpec[];
  subcommands?: Record<string, SubSpec>;
  /** Interpreter modules, e.g. python -m venv. */
  modules?: Record<string, SubSpec>;
  risks?: RiskTag[];
  privileges?: string;
  examples?: { command: string; description: string; output?: string }[];
  mistakes?: string[];
  related?: string[];
  docs?: string;
  /** Combined short flags such as -lah are legal. Defaults to true for posix. */
  combinable?: boolean;
  /** Options are case-insensitive (cmd, powershell). */
  caseInsensitive?: boolean;
  verification: { status: 'curated' | 'imported'; source: string; lastVerified: string };
}

export interface SubSpec {
  title?: string;
  description: string;
  synopsis?: string[];
  options?: OptionSpec[];
  args?: ArgSpec[];
  subcommands?: Record<string, SubSpec>;
  risks?: RiskTag[];
  docs?: string;
}
