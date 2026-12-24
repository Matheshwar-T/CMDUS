/** Command knowledge schema. Mirrors data/schemas/command.schema.json. */
import type { Environment, RiskTag } from '../engine/types';

export type ArgType =
  | 'path' | 'file' | 'directory' | 'pattern' | 'regex' | 'text' | 'url' | 'host' | 'user-host'
  | 'number' | 'mode' | 'umask' | 'perm' | 'owner' | 'acl' | 'attributes' | 'capabilities' | 'stat-format' | 'image' | 'command' | 'name' | 'port' | 'sed' | 'any';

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
  /** What a value in the same word can look like (regular expression). Other letters after it are further options: perl -0777ne. */
  valuePattern?: string;
  /** The value may be left out; the next word is the value only if it is a number (make -j 8). */
  optionalNumber?: boolean;
  /** The value may be left out; the next word is the value unless it is an option (vite --host --port 80). */
  optionalValue?: boolean;
  /** The option takes all words up to the next option (robocopy /xf a b). */
  manyValues?: boolean;
  /** All words after the option are a command of their own (nix develop -c make test). */
  restCommand?: boolean;
  /** `--no-x` turns the option `--x` off. */
  negatable?: boolean;
}

export interface ArgSpec {
  name: string;
  type: ArgType;
  description: string;
  variadic?: boolean;
  optional?: boolean;
  /** Applies only when no subcommand was given, e.g. `yarn <script>`. */
  topLevel?: boolean;
  /** For a leading argument: it is recognized by this start, e.g. + in `cargo +nightly`. */
  startsWith?: string;
  /** Receives the words after `--`. */
  afterDashes?: boolean;
  /** Known values, e.g. Maven phases. */
  values?: Record<string, string | { description: string; risks?: RiskTag[] }>;
}

export interface CommandSpec {
  /** Optional argument before the subcommand and options, as in `cargo +nightly build`. */
  leadingArg?: ArgSpec;
  /** Options after the first argument belong to the program that is started, as in `dart run app.dart --name x`. */
  programArgs?: boolean;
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
  /** Options that several subcommands share, by the names in their `optionsFrom`. */
  optionGroups?: Record<string, OptionSpec[]>;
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
  /** Windows program that reads - and / alike. */
  anySwitch?: boolean;
  /** Options without a value can be followed by `true` or `false`, as in `tsc --strict false`. */
  booleanValues?: boolean;
  verification: { status: 'curated' | 'imported'; source: string; lastVerified: string };
}

export interface SubSpec {
  /** Other names, e.g. `del` for `helm uninstall`. */
  aliases?: string[];
  /** Optional argument before the subcommand, as in `dotnet sln app.sln add x.csproj`. */
  leadingArg?: ArgSpec;
  /** Options after the first argument belong to the program that is started, as in `dart run app.dart --name x`. */
  programArgs?: boolean;
  title?: string;
  description: string;
  synopsis?: string[];
  options?: OptionSpec[];
  /** Names of `optionGroups` of the program. Options of the subcommand itself come first. */
  optionsFrom?: string[];
  args?: ArgSpec[];
  subcommands?: Record<string, SubSpec>;
  risks?: RiskTag[];
  docs?: string;
}
