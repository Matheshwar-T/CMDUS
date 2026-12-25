/**
 * Semantic layer: turns a neutral Script (syntax) into explained SyntaxNodes
 * using command knowledge. Syntax parsing never looks at knowledge; this file
 * is the only place where "what does -r mean for this program" is decided.
 */
import { explainDockerfile } from './dockerfile';
import { explainLang, isKeySequence, isLang } from './langs';
import { mysql } from './mysql';
import { near } from './near';
import { redisSetting, redisWords, type RedisWord } from './redis';
import { findCommand, tmuxWords, COMMANDS as TMUX } from './tmux';
import { unitText, valueText as unitValue } from './systemd';
import { SECTIONS } from './systemddata';
import { calendarText, calendarWords, readCalendar, readSpan, readWhen, spanText } from './systemdtime';
import { lookup } from '../knowledge/core';
import type { ArgSpec, ArgType, CommandSpec, OptionSpec, SubSpec } from '../knowledge/schema';
import { parseBash } from './bash';
import { cmdVariable, parseCmd } from './cmd';
import { detect } from './detect';
import { CATEGORIES, LIMITS, many, NEEDS_ROOT, partText, readPorts, readScripts, readTarget as readNetwork, readTime, SCANS, speedText, TCP_SCANS, TIMES, timeText } from './nmap';
import { hints as curlHints, readArgs, readValue } from './curl';
import { json } from './json';
import { READERS, hints as modeHints, parseMode, readAce, readStat, type Reading } from './mode';
import { explainPath, explainSpecial } from './values';
import { parsePowerShell } from './powershell';
import { explainSql } from './sql';
import { findSecrets } from './secrets';
import { code } from './builder';
import { Builder, type Out } from './builder';
import { lua } from './lua';
import { readRegex, type Flavor } from './regex';
import { sed, type Sed } from './sed';
import { SOCAT_OPTIONS, readSocat, type SocatAddress } from './socat';
import { findKey, checkSetting, readForward, readTarget, splitLine, valueText, type Side } from './ssh';
import { KEY_TYPES, SSHFS_OPTIONS } from './sshdata';
import { ex } from './vim';
import { gitFields, gitPath, gitPretty, gitRefspec, gitRev, isRange, settingRisk, settingText } from './git';
import { ghEndpoint, ghField, ghFields, ghSearch } from './gh';
import { FIELDS } from './ghdata';
import { jqFilter } from './jqfilter';
import { MAX_INPUT, isCommand, type Part, type Script, type SimpleCommand, type Token, type Word } from './script';
import type { CommandSummary, Confidence, Diagnostic, Environment, Explanation, RiskTag, SyntaxKind, SyntaxNode } from './types';

const OPERATOR_TEXT: Record<string, string> = {
  '|': 'Pipe: sends the standard output of the command on the left into the standard input of the command on the right.',
  '|&': 'Pipe both standard output and standard error into the next command.',
  '&&': 'AND list: runs the next command only if the previous one succeeded (exit status 0).',
  '||': 'OR list: runs the next command only if the previous one failed (non-zero exit status).',
  ';': 'Command separator: runs the next command after the previous one finishes, whatever its result.',
  '\n': 'Line break: separates commands like ;.',
  '&': 'Runs the preceding command in the background, so the shell does not wait for it.',
  '(': 'Starts a subshell group: the enclosed commands run in a child shell.',
  ')': 'Ends a subshell group.',
  ';;': 'Ends a case branch.',
  ';&': 'Ends a case branch and goes on with the commands of the next one.',
  ';;&': 'Ends a case branch and tests the next patterns too.',
};
const CMD_OPERATOR_TEXT: Record<string, string> = {
  '&': 'Runs the next command after the previous one, whatever its result.',
  '&&': 'Runs the next command only if the previous one succeeded.',
  '||': 'Runs the next command only if the previous one failed.',
  '|': 'Pipe: sends the output of the left command into the right command.',
  '(': 'Starts a command group.', ')': 'Ends a command group.', '\n': 'Line break: separates commands.',
};
const PS_OPERATOR_TEXT: Record<string, string> = {
  '|': 'Pipeline: passes the objects output by the left command, one at a time, to the right command.',
  ';': 'Statement separator.', '\n': 'Line break: separates statements.',
  '&&': 'Pipeline chain (PowerShell 7+): runs the next pipeline only if the previous one succeeded.',
  '||': 'Pipeline chain (PowerShell 7+): runs the next pipeline only if the previous one failed.',
};
const KEYWORD_TEXT: Record<string, string> = {
  if: 'Starts a conditional: runs the following list and checks its exit status.',
  then: 'Begins the commands that run when the condition succeeded.',
  elif: 'Tests another condition when previous ones failed.',
  else: 'Begins the commands that run when no condition succeeded.',
  fi: 'Ends an if block.',
  for: 'Starts a for loop over a list of words.',
  select: 'Starts a select menu loop.',
  in: 'Introduces the list of words the loop iterates over.',
  do: 'Begins the loop body.',
  done: 'Ends the loop body.',
  while: 'Starts a loop that repeats while the condition succeeds.',
  until: 'Starts a loop that repeats until the condition succeeds.',
  case: 'Starts a case statement that matches a word against patterns.',
  esac: 'Ends a case statement.',
  function: 'Defines a shell function.',
  '{': 'Starts a command group run in the current shell.',
  '}': 'Ends a command group.',
  '!': 'Negates the exit status of the following pipeline.',
  '[[': 'Starts a Bash conditional expression.',
  ']]': 'Ends a Bash conditional expression.',
  time: 'Reports how long the following pipeline takes to run.',
};
const REDIRECT_TEXT: Record<string, string> = {
  '>': 'Redirects standard output to a file, creating or overwriting it.',
  '>>': 'Appends standard output to a file, creating it if needed.',
  '<': 'Reads standard input from a file.',
  '2>': 'Redirects standard error to a file, overwriting it.',
  '2>>': 'Appends standard error to a file.',
  '2>&1': 'Sends standard error to wherever standard output currently goes.',
  '&>': 'Redirects both standard output and standard error to a file.',
  '&>>': 'Appends both standard output and standard error to a file.',
  '<<': 'Here-document: feeds the following lines up to the delimiter as input.',
  '<<-': 'Here-document with leading tabs stripped.',
  '<<<': 'Here-string: feeds the word as standard input.',
  '>&': 'Duplicates an output file descriptor.',
  '<&': 'Duplicates an input file descriptor.',
  '>|': 'Redirects output, overwriting even when noclobber is set.',
  '<>': 'Opens a file for both reading and writing.',
};

const TEST_TEXT = 'Evaluates a condition and succeeds when it is true.';
const TEST_JOIN: Record<string, string> = { '&&': 'And: both conditions must be true.', '||': 'Or: at least one condition must be true.', '(': 'Groups conditions.', ')': 'Ends the group.' };
const TEST_UNARY: Record<string, string> = {
  '-e': 'the path exists', '-f': 'the path is a regular file', '-d': 'the path is a directory', '-L': 'the path is a symbolic link', '-h': 'the path is a symbolic link', '-s': 'the file is not empty',
  '-r': 'the file is readable', '-w': 'the file is writable', '-x': 'the file is executable (or the directory searchable)', '-p': 'the path is a named pipe', '-S': 'the path is a socket', '-b': 'the path is a block device', '-c': 'the path is a character device',
  '-t': 'the file descriptor is a terminal', '-z': 'the string is empty', '-n': 'the string is not empty', '-v': 'the variable is set',
};
const TEST_BINARY: Record<string, string> = {
  '-eq': 'the integers are equal', '-ne': 'the integers differ', '-gt': 'the left integer is greater', '-ge': 'the left integer is greater or equal', '-lt': 'the left integer is smaller', '-le': 'the left integer is smaller or equal',
  '=': 'the strings are equal', '==': 'the strings are equal ([[ ]] treats an unquoted right side as a pattern)', '!=': 'the strings differ', '=~': 'the left side matches the regular expression on the right',
  '-nt': 'the left file is newer', '-ot': 'the left file is older', '-ef': 'both paths are the same file',
};
/** Files named by extension are scripts, not installed programs. */
/** ./app names a file, not a command, so there is nothing to look up. */
const LOCAL_FILE = /^\.{1,2}[/\\]./;
const SCRIPT_FILE = /[^/\\.]\.(py|sh|bash|js|mjs|cjs|ts|rb|pl|ps1|bat|cmd)$/i;

function explainTest(ctx: Ctx, words: Word[], parent: string | undefined): SyntaxNode[] {
  return words.map((w, k) => {
    const add = (kind: SyntaxKind, text: string, confidence: Confidence = 'verified') => node(ctx, kind, w.start, w.end, w.raw, text, confidence, { parent });
    if (w.raw === ']]') return add('keyword', KEYWORD_TEXT[']]']);
    if (w.raw === ']') return add('operator', 'Ends the condition.');
    if (w.raw === '!') return add('operator', 'Not: reverses the condition.');
    if (!w.quoted && k > 0 && TEST_BINARY[w.raw]) return add('operator', `True when ${TEST_BINARY[w.raw]}.`);
    if (!w.quoted && TEST_UNARY[w.raw]) return add('operator', `True when ${TEST_UNARY[w.raw]}.`);
    if (!w.quoted && /^-[ao]$/.test(w.raw)) return add('operator', w.raw === '-a' ? 'And: both conditions must be true.' : 'Or: at least one condition must be true.');
    if (words[k - 1]?.raw === '=~') return add('string', 'Regular expression.');
    const n = add(w.quoted ? 'string' : 'argument', 'Value being tested.', 'structural');
    n.children = wordParts(ctx, w, n.id);
    return n;
  });
}

function arithText(raw: string): string {
  const p = raw.slice(2, -2).split(';').map(s => s.trim());
  if (p.length !== 3) return 'Arithmetic command: evaluates the integer expression. It succeeds when the result is not zero.';
  return `Counting loop: ${p[0] ? `start with \`${p[0]}\`` : 'no start step'}, repeat ${p[1] ? `while \`${p[1]}\` is true` : 'forever'}${p[2] ? `, and run \`${p[2]}\` after each pass` : ''}.`;
}

interface Ctx {
  src: string;
  env: Environment;
  nodes: SyntaxNode[];
  commands: CommandSummary[];
  diagnostics: Diagnostic[];
  risks: Set<RiskTag>;
  flow: string[];
  n: number;
  /** Patterns of the commands that are being explained. How to read them depends on the options. */
  /** What the script of a `sed` command can change. */
  sedRisks?: Set<RiskTag>;
  patterns?: { n: SyntaxNode; w: Word; program: string; type: ArgType }[];
  /** How many `cmd /c "..."` surround this place. */
  nested?: number;
}

function node(ctx: Ctx, kind: SyntaxKind, start: number, end: number, raw: string, explanation: string, confidence: Confidence, extra: Partial<SyntaxNode> = {}): SyntaxNode {
  void raw;
  return { id: `n${ctx.n++}`, kind, start, end, raw: ctx.src.slice(start, end), explanation, confidence, children: [], ...extra };
}

export function explain(source: string, envOverride?: Environment): Explanation {
  const candidates = detect(source);
  const guess: Environment = envOverride ?? candidates[0]?.env ?? 'bash';
  // tldr writes key presses as <Ctrl b><d>; a shell would read those as redirections.
  const env: Environment = guess !== 'sql' && guess !== 'dockerfile' && !isLang(guess) && isKeySequence(source) ? 'keys' : guess;
  const ctx: Ctx = { src: source, env, nodes: [], commands: [], diagnostics: [], risks: new Set(), flow: [], n: 0 };
  const base = { source, env, candidates, secrets: findSecrets(source) };

  if (!source.trim()) {
    return { ...base, nodes: [], commands: [], diagnostics: [{ severity: 'info', message: 'Enter a command to explain.', start: 0, end: 0 }], risks: [], flow: [] };
  }
  if (source.length > MAX_INPUT) {
    return { ...base, nodes: [], commands: [], diagnostics: [{ severity: 'error', message: `Input is ${source.length} characters; the limit is ${MAX_INPUT}.`, start: 0, end: source.length }], risks: [], flow: [] };
  }
  if (!envOverride && candidates.length > 1 && candidates[0].score - candidates[1].score <= 1) {
    ctx.diagnostics.push({ severity: 'info', message: `Ambiguous environment: could be ${candidates[0].env} or ${candidates[1].env}. Pick one manually if the interpretation looks wrong.`, start: 0, end: source.length });
  }
  if (env === 'dockerfile') return { ...base, ...explainDockerfile(source, s => explain(s, 'bash')), risks: [], flow: [] };
  if (isLang(env)) { const r = explainLang(source, env, (s, shell) => explain(s, shell)); return { ...base, nodes: r.nodes, diagnostics: r.diagnostics, commands: r.programs ?? [], risks: r.risks ?? [], flow: r.flow ?? [] }; }
  if (env === 'sql') {
    const r = explainSql(source);
    return { ...base, nodes: r.nodes, commands: [], diagnostics: [...ctx.diagnostics, ...r.diagnostics], risks: r.risks, flow: r.flow };
  }
  const script = env === 'powershell' ? parsePowerShell(source) : env === 'cmd' ? parseCmd(source) : parseBash(source);
  ctx.diagnostics.push(...script.diagnostics);
  ctx.nodes = walkScript(ctx, script, undefined);
  if (base.secrets.length) ctx.risks.add('privacy');
  return { ...base, nodes: ctx.nodes, commands: ctx.commands, diagnostics: dedupe(ctx.diagnostics), risks: orderRisks(ctx.risks), flow: ctx.flow };
}

function dedupe(d: Diagnostic[]): Diagnostic[] {
  const seen = new Set<string>();
  return d.filter(x => { const k = `${x.start}:${x.end}:${x.message}`; if (seen.has(k)) return false; seen.add(k); return true; });
}
const RISK_ORDER: RiskTag[] = ['data-loss', 'elevated', 'system-modification', 'file-modification', 'privacy', 'network', 'unknown', 'read-only'];
function orderRisks(r: Set<RiskTag>): RiskTag[] {
  const list = RISK_ORDER.filter(x => r.has(x));
  return list.length > 1 ? list.filter(x => x !== 'read-only') : list;
}

function walkScript(ctx: Ctx, script: Script, parent: string | undefined): SyntaxNode[] {
  const out: SyntaxNode[] = [];
  const table = ctx.env === 'powershell' ? PS_OPERATOR_TEXT : ctx.env === 'cmd' ? CMD_OPERATOR_TEXT : OPERATOR_TEXT;
  let prevName: string | null = null;
  let inTest = false;
  for (let k = 0; k < script.items.length; k++) {
    const it = script.items[k];
    if (isCommand(it)) {
      if (inTest) {
        out.push(...explainTest(ctx, it.words, parent));
        for (const r of it.redirects) out.push(node(ctx, 'operator', r.op.start, r.op.end, r.op.raw, 'Compares two strings by sort order.', 'verified', { parent }), ...(r.target ? explainTest(ctx, [r.target], parent) : []));
        if (it.words.some(w => w.raw === ']]')) inTest = false;
        prevName = null;
        continue;
      }
      const nodes = explainCommand(ctx, it, parent);
      out.push(...nodes);
      prevName = nodes.find(n => n.kind === 'program')?.raw ?? prevName;
      continue;
    }
    if (it.text) {
      const make = (t: Token, up: string | undefined): SyntaxNode => { const n = node(ctx, t.as ?? 'argument', t.start, t.end, t.raw, t.text!, t.conf ?? 'verified', { parent: up }); n.children = (t.children ?? []).map(c => make(c, n.id)); return n; };
      out.push(make(it, parent));
      continue;
    }
    if (it.kind === 'comment') { out.push(node(ctx, 'comment', it.start, it.end, it.raw, 'Comment: ignored by the shell.', 'verified', { parent })); continue; }
    if (it.kind === 'arith') { out.push(node(ctx, 'substitution', it.start, it.end, it.raw, arithText(it.raw), 'verified', { parent })); continue; }
    if (it.raw === '[[') inTest = true;
    if (it.kind === 'keyword') { out.push(node(ctx, 'keyword', it.start, it.end, it.raw, KEYWORD_TEXT[it.raw] ?? `Loop variable '${it.raw}': takes each value of the list in turn.`, KEYWORD_TEXT[it.raw] ? 'verified' : 'structural', { parent })); continue; }
    if (it.raw === ';' && ctx.env === 'bash') forgottenBackslash(ctx, script.items, k);
    if (it.kind === 'word') { out.push(node(ctx, 'argument', it.start, it.end, it.raw, 'An item of the loop list.', 'structural', { parent })); continue; }
    if (it.raw === '\n') continue;
    const text = inTest ? TEST_JOIN[it.raw] : table[it.raw];
    out.push(node(ctx, it.raw === '|' || it.raw === '|&' ? 'pipe' : 'operator', it.start, it.end, it.raw, text ?? `Operator '${it.raw}'.`, text ? 'verified' : 'structural', { parent }));
    const next = script.items.slice(k + 1).find(isCommand);
    const nextName = next?.words[0]?.value;
    if (!parent && prevName && nextName) {
      if (it.raw === '|') ctx.flow.push(ctx.env === 'powershell' ? `Objects from ${prevName} flow into ${nextName}.` : `Output of ${prevName} becomes input of ${nextName}.`);
      else if (it.raw === '&&') ctx.flow.push(`${nextName} runs only if ${prevName} succeeds.`);
      else if (it.raw === '||') ctx.flow.push(`${nextName} runs only if ${prevName} fails.`);
      else if (it.raw === ';' || (it.raw === '&' && ctx.env === 'cmd')) ctx.flow.push(`${nextName} runs after ${prevName} finishes.`);
      else if (it.raw === '&') ctx.flow.push(`${prevName} runs in the background; ${nextName} starts immediately.`);
    }
  }
  return out;
}

/** `tmux new-window ; split-window`: the shell ends the line at the `;`, so the second command does not reach tmux. */
function forgottenBackslash(ctx: Ctx, items: Script['items'], k: number) {
  const before = items[k - 1], after = items[k + 1], at = items[k] as Token;
  if (!before || !after || !isCommand(before) || !isCommand(after) || before.words[0]?.value !== 'tmux') return;
  const name = after.words[0]?.value ?? '', full = findCommand(name).name;
  if (full && (full === name || TMUX[full].aliases?.includes(name) && !lookup(name, 'bash'))) ctx.diagnostics.push({ severity: 'warning', message: `The shell takes this ${code(';')} for itself, so it looks for a program ${code(name)}. For a second command of tmux, write ${code('\\;')}.`, start: at.start, end: at.end });
}

/** Spec at the current level: program, subcommand or module. */
type Level = { oneDash?: boolean; options: OptionSpec[]; args: ArgSpec[]; subcommands?: Record<string, SubSpec>; combinable: boolean; ci: boolean; bools?: boolean; anySwitch?: boolean; programArgs?: boolean; leadingArg?: ArgSpec; docs?: string };

function explainCommand(ctx: Ctx, cmd: SimpleCommand, parent: string | undefined): SyntaxNode[] {
  const out: SyntaxNode[] = [];
  for (const a of cmd.assignments) {
    const eq = a.raw.indexOf('=');
    const n = node(ctx, 'assignment', a.start, a.end, a.raw, cmd.words.length
      ? `Sets the environment variable ${a.raw.slice(0, eq)} only for this command.${a.raw.startsWith('GREP_COLORS=') ? ` ${grepColors(a.raw.slice(eq + 1).replace(/^(['"])(.*)\1$/s, '$2'))}` : ''}`
      : a.raw[eq + 1] === '(' ? `${a.raw[eq - 1] === '+' ? 'Adds values to' : 'Assigns a list of values to'} the array ${a.raw.slice(0, eq).replace(/\+$/, '')}.` : `Assigns a value to the shell variable ${a.raw.slice(0, eq)}.`, 'verified', { parent });
    n.children = wordParts(ctx, a, n.id);
    out.push(n);
  }
  if (cmd.words.length && ctx.env === 'powershell' && (/^[$@"'(\d]/.test(cmd.words[0].raw))) out.push(...explainPsExpression(ctx, cmd.words, parent));
  else if (cmd.words.length) out.push(...explainWords(ctx, cmd.words, parent));
  for (const r of cmd.redirects) out.push(explainRedirect(ctx, r.op.raw, r.op.start, r.op.end, r.target, parent));
  return out;
}

const isNull = (ctx: Ctx, w: Word | undefined) => (ctx.env === 'cmd' ? /^"?nul:?"?$/i.test(w?.raw ?? '') : w?.raw === '/dev/null');

function explainRedirect(ctx: Ctx, op: string, start: number, end: number, target: Word | undefined, parent: string | undefined): SyntaxNode {
  const key = op.replace(/^1(?=>)/, '');
  const full = target && /^\d$/.test(target.raw) ? `${key}${target.raw}` : key;
  let text = REDIRECT_TEXT[full] ?? REDIRECT_TEXT[key.replace(/^\d+/, '')] ?? `Redirection '${op}'.`;
  if (/^\d+/.test(key) && !REDIRECT_TEXT[full] && !REDIRECT_TEXT[key]) text = `File descriptor ${key.match(/^\d+/)![0]}: ${text}`;
  if (ctx.env === 'powershell' && key.startsWith('*')) text = 'Redirects all output streams.';
  const net = ctx.env === 'bash' && target && /^\/dev\/(tcp|udp)\/([^/]+)\/([^/]+)$/.exec(target.raw);
  if (net) { text = `Bash opens a ${net[1].toUpperCase()} connection to port ${code(net[3])} of ${code(net[2])}. No such file exists: other shells do not know this.`; ctx.risks.add('network'); }
  const n = node(ctx, 'redirect', start, target?.end ?? end, op + (target ? ` ${target.raw}` : ''), text, REDIRECT_TEXT[full] || REDIRECT_TEXT[key] ? 'verified' : 'structural', { parent });
  if (net) return n;
  if (/>/.test(op) && !/&\d|>&/.test(full) && !isNull(ctx, target)) ctx.risks.add('file-modification');
  if (target && !/^\d|-$/.test(target.raw)) {
    const t = /^\d*<<-?$/.test(op) ? node(ctx, 'keyword', target.start, target.end, target.raw, target.quoted ? 'Word that ends the here-document. The quotes keep `$` and backquotes in the text as they are.' : 'Word that ends the here-document.', 'verified', { parent: n.id }) : typedValue(ctx, target, 'file', isNull(ctx, target) ? 'The null device: anything written here is discarded.' : 'Redirection target file.', n.id);
    n.children.push(t);
  }
  return n;
}

function asLevel(s: CommandSpec | SubSpec, root?: CommandSpec): Level {
  return {
    oneDash: root?.name === 'openssl', options: s.options ?? [], args: s.args ?? [], subcommands: s.subcommands,
    combinable: root ? root.combinable !== false && (!root.caseInsensitive || !!root.anySwitch && !!root.combinable) : true,
    ci: root?.caseInsensitive ?? false, bools: root?.booleanValues, anySwitch: root?.anySwitch, docs: s.docs, programArgs: s.programArgs, leadingArg: s.leadingArg,
  };
}

/** Programs that stop reading their own options at the script name, or after one of these options. */
const INTERPRETERS = new Map<string, string[]>([['php', []], ['node', []], ['lua', []], ['luajit', []], ['python', ['-c', '-m']], ['java', ['-jar', '-m', '--module']]]);

/** Programs of Windows that start a command line in quotes. */
const RUNS_REMOTE = new Set(['ssh', 'autossh', 'mosh']);
const RUNS_CMD = new Set(['forfiles', 'runas', 'schtasks']);
/** Nix tools with an option that takes a shell command line: `nix-shell --run "make test"`. */
const RUNS_SH = new Set(['bash', 'sh', 'nc', 'netcat', 'nc.traditional', 'ncat', 'git', 'nix-shell', 'nixos-enter', 'nixpkgs-review']);
/** Programs whose option `-e` takes Lua code. */
const RUNS_LUA = new Set(['lua', 'luajit', 'busted']);
/** Programs of the Vim family. */
const RUNS_VIM = new Set(['vim', 'vi', 'view', 'gvim', 'vimdiff', 'ex', 'nvim', 'rvim', 'gview', 'mvim']);
/** Programs that run a command in a Linux container or node, whatever shell started them. */
const IN_LINUX = new Set(['kubectl', 'minikube', 'docker', 'podman']);
function explainInner(ctx: Ctx, outer: string, words: Word[], parent: string | undefined): SyntaxNode[] {
  if (outer === 'swiftly') {
    // `swiftly run swift build +6.2`: the version may stand anywhere, until a lone ++.
    const end = words.findIndex(w => w.raw === '++');
    const own = words.filter((w, i) => /^\+[^+]/.test(w.raw) && (end < 0 || i < end) || i === end);
    const rest = words.filter(w => !own.includes(w));
    const versions = own.map(w => node(ctx, 'argument', w.start, w.end, w.raw, w.raw === '++' ? 'Later words that start with + belong to the command.' : `Swift version for this command: ${code(w.raw.slice(1))}.`, 'verified', { parent, command: outer }));
    return [...(rest.length ? explainWords(ctx, rest, parent) : []), ...versions].sort((x, y) => x.start - y.start);
  }
  if (RUNS_CMD.has(outer)) return explainCmdLine(ctx, words, parent);
  // The command runs on the server, which is normally Linux.
  if (RUNS_REMOTE.has(outer)) return words.length === 1 || !words[0].quoted ? explainCmdLine(ctx, words, parent, 'bash') : explainWords(ctx, words, parent);
  if (ctx.env === 'bash' || !IN_LINUX.has(outer) || !lookup(words[0].value, 'bash')) return explainWords(ctx, words, parent);
  const env = ctx.env;
  ctx.env = 'bash';
  try { return explainWords(ctx, words, parent); } finally { ctx.env = env; }
}

/** `lua -e 'print(1)'`: explains the code if the shell does not change it. */
function explainLua(ctx: Ctx, w: Word, parent: string): SyntaxNode {
  const quote = /^(['"])[\s\S]*\1$/.test(w.raw) && w.raw.length > 1 ? 1 : 0, start = w.start + quote, text = ctx.src.slice(start, w.end - quote);
  const out = node(ctx, 'option-value', w.start, w.end, w.raw, 'Lua code to run.', 'verified', { parent });
  if (text !== w.value || !w.raw.startsWith("'") && /[\\$`]/.test(text)) return out;
  embed(ctx, lua(text), start, out);
  return out;
}

