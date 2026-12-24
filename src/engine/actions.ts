/** GitHub Actions: explains workflow files and action.yml, with expressions, and finds mistakes that GitHub would report. */
import { cronSummary } from '../toolbox/tools';
import { ACTIONS, CONTEXTS, EVENTS, FUNCTIONS, LEVELS, PERMISSIONS, RETIRED, RUNNERS, SHELLS } from './actionsdata';
import { Builder, code } from './builder';
import type { Explanation, SyntaxNode } from './types';

export type Shell = 'bash' | 'powershell' | 'cmd';
export type RunShell = (text: string, shell: Shell) => Explanation;

/** One key or list item of the file. List items have the name `-`. */
interface Item { name: string; col: number; seq: boolean; key?: SyntaxNode; value?: SyntaxNode; text: string; block: '' | '|' | '>'; tag?: SyntaxNode; kids: Item[] }
const item = (name: string, col: number, key?: SyntaxNode): Item => ({ name, col, seq: name === '-', key, text: '', block: '', kids: [] });
const unquote = (s: string) => s.replace(/^(["'])([\s\S]*)\1$/, '$2');
const child = (i: Item | undefined, name: string) => i?.kids.find(k => !k.seq && k.name === name);

/** Collects the keys and values that the YAML reader finds. */
export class Outline {
  root = item('', -1);
  private stack: Item[] = [this.root];
  constructor(private b: Builder) {}
  private get top() { return this.stack[this.stack.length - 1]; }
  private push(i: Item) { this.top.kids.push(i); this.stack.push(i); }
  dash(col: number) {
    while (this.top.col > col || (this.top.col === col && this.top.seq)) this.stack.pop();
    this.push(item('-', col));
  }
  key(col: number, name: string, node?: SyntaxNode) {
    while (this.top.col >= col) this.stack.pop();
    if (node && this.top.kids.some(k => !k.seq && k.name === name)) this.b.error(`${code(name)} is here twice. GitHub refuses the file.`, node.start, node.end);
    this.push(item(name, col, node));
  }
  value(nodes: SyntaxNode[]) {
    const at = this.top;
    if (at.value) return;
    const v = nodes.find(n => n.kind !== 'comment' && !/^[&|>]/.test(n.raw) && !(n.kind === 'keyword' && n.raw.startsWith('!')) && n.kind !== 'operator');
    const mark = nodes.find(n => n.kind === 'operator')?.raw[0];
    at.tag = nodes.find(n => n.kind === 'keyword' && n.raw.startsWith('!'));
    fill(at, v, mark === '|' || mark === '>' ? mark : '');
  }
}

/** Reads a value node. Inline lists and maps become items too. */
function fill(at: Item, v: SyntaxNode | undefined, block: Item['block'] = '') {
  at.value = v; at.block = block;
  if (!v) return;
  at.text = block ? v.raw : unquote(v.raw);
  if (block || v.kind !== 'argument' || !/^[[{]/.test(v.raw)) return;
  let open: Item | undefined;
  for (const n of v.children) {
    if (n.kind === 'comment') continue;
    if (v.raw[0] === '{' && n.kind === 'identifier' && /:$/.test(n.raw)) { open = item(unquote(n.raw.slice(0, -1).trim()), at.col + 1, n); at.kids.push(open); continue; }
    if (v.raw[0] === '[') { open = item('-', at.col + 1); at.kids.push(open); }
    if (open && !open.value) fill(open, n);
  }
}

export type FlowKind = 'workflow' | 'action';
const ON = /^(["']?)on\1:/m;
/** Recognizes a workflow, an action.yml, or the `on`, `jobs` or `steps` part of one. */
export function flowKind(src: string): FlowKind | undefined {
  if (/^runs:/m.test(src) && /^[ \t]+using:/m.test(src)) return 'action';
  const uses = /^[ \t]*(?:-[ \t]+)?uses:[ \t]*["']?(?:[\w.-]+\/[\w./-]+@|[.$]\/|docker:\/\/)/m;
  if (/^jobs:/m.test(src) && (ON.test(src) || /^[ \t]+runs-on:/m.test(src) || uses.test(src))) return 'workflow';
  if (/^(?:-[ \t]+)?steps:|^-[ \t]+uses:/m.test(src) && uses.test(src)) return 'workflow';
  if (/^(?:-[ \t]+)?if:[ \t]*["']?(?:\$\{\{|!?(?:github|env|vars|inputs|matrix|needs|steps|runner|job)\.\w|!?(?:success|failure|cancelled|always|contains|startsWith|endsWith)\()/m.test(src)) return 'workflow';
  const on = /^(["']?)on\1:[ \t]*(?:#.*)?\r?\n(?:[ \t]*(?:#.*)?\r?\n)*[ \t]+(?:-[ \t]+)?(\w+)/m.exec(src)?.[2] ?? /^(["']?)on\1:[ \t]*\[?[ \t]*(\w+)/m.exec(src)?.[2];
  return on && EVENTS.has(on) ? 'workflow' : undefined;
}
export const looksLikeWorkflow = (src: string) => flowKind(src) !== undefined;

// ---------------------------------------------------------------- expressions

interface Scope { names: string[]; status?: boolean; hash?: boolean }
const scope = (names: string, extra: Partial<Scope> = {}): Scope => ({ names: names.split(' '), ...extra });
const STEP = 'github inputs vars needs strategy matrix steps job runner env';
const ACTION = 'github inputs strategy matrix steps job runner env';
/** Which contexts a value can use. */
const SCOPES: Record<string, Scope> = {
  'Workflow.run-name': scope('github inputs vars'), 'Workflow.concurrency': scope('github inputs vars'), 'Workflow.env': scope('github inputs vars secrets'), 'CallInput.default': scope('github inputs vars'), 'Call.outputs': scope('github inputs vars jobs'),
  'Job.if': scope('github inputs vars needs', { status: true }), 'Job.strategy': scope('github inputs vars needs'), 'Job.env': scope('github inputs vars needs strategy matrix secrets'), 'Job.defaults': scope('github inputs vars needs strategy matrix env'),
  'Job.steps': scope(`${STEP} secrets`, { hash: true }), 'Job.outputs': scope(`${STEP} secrets`), 'Job.secrets': scope('github inputs vars needs secrets strategy matrix'), 'Environment.url': scope(STEP), 'Container.env': scope(`${STEP} secrets`), 'Service.env': scope(`${STEP} secrets`), 'Container.credentials': scope('github inputs vars secrets env'), 'Service.credentials': scope('github inputs vars secrets env'),
  'Step.if': scope(STEP, { status: true, hash: true }), 'Runs.pre-if': scope(ACTION, { status: true, hash: true }), 'Runs.post-if': scope(ACTION, { status: true, hash: true }), 'Snapshot.if': scope('github inputs vars needs strategy matrix', { status: true }),
};
for (const k of ['name', 'runs-on', 'timeout-minutes', 'cancel-timeout-minutes', 'continue-on-error', 'container', 'services', 'environment', 'concurrency', 'with', 'snapshot']) SCOPES[`Job.${k}`] = scope('github inputs vars needs strategy matrix');

/** What is known about the names that an expression can use. */
interface Known { scope?: Scope; job?: Item; jobs?: Item; steps?: Set<string>; inputs?: Set<string>; matrix?: Set<string>; needs?: Set<string> }

/** Text that people outside of the repository can choose. */
const UNTRUSTED = /^github\.(head_ref|event\.(issue\.(title|body)|pull_request\.(title|body|head\.(ref|label|repo\.default_branch))|(comment|review|review_comment|discussion|release)\.(body|title)|pages.*\.page_name|(commits.*|head_commit|workflow_run\.head_commit)\.(message|author\.(email|name))|workflow_run\.(head_branch|display_title)))$/;
const OPS: Record<string, string> = { '==': 'Equal. Capital letters do not matter in text.', '!=': 'Not equal.', '<': 'Less than.', '>': 'Greater than.', '<=': 'Less than or equal.', '>=': 'Greater than or equal.', '&&': 'And. Gives the first value that is false or empty, or else the last one.', '||': 'Or. Gives the first value that is true and not empty, or else the last one.', '!': 'Not.', '(': 'Starts a group.', ')': 'Ends the group.', '[': 'Starts an index.', ']': 'Ends the index.', ',': 'Next argument.' };

/** Meaning of `github.ref`, `steps.build.outputs.path` and so on, given its parts. */
function reference(parts: string[], k: Known): { text: string; error?: string; warn?: string; unknown?: boolean } {
  const ctx = parts[0].toLowerCase(), [, a, b, c] = parts;
  if (!Object.hasOwn(CONTEXTS, ctx)) return { text: 'Not a known context.', unknown: true, error: `There is no context ${code(parts[0])}. Text needs single quotes: ${code(`'${parts[0]}'`)}.` };
  const info = CONTEXTS[ctx];
  if (k.scope && !k.scope.names.includes(ctx)) return { text: info.text, error: ctx === 'secrets' ? 'This place cannot use `secrets`. Put the secret in `env` and use `env` in the step.' : `The context ${code(ctx)} is not available here.` };
  if (!a) return { text: info.text };
  if (a === '*') return { text: `${info.text} \`*\` takes all of them.` };
  switch (ctx) {
    case 'github': {
      if (a === 'event' && b) return { text: `${code(parts.slice(2).join('.'))} from the data of the event.${UNTRUSTED.test(parts.join('.')) ? ' Other people can choose this text.' : ''}` };
      const key = Object.keys(info.props!).find(p => p.toLowerCase() === a.toLowerCase());
      return key ? { text: info.props![key] } : { text: 'Not a known property of `github`.', unknown: true, warn: `${code(a)} is not a property of \`github\`.` };
    }
    case 'steps': {
      const text = b === 'outputs' ? c ? `Output ${code(c)} of the step ${code(a)}.` : `Outputs of the step ${code(a)}.` : b === 'conclusion' ? `Result of the step ${code(a)}, after \`continue-on-error\`.` : b === 'outcome' ? `Result of the step ${code(a)}, before \`continue-on-error\`.` : `The step ${code(a)}.`;
      if (k.steps && !k.steps.has(a.toLowerCase())) return { text, error: `No earlier step of this job has \`id: ${a.slice(0, 60)}\`.` };
      return b && !/^(outputs|conclusion|outcome)$/.test(b) ? { text, warn: 'A step has `outputs`, `conclusion` and `outcome`.' } : { text };
    }
    case 'needs': {
      const text = b === 'outputs' ? c ? `Output ${code(c)} of the job ${code(a)}.` : `Outputs of the job ${code(a)}.` : b === 'result' ? `Result of the job ${code(a)}: \`success\`, \`failure\`, \`cancelled\` or \`skipped\`.` : `The job ${code(a)}.`;
      if (k.needs && !k.needs.has(a.toLowerCase())) return { text, error: `This job does not have ${code(a)} in \`needs\`.` };
      const job = child(k.jobs, a), outputs = child(job, 'outputs');
      return b === 'outputs' && c && job && !child(job, 'uses') && !outputs?.kids.some(o => o.name.toLowerCase() === c.toLowerCase()) ? { text, warn: `The job ${code(a)} has no output ${code(c)}.` } : { text };
    }
    case 'matrix': return { text: `Value of ${code(a)} in the matrix.`, warn: k.matrix && !k.matrix.has(a.toLowerCase()) ? `The matrix of this job has no ${code(a)}.` : undefined };
    case 'inputs': return { text: `Input ${code(a)}.`, warn: k.inputs && !k.inputs.has(a.toLowerCase()) ? `There is no input ${code(a)} in this file.` : undefined };
    case 'env': return { text: `Environment variable ${code(a)}.` };
    case 'vars': return { text: `Configuration variable ${code(a)} from the settings.` };
    case 'secrets': return { text: a.toUpperCase() === 'GITHUB_TOKEN' ? 'Token of this job. `permissions` says what it may do.' : `Secret ${code(a)} from the settings. GitHub hides it in logs.` };
    case 'jobs': return { text: b === 'outputs' && c ? `Output ${code(c)} of the job ${code(a)}.` : `The job ${code(a)}.` };
  }
  return info.props && Object.hasOwn(info.props, a) ? { text: info.props[a] } : { text: `Not a known property of ${code(ctx)}.`, unknown: true, warn: `${code(a)} is not a property of ${code(ctx)}.` };
}

const TOKEN = /\s+|'(?:[^']|'')*'|(?:0x[\da-f]+|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?)(?![\w-])|[A-Za-z_][\w-]*|==|!=|<=|>=|&&|\|\||[!<>()[\],.*]/iy;

/** Explains the text between `${{` and `}}`. `twice` means that quotes are doubled, because the YAML value is in single quotes. */
function expression(b: Builder, start: number, end: number, parent: SyntaxNode | undefined, k: Known, twice = false) {
  const { src } = b;
  let i = start, operand = false;
  const open: { t: string; call?: string; at: number; commas: number }[] = [];
  let call = '';
  const stop = (message: string, from: number, to = from + 1) => { b.error(message, from, to); b.add('unknown', from, end, 'Not read, because of the mistake.', parent, 'unknown'); };
  const token = () => {
    if (twice && src.startsWith("''", i)) {
      const close = src.indexOf("''", i + 2);
      if (close < 0 || close + 2 > end) return undefined;
      return src.slice(i, close + 2);
    }
    TOKEN.lastIndex = i;
    const m = TOKEN.exec(src);
    return m && i + m[0].length <= end ? m[0] : undefined;
  };
  while (i < end) {
    const t = token();
    if (!t) {
      const c = src[i];
      return stop(c === '"' ? "Text in an expression needs single quotes: `'text'`." : c === "'" ? 'The text has no closing quote.' : c === '=' ? 'To compare, write `==`.' : /[+*/%-]/.test(c) ? 'Expressions cannot calculate. Do that in a `run` step.' : c === '&' || c === '|' ? `Write ${code(c + c)}.` : `${code(c)} does not belong in an expression.`, i);
    }
    const at = i;
    i += t.length;
    if (/^\s/.test(t)) continue;
    const value = /^['\d.+-]/.test(t) && !/^\.$/.test(t) || /^\w/.test(t);
    if (value) {
      if (operand) return stop('An operator such as `&&` or `==` is missing here.', at, i);
      operand = true;
      if (t[0] === "'") { b.add('string', at, i, 'Text.', parent); continue; }
      if (!/^[A-Za-z_]/.test(t)) { b.add('number', at, i, 'Number.', parent); continue; }
      if (/^(true|false|null)$/i.test(t)) { b.add('keyword', at, i, t.toLowerCase() === 'null' ? 'No value.' : `Boolean ${t.toLowerCase()}.`, parent); continue; }
      const paren = /\s*\(/y;
      paren.lastIndex = i;
      if (paren.test(src) && paren.lastIndex <= end) {
        const name = t.toLowerCase(), f = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined;
        b.add(f ? 'keyword' : 'unknown', at, i, f?.[0] ?? 'Not a known function.', parent, f ? 'verified' : 'unknown');
        if (!f) b.error(`There is no function ${code(t)} in expressions.`, at, i);
        else if (/^(success|failure|cancelled|always)$/.test(name) && k.scope && !k.scope.status) b.error(`${code(`${t}()`)} only works in \`if\`.`, at, i);
        else if (name === 'hashfiles' && k.scope && !k.scope.hash) b.error('`hashFiles()` only works in steps.', at, i);
        operand = false; call = name;
        continue;
      }
      // The rest of the reference: .name, .* and ['name'].
      const parts = [t];
      const more = twice ? /\.([\w-]+|\*)|\[\s*''([^']*)''\s*\]/y : /\.([\w-]+|\*)|\[\s*'([^']*)'\s*\]/y;
      for (;;) { more.lastIndex = i; const m = more.exec(src); if (!m || more.lastIndex > end) break; parts.push(m[1] ?? m[2]); i = more.lastIndex; }
      const r = reference(parts, k);
      b.add(r.unknown ? 'unknown' : 'variable', at, i, r.text, parent, r.unknown ? 'unknown' : 'verified');
      if (r.error) b.error(r.error, at, i); else if (r.warn) b.warn(r.warn, at, i);
      continue;
    }
    if (t === '.' || t === '*') {
      if (t === '.' && operand) { const m = /[\w-]+|\*/y; m.lastIndex = i; const w = m.exec(src); if (w && m.lastIndex <= end) { i = m.lastIndex; b.add('variable', at, i, w[0] === '*' ? 'All items.' : `Property ${code(w[0])}.`, parent); continue; } }
      return stop(t === '*' ? 'Expressions cannot calculate. Do that in a `run` step.' : 'A name is missing after the dot.', at, i);
    }
    b.add('operator', at, i, OPS[t], parent);
    if (t === '(' || t === '[') {
      if (t === '[' ? !operand : operand) return stop('An operator such as `&&` or `==` is missing here.', at, i);
      open.push({ t, call: call || undefined, at, commas: 0 }); call = ''; operand = false;
    } else if (t === ')' || t === ']') {
      const o = open.pop();
      if (o?.t !== (t === ')' ? '(' : '[')) return stop(`This ${code(t)} has no partner.`, at, i);
      const f = o.call && Object.hasOwn(FUNCTIONS, o.call) ? FUNCTIONS[o.call] : undefined;
      if (!operand && !(o.call && src.slice(o.at + 1, at).trim() === '')) return stop('A value is missing here.', at, i);
      const count = operand ? o.commas + 1 : 0;
      if (f && (count < f[1] || count > f[2])) b.error(`${code(`${o.call === 'fromjson' ? 'fromJSON' : o.call === 'tojson' ? 'toJSON' : o.call === 'hashfiles' ? 'hashFiles' : o.call === 'startswith' ? 'startsWith' : o.call === 'endswith' ? 'endsWith' : o.call}()`)} needs ${f[1] === f[2] ? f[1] : f[2] === 255 ? `at least ${f[1]}` : `${f[1]} to ${f[2]}`} ${f[2] === 1 ? 'value' : 'values'}.`, o.at, i);
      operand = true;
    } else if (t === '!') { if (operand) return stop('An operator such as `&&` is missing before `!`.', at, i); }
    else { if (!operand) return stop(`A value is missing before ${code(t)}.`, at, i); operand = false; if (t === ',') { if (!open.length || open[open.length - 1].t !== '(') return stop('A comma only separates the values of a function.', at, i); open[open.length - 1].commas++; } }
  }
  if (open.length) b.error(`A closing ${code(open.pop()!.t === '(' ? ')' : ']')} is missing.`, start, end);
  else if (!operand) b.error('A value is missing at the end of the expression.', start, end);
}

/** Ranges of `${{ ... }}` in the source. A range without an end goes up to `end` and is marked. */
export function placeholders(src: string, start: number, end: number): { start: number; end: number; open: boolean }[] {
  const out: { start: number; end: number; open: boolean }[] = [];
  for (let i = src.indexOf('${{', start); i >= 0 && i < end; i = src.indexOf('${{', i)) {
    let k = i + 3, quote = false;
    while (k < end && (quote || !src.startsWith('}}', k))) { if (src[k] === "'") quote = !quote; k++; }
    if (k + 2 > end) { const e = src.indexOf('}}', i); if (e < 0 || e + 2 > end) { out.push({ start: i, end, open: true }); break; } k = e; }
    out.push({ start: i, end: k + 2, open: false });
    i = k + 2;
  }
  return out;
}

// ---------------------------------------------------------------- the file

interface Field { name: string; level?: string; check: string; text: string }
const TABLE = new Map<string, Map<string, Field>>();
for (const part of LEVELS.split(/^# /m).slice(1)) {
  const [head, ...lines] = part.trim().split('\n');
  TABLE.set(head.trim(), new Map(lines.map(l => { const m = /^([\w*-]+)(?:>(\w+))?(?::(\w+))? (.*)$/.exec(l)!; return [m[1], { name: m[1], level: m[2], check: m[3] ?? '', text: m[4] }]; })));
}
const PLACE: Record<string, string> = { Workflow: 'a workflow', Job: 'a job', Step: 'a step', Input: 'an input', CallInput: 'an input', Action: 'an action', Runs: '`runs`', Strategy: '`strategy`', Concurrency: '`concurrency`', Schedule: '`schedule`', Dispatch: '`workflow_dispatch`', Call: '`workflow_call`', Environment: '`environment`', Container: '`container`', Service: 'a service', Defaults: '`defaults`', DefaultsRun: '`defaults.run`' };
/** Keys that a job with `uses` can have. */
const CALLER = new Set(['name', 'uses', 'with', 'secrets', 'needs', 'if', 'permissions', 'concurrency', 'strategy', 'cache-mode']);
const simple = (s: string) => s.toLowerCase().replace(/[-_]/g, '');
const PLAIN = 'An expression decides this when the workflow runs.';

export function explainFlow(b: Builder, root: Item, kind: FlowKind, shell?: RunShell) {
  const { src } = b;
  const jobs = child(root, 'jobs'), on = child(root, 'on'), whole = !!jobs && !!on;
  const known: Known = { jobs };
  const span = (i: Item): [number, number] => { const n = i.key ?? i.value ?? first(i); return n ? [n.start, n.end] : [0, 0]; };
  const error = (m: string, i: Item) => b.error(m, ...span(i));
  const warn = (m: string, i: Item) => b.warn(m, ...span(i));
  const say = (i: Item, text: string) => { if (i.value) i.value.explanation = text; };
  const dynamic = (i: Item) => i.text.includes('${{');
  /** The single values of a key: its own value, or the items of its list. */
  const values = (i: Item): Item[] => i.kids.some(k => k.seq) ? i.kids.filter(k => k.seq && k.value) : i.value && i.value.kind !== 'argument' ? [i] : [];

  if (kind === 'workflow' && !whole && (jobs || on)) b.diagnostics.push({ severity: 'info', message: `This is a part of a workflow: ${jobs ? '`on` with the events' : '`jobs`'} is missing.`, start: 0, end: 0 });
  const calls = child(on, 'workflow_call'), starts = child(on, 'workflow_dispatch');
  const names = [calls, starts].flatMap(e => child(e, 'inputs')?.kids ?? []).map(i => i.name.toLowerCase());
  if (whole) known.inputs = new Set(names);
  if (kind === 'action') known.inputs = new Set((child(root, 'inputs')?.kids ?? []).map(i => i.name.toLowerCase()));

  /** Adds the expressions of a value below its node. */
  const expressions = (i: Item, k: Known) => {
    const v = i.value;
    if (!v || v.kind === 'argument') return;
    const twice = v.raw[0] === "'" && !i.block, all = placeholders(src, v.start, v.end);
    if (all.length && /^(Plain|Single-quoted|Double-quoted)/.test(v.explanation ?? '')) v.explanation = PLAIN;
    for (const p of all) {
      if (p.open) { b.error('`}}` is missing.', p.start, p.end); return; }
      const n = b.add('substitution', p.start, p.end, 'Expression: GitHub puts the result here before the step runs.', host(v, p.start, p.end))!;
      if (!src.slice(p.start + 3, p.end - 2).trim()) b.error('The expression is empty.', p.start, p.end);
      else expression(b, p.start + 3, p.end - 2, n, k, twice);
    }
    sort(v);
  };

  const condition = (i: Item, k: Known) => {
    const v = i.value;
    if (i.tag) { b.error(`YAML reads \`!\` at the start as a type. Put the condition in quotes or in ${code('${{ }}')}.`, i.tag.start, i.tag.end); return; }
    if (!v || v.kind === 'argument') return;
    const quote = !i.block && /^(["'])[\s\S]*\1$/.test(v.raw) ? 1 : 0, s = v.start + quote, e = v.end - quote, found = placeholders(src, s, e);
    v.explanation = 'Condition.';
    if (!found.length) { v.kind = 'argument'; expression(b, s, e, v, k, v.raw[0] === "'" && !i.block); return; }
    expressions(i, k);
    if (!found[0].open && (src.slice(s, found[0].start).trim() || src.slice(found[0].end, e).trim())) b.error(`Text outside of ${code('${{ }}')} makes this condition always true. Put everything inside, or leave the braces out.`, v.start, v.end);
  };

  const enumerated = (i: Item, list: string[], what: string) => { if (!dynamic(i) && !list.includes(i.text)) error(`${what} is ${list.map(code).join(', ').replace(/, ([^,]*)$/, ' or $1')}.`, i.value ? { ...i, key: undefined } : i); };

  const check = (f: Field, i: Item, k: Known, parent: Item) => {
    const list = values(i);
    if (f.check === 'if') { condition(i, k); return; }
    for (const v of list) {
      const on1 = { ...v, key: undefined };
      if (!dynamic(v)) switch (f.check) {
        case 'bool': if (!/^(true|false)$/i.test(v.text)) error('This must be `true` or `false`.', on1); break;
        case 'number': if (!/^\d+(\.\d+)?$/.test(v.text)) error('This must be a number.', on1); else if (/minutes$/.test(f.name)) say(v, `${v.text} minutes.`); break;
        case 'event': {
          const e = EVENTS.get(v.text);
          if (e) say(v, e.text); else error(v.text === 'pull_request_comment' ? 'There is no such event. Comments on pull requests start `issue_comment`.' : `There is no event ${code(v.text)}.`, on1);
          if (v.text === 'schedule') error('`schedule` needs times below it: `- cron: ...`.', on1);
          break;
        }
        case 'cron': {
          if (v.text.startsWith('@')) { error('GitHub does not know short forms such as `@daily`. Write the five fields.', on1); break; }
          try {
            const c = cronSummary(v.text), minutes = c.fields[0].values;
            say(v, `${c.summary} ${child(parent, 'timezone') ? 'In the given time zone.' : 'In UTC.'} It can start later when GitHub is busy.`);
            if (minutes.some((m, x) => x && m - minutes[x - 1] < 5)) b.warn('The shortest interval is 5 minutes.', v.value!.start, v.value!.end);
          } catch (e) { error((e as Error).message, on1); }
          break;
        }
        case 'permissions': if (v.text === 'read-all' || v.text === 'write-all') { say(v, v.text === 'read-all' ? 'Read everything, change nothing.' : 'Read and change everything.'); if (v.text === 'write-all') b.warn('The token can change everything. List only the permissions that are needed.', v.value!.start, v.value!.end); } else error('This is `read-all`, `write-all`, `{}` or a list of permissions.', on1); break;
        case 'cachemode': enumerated(v, ['read', 'write', 'write-only', 'none'], 'This'); break;
        case 'queue': enumerated(v, ['single', 'max'], 'This'); if (v.text === 'max') { say(v, 'Up to 100 runs can wait.'); if (child(parent, 'cancel-in-progress')?.text === 'true') error('`queue: max` does not work together with `cancel-in-progress: true`.', on1); } else if (v.text === 'single') say(v, 'One run can wait. A newer one takes its place.'); break;
        case 'inputtype': enumerated(v, ['string', 'boolean', 'number', 'choice', 'environment'], 'The type'); if (v.text === 'choice' && !child(parent, 'options')) error('The type `choice` needs `options`.', on1); break;
        case 'calltype': enumerated(v, ['string', 'boolean', 'number'], 'The type'); break;
        case 'color': if (!['white', 'yellow', 'blue', 'green', 'orange', 'red', 'purple', 'gray-dark'].includes(v.text)) b.warn('The Marketplace knows white, yellow, blue, green, orange, red, purple and gray-dark.', v.value!.start, v.value!.end); break;
        case 'secrets': if (v.text === 'inherit') say(v, 'Passes all secrets of this workflow.'); else error('This is `inherit` or a list of secrets.', on1); break;
        case 'shell': { const s = v.text.split(/\s/)[0]; if (Object.hasOwn(SHELLS, v.text)) say(v, SHELLS[v.text]); else if (v.text.includes('{0}')) say(v, `Runs ${code(s)}. \`{0}\` is the file with the commands.`); else error('This is not a known shell. For another program, add `{0}` for the file with the commands.', on1); break; }
        case 'runner': {
          const name = v.text.toLowerCase();
          if (Object.hasOwn(RUNNERS, name)) say(v, RUNNERS[name]);
          else if (RETIRED.test(name)) { say(v, 'Machine of GitHub with an old image.'); b.error(`GitHub no longer offers ${code(v.text)}, so the job would wait without starting.`, v.value!.start, v.value!.end); }
          else { say(v, 'Label of a runner that is not one of the standard machines of GitHub.'); v.value!.confidence = 'structural'; }
          break;
        }
        case 'needs': say(v, `Waits for the job ${code(v.text)}.`); if (jobs && !child(jobs, v.text)) error(`There is no job ${code(v.text)}.`, on1); else if (parent.name === v.text) error('A job cannot wait for itself.', on1); break;
        case 'id': if (!/^[A-Za-z_][\w-]*$/.test(v.text)) error('An `id` begins with a letter or `_` and has only letters, digits, `-` and `_`.', on1); break;
        case 'stepref': say(v, `The step with the id ${code(v.text)}.`); if (k.steps && !k.steps.has(v.text.toLowerCase())) error(`No earlier step of this job has \`id: ${v.text.slice(0, 60)}\`.`, on1); break;
        case 'uses': action(v, parent); break;
        case 'workflow': workflow(v); break;
        case 'using': {
          const node = /^node(\d+)$/.exec(v.text);
          if (node) { say(v, `Runs JavaScript with Node.js ${node[1]}.`); if (Number(node[1]) < 24) b.warn('Node.js 24 is the current runtime for actions. Write `node24`.', v.value!.start, v.value!.end); }
          else if (v.text === 'composite') say(v, 'Runs a list of steps, like a job.');
          else if (v.text === 'docker') say(v, 'Runs a container. This works on Linux only.');
          else error('This is `node24`, `composite` or `docker`.', on1);
        }
      }
      if (f.check !== 'run') expressions(v, k);
    }
  };

  /** `uses: owner/repo@v1` and the inputs in `with`. */
  const action = (v: Item, step: Item) => {
    const n = v.value!, t = v.text;
    if (t.startsWith('$/')) { if (t.includes('@')) b.error('A path with `$/` has no version. It always uses the running commit.', n.start, n.end); else say(v, `Action in this repository, in the directory ${code(t.slice(2))}, from the running commit. No checkout is needed.`); return; }
    if (t.startsWith('./')) { say(v, `Action in this repository, in the directory ${code(t)}. A checkout step must come first.`); return; }
    if (t.startsWith('docker://')) { say(v, `Container image ${code(t.slice(9))}.`); return; }
    const m = /^([\w.-]+)\/([\w.-]+)(\/[^@\s]+)?(?:@(\S+))?$/.exec(t);
    if (!m) { b.error('An action is `owner/name@version`, `$/directory`, `./directory` or `docker://image`.', n.start, n.end); return; }
    if (!m[4]) { b.error('The version is missing: `owner/name@version`.', n.start, n.end); return; }
    const name = `${m[1]}/${m[2]}`, info = ACTIONS.get(name.toLowerCase()), sub = m[3], ref = m[4];
    const major = /^v?(\d+)(\.|$)/.exec(ref)?.[1], pinned = /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(ref);
    const version = pinned ? 'Fixed to one commit, so it cannot change by itself.' : major ? `Version ${ref.replace(/^v/, '')}.${info && Number(major) < info.major ? ` Version ${info.major} was current in December 2026.` : ''}` : `The branch or tag ${code(ref)}.`;
    say(v, info && !sub ? `${info.text} ${version}` : `Action ${code(name)}${sub ? `, part ${code(sub.slice(1))}` : ''}. ${version}${info ? '' : ' What it does is not known here.'}`);
    if (!info) n.confidence = 'structural';
    if (/^(main|master|develop|dev|head)$/i.test(ref)) b.warn('A branch can change at any time. Use a version, or a commit for actions that you do not know well.', n.start, n.end);
    const old = major ? Number(major) : 99, key = name.toLowerCase();
    if (/^actions\/(upload|download)-artifact$/.test(key) && old < 4 || key === 'actions/cache' && old < 3) b.error(`GitHub has turned off this version. Use ${code(`${name}@v${info!.major}`)}.`, n.start, n.end);
    if (key === 'actions/checkout' && child(on, 'pull_request_target') || key === 'actions/checkout' && values(on ?? item('', 0)).some(e => e.text === 'pull_request_target')) {
      const r = child(child(step, 'with'), 'ref');
      if (r && /pull_request\.head|head_ref|refs\/pull/.test(r.text)) error('This gets the code of a stranger, while the token can write and secrets are there. Use `pull_request`, or do not run that code.', { ...r, key: undefined });
    }
    if (!info || sub) return;
    const w = child(step, 'with');
    for (const i of w?.kids ?? []) {
      if (i.seq || !i.key) continue;
      const have = [...info.inputs.keys()].find(x => x.toLowerCase() === i.name.toLowerCase());
      if (have) { describe(i, info.inputs.get(have)!.text ?? `Input of ${code(name)}.`); continue; }
      const near = [...info.inputs.keys()].find(x => simple(x) === simple(i.name));
      if (near) warn(`${code(name)} calls this input ${code(near)}.`, i);
      else if (Number(major) === info.major) warn(`${code(name)} has no input ${code(i.name)} in version ${info.major}.`, i);
    }
    for (const [x, d] of info.inputs) if (d.required && !w?.kids.some(i => i.name.toLowerCase() === x.toLowerCase())) b.error(`${code(name)} needs the input ${code(x)}.`, n.start, n.end);
  };

  const workflow = (v: Item) => {
    const n = v.value!, m = /^(?:[.$]\/(\.github\/workflows\/[^@\s/]+\.ya?ml)|([\w.-]+\/[\w.-]+)\/(\.github\/workflows\/[^@\s/]+\.ya?ml)@(\S+))$/.exec(v.text);
    if (!m) b.error('A reusable workflow is `$/.github/workflows/file.yml` or `owner/name/.github/workflows/file.yml@version`.', n.start, n.end);
    else say(v, m[1] ? `Workflow ${code(m[1])} of this repository, from the same commit.` : `Workflow ${code(m[3])} of ${code(m[2])}, version ${code(m[4])}.`);
  };

  const describe = (i: Item, text: string) => { const n = i.key; if (n?.explanation) n.explanation = n.explanation.replace(/^Key(?: `[^`]*`)?\./, s => `${s} ${text}`); };

  const run = (i: Item, step: Item, job: Item | undefined, k: Known) => {
    const v = i.value;
    if (!v) return;
    const name = child(step, 'shell') ?? child(child(child(job, 'defaults'), 'run'), 'shell') ?? child(child(child(root, 'defaults'), 'run'), 'shell');
    const windows = /^windows/i.test(child(job, 'runs-on')?.text ?? '');
    const used = name ? name.text.split(/\s/)[0] : windows ? 'pwsh' : 'bash';
    if (kind === 'action' && !child(step, 'shell')) error('A `run` step of an action needs `shell`.', i);
    v.explanation = `${v.explanation && i.block ? `${v.explanation} ` : ''}${Object.hasOwn(SHELLS, used) ? used === 'python' ? 'A Python program.' : `Commands for ${used === 'bash' ? 'Bash' : used === 'sh' ? 'the POSIX shell' : used === 'cmd' ? 'the Command Prompt' : 'PowerShell'}${name ? '' : windows ? ', the default on Windows' : ', the default on Linux and macOS. On Windows the default is PowerShell'}.` : 'Text for the shell of this step.'}`;
    const env: Shell | undefined = used === 'bash' || used === 'sh' ? 'bash' : used === 'pwsh' || used === 'powershell' ? 'powershell' : used === 'cmd' ? 'cmd' : undefined;
    const quote = !i.block && /^(["'])[\s\S]*\1$/.test(v.raw) ? 1 : 0, start = v.start + quote, end = v.end - quote;
    let text = src.slice(start, end);
    const found = placeholders(src, start, end);
    if (shell && env && !found.some(p => p.open) && !(quote && (v.raw[0] === '"' ? /\\/ : /'/).test(text))) {
      // GitHub puts the values in before the shell reads the text. A name of the same length takes their place here.
      const marks = new Map<string, string>();
      for (const p of found) { const m = `x${marks.size}`.padEnd(p.end - p.start, '_').slice(0, p.end - p.start); marks.set(m, src.slice(p.start, p.end)); text = text.slice(0, p.start - start) + m + text.slice(p.end - start); }
      if (i.block === '>') text = text.replace(/\n(?!\s*\n)/g, ' ');
      // YAML removes the indentation. `cuts` remembers where, to find the places in the file again.
      const cuts: [number, number][] = [[0, 0]];
      if (i.block) {
        const line = src.lastIndexOf('\n', start) + 1, indent = start - line, lines = text.split('\n');
        let at = 0, gone = 0;
        text = lines.map((l, x) => { const cut = x ? Math.min(indent, l.length - l.trimStart().length) : 0; gone += cut; if (cut) cuts.push([at, gone]); at += l.length - cut + 1; return l.slice(cut); }).join('\n');
      }
      const place = (p: number) => { let lo = 0, hi = cuts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cuts[mid][0] <= p) lo = mid; else hi = mid - 1; } return start + p + cuts[lo][1]; };
      const until = (e: number) => (e > 0 ? place(e - 1) + 1 : start);
      const back = (s: string) => (marks.size ? s.replace(/x\d+_*/g, m => marks.get(m)?.replace(/`/g, "'") ?? m) : s);
      const r = shell(text, env);
      const graft = (x: SyntaxNode, up: SyntaxNode) => { const n = b.add(x.kind, place(x.start), until(x.end), back(x.explanation ?? ''), up, x.confidence); if (n) { n.command = x.command && back(x.command); n.role = x.role; n.docUrl = x.docUrl; for (const c of x.children) graft(c, n); } };
      for (const x of r.nodes) graft(x, v);
      for (const d of r.diagnostics) if (d.severity !== 'info') b.diagnostics.push({ ...d, message: back(d.message), start: place(d.start), end: until(d.end) });
    }
    expressions(i, k);
    injected(v, found);
    for (const m of src.slice(start, end).matchAll(/::(set-output|save-state|set-env|add-path)\b/g)) {
      const file = { 'set-output': 'GITHUB_OUTPUT', 'save-state': 'GITHUB_STATE', 'set-env': 'GITHUB_ENV', 'add-path': 'GITHUB_PATH' }[m[1]]!;
      b.warn(`${code(m[0])} is out of use. Write to the file in \`$${file}\` instead${m[1] === 'add-path' ? '' : `: \`echo "name=value" >> "$${file}"\``}.`, start + m.index, start + m.index + m[0].length);
    }
  };
  const injected = (v: SyntaxNode, found = placeholders(src, v.start, v.end)) => {
    for (const p of found) for (const m of src.slice(p.start, p.end).matchAll(/github(?:\.[\w*-]+)+/g)) if (UNTRUSTED.test(m[0])) b.warn(`Script injection: other people can choose the text of ${code(m[0])}, and it becomes a part of the code. Put it in \`env\` and use the variable, in quotes.`, p.start, p.end);
  };

  /** Adds the meaning of the keys of one level and follows them down. */
  const walk = (level: string, at: Item, k: Known, extra?: { step?: Item; job?: Item }) => {
    const fields = TABLE.get(level)!;
    for (const i of at.kids) {
      if (i.seq) { if (i.kids.length && !i.value) error('A list does not belong here.', i); continue; }
      if (i.name === '<<') continue;
      const f = fields.get(i.name) ?? fields.get('*');
      if (!f) {
        const near = [...fields.keys()].find(x => simple(x) === simple(i.name));
        if (i.key) i.key.confidence = 'unknown';
        if (kind === 'action') warn(near ? `Write ${code(near)}.` : `${code(i.name)} is not a key of ${PLACE[level] ?? 'this part'}.`, i);
        else error(near ? `Write ${code(near)}.` : `${code(i.name)} is not a key of ${PLACE[level] ?? 'this part'}.`, i);
        continue;
      }
      describe(i, f.text);
      const s = kind === 'action' && level === 'Step' ? scope(ACTION, { status: i.name === 'if', hash: true }) : SCOPES[`${level}.${i.name}`];
      const here = s ? { ...k, scope: s } : k;
      check(f, i, here, at);
      if (level === 'Step' && i.name === 'run') run(i, at, extra?.job, here);
      down(f, i, here, extra);
    }
  };

  const down = (f: Field, i: Item, k: Known, extra?: { step?: Item; job?: Item }) => {
    if (!f.level) return;
    const keyed = i.kids.some(c => !c.seq);
    switch (f.level) {
      case 'On': if (keyed) for (const e of i.kids) if (!e.seq) event(e, k); return;
      case 'Permissions': for (const p of i.kids) permission(p); return;
      case 'Jobs': for (const j of i.kids) if (!j.seq) job(j, k); return;
      case 'Steps': steps(i, k, extra?.job); return;
      case 'Matrix': matrix(i, k); return;
      case 'With': for (const w of i.kids) if (!w.seq) { if (w.name === 'script' && /^actions\/github-script@/i.test(child(extra?.step, 'uses')?.text ?? '') && w.value) injected(w.value); for (const v of values(w)) expressions(v, k); } return;
      default: walk(f.level, i, k, extra);
    }
  };

  const event = (e: Item, k: Known) => {
    const info = EVENTS.get(e.name);
    if (!info) { if (e.key) e.key.confidence = 'unknown'; const near = [...EVENTS.keys()].find(x => simple(x) === simple(e.name)); error(near ? `Write ${code(near)}.` : e.name === 'pull_request_comment' ? 'There is no such event. Comments on pull requests start `issue_comment`.' : `There is no event ${code(e.name)}.`, e); return; }
    describe(e, info.text);
    if (e.key?.explanation) e.key.explanation = e.key.explanation.replace(' No value, so it is null.', '');
    if (e.name === 'workflow_dispatch') { walk('Dispatch', e, k); return; }
    if (e.name === 'workflow_call') { walk('Call', e, k); return; }
    if (e.name === 'schedule') {
      if (!e.kids.some(c => c.seq)) error('`schedule` needs a list: `- cron: "0 6 * * 1"`.', e);
      for (const c of e.kids) if (c.seq) { walk('Schedule', c, k); if (!child(c, 'cron')) error('`cron` is missing.', c); }
      return;
    }
    const seen = new Set<string>();
    for (const i of e.kids) {
      if (i.seq) continue;
      const free = e.name === 'repository_dispatch' && i.name === 'types';
      if (!info.keys.includes(i.name)) { if (i.key) i.key.confidence = 'unknown'; error(info.keys.length ? `${code(e.name)} has no ${code(i.name)}. It has ${info.keys.map(code).join(', ')}.` : `${code(e.name)} has no filters.`, i); continue; }
      seen.add(i.name);
      const not = i.name.endsWith('-ignore'), what = i.name.replace('-ignore', '');
      describe(i, i.name === 'types' ? free ? 'Only these names from the API call.' : 'Only these kinds of change.' : i.name === 'workflows' ? 'Names of the workflows to wait for.' : i.name === 'names' ? 'Only these images.' : i.name === 'versions' ? 'Only these versions.' : what === 'paths' ? not ? 'Not if only these files changed.' : 'Only if one of these files changed.' : `${not ? 'Not for' : 'Only for'} these ${what}${what === 'branches' && /^(pull_request|pull_request_target|merge_group)$/.test(e.name) ? ', as the target' : what === 'branches' && e.name === 'workflow_run' ? ' of the other workflow' : ''}.`);
      for (const v of values(i)) {
        if (i.name === 'types' && !free) {
          if (!info.types.includes(v.text)) b.error(`${code(e.name)} has no type ${code(v.text)}.`, v.value!.start, v.value!.end);
          else say(v, `When this happens: ${v.text.replace(/_/g, ' ')}.`);
        } else if (/^(branches|tags|paths)/.test(i.name)) say(v, glob(v.text, what));
      }
    }
    for (const w of ['branches', 'tags', 'paths']) if (seen.has(w) && seen.has(`${w}-ignore`)) error(`Use ${code(w)} or ${code(`${w}-ignore`)}, not both. In ${code(w)}, a \`!\` leaves something out.`, child(e, `${w}-ignore`)!);
  };

  const permission = (p: Item) => {
    if (p.seq) return;
    const info = Object.hasOwn(PERMISSIONS, p.name) ? PERMISSIONS[p.name] : undefined;
    if (!info) { if (p.key) p.key.confidence = 'unknown'; const near = Object.keys(PERMISSIONS).find(x => simple(x) === simple(p.name)); error(near ? `Write ${code(near)}.` : `There is no permission ${code(p.name)}.`, p); return; }
    describe(p, `${info[0]}.`);
    const levels = [...info[1].split(' '), 'none'];
    if (!p.value || !levels.includes(p.text)) error(`The level is ${levels.map(code).join(', ').replace(/, ([^,]*)$/, ' or $1')}.`, p);
    else say(p, p.text === 'read' ? 'May read.' : p.text === 'write' ? info[1] === 'write' ? 'May request it.' : 'May read and change.' : 'No access.');
  };

  const job = (j: Item, k: Known) => {
    describe(j, 'Job.');
    if (!/^[A-Za-z_][\w-]*$/.test(j.name)) error('The name of a job begins with a letter or `_` and has only letters, digits, `-` and `_`.', j);
    const uses = child(j, 'uses'), needs = child(j, 'needs'), m = child(child(j, 'strategy'), 'matrix');
    if (uses) { for (const i of j.kids) if (!i.seq && !CALLER.has(i.name) && TABLE.get('Job')!.has(i.name)) error(`A job that calls a workflow cannot have ${code(i.name)}.`, i); }
    else if (j.kids.length || j.key) { if (!child(j, 'runs-on')) error('`runs-on` is missing: the machine for the job.', j); if (!child(j, 'steps')) error('`steps` is missing.', j); for (const x of ['with', 'secrets']) { const i = child(j, x); if (i) error(`${code(x)} only works in a job with \`uses\`.`, i); } }
    const mine: Known = { ...k, job: j, needs: new Set((needs ? values(needs) : []).map(v => v.text.toLowerCase())) };
    const all = child(j, 'steps')?.kids.flatMap(s => [s, ...(child(s, 'parallel')?.kids ?? [])]) ?? [];
    mine.steps = new Set(all.flatMap(s => { const i = child(s, 'id'); return i ? [i.text.toLowerCase()] : []; }));
    if (!m) mine.matrix = new Set();
    else if (!m.value || m.value.kind === 'argument') {
      const include = child(m, 'include'), exclude = child(m, 'exclude');
      if (!(include && include.value && include.value.kind !== 'argument')) mine.matrix = new Set([...m.kids.filter(i => i !== include && i !== exclude), ...(include?.kids.flatMap(i => i.kids) ?? [])].map(i => i.name.toLowerCase()));
    }
    if (needs?.kids.some(c => !c.seq)) error('`needs` is a name or a list of names.', needs);
    walk('Job', j, mine, { job: j });
  };

  const matrix = (m: Item, k: Known) => {
    let jobsOf = 1, fixed = true, axes = 0;
    for (const i of m.kids) {
      if (i.seq) continue;
      if (i.name === 'include' || i.name === 'exclude') { describe(i, i.name === 'include' ? 'Adds values to combinations, or adds whole combinations.' : 'Leaves these combinations out.'); fixed = false; }
      else {
        const list = i.kids.filter(c => c.seq);
        for (const v of list) { const label = v.text.toLowerCase(); if (Object.hasOwn(RUNNERS, label)) say(v, RUNNERS[label]); else if (v.value && RETIRED.test(label)) b.error(`GitHub no longer offers ${code(v.text)}.`, v.value.start, v.value.end); }
        describe(i, `Values for ${code(`matrix.${i.name}`)}.`);
        axes++;
        if (list.length) jobsOf *= list.length; else { fixed = false; if (i.value && i.value.kind !== 'argument' && !dynamic(i)) error('The matrix needs a list here.', i); }
      }
      const deep = (x: Item, d: number) => { for (const v of values(x)) expressions(v, k); if (d < 6) for (const c of x.kids) if (c.kids.length || !c.seq) deep(c, d + 1); };
      deep(i, 0);
    }
    if (fixed && axes && m.key) { describe(m, `Makes ${jobsOf} ${jobsOf === 1 ? 'job' : 'jobs'}.`); if (jobsOf > 256) error('A matrix can make at most 256 jobs.', m); }
  };

  const WORK = ['uses', 'run', 'wait', 'wait-all', 'cancel', 'parallel'];
  const steps = (list: Item, k: Known, of: Item | undefined, seen = new Set<string>()) => {
    const mine = { ...k, steps: seen };
    if (list.kids.some(c => !c.seq)) error('Steps are a list. Begin each one with `- `.', list);
    for (const s of list.kids) {
      if (!s.seq) continue;
      const work = WORK.filter(w => child(s, w)), id = child(s, 'id');
      if (work.length > 1) error(`A step has only one of ${work.map(code).join(' and ')}. Make two steps.`, child(s, work[1])!);
      else if (!work.length) error('A step needs `uses` or `run`.', s);
      const uses = child(s, 'uses'), more = child(s, 'with');
      if (more && !uses) error('`with` only works together with `uses`.', more);
      if (uses) for (const w of ['shell', 'working-directory']) { const i = child(s, w); if (i) error(`${code(w)} only works together with \`run\`.`, i); }
      walk('Step', s, mine, { step: s, job: of });
      const parallel = child(s, 'parallel');
      if (parallel) for (const p of parallel.kids) { const i = child(p, 'id'); if (i) seen.add(i.text.toLowerCase()); }
      if (id?.value) { const x = id.text.toLowerCase(); if (seen.has(x)) error(`Another step already has the id ${code(id.text)}.`, id); seen.add(x); }
    }
  };

  // A job that waits for itself through others never starts.
  const waits = new Map((jobs?.kids ?? []).map(j => { const n = child(j, 'needs'); return [j.name, n ? values(n).map(v => v.text) : []] as const; }));
  const done = new Set<string>();
  for (const start of waits.keys()) {
    const path: string[] = [], stack: [string, number][] = [[start, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1], [name] = top;
      if (top[1] === 0) path.push(name);
      const next = done.has(name) ? undefined : waits.get(name)?.[top[1]++];
      if (next === undefined) { done.add(name); path.pop(); stack.pop(); continue; }
      const at = path.indexOf(next);
      if (at >= 0 && path.length - at > 1) { error(`These jobs wait for each other, so none can start: ${path.slice(at).map(code).join(', ')}.`, child(child(jobs, name), 'needs')!); done.add(name); }
      else if (at < 0 && waits.has(next) && !done.has(next)) stack.push([next, 0]);
    }
  }

  if (kind === 'action') {
    walk('Action', root, { ...known, scope: scope(ACTION, { hash: true }) });
    const runs = child(root, 'runs');
    if (runs && !child(root, 'name')) b.warn('`name` is missing.', runs.key!.start, runs.key!.end);
  } else if (!jobs && !on) {
    const at = child(root, 'steps') ?? (root.kids.some(i => i.seq) ? root : undefined);
    if (!at) walk('Step', root, { scope: SCOPES['Job.steps'] }, { step: root });
    else { for (const i of root.kids) if (i === at && i.key) describe(i, 'The steps, one after the other on the same machine.'); steps(at, { scope: SCOPES['Job.steps'] }, undefined); }
  } else walk('Workflow', root, known);
  b.diagnostics.sort((x, y) => x.start - y.start);
}

const first = (i: Item): SyntaxNode | undefined => { for (const k of i.kids) { const n = k.key ?? k.value ?? (k.kids.length ? first(k) : undefined); if (n) return n; } return undefined; };

/** The innermost node around a range. */
function host(n: SyntaxNode, start: number, end: number): SyntaxNode {
  for (;;) {
    const c = n.children.find(x => x.start <= start && x.end >= end && !(x.start === start && x.end === end && x.kind === 'substitution'));
    if (!c) return n;
    n = c;
  }
}
/** Keeps the parts in the order of the text. */
function sort(n: SyntaxNode) { n.children.sort((a, b) => a.start - b.start); for (const c of n.children) if (c.children.length > 1) sort(c); }

function glob(t: string, what: string): string {
  const not = t.startsWith('!'), p = not ? t.slice(1) : t;
  const body = !/[*?+[\]]/.test(p) ? `Exactly ${code(p)}` : p === '**' ? `All ${what}` : p === '*' && what !== 'paths' ? `All ${what} without a \`/\` in the name` : `Pattern${p.includes('**') ? '; `**` also matches `/`' : p.includes('*') ? '; `*` matches anything except `/`' : ''}`;
  return not ? `Leaves out what matches ${code(p)}. The order of the lines matters.` : `${body}.`;
}