/** `vim -c 'set number'` and `vim +'set number'`: explains the command if the shell does not change it. */
function explainVim(ctx: Ctx, w: Word, start: number, out: SyntaxNode) {
  const quote = /^['"]/.test(ctx.src[start]) && ctx.src[w.end - 1] === ctx.src[start] && w.end - start > 1 ? ctx.src[start] : '';
  const text = ctx.src.slice(start + quote.length, w.end - quote.length);
  if (!text || text.includes('{{') || /['"]/.test(quote ? '' : text) || quote !== "'" && ctx.env === 'bash' && /[\\$`]/.test(text) || quote === "'" && text.includes("'")) return;
  embed(ctx, ex(text), start + quote.length, out);
}

/** Explains the text of a word, unless the shell changes it first. */
function explainText(ctx: Ctx, n: SyntaxNode, read: (text: string) => Out) {
  const quote = /^(['"])[\s\S]*\1$/.test(n.raw) && n.raw.length > 1 ? n.raw[0] : '', text = n.raw.slice(quote.length, n.raw.length - quote.length);
  if (!text || n.children.length || n.kind === 'placeholder' || text.includes('{{')) return;
  if (quote === "'" ? text.includes("'") : quote ? /["`]/.test(text) || ctx.env !== 'cmd' && /\$[\w({]/.test(text) || ctx.env === 'bash' && /\\[\\$\n]/.test(text) : /['"\\`$]/.test(text)) return;
  embed(ctx, read(text), n.start + quote.length, n);
}

const CLUSTER: Record<string, [string, string[]]> = {
  create: ['Makes a cluster out of empty servers.', ['Server of the new cluster.']], check: ['Checks a cluster.', ['Any node of the cluster.']], info: ['Shows nodes, slots and keys.', ['Any node of the cluster.']],
  fix: ['Repairs open or missing hash slots.', ['Any node of the cluster.']], reshard: ['Moves hash slots to another node.', ['Any node of the cluster.']], rebalance: ['Spreads the hash slots evenly.', ['Any node of the cluster.']],
  'add-node': ['Adds a node.', ['New node.', 'Any node of the cluster.']], 'del-node': ['Removes a node. It must not have any hash slots.', ['Any node of the cluster.', 'ID of the node that goes.']], call: ['Runs a command on all nodes.', ['Any node of the cluster.', 'Command for all nodes.']],
  'set-timeout': ['Sets `cluster-node-timeout` on all nodes.', ['Any node of the cluster.', 'Time in milliseconds.']], import: ['Takes the keys of a server that is no cluster.', ['Any node of the cluster.']], backup: ['Copies the data of all masters into a folder.', ['Any node of the cluster.', 'Folder.']], help: ['Shows the help.', []],
};
/** Programs of Redis: commands and settings in their arguments, clusters, scripts and passwords. */
function explainRedis(ctx: Ctx, name: string, out: SyntaxNode[], words: Word[], risks: Set<RiskTag>) {
  const used = usedFlags(out), report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => { ctx.diagnostics.push({ severity, message, start: n.start, end: n.end }); };
  const word = (w: Word, cut = 0): RedisWord => ({ value: w.value.slice(cut), raw: w.raw, start: w.start, end: w.end, quoted: /^["']/.test(w.raw) });
  const parent = out[0]?.parent, command = out[0]?.command;
  const put = (r: Out, from: number, to = Infinity) => {
    const box = node(ctx, 'argument', 0, 0, '', '', 'verified'), keep = out.filter(n => n.start < from || n.start >= to);
    embed(ctx, r, 0, box);
    out.length = 0; out.push(...keep, ...box.children.map(c => ({ ...c, parent, command }))); out.sort((a, b) => a.start - b.start);
    r.risks?.forEach(x => risks.add(x));
  };
  if (name === 'redis-server' || name === 'redis-sentinel') {
    // What looked like unknown options are settings.
    risks.delete('unknown');
    for (let i = 1; i < words.length; i++) {
      const w = words[i];
      if (/^--(sentinel|test-memory|check-system|help|version)$/.test(w.value)) { if (w.value === '--test-memory') i++; continue; }
      if (!/^--[a-z]/i.test(w.value) || /^["']/.test(w.raw)) { if (/^[\w-]+$/.test(w.value) && w.value !== '-' && i > 1 && !/^--/.test(words[i - 1].value)) report('warning', `This is no setting. Settings begin with ${code('--')}.`, w); continue; }
      let e = i + 1;
      while (e < words.length && !/^--[a-z]/i.test(words[e].value) && !(words[e].value === '-' && e === words.length - 1)) e++;
      const start = w.start, end = words[e - 1].end + 1;
      for (let k = ctx.diagnostics.length - 1; k >= 0; k--) if (ctx.diagnostics[k].start >= start && ctx.diagnostics[k].end < end) ctx.diagnostics.splice(k, 1);
      put(redisSetting(ctx.src, word(w, 2), words.slice(i + 1, e).map(x => word(x))), start, end);
      i = e - 1;
    }
    const has = (s: string) => words.some(w => w.value.toLowerCase() === `--${s}`), at = words.findIndex(w => w.value === '--protected-mode');
    if (at > 0 && words[at + 1]?.value === 'no' && !has('requirepass')) report('warning', 'Without a password, everybody who can reach this server can read and delete everything, and often take over the computer.', words[at]);
    return;
  }
  for (const o of out) if (o.kind === 'option' && o.role?.split(', ').some(f => f === '-a' || f === '--cluster-from-pass')) { risks.add('privacy'); report('warning', `Others can see the password in the list of processes, and it stays in the history. Use ${code(o.role.includes('from') ? '--cluster-from-askpass' : '--askpass')}${name === 'redis-cli' && !o.role.includes('from') ? ` or the variable ${code('REDISCLI_AUTH')}` : ''}.`, o); }
  if (name === 'redis-cli' && used.has('--askpass') && /^\s*<[^(]/.test(ctx.src.slice(words[words.length - 1].end))) report('warning', `${code('--askpass')} reads the password from the standard input, so it takes the first line of the file. Use the variable ${code('REDISCLI_AUTH')}.`, words.find(w => w.value === '--askpass') ?? words[0]);
  const url = words.find(w => /^rediss?:\/\/[^/@\s]*:[^/@\s]+@/.test(w.value));
  if (url) { risks.add('privacy'); report('warning', 'The address has a password. Others can see it in the list of processes, and it stays in the history.', url); }
  if (used.has('--insecure')) report('warning', 'Without a check of the certificate, somebody in between can read and change everything.', words.find(w => w.value === '--insecure') ?? words[0]);
  if (name === 'redis-cli' && used.has('--user') && !['-a', '--pass', '--askpass'].some(f => used.has(f))) report('info', `${code('--user')} only works together with a password: ${code('--askpass')} or ${code('REDISCLI_AUTH')}.`, words.find(w => w.value === '--user') ?? words[0]);
  if (name === 'redis-cli' && used.has('--pattern') && !['--scan', '--bigkeys', '--memkeys', '--keystats', '--hotkeys', '--memkeys-samples', '--keystats-samples'].some(f => used.has(f))) report('warning', `${code('--pattern')} does nothing without ${code('--scan')}.`, words.find(w => w.value === '--pattern') ?? words[0]);
  const rest = out.filter(n => n.role === 'command');
  const mode = words.find((_, i) => words[i - 1]?.value === '--cluster');
  if (name === 'redis-cli' && mode) {
    const a = Object.hasOwn(CLUSTER, mode.value) ? CLUSTER[mode.value] : undefined, n = out.flatMap(o => [o, ...o.children]).find(x => x.start === mode.start && x.end === mode.end);
    if (a && n) n.explanation = a[0];
    else if (!a && !/[<>{}$]/.test(mode.raw)) report('error', `There is no action ${code(mode.value)} for clusters.${near(mode.value, Object.keys(CLUSTER))}`, mode);
    if (a) rest.forEach((x, k) => { x.explanation = a[1][Math.min(k, a[1].length - 1)] ?? 'Argument.'; });
    if (mode.value === 'create') {
      const masters = rest.length, r = out.find(o => o.role === '--cluster-replicas'), v = Number(words[words.findIndex(w => w.start === r?.start) + 1]?.value ?? 0), plain = rest.every(x => /^[\w.-]+:\d+$/.test(x.raw));
      if (plain && masters && Math.floor(masters / (1 + (v || 0))) < 3) report('error', `A cluster needs at least 3 masters. With ${v || 0} ${v === 1 ? 'replica' : 'replicas'} for each, these are ${3 * (1 + (v || 0))} servers.`, mode);
      risks.add('system-modification');
    }
    if (/^(fix|reshard|rebalance|add-node|del-node|import|set-timeout)$/.test(mode.value) && !used.has('--cluster-simulate')) risks.add('system-modification');
    return;
  }
  if (name === 'redis-cli' && used.has('--eval')) {
    const comma = rest.findIndex(x => x.raw === ',' || x.raw === '","' || x.raw === "','");
    rest.forEach((x, k) => { x.explanation = k === comma ? 'Separates the keys from the values.' : comma < 0 || k < comma ? `Key: ${code(`KEYS[${k + 1}]`)} in the script.` : `Value: ${code(`ARGV[${k - comma}]`)} in the script.`; });
    const glued = comma < 0 ? rest.find(x => /^[^"']+,$|^,[^"']+/.test(x.raw)) : undefined;
    if (glued) report('error', 'The comma needs a space on both sides. Otherwise, everything counts as keys.', glued);
    risks.add('unknown');
    return;
  }
  const first = rest[0];
  if (!first) return;
  const own = words.filter(w => w.start >= first.start).map(w => word(w));
  if (!own.length) return;
  if (!own[0].quoted && /[$<{`]/.test(own[0].raw)) return;
  if (own.length === 1 && own[0].quoted && /\s/.test(own[0].value)) { report('error', `redis-cli takes this as the name of one command. Leave out the quotes around the whole command.`, first); return; }
  // `__rand_int__` is a number that redis-benchmark fills in.
  put(redisWords(ctx.src, own.map(w => name === 'redis-benchmark' ? { ...w, value: w.value.replace(/__rand_int__/g, '1') } : w), used.has('-x') || used.has('-X') || /\bxargs\b[^|;&\n]*$/.test(ctx.src.slice(Math.max(0, words[0].start - 200), words[0].start))), first.start);
  for (const w of words) if (w.start > first.start && !/["'\\]/.test(w.raw) && /[*?]/.test(w.raw) && ctx.env === 'bash' && !/[{<$]/.test(w.raw)) { report('warning', `Without quotes, the shell can replace ${code(w.raw)} with names of files. Write ${code(`'${w.raw}'`)}.`, w); break; }
}

const MYSQL = /^mysql(dump|admin|check|import|show|slap|binlog)?$/;
/** Programs of MySQL: statements inside of options, and mistakes with passwords and locks. */
function explainMysql(ctx: Ctx, name: string, out: SyntaxNode[], words: Word[], risks: Set<RiskTag>) {
  const used = usedFlags(out), report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => ctx.diagnostics.push({ severity, message, start: n.start, end: n.end });
  for (const o of out) {
    if (o.kind !== 'option' || !o.role) continue;
    const flags = o.role.split(', '), v = o.children.find(c => c.kind !== 'option') ?? out.find(n => n.parent === o.id);
    if (v && flags.some(f => /^--(execute|init-command|query|create|pre-query|post-query)$/.test(f))) {
      let r: Out | undefined; explainText(ctx, v, t => (r = /\s/.test(t.trim()) ? mysql(t) : { nodes: [], diagnostics: [] }));
      r?.risks?.forEach(x => { if (x !== 'read-only') risks.add(x); });
    }
    if (v && flags.includes('--password')) { risks.add('privacy'); report('warning', `Others can see the password in the list of processes, and it stays in the history. Write only ${code('-p')}, or save the login with ${code('mysql_config_editor')}.`, o); }
  }
  if (name === 'mysqldump' && !['--single-transaction', '--skip-lock-tables', '--lock-all-tables', '--no-data', '--help', '--version', '--skip-opt'].some(f => used.has(f)) && words.length > 1) report('info', `Without ${code('--single-transaction')}, nobody can write to the tables of a database while it is read.`, words[0]);
}

/** GitHub CLI: the values of options and arguments, and mistakes that `gh` would report. */
function explainGh(ctx: Ctx, spec: CommandSpec, out: SyntaxNode[]) {
  const path: string[] = [];
  let level: CommandSpec | SubSpec = spec;
  for (const n of out) {
    if (n.kind !== 'subcommand') continue;
    const name: string | undefined = Object.keys(level.subcommands ?? {}).find(k => k === n.raw || level.subcommands![k].aliases?.includes(n.raw));
    if (!name) break;
    path.push(name);
    level = level.subcommands![name];
  }
  const command = path.join(' '), options = out.filter(n => n.kind === 'option' && n.role);
  const used = usedFlags(out);
  for (const o of options) {
    const flags = new Set(o.role!.split(', ')), v = o.children.find(c => c.kind !== 'option') ?? out.find(n => n.parent === o.id);
    if (!v) continue;
    if (flags.has('--json')) explainText(ctx, v, t => ghFields(t, command));
    else if (flags.has('--jq')) explainText(ctx, v, jqFilter);
    else if (flags.has('--search') && path[0] !== 'label') explainText(ctx, v, ghSearch);
    else if (flags.has('--field') || flags.has('--raw-field')) {
      explainText(ctx, v, t => ghField(t, flags.has('--field'), command === 'api'));
      // query='{ viewer { login } }'
      if (!v.children.length && /^[\w.[\]-]+='[^']*'$/.test(v.raw) && !v.raw.includes('{{')) embed(ctx, ghField(v.raw, false, command === 'api'), v.start, v);
    }
  }
  const args = out.filter(n => n.role === 'endpoint' || n.role === 'query');
  for (const n of args) {
    if (n.role === 'endpoint') explainText(ctx, n, ghEndpoint);
    else if (path[0] === 'search' && /:/.test(n.raw) && !/\s/.test(n.raw)) explainText(ctx, n, ghSearch);
  }
  const first = out[0], end = out[out.length - 1].end;
  const report = (severity: Diagnostic['severity'], message: string, n = first, e = end) => ctx.diagnostics.push({ severity, message, start: n.start, end: e });
  const find = (f: string) => options.find(o => o.role!.split(', ').includes(f));
  const format = find('--jq') ?? find('--template');
  if (format && Object.hasOwn(FIELDS, command) && !used.has('--json')) report('error', '`--jq` and `--template` only work together with `--json` and field names.', format, format.end);
  const only = (list: string[], what: string) => { const hit = list.filter(f => used.has(f)); if (hit.length > 1) report('error', `${hit.map(code).join(' and ')} exclude each other. ${what}`); };
  if (command === 'pr merge') only(['--merge', '--rebase', '--squash'], 'Choose one way of merging.');
  if (command === 'repo create') {
    only(['--public', '--private', '--internal'], 'Choose who can see the repository.');
    if (out.length > 3 && !out.some(n => n.raw.includes('{{')) && !['--public', '--private', '--internal', '--help'].some(f => used.has(f))) report('error', 'With a name or options, `gh repo create` also needs `--public`, `--private` or `--internal`.');
  }
  if (command === 'pr review') only(['--approve', '--request-changes', '--comment'], 'A review has one result.');
  if (command === 'secret set' && used.has('--body')) report('warning', 'The secret stays in the history of the shell. Leave `--body` out, and `gh` asks for the value.', find('--body')!);
  if (command === 'api' && !used.has('--method') && !used.has('--input') && (used.has('--field') || used.has('--raw-field')) && !out.some(n => n.role === 'endpoint' && /graphql/.test(n.raw))) report('info', 'With `-f` or `-F` the request is a POST and can change data. For a GET request, add `-X GET`.');
}

const NETCATS = new Set(['nc', 'nc.traditional', 'ncat']);
const OPEN_TO_ALL = 'Everyone who can reach this port gets control of the program, with your rights and without a password.';

/** Nmap: what the ports, targets and scripts mean, and combinations that Nmap refuses. */
function explainNmap(ctx: Ctx, out: SyntaxNode[], words: Word[]) {
  const report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => ctx.diagnostics.push({ severity, message, start: n.start, end: n.end });
  const options = lookup('nmap', ctx.env)?.options ?? [], find = (f: string) => options.find(o => o.flags.includes(f));
  const seen: { flag: string; n: SyntaxNode; v?: SyntaxNode }[] = [];
  const fixed = (n?: SyntaxNode) => !!n && !/[$`%{<>!]/.test(n.raw);
  const plain = (n: SyntaxNode) => n.raw.replace(/^(['"])(.*)\1$/s, '$2'), shift = (n: SyntaxNode) => (plain(n) === n.raw ? 0 : 1);
  // '-PS22,80' in quotes, as PowerShell needs it.
  for (const n of out) if (n.role === 'target' && n.raw !== plain(n) && /^-\w/.test(plain(n))) {
    const t = plain(n), o = options.flatMap(x => x.flags.map(f => [x, f] as const)).filter(([x, f]) => (x.attached ? t.startsWith(f) : t === f)).sort((a, b) => b[1].length - a[1].length)[0];
    if (!o) continue;
    n.kind = 'option'; n.explanation = o[0].description; n.role = o[0].flags.join(', ');
    if (t.length > o[1].length) n.children = [node(ctx, 'argument', n.start + 1 + o[1].length, n.end - 1, t.slice(o[1].length), 'The value.', 'verified', { parent: n.id, command: 'nmap' })];
  }
  for (const n of out) {
    if (n.kind !== 'option' || n.confidence === 'unknown') continue;
    const v = n.children.find(c => c.kind !== 'option') ?? out.find(x => x.parent === n.id);
    if (/^-s[A-Za-z]+$/.test(n.raw) && (n.role === '-s' || n.role === 'combined flags')) {
      n.explanation = find('-s')?.description ?? n.explanation;
      n.children = [...n.raw.slice(2)].map((c, k) => {
        const f = SCANS[c], o = f && find(f);
        if (o) seen.push({ flag: o.flags[0], n });
        else report('error', `${code(`-s${c}`)} is not a scan of Nmap.`, { start: n.start + 2 + k, end: n.start + 3 + k });
        return node(ctx, 'option', n.start + 2 + k, n.start + 3 + k, c, o ? `${code(f)}: ${o.description}` : 'Not a scan of Nmap.', o ? 'verified' : 'unknown', { parent: n.id, command: 'nmap' });
      });
      continue;
    }
    const inner = n.children.filter(c => c.kind === 'option');
    for (const c of inner.length ? inner : [n]) { const f = c.role?.split(', ')[0]; if (f) seen.push({ flag: f, n, v: inner.length && c !== inner[inner.length - 1] ? undefined : v }); }
  }
  const on = (...f: string[]) => seen.some(s => f.includes(s.flag)), of = (...f: string[]) => seen.find(s => f.includes(s.flag)), all = (f: string) => seen.filter(s => s.flag === f);
  if (ctx.env === 'powershell') for (const s of seen) if (/^-[A-Za-z]\w*,/.test(s.n.raw)) { const v = s.n.raw.slice(s.flag.length); report('error', `PowerShell stops at the comma here. Write ${code(s.flag.startsWith('-P') ? `'${s.n.raw}'` : `${s.flag} ${v}`)}.`, s.n); }
  if (on('-V', '-h')) return;

  const parts = (n: SyntaxNode, protocols: boolean, simple = false) => {
    const text = plain(n), r = readPorts(text, protocols);
    if (r.error) { report('error', r.error, n); return r; }
    if (simple && r.parts.some(p => p.proto && p.proto !== 'P')) report('error', `${code('T:')} and ${code('U:')} are not allowed here. Give only numbers.`, n);
    if (r.parts.length === 1) n.explanation = partText(r.parts[0]);
    else if (r.parts.length <= 60) { n.explanation = `${r.parts.length} ports or ranges.`; n.children = r.parts.map(p => node(ctx, 'number', n.start + shift(n) + p.start, n.start + shift(n) + p.end, text.slice(p.start, p.end), partText(p), 'verified', { parent: n.id, command: 'nmap' })); }
    return r;
  };
  let ports: ReturnType<typeof readPorts> | undefined;
  for (const s of seen) {
    if (!s.v || !fixed(s.v)) continue;
    const { flag, v } = s, t = plain(v);
    if (flag === '-p' || flag === '--exclude-ports') { const r = parts(v, on('-sO')); if (flag === '-p') ports = r; }
    else if (/^-P[SABUYO]$/.test(flag)) parts(v, flag === '-PO', true);
    else if (/^--script(-help)?$/.test(flag)) {
      const r = readScripts(t);
      v.explanation = r.text || `The script or folder ${code(t)}. ${code(`nmap --script-help ${t}`)} shows what it does.`;
      if (!r.text) v.confidence = 'inferred';
      if (flag === '--script' && r.risky.length) report('warning', `${r.risky.map(code).join(', ')}: such scripts can disturb the target, crash a service or lock accounts. Run them only on systems for which you have permission.`, v);
      if (v.raw === t && /[*?]/.test(t) && ctx.env === 'bash') report('info', `Put the name in quotes: ${code(`'${t}'`)}. Otherwise the shell looks for files with such a name first.`, v);
    } else if (flag === '-T') {
      const x = speedText(t);
      if (x) v.explanation = x; else report('error', `The speed goes from 0 to 5, or is a name such as ${code('polite')}.`, v);
      if (/^([01]|paranoid|sneaky)$/i.test(t)) report('info', 'This speed is extremely slow. For a careful scan, the normal speed is enough.', v);
      else if (/^(5|insane)$/i.test(t)) report('info', `Speed 5 can miss open ports. ${code('-T4')} is more reliable.`, v);
    } else if (TIMES.includes(flag)) {
      const sec = readTime(t);
      if (sec === undefined) report('error', `A time is a number with ${code('ms')}, ${code('s')}, ${code('m')} or ${code('h')}, such as ${code('30s')}.`, v);
      else {
        v.explanation = `Time: ${timeText(t)}.`;
        if (flag.endsWith('rtt-timeout') && sec >= 50 && /^[\d.]+$/.test(t)) report('error', `A number alone means seconds. Use ${code(`${t}ms`)} for milliseconds.`, v);
        else if (flag === '--max-rtt-timeout' && sec < 0.02) report('warning', 'This is very short. Nmap then misses answers.', v);
      }
    } else if (Object.hasOwn(LIMITS, flag) || flag === '-g') {
      const [lo, hi] = LIMITS[flag] ?? LIMITS['--source-port'];
      if (!/^\d+$/.test(t) || +t < lo || +t > hi) report('error', `${code(flag)} takes a number from ${lo} to ${hi}.`, v);
    } else if (flag === '--port-ratio') { if (!/^(0?\.\d+|0)$/.test(t)) report('error', `${code(flag)} takes a number from 0 to less than 1, such as ${code('0.1')}.`, v); }
    else if (flag === '--mtu') { if (!/^\d+$/.test(t) || +t < 1 || +t % 8) report('error', 'The size must be a multiple of 8.', v); }
    else if (/^--(min|max)-rate$/.test(flag)) { if (!(+t > 0)) report('error', `${code(flag)} takes a number larger than 0.`, v); }
    else if (flag === '-o' && s.n.raw.startsWith('-o') && /^[NXGSA]/.test(t) && s.v.parent === s.n.id && s.n.children.length) report('error', `Put a space after ${code(`-o${t[0]}`)}: ${code(`-o${t[0]} ${t.slice(1) || 'file'}`)}.`, s.n);
    else if (/^-o[NXGSA]$/.test(flag) && /^-./.test(t)) report('error', `The file name after ${code(flag)} is missing: ${code(t)} would be the name.`, v);
    else if (flag === '-oA' && t === '-') report('error', `${code('-oA')} needs a name. Three kinds of output cannot all go to the screen.`, v);
    else if (/^(-iR)$/.test(flag)) report('warning', 'Random addresses belong to other people. Scanning them without permission can bring complaints, and in some countries it is illegal.', s.n);
    else if (flag === '-v') v.explanation = /^\d/.test(t) ? `Level ${t}.` : `${t.length} more ${t.length === 1 ? 'level' : 'levels'}.`;
    else if (flag === '-d') v.explanation = /^\d/.test(t) ? `Level ${t}.` : `${t.length} more ${t.length === 1 ? 'level' : 'levels'}.`;
  }

  // What nmap.cc stops at.
  const tcp = [...new Set(seen.map(s => s.flag).filter(f => TCP_SCANS.includes(f)))], scans = [...tcp, ...['-sU', '-sY', '-sZ', '-sO'].filter(f => on(f))];
  const last = (f: string) => seen.filter(s => s.flag === f).pop()!.n, only = on('-sL') ? '-sL' : on('-sn') ? '-sn' : '';
  if (tcp.length > 1) report('error', `Only one kind of TCP scan at a time. Choose one of ${tcp.map(code).join(', ')}.`, last(tcp[1]));
  if (on('-sO') && scans.length > 1) report('error', `${code('-sO')} does not work together with other kinds of scan.`, of('-sO')!.n);
  if (only && scans.length) report('error', `${code(only)} scans no ports, so it does not work together with ${code(scans[0])}.`, last(scans[0]));
  else if (only && on('-p', '-F')) report('error', `${code(only)} scans no ports. Leave out ${code(on('-p') ? '-p' : '-F')}, or leave out ${code(only)}.`, of('-p', '-F')!.n);
  else if (only && on('-O')) report('error', `${code('-O')} needs a scan of ports. Leave out ${code(only)}.`, of('-O')!.n);
  else if (only && on('-sV')) report('info', `${code('-sV')} has no effect with ${code(only)}: no ports are scanned.`, of('-sV')!.n);
  if (on('-p') && on('-F')) report('error', `${code('-F')} and ${code('-p')} do not go together. Use ${code('--top-ports')} to scan the most common ones of a range.`, of('-F')!.n);
  for (const f of ['-p', '--exclude-ports', '-iL']) if (all(f).length > 1) report('error', `${code(f)} can be used only once.${f === '-iL' ? '' : ' Separate the ports with commas.'}`, all(f)[1].n);
  if (on('-6') && on('-4')) report('error', `${code('-4')} and ${code('-6')} do not go together.`, of('-6')!.n);
  if (on('-6') && on('-iR', '-b', '-f', '-ff', '--mtu')) report('error', `${code(of('-iR', '-b', '-f', '-ff', '--mtu')!.flag)} does not work with IPv6.`, of('-iR', '-b', '-f', '-ff', '--mtu')!.n);
  if (on('-oA') && on('-oN', '-oX', '-oG')) report('error', `${code('-oA')} already saves the files of ${code('-oN')}, ${code('-oX')} and ${code('-oG')}. Use only one way.`, of('-oN', '-oX', '-oG')!.n);
  for (const f of ['-oN', '-oX', '-oG', '-oS', '-oA']) if (all(f).length > 1) report('error', `${code(f)} can be used only once.`, all(f)[1].n);
  if (on('--resume')) { if (out.length > 3) report('error', `${code('--resume')} takes only the file and nothing else. Nmap reads the options from it.`, of('--resume')!.n); return; }
  const number = (f: string) => { const v = of(f)?.v; return v && fixed(v) ? parseFloat(plain(v)) : NaN; };
  for (const x of ['rate', 'parallelism', 'hostgroup']) if (number(`--min-${x}`) > number(`--max-${x}`)) report('error', `${code(`--min-${x}`)} is larger than ${code(`--max-${x}`)}.`, of(`--min-${x}`)!.n);
  if (on('--defeat-icmp-ratelimit') && !on('-sU')) report('error', `${code('--defeat-icmp-ratelimit')} works only with ${code('-sU')}.`, of('--defeat-icmp-ratelimit')!.n);
  if (on('--traceroute') && on('-sI')) report('error', `${code('--traceroute')} does not work with ${code('-sI')}.`, of('--traceroute')!.n);

  // What it accepts, but what does not do what one expects.
  if (ports && !ports.error && !only) for (const [k, f] of [['U', '-sU'], ['S', '-sY']] as const) if (ports.parts.some(p => p.proto === k) && !on(f, ...(k === 'S' ? ['-sZ'] : []))) report('warning', `${code(`${k}:`)} needs ${code(f)}. Without it, Nmap does not scan these ports.${k === 'U' ? ` For both kinds, use ${code('-sS -sU')}.` : ''}`, of('-p')!.v!);
  if (ports && on('-sU', '-sY', '-sZ') && !tcp.length && ports.parts.some(p => p.proto === 'T')) report('warning', `${code('T:')} needs a TCP scan, such as ${code('-sS')}. ${code('-sU')} alone scans only UDP.`, of('-p')!.v!);
  if (on('-sC') && on('--script')) report('info', `${code('-sC')} has no effect next to ${code('--script')}. For both, write ${code('--script default,…')}.`, of('-sC')!.n);
  if (on('-sU') && ports && !ports.error && ports.parts.some(p => (!p.proto || p.proto === 'U') && p.from !== undefined && p.to! - p.from > 5000)) report('warning', `A UDP scan of so many ports can take many hours. Try ${code('--top-ports 100')} first.`, of('-sU')!.n);
  if (on('--proxies')) report('info', `Only ${code('-sV')} and scripts use the proxy. The other packets go out directly and show your address.`, of('--proxies')!.n);
  if (on('--scan-delay') && on('--min-parallelism', '--max-parallelism')) report('info', `${code(of('--min-parallelism', '--max-parallelism')!.flag)} is ignored next to ${code('--scan-delay')}.`, of('--min-parallelism', '--max-parallelism')!.n);
  if (on('-g') && on('-sT')) report('warning', `${code('-g')} does not work with ${code('-sT')}. Use ${code('-sS')}.`, of('-g')!.n);
  for (const s of all('-T')) if (s.n.start > seen[0].n.start && s !== all('-T')[0]) report('info', 'The speed is given twice. The last one counts.', s.n);

  const targets = out.filter(n => n.role === 'target');
  let count = 0;
  for (const n of targets) {
    if (/^\s*[\u2010-\u2015]/.test(plain(n))) { report('error', `This is a long dash, not the sign ${code('-')}. It often comes from copied text. Type it again.`, n); continue; }
    if (!fixed(n) && !/^[\da-f:]+%[\w.-]+(\/\d+)?$/i.test(n.raw)) continue;
    const t = readNetwork(plain(n)), before = words[words.findIndex(w => w.start === n.start) - 1];
    if (t.error && /^\d+(-\d+)?$/.test(plain(n)) && before && /,$/.test(before.raw)) report('error', `The space after the comma makes ${code(n.raw)} a target. Write the ports without spaces.`, n);
    else if (t.error) report('error', t.error, n);
    else { n.explanation = t.text; count += t.count; }
    if (t.kind === 'ipv6' && !on('-6')) report('error', `IPv6 addresses need ${code('-6')}.`, n);
    else if (t.kind !== 'ipv6' && t.kind !== 'name' && !t.error && on('-6')) report('error', `With ${code('-6')}, Nmap takes no IPv4 addresses.`, n);
    if (/^\d+$/.test(plain(n)) || !/^\w+$/.test(plain(n))) continue;
    if (Object.hasOwn(CATEGORIES, plain(n)) && before && on('--script')) report('warning', `${code(n.raw)} is read as a computer. Separate scripts with commas and without spaces.`, n);
  }
  if (!targets.length && !on('-iL', '-iR', '--iflist', '--script-help', '--script-updatedb', '--route-dst')) report('warning', `The target is missing: a name, an address or a network such as ${code('192.168.1.0/24')}.`, out[0]);
  if (count >= 2 ** 24) report('warning', `These are ${many(count)} addresses. Most of them belong to other people, and the scan takes very long.`, targets[0]);
  else if (count >= 4096 && on('-Pn') && !only) report('info', `With ${code('-Pn')}, Nmap scans all ${many(count)} addresses, also the unused ones. That takes very long.`, of('-Pn')!.n);

  const start = ctx.src.slice(0, out[0]?.start ?? 0).split(/[\n;|&(]/).pop()!, root = seen.find(s => NEEDS_ROOT.includes(s.flag) || s.flag === '-A');
  if (ctx.env === 'bash' && root && !/\b(sudo|doas|run0|pkexec)\b/.test(start) && !on('--privileged')) report('info', root.flag === '-A' && !seen.some(s => NEEDS_ROOT.includes(s.flag)) ? `Without ${code('sudo')}, ${code('-A')} leaves out the operating system and the route.` : `${code(seen.find(s => NEEDS_ROOT.includes(s.flag))!.flag)} needs root rights: ${code('sudo nmap …')}.`, root.n);
  else if (on('--unprivileged') && root && root.flag !== '-A') report('error', `${code(root.flag)} does not work with ${code('--unprivileged')}.`, root.n);
}

/** Mistakes with the versions of Netcat, as their manuals describe them. */
function explainNetcat(ctx: Ctx, name: string, out: SyntaxNode[], words: Word[]) {
  const used = usedFlags(out), on = (...f: string[]) => f.some(x => used.has(x));
  const report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => ctx.diagnostics.push({ severity, message, start: n.start, end: n.end });
  const option = (...f: string[]) => out.find(n => n.kind === 'option' && [n, ...n.children].some(x => (x.role ?? '').split(', ').some(r => f.includes(r)))) ?? out[0];
  if (on('-h', '--help', '--version')) return;
  const args = out.filter(n => n.kind !== 'option' && (n.role === 'host' || n.role === 'port')), listen = on('-l'), ncat = name === 'ncat', last = words[words.length - 1];
  const fixed = (n?: { raw: string }) => !!n && !/[$`%{]/.test(n.raw);
  const before = ctx.src.slice(Math.max(0, out[0].start - 2000), out[0].start), after = ctx.src.slice(last.end).split('\n', 1)[0];

  if (on('-U')) { if (args[0]) args[0].explanation = 'File of the Unix socket.'; }
  // `nc -l 1234`: the only word is the port.
  else if (listen && args.length === 1 && /^\d+$/.test(args[0].raw)) { args[0].kind = 'number'; args[0].explanation = 'Port to listen on.'; args[0].role = 'port'; }
  else if (listen && args.length) args[0].explanation = 'Own address to listen on.';
  const ports = args.filter(n => n.role === 'port');
  for (const p of ports) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(p.raw);
    if (m && [m[1], m[2]].some(x => x !== undefined && +x > 65535)) report('error', 'Ports go from 0 to 65535.', p);
    else if (m?.[2]) { if (ncat) report('error', 'Ncat cannot test several ports at once. Use `nc` or `nmap` for that.', p); else p.explanation = `Ports from ${m[1]} to ${m[2]}, one after the other.`; }
  }
  if (ncat && ports.length > 1) report('error', 'Ncat takes only one port. Use `nc` or `nmap` for several.', ports[1]);
  if (!listen && !args.length) report('warning', 'The host to connect to is missing.', out[0]);
  else if (!listen && !ncat && !on('-U') && args.length === 1 && fixed(args[0])) report('warning', 'The port is missing.', args[0]);

  if (listen && on('-z')) report('error', `${code('-l')} and ${code('-z')} do not work together: one listens, the other tests.`, option('-z'));
  if (!ncat && on('-k') && !listen) report('error', `${code('-k')} needs ${code('-l')}.`, option('-k'));
  if (name === 'nc' && listen && on('-w')) report('info', `The version from OpenBSD ignores ${code('-w')} together with ${code('-l')}: it waits without end.`, option('-w'));
  if (name === 'nc' && on('-x') && (listen || on('-s', '-u', '-U'))) report('error', `A proxy (${code('-x')}) does not work with ${code('-l')}, ${code('-s')}, ${code('-u')} or ${code('-U')}.`, option('-x'));
  if (name === 'nc.traditional' && listen && !on('-p')) report('error', `This version needs ${code('-p')} for the port: ${code('nc.traditional -l -p 1234')}.`, option('-l'));
  if (on('-z') && on('-u')) report('warning', 'With UDP, this test often reports open ports that are closed: UDP has no answer that confirms a connection.', option('-u'));
  if (name === 'nc' && !listen && !on('-N', '-q', '-z', '-d') && /^\s*<(?![<(&])/.test(after) && !/<\s*\/dev\/null/.test(after)) report('info', `After the file was sent, the connection can stay open. ${code('-N')} closes it (OpenBSD), or ${code('-q 0')} (Debian and the traditional version).`, out[0]);

  const runs = on('-e', '-c', '--exec', '--sh-exec', '--lua-exec');
  if (runs) {
    const n = option('-e', '-c', '--exec', '--sh-exec', '--lua-exec');
    if (name === 'nc') report('info', `${code('-e')} and ${code('-c')} exist only in the traditional version. Others stop with an error, or mean something else by it.`, n);
    if (listen && !on('--allow', '--allowfile')) report('warning', ncat ? `${OPEN_TO_ALL} Limit that with ${code('--allow')}.` : OPEN_TO_ALL, n);
    else if (!listen) report('warning', 'This gives the computer at the other end control of the program, with your rights. Attackers use such commands (reverse shell). Run it only if you know both sides.', n);
    if (ncat && ctx.env === 'bash' && on('-e')) {
      const v = words[words.findIndex(w => w.start === n.start) + 1];
      if (v && /^[\w.-]+$/.test(v.value)) report('warning', `${code('-e')} needs the full path of the program, e.g. ${code('/bin/bash')}. ${code('-c')} does not.`, v);
    }
  } else if (/(?:^|[\s|;&/])(?:ba|z|da|k)?sh\s+-i\b[^|]*\|&?\s*$/.test(before)) report('warning', `${listen ? OPEN_TO_ALL : 'This gives the computer at the other end control of the shell, with your rights.'} Attackers use such commands. Run it only if you know both sides.`, out[0]);

  if (!ncat) return;
  if (!listen && on('--broker', '--chat', '--allow', '--allowfile', '--deny', '--denyfile')) report('warning', `This option works only with ${code('-l')}.`, option('--broker', '--chat', '--allow', '--allowfile', '--deny', '--denyfile'));
  if (!listen && on('--ssl') && !on('--ssl-verify')) report('info', `${code('--ssl')} encrypts, but does not check who the server is. ${code('--ssl-verify')} does both.`, option('--ssl'));
  if (on('--ssl-trustfile') && !on('--ssl-verify')) report('warning', `${code('--ssl-trustfile')} has no effect without ${code('--ssl-verify')}.`, option('--ssl-trustfile'));
  const login = words[words.findIndex(w => w.raw === '--proxy-auth') + 1];
  if (on('--proxy-auth') && login && login.raw !== 'ncat' && fixed(login) && /:./.test(login.value)) report('info', `Other users can see the password in the list of processes. Safer: the variable ${code('NCAT_PROXY_AUTH')}.`, login);
}

/** Splits the addresses of socat into type, values and options. */
/** Options with a value, for reading the words of the SSH programs like getopt does. */
const SSH_TAKES: Record<string, string> = { ssh: 'BDEFIJLOPQRSWbceilmopw', autossh: 'MBDEFIJLOPQRSWbceilmopw', scp: 'DFJPSXcilo', sftp: 'BDFJPRSXbcilos', 'ssh-copy-id': 'iptFo', 'ssh-keygen': 'CDEFIMNOPRVYZabfgmnrstwz', 'ssh-add': 'EeHhSsTt', 'ssh-agent': 'aAEOPt', 'ssh-keyscan': 'fOpTt', sshfs: 'opF', sshpass: 'pfdP', sshd: 'CEcfghopu' };
const SSH_CONTROL: Record<string, string> = { check: 'Checks whether the shared connection is open.', conninfo: 'Shows information about the connection.', channels: 'Shows the open channels.', forward: 'Adds the forwardings of this command.', cancel: 'Removes the forwardings of this command.', proxy: 'Uses the connection as a proxy.', exit: 'Ends the shared connection.', stop: 'Accepts no further sessions.' };

/** Explains forwardings, settings after -o and servers of ssh and its relatives, and finds usual mistakes. */
function explainSsh(ctx: Ctx, name: string, out: SyntaxNode[], words: Word[]) {
  const report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => ctx.diagnostics.push({ severity, message, start: n.start, end: n.end });
  const all: SyntaxNode[] = [], collect = (ns: SyntaxNode[]) => { for (const n of ns) { all.push(n); collect(n.children); } };
  collect(out);
  interface Value { flag: string; text: string; at: number; start: number; end: number; plain: boolean }
  const values: Value[] = [], flags: { flag: string; w: Word }[] = [], rest: Word[] = [], takes = SSH_TAKES[name] ?? '';
  const isSsh = name === 'ssh' || name === 'autossh';
  const value = (flag: string, w: Word, from: number): Value => {
    const raw = ctx.src.slice(from, w.end), q = /^(["'])([^]*)\1$/.exec(raw), text = q ? q[2] : raw;
    return { flag, text, at: from + (q ? 1 : 0), start: from, end: w.end, plain: flag === 'o' && !q && /^\w+=(['"])[^'"$`\\]*\1$/.test(raw) || !/[$`\\]|\{\{|["']/.test(text) && !/%\w+%/.test(ctx.env === 'cmd' ? text : '') };
  };
  let k = 1, ended = false;
  for (; k < words.length; k++) {
    const w = words[k];
    if (!ended && w.raw === '--') { ended = true; continue; }
    if (ended || w.quoted && !/^-/.test(w.raw) || !/^-[^-]/.test(w.raw)) { rest.push(w); if (isSsh && rest.length === 2 || /^ssh(?:pass|-agent)$/.test(name)) break; continue; }
    for (let j = 1; j < w.raw.length; j++) {
      const f = w.raw[j];
      flags.push({ flag: f, w });
      if (!takes.includes(f)) continue;
      if (j + 1 < w.raw.length) values.push(value(f, w, w.start + j + 1));
      else if (words[k + 1]) values.push(value(f, words[++k], words[k].start));
      break;
    }
  }
  const has = (f: string) => flags.find(x => x.flag === f)?.w, of = (f: string) => values.find(v => v.flag === f);
  // `ssh -V` and similar need no server.
  if (isSsh && !rest.length && (has('V') || has('Q')) || name === 'sshpass' && (has('V') || has('h')) || name === 'ssh-copy-id' && (has('h') || has('?'))) {
    const i = ctx.diagnostics.findIndex(d => d.start === words[0].start && d.message.includes('missing required argument'));
    if (i >= 0) ctx.diagnostics.splice(i, 1);
    return;
  }
  const nodeOf = (v: { start: number; end: number }) => all.filter(n => n.start === v.start && n.end === v.end && n.kind !== 'option').pop();
  const child = (n: SyntaxNode | undefined, kind: SyntaxKind, p: { start: number; end: number; raw: string }, at: number, text: string, sure: Confidence = 'verified') => {
    if (n && p.raw) n.children.push(node(ctx, kind, at + p.start, at + p.end, p.raw, text, sure, { parent: n.id }));
  };
  const target = (v: Value, n: SyntaxNode | undefined, file: boolean) => {
    if (!v.plain) return undefined;
    const t = readTarget(v.text, file);
    if (t && (t.user || t.port || t.path) && n && n.children.every(c => c.kind === 'path-part')) {
      n.children = [];
      if (t.user) child(n, 'argument', t.user, v.at, 'User name on the server.');
      child(n, 'argument', t.host, v.at, 'Name or address of the server, or a name from `~/.ssh/config`.');
      if (t.port) child(n, 'number', t.port, v.at, 'Port of the server.');
      if (t.path) child(n, 'path', t.path, v.at, t.path.raw.startsWith('/') || t.path.raw.startsWith('~') ? 'Path on the server.' : 'Path on the server, starting in your home folder.');
    }
    return t;
  };
  const setting = (v: Value, start: number, text: string, n: SyntaxNode | undefined, side: Side) => {
    const { name: key, args, open } = splitLine(text);
    if (!key) return;
    const found = findKey(key.value, side), spot = { start: v.at + start, end: v.at + start + text.length };
    if (found.key) {
      const more = valueText(found.key, args.map(a => a.value));
      child(n, 'keyword', key, v.at + start, found.key.text);
      if (args.length) {
        const a = { start: args[0].start, end: args[args.length - 1].end, raw: text.slice(args[0].start, args[args.length - 1].end) };
        child(n, 'option-value', a, v.at + start, more || `Value of ${code(found.key.name)}.`);
        const inner = n?.children[n.children.length - 1];
        if (inner && found.key.kind === 'c' && a.raw !== 'none' && (ctx.nested ?? 0) < 3) {
          ctx.nested = (ctx.nested ?? 0) + 1;
          const quote = /^(["'])[^]*\1$/.test(a.raw) ? 1 : 0;
          inner.children = walkScript(ctx, parseBash(' '.repeat(inner.start + quote) + a.raw.slice(quote, a.raw.length - quote)), inner.id);
          ctx.nested--;
        }
      }
      for (const h of open ? [] : checkSetting(found.key, args.map(a => a.value), side)) report(h.severity, h.text, spot);
    } else if (found.old) { child(n, 'keyword', key, v.at + start, 'Setting without effect.'); report('info', `OpenSSH no longer uses ${code(key.value)}.`, spot); }
    else if (found.extra) child(n, 'keyword', key, v.at + start, found.extra);
    else { child(n, 'keyword', key, v.at + start, 'CMDUS does not know this setting.', 'unknown'); report('warning', `${code(key.value)} is not a setting of OpenSSH.`, spot); }
  };

  for (const v of values) {
    const n = nodeOf(v), f = v.flag;
    if (!v.plain || !v.text) { if (f === 'N' && name === 'ssh-keygen' && !v.text) report('info', 'Without a passphrase, everybody who gets the file can use the key. For your own logins, set a passphrase and use `ssh-agent`.', v); continue; }
    if (isSsh && (f === 'L' || f === 'R' || f === 'D')) {
      const r = readForward(v.text, f);
      if (!r) { report('error', f === 'D' ? `${code('-D')} needs a port, such as ${code('1080')}.` : `${code(`-${f}`)} needs the form ${code('port:host:hostport')}, such as ${code('8080:localhost:80')}.`, v); continue; }
      if (n) { n.explanation = r.text; for (const p of r.parts) child(n, p.port ? 'number' : 'argument', p, v.at, p.text); }
      if (r.reach === 'all') report(f === 'R' ? 'info' : 'warning', f === 'R' ? `This opens the port for other computers only if the server allows it with ${code('GatewayPorts')}.` : 'Every computer that can reach yours can use this port. Without an address, only your own programs can.', v);
      else if (f !== 'R' && ctx.env === 'bash' && /^\d+$/.test(r.listen.port ?? '') && +r.listen.port! < 1024) report('info', 'On Linux, ports below 1024 normally need root. Use a higher one, such as 8080.', v);
    } else if (f === 'W' && isSsh) { if (!/^(?:\[[^\]]+\]|[^:]+):(?:[\w-]+|%p)$/.test(v.text)) report('error', `${code('-W')} needs ${code('host:port')}.`, v); }
    else if (f === 'O' && isSsh) { if (Object.hasOwn(SSH_CONTROL, v.text)) { if (n) n.explanation = SSH_CONTROL[v.text]; } else report('error', `Possible after ${code('-O')}: ${Object.keys(SSH_CONTROL).map(code).join(', ')}.`, v); }
    else if (f === 'o' && name === 'sshfs') {
      let at = 0;
      for (const o of v.text.split(',')) {
        const key = o.split('=')[0], low = key.toLowerCase();
        if (Object.hasOwn(SSHFS_OPTIONS, low)) {
          child(n, 'keyword', { start: at, end: at + key.length, raw: key }, v.at, SSHFS_OPTIONS[low]);
          if (o.length > key.length + 1) child(n, 'option-value', { start: at + key.length + 1, end: at + o.length, raw: o.slice(key.length + 1) }, v.at, `Value of ${code(key)}.`);
        } else if (findKey(key, 'client').key) setting(v, at, o, n, 'client');
        else child(n, 'keyword', { start: at, end: at + key.length, raw: key }, v.at, 'Mount option of FUSE, or a setting that CMDUS does not know.', 'structural');
        at += o.length + 1;
      }
    } else if (f === 'o' && name !== 'ssh-keygen') setting(v, 0, v.text, n, name === 'sshd' ? 'server' : 'client');
    else if ((f === 'p' && takes.includes('p') && name !== 'sshpass' || f === 'P' && /^s(?:cp|ftp)$/.test(name)) && !/^(?:\d+|[a-z][a-z\d-]*)$/i.test(v.text) || /^\d+$/.test(v.text) && (f === 'p' && name !== 'sshpass' || f === 'P' && /^s(?:cp|ftp)$/.test(name)) && (+v.text > 65535 || +v.text === 0)) report('error', 'Ports go from 1 to 65535.', v);
    else if (f === 'P' && isSsh && /^\d+$/.test(v.text)) report('warning', `For ssh, the port is the small ${code('-p')}. The capital ${code('-P')} sets a tag.`, v);
    else if (f === 'J' && v.text !== 'none') {
      let at = 0;
      const many = v.text.includes(',');
      for (const j of v.text.split(',')) {
        const m = /^(?:ssh:\/\/)?(?:([^@]*)@)?(\[[^\]]+\]|[^:@/]+)(?::(\d+))?$/.exec(j);
        if (!m) report('error', `A jump host needs the form ${code('user@host:port')}.`, { start: v.at + at, end: v.at + at + j.length });
        else if (many) child(n, 'argument', { start: at, end: at + j.length, raw: j }, v.at, at ? 'Next jump host.' : 'First jump host.');
        at += j.length + 1;
      }
    } else if (f === 'e' && isSsh) { if (!/^(?:.|\^.|none)$/i.test(v.text)) report('error', `${code('-e')} needs one character, ${code('^')} and a letter, or ${code('none')}.`, v); }
    else if ((f === 'c' || f === 'm') && isSsh || f === 'c' && /^s(?:cp|ftp)$/.test(name)) for (const h of checkSetting(findKey(f === 'c' ? 'ciphers' : 'macs', 'client').key!, [v.text], 'client')) report(h.severity, h.text, v);
    else if (f === 'i' && isSsh && v.text.endsWith('.pub')) report('info', 'This is the public key. It works only if the agent holds the private one. Normally, give the file without `.pub`.', v);
  }

  if (isSsh) {
    const [host, first] = rest, dest = host && value('', host, host.start);
    if (dest) {
      const t = target(dest, nodeOf(dest), false);
      const wrong = dest.plain && !t?.uri && !/^\[?[\da-f]*:[\da-f]*:[\da-f:.%\w]*\]?$/i.test(t?.host.raw ?? '') && /^([^:]+):(.*)$/.exec(t?.host.raw ?? '');
      if (wrong) report('warning', /^\d+$/.test(wrong[2]) ? `ssh takes ${code(wrong[0])} as the whole name of the server. For the port, use ${code(`-p ${wrong[2]}`)}.` : `ssh takes ${code(wrong[0])} as the whole name of the server. Paths work only with ${code('scp')}, ${code('sftp')} and ${code('rsync')}.`, host);
    }
    if (has('f') && name === 'ssh' && !has('N') && !first && host && !has('W')) report('error', `${code('-f')} needs a command, or ${code('-N')} for port forwarding only.`, has('f')!);
    if (has('s') && !first && host) report('error', `${code('-s')} needs the name of a service, such as ${code('sftp')}.`, has('s')!);
    if (has('A')) report('info', `The administrator of the server can use your keys while you are connected. To go on to another server, ${code('-J')} is safer.`, has('A')!);
    if (first && has('N')) report('warning', `With ${code('-N')}, the command does not run.`, first);
    if (first) {
      const last = words[words.length - 1], after = ctx.src.slice(last.end);
      if (first.raw === 'cd' && /^\s*(?:&&|;)/.test(after)) report('warning', 'Only `cd` runs on the server. Everything after it runs on your computer. Put the whole command line in quotes.', { start: first.start, end: last.end });
      if (/^["']?sudo\s/.test(ctx.src.slice(first.start, last.end)) && !has('t') && !/sudo\s+-\w*n/.test(ctx.src.slice(first.start, last.end))) report('info', `If ${code('sudo')} asks for a password, it needs ${code('-t')}.`, first);
      if (first.raw.startsWith('"') && ctx.env === 'bash' && /(?:^|[^\\])\$[A-Za-z_({]/.test(first.raw)) report('info', 'In double quotes, your own shell replaces `$` values before ssh starts. For values of the server, use single quotes.', first);
    }
    if (ctx.env === 'bash' && host && !has('n') && !has('f') && /\bwhile\b[^\n;]*\bread\b(?:(?!\bdone\b)[^])*$/.test(ctx.src.slice(0, words[0].start)) && !/<\s*\/dev\/null/.test(ctx.src.slice(words[words.length - 1].end).split(/[\n;]/, 1)[0])) report('warning', `ssh reads the rest of the list, so the loop ends after one round. Use ${code('ssh -n')}.`, words[0]);
    if (name === 'autossh' && !of('M') && !/AUTOSSH_PORT/.test(ctx.src)) report('warning', `autossh needs ${code('-M')}, for example ${code('-M 0')}, or the variable ${code('AUTOSSH_PORT')}.`, words[0]);
  }
  if (name === 'ssh-copy-id' && rest[0]) { const v = value('', rest[0], rest[0].start); target(v, nodeOf(v), false); }
  if (name === 'scp' || name === 'sftp' || name === 'sshfs') {
    const local = (s: string) => ctx.env !== 'bash' && /^[a-z]:/i.test(s);
    let remote = false, sure = rest.length > 1;
    for (const w of name === 'scp' ? rest : rest.slice(0, 1)) {
      if (local(w.raw.replace(/^["']/, ''))) continue;
      const v = value('', w, w.start);
      if (!v.plain) { sure = false; continue; }
      const t = target(v, nodeOf(v), name === 'scp' || v.text.includes(':'));
      if (t?.path || t?.uri) remote = true;
      if (name === 'scp' && t && !t.uri && /^\d+(?:\/|$)/.test(t.path!.raw)) report('info', `After the colon comes a path, not a port. For the port, use ${code(`-P ${parseInt(t.path!.raw)}`)}.`, w);
    }
    if (name === 'scp' && sure && !remote) report('warning', `No path has a server in front, so scp only copies on your own computer. Write ${code('host:path')}.`, words[0]);
    if (name === 'sshfs' && sure && !remote && value('', rest[0], 0).plain) report('error', `The folder on the server needs a colon: ${code('host:')} or ${code('host:/folder')}.`, rest[0]);
    const p = name !== 'sshfs' && has('p');
    if (p && /^\d+$/.test(words[words.indexOf(p) + 1]?.raw ?? '')) report('warning', `${code('-p')} keeps times and permissions. The port is the capital ${code('-P')}.`, p);
  }
  if (name === 'ssh-keygen') {
    const t = of('t'), type = t?.plain ? t.text.toLowerCase() : '', n = t && nodeOf(t), b = of('b'), bits = b && /^\d+$/.test(b.text) ? +b.text : 0;
    if (t && n && Object.hasOwn(KEY_TYPES, type)) n.explanation = KEY_TYPES[type];
    if (type === 'dsa') report('error', 'OpenSSH 10 no longer makes DSA keys, and servers refuse them. Use `ed25519`.', t!);
    if (type === 'rsa' && bits && bits < 1024) report('error', 'RSA keys need at least 1024 bits. Use 3072 or more.', b!);
    else if (type === 'rsa' && bits && bits < 3072) report('warning', 'This RSA key is short. Use at least 3072 bits, or `-t ed25519`.', b!);
    if (type === 'ecdsa' && bits && ![256, 384, 521].includes(bits)) report('error', 'ECDSA keys have 256, 384 or 521 bits.', b!);
    if (type.startsWith('ed25519') && b) report('info', '`-b` has no effect here: these keys always have the same size.', b);
    for (const v of values.filter(x => /[NP]/.test(x.flag) && x.text && x.plain)) report('warning', 'The passphrase stays in the history of the shell and is visible in the list of processes. Leave the option out: ssh-keygen asks for it.', v);
    if (has('R')) for (const v of values.filter(x => x.flag === 'R')) report('info', 'A changed key can also mean an attack. First ask why the key of the server changed.', v);
  }
  if (name === 'sshpass') {
    const v = of('p');
    if (v?.text) report('warning', `Other users can see this password in the list of processes, and it stays in the history. Safer: a key (${code('ssh-copy-id')}), or at least ${code('-f')} or ${code('-e')}.`, v);
  }
  if (name === 'ssh-agent' && ctx.env === 'bash' && !rest.length && !has('V') && !has('u') && !has('D') && !has('d') && !/(?:\$\(|`|<\()\s*$/.test(ctx.src.slice(0, words[0].start))) report('info', `ssh-agent only prints commands. To use them: ${code(`eval "$(${words.map(w => w.raw).join(' ').slice(0, 80)})"`)}.`, words[0]);
  if (name === 'ssh-agent' && ctx.env !== 'bash' && !rest.length) report('info', `On Windows, the agent is a service: ${code('Start-Service ssh-agent')} in PowerShell as administrator. Once before, ${code('Set-Service ssh-agent -StartupType Manual')}.`, words[0]);
  if (name === 'ssh-keyscan' && /^[^\n;|&]*>>?\s*\S*known_hosts/.test(ctx.src.slice(words[words.length - 1].end))) report('info', 'This trusts whoever answers now. Compare the fingerprint with one from the administrator: `ssh-keygen -lf file`.', words[0]);
}

function explainSocat(ctx: Ctx, out: SyntaxNode[], risks: Set<RiskTag>) {
  if (['-h', '-hh', '-hhh', '-V'].some(f => usedFlags(out).has(f))) return;
  const list = out.filter(n => /^address[12]$/.test(n.role ?? '')), read: { n: SyntaxNode; a: SocatAddress }[] = [];
  const report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => ctx.diagnostics.push({ severity, message, start: n.start, end: n.end });
  if (list.length < 2) report('error', 'socat needs two addresses. For the terminal, write `-`.', list[0] ?? out[0]);
  for (const n of list) {
    const quote = /^(['"])[^'"]*\1$/.test(n.raw) ? 1 : 0, text = n.raw.slice(quote, n.raw.length - quote);
    if (!text || n.children.length || n.kind === 'placeholder' || text.length > 5000 || /\$\(|`|!!|\{\{/.test(text)) continue;
    const a = readSocat(text), at = n.start + quote, add = (kind: SyntaxKind, p: { start: number; end: number; raw: string }, what: string, sure: Confidence = 'verified') => { const c = node(ctx, kind, at + p.start, at + p.end, p.raw, what, sure, { parent: n.id }); n.children.push(c); return c; };
    read.push({ n, a });
    if (a.name.raw) add('keyword', a.name, a.what ? `${a.what}${a.ip ? ` Only IPv${a.ip}.` : ''}` : `CMDUS does not know the address type ${code(a.name.raw)}.`, a.what ? 'verified' : 'unknown');
    if (a.what) n.explanation = `${n.role === 'address1' ? 'First' : 'Second'} address. ${a.what}`;
    if (a.wrong) report('error', `This address needs the form ${code(a.wrong)}.`, n);
    for (const p of a.params) if (p.raw) {
      const c = add(p.label === 'file' ? 'path' : /port$/.test(p.label) ? 'number' : 'argument', p, p.label === 'command' ? 'Command to start.' : `${p.label[0].toUpperCase()}${p.label.slice(1)}.`);
      if (/^(?:port|proxy port)$/.test(p.label) && /^\d+$/.test(p.raw) && +p.raw > 65535) report('error', 'Ports go from 0 to 65535.', c);
      const q = /^(['"])([^'"\\$]*)\1$/.exec(p.raw), inner = q ? q[2] : p.raw;
      if (p.label === 'command' && inner && !/['"\\$]/.test(inner) && (ctx.nested ?? 0) < 3) {
        ctx.nested = (ctx.nested ?? 0) + 1;
        const script = parseBash(' '.repeat(c.start + (q ? 1 : 0)) + inner);
        c.children = walkScript(ctx, script, c.id);
        ctx.nested--;
        risks.add('system-modification');
      }
    }
    for (const o of a.options) { const known = Object.hasOwn(SOCAT_OPTIONS, o.name); add('option', o, known ? SOCAT_OPTIONS[o.name] : /^b\d{2,7}$/.test(o.name) ? `Speed of the serial port: ${o.name.slice(1)} baud.` : `CMDUS does not know the address option ${code(o.name)}.`, known || /^b\d{2,7}$/.test(o.name) ? 'verified' : 'unknown'); }
  }
  const has = (a: SocatAddress, ...o: string[]) => a.options.some(x => o.includes(x.name));
  for (const { n, a } of read) {
    const listens = /^(?:TCP|OPENSSL|SCTP)-LISTEN$/.test(a.type ?? '');
    if (listens && !has(a, 'fork') && read.some(x => /^(?:TCP|UDP|OPENSSL|UNIX-CONNECT|UNIX-CLIENT|EXEC|SYSTEM|SHELL)$/.test(x.a.type ?? ''))) report('info', `Without ${code('fork')}, socat ends after the first connection.`, n);
    if (a.type?.startsWith('OPENSSL') && a.options.some(o => o.name === 'verify' && o.value === '0')) report('warning', a.type.endsWith('LISTEN') ? `With ${code('verify=0')}, everyone can connect: clients need no certificate.` : `With ${code('verify=0')}, socat does not check who the server is.`, n);
    if (/-(?:LISTEN|RECVFROM)$/.test(a.type ?? '') && !a.type!.startsWith('UNIX') && !has(a, 'range', 'bind', 'tcpwrap', 'allow-table') && !(a.type === 'OPENSSL-LISTEN' && !a.options.some(o => o.name === 'verify' && o.value === '0')) && read.some(x => /^(?:EXEC|SYSTEM|SHELL)$/.test(x.a.type ?? ''))) report('warning', `${OPEN_TO_ALL} Limit that with ${code('bind=127.0.0.1')} or ${code('range=…')}.`, n);
    if (/^(?:EXEC|SYSTEM|SHELL)$/.test(a.type ?? '') && a.params.some(p => /(?:^|[\s/'"])(?:ba|z|da|k)?sh\b/.test(p.raw)) && read.some(x => /^(?:TCP|OPENSSL|UDP)$/.test(x.a.type ?? ''))) report('warning', 'This gives the computer at the other end control of the shell, with your rights. Attackers use such commands (reverse shell). Run it only if you know both sides.', n);
  }
}

/** Commands of OpenSSL that take several files; what follows the first file is a file too. */
const SSL_FILES = /^(?:dgst|verify|md5|sha\d.*|blake.*|rmd160|sm3|shake\d+)$/;

/** Mistakes with openssl. Each was tried with OpenSSL 3.5. */
function explainOpenssl(ctx: Ctx, spec: CommandSpec, words: Word[]) {
  const sub = words[1]?.value ?? '', s = Object.hasOwn(spec.subcommands ?? {}, sub) ? spec.subcommands![sub] : undefined;
  if (!s) return;
  const report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => ctx.diagnostics.push({ severity, message, start: n.start, end: n.end });
  const takes = new Map((s.options ?? []).flatMap(o => o.flags.map(f => [f, !!o.arg] as const)));
  const used = new Map<string, { flag: Word; value?: Word }>(), rest: Word[] = [];
  for (let i = 2; i < words.length; i++) {
    const w = words[i], f = w.raw.replace(/^--(?=.)/, '-');
    if (!/^-./.test(w.raw)) { rest.push(...words.slice(i)); break; }
    used.set(f, takes.get(f) ? { flag: w, value: words[++i] } : { flag: w });
  }
  const on = (f: string) => used.has(f), val = (f: string) => used.get(f)?.value, fixed = (w?: Word) => !!w && !/\{\{|\$|`|%/.test(w.raw);
  if (on('-help')) return;

  const late = rest.slice(1).find(w => takes.has(w.raw.replace(/^--/, '-')));
  if (late) report('error', SSL_FILES.test(sub) ? `Options must stand before the files. Here, OpenSSL takes ${code(late.raw)} for a file.` : `Options must stand before ${code(rest[0].raw)}. OpenSSL stops here with an error.`, late);

  for (const f of ['-pass', '-passin', '-passout']) {
    const v = val(f);
    if (!fixed(v)) continue;
    if (/^pass:./.test(v!.value)) report('info', `Other users can see the password in the list of processes, and the shell saves it. Safer: ${code('env:NAME')} or ${code('file:path')}.`, v!);
    else if (!/^(?:pass|env|file|fd):|^stdin$/.test(v!.value)) report('error', `The value says where the password comes from. For the password itself, write ${code(`pass:${v!.value}`)}.`, v!);
  }
  const subj = val('-subj');
  if (fixed(subj) && sub !== 'storeutl' && subj!.value && !subj!.value.startsWith('/')) report('error', `The name must begin with ${code('/')}, e.g. ${code('/CN=example.org')}.`, subj!);
  const size = sub === 'genrsa' ? rest[0] : /^rsa:\d+$/.test(val('-newkey')?.value ?? '') ? val('-newkey') : /^rsa_keygen_bits:\d+$/.test(val('-pkeyopt')?.value ?? '') ? val('-pkeyopt') : undefined;
  const bits = +(/(\d+)$/.exec(size?.value ?? '')?.[1] ?? 0);
  if (size && bits && bits < 2048) report('warning', bits < 512 ? 'OpenSSL does not create RSA keys below 512 bits. Use at least 2048.' : 'This RSA key is too short to be safe. Use at least 2048 bits.', size);

  if (sub === 'req') {
    if (on('-days') && !on('-x509') && !on('-CA')) report('warning', `${code('-days')} has no effect without ${code('-x509')}: a request has no end date. The CA sets it.`, used.get('-days')!.flag);
    if (on('-x509') && !on('-addext') && !on('-config') && !on('-extensions') && !on('-copy_extensions') && !on('-in')) report('info', `Browsers ignore the name in ${code('CN')}. For a website, add ${code('-addext "subjectAltName=DNS:example.org"')}.`, used.get('-x509')!.flag);
  }
  if (sub === 'x509' && on('-req')) {
    if (!['-CA', '-key', '-signkey', '-CAkey'].some(on)) report('error', `A key to sign with is missing: ${code('-CA')} with ${code('-CAkey')}, or ${code('-key')}.`, used.get('-req')!.flag);
    else if (!on('-copy_extensions') && !on('-extfile')) report('info', `The host names in the request (subjectAltName) are not taken over. ${code('-copy_extensions copy')} or ${code('-extfile')} does that.`, used.get('-req')!.flag);
  }
  const aead = /^(?:enc)$/.test(sub) ? [...used.keys()].find(f => /-(?:gcm|ccm|ocb|siv)$|poly1305$/i.test(f)) : undefined;
  if (aead) report('error', `${code('openssl enc')} does not support this kind of cipher (AEAD). Use for example ${code('-aes-256-cbc')}, or a program such as ${code('age')} or ${code('gpg')}.`, used.get(aead)!.flag);
  const encrypts = (sub === 'enc' || /^(?:aes|chacha|des)/.test(sub)) && !aead && (sub !== 'enc' || [...used.keys()].some(f => /^-(?:aes|aria|camellia|chacha|des|bf|rc|sm4|seed|idea|cast)/.test(f)));
  if (encrypts && !on('-P') && !on('-list') && !on('-ciphers')) {
    if (on('-K') && !on('-iv') && ![sub, ...used.keys()].some(f => /-ecb$/.test(f))) report('error', `With ${code('-K')}, the start value is missing: ${code('-iv')}.`, used.get('-K')!.flag);
    if (!on('-K') && !on('-pbkdf2') && !on('-iter')) report('warning', on('-d') ? `Without ${code('-pbkdf2')}, only files open that were encrypted without it.` : `Without ${code('-pbkdf2')}, the password is easy to guess by trying. Decryption then needs ${code('-pbkdf2')} too.`, words[1]);
    if (!on('-K') && on('-iter') && !on('-d') && fixed(val('-iter')) && +val('-iter')!.value < 10000) report('warning', 'That is few rounds. More rounds make it harder to guess the password: 600000 is a usual number today.', val('-iter')!);
  }
  if (sub === 'dgst') {
    for (const f of ['-verify', '-prverify']) if (on(f) && !on('-signature')) report('error', `The signature to check is missing: ${code('-signature file')}.`, used.get(f)!.flag);
    if ((on('-sign') || on('-verify')) && !late && rest.length > 1) report('error', 'OpenSSL can sign or check only one file at a time.', rest[1]);
  }
  if (sub === 'verify' && rest.length && !['-CAfile', '-CApath', '-CAstore', '-trusted', '-untrusted'].some(on)) report('info', `This checks only against the certificates that the system trusts. For your own CA, add ${code('-CAfile ca.pem')}.`, words[1]);
  if (sub === 's_client') {
    const before = ctx.src.slice(Math.max(0, words[0].start - 200), words[0].start), after = ctx.src.slice(words[words.length - 1].end).split('\n', 1)[0];
    if (ctx.env === 'bash' && !/\|&?\s*$/.test(before) && !/^[^|;&]*</.test(after)) report('info', `The command waits for input after it connected. ${code('</dev/null')} at the end lets it stop.`, words[1]);
  }
}

const GREPS = /^(?:z|bz|xz|lz)?[ef]?grep$|^(?:rgrep|zipgrep)$/;
const GREP_PARTS: Record<string, string> = { mt: 'matching text', ms: 'matching text in shown lines', mc: 'matching text in context lines', sl: 'whole shown lines', cx: 'whole context lines', fn: 'file names', ln: 'line numbers', bn: 'byte positions', se: 'separators', rv: 'swaps `sl` and `cx` with `-v`', ne: 'does not clear to the end of the line' };
const grepColors = (v: string) => v.split(':').slice(0, 20).map(p => p.split('=')[0]).filter(k => Object.hasOwn(GREP_PARTS, k)).map(k => `${code(k)}: ${GREP_PARTS[k]}.`).join(' ');

/** Mistakes with grep that give no result, or another one than expected. Checked with GNU grep. */
function explainGrep(ctx: Ctx, name: string, out: SyntaxNode[], words: Word[], dashes: number) {
  const used = usedFlags(out), on = (f: string) => used.has(f);
  const report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => ctx.diagnostics.push({ severity, message, start: n.start, end: n.end });
  const flat = out.flatMap(n => (n.kind === 'option' ? [n, ...n.children] : []));
  const option = (...f: string[]) => flat.find(n => n.kind === 'option' && (n.role ?? '').split(', ').some(x => f.includes(x))) ?? out[0];
  if (on('--help') || on('--version') || on('-V')) return;
  const fixed = (w: Word) => !/\{\{|\$|`/.test(w.raw);
  const at = new Set(out.filter(n => n.kind !== 'option' && n.role).map(n => n.start)), args = words.slice(1).filter(w => at.has(w.start) && w.raw !== '--');
  const elsewhere = on('-e') || on('-f'), pattern = elsewhere ? undefined : args[0], files = elsewhere ? args : args.slice(1);
  const recursive = on('-r') || on('-R') || name === 'rgrep' || flat.some(n => /^(-d|--directories=)recurse$/.test(n.raw));
  if (!elsewhere && !pattern) return;

  const before = ctx.src.slice(Math.max(0, out[0].start - 2000), out[0].start), piped = /\|&?\s*$/.test(before);
  if (name === 'grep' && piped && /(?:^|[\n;&|(]\s*)ps(?:\s[^|;&\n]*)?\|&?\s*$/.test(before) && pattern && /^\w/.test(pattern.value) && !on('-v')) report('info', `The result can include this grep itself. ${code('pgrep -af name')} does not, or write ${code(`'[${pattern.value[0]}]${pattern.value.slice(1, 40)}'`)}.`, pattern);

  const kinds = ([['-E', '--extended-regexp'], ['-F', '--fixed-strings'], ['-G', '--basic-regexp'], ['-P', '--perl-regexp']] as const).filter(f => on(f[0]));
  if (kinds.length > 1) report('warning', `${kinds.map(k => code(k[0])).join(' and ')} do not belong together. Some versions of grep stop, others use only the last one.`, option(kinds[kinds.length - 1][0]));
  if (on('-o') && on('-v')) report('warning', '`-o` and `-v` together show nothing: a line without a match has no matching part.', option('-v'));
  if (on('-c') && on('-o')) report('warning', `${code('-c')} counts lines, not matches, also with ${code('-o')}. For the number of matches, use ${code('grep -o … | wc -l')}.`, option('-c'));
  if (on('-l') && on('-v')) report('info', '`-lv` lists files with any line that does not match. For files without a match, use `-L`.', option('-l'));

  // `-ei` means: search for `i`.
  const short = flat.find(n => n.kind === 'option' && /^-[A-Za-z]*e[ivnrlcowEHhsx]{1,4}$/.test(n.raw));
  if (short && on('-e') && args.length) report('warning', `Everything after ${code('e')} is the pattern, here ${code(short.raw.slice(short.raw.indexOf('e') + 1))}. Write ${code('-e')} last.`, short);
  if (pattern && fixed(pattern)) {
    const v = pattern.value;
    if (pattern.quoted && v.length > 1 && v.startsWith('-') && !(dashes < Infinity)) report('error', `grep reads this as an option, also in quotes. Write ${code(`-e ${pattern.raw}`)}, or ${code('--')} before it.`, pattern);
    else if (/^\*\.\w+$/.test(v) && !on('-F')) report('warning', `This is a form for file names, not a regular expression. To search only in such files, use ${code(`--include='${v}'`)}.`, pattern);
  }
  if (recursive) {
    const star = files.find(w => !w.quoted && /^\*\.\w+$/.test(w.raw));
    if (star) report('warning', `The shell replaces ${code(star.raw)} with files of this folder only, so grep does not look into other folders. Use ${code(`--include='${star.raw}'`)} and a folder such as ${code('.')}.`, star);
  } else {
    const folder = files.find(w => /^\.{1,2}\/?$|\/$/.test(w.value) && fixed(w));
    if (folder && !on('-d')) report('warning', `${code(folder.value)} is a folder. grep needs ${code('-r')} to search in it.`, folder);
    const dir = flat.find(n => /^--exclude-dir/.test(n.raw));
    if (dir) report('warning', '`--exclude-dir` works only together with `-r`.', dir);
    if (!files.length && /(?:^|[\n;&])[ \t]*$/.test(before) && !/^[^|;&\n]*</.test(ctx.src.slice(words[words.length - 1].end, words[words.length - 1].end + 200)) && !/\b(?:do|then|while|if)\b|[({]/.test(before)) report('info', 'No file is given, so grep waits for text from the keyboard or a pipe.', out[0]);
  }
  for (const n of flat) {
    const m = /^--(include|exclude|exclude-dir)=(.*)$/s.exec(n.raw);
    if (!m) continue;
    const quoted = /['"\\]/.test(m[2]), v = m[2].replace(/['"]/g, '');
    if (quoted && /\{[^{}]*,[^{}]*\}/.test(v)) report('warning', `grep does not know ${code('{a,b}')}. Repeat the option: ${/^([^{}]*)\{([^{},]*),([^{},]*)/.exec(v)!.slice(1).reduce((a, x, i, all) => (i ? [...a, code(`--${m[1]}='${all[0]}${x}'`)] : a), [] as string[]).join(' ')}.`, n);
    else if (m[1] === 'exclude-dir' && /[^/]\/[^/]|^\.\//.test(v)) report('warning', `grep compares only the name of the folder here, so a path does not match. Use ${code(`--exclude-dir=${v.replace(/\/+$/, '').split('/').pop()}`)}.`, n);
  }
}

/** `findstr "two words"` looks for either word. */
/** The same letters mean other things in the versions for Windows, Linux and macOS. The Windows part was checked with Windows 11. */
function explainNetstat(ctx: Ctx, name: string, out: SyntaxNode[], words: Word[]) {
  const report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => ctx.diagnostics.push({ severity, message, start: n.start, end: n.end });
  const last = words[words.length - 1], rest = ctx.src.slice(last.end).split('\n', 1)[0], filter = /^\s*\|\s*(findstr|find|grep)\b([^|]*?)(["']?)(?<![\d:])(:?\d{1,4})( ?)\3\s*(?:$|[|;&>])/i.exec(rest);
  if (filter && !(filter[5] && (filter[1].toLowerCase() !== 'findstr' || /\/c:$/i.test(filter[2])))) {
    const at = last.end + filter[0].lastIndexOf(filter[4]), port = filter[4].replace(':', '');
    const better = filter[1].toLowerCase() === 'findstr' ? `findstr /c:":${port} "` : `${filter[1]} ":${port} "`;
    report('info', `This also finds longer numbers, such as port ${port}0. Better: \`${better}\`, with a space after the number.${filter[1].toLowerCase() === 'findstr' ? ' Without `/c:`, findstr ignores the space.' : ''}`, { start: at, end: at + filter[4].length });
  }
  if (name === 'ss') return;
  const used = usedFlags(out), on = (f: string) => used.has(f), letters = words.slice(1).filter(w => /^-[A-Za-z0-9]+$/.test(w.raw));
  if (ctx.env !== 'bash') {
    const linux = letters.find(w => /[lu46]/i.test(w.raw)) ?? words.slice(1).find(w => w.raw.startsWith('--'));
    if (linux) report('error', `${code(linux.raw)} is for Linux. On Windows, netstat prints only its help then. Use ${code('netstat -ano')}.`, linux);
    const p = words.findIndex(w => /^[-/][a-z]*p$/i.test(w.raw)), v = words[p + 1];
    if (p > 0 && !linux && (!v || /^\w+$/.test(v.raw) && !(on('-s') ? /^(ip|icmp|tcp|udp)(v6)?$/i : /^(tcp|udp)(v6)?$/i).test(v.raw))) report('error', `After ${code('-p')}, a protocol must follow: ${code('TCP')}, ${code('UDP')}, ${code('TCPv6')} or ${code('UDPv6')}.`, v ?? words[p]);
    return;
  }
  const value = out.find(n => n.role === 'value');
  if (value) report('info', `This is the form of macOS and BSD. On Linux, ${code('-p')} and ${code('-f')} take no value.`, value);
  const ano = letters.find(w => /^-(?=.*a)(?=.*n)(?=.*o)[ano]+$/.test(w.raw));
  if (ano) report('info', `On Linux, ${code('-o')} shows timers. The process number comes with ${code('-p')}: ${code('netstat -anp')}. Only on Windows, ${code('-o')} shows it.`, ano);
  const views = ['-r', '-i', '-s', '-g', '-M'].filter(on);
  if (views.length > 1 && !value && !on('-I') && !on('-b')) report('warning', `On Linux, only one of ${views.map(code).join(' and ')} works at a time.`, words[1]);
}

function explainFindstr(ctx: Ctx, out: SyntaxNode[], words: Word[]) {
  const n = out.find(x => x.role === 'text'), w = n && words.find(x => x.start === n.start);
  if (!n || !w || !/\S \S/.test(w.value) || usedFlags(out).has('/g:')) return;
  ctx.diagnostics.push({ severity: 'info', message: `findstr looks for each word on its own here. For the whole text, write ${code(`/c:"${w.value}"`)}.`, start: n.start, end: n.end });
}

/** Git: revisions, refspecs, paths, formats and settings, and mistakes that Git would report. */
function explainGit(ctx: Ctx, out: SyntaxNode[], words: Word[], risks: Set<RiskTag>, dashes: number) {
  const path = out.filter(n => n.kind === 'subcommand').map(n => n.role!.replace(/^\S+ /, '')), command = path.join(' '), used = usedFlags(out);
  const report = (severity: Diagnostic['severity'], message: string, n: SyntaxNode) => ctx.diagnostics.push({ severity, message, start: n.start, end: n.end });
  const option = (...f: string[]) => out.find(n => n.kind === 'option' && [n.raw.replace(/=.*/s, ''), ...(n.role ?? '').split(', ')].some(x => f.includes(x)));
  const valueOf = (o: SyntaxNode) => o.children.find(c => c.kind !== 'option') ?? out.find(n => n.parent === o.id);
  const wordAt = (n: SyntaxNode) => words.find(w => w.start === n.start), text = (n: SyntaxNode) => wordAt(n)?.value ?? n.raw;
  const fixed = (n: SyntaxNode) => n.kind !== 'placeholder' && !/\{\{|\$[\w({]|`|^<.*>$/.test(n.raw);
  /** Adds a meaning, and the parts if there are several. */
  const read = (n: SyntaxNode, r: Out & { text: string }) => {
    if (r.text && !(n.explanation && r.text.startsWith('Branch, tag or commit'))) n.explanation = `${n.explanation} ${r.text}`.trim();
    const q = /^(['"])/.test(n.raw) ? 1 : 0;
    if (r.nodes.length > 1 && !n.children.length && n.raw.slice(q, n.raw.length - q) === text(n)) embed(ctx, r, n.start + q, n);
  };
  const args = out.filter(n => n.role && n.kind !== 'option' && n.kind !== 'subcommand' && n.kind !== 'program'), stops = dashes === Infinity || dashes < 0 ? undefined : out.find(n => n.raw === '--' && n.kind === 'operator');
  const isDiff = /^(diff|difftool|diff-tree|diff-index)$/.test(command);

  for (const n of args) {
    if (!fixed(n)) continue;
    const v = text(n), later = !!stops && n.start > stops.start;
    if (later && (n.role === 'rev-path' || n.role === 'pathspec')) { n.kind = 'path'; n.explanation = `File or directory. ${gitPath(v) ?? ''}`.trim(); }
    else if (n.role === 'rev-path') {
      if (/^:[!^(/]/.test(v) && !v.startsWith(':/') || v === '.' || /^\.{1,2}[/\\]/.test(v) || !isRange(v) && !v.includes(':') && (/[*?]/.test(v) || /[/\\]$/.test(v) || /(^|[^\d])\.[A-Za-z]\w{0,9}$/.test(v) && !/^[\w.-]+@/.test(v))) { n.kind = 'path'; n.explanation = `File or directory. ${gitPath(v) ?? ''}`.trim(); }
      else {
        n.explanation = '';
        const r = gitRev(v, isDiff);
        read(n, r);
        if (!r.text) n.explanation = v.includes(':') && !v.startsWith(':') ? 'File or directory of a commit.' : v.startsWith(':') ? 'Entry of the index.' : 'A commit, starting from a name.';
        else if (r.nodes.length === 1 && /^Branch, tag/.test(r.text) && !/^(show|shortlog|describe)$/.test(command)) n.explanation += ' If there is no such name, a file or directory.';
      }
    } else if (n.role === 'rev' || n.role === 'tree') { if (v !== '-') read(n, gitRev(v)); else n.explanation = 'The branch that was open before.'; }
    else if (n.role === 'stash') read(n, /^\d+$/.test(v) ? { nodes: [], diagnostics: [], text: `Short for ${code(`stash@{${v}}`)}.` } : gitRev(v));
    else if (n.role === 'tag') {
      const k = args.indexOf(n), many = ['--delete', '--list', '--verify'].some(f => used.has(f));
      if (many) n.explanation = used.has('--list') ? 'Only tags that match this pattern.' : `Tag ${code(v)}.`;
      else if (k === 0) n.explanation = 'Name of the new tag.';
      else { n.explanation = 'Commit that gets the tag.'; read(n, gitRev(v)); }
    } else if (n.role === 'start' || n.role === 'ref') { if (!/[*?]/.test(v)) read(n, gitRev(v)); }
    else if (n.role === 'pathspec') { const p = gitPath(v); if (p) n.explanation = v === '.' ? p : `${n.explanation} ${p}`; }
    else if (n.role === 'remote') { if (/^(origin|upstream)$/.test(v)) n.explanation = v === 'origin' ? `The remote ${code('origin')}: usually the repository that you cloned.` : `The remote ${code('upstream')}: usually the original repository of a fork.`; else if (/^(\w+:\/\/|[\w.-]+@[\w.-]+:)/.test(v)) n.explanation = 'Address of the repository.'; }
    else if (n.role === 'refspec') {
      const r = gitRefspec(v, command === 'push');
      n.explanation = '';
      read(n, r);
      if (r.force || r.remove) { risks.add('data-loss'); risks.delete('read-only'); }
      if (used.has('--delete') && command === 'push') n.explanation = `Branch or tag ${code(v)} that is deleted on the remote.`;
    } else if (n.role === 'key') {
      const t = settingText(v);
      if (t) n.explanation = `Setting. ${t}`;
      else if (!v.includes('.') && !used.has('--get-regexp')) report('error', 'A setting needs a section and a name, e.g. `user.name`.', n);
    } else if (n.role === 'branch' && v === '-') n.explanation = 'The branch that was open before.';
  }

  for (const o of out.filter(n => n.kind === 'option')) {
    const v = valueOf(o), flags = new Set((o.role ?? '').split(', '));
    if (!v || !fixed(v)) continue;
    const t = text(v), fields = /^(for-each-ref|branch|tag|refs list|cat-file|ls-files|ls-tree|verify-tag)$/.test(command);
    if (flags.has('--format') || flags.has('--pretty')) { if (t.includes('%') || flags.has('--pretty')) explainText(ctx, v, fields ? gitFields : x => gitPretty(x)); }
    else if (flags.has('--date') && /^format/.test(t)) explainText(ctx, v, x => gitPretty(x, true));
    else if (['--source', '--onto', '--merged', '--no-merged', '--contains', '--no-contains', '--points-at', '--fixup', '--squash', '--reuse-message', '--reedit-message', '--merge-base'].some(f => flags.has(f))) { if (!v.children.length) read(v, gitRev(t.replace(/^(amend|reword):/, ''))); }
    if (flags.has('-c') && path.length === 0 || out.indexOf(o) >= 0 && flags.has('-c') && o.start < (out.find(n => n.kind === 'subcommand')?.start ?? 0) || flags.has('--config') && command === 'clone') {
      const eq = t.indexOf('='), key = eq < 0 ? t : t.slice(0, eq), s = settingText(key);
      if (s) v.explanation = `Setting ${code(key)}. ${s}`;
      const risk = settingRisk(key, eq < 0 ? 'true' : t.slice(eq + 1));
      if (risk) report('warning', risk, v);
    }
  }

  // The shell changes these characters before Git sees them.
  for (const w of words) {
    if (ctx.env === 'powershell' && !w.quoted && /@\{/.test(w.raw)) ctx.diagnostics.push({ severity: 'warning', message: `PowerShell reads ${code('@{')} itself. Put the word in quotes: ${code(`'${w.raw}'`)}.`, start: w.start, end: w.end });
    if (ctx.env === 'cmd' && !w.quoted && /[\w}]\^(\d|$)/.test(w.raw)) ctx.diagnostics.push({ severity: 'warning', message: `The Command Prompt removes ${code('^')}. Write ${code(`"${w.raw}"`)}${/^[\w./-]+\^$/.test(w.raw) ? ` or ${code(w.raw.replace('^', '~1'))}` : ''}.`, start: w.start, end: w.end });
  }
  if (!path.length) {
    const bad = args.length ? undefined : out.find(n => n.kind === 'argument' && n.confidence === 'unknown');
    if (bad && fixed(bad)) {
      const near = closest(bad.raw, Object.keys(lookup('git', 'bash')?.subcommands ?? {}));
      bad.explanation = `Not a command of Git that is known here. It can be an alias (${code('git config get --all --regexp ^alias')}) or a program with the name ${code(`git-${bad.raw}`)}.`;
      if (near) report('warning', `Git has no command ${code(bad.raw)}. Did you mean ${code(`git ${near}`)}?`, bad);
    }
    return;
  }
  const first = args[0], top = out.find(n => n.kind === 'subcommand')!;
  const both = (a: string, c: string, why: string) => { const x = option(a), y = option(c); if (x && y) report('error', `${code(a)} and ${code(c)} do not work together. ${why}`, y); };
  if (command === 'add' && !first && !['--all', '--update', '--patch', '--interactive', '--edit', '--refresh', '--renormalize', '--pathspec-from-file', '--help', '-h', '--chmod'].some(f => used.has(f))) report('warning', 'Nothing is staged: name files, or use `.` or `-A`.', top);
  if (command === 'commit') {
    if (used.has('--all') && args.length && args.every(fixed)) report('error', '`-a` and a list of files do not work together. Leave out one of them.', args[0]);
    both('--message', '--file', 'A commit has one message.');
  }
  if (command === 'reset') {
    const mode = option('--hard') ?? option('--soft') ?? option('--merge') ?? option('--keep'), file = args.find(n => n.kind === 'path');
    if (mode && file) report('error', `${code(mode.raw)} works on the whole repository, not on single files. For files, use ${code('git restore')}.`, file);
  }
  if (command === 'clean' && !['--force', '--dry-run', '--interactive', '--help', '-h'].some(f => used.has(f))) report('warning', 'Git refuses this without `-f`, `-n` or `-i`. Use `-n` first to see what would be deleted.', top);
  if (command === 'clean' && used.has('--dry-run')) { risks.clear(); risks.add('read-only'); }
  if (command === 'switch' && first && fixed(first) && !['--detach', '--create', '--force-create', '--orphan', '--track'].some(f => used.has(f))) {
    const m = /^(origin|upstream)\/(.+)$/.exec(first.raw);
    if (m) report('error', `${code('git switch')} needs a local branch. ${code(`git switch ${m[2]}`)} creates it from ${code(first.raw)}.`, first);
    else if (/^(HEAD[~^@].*|v?\d+\.\d+[\w.-]*|(?=.*\d)[0-9a-f]{7,40})$/.test(first.raw)) report('warning', 'This looks like a commit or a tag. Then `git switch` needs `--detach`.', first);
  }
  if (command === 'push') {
    const f = option('--force', '-f');
    if (f && !used.has('--force-with-lease')) report('info', 'This overwrites the remote branch, also if others have pushed. `--force-with-lease` stops in that case.', f);
    both('--all', '--tags', 'Push twice, or use `--follow-tags`.');
    both('--delete', '--all', '');
  }
  if (command === 'merge') { both('--squash', '--no-ff', 'A squash makes no merge commit.'); both('--ff-only', '--squash', ''); }
  if (command === 'checkout' && (stops || args.length && args.every(n => n.kind === 'path')) && args.some(n => n.kind === 'path')) risks.add('data-loss');
  if (command === 'restore' && used.has('--staged') && !used.has('--worktree')) { risks.delete('data-loss'); risks.add('file-modification'); }
  if (/^config( set)?$/.test(command)) {
    const key = args.find(n => n.role === 'key'), value = args.find(n => n.role === 'value');
    if (value) { risks.delete('read-only'); risks.add('file-modification'); }
    const risk = key && value && settingRisk(text(key), text(value));
    if (risk) report('warning', risk, value!);
    if (key && value && /^user\.email$/i.test(text(key)) && fixed(value) && !text(value).includes('@')) report('warning', 'This is not an email address.', value);
  }
  if (/^(branch|tag)$/.test(command) && first && !out.some(n => n.kind === 'option')) { risks.delete('read-only'); risks.add('file-modification'); }
}

/** The known word with the fewest changes: at most one for short words, two for longer ones. */
function closest(word: string, known: string[]): string | undefined {
  if (word.length < 3 || word.length > 24) return undefined;
  let best: string | undefined, least = word.length > 5 ? 3 : 2;
  for (const k of known) {
    if (Math.abs(k.length - word.length) >= least) continue;
    let row = Array.from({ length: k.length + 1 }, (_, i) => i), before = row;
    for (let i = 1; i <= word.length; i++) {
      const next = [i];
      for (let j = 1; j <= k.length; j++) {
        next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (word[i - 1] === k[j - 1] ? 0 : 1));
        // Two letters in the wrong order count as one change.
        if (i > 1 && j > 1 && word[i - 1] === k[j - 2] && word[i - 2] === k[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
      }
      before = row; row = next;
    }
    if (row[k.length] < least) { least = row[k.length]; best = k; }
  }
  return best;
}

/** Puts the parts of an inner language below the word that contains it. */
function embed(ctx: Ctx, r: Out, start: number, out: SyntaxNode) {
  const move = (n: SyntaxNode, up: string): SyntaxNode => {
    const m = node(ctx, n.kind, n.start + start, n.end + start, n.raw, n.explanation ?? '', n.confidence, { parent: up });
    m.children = n.children.map(c => move(c, m.id));
    return m;
  };
  out.children = r.nodes.map(n => move(n, out.id));
  ctx.diagnostics.push(...r.diagnostics.map(d => ({ ...d, start: d.start + start, end: d.end + start })));
}

/** Programs that read regular expressions: the syntax without options, then options that change it. An empty syntax means plain text. */
const PATTERNS: Record<string, [Flavor, Record<string, Flavor | ''>]> = {
  ...Object.fromEntries(['rgrep', 'bzgrep', 'xzgrep', 'lzgrep', 'git'].map(n => [n, ['bre', { '-E': 'ere', '-P': 'pcre', '-F': '' }]])),
  ...Object.fromEntries(['zegrep', 'bzegrep', 'xzegrep', 'lzegrep', 'zipgrep', 'ngrep', 'pgrep', 'pkill'].map(n => [n, ['ere', {}]])),
  ugrep: ['ere', { '-G': 'bre', '-P': 'pcre', '-F': '', '--bool': '', '-%%': '' }], ug: ['ere', { '-G': 'bre', '-P': 'pcre', '-F': '', '--bool': '', '-%%': '' }],
  grep: ['bre', { '-E': 'ere', '-P': 'pcre', '-F': '' }], egrep: ['ere', { '-P': 'pcre', '-F': '' }], fgrep: ['ere', { '--regexp': '', '-E': 'ere' }], zgrep: ['bre', { '-E': 'ere', '-P': 'pcre', '-F': '' }], pdfgrep: ['ere', { '-P': 'pcre', '-F': '' }],
  sed: ['bre', { '-E': 'ere' }], rg: ['rust', { '-P': 'pcre', '-F': '' }], rga: ['rust', { '-P': 'pcre', '-F': '' }], fd: ['rust', { '--glob': '', '-F': '', '--exact': '' }], sd: ['rust', { '-F': '' }],
  ag: ['pcre', { '-Q': '' }], ack: ['pcre', { '-Q': '' }], pcre2grep: ['pcre', { '-F': '' }], 'Select-String': ['pcre', { '-SimpleMatch': '' }],
};
/** With these options, the first argument is a file and not the pattern. */
const PATTERN_ELSEWHERE: Record<string, string[]> = { findstr: ['/c:', '/g:'], ...Object.fromEntries(['rgrep', ...['z', 'bz', 'xz', 'lz'].flatMap(k => ['grep', 'egrep', 'fgrep'].map(g => k + g)), 'zipgrep', 'ugrep', 'ug'].map(n => [n, ['-e', '-f']])), grep: ['-e', '-f'], egrep: ['-e', '-f'], fgrep: ['-e', '-f'], zgrep: ['-e', '-f'], pdfgrep: ['-e', '-f'], pcre2grep: ['-e', '-f'], sed: ['-e', '-f'], rg: ['-e', '-f', '--files', '--type-list'], rga: ['-e', '-f', '--files', '--type-list', '--rga-list-adapters'], ag: ['-g', '--list-file-types'], ack: ['--match', '-f', '-g', '--help-types'], 'Select-String': ['-Pattern'] };
/** All spellings of the options that were used. */
const usedFlags = (out: SyntaxNode[]) => new Set(out.flatMap(n => (n.kind === 'option' ? [n, ...n.children] : [])).flatMap(n => (n.kind === 'option' ? (n.role && n.role !== 'combined flags' ? n.role.split(', ') : [n.raw.replace(/=.*/s, '')]) : [])));

const CONTEXT_NUMBER = new Set(['grep', 'egrep', 'fgrep', 'rgrep', 'ggrep', ...['z', 'bz', 'xz', 'lz'].flatMap(k => ['grep', 'egrep', 'fgrep'].map(g => k + g))]);

/** Explains the inside of the patterns of a command, unless the shell changes them first. */
function explainPatterns(ctx: Ctx, program: string, name: string, out: SyntaxNode[]) {
  const list = ctx.patterns?.filter(p => p.program === program || p.program === name) ?? [];
  if (!list.length) return;
  ctx.patterns = ctx.patterns!.filter(p => !list.includes(p));
  if (!Object.hasOwn(PATTERNS, name)) return;
  const [usual, changes] = PATTERNS[name], used = usedFlags(out);
  let flavor: Flavor | '' = name === 'fgrep' ? '' : usual;
  for (const [f, to] of Object.entries(changes)) if (used.has(f)) flavor = to;
  if (!flavor) return;
  const scripts: Sed[] = [];
  for (const { n, w, type } of list) {
    const quote = /^(['"])[\s\S]*\1$/.test(w.raw) && w.raw.length > 1 ? w.raw[0] : '', start = w.start + quote.length, text = ctx.src.slice(start, w.end - quote.length);
    if (!text || n.children.length || text.includes('{{') || w.parts.some(p => !['literal', 'single', 'double', 'glob'].includes(p.kind) || p.inner)) continue;
    if (quote ? text.includes(quote) || quote === '"' && ctx.env !== 'cmd' && /`|\$[\w({]/.test(text) || quote === '"' && ctx.env === 'bash' && /\\[\\$"\n]/.test(text) : text !== w.value) continue;
    if (type === 'sed') {
      const r = sed(text, flavor, list.length === 1 && !used.has('-f'));
      if (!r) continue;
      for (const d of r.diagnostics) d.message = d.message.replace(', or use `grep -P`', '');
      const warn = (message: string, from: number, end: number) => r.diagnostics.push({ severity: 'warning', message, start: from, end });
      const plain = flavor === 'bre' ? /(?:(?<!\\)(?:\[[^\]\\]+\]|\.)|\\[wsS])\+|(?<!\\)\{\d+(?:,\d*)?\}/.exec(text) : null, lazy = /(?<!\\)[.\])][*+]\?/.exec(text);
      if (r.commands.has('s') && lazy) warn(`sed knows no ${code(lazy[0].slice(-2))} for the shortest match. Name the characters instead, e.g. ${code('[^"]*')}.`, lazy.index, lazy.index + lazy[0].length);
      else if (r.commands.has('s') && plain) warn(`In basic syntax, ${code(plain[0].endsWith('+') ? '+' : plain[0])} is normal text. Use the option ${code('-E')}.`, plain.index, plain.index + plain[0].length);
      if (r.commands.has('e')) (ctx.sedRisks ??= new Set()).add('system-modification');
      if (/[wW]/.test([...r.commands].join('')) || r.writes) (ctx.sedRisks ??= new Set()).add('file-modification');
      embed(ctx, r, start, n);
      scripts.push(r);
      const name = quote === "'" ? /(?<!\\)\$(?:\{\w+\}|[A-Z_][A-Z0-9_]+\b)/.exec(text) : null;
      if (name && ctx.env === 'bash' && (r.commands.has('s') || /[aic]/.test([...r.commands].join('')))) ctx.diagnostics.push({ severity: 'info', message: `In single quotes, the shell does not replace ${code(name[0])} by its value. For that, use double quotes.`, start: start + name.index, end: start + name.index + name[0].length });
      continue;
    }
    const b = new Builder(text);
    readRegex(b, 0, text.length, flavor, undefined, '');
    // One plain word needs no part of its own.
    if (/^[\w -]+$/.test(text)) continue;
    embed(ctx, b, start, n);
  }
  if (name === 'sed') explainSed(ctx, out, used, list, scripts);
}

/** Mistakes with sed that give no result, or another one than expected. Checked with GNU sed 4.9. */
function explainSed(ctx: Ctx, out: SyntaxNode[], used: Set<string>, list: { n: SyntaxNode; w: Word }[], scripts: Sed[]) {
  const report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => ctx.diagnostics.push({ severity, message, start: n.start, end: n.end });
  const all = scripts.length === list.length && !used.has('-f'), quiet = used.has('-n') || scripts.some(s => s.silent), inPlace = out.find(n => n.kind === 'option' && /(^|, )-i(,|$)/.test(n.role ?? '') || /^-[A-Za-z]*i/.test(n.raw));
  const ending = inPlace && /^-(?!-)[A-Za-z]*?i([nEreszu]{1,3})$/.exec(inPlace.raw)?.[1], has = (c: string) => scripts.some(s => [...c].some(x => s.commands.has(x)));
  if (inPlace && ending) report('warning', `After ${code('-i')}, the rest is the ending of a copy: this makes a copy such as ${code(`file${ending}`)}. Write ${code(`-${ending} -i`)}.`, inPlace);
  if (inPlace && !out.some(n => n.role === 'file') && !/\bxargs\b|\bparallel\b/.test(ctx.src.slice(0, out[0].start))) report('error', `${code('-i')} changes files, but no file is given.`, inPlace);
  const rest = ctx.src.slice(out[out.length - 1].end).split('\n', 1)[0], target = /^\s*>\s*([^\s;|&<>]+)/.exec(rest)?.[1];
  if (target && out.some(n => n.role === 'file' && n.raw === target)) report('error', `The shell empties ${code(target)} before sed reads it. Use ${code('-i')} to change the file.`, out[out.length - 1]);
  if (!all || !list.length || scripts.some((_, k) => list[k].n.children.length === 0)) return;
  const errors = ctx.diagnostics.some(d => d.severity === 'error' && list.some(x => d.start !== undefined && d.start >= x.w.start && d.start < x.w.end));
  if (errors) return;
  if (quiet && !has('pPl=wWiacrRe') && !has('qF')) report('warning', inPlace ? `With ${code('-n')} and without ${code('p')}, nothing is printed. Together with ${code('-i')}, this empties the file.` : `With ${code('-n')}, only ${code('p')} prints lines. The script has no ${code('p')}, so there is no output.`, inPlace ?? list[0].w);
  if (!quiet && scripts.length === 1 && scripts[0].print && !has('dDGNxhHqQ')) report('info', `Without ${code('-n')}, sed prints every line anyway, so the lines of ${code('p')} appear twice.`, list[0].w);
  const breaks = scripts[0]?.breaks;
  if (scripts.length === 1 && breaks && !used.has('-z') && !has('NGxgH')) report('warning', `sed reads one line at a time, without its line break, so ${code('\\n')} finds nothing here. Use ${code('-z')}, or ${code('N')} to add the next line.`, list[0].w);
}

/** `cmd /c "dir /s & cls"`: the rest of the line is a command line of its own. */
function explainCmdLine(ctx: Ctx, words: Word[], parent: string | undefined, shell: 'cmd' | 'bash' = 'cmd'): SyntaxNode[] {
  const env = ctx.env, start = words[0].start, end = words[words.length - 1].end, text = ctx.src.slice(start, end);
  const quoted = text.length > 2 && /^["']/.test(text) && text.endsWith(text[0]);
  ctx.env = shell;
  ctx.nested = (ctx.nested ?? 0) + 1;
  try {
    if (!quoted) return explainWords(ctx, words, parent);
    if (ctx.nested > 4) return [node(ctx, 'string', start, end, text, 'Another command line inside this one.', 'structural', { parent })];
    // The spaces keep every position the same as in the source.
    const inner = ' '.repeat(start + 1) + text.slice(1, -1);
    const script = shell === 'cmd' ? parseCmd(inner) : parseBash(inner);
    ctx.diagnostics.push(...script.diagnostics);
    const n = node(ctx, 'string', start, end, text, 'Command line that runs.', 'verified', { parent });
    n.children = walkScript(ctx, script, n.id);
    return [n];
  } finally { ctx.env = env; ctx.nested--; }
}

/** What `start` opens: a program with arguments, or an address, file or folder. */
function explainStart(ctx: Ctx, words: Word[], parent: string | undefined): SyntaxNode[] {
  const w = words[0];
  if (/^[a-z][a-z\d+.-]+:(?!\\)/i.test(w.value)) return [typedValue(ctx, w, 'url', 'Opens this address with its usual program.', parent, 'start'), ...words.slice(1).map(x => unknownWord(ctx, x, 'start', parent))];
  if (words.length === 1 && !w.parts.some(p => p.kind === 'variable') && !lookup(w.value, 'cmd')) return [typedValue(ctx, w, 'path', /\.(exe|com|bat|cmd)$/i.test(w.value) ? 'Program to start.' : 'Opens this with its usual program.', parent, 'start')];
  return explainWords(ctx, words, parent);
}

/** `npm create vite@latest app -- --template react` runs create-vite. Other starters are not known. */
function explainStarter(ctx: Ctx, manager: string, words: Word[], levels: Level[], parent: string | undefined): SyntaxNode[] | undefined {
  const k = words.findIndex(w => !w.raw.startsWith('-'));
  if (k < 0) return undefined;
  const value = `create-${words[k].value}`;
  if (!lookup(value.replace(/@[^/@]*$/, ''), ctx.env)) return undefined;
  const cut = words.findIndex(w => w.raw === '--');
  const own: SyntaxNode[] = [], rest: Word[] = [{ ...words[k], value }];
  words.forEach((w, i) => {
    if (i === k) return;
    if (i === cut) own.push(node(ctx, 'operator', w.start, w.end, w.raw, `Options after this go to the starter, not to ${manager}.`, 'verified', { parent, command: manager }));
    else if (w.raw.startsWith('-') && (i < k || manager === 'npm' && (cut < 0 || i < cut))) {
      const o = findOption(levels, w.raw, false);
      own.push(node(ctx, 'option', w.start, w.end, w.raw, o ? o.description : `npm keeps this option for itself. Write \`--\` before it to pass it to ${code(value)}.`, o ? 'verified' : 'structural', { parent, command: manager }));
      if (!o) ctx.diagnostics.push({ severity: 'warning', message: `${w.raw} does not reach the starter. Write \`--\` before it.`, start: w.start, end: w.end });
    } else rest.push(w);
  });
  return [...explainWords(ctx, rest, parent), ...own].sort((x, y) => x.start - y.start);
}

function explainWords(ctx: Ctx, words: Word[], parent: string | undefined): SyntaxNode[] {
  const out: SyntaxNode[] = [];
  const first = words[0];
  const name = first.value;
  if ((name === '[' || name === 'test') && ctx.env === 'bash') {
    ctx.commands.push({ program: name, start: first.start, end: words[words.length - 1].end, known: true, related: [], risks: ['read-only'], title: 'Evaluate a condition', description: TEST_TEXT });
    ctx.risks.add('read-only');
    return [node(ctx, 'program', first.start, first.end, first.raw, TEST_TEXT, 'verified', { parent, command: name, role: 'Evaluate a condition' }), ...explainTest(ctx, words.slice(1), parent)];
  }
  // `create-vite@latest` is create-vite at a given version.
  const spec = lookup(name, ctx.env) ?? lookup(name.replace(/(.)@[^/@]*$/, '$1'), ctx.env);
  const summary: CommandSummary = { program: name, start: first.start, end: words[words.length - 1].end, known: !!spec, related: spec?.related ?? [], risks: [], title: spec?.title, description: spec?.description, docUrl: spec?.docs };
  ctx.commands.push(summary);
  const risks = new Set<RiskTag>(spec?.risks ?? []);

  const prog = node(ctx, 'program', first.start, first.end, first.raw,
    spec ? spec.description : unknownProgram(name, ctx.env),
    spec ? 'verified' : SCRIPT_FILE.test(name) || LOCAL_FILE.test(name) ? 'structural' : 'unknown', { parent, command: name, role: spec ? spec.title : SCRIPT_FILE.test(name) ? 'Script file' : LOCAL_FILE.test(name) ? 'Local program' : 'Unrecognized program', docUrl: spec?.docs });
  prog.children = first.parts.some(p => p.kind !== 'literal') ? wordParts(ctx, first, prog.id) : [];
  out.push(prog);

  if (!spec) {
    risks.add('unknown');
    if (/^[ef]?grep(\.exe)?$/i.test(name) && (ctx.env === 'powershell' || ctx.env === 'cmd')) ctx.diagnostics.push({ severity: 'info', message: `Windows has no ${code('grep')} of its own. ${ctx.env === 'cmd' ? '`findstr`' : '`Select-String`'} does a similar job. Git for Windows brings a real grep along.`, start: first.start, end: first.end });
    for (const w of words.slice(1)) out.push(unknownWord(ctx, w, name, parent));
    if (/^(chmod|chown|chgrp)$/i.test(name) && (ctx.env === 'powershell' || ctx.env === 'cmd')) ctx.diagnostics.push({ severity: 'info', message: `Windows has no ${code(name)}. ${name === 'chmod' ? `Permissions are access lists there: ${code('icacls file /grant name:R')}. For a file that nobody should change: ${code('attrib +r file')}.` : `The owner is changed with ${code('takeown')} or ${code('icacls file /setowner name')}.`}`, start: first.start, end: first.end });
    if (/^sed(\.exe)?$/i.test(name) && (ctx.env === 'powershell' || ctx.env === 'cmd')) ctx.diagnostics.push({ severity: 'info', message: `Windows has no ${code('sed')} of its own. In PowerShell, ${code("(Get-Content a.txt) -replace 'old', 'new'")} does a similar job. Git for Windows brings a real sed along.`, start: first.start, end: first.end });
    finishRisks(ctx, summary, risks);
    return out;
  }

  // Globally shared state while walking subcommands.
  let level = asLevel(spec, spec);
  const levels: Level[] = [level];
  // The actions of a cluster have their options at the end.
  if (spec.name === 'redis-cli' && words.some(w => w.value === '--cluster')) level.programArgs = false;
  const positionals: Word[] = [];
  let ended = false;
  /** Number of positionals before `--`. */
  let dashes = Infinity;
  let i = 1;
  const ci = level.ci;
  /** Set after `java -jar app.jar`: the rest belongs to the program. */
  let handedOver = false;
  /** The rest of the line was explained as a command of its own. */
  let started = false;
  /** There is no mode or owner among the arguments: `chmod --reference=a b`. */
  let onlyFiles = false;
  // jar tf x.jar, jar -cvfe x.jar Main .
  const isJar = spec.name === 'jar' && /^(-?[cutxifvmeM0]{2,}|[cutx])$/.test(words[1]?.raw ?? '');
  const isTarOld = spec.name === 'tar' && words[1] && /^[ctxrujJzvfpC]+$/.test(words[1].raw) && !words[1].raw.startsWith('-');

  /** Programs of Windows read /switches in PowerShell too. */
  const slashes = ctx.env === 'cmd' || ctx.env === 'powershell' && spec.envs.includes('cmd') && spec.platforms.length === 1;
  while (i < words.length) {
    const w = words[i];
    const raw = w.raw;
    if (slashes && raw === '/?') {
      out.push(node(ctx, 'option', w.start, w.end, raw, 'Shows the help of the command and does nothing else.', 'verified', { parent, command: name }));
      risks.clear(); risks.add('read-only');
      i++; continue;
    }
    if (spec.name === 'cmd' && slashes && /^\/[ckr]$/i.test(raw)) {
      out.push(node(ctx, 'option', w.start, w.end, raw, findOption(levels, raw, true)!.description, 'verified', { parent, command: name }));
      if (words[i + 1]) { risks.delete('unknown'); out.push(...explainCmdLine(ctx, words.slice(i + 1), parent)); }
      break;
    }
    if (spec.name === 'start' && !/^\/[^/]/.test(raw)) {
      const title = raw.startsWith('"') && !out.some(n => n.role === 'title');
      if (title) {
        out.push(node(ctx, 'string', w.start, w.end, raw, raw === '""' ? 'Empty title. It keeps `start` from taking the next quoted text as the title.' : 'Title of the new window. The first text in quotes is always the title.', 'verified', { parent, command: name, role: 'title' }));
        if (i === words.length - 1 && /[\\/:.]/.test(w.value)) ctx.diagnostics.push({ severity: 'warning', message: `Windows takes the quoted text as the title and opens only a new Command Prompt. Write ${code(`start "" ${raw}`)}.`, start: w.start, end: w.end });
        i++; continue;
      }
      risks.delete('unknown');
      out.push(...explainStart(ctx, words.slice(i), parent));
      break;
    }
    // On macOS, `chmod +a "admin allow read" file` changes the access control list.
    const list = spec.name === 'chmod' && !positionals.length && /^(?:[-+=]a#|\+ai#?|[-+]a)$/.exec(raw)?.[0], entry = words[i + (list && list.endsWith('#') ? 2 : 1)];
    if (list && entry && (list !== '-a' && list !== '+a' || /\b(?:allow|deny)\b/.test(entry.value))) {
      const number = list.endsWith('#');
      out.push(node(ctx, 'option', w.start, w.end, raw, `${list[0] === '+' ? 'Adds an entry to' : list[0] === '-' ? 'Deletes an entry from' : 'Replaces an entry of'} the access control list${list.includes('i') ? ', as an inherited one' : ''}. Only on macOS.`, 'verified', { parent, command: name }));
      if (number) out.push(typedValue(ctx, words[i + 1], 'number', 'Place of the entry. `ls -le` shows it.', parent, name));
      i += number ? 2 : 1;
      if (list !== '-a#') { const n = typedValue(ctx, entry, 'text', 'Entry of the access control list.', parent, name); explainReading(ctx, entry, n, readAce); out.push(n); i++; }
      onlyFiles = true;
      continue;
    }
    // Modes can start with a minus: `chmod -x file`, `chattr -i file`.
    if (!ended && !positionals.length && !onlyFiles && (spec.name === 'chmod' && /^-[rwxXstugoa0-7,+=-]+$/.test(raw) && raw !== '--' || spec.name === 'chattr' && /^-[aAcCdDeFijmPsStTux]+$/.test(raw))) { positionals.push(w); i++; continue; }
    // `stat -f %Lp file` of macOS and BSD, where GNU has `stat -c %a file`.
    if (spec.name === 'stat' && raw === '-f' && words[i + 1]?.value.includes('%')) {
      out.push(node(ctx, 'option', w.start, w.end, raw, 'Form of the output on macOS and BSD. On Linux, this is `-c`, with other letters.', 'verified', { parent, command: name }), node(ctx, words[i + 1].quoted ? 'string' : 'argument', words[i + 1].start, words[i + 1].end, words[i + 1].raw, 'Form of the output, in the letters of macOS and BSD. `%Lp` shows the permissions in digits, `%Sp` in letters, `%Su` the owner, `%N` the name.', 'verified', { parent, command: name }));
      i += 2; continue;
    }
    // `tmux new-window \; split-window -h`: the language of tmux begins here.
    if (spec.name === 'tmux' && !/^-./.test(raw)) {
      const r = tmuxWords(ctx.src, words.slice(i), (s, env) => explain(s, env)), holder = node(ctx, 'argument', w.start, w.end, raw, '', 'verified', { parent });
      embed(ctx, r, 0, holder);
      ctx.commands.push(...r.programs);
      for (const n of holder.children) { n.parent = parent; out.push(n); }
      const full = findCommand(w.value).name;
      if (full) { summary.title = `${spec.title}: ${full}`; summary.description = TMUX[full].description; }
      risks.clear();
      (r.risks.length ? r.risks : ['unknown'] as RiskTag[]).forEach(x => risks.add(x));
      break;
    }
    // A positional of type "command" swallows the rest: it is a nested command line.
    if (!ended && positionals.length === 0 && level.subcommands) {
      const subName = Object.keys(level.subcommands).find(k => (ci ? k.toLowerCase() === raw.toLowerCase() : k === raw)) ?? Object.keys(level.subcommands).find(k => level.subcommands![k].aliases?.some(x => (ci ? x.toLowerCase() === raw.toLowerCase() : x === raw))) ?? (level.anySwitch && raw.startsWith('-') ? Object.keys(level.subcommands).find(k => [k, ...level.subcommands![k].aliases ?? []].some(x => x.toLowerCase() === `/${raw.slice(1).toLowerCase()}`)) : undefined);
      if (subName) {
        const sub = level.subcommands[subName];
        const n = node(ctx, 'subcommand', w.start, w.end, raw, sub.description, 'verified', { parent, command: name, role: `${name} ${subName}`, docUrl: sub.docs });
        out.push(n);
        if (sub.risks) { risks.clear(); sub.risks.forEach(r => risks.add(r)); }
        summary.title = `${spec.title}: ${subName}`;
        summary.description = sub.description;
        summary.docUrl = sub.docs ?? summary.docUrl;
        level = { ...asLevel(sub, spec), options: sub.options ?? [] };
        levels.push(level);
        i++;
        const starter = /^(npm|pnpm|yarn|bun)$/.test(spec.name) && /^(create|init)$/.test(raw) ? explainStarter(ctx, spec.name, words.slice(i), levels, parent) : undefined;
        if (starter) { out.push(...starter); break; }
        continue;
      }
    }
    if (level.leadingArg && !ended && !positionals.length && !raw.startsWith('-')
      && (level.leadingArg.startsWith ? raw.startsWith(level.leadingArg.startsWith) : Object.hasOwn(level.subcommands ?? {}, words[i + 1]?.raw))) {
      out.push(typedValue(ctx, w, level.leadingArg.type, level.leadingArg.description, parent, name));
      i++;
      continue;
    }
    if (spec.modules && raw === '-m' && words[i + 1] && spec.modules[words[i + 1].value]) {
      const mod = spec.modules[words[i + 1].value];
      const opt = node(ctx, 'option', w.start, w.end, raw, findOption(levels, '-m', false)?.description ?? 'Run a module.', 'verified', { parent, command: name, role: '-m' });
      out.push(opt);
      const mw = words[i + 1];
      out.push(node(ctx, 'subcommand', mw.start, mw.end, mw.raw, `Module ${mw.value}: ${mod.description}`, 'verified', { parent, command: name, role: `${name} -m ${mw.value}`, docUrl: mod.docs }));
      if (mod.risks) { risks.clear(); mod.risks.forEach(r => risks.add(r)); }
      summary.title = `${spec.title}: ${mw.value} module`;
      summary.description = mod.description;
      summary.docUrl = mod.docs ?? summary.docUrl;
      level = { ...asLevel(mod, spec), options: mod.options ?? [] };
      levels.push(level);
      i += 2;
      continue;
    }
    if (isJar && i === 1) {
      const dash = raw.startsWith('-') ? 1 : 0;
      const bundle = expandBundle(ctx, w, dash, levels, name, parent, risks, true);
      bundle.explanation = `Combined option letters: ${raw.slice(dash).split('').map(c => `-${c}`).join(' ')}. Values follow in the same order.`;
      out.push(bundle);
      i++;
      for (const c of raw.slice(dash)) {
        const o = findOption(levels, `-${c}`, false);
        if (o?.arg && words[i]) out.push(typedValue(ctx, words[i++], o.argType ?? 'text', `Value of ${c}: ${o.arg}. ${o.description}`, bundle.id));
      }
      continue;
    }
    if (isTarOld && i === 1) {
      out.push(expandBundle(ctx, w, 0, levels, name, parent, risks, true));
      // tar's f takes the next word as the archive.
      if (raw.includes('f') && words[i + 1]) {
        i++;
        const fOpt = findOption(levels, '-f', false);
        out.push(typedValue(ctx, words[i], fOpt?.argType ?? 'file', `Value of f: ${fOpt?.arg ?? 'archive'}. ${fOpt?.description ?? ''}`, out[out.length - 1].id));
      }
      i++;
      continue;
    }
    // `sc create x start= auto` and `netsh ... name="x"`: the names end in an equals sign.
    const named = slashes && /^[\w-]+=/.exec(raw)?.[0];
    const optionLike = !ended && (!w.quoted || /^[-/\w]/.test(raw)) && (raw.startsWith('-') && raw.length > 1 || (slashes && /^\/[^/]/.test(raw)) || (!!named && !!findOption(levels, named, ci)) || (slashes && /^\+\w/.test(raw) && !!(findOption(levels, raw, true) ?? findAttached(levels, raw))) || (spec.name === 'ps' && raw === 'aux'));
    if (raw === '--' && !ended && !(level.programArgs && positionals.length) && (ctx.env === 'bash' || spec.name === 'git' || level.args.some(a => a.afterDashes || a.type === 'command')) && !((positionals.length || handedOver) && levels.length === 1 && INTERPRETERS.has(spec.name))) {
      out.push(node(ctx, 'operator', w.start, w.end, raw, 'End of options: every following word is treated as an argument, even if it starts with -.', 'verified', { parent, command: name }));
      ended = true; dashes = positionals.length; i++; continue;
    }
    if ((positionals.length || handedOver) && levels.length === 1 && INTERPRETERS.has(spec.name) && (optionLike || raw === '--' || (handedOver && spec.name === 'java'))) {
      const early = spec.name === 'java' && /^-(D|X|javaagent|agentlib)/.test(raw);
      if (early) ctx.diagnostics.push({ severity: 'warning', message: `${raw} comes after the program, so Java ignores it and passes it to the program. Put it before the class or -jar.`, start: w.start, end: w.end });
      out.push(node(ctx, 'argument', w.start, w.end, raw, spec.name === 'java' ? 'Argument for the program, not for Java.' : `Passed to the script. ${spec.name} does not read options after the script name.`, 'verified', { parent, command: name }));
      i++; continue;
    }
    if (level.programArgs && positionals.length && !w.quoted && raw.startsWith('-') && raw.length > 1) {
      out.push(node(ctx, 'argument', w.start, w.end, raw, `Argument for the program, not for ${name}.`, 'verified', { parent, command: name }));
      i++; continue;
    }
    // `vim +42 file`, `vim +/text file`, `vim +'set number' file`.
    if (spec.name === 'lsof' && /^\+[dD]$/.test(raw) && !ended) { i += explainOption(ctx, words, i, levels, name, parent, risks, out) - 1; continue; }
    if (RUNS_VIM.has(spec.name) && raw.startsWith('+') && !ended) {
      const to = /^\+(\d*)$/.exec(raw), find = /^\+\/(.+)$/.exec(raw);
      const n = node(ctx, 'option', w.start, w.end, raw, to ? (to[1] ? `Goes to line ${to[1]} of the first file.` : 'Goes to the last line of the first file.') : find ? `Goes to the first match of ${code(find[1])}.` : 'Runs this command after the first file is open.', 'verified', { parent, command: name });
      if (!to && !find) explainVim(ctx, w, w.start + 1, n);
      out.push(n); i++; continue;
    }
    // `prove t/a.t :: --url x`: everything after the colons goes to the tests.
    if (spec.name === 'prove' && raw === '::') {
      out.push(node(ctx, 'operator', w.start, w.end, raw, 'Every following word goes to the test programs.', 'verified', { parent, command: name }));
      for (const x of words.slice(i + 1)) out.push(typedValue(ctx, x, 'any', 'Argument for the test programs.', parent, name));
      break;
    }
    if (optionLike) {
      const consumed = explainOption(ctx, words, i, levels, name, parent, risks, out);
      i += consumed;
      if (levels.length === 1 && INTERPRETERS.get(spec.name)?.includes(raw.split('=')[0])) handedOver = true;
      // `java -jar selenium-server-4.27.0.jar hub`: explain the server and its options.
      if (raw === '-jar' && handedOver && consumed === 2 && lookup(words[i - 1].value, ctx.env)?.name === 'selenium-server') {
        out.pop();
        out.push(...explainWords(ctx, words.slice(i - 1), parent));
        break;
      }
      continue;
    }
    // `php vendor/bin/phpunit --filter x`: explain the tool, not only the script name.
    if (spec.name === 'php' && !positionals.length && lookup(w.value, ctx.env)?.category === 'php' && w.value !== 'php') {
      out.push(...explainWords(ctx, words.slice(i), parent));
      break;
    }
    // `python manage.py migrate`: explain the command of Django.
    if (/^py(thon)?$/.test(spec.name) && levels.length === 1 && !handedOver && !positionals.length && lookup(w.value, ctx.env)?.name === 'django-admin') {
      out.push(...explainWords(ctx, words.slice(i), parent));
      break;
    }
    const pending = level.args.length ? level.args : levels.flatMap(l => l.args);
    const nextSpec = pending[positionals.length] ?? pending.find(a => a.variadic && pending.indexOf(a) <= positionals.length);
    if (nextSpec?.type === 'command') {
      started = true;
      out.push(...explainInner(ctx, spec.name, words.slice(i), parent));
      break;
    }
    positionals.push(w);
    i++;
  }

  // Assign positionals to argument specs (variadic args absorb extras; a trailing
  // non-variadic arg after a variadic one takes the last word, as in cp src... dst).
  // With `perl -e code` there is no script file: every word is an argument.
  const inline = /^(perl|ruby)$/.test(spec.name) && levels.length === 1 && out.some(n => n.kind === 'option' && [n, ...n.children].some(c => /^-?[eE]$/.test(c.raw) || /^-[eE][^A-Za-z]/.test(c.raw)));
  const elsewhere = Object.hasOwn(PATTERN_ELSEWHERE, spec.name) && PATTERN_ELSEWHERE[spec.name].some(f => usedFlags(out).has(f));
  if (/^(chmod|chown|chgrp)$/.test(spec.name) && ['--reference', '-E', '-C', '-N', '-i', '-I'].some(f => usedFlags(out).has(f)) || spec.name === 'setcap' && usedFlags(out).has('-r')) onlyFiles = true;
  const argSpecs = onlyFiles ? level.args.slice(-1) : inline || elsewhere ? level.args.filter(a => !(spec.name === 'findstr' ? ['text'] : ['script', 'pattern']).includes(a.name)) : level.args.length ? level.args : levels.slice(0, -1).flatMap(l => l.args).filter(a => !a.topLevel);
  const after = argSpecs.find(a => a.afterDashes);
  const cut = after ? Math.min(dashes, positionals.length) : positionals.length;
  const plain = argSpecs.filter(a => !a.afterDashes), before = positionals.slice(0, cut);
  const isKubectl = spec.name === 'kubectl' && plain.some(a => a.name === 'resource' || a.name === 'target') && plain[0].name !== 'verb';
  const assigned = [...(isKubectl ? assignKubectl(before, plain, plain[0].name === 'resource' && out.some(n => n.kind === 'option' && /^(-f|--filename|-k|--kustomize)/.test(n.raw))) : assignPositionals(before, plain)), ...positionals.slice(cut).map(() => after)];
  for (let k = 0; k < positionals.length; k++) {
    const w = positionals[k];
    const a = assigned[k];
    if (a?.type === 'command') {
      out.push(...explainInner(ctx, spec.name, positionals.slice(k), parent));
      break;
    }
    if (!a) {
      out.push(node(ctx, 'argument', w.start, w.end, w.raw, spec.name === 'gh' && level.subcommands ? `Not a command of ${name} that is known here. It can be an extension (${code('gh extension list')}) or an alias (${code('gh alias list')}).` : `Extra argument not described in the ${name} documentation available offline.`, 'unknown', { parent, command: name }));
      continue;
    }
    // Gradle tasks can carry a project path: :app:test.
    const key = w.value.startsWith(':') ? w.value.replace(/^.*:/, '') : w.value;
    const slash = spec.name === 'kubectl' && a.values && a.name !== 'verb' ? key.indexOf('/') : -1;
    const kinds = (slash > 0 ? [key.slice(0, slash)] : a.name === 'resource' && spec.name === 'kubectl' ? key.split(',') : []).map(x => x.replace(/\..*$/, ''));
    const meanings = kinds.map(x => (a.values && Object.hasOwn(a.values, x) ? a.values[x] : undefined));
    const known = meanings.length && meanings.every(x => typeof x === 'string') ? (slash > 0 ? `${code(key.slice(slash + 1))} of type ${kinds[0]}. ${meanings[0]}` : meanings.join(' '))
      : a.values && a.name !== 'target' && Object.hasOwn(a.values, key) ? a.values[key] : undefined;
    const text = known === undefined ? a.description : typeof known === 'string' ? known : known.description;
    if (typeof known === 'object') known.risks?.forEach(r => risks.add(r));
    const tv = typedValue(ctx, w, a.type, text, parent, name);
    tv.role = a.name;
    out.push(tv);
    if (a.type === 'url' || a.type === 'host' || a.type === 'user-host') risks.add('network');
  }
  for (const l of levels) for (const a of l.args) {
    if (!a.optional && !a.variadic && positionals.length === 0 && !started && !elsewhere && spec.name !== 'start' && l === level && level.args.length && !out.some(n => n.kind === 'option-value' || n.raw === '--version' || n.raw === '--help')) {
      ctx.diagnostics.push({ severity: 'warning', message: `${name}: missing required argument '${a.name}'.`, start: first.start, end: words[words.length - 1].end });
      break;
    }
  }
  explainPatterns(ctx, name, spec.name, out);
  if (ctx.sedRisks) { ctx.sedRisks.forEach(r => risks.add(r)); risks.delete('read-only'); ctx.sedRisks = undefined; }
  if (spec.name === 'gh') explainGh(ctx, spec, out);
  else if (GREPS.test(spec.name)) explainGrep(ctx, spec.name, out, words, dashes);
  else if (spec.name === 'findstr') explainFindstr(ctx, out, words);
  else if (spec.name === 'netstat' || spec.name === 'ss') explainNetstat(ctx, spec.name, out, words);
  else if (spec.name === 'openssl') explainOpenssl(ctx, spec, words);
  else if (spec.name === 'nmap') explainNmap(ctx, out, words);
  else if (NETCATS.has(spec.name)) explainNetcat(ctx, spec.name, out, words);
  else if (/^(chmod|chown|chgrp|setfacl|chattr|find|umask)$/.test(spec.name)) explainModes(ctx, spec.name, out, words, risks);
  else if (spec.name === 'curl') explainCurl(ctx, out, words, risks);
  else if (/^(systemctl|journalctl|systemd-run|systemd-analyze|run0)$/.test(spec.name)) explainSystemd(ctx, spec, out, words);
  else if (MYSQL.test(spec.name)) explainMysql(ctx, spec.name, out, words, risks);
  else if (/^redis-/.test(spec.name)) explainRedis(ctx, spec.name, out, words, risks);
  else if (spec.name === 'socat') explainSocat(ctx, out, risks);
  else if (Object.hasOwn(SSH_TAKES, spec.name)) explainSsh(ctx, spec.name, out, words);
  else if (spec.name === 'git') explainGit(ctx, out, words, risks, dashes);
  else if (spec.name === 'jq') { const n = out.find(x => x.role === 'filter'); if (n && !usedFlags(out).has('--from-file')) explainText(ctx, n, jqFilter); }
  if (spec.name === 'rm' && positionals.some(p => ['/', '/*', '~', '~/', '$HOME', '.', '*'].includes(p.value))) {
    ctx.diagnostics.push({ severity: 'warning', message: 'rm targets a root, home, current or wildcard location: this can delete a very large amount of data.', start: first.start, end: words[words.length - 1].end });
    risks.add('data-loss');
  }
  if (name === 'sudo' || name === 'doas') risks.add('elevated');
  finishRisks(ctx, summary, risks);
  return out.sort((a, b) => a.start - b.start);
}

const LOG_FIELDS: Record<string, string> = { _PID: 'process number', _UID: 'number of the user', _GID: 'number of the group', _COMM: 'name of the program', _EXE: 'path of the program', _CMDLINE: 'command line', _SYSTEMD_UNIT: 'unit', _SYSTEMD_USER_UNIT: 'unit of the user', _HOSTNAME: 'computer', _BOOT_ID: 'boot', _MACHINE_ID: 'machine ID', _TRANSPORT: 'way into the log, for example `stdout` or `kernel`', SYSLOG_IDENTIFIER: 'name in the log', PRIORITY: 'level from 0 to 7', MESSAGE: 'text', MESSAGE_ID: 'kind of message', UNIT: 'unit that systemd writes about' };
const LOG_LEVELS = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'];
const LOG_FORMATS: Record<string, string> = { short: 'The normal form.', 'short-full': 'With the complete date.', 'short-iso': 'With ISO times.', 'short-iso-precise': 'With ISO times and microseconds.', 'short-precise': 'With microseconds.', 'short-monotonic': 'With seconds since the boot.', 'short-delta': 'With the time since the entry before.', 'short-unix': 'With seconds since 1970.', verbose: 'All fields of each entry.', export: 'Binary form for a transfer.', json: 'One JSON object for each line.', 'json-pretty': 'JSON over several lines.', 'json-sse': 'JSON for events in a browser.', 'json-seq': 'JSON with separators.', cat: 'Only the messages, without times.', 'with-unit': 'With the names of the units.' };

/** Names of units, times, settings and log fields in commands of systemd. */
function explainSystemd(ctx: Ctx, spec: CommandSpec, out: SyntaxNode[], words: Word[]) {
  const report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => { ctx.diagnostics.push({ severity, message, start: n.start, end: n.end }); };
  const all: SyntaxNode[] = [], collect = (ns: SyntaxNode[]) => { for (const n of ns) { all.push(n); collect(n.children); } };
  collect(out);
  const plain = (n: SyntaxNode): string | undefined => { const w = words.find(x => x.start === n.start && x.end === n.end), v = w ? w.value : n.raw.replace(/^(['"])([^'"]*)\1$/, '$2'); return n.kind === 'placeholder' || /[${}`]/.test(n.raw) || w?.parts.some(p => /^(variable|subst|backtick|placeholder)$/.test(p.kind)) ? undefined : v; };
  const short = (flags: string[]) => (spec.options ?? []).filter(o => o.flags.some(x => flags.includes(x))).flatMap(o => o.flags);
  // In `-fu nginx`, the value belongs to the last letter.
  const each = (flags: string[], f: (v: string, n: SyntaxNode) => void) => { const own = short(flags); for (const o of all) if (o.kind === 'option' && (o.role?.split(', ').some(x => flags.includes(x)) || /^-\w\w+$/.test(o.raw) && own.includes(`-${o.raw.slice(-1)}`) && o.children.some(c => c.kind === 'option'))) for (const n of all) if (n.parent === o.id && n.kind !== 'option' && n.kind !== 'path-part') { const v = plain(n); if (v) f(v, n); } };
  const roles = (...names: string[]) => all.filter(n => names.includes(n.role ?? '') && n.kind !== 'option').flatMap(n => { const v = plain(n); return v ? [{ n, v }] : []; });
  const sub = all.find(n => n.kind === 'subcommand')?.raw ?? '';
  const unit = (v: string, n: SyntaxNode) => {
    if (/[*?[]/.test(v)) { n.explanation += ' Every unit that fits this pattern.'; return; }
    n.explanation = unitText(v).text;
    if (/^[^@]+@(\.\w+)?$/.test(v) && /^(start|restart|stop|reload|status)$/.test(sub)) report('error', `${code(v)} is a template. It needs a name after ${code('@')}, for example ${code(v.replace('@', '@name'))}.`, n);
    if (/\.service\.service$/.test(v)) report('error', 'The ending is there twice.', n);
  };
  const setting = (v: string, n: SyntaxNode) => {
    const eq = v.indexOf('='), name = v.slice(0, eq < 0 ? undefined : eq), s = ['Service', 'Timer', 'Unit', 'Socket', 'Slice', 'Scope', 'Mount'].map(k => SECTIONS[k].settings.get(name)).find(Boolean);
    if (eq < 0) { report('error', `Write a setting as ${code('Name=value')}.`, n); return; }
    if (!s) { n.explanation += ` CMDUS does not know the setting ${code(name)}.`; return; }
    const r = unitValue(s, v.slice(eq + 1));
    n.explanation = `${s.text}${r.text ? ` Here: ${r.text}` : ''}`;
    if (r.error && v.length > eq + 1) report('error', r.error, n);
  };
  const calendar = (v: string, n: SyntaxNode) => { try { const c = readCalendar(v), full = calendarText(c); n.explanation = `${calendarWords(c)}${full === v ? '' : ` Complete form: ${code(full)}.`}`; } catch (e) { report('error', (e as Error).message, n); } };
  const span = (v: string, n: SyntaxNode) => { const t = readSpan(v); if (t === undefined) report('error', `${code(v)} is no length of time. Examples: ${code('30s')}, ${code('2h')}, ${code('"1h 30min"')}.`, n); else n.explanation += ` ${spanText(t)}.${/^\d+$/.test(v) && v !== '0' ? ' Without a unit, seconds are meant.' : ''}`; };
  if (spec.name === 'journalctl') {
    each(['--unit', '--user-unit'], unit);
    each(['--since', '--until'], (v, n) => { const r = readWhen(v); if (r.error) report('error', r.error, n); else if (r.text) n.explanation += ` ${r.text}`; });
    each(['--priority'], (v, n) => {
      const at = v.split('..').map(x => (/^[0-7]$/.test(x) ? +x : LOG_LEVELS.indexOf(x)));
      if (at.includes(-1) || at.length > 2) report('error', `${code(v)} is no level. Levels: ${LOG_LEVELS.map(code).join(', ')}.`, n);
      else n.explanation = at.length === 2 ? `Levels from ${code(LOG_LEVELS[Math.min(...at)])} to ${code(LOG_LEVELS[Math.max(...at)])}.` : `Level ${code(LOG_LEVELS[at[0]])}${at[0] ? ' and everything worse' : ''}.`;
    });
    each(['--output'], (v, n) => { if (Object.hasOwn(LOG_FORMATS, v)) n.explanation = LOG_FORMATS[v]; else if (v !== 'help') report('error', `${code(v)} is no format. Known formats are ${Object.keys(LOG_FORMATS).map(code).join(', ')}.`, n); });
    each(['--vacuum-time'], span);
    for (const { n, v } of roles('field=value')) {
      const m = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(v);
      if (m) n.explanation = `Only entries with the field ${code(m[1])}${Object.hasOwn(LOG_FIELDS, m[1]) ? ` (${LOG_FIELDS[m[1]]})` : ''} equal to ${code(m[2])}.`;
      else if (v === '+') n.explanation = 'Or: entries that fit the fields before or after it.';
      else if (v.startsWith('/')) n.explanation = `Only entries of the program ${code(v)}.`;
      else report('error', `${code('journalctl')} does not take a name here. Write ${code(`journalctl -u ${v}`)}.`, n);
    }
    return;
  }
  if (spec.name === 'systemd-analyze') {
    const args = words.slice(1).filter(w => !w.value.startsWith('-') && w.value !== sub);
    for (const { n, v } of all.filter(n => /^(argument|string|number|glob)$/.test(n.kind) && args.some(w => w.start === n.start && w.end === n.end)).flatMap(n => { const v = plain(n); return v ? [{ n, v }] : []; })) {
      if (sub === 'calendar') { calendar(v, n); if (n.kind === 'glob') report('warning', 'Put the expression in quotes. Without them, the shell can replace `*` with names of files.', n); }
      else if (sub === 'timespan') span(v, n);
      else if (sub === 'timestamp') { const r = readWhen(v); if (r.error) report('error', r.error, n); else if (r.text) n.explanation += ` ${r.text}`; }
    }
    return;
  }
  each(['--property', '-p'], (v, n) => { if (spec.name !== 'systemctl') setting(v, n); });
  if (spec.name !== 'systemctl') {
    each(['--on-calendar'], calendar);
    each(['--on-active', '--on-boot', '--on-startup', '--on-unit-active', '--on-unit-inactive'], span);
    return;
  }
  for (const { n, v } of roles('unit', 'unit-or-pid', 'target', 'service')) if (!/^\d+$/.test(v)) unit(v, n);
  for (const { n, v } of roles('property=value')) setting(v, n);
  const user = all.find(n => n.kind === 'option' && n.raw === '--user');
  if (user && /(^|[;&|\n]\s*)(sudo|doas)\s+$/.test(ctx.src.slice(Math.max(0, words[0].start - 60), words[0].start))) report('error', `With ${code('sudo')}, ${code('--user')} means the services of ${code('root')}, and not yours. Leave out ${code('sudo')}.`, user);
  const first = words.slice(1).find(w => !w.value.startsWith('-')), at = first ? words.indexOf(first) : -1, second = words[at + 1];
  if (first && second && !Object.hasOwn(spec.subcommands ?? {}, first.value) && Object.hasOwn(spec.subcommands ?? {}, second.value) && /^[\w@.-]+$/.test(first.value) && !words[at - 1].value.startsWith('-')) report('error', `The command stands before the unit: ${code(`systemctl ${second.value} ${first.value}`)}.`, first);
}

/** Explains the values of curl, such as headers, forms, JSON and URLs, and finds usual mistakes. */
function explainCurl(ctx: Ctx, out: SyntaxNode[], words: Word[], risks: Set<RiskTag>) {
  const report = (severity: Diagnostic['severity'], message: string, n: { start: number; end: number }) => { if (!ctx.diagnostics.some(d => d.start === n.start && d.end === n.end && d.message === message)) ctx.diagnostics.push({ severity, message, start: n.start, end: n.end }); };
  const moving = (w: Word) => /\$[\w({]|`/.test(w.raw) && !/^'[^']*'$/.test(w.raw) || w.parts.some(p => p.kind === 'placeholder') || ctx.env === 'cmd' && /%[\w~]+%|![\w]+!/.test(w.raw);
  const rest = words.slice(1), { args } = readArgs(rest.map(w => w.value)), nodes: SyntaxNode[] = [], collect = (ns: SyntaxNode[]) => { for (const n of ns) { nodes.push(n); collect(n.children); } };
  collect(out);
  for (const a of args) {
    if (a.value === undefined || a.valueAt === undefined) continue;
    const w = rest[a.valueAt], attached = a.valueAt === a.at && !a.plain;
    const n = nodes.find(x => x.end === w.end && (attached ? x.start > w.start && x.kind !== 'option' : x.start === w.start && x.kind !== 'option'));
    if (!n) continue;
    if (a.expand) {
      n.kind = 'string';
      n.explanation = `Value for --expand-${a.name}. Names in double braces are variables from ${code('--variable')}.`;
      n.children = [...n.raw.matchAll(/\{\{(\w+)((?::\w+)*)\}\}/g)].map(m => node(ctx, 'variable', n.start + m.index, n.start + m.index + m[0].length, m[0], `Content of the variable ${code(m[1])}${m[2] ? `, after ${m[2].slice(1).split(':').map(code).join(', ')}` : ''}.`, 'verified', { parent: n.id }));
      continue;
    }
    if (n.kind === 'placeholder') continue;
    const quote = /^(['"])[^]*\1$/.test(n.raw) && n.raw.length > 1 ? n.raw[0] : '', inner = n.raw.slice(quote.length, n.raw.length - quote.length);
    const plain = !/[\\'"`]/.test(inner) || quote === "'" && !inner.includes("'") || quote === '"' && !/["`]/.test(inner) && !/\\[\\$"\n]/.test(inner) || attached;
    const value = plain ? inner : ctx.env === 'bash' ? a.value : inner.replace(/\\"/g, '"');
    if (ctx.env === 'cmd' && n.raw.startsWith("'")) continue;
    if (a.name === 'write-out' && ctx.env === 'cmd' && value.includes('%%{')) { n.explanation += ' In a batch file, `%%` stands for one percent sign.'; continue; }
    if (a.name === 'url' && moving(w) && !/^[a-z]+:\/\//i.test(value)) continue;
    if (value.length > 5000 || /\$\(|`/.test(value) && moving(w)) continue;
    const r = readValue(a.name, value), dynamic = moving(w);
    if (r.error && !(dynamic && !/^(header|write-out)$/.test(a.name))) report(a.name === 'header' || a.name === 'write-out' ? 'warning' : 'error', r.error, n);
    else if (r.text && !(dynamic && /^(output|user|resolve|connect-to|proxy)$/.test(a.name))) n.explanation += ` ${r.text}`;
    if (/^(data|data-raw|data-binary|json)$/.test(a.name) && /^\s*[[{]/.test(value) && plain && !dynamic) { explainText(ctx, n, json); if (n.children.length) continue; }
    if (plain && r.parts) {
      const taken = n.children;
      n.children = [...taken, ...r.parts.filter(p => !taken.some(c => c.start < n.start + quote.length + p.end && c.end > n.start + quote.length + p.start)).map(p => node(ctx, 'argument', n.start + quote.length + p.start, n.start + quote.length + p.end, inner.slice(p.start, p.end), p.text, 'verified', { parent: n.id }))].sort((x, y) => x.start - y.start);
    }
  }
  for (const h of curlHints(rest.map(w => w.value), i => !!rest[i] && moving(rest[i]))) if (!(h.message.startsWith('JSON') && ctx.diagnostics.some(d => d.message.startsWith('JSON')))) report(h.severity, h.message, rest[h.word] ?? words[0]);
  const has = (n: string) => args.some(a => a.name === n && !a.off);
  if (args.length && args.every(a => /^(help|version|manual)$/.test(a.name) || a.plain && has('help'))) { risks.clear(); risks.add('read-only'); }
  if (args.some(a => /^(output|dump-header|cookie-jar)$/.test(a.name)) && args.filter(a => /^(output|dump-header|cookie-jar)$/.test(a.name)).every(a => /^(-|\/dev\/null|nul)$/i.test(a.value ?? '')) && !args.some(a => /^(remote-name|remote-name-all|trace|trace-ascii|libcurl|stderr|etag-save|hsts|alt-svc|ssl-sessions)$/.test(a.name))) risks.delete('file-modification');
  if (args.some(a => a.name === 'request' && a.value === 'DELETE')) risks.add('data-loss');
  const last = words[words.length - 1], after = ctx.src.slice(last.end, last.end + 60), url = args.find(a => a.name === 'url' && a.valueAt === rest.length - 1);
  if (ctx.env === 'bash' && url && !last.quoted && /\?/.test(last.raw) && /^&[\w.%[\]-]+=/.test(after)) report('error', `The shell ends the command at ${code('&')} and runs it in the background. Put the URL in quotes: ${code(`'${last.raw}${/^[^\s;|]+/.exec(after)![0]}'`)}.`, last);
  if (ctx.env === 'cmd') { const q = rest.find(w => /^'/.test(w.raw)); if (q) report('error', `Command Prompt does not know single quotes. Write ${code('"')} around the text and ${code('\\"')} inside of it.`, q); }
  if (ctx.env === 'powershell') {
    if (/^curl$/i.test(words[0].value)) report('info', `In Windows PowerShell 5.1, ${code('curl')} is another name for ${code('Invoke-WebRequest')}, with other options. Write ${code('curl.exe')} to get the real curl. PowerShell 7 has no such name.`, words[0]);
    const q = args.find(a => a.valueAt !== undefined && /^(data|data-raw|data-binary|json)$/.test(a.name) && /^'[^']*[^\\]"[^']*'$/.test(rest[a.valueAt].raw));
    if (q) report('info', `PowerShell before 7.3 loses the double quotes on the way to curl. There, write ${code('\\"')} for each, or read the data from a file: ${code('--json "@data.json"')}.`, rest[q.valueAt!]);
  }
}

/** Mistakes with permissions: modes that are too open, `-R` on folders of the system, entries without rights. */
function explainModes(ctx: Ctx, name: string, out: SyntaxNode[], words: Word[], risks: Set<RiskTag>) {
  const used = usedFlags(out), files = out.filter(n => n.role === 'file').map(n => words.findIndex(w => w.start === n.start)).filter(i => i >= 0);
  const mode = words.findIndex(w => out.some(n => n.start === w.start && (n.role === 'mode' || n.role === 'owner')));
  for (const h of modeHints(name, words, mode, files, used.has('-R') || used.has('--recursive'))) {
    const w = words[h.word] ?? words[0];
    // The mode and the file are swapped: that says more than an error about a letter.
    if (h.severity === 'error') ctx.diagnostics = ctx.diagnostics.filter(d => d.start !== w.start || d.end !== w.end);
    ctx.diagnostics.push({ severity: h.severity, message: h.message, start: w.start, end: w.end });
    if (h.risk) risks.add(h.risk);
  }
  if (name === 'umask' && !words.slice(1).some(w => !/^-[pS]+$/.test(w.raw))) { risks.clear(); risks.add('read-only'); }
  if (name === 'umask' && mode > 0) {
    const m = parseMode(words[mode].value);
    if (m && /^\d/.test(words[mode].value)) {
      if (m[0].value & 0o700) ctx.diagnostics.push({ severity: 'warning', message: `This takes rights away from you too. A umask says what new files do not get: ${code('022')} gives ${code('644')} and ${code('755')}.`, start: words[mode].start, end: words[mode].end });
      else if (!(m[0].value & 2)) ctx.diagnostics.push({ severity: 'warning', message: 'New files can then be changed by everybody on this computer.', start: words[mode].start, end: words[mode].end });
    }
  }
  if (name === 'setfacl') words.forEach((w, i) => {
    const flag = words[i - 1]?.raw ?? '', gives = /^(-[a-zA-Z]*m|--modify|--set)$/.test(flag), takes = /^(-[a-zA-Z]*x|--remove)$/.test(flag);
    if (!gives && !takes || /[$<{]/.test(w.value)) return;
    const full = (e: string) => /^\s*(?:d(?:efault)?:)?(?:(?:u(?:ser)?|g(?:roup)?):[^:]*|m(?:ask)?:?|o(?:ther)?:?|[^:]+):[rwxX0-7-]+\s*$/.test(e), entries = w.value.split(',');
    if (gives && entries.some(e => !full(e))) ctx.diagnostics.push({ severity: 'error', message: `Each entry needs its rights at the end, for example ${code('u:lisa:rw')}.`, start: w.start, end: w.end });
    if (takes && entries.some(e => /^(?:d(?:efault)?:)?[a-z]+:[^:]+:/.test(e.trim()))) ctx.diagnostics.push({ severity: 'error', message: `To remove an entry, write it without the rights: ${code(entries.map(e => e.replace(/:[^:]*$/, '')).join(','))}.`, start: w.start, end: w.end });
  });
}

function finishRisks(ctx: Ctx, summary: CommandSummary, risks: Set<RiskTag>) {
  const list = orderRisks(risks);
  summary.risks = list;
  list.forEach(r => ctx.risks.add(r));
}


/** kubectl arguments are known by their form: `deploy/web`, `web`, `app=web` or `8080:80`. */
function assignKubectl(words: Word[], specs: ArgSpec[], fromFile: boolean): (ArgSpec | undefined)[] {
  const by = (n: string) => specs.find(s => s.name === n);
  const type = by('resource') ?? by('target'), name = by('name'), setting = by('setting');
  let typed = fromFile || !type;
  return words.map((w, k) => {
    const v = w.value;
    if (typed && setting && ((setting.type === 'name' && k === words.length - 1) || /^[^/]*=|=|-$|:NoSchedule|:NoExecute|:PreferNoSchedule/.test(v) || setting.type === 'port' || !name)) return setting;
    if (!typed || (type && /^[a-z][a-z0-9.-]*\/./i.test(v))) { typed = true; return type; }
    return name ?? setting;
  });
}

function assignPositionals(words: Word[], specs: ArgSpec[]): (ArgSpec | undefined)[] {
  const vIdx = specs.findIndex(s => s.variadic);
  if (vIdx < 0) return words.map((_, k) => specs[k]);
  const tail = specs.slice(vIdx + 1);
  const tailStart = words.length - vIdx > tail.length ? words.length - tail.length : Infinity;
  return words.map((_, k) => (k < vIdx ? specs[k] : k >= tailStart ? tail[k - tailStart] : specs[vIdx]));
}

/** How much of the text directly after a flag is its value: 777 in -0777ne. */
const valueLength = (o: OptionSpec, rest: string) => (o.valuePattern ? new RegExp(`^(?:${o.valuePattern})`).exec(rest)?.[0].length ?? 0 : rest.length);

/** Short options in one word, where one can have its value in the same word: -lanF: or -ne'print'. */
function isBundle(levels: Level[], raw: string): boolean {
  if (!levels[0].combinable || !/^-[A-Za-z0-9]{2}/.test(raw)) return false;
  for (let k = 1; k < raw.length; k++) {
    const o = findOption(levels, `-${raw[k]}`, false);
    if (!o) return false;
    if (o.arg) {
      if (!o.valuePattern) return true;
      k += valueLength(o, raw.slice(k + 1));
    }
  }
  return true;
}

/** The longest flag that the word starts with and that takes its value directly: -Xmx2g, -Dname=value. */
function findAttached(levels: Level[], raw: string): [OptionSpec, string] | undefined {
  let best: [OptionSpec, string] | undefined;
  for (const l of levels) for (const o of l.options) if (o.attached) for (const f of o.flags) if ((!f.startsWith('--') || /[:.]$/.test(f)) && raw.length > f.length && (levels[0].ci ? raw.toLowerCase().startsWith(f.toLowerCase()) : raw.startsWith(f)) && f.length > (best?.[1].length ?? 0) && valueLength(o, raw.slice(f.length)) === raw.length - f.length) best = [o, f];
  return best;
}

function findOption(levels: Level[], flag: string, ci: boolean): OptionSpec | undefined {
  for (let k = levels.length - 1; k >= 0; k--) {
    const same = (f: string, x: string) => (ci ? f.toLowerCase() === x.toLowerCase() : f === x);
    const o = levels[k].options.find(op => op.flags.some(f => same(f, flag))) ?? (levels[0].anySwitch ? levels[k].options.find(op => op.flags.some(f => same(f.replace(/^\//, '-'), flag.replace(/^\//, '-')))) : undefined);
    if (o) return o;
  }
  // OpenSSL reads --in like -in.
  if (levels[0].oneDash && flag.startsWith('--') && flag.length > 2) return findOption(levels, flag.slice(1), ci);
  // Nmap reads -script like --script, and --oN like -oN.
  if (levels[0].options.some(o => o.flags.includes('--version-intensity'))) {
    const other = /^-[a-z][a-z-]{2,}$/.test(flag) ? `-${flag}` : /^--(o[NXGSA]|i[LR]|sI)$/.test(flag) ? flag.slice(1) : undefined;
    if (other) return levels[0].options.find(o => o.flags.includes(other));
  }
  // curl --expand-url 'https://example.com/{{name}}'
  if (flag.startsWith('--expand-') && levels[0].options.some(o => o.flags.includes('--variable'))) {
    const o = findOption(levels, `--${flag.slice(9)}`, false);
    if (o?.arg) return { ...o, flags: [flag], description: `Like ${code(`--${flag.slice(9)}`)}, but fills in variables. ${o.description}` };
  }
  // git merge --no-stat
  const off = /^--no-(.+)$/.exec(flag);
  if (off) for (let k = levels.length - 1; k >= 0; k--) {
    const o = levels[k].options.find(op => op.negatable && op.flags.includes(`--${off[1]}`));
    if (o) return { flags: [flag], description: `Turns off ${code(`--${off[1]}`)}. That option means: ${o.description}` };
  }
  return undefined;
}

/** PowerShell allows any unambiguous prefix of a parameter name. */
function findPsParam(levels: Level[], flag: string): OptionSpec | undefined {
  // Other programs do care about case: rustc -O is not rustc -o.
  const exact = findOption(levels, flag, false) ?? findOption(levels, flag, true);
  if (exact) return exact;
  const lower = flag.toLowerCase();
  const all = levels.flatMap(l => l.options).filter(o => o.flags.some(f => f.toLowerCase().startsWith(lower)));
  return all.length === 1 ? all[0] : undefined;
}

function explainOption(ctx: Ctx, words: Word[], i: number, levels: Level[], program: string, parent: string | undefined, risks: Set<RiskTag>, out: SyntaxNode[]): number {
  const w = words[i];
  const raw = w.raw;
  const ci = levels[0].ci;
  const addRisk = (o: OptionSpec) => o.risks?.forEach(r => { risks.add(r); risks.delete('read-only'); });
  const valueNode = (o: OptionSpec, vw: Word, pid: string) => typedValue(ctx, vw, o.argType ?? 'text', `Value for ${o.flags[0].replace(/=$/, '')}: ${o.arg ?? 'value'}.`, pid, program);

  // --name=value / -Param:value / /switch:value
  const eq = raw.indexOf('=');
  // Go tools also accept a single dash: -count=1.
  const eqSep = eq > 0 && (raw.startsWith('--') || (eq > 2 && findOption(levels, raw.slice(0, eq), ci)));
  const near = findAttached(levels, raw);
  /** A flag that ends in '=' or ':' has its own meaning: -Werror=shadow is not -Werror, and -p:A=b sets A. */
  const ownEq = /[=:.]$/.test(near?.[1] ?? '');
  const att = !ownEq && eqSep && findOption(levels, raw.slice(0, eq), ci) ? undefined : near;
  const bundle = !att && !eqSep && isBundle(levels, raw);
  const sep = ownEq || bundle ? -1 : eqSep ? eq : ctx.env === 'bash' || att ? -1 : raw.indexOf(':');
  if (sep > 0) {
    const flag = raw.slice(0, sep);
    const o = ctx.env === 'powershell' && !eqSep ? findPsParam(levels, flag) : findOption(levels, flag, ci);
    const n = node(ctx, 'option', w.start, w.end, raw, o ? o.description : unknownOption(program, flag), o ? 'verified' : 'unknown', { parent, command: program, role: o?.flags.join(', ') });
    const vStart = w.start + sep + 1;
    const vraw = raw.slice(sep + 1);
    if (vraw) n.children.push(typedValue(ctx, { start: vStart, end: w.end, raw: vraw, value: vraw.replace(/^["']|["']$/g, ''), quoted: false, parts: [{ kind: 'literal', start: vStart, end: w.end, raw: vraw }] }, o?.argType ?? 'text', `Value for ${flag}${o?.arg ? `: ${o.arg}` : ''}.`, n.id, program));
    if (o) addRisk(o);
    out.push(n);
    return 1;
  }
  const o = ctx.env === 'powershell' && !raw.startsWith('/') ? findPsParam(levels, raw) : findOption(levels, raw, ci);
  const apart = o?.attached === 'only' && /^g?sed$/.test(program) && /^--?i/.test(raw) ? words[i + 1] : undefined;
  if (o && apart && /^(?:''|""|(['"]?)\.[\w~]+\1)$/.test(apart.raw)) {
    const n = node(ctx, 'option', w.start, w.end, raw, o.description, 'verified', { parent, command: program, role: o.flags.join(', ') });
    out.push(n, node(ctx, 'argument', apart.start, apart.end, apart.raw, apart.value ? 'Ending for a copy of the old file.' : 'Empty ending: no copy of the old file.', 'verified', { parent: n.id, command: program }));
    ctx.diagnostics.push({ severity: 'warning', message: `Only macOS and BSD take the ending as a word of its own. On Linux, GNU sed reads ${code(apart.raw)} as the script or a file: write ${code(apart.value ? `-i${apart.value}` : '-i')} there.`, start: w.start, end: apart.end });
    addRisk(o);
    return 2;
  }
  if (o?.attached === 'only' || (!o && att)) {
    const [ao, flag] = o ? [o, raw] : att!;
    const n = node(ctx, 'option', w.start, w.end, raw, ao.description, 'verified', { parent, command: program, role: ao.flags.join(', ') });
    const vs = w.start + flag.length, v = raw.slice(flag.length);
    if (v) n.children.push(typedValue(ctx, { start: vs, end: w.end, raw: v, value: v, quoted: false, parts: [{ kind: 'literal', start: vs, end: w.end, raw: v }] }, ao.argType ?? 'text', flag === '-' ? 'The number.' : `Value for ${flag.replace(/(\w)[:=]$/, '$1')}: ${ao.arg ?? 'value'}.`, n.id, program));
    addRisk(ao);
    out.push(n);
    return 1;
  }
  if (o) {
    const n = node(ctx, 'option', w.start, w.end, raw, o.description, 'verified', { parent, command: program, role: o.flags.join(', ') });
    addRisk(o);
    out.push(n);
    if (o.arg) {
      const vw = words[i + 1];
      if (o.optionalNumber && !/^\d+(\.\d+)?$/.test(vw?.value ?? '') && !vw?.parts.some(p => p.kind !== 'literal')) return 1;
      // `journalctl -b -1` takes the number, `journalctl -b -p err` does not.
      if (o.optionalValue && program === 'journalctl') { if (!vw || !/^([-+]?\d+|all|[\da-f]{32}([-+]\d+)?)$/.test(vw.value)) return 1; }
      else if (o.optionalValue && (!vw || vw.raw.startsWith('-') || ctx.env !== 'bash' && ci && vw.raw.startsWith('/'))) return 1;
      if (!vw) { ctx.diagnostics.push({ severity: 'warning', message: `${raw} expects a value (${o.arg}) but none follows.`, start: w.start, end: w.end }); return 1; }
      if (o.argType === 'command' && vw.quoted && RUNS_CMD.has(program.toLowerCase())) out.push(...explainCmdLine(ctx, [vw], n.id));
      else if (program === 'find' && /^-(exec|ok)(dir)?$/.test(raw)) {
        const end = words.findIndex((x, k) => k > i && (x.value === ';' || x.raw === '+' && words[k - 1].value === '{}')), stop = end < 0 ? words.length : end;
        if (stop > i + 1) out.push(...explainInner(ctx, program, words.slice(i + 1, stop), parent));
        if (end < 0) { ctx.diagnostics.push({ severity: 'warning', message: `The command after ${code(raw)} needs an end: ${code('\\;')} or ${code('+')}.`, start: w.start, end: w.end }); return words.length - i; }
        out.push(node(ctx, 'operator', words[end].start, words[end].end, words[end].raw, words[end].raw === '+' ? 'End of the command. It gets many paths at once, so it runs fewer times.' : 'End of the command. It runs once for each match.', 'verified', { parent, command: program }));
        return end - i + 1;
      } else if (o.restCommand) { out.push(...explainInner(ctx, program, words.slice(i + 1), parent)); return words.length - i; }
      else if (o.arg === 'code' && RUNS_LUA.has(program)) out.push(explainLua(ctx, vw, n.id));
      else if (o.arg === 'cmd' && RUNS_VIM.has(program)) { const v = valueNode(o, vw, n.id); out.push(v); explainVim(ctx, vw, vw.start, v); }
      else if (o.argType === 'command' && RUNS_SH.has(program)) out.push(...explainCmdLine(ctx, [vw], n.id, 'bash'));
      else out.push(valueNode(o, vw, n.id));
      let used = 2;
      for (const m of o.moreArgs ?? []) {
        const mw = words[i + used];
        if (!mw) { ctx.diagnostics.push({ severity: 'warning', message: `${raw} expects a value (${m.name}) but none follows.`, start: w.start, end: w.end }); break; }
        out.push(typedValue(ctx, mw, m.type, `Value for ${o.flags[0]}: ${m.name}.`, n.id, program));
        used++;
      }
      if (o.manyValues) for (; words[i + used] && !/^[-/]/.test(words[i + used].raw); used++) out.push(valueNode(o, words[i + used], n.id));
      return used;
    }
    const next = words[i + 1];
    if (levels[0].bools && next && /^(true|false)$/i.test(next.raw)) { out.push(node(ctx, 'option-value', next.start, next.end, next.raw, /^t/i.test(next.raw) ? `Turns ${raw} on.` : `Turns ${raw} off.`, 'verified', { parent: n.id, command: program })); return 2; }
    return 1;
  }
  // grep -3: the number itself is the option.
  if (/^-\d+$/.test(raw) && CONTEXT_NUMBER.has(program)) {
    out.push(node(ctx, 'option', w.start, w.end, raw, `Also show ${+raw.slice(1)} lines around each match. Same as \`-C ${+raw.slice(1)}\`.`, 'verified', { parent, command: program }));
    return 1;
  }
  // -n5 style attached value
  if (ctx.env === 'bash' && /^-[A-Za-z][^-]/.test(raw)) {
    const so = findOption(levels, raw.slice(0, 2), false);
    if (so?.arg && !so.valuePattern) {
      const n = node(ctx, 'option', w.start, w.end, raw, so.description, 'verified', { parent, command: program, role: so.flags.join(', ') });
      const vs = w.start + 2;
      n.children.push(typedValue(ctx, { start: vs, end: w.end, raw: raw.slice(2), value: raw.slice(2), quoted: false, parts: [{ kind: 'literal', start: vs, end: w.end, raw: raw.slice(2) }] }, so.argType ?? 'text', `Attached value for ${so.flags[0]}.`, n.id, program));
      out.push(n);
      return 1;
    }
  }
  // Tools such as docker and kubectl read -it in every shell.
  const combinable = bundle || levels[0].combinable && (/^-[A-Za-z0-9]{2,}$/.test(raw) || levels[0].anySwitch && /^\/[A-Za-z]{2,}$/.test(raw) || /^-[a-z]+i\.\w+$/.test(raw) && findOption(levels, '-i', false)?.attached === 'only') && (ctx.env === 'bash' || [...raw.slice(1).replace(/\..*/, '')].every(c => findOption(levels, `-${c}`, false) ?? (levels[0].anySwitch && findOption(levels, `-${c}`, true))));
  if (combinable) {
    const n = expandBundle(ctx, w, 1, levels, program, parent, risks, false);
    out.push(n);
    // A bundled option that takes a value as its last letter consumes the next word (tar -czf file).
    const last = findOption(levels, `-${raw[raw.length - 1]}`, false);
    const attached = n.children.some(c => c.kind === 'option-value');
    if (last?.arg && last.attached !== 'only' && !attached) {
      const vw = words[i + 1];
      if (vw) { out.push(valueNode(last, vw, n.id)); return 2; }
      ctx.diagnostics.push({ severity: 'warning', message: `-${raw[raw.length - 1]} expects a value (${last.arg}) but none follows.`, start: w.start, end: w.end });
    }
    return 1;
  }
  out.push(node(ctx, 'option', w.start, w.end, raw, unknownOption(program, raw), 'unknown', { parent, command: program }));
  ctx.diagnostics.push({ severity: 'info', message: `Unknown option '${raw}' for ${program} in the offline knowledge pack.`, start: w.start, end: w.end });
  risks.add('unknown');
  return 1;
}

/** Expand -lah (dash=1) or tar's "czf" (dash=0) into one child per letter. */
function expandBundle(ctx: Ctx, w: Word, dash: number, levels: Level[], program: string, parent: string | undefined, risks: Set<RiskTag>, oldStyle: boolean): SyntaxNode {
  const letters = w.raw.slice(dash);
  const n = node(ctx, 'option', w.start, w.end, w.raw, oldStyle ? `Bundled option letters (old tar style, no dash): ${letters.split('').map(c => `-${c}`).join(' ')}.` : `Combined short options: ${letters.split('').map(c => `-${c}`).join(' ')}.`, 'verified', { parent, command: program, role: 'combined flags' });
  let unknown = false;
  const seen: string[] = [];
  for (let k = 0; k < letters.length; k++) {
    const flag = `-${letters[k]}`;
    seen.push(flag);
    const o = findOption(levels, flag, false) ?? (levels[0].anySwitch ? findOption(levels, flag, true) : undefined);
    const s = w.start + dash + k;
    if (!o) { unknown = true; n.children.push(node(ctx, 'option', s, s + 1, letters[k], unknownOption(program, flag), 'unknown', { parent: n.id, command: program })); continue; }
    o.risks?.forEach(r => { risks.add(r); risks.delete('read-only'); });
    n.children.push(node(ctx, 'option', s, s + 1, letters[k], o.description, 'verified', { parent: n.id, command: program, role: o.flags.join(', ') }));
    const len = o.arg && !oldStyle ? valueLength(o, letters.slice(k + 1)) : 0;
    if (len) {
      const vs = s + 1, ve = vs + len, value = letters.slice(k + 1, k + 1 + len);
      n.children.push(typedValue(ctx, { start: vs, end: ve, raw: value, value, quoted: false, parts: [{ kind: 'literal', start: vs, end: ve, raw: value }] }, o.argType ?? 'text', `Attached value for ${flag}.`, n.id, program));
      k += len;
    }
  }
  if (!oldStyle) n.explanation = `Combined short options: ${seen.join(' ')}.`;
  if (unknown) { n.confidence = 'inferred'; risks.add('unknown'); }
  return n;
}

/** Explains a mode, an owner or a similar value, with a node for each part. */
function explainReading(ctx: Ctx, w: Word, n: SyntaxNode, read: (s: string) => Reading) {
  if (w.value.length > 500 || !w.value || w.parts.some(p => /^(variable|subst|backtick|placeholder|arith|procsubst)$/.test(p.kind)) || /[<{$]/.test(w.value)) return;
  const r = read(w.value), at = w.raw === w.value ? w.start : w.raw.slice(1, -1) === w.value ? w.start + 1 : -1;
  if (r.error) ctx.diagnostics.push({ severity: 'error', message: r.error, start: w.start, end: w.end });
  else n.explanation += ` ${r.text}`;
  if (at >= 0) n.children.push(...(r.parts ?? []).map(p => node(ctx, 'argument', at + p.start, at + p.end, w.raw.slice(at - w.start + p.start, at - w.start + p.end), p.text, 'verified', { parent: n.id })));
}

function typedValue(ctx: Ctx, w: Word, type: ArgType, text: string, parent: string | undefined, program?: string): SyntaxNode {
  const special = explainSpecial(w.value, type, ctx.env);
  const kind: SyntaxKind = type === 'url' ? 'url' : ['path', 'file', 'directory'].includes(type) ? 'path' : type === 'number' || type === 'port' ? 'number' : w.quoted ? 'string' : w.parts.some(p => p.kind === 'glob') ? 'glob' : 'argument';
  const n = node(ctx, kind, w.start, w.end, w.raw, special ? `${text} ${special}` : text, 'verified', { parent, command: program });
  if (w.parts.some(p => p.kind === 'placeholder')) {
    n.kind = 'placeholder';
    n.explanation = `${text} This is a placeholder: replace it with a real value.`;
  }
  if (['path', 'file', 'directory'].includes(type) && !w.parts.some(p => p.kind === 'placeholder' || p.kind === 'subst' || p.kind === 'backtick')) {
    n.children = explainPath(w, ctx.env).map(p => node(ctx, 'path-part', p.start, p.end, p.raw, p.text, 'verified', { parent: n.id }));
  }
  if (Object.hasOwn(READERS, type)) explainReading(ctx, w, n, type === 'stat-format' && /\s(?:-[a-zA-Z]*f|--file-system)(?=\s)/.test(ctx.src.slice(ctx.src.lastIndexOf('stat', w.start), w.start)) ? s => readStat(s, true) : READERS[type]);
  if ((type === 'regex' || type === 'sed') && program) (ctx.patterns ??= []).push({ n, w, program, type });
  if (w.quoted && !w.parts.some(p => p.kind === 'subst')) {
    const q = w.parts.find(p => p.kind === 'single' || p.kind === 'double');
    if (q) n.explanation += q.kind === 'single' ? ' Single quotes keep the text exactly as written.' : ctx.env === 'powershell' ? ' Double quotes allow $variable expansion inside.' : ctx.env === 'cmd' ? ' Double quotes keep spaces together.' : ' Double quotes keep spaces together while still expanding $variables.';
  }
  n.children.push(...wordParts(ctx, w, n.id).filter(c => c.kind !== 'path-part'));
  if (/[*?]/.test(w.raw) && !w.quoted && w.parts.some(p => p.kind === 'glob') && ctx.env === 'bash') n.explanation += ' Unquoted wildcards are expanded by the shell before the command runs.';
  return n;
}

/** Child nodes for variables, substitutions, escapes and script blocks inside a word. */
function wordParts(ctx: Ctx, w: Word, parent: string): SyntaxNode[] {
  const out: SyntaxNode[] = [];
  const visit = (p: Part) => {
    if (p.kind === 'variable') out.push(node(ctx, 'variable', p.start, p.end, p.raw, variableText(p.raw, ctx.env), 'verified', { parent }));
    else if (p.kind === 'escape') out.push(node(ctx, 'string', p.start, p.end, p.raw, p.raw === '\\ ' ? 'Escaped space: part of the word, not a separator.' : `Escape: '${p.raw.slice(1)}' is taken literally.`, 'verified', { parent }));
    else if (p.kind === 'arith') out.push(node(ctx, 'substitution', p.start, p.end, p.raw, 'Arithmetic expansion: replaced by the result of the integer expression.', 'verified', { parent }));
    else if (p.kind === 'subst' || p.kind === 'backtick' || p.kind === 'procsubst' || p.kind === 'scriptblock' || (p.kind === 'double' && p.inner)) {
      const text = p.kind === 'subst' ? (ctx.env === 'powershell' ? 'Subexpression: evaluated first and its result used here.' : 'Command substitution: runs the inner command and replaces this with its output.')
        : p.kind === 'backtick' ? 'Legacy command substitution (backticks): runs the inner command and inserts its output.'
        : p.kind === 'procsubst' ? 'Process substitution: the inner command\'s output is presented as a file path.'
        : p.kind === 'scriptblock' ? 'Script block: code evaluated by the receiving command (for Where-Object, once per input object).'
        : 'Double-quoted string containing a command substitution.';
      const n = node(ctx, p.kind === 'scriptblock' ? 'scriptblock' : 'substitution', p.start, p.end, p.raw, text, 'verified', { parent });
      if (p.inner) n.children = walkScript(ctx, p.inner, n.id);
      out.push(n);
    }
  };
  w.parts.forEach(visit);
  return out;
}

const ENV_VARS: Record<string, string> = {
  HOME: 'the current user\'s home directory', PATH: 'the list of directories searched for programs', USER: 'the current user name', PWD: 'the current directory',
  OLDPWD: 'the previous directory', SHELL: 'the user\'s login shell', '?': 'the exit status of the last command', '$': 'the shell\'s process ID', '!': 'the PID of the last background job',
  '@': 'all positional parameters as separate words', '*': 'all positional parameters', '#': 'the number of positional parameters', '0': 'the script or shell name', '_': 'the last argument of the previous command',
};
const PS_VARS: Record<string, string> = { _: 'the current pipeline object', PSItem: 'the current pipeline object', true: 'Boolean true', false: 'Boolean false', null: 'null', HOME: 'the user\'s home directory', PWD: 'the current location', env: 'environment variables (use $env:NAME)', args: 'arguments passed to a script or function' };

function variableText(raw: string, env: Environment): string {
  if (env === 'cmd') return cmdVariable(raw);
  const name = raw.replace(/^\$\{?|\}$/g, '').replace(/^env:/i, '');
  if (env === 'powershell') {
    if (/^\$env:/i.test(raw)) return `Environment variable ${name}.`;
    const base = name.split('.')[0];
    const desc = PS_VARS[base] ?? PS_VARS[base.toLowerCase()];
    return desc ? `Automatic variable ${raw}: ${desc}.` : `Variable ${raw}.`;
  }
  const desc = ENV_VARS[name.replace(/[:#%/].*$/, '')];
  return desc ? `Variable ${raw}: expands to ${desc}.` : `Variable ${raw}: replaced by the value of ${name}.`;
}

function unknownProgram(name: string, env: Environment): string {
  if (SCRIPT_FILE.test(name)) return `Script file '${name}'. What it does depends on its contents.`;
  if (/[/\\]/.test(name)) return `Runs the program or script at path '${name}'. Its behavior is not in the offline knowledge packs.`;
  return `'${name}' is not in the curated knowledge pack for ${env}. It is probably an executable, script, alias or function. Its options are shown structurally but not explained.`;
}
function unknownOption(program: string, flag: string): string {
  return `Option-like token. '${flag}' is not documented for ${program} in the installed knowledge; its meaning is not verified.`;
}

function unknownWord(ctx: Ctx, w: Word, program: string, parent: string | undefined): SyntaxNode {
  const raw = w.raw;
  if (/^-{1,2}[^-]/.test(raw) || (ctx.env !== 'bash' && /^[/-][A-Za-z]/.test(raw))) return node(ctx, 'option', w.start, w.end, raw, unknownOption(program, raw.split(/[=:]/)[0]), 'unknown', { parent, command: program });
  const guess = /^(https?|ftp):\/\//.test(raw) ? 'url' : /[/\\]|\.\w{1,5}$/.test(w.value) ? 'file' : 'any';
  const n = typedValue(ctx, w, guess as ArgType, guess === 'any' ? 'Argument passed to the program; its role is unknown.' : `Probable ${guess === 'url' ? 'URL' : 'file path'} argument; its role for ${program} is unknown.`, parent, program);
  n.confidence = 'inferred';
  return n;
}

const PS_OPS: Record<string, string> = {
  eq: 'equals', ne: 'not equal to', gt: 'greater than', ge: 'greater than or equal to', lt: 'less than', le: 'less than or equal to',
  like: 'matches the wildcard pattern', notlike: 'does not match the wildcard pattern', match: 'matches the regular expression', notmatch: 'does not match the regular expression',
  contains: 'collection contains the value', notcontains: 'collection does not contain the value', in: 'value is in the collection', notin: 'value is not in the collection',
  and: 'logical AND', or: 'logical OR', not: 'logical NOT', is: 'is of type', replace: 'regex replace',
};

/** PowerShell expression statements, e.g. the body of a Where-Object script block. */
function explainPsExpression(ctx: Ctx, words: Word[], parent: string | undefined): SyntaxNode[] {
  return words.map(w => {
    const op = /^-(c|i)?([a-z]+)$/i.exec(w.raw);
    if (op && PS_OPS[op[2].toLowerCase()]) {
      const cs = op[1]?.toLowerCase() === 'c' ? ' (case-sensitive)' : ' (case-insensitive by default)';
      return node(ctx, 'operator', w.start, w.end, w.raw, `Comparison operator: ${PS_OPS[op[2].toLowerCase()]}${['and', 'or', 'not'].includes(op[2].toLowerCase()) ? '' : cs}.`, 'verified', { parent });
    }
    const v = /^\$([\w:]+)((?:\.\w+)+)$/.exec(w.raw);
    if (v) {
      const n = node(ctx, 'variable', w.start, w.end, w.raw, `Property ${v[2].slice(1)} of ${variableText('$' + v[1], ctx.env).replace(/\.$/, '')}.`, 'verified', { parent });
      return n;
    }
    if (w.raw.startsWith('$')) return node(ctx, 'variable', w.start, w.end, w.raw, variableText(w.raw, ctx.env), 'verified', { parent });
    const n = node(ctx, w.quoted ? 'string' : /^\d/.test(w.raw) ? 'number' : 'argument', w.start, w.end, w.raw, w.quoted ? 'String value being compared.' : /^\d/.test(w.raw) ? 'Numeric value.' : 'Expression value.', 'structural', { parent });
    n.children = wordParts(ctx, w, n.id);
    return n;
  });
}
