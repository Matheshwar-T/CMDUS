/**
 * Explainer for tmux: the command language, `~/.tmux.conf`, targets, keys, formats and styles.
 * The text is only read, never run. Names that are not in the tables stay unknown.
 */
import { CORE } from '../knowledge/core';
import type { OptionSpec, SubSpec } from '../knowledge/schema';
import { Builder, code, type Out } from './builder';
import { MAX_DEPTH } from './script';
import { AFTER, COPY, HOOKS, KEYS, OPTIONS, VARIABLES, X11, X11_NUMBERED } from './tmuxdata';
import type { CommandSummary, Confidence, Explanation, RiskTag, SyntaxKind, SyntaxNode } from './types';

type Shell = (text: string, env: 'bash') => Explanation;
/** `programs` are the shell commands that tmux starts. */
type Found = Out & { risks: RiskTag[]; programs: CommandSummary[] };
type Node = SyntaxNode | undefined;
const rows = (s: string) => s.trim().split('\n').map(l => l.replace(/~~/g, '`').split('|'));

export interface Setting { name: string; type: string; list: boolean; scope: string; choices: string[]; limits: string; initial: string; unit: string; since: string; text: string }
export const SETTINGS = new Map<string, Setting>(rows(OPTIONS).map(([name, t, scope, c, initial, unit, since, ...text]) => [name, { name, type: t[0], list: t.endsWith('A'), scope, choices: t[0] === 'C' ? c.split(' ') : [], limits: t[0] === 'N' ? c : '', initial, unit, since, text: text.join('|') }]));
const HOOK = new Map(rows(HOOKS).map(([name, since, text]) => [name, `Runs each time ${text}.${since ? ` Since tmux ${since}.` : ''}`]));
for (const n of AFTER.split(' ')) HOOK.set(`after-${n}`, `Runs after each \`${n}\`.`);
const VARS = new Map(rows(VARIABLES).map(([name, since, text]) => [name, (text[0] === '?' ? `1 if ${text.slice(1)}, else 0.` : text) + (since ? ` Since tmux ${since}.` : '')]));
const COPIES = new Map<string, string>();
for (const [name, ends, since, text] of rows(COPY)) {
  const more = since ? ` Since tmux ${since}.` : '';
  COPIES.set(name, text + more);
  for (const e of ends ? ends.split(' ') : []) COPIES.set(`${name}-${e === 'c' ? 'and-cancel' : 'no-clear'}`, `${text}${e === 'c' ? (/^(cursor|halfpage|page|scroll)-down$/.test(name) ? ' Leaves copy mode at the end of the history.' : ' Then leaves copy mode.') : ' The selection stays.'}${more}`);
}
/** Commands of copy mode that take text or a program. */
const COPY_ARG = /^(goto-line|jump-(to-)?(back|for)ward|search-(back|for)ward(-text|-incremental)?|selection-mode)$/, COPY_PIPE = /^(copy-)?pipe/;

const SPEC = CORE.find(c => c.name === 'tmux')!;
export const COMMANDS = SPEC.subcommands!;
const NAMES = Object.keys(COMMANDS).sort(), ALIAS = new Map(NAMES.flatMap(n => (COMMANDS[n].aliases ?? []).map(a => [a, n] as const)));
/** Aliases that the setting `command-alias` holds from the start. */
const BUILT_IN: Record<string, [string, string[]]> = { 'split-pane': ['split-window', []], splitp: ['split-window', []], 'server-info': ['show-messages', ['-JT']], info: ['show-messages', ['-JT']], 'choose-window': ['choose-tree', ['-w']], 'choose-session': ['choose-tree', ['-s']] };

/** Finds a command the way tmux does: alias, full name, or a start that fits only one name. */
export function findCommand(name: string): { name?: string; ambiguous?: string[] } {
  if (Object.hasOwn(BUILT_IN, name)) return { name: BUILT_IN[name][0] };
  if (ALIAS.has(name)) return { name: ALIAS.get(name) };
  if (Object.hasOwn(COMMANDS, name)) return { name };
  const fits = name ? NAMES.filter(n => n.startsWith(name)) : [];
  return fits.length === 1 ? { name: fits[0] } : fits.length ? { ambiguous: fits } : {};
}

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let k = 1; k <= b.length; k++) next.push(Math.min(row[k] + 1, next[k - 1] + 1, row[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}
export function near(name: string, list: Iterable<string>): string {
  let best = '', d = name.length < 5 ? 2 : 3;
  if (name.length < 40) for (const x of list) { const n = distance(name, x); if (n < d) { d = n; best = x; } }
  return best ? ` Did you mean ${code(best)}?` : '';
}

/* ---- Reading ---- */

/** A word of a command, or a block in braces. */
export interface Arg { start: number; end: number; value: string; /** Place of the text without quotes, if nothing in it is changed. */ inner?: number; quoted?: boolean; block?: Item[] }
type Mark = { kind: 'comment' | 'separator' | 'set' | 'hidden' | 'bad'; start: number; end: number };
type Item = { kind: 'command'; args: Arg[] } | Mark | { kind: 'if'; word: string; start: number; end: number; test?: [number, number] };

class Reader {
  i = 0;
  readonly out: Out = { nodes: [], diagnostics: [] };
  constructor(readonly src: string) {}
  error(message: string, start: number, end: number) { this.out.diagnostics.push({ severity: 'error', message, start, end }); }

  /** Reads commands up to the end, or up to the `}` of a block. */
  items(depth: number, open = -1): Item[] {
    const s = this.src, list: Item[] = [];
    let args: Arg[] = [];
    const finish = () => { if (args.length) list.push({ kind: 'command', args }); args = []; };
    while (this.i < s.length) {
      const c = s[this.i], at = this.i;
      if (c === ' ' || c === '\t' || c === '\r') { this.i++; continue; }
      if (c === '\n') { finish(); this.i++; continue; }
      if (c === '\\' && /^\\\r?\n/.test(s.slice(at, at + 3))) { this.i = s.indexOf('\n', at) + 1; continue; }
      if (c === ';') { finish(); this.i++; list.push({ kind: 'separator', start: at, end: at + 1 }); continue; }
      if (c === '#') { finish(); const e = s.indexOf('\n', at); this.i = e < 0 ? s.length : e; list.push({ kind: 'comment', start: at, end: this.i }); continue; }
      if (c === '}') {
        finish();
        this.i++;
        if (open >= 0) return list;
        this.error('This `}` closes nothing. A bracket that is meant as text or key needs quotes.', at, at + 1);
        list.push({ kind: 'bad', start: at, end: at + 1 });
        continue;
      }
      if (c === '{') {
        this.i++;
        if (depth >= MAX_DEPTH) { this.i = s.length; args.push({ start: at, end: s.length, value: s.slice(at) }); continue; }
        const block = this.items(depth + 1, at);
        args.push({ start: at, end: this.i, value: s.slice(at, this.i), block });
        continue;
      }
      if (c === '%') {
        const word = /^%[^\s;{}]*/.exec(s.slice(at, at + 200))![0];
        if (!/^%[%\d]*$/.test(word)) {
          finish();
          this.i = at + word.length;
          if (word === '%hidden') { list.push({ kind: 'hidden', start: at, end: this.i }); continue; }
          if (!/^%(if|elif|else|endif)$/.test(word)) { this.error(`${code(word)} is not a directive. There are ${code('%if')}, ${code('%elif')}, ${code('%else')}, ${code('%endif')} and ${code('%hidden')}.`, at, this.i); list.push({ kind: 'bad', start: at, end: this.i }); continue; }
          let test: [number, number] | undefined;
          if (word === '%if' || word === '%elif') {
            while (/[ \t]/.test(s[this.i] ?? '')) this.i++;
            const from = this.i;
            if (s.startsWith('#{', from)) { const e = formatEnd(s, from); this.i = e < 0 ? s.length : e; } else this.word();
            if (this.i > from) test = [from, this.i]; else this.error(`${code(word)} needs a condition, for example ${code('%if "#{==:#{host},laptop}"')}.`, at, this.i);
          }
          list.push({ kind: 'if', word, start: at, end: at + word.length, test });
          continue;
        }
      }
      const w = this.word();
      if (!args.length && /^[A-Za-z_]\w*=/.test(s.slice(at, w.end))) { list.push({ kind: 'set', start: at, end: w.end }); continue; }
      args.push(w);
    }
    finish();
    if (open >= 0) this.error('This `{` is not closed.', open, open + 1);
    return list;
  }

  /** Reads one word with its quotes and escapes. */
  word(): Arg {
    const s = this.src, start = this.i, parts: string[] = [];
    let quote = '', from = -1, changed = false, quotes = 0;
    while (this.i < s.length) {
      const c = s[this.i];
      if (!quote && /[ \t\n;}]/.test(c) || !quote && c === '\r' && s[this.i + 1] === '\n') break;
      if (c === '\\' && quote !== "'") {
        const n = s[this.i + 1] ?? '', o = /^[0-7]{3}/.exec(s.slice(this.i + 1, this.i + 4)), u = n === 'u' ? /^u[\da-f]{4}/i.exec(s.slice(this.i + 1, this.i + 6)) : n === 'U' ? /^U[\da-f]{8}/i.exec(s.slice(this.i + 1, this.i + 10)) : null;
        const len = o ? 4 : u ? u[0].length + 1 : n === '\r' ? 3 : 2;
        if (/\d/.test(n) && (!o || n > '3')) this.error('After `\\`, tmux expects three digits from 000 to 377. Write `\\\\` for a backslash.', this.i, this.i + 2);
        else if (/[uU]/.test(n) && !u) this.error(`${code(`\\${n}`)} needs ${n === 'u' ? 4 : 8} hexadecimal digits.`, this.i, this.i + 2);
        parts.push(o ? String.fromCharCode(parseInt(o[0], 8)) : u ? (n => (n <= 0x10ffff ? String.fromCodePoint(n) : ''))(parseInt(u[0].slice(1), 16)) : n === '\n' || n === '\r' ? '' : ({ a: '\x07', b: '\b', e: '\x1b', f: '\f', s: ' ', v: '\v', r: '\r', n: '\n', t: '\t' } as Record<string, string>)[n] ?? n);
        this.i = Math.min(s.length, this.i + len); changed = true;
        continue;
      }
      if ((c === '"' || c === "'") && (!quote || quote === c)) {
        if (!quote) { quote = c; quotes++; if (this.i === start) from = this.i + 1; else changed = true; }
        else { quote = ''; if (/[^ \t\r\n;}]/.test(s[this.i + 1] ?? ' ')) changed = true; }
        this.i++;
        continue;
      }
      parts.push(c);
      this.i++;
    }
    if (quote) this.error(`This ${quote === '"' ? 'double' : 'single'} quote is not closed.`, start, Math.min(s.length, start + 40));
    return { start, end: this.i, value: parts.join(''), inner: changed || quote ? undefined : from >= 0 ? from : start, quoted: quotes > 0 };
  }
}

/** Index after the `}` that closes the `#{` at i, or -1. */
function formatEnd(s: string, i: number): number {
  let depth = 0;
  for (let k = i; k < s.length; k++) {
    if (s[k] === '#' && s[k + 1] === '{') { depth++; k++; } else if (s[k] === '#' && /[,#{}:]/.test(s[k + 1] ?? '')) k++;
    else if (s[k] === '}' && --depth === 0) return k + 1;
  }
  return -1;
}

/* ---- Keys ---- */

const KEY_NAMES: Record<string, string> = {
  none: 'no key', any: 'any key that has no command', ic: 'Insert', insert: 'Insert', dc: 'Delete', delete: 'Delete', home: 'Home', end: 'End', npage: 'Page Down', pagedown: 'Page Down', pgdn: 'Page Down', ppage: 'Page Up', pageup: 'Page Up', pgup: 'Page Up',
  btab: 'Shift+Tab', space: 'Space', bspace: 'Backspace', tab: 'Tab', enter: 'Enter', escape: 'Escape', up: 'Up', down: 'Down', left: 'Left', right: 'Right', kpenter: 'Enter on the number pad',
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`f${i + 1}`, `F${i + 1}`])), ...Object.fromEntries([...'/*-+.0123456789'].map(k => [`kp${k}`, `${k} on the number pad`])),
};
const MOUSE = /^(MouseDown|MouseUp|MouseDragEnd|MouseDrag|SecondClick|DoubleClick|TripleClick)(\d+)(Pane|Border|StatusLeft|StatusRight|StatusDefault|Status|ScrollbarSlider|ScrollbarUp|ScrollbarDown|Empty|Control\d)$|^(WheelUp|WheelDown)(Pane|Border|StatusLeft|StatusRight|StatusDefault|Status|ScrollbarSlider|ScrollbarUp|ScrollbarDown|Empty|Control\d)$/i;
const EVENT: Record<string, string> = { mousedown: 'Pressing', mouseup: 'Releasing', mousedrag: 'Dragging with', mousedragend: 'End of dragging with', secondclick: 'Second click with', doubleclick: 'Double click with', tripleclick: 'Triple click with' };
const PLACE: Record<string, string> = { pane: 'in a pane', border: 'on a border', status: 'on a window in the status line', statusleft: 'on the left of the status line', statusright: 'on the right of the status line', statusdefault: 'on a free place in the status line', scrollbarslider: 'on the slider of a scrollbar', scrollbarup: 'above the slider of a scrollbar', scrollbardown: 'below the slider of a scrollbar', empty: 'on an empty place of the window' };
const MODS: Record<string, string> = { C: 'Ctrl', M: 'Alt', S: 'Shift' };

/** Name of a key for people, or nothing if tmux does not know it. `C-b` is Ctrl+b. */
export function keyName(key: string): string | undefined {
  if (/^0x[\da-f]+$/i.test(key)) return `the character ${key}`;
  let rest = key, mods: string[] = [];
  if (/^\^[^]/.test(rest)) { mods.push('Ctrl'); rest = rest.slice(1); if (rest.length === 1) return `Ctrl+${rest.toLowerCase()}`; }
  while (rest[1] === '-' && rest.length > 1) { const m = MODS[rest[0].toUpperCase()]; if (!m) return undefined; mods.push(m); rest = rest.slice(2); }
  if (!rest) return undefined;
  mods = [...new Set(mods)];
  const mouse = MOUSE.exec(rest);
  let name: string | undefined;
  if ([...rest].length === 1 && rest >= ' ') name = rest;
  else if (mouse) {
    const place = (mouse[3] ?? mouse[5]).toLowerCase(), where = PLACE[place] ?? `on the control ${place.slice(7)} of a border`;
    name = mouse[4] ? `Mouse wheel ${mouse[4].slice(5).toLowerCase()} ${where}` : `${EVENT[mouse[1].toLowerCase()]} the ${{ 1: 'left', 2: 'middle', 3: 'right' }[mouse[2]] ?? `${mouse[2]}th`} mouse button ${where}`;
  } else name = /^user\d+$/i.test(rest) ? `sequence ${rest.slice(4)} of \`user-keys\`` : Object.hasOwn(KEY_NAMES, rest.toLowerCase()) ? KEY_NAMES[rest.toLowerCase()] : undefined;
  return name && [...mods, name].join('+');
}
/** One spelling for each key, to compare keys. */
export function sameKey(key: string): string {
  const n = keyName(key)?.split('+') ?? [key];
  const last = key.endsWith('+') ? '+' : n[n.length - 1], mods = n.filter(x => /^(Ctrl|Alt|Shift)$/.test(x)).sort();
  return [...mods, mods.includes('Ctrl') && last.length === 1 ? last.toLowerCase() : last].join('+');
}

/* ---- Targets ---- */

const WINDOW_TOKENS: Record<string, string> = { '{start}': 'the first window', '^': 'the first window', '{end}': 'the last window in the list', $: 'the last window in the list', '{last}': 'the window used before', '!': 'the window used before', '{next}': 'the next window', '+': 'the next window', '{previous}': 'the previous window', '-': 'the previous window', '{current}': 'the current window', '@': 'the current window' };
const PANE_TOKENS: Record<string, string> = {
  '{last}': 'the pane used before', '!': 'the pane used before', '{next}': 'the next pane', '+': 'the next pane', '{previous}': 'the previous pane', '-': 'the previous pane', '{active}': 'the active pane', '@': 'the active pane', '{top}': 'the top pane', '{bottom}': 'the bottom pane', '{left}': 'the leftmost pane', '{right}': 'the rightmost pane',
  '{top-left}': 'the pane at the top left', '{top-right}': 'the pane at the top right', '{bottom-left}': 'the pane at the bottom left', '{bottom-right}': 'the pane at the bottom right', '{up-of}': 'the pane above the active one', '{down-of}': 'the pane below the active one', '{left-of}': 'the pane left of the active one', '{right-of}': 'the pane right of the active one',
};
for (const k of ['top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right']) PANE_TOKENS[k] = PANE_TOKENS[`{${k}}`];

/** Meaning of a target such as `work:2.1`, or nothing if a part is made by the shell or by a format. */
export function targetText(value: string, kind: 'session' | 'window' | 'pane'): string | undefined {
  if (/#[{(]|%%|%[1-9]\b.*'|\$\{?[A-Za-z_(]|`/.test(value) || !value) return undefined;
  if (value === '=' || value === '{mouse}') return 'the place under the mouse';
  if (value === '~' || value === '{marked}') return 'the marked pane';
  const session = (s: string) => (/^\$\d+$/.test(s) ? `the session with the ID ${code(s)}` : s[0] === '=' ? `the session with exactly the name ${code(s.slice(1))}` : `the session ${code(s)}`);
  const window = (s: string) => {
    if (Object.hasOwn(WINDOW_TOKENS, s)) return WINDOW_TOKENS[s];
    const rel = /^([+-])(\d+)$/.exec(s);
    return rel ? `the window ${rel[2]} places ${rel[1] === '+' ? 'after' : 'before'} the current one` : /^@\d+$/.test(s) ? `the window with the ID ${code(s)}` : /^\d+$/.test(s) ? `window ${s}` : s[0] === '=' ? `the window ${code(s.slice(1))}, with exactly this name` : `the window ${code(s)}`;
  };
  const pane = (s: string) => {
    if (Object.hasOwn(PANE_TOKENS, s)) return PANE_TOKENS[s];
    const rel = /^([+-])(\d+)$/.exec(s);
    return rel ? `the pane ${rel[2]} places ${rel[1] === '+' ? 'after' : 'before'} the active one` : /^%\d+$/.test(s) ? `the pane with the ID ${code(s)}` : /^\d+$/.test(s) ? `pane ${s}` : undefined;
  };
  if (/^%\d+$/.test(value)) return pane(value);
  if (/^@\d+$/.test(value)) return window(value);
  const colon = value.indexOf(':');
  if (colon < 0) {
    const dot = value.indexOf('.');
    if (dot < 0 && (kind === 'session' || /^\$\d+$/.test(value))) return session(value);
    if (dot < 0 && kind === 'window') return window(value);
    if (dot >= 0) { const p = pane(value.slice(dot + 1)); return p && (dot ? `${p} of ${window(value.slice(0, dot))}` : `${p} of the current window`); }
    return pane(value) ?? `the active pane of the session or window ${code(value)}`;
  }
  const s = value.slice(0, colon), rest = value.slice(colon + 1), dot = rest.indexOf('.'), w = dot < 0 ? rest : rest.slice(0, dot), p = dot < 0 ? '' : rest.slice(dot + 1);
  const where = s ? ` of ${session(s)}` : ' of the current session';
  const one = w ? `${window(w)}${where}` : s ? session(s) : 'the current session';
  if (!p) return one;
  const q = pane(p);
  return q && `${q} of ${one}`;
}

/* ---- Colors and styles ---- */

const NUMBERED = new Set(X11_NUMBERED.split(' ')), NAMED = new Set([...NUMBERED, ...X11.split(' '), 'gray', 'grey']);
const COLORS = 'black red green yellow blue magenta cyan white'.split(' ');
/** Meaning of a color, or nothing if tmux does not know it. */
export function colorText(value: string): string | undefined {
  const v = value.toLowerCase();
  if (/^#[\da-f]{6}$/.test(v)) return `the color ${code(value)}`;
  const n = /^colou?r(\d{1,3})$/.exec(v);
  if (n) return +n[1] < 256 ? `color ${n[1]} of the 256 colors` : undefined;
  if (v === 'default') return 'the normal color';
  if (v === 'terminal') return 'the color of the terminal';
  if (/^theme(black|white|lightgrey|darkgrey|green|yellow|red|blue|cyan|magenta)$/.test(v)) return `${{ lightgrey: 'light grey', darkgrey: 'dark grey' }[v.slice(5)] ?? v.slice(5)} of the theme`;
  if (/^(\d|9[0-7])$/.test(v)) return +v < 8 ? COLORS[+v] : +v >= 90 ? `bright ${COLORS[+v - 90]}` : undefined;
  if (COLORS.includes(v)) return v;
  if (v.startsWith('bright') && COLORS.includes(v.slice(6))) return `bright ${v.slice(6)}`;
  const gray = /^gr[ae]y(\d{1,3})$/.exec(v), x = v.replace(/ /g, '_');
  return gray ? (+gray[1] < 101 ? `a gray of X11, ${gray[1]} percent bright` : undefined) : NAMED.has(x) || /[1-4]$/.test(x) && NUMBERED.has(x.slice(0, -1)) ? `the color ${code(value)} of X11` : undefined;
}
const ATTRIBUTES: Record<string, string> = { acs: 'line characters', bright: 'bold text', bold: 'bold text', dim: 'dim text', underscore: 'underline', blink: 'blinking text', reverse: 'text and background color swapped', hidden: 'hidden text', italics: 'italic text', strikethrough: 'crossed out text', 'double-underscore': 'double underline', 'curly-underscore': 'wavy underline', 'dotted-underscore': 'dotted underline', 'dashed-underscore': 'dashed underline', overline: 'line above the text' };
const STYLE_WORDS: Record<string, string> = { default: 'back to the normal style', ignore: 'ignores the style', noignore: 'no longer ignores the style', 'push-default': 'this style is the new normal style', 'pop-default': 'the normal style is as before', 'set-default': 'this is the normal style', nolist: 'end of the window list', norange: 'end of the part for the mouse', noalign: 'no alignment', none: 'no attributes', nolink: 'end of the link', noattr: 'keeps other attributes out' };

/** Meaning of one part of a style such as `fg=red`. */
function stylePart(p: string): string | undefined {
  const v = p.toLowerCase(), eq = v.indexOf('='), key = v.slice(0, eq), rest = p.slice(eq + 1), low = rest.toLowerCase();
  if (eq < 0) {
    if (Object.hasOwn(STYLE_WORDS, v)) return STYLE_WORDS[v];
    const no = v.startsWith('no') && !Object.hasOwn(ATTRIBUTES, v), names = (no ? v.slice(2) : v).split('|');
    return names.every(n => Object.hasOwn(ATTRIBUTES, n)) ? `${no ? 'no ' : ''}${names.map(n => ATTRIBUTES[n]).join(', ')}` : undefined;
  }
  if (key === 'fg' || key === 'bg' || key === 'us' || key === 'fill') { const c = colorText(rest); return c && `${{ fg: 'text', bg: 'background', us: 'underline', fill: 'rest of the line' }[key]} in ${c}`; }
  if (key === 'align') return ({ left: 'aligned left', centre: 'centered', right: 'aligned right', 'absolute-centre': 'in the middle of the whole line' } as Record<string, string>)[low];
  if (key === 'list') return ({ on: 'the window list starts', focus: 'this entry of the list stays visible', 'left-marker': 'sign for more entries on the left', 'right-marker': 'sign for more entries on the right' } as Record<string, string>)[low];
  if (key === 'range') return /^(left|right|(window|session|pane|user|control)\|.+)$/.test(low) ? `part for the mouse: ${code(low)}` : undefined;
  if (key === 'width') return /^\d+%?$/.test(low) ? `width ${low}` : undefined;
  if (key === 'pad') return /^\d+$/.test(low) ? `space of ${low} at the sides` : undefined;
  if (key === 'dim') return /^\d+%?$/.test(low) ? `dimmed by ${low.replace('%', '')} percent` : undefined;
  return key === 'link' ? (rest ? 'a link starts' : 'end of the link') : undefined;
}
const upper = (s: string) => s.replace(/^[a-z]/, c => c.toUpperCase());

/* ---- Formats ---- */

const SHORT: Record<string, string> = { D: 'pane_id', F: 'window_flags', H: 'host', I: 'window_index', P: 'pane_index', S: 'session_name', T: 'pane_title', W: 'window_name', h: 'host_short' };
const TIME: Record<string, string> = { a: 'short weekday', A: 'weekday', b: 'short month', B: 'month', c: 'date and time', C: 'century', d: 'day of the month', D: 'date as month/day/year', e: 'day of the month', F: 'date as year-month-day', H: 'hour (00-23)', I: 'hour (01-12)', j: 'day of the year', k: 'hour (0-23)', l: 'hour (1-12)', m: 'month as number', M: 'minute', p: 'AM or PM', P: 'am or pm', r: 'time with AM or PM', R: 'hour and minute', s: 'seconds since 1970', S: 'second', T: 'time with seconds', u: 'weekday as number', U: 'week number', V: 'week number', w: 'weekday as number', W: 'week number', x: 'date', X: 'time', y: 'year without century', Y: 'year', z: 'time zone as number', Z: 'time zone', G: 'year of the week', g: 'year of the week without century', h: 'short month', n: 'line break', t: 'tab' };
const COMPARE: Record<string, string> = { '==': 'equal', '!=': 'not equal', '<': 'first text before the second', '>': 'first text after the second', '<=': 'first text before or equal to the second', '>=': 'first text after or equal to the second', '||': 'at least one is true', '&&': 'all are true' };
const MATH: Record<string, string> = { '+': 'sum', '-': 'difference', '*': 'product', '/': 'quotient', m: 'rest of the division', '%': 'rest of the division', '%%': 'rest of the division', '==': 'equal numbers', '!=': 'different numbers', '<': 'first number smaller', '>': 'first number greater', '<=': 'first number smaller or equal', '>=': 'first number greater or equal' };
const LOOPS: Record<string, string> = { S: 'session', W: 'window', P: 'pane', L: 'client', O: 'setting', V: 'environment variable' };

/** Meaning of the part before the colon in `#{…:…}`. */
function modifier(m: string): string | undefined {
  if (Object.hasOwn(COMPARE, m)) return `Compares two values: 1 if ${COMPARE[m]}, else 0.`;
  if (m === '!') return 'Not: 1 if the value is false.';
  if (m === '!!') return '1 if the value is true, else 0.';
  if (m[0] === 'e' && m.length > 1) { const x = /^e(\W)(.*?)(?:\1(f?)(?:\1(\d+))?)?$/.exec(m); return x && Object.hasOwn(MATH, x[2]) ? `Calculates with two numbers: ${MATH[x[2]]}${x[3] ? `, with ${x[4] ? `${x[4]} decimal places` : 'decimal places'}` : ''}.` : undefined; }
  const limit = /^=(?:(\W)(-?\d+)\1(.*)|(-?\d+))$/.exec(m);
  if (limit) { const n = limit[2] ?? limit[4]; return `Keeps at most the ${n[0] === '-' ? 'last' : 'first'} ${n.replace('-', '')} characters${limit[3] ? `, and adds ${code(limit[3].replace(/\W$/, x => (x === limit[1] ? '' : x)))} if text is cut` : ''}.`; }
  const pad = /^p(-?\d+)$/.exec(m);
  if (pad) return `Adds spaces on the ${pad[1][0] === '-' ? 'right' : 'left'} up to ${pad[1].replace('-', '')} characters.`;
  const sub = /^s(\W)/.exec(m);
  if (sub) { const p = m.slice(2).split(sub[1]); return p.length >= 2 ? `Replaces ${code(p[0])} by ${p[1] ? code(p[1]) : 'nothing'}${p[2]?.includes('i') ? ', without looking at capital letters' : ''}. The first part is a regular expression.` : undefined; }
  const [name, flags = ''] = [m[0], m.slice(1).replace(/^\W/, '')];
  if (m.length > 1 && !/^\W/.test(m[1])) return undefined;
  if (name in LOOPS) return `Repeats the text for each ${LOOPS[name]}${/r/.test(flags) && 'SWPL'.includes(name) ? ', in reverse order' : ''}.${'SWPL'.includes(name) ? ' A second text after a comma is for the current one.' : ''}`;
  switch (name) {
    case 't': return `Shows a time as text${flags[0] === 'f' ? `, in the form ${code(flags.slice(2))}` : flags.includes('p') ? ', short for old times' : flags.includes('r') ? ', as time since then' : flags.includes('d') ? ', as seconds since then' : ''}.`;
    case 'm': return `Checks if the second value fits the ${flags.includes('r') ? 'regular expression' : flags.includes('z') || flags.includes('p') ? 'search text, also with gaps' : 'pattern'}${flags.includes('i') ? ', without looking at capital letters' : ''}. 1 if yes.`;
    case 'C': return 'Searches the text in the pane. The result is the line number, or 0.';
    case 'b': return 'Only the last part of the path.';
    case 'd': return 'The path without its last part.';
    case 'q': return flags.includes('h') ? 'Writes `#` as `##`.' : 'Puts signs before special characters, so a shell takes them as text.';
    case 'E': return 'Reads the value itself as a format.';
    case 'T': return 'Reads the value itself as a format, with times such as `%H:%M`.';
    case 'l': return 'Takes the text as it is.';
    case 'n': return 'Length of the text.';
    case 'w': return 'Width of the text on the screen.';
    case 'a': return 'Character with this number.';
    case 'c': return 'Color as a hexadecimal number.';
    case 'R': return 'Repeats the first text. The second value is the number.';
    case 'N': return `Checks if a ${flags.includes('s') ? 'session' : 'window'} with this name exists.`;
    case 'I': return 'Asks what the terminal can do.';
    case 'A': return 'Shows the texts one after the other, as an animation.';
  }
  return undefined;
}

/* ---- Explaining ---- */

/** Settings that tmux does not have any more. */
const REMOVED: Record<string, string> = {
  'mode-mouse': 'mouse', 'mouse-select-pane': 'mouse', 'mouse-select-window': 'mouse', 'mouse-resize-pane': 'mouse', 'mouse-utf8': '', utf8: '', 'status-utf8': '',
};
function removed(name: string): string | undefined {
  if (Object.hasOwn(REMOVED, name)) return REMOVED[name] ? `Tmux 2.1 removed ${code(name)}. Write ${code('set -g mouse on')}.` : `Tmux 2.2 removed ${code(name)}. It finds out by itself if the terminal can show UTF-8, so delete this line.`;
  const old = /^(status|status-left|status-right|message|message-command|mode|pane-border|pane-active-border|window-status(?:-current|-last|-bell|-activity)?)-(fg|bg|attr)$/.exec(name);
  if (!old || SETTINGS.has(name)) return undefined;
  return `Tmux 2.9 removed ${code(name)}. Write ${code(`${old[1]}-style ${old[2] === 'attr' ? 'bold' : `${old[2]}=…`}`)}.`;
}
const SCOPE_TEXT: Record<string, string> = { s: 'the server', e: 'sessions', w: 'windows', p: 'panes' };
const LAYOUTS: Record<string, string> = {
  'even-horizontal': 'All panes side by side, with the same width.', 'even-vertical': 'All panes one above the other, with the same height.', 'main-horizontal': 'A large pane at the top, the others side by side below it.', 'main-horizontal-mirrored': 'A large pane at the bottom, the others side by side above it.',
  'main-vertical': 'A large pane on the left, the others one above the other on the right.', 'main-vertical-mirrored': 'A large pane on the right, the others one above the other on the left.', tiled: 'All panes in rows and columns, as even as possible.',
};
const FLAG_SETS = new Set(['set-option', 'set-window-option', 'set-hook', 'show-options', 'show-window-options', 'show-hooks']);
/** Commands in which the text after the key or question is a command of tmux: from which argument on. */
const COMMAND_AT: Record<string, number> = { 'bind-key': 1, 'confirm-before': 0, 'command-prompt': 0, 'display-panes': 0, 'choose-tree': 0, 'choose-client': 0, 'choose-buffer': 0, 'switch-mode': 0, 'set-hook': 1 };
const SHELL_COMMANDS = new Set(['new-session', 'new-window', 'split-window', 'new-pane', 'display-popup', 'respawn-pane', 'respawn-window', 'pipe-pane', 'run-shell']);
const TPM = /(?:^|\/)tpm\/tpm$/;

class Tmux {
  readonly b: Builder;
  readonly risks = new Set<RiskTag>();
  readonly programs: CommandSummary[] = [];
  private started(r: Explanation, base: number) { for (const c of r.commands) if ((!c.known || !this.file) && !/[\uE000-\uF8FF]/.test(c.program)) this.programs.push({ ...c, start: c.start + base, end: c.end + base }); }
  depth = 0;
  /** Keys with a command, to find keys that are set twice. */
  readonly keys = new Map<string, { start: number; end: number }>();
  /** Commands that the file defines with `command-alias`. */
  readonly aliases = new Map<string, string>();
  prefix?: { value: string; start: number; end: number; name: string };
  sendsPrefix = false;
  constructor(readonly src: string, readonly shell: Shell | undefined, readonly file: boolean) { this.b = new Builder(src); }

  add(kind: SyntaxKind, start: number, end: number, text: string, parent?: Node, confidence: Confidence = 'verified'): Node { const n = this.b.add(kind, start, end, text, parent, confidence); if (n) n.command = 'tmux'; return n; }
  warn(message: string, a: { start: number; end: number }) { this.b.warn(message, a.start, a.end); }
  error(message: string, a: { start: number; end: number }) { this.b.error(message, a.start, a.end); }

  items(list: Item[], parent?: Node, top = false) {
    const ifs: { start: number; end: number }[] = [];
    list.forEach(x => {
      if (x.kind === 'command') { this.command(x.args, parent, top && !ifs.length); return; }
      if (x.kind === 'comment') { this.add('comment', x.start, x.end, 'Comment: ignored by tmux.', parent); return; }
      if (x.kind === 'separator') { this.add('operator', x.start, x.end, 'Separates two commands. If the first one fails, the second one does not run.', parent); return; }
      if (x.kind === 'hidden') { this.add('keyword', x.start, x.end, 'Hides the variable from programs in the panes. It can be used only in formats.', parent); return; }
      if (x.kind === 'set') { const eq = this.src.indexOf('=', x.start); const n = this.add('assignment', x.start, x.end, `Sets the variable ${code(this.src.slice(x.start, eq))} in the global environment. Later lines can use it as ${code(`$${this.src.slice(x.start, eq)}`)}.`, parent); if (n) this.vars(eq + 1, x.end, n); return; }
      if (x.kind !== 'if') { this.add('unknown', x.start, x.end, 'Not part of the language of tmux here.', parent, 'unknown'); return; }
      const w = x.word;
      if (w === '%if') ifs.push(x);
      else if (!ifs.length) this.error(`${code(w)} has no ${code('%if')} before it.`, x);
      if (w === '%endif') ifs.pop();
      this.add('keyword', x.start, x.end, { '%if': 'The following lines count only if this condition is true. It is checked while the file is read.', '%elif': 'Another condition, if all before it were false.', '%else': 'These lines count if no condition was true.', '%endif': 'End of the condition.' }[w] ?? '', parent);
      if (x.test) { const n = this.add('string', x.test[0], x.test[1], 'Condition. True if it is not empty and not 0.', parent); if (n) this.format(x.test[0], x.test[1], n); }
    });
    for (const x of ifs) this.error(`This ${code('%if')} has no ${code('%endif')}.`, x);
  }

  /** `$NAME` and `~` in a value. */
  vars(from: number, to: number, parent: Node) {
    const text = this.src.slice(from, to);
    for (const m of text.matchAll(/(?<!\\)\$(\{\w+\}|[A-Za-z_]\w*)/g)) this.add('variable', from + m.index, from + m.index + m[0].length, `Value of the environment variable ${code(m[1].replace(/[{}]/g, ''))}. The file is read with it once.`, parent);
  }

  /** Splits words at `;`, as tmux does with words from a shell or with the command of a key. */
  sequence(args: Arg[], parent?: Node, top = false) {
    let part: Arg[] = [];
    for (const a of args) {
      if (a.block || !a.value.endsWith(';') || a.value.endsWith('\\;')) { part.push(a); continue; }
      const cut = a.end - (/;["']$/.test(this.src.slice(a.start, a.end)) ? 2 : /\\;$/.test(this.src.slice(a.start, a.end)) ? 2 : 1);
      if (a.value.length > 1) part.push({ ...a, end: cut, value: a.value.slice(0, -1) });
      if (part.length) this.command(part, parent, top);
      part = [];
      this.add('operator', a.value.length > 1 ? cut : a.start, a.end, 'Separates two commands of tmux. The backslash or the quotes keep the shell, or the line of the file, from ending here.', parent);
    }
    if (part.length) this.command(part, parent, top);
  }

  command(args: Arg[], parent?: Node, top = false) {
    const first = args[0], name = first.value;
    if (first.block) { const n = this.add('scriptblock', first.start, first.end, 'Commands in braces.', parent); this.nested(first, n); return; }
    if (/^%%$|^%\d$/.test(name)) { this.add('placeholder', first.start, first.end, 'The answer is filled in here and used as a command.', parent); for (const a of args.slice(1)) this.add('argument', a.start, a.end, 'Argument of that command.', parent, 'structural'); return; }
    const found = findCommand(name), full = found.name, own = this.aliases.get(name);
    if (own) {
      this.add('subcommand', first.start, first.end, `Alias from ${code('command-alias')} in this file: ${code(own)}. ${summary(own)}`, parent);
      args.slice(1).forEach(a => (a.block ? this.nested(a, this.add('scriptblock', a.start, a.end, 'Commands in braces.', parent)) : void this.add('argument', a.start, a.end, 'Goes to the command of the alias.', parent, 'structural')));
      return;
    }
    if (!full) {
      this.add('unknown', first.start, first.end, 'No command of tmux 3.8. It can be an alias from `command-alias`.', parent, 'unknown');
      for (const a of args.slice(1)) this.add('argument', a.start, a.end, 'Not explained, because the command is not known.', parent, 'unknown');
      this.error(found.ambiguous ? `${code(name)} fits several commands: ${found.ambiguous.slice(0, 6).map(code).join(', ')}.` : COPIES.has(name) ? `${code(name)} is a command of copy mode. Since tmux 2.4, write ${code(`send-keys -X ${name}`)}.` : /\s/.test(name) ? 'Tmux takes this whole text as the name of one command. Write it without quotes.' : `Tmux has no command ${code(name)}.${near(name, [...NAMES, ...ALIAS.keys()])}`, first);
      return;
    }
    const spec = COMMANDS[full], n = this.add('subcommand', first.start, first.end, `${name === full ? '' : `Short for ${code(Object.hasOwn(BUILT_IN, name) ? [BUILT_IN[name][0], ...BUILT_IN[name][1]].join(' ') : full)}. `}${spec.description}`, parent);
    if (n) { n.role = `tmux ${full}`; n.docUrl = SPEC.docs; }
    spec.risks?.forEach(r => this.risks.add(r));
    const { used, rest } = this.flags(full, spec, args.slice(1), parent);
    this.arguments(full, spec, first, used, rest, parent, top);
  }

  flags(full: string, spec: SubSpec, args: Arg[], parent: Node) {
    const used = new Map<string, Arg | undefined>(), options = new Map((spec.options ?? []).map(o => [o.flags[0][1], o]));
    let i = 0;
    for (; i < args.length; i++) {
      const a = args[i];
      if (a.block || a.value[0] !== '-' || a.value === '-') break;
      if (a.value === '--') { this.add('operator', a.start, a.end, 'End of the options.', parent); i++; break; }
      const letters = a.value.slice(1), raw = this.src.slice(a.start, a.end), plain = raw === a.value;
      const parts: { o: OptionSpec; at: number; value?: Arg }[] = [];
      let bad = '', valueArg: Arg | undefined, valueOption: OptionSpec | undefined;
      for (let k = 0; k < letters.length; k++) {
        const o = options.get(letters[k]);
        if (!o) { bad = letters[k]; break; }
        if (!o.arg) { parts.push({ o, at: k }); used.set(letters[k], used.get(letters[k])); continue; }
        parts.push({ o, at: k });
        const tail = letters.slice(k + 1), next = args[i + 1];
        valueOption = o;
        if (tail) {
          // The value stands in the same word: `-t:.+`, `-p"text"`.
          const from = plain ? a.start + 2 + k : a.start + raw.indexOf(letters[k], 1) + 1, q = /^(["'])([^]*)\1$/.exec(this.src.slice(from, a.end));
          valueArg = { start: from, end: a.end, value: tail, inner: q ? (q[2] === tail ? from + 1 : undefined) : this.src.slice(from, a.end) === tail ? from : undefined, quoted: !!q };
        } else if (next && !(o.optionalValue && !next.block && /^-[-A-Za-z]/.test(next.value))) { valueArg = next; i++; }
        else if (!o.optionalValue) this.error(`${code(`-${letters[k]}`)} of ${code(full)} needs a value: ${o.arg}.`, a);
        used.set(letters[k], valueArg);
        break;
      }
      if (bad) {
        this.add('unknown', a.start, a.end, `${code(full)} has no option ${code(`-${bad}`)}.`, parent, 'unknown');
        const vi = /^(un)?bind-key$/.test(full) && bad === 't' ? args[i + 1]?.value : undefined;
        this.error(vi ? `Tmux 2.4 removed ${code('-t')} here. Write ${code(`-T ${vi.startsWith('vi') ? 'copy-mode-vi' : 'copy-mode'}`)} and the command as ${code('send-keys -X …')}.` : `${code(full)} has no option ${code(`-${bad}`)}.${/^[a-z]+$/.test(letters) && letters.length > 3 ? ' Options of tmux have one letter.' : ''}`, a);
        if (vi) { i++; this.add('unknown', args[i].start, args[i].end, 'Key table of old versions of tmux.', parent, 'unknown'); }
        continue;
      }
      const inWord = valueArg && valueArg.end === a.end, end = inWord ? valueArg!.start : a.end;
      if (parts.length === 1) { const n = this.add('option', a.start, end, parts[0].o.description, parent); if (n) n.role = parts[0].o.flags[0]; }
      else {
        const n = this.add('option', a.start, end, `Several options in one word: ${parts.map(p => code(p.o.flags[0])).join(' ')}.`, parent);
        if (n) { n.role = 'combined flags'; if (plain) for (const p of parts) { const c = this.add('option', a.start + 1 + p.at, a.start + 2 + p.at, p.o.description, n); if (c) c.role = p.o.flags[0]; } }
      }
      if (valueArg && valueOption) this.value(full, valueOption, valueArg, parent);
    }
    return { used, rest: args.slice(i) };
  }

  /** Value of an option such as `-t work:2`. */
  value(full: string, o: OptionSpec, a: Arg, parent: Node) {
    const arg = o.arg!, v = a.value, shown = `Value of ${code(o.flags[0])}`;
    if (a.block) { this.error(`${code(o.flags[0])} needs a text and not a block in braces.`, a); this.nested(a, this.add('scriptblock', a.start, a.end, 'Commands in braces.', parent)); return; }
    const target = /^(?:(?:target|src|dst)-(session|window|pane)|target|source-window)$/.exec(arg);
    if (target) {
      const kind = (target[1] ?? 'window') as 'session' | 'window' | 'pane', t = targetText(v, kind);
      const n = this.add('option-value', a.start, a.end, t ? `Target: ${t}.` : /%%|%\d/.test(v) ? 'Target. The answer or the choice is filled in here.' : 'Target. Its form is `session:window.pane`.', parent);
      if (n) this.format(a.start, a.end, n);
      if (kind === 'session' && full !== 'switch-client' && /^[\w-]+\.[\w-]+$/.test(v)) this.warn(`After a dot, tmux expects a pane. A session with a window is written as ${code(v.replace('.', ':'))}, a session with a dot in its name with a colon at the end: ${code(`${v}:`)}.`, a);
      return;
    }
    if (o.argType === 'command') { this.shellText(a, 'Program', parent); return; }
    if (arg === 'key-table') { const known: Record<string, string> = { root: 'Keys without the prefix.', prefix: 'Keys after the prefix.', 'copy-mode': 'Keys in copy mode, if `mode-keys` is `emacs`.', 'copy-mode-vi': 'Keys in copy mode, if `mode-keys` is `vi`.', move: 'Default keys that move a floating pane.' }; this.add('option-value', a.start, a.end, Object.hasOwn(known, v) ? known[v] : `Key table ${code(v)} of your own. ${code(`switch-client -T ${v}`)} turns it on.`, parent); if (/^(vi|emacs)-(copy|edit|choice)$/.test(v)) this.error(`Tmux 2.4 removed the key table ${code(v)}. Write ${code(v.startsWith('vi') ? 'copy-mode-vi' : 'copy-mode')}.`, a); return; }
    if (/style$/.test(arg)) { this.style(a, 'Style', parent); return; }
    if (o.argType === 'number') {
      const n = this.add('number', a.start, a.end, /^\d+%$/.test(v) ? `${v} of the available space.` : `${upper(arg.replace(/-/g, ' '))}.`, parent);
      if (n) this.format(a.start, a.end, n);
      if (!/^-?\d+(\.\d+)?%?$/.test(v) && !/[#%$]/.test(v)) this.error(`${code(o.flags[0])} needs a number.`, a);
      return;
    }
    if (o.argType === 'directory' || o.argType === 'file' || o.argType === 'path') { const n = this.add('path', a.start, a.end, `${o.argType === 'directory' ? 'Folder' : 'File'}.`, parent); if (n) this.format(a.start, a.end, n); return; }
    if (arg === 'NAME=value') { const eq = v.indexOf('='); this.add('option-value', a.start, a.end, eq > 0 ? `Sets ${code(v.slice(0, eq))} to ${code(v.slice(eq + 1)) || 'nothing'}.` : shown, parent); if (eq < 1) this.error('Write the variable as `NAME=value`.', a); return; }
    if (arg === 'session-name' && /[.:]/.test(v) && !/[#$]/.test(v)) this.warn(`${code('.')} and ${code(':')} divide targets. Tmux up to 3.6 writes ${code('_')} instead. Newer versions keep the name, but then it is hard to use as a target.`, a);
    const text: Record<string, string> = { 'session-name': `Name of the session: ${code(v)}.`, 'window-name': `Name of the window: ${code(v)}.`, 'buffer-name': `Paste buffer ${code(v)}.`, format: 'Format.', filter: 'Format that is a condition.', note: 'Note for the key.', prompt: 'Text of the question.', prompts: 'Text of the prompts.', inputs: 'Text that is already filled in.', title: 'Title.' };
    const n = this.add('option-value', a.start, a.end, Object.hasOwn(text, arg) ? text[arg] : `${shown}: ${arg.replace(/-/g, ' ')}.`, parent);
    if (n) this.format(a.start, a.end, n, /-format$|^format$/.test(arg));
  }

  arguments(full: string, spec: SubSpec, first: Arg, used: Map<string, Arg | undefined>, rest: Arg[], parent: Node, top: boolean) {
    const args = spec.args ?? [], min = args.filter(a => !a.optional).length, max = args.some(a => a.variadic) ? Infinity : args.length;
    const whole = { start: first.start, end: (rest[rest.length - 1] ?? [...used.values()].filter(Boolean).pop() ?? first).end };
    const old = used.has('X') && full === 'send-keys';
    if (rest.length < min) this.error(`${code(full)} needs ${min === 1 ? 'an argument' : `${min} arguments`}: ${args.filter(a => !a.optional).map(a => a.name).join(', ')}.`, whole);
    else if (rest.length > max) {
      const flag = ['attach-session', 'kill-session', 'has-session', 'kill-window', 'kill-pane', 'select-window', 'select-pane', 'switch-client'].includes(full) && !used.has('t');
      this.error(flag ? `${code(full)} takes the name only after ${code('-t')}: ${code(`${this.src.slice(first.start, first.end)} -t ${this.src.slice(rest[max].start, rest[max].end)}`)}.` : `${code(full)} takes ${max ? `at most ${max} argument${max === 1 ? '' : 's'}` : 'no arguments'}. ${/\s/.test(rest[rest.length - 1].value) || full === 'rename-window' || full === 'rename-session' || full === 'display-message' ? 'A text with spaces needs quotes.' : ''}`.trim(), rest[max]);
    }
    if (FLAG_SETS.has(full)) { this.setting(full, used, rest, parent, top); return; }
    if (full === 'send-keys') { this.send(used, rest, parent, old); return; }
    if (full === 'run-shell' && used.has('C') || full === 'if-shell' || Object.hasOwn(COMMAND_AT, full)) { this.commandArgs(full, used, rest, parent, first); return; }
    if (full === 'display-menu') {
      for (let k = 0; k < rest.length;) {
        if (!rest[k].value) { this.add('string', rest[k].start, rest[k].end, 'Line between entries.', parent); k++; continue; }
        const n = this.add('string', rest[k].start, rest[k].end, `Entry of the menu.${rest[k].value[0] === '-' ? ' With `-` at the start, it cannot be chosen.' : ''}`, parent); if (n) this.format(rest[k].start, rest[k].end, n);
        if (rest[k + 1]) this.add('argument', rest[k + 1].start, rest[k + 1].end, rest[k + 1].value ? `Key for this entry: ${code(rest[k + 1].value)}.` : 'No key for this entry.', parent);
        if (rest[k + 2]) this.run(rest.slice(k + 2, k + 3), parent, 'Command of this entry.');
        k += 3;
      }
      return;
    }
    if (SHELL_COMMANDS.has(full)) {
      if (!rest.length) return;
      if (rest.length === 1) { if (full === 'run-shell' && TPM.test(rest[0].value)) this.add('path', rest[0].start, rest[0].end, 'Starts the plugin manager TPM. This line belongs at the end of the file.', parent); else this.shellText(rest[0], full === 'pipe-pane' ? 'Program that gets the output' : 'Program to run', parent); return; }
      if (full === 'run-shell' || full === 'pipe-pane') { this.shellText(rest[0], 'Program to run', parent); for (const a of rest.slice(1)) this.add('argument', a.start, a.end, 'Value that the command can use as `#{1}`, `#{2}` and so on.', parent); return; }
      this.words(rest, parent);
      return;
    }
    rest.forEach((a, k) => {
      const s = args[k] ?? (args[args.length - 1]?.variadic ? args[args.length - 1] : undefined), v = a.value;
      if (!s) { this.add('argument', a.start, a.end, `Too much: ${code(full)} does not take this.`, parent, 'unknown'); return; }
      if (full === 'unbind-key') { this.key(a, parent); return; }
      if (full === 'list-keys') { this.key(a, parent); return; }
      if (full === 'select-layout') {
        const fits = Object.keys(LAYOUTS).filter(l => l.startsWith(v)), l = Object.hasOwn(LAYOUTS, v) ? v : fits.length === 1 ? fits[0] : '', custom = /^[\da-f]{4},/.test(v);
        this.add('argument', a.start, a.end, l ? LAYOUTS[l] : custom ? 'Layout text, as `list-windows` shows it. The first four signs are a checksum.' : /[#$]/.test(v) ? 'Layout.' : 'Unknown layout.', parent, l || custom || /[#$]/.test(v) ? 'verified' : 'unknown');
        if (!l && !custom && !/[#$%]/.test(v)) this.error(`Tmux has no layout ${code(v)}.${near(v, Object.keys(LAYOUTS))}`, a);
        return;
      }
      if (full === 'list-commands') { const c = findCommand(v).name; this.add('argument', a.start, a.end, c ? COMMANDS[c].description : s.description, parent); return; }
      if (s.type === 'number' && !/^\d+$/.test(v) && !/[#%$]/.test(v)) this.error(`${code(full)} needs a number here.`, a);
      const n = this.add(s.type === 'file' ? 'path' : s.type === 'number' ? 'number' : 'argument', a.start, a.end, s.description, parent);
      if (n) this.format(a.start, a.end, n, full === 'display-message');
    });
  }

  commandArgs(full: string, used: Map<string, Arg | undefined>, rest: Arg[], parent: Node, first: Arg) {
    if (full === 'if-shell') {
      if (rest[0]) {
        if (used.has('F')) { const n = this.add('string', rest[0].start, rest[0].end, 'Condition. True if it is not empty and not 0.', parent); if (n) this.format(rest[0].start, rest[0].end, n); }
        else this.shellText(rest[0], 'Test. It succeeds with the exit status 0', parent);
      }
      if (rest[1]) this.run([rest[1]], parent, 'Runs if the test succeeds.');
      if (rest[2]) this.run([rest[2]], parent, 'Runs if the test fails.');
      return;
    }
    if (full === 'bind-key' && rest[0]) {
      const name = this.key(rest[0], parent), table = used.get('T')?.value ?? (used.has('n') ? 'root' : 'prefix'), id = `${table} ${sameKey(rest[0].value)}`;
      if (this.depth === 0 && this.file) {
        if (this.keys.has(id)) this.b.diagnostics.push({ severity: 'info', message: `${code(rest[0].value)} gets a command twice in the table ${code(table)}. Only the last one counts.`, start: rest[0].start, end: rest[0].end });
        this.keys.set(id, rest[0]);
      }
      if (name && table === 'root' && /^[\x21-\x7e]$/.test(rest[0].value)) this.warn(`Without the prefix, you cannot type ${code(rest[0].value)} in any program any more.`, rest[0]);
      if (rest.slice(1).some(a => a.block ? JSON.stringify(a.block.map(x => (x.kind === 'command' ? x.args[0].value : ''))).includes('send-prefix') : /send-prefix/.test(a.value))) this.sendsPrefix = true;
      if (rest.length === 1) this.b.diagnostics.push({ severity: 'info', message: `This key has no command, so ${code('bind-key')} only sets its note or repeat.`, start: first.start, end: rest[0].end });
      rest = rest.slice(1);
    } else if (full === 'set-hook') return;
    if (rest.length) this.run(rest, parent, full === 'bind-key' ? 'Command of the key.' : full === 'confirm-before' ? 'Runs after you confirm.' : full === 'command-prompt' ? 'Runs with your answer.' : full === 'run-shell' ? 'Command of tmux.' : 'Runs with your choice.');
  }

  /** Commands as a block, as one text or as separate words. */
  run(args: Arg[], parent: Node, text: string) {
    if (args.length > 1) { this.depth++; if (this.depth <= MAX_DEPTH) this.sequence(args, parent); this.depth--; return; }
    const a = args[0], n = this.add(a.block ? 'scriptblock' : a.quoted ? 'string' : 'scriptblock', a.start, a.end, a.value ? text : 'Empty: nothing runs.', parent);
    this.nested(a, n);
  }
  nested(a: Arg, n: Node) {
    if (!n || this.depth >= MAX_DEPTH) return;
    this.depth++;
    if (a.block) this.items(a.block, n);
    else if (a.inner !== undefined && a.value.trim()) {
      const r = new Reader(this.src.slice(0, a.inner + a.value.length));
      r.i = a.inner;
      const items = r.items(1);
      // An answer such as `%%` can stand for any part of the command.
      this.b.diagnostics.push(...r.out.diagnostics);
      this.items(items, n);
    }
    this.depth--;
  }

  key(a: Arg, parent: Node): string | undefined {
    const v = a.value, name = a.block ? undefined : keyName(v);
    if (a.block) { this.error('Here tmux expects a key. The keys `{` and `}` need quotes.', a); this.add('unknown', a.start, a.end, 'Not a key.', parent, 'unknown'); return undefined; }
    if (/%%|%\d|[#$]\{/.test(v)) { this.add('argument', a.start, a.end, 'Key, filled in later.', parent); return undefined; }
    this.add('argument', a.start, a.end, name ? `Key: ${name}.` : 'Not a key that tmux knows.', parent, name ? 'verified' : 'unknown');
    if (!name) {
      const m = /^(ctrl|control|alt|meta|shift)[-+](.+)$/i.exec(v), plus = /^([CMS])\+(.+)$/i.exec(v), cs = m && { c: 'C', a: 'M', m: 'M', s: 'S' }[m[1][0].toLowerCase()];
      this.error(`Tmux has no key ${code(v)}.${m ? ` Write ${code(`${cs}-${m[2]}`)}.` : plus ? ` Write ${code(`${plus[1]}-${plus[2]}`)}.` : near(v.toLowerCase(), Object.keys(KEY_NAMES))}`, a);
    }
    return name;
  }

  send(used: Map<string, Arg | undefined>, rest: Arg[], parent: Node, copy: boolean) {
    if (copy) {
      const a = rest[0];
      if (!a) return;
      const text = COPIES.get(a.value), filled = /[#%$]/.test(a.value);
      this.add('argument', a.start, a.end, text ?? 'Command of copy mode.', parent, text || filled ? 'verified' : 'unknown');
      if (!text && !filled) this.error(`Copy mode has no command ${code(a.value)}.${near(a.value, COPIES.keys())}`, a);
      let more = rest.slice(1);
      if (more[0]?.value === '--') { this.add('operator', more[0].start, more[0].end, 'End of the options.', parent); more = more.slice(1); }
      more.forEach((x, k) => {
        if (/^-[CPo]+$/.test(x.value)) { this.add('option', x.start, x.end, x.value.includes('o') ? 'Goes to the start of the output instead of the prompt.' : 'Without `-C`: also into the clipboard. Without `-P`: also into a paste buffer. Each of these options turns one off.', parent); return; }
        if (COPY_PIPE.test(a.value) && !more.slice(0, k).some(y => !/^-/.test(y.value))) { this.shellText(x, 'Program that gets the text', parent); return; }
        const n = this.add('argument', x.start, x.end, COPY_ARG.test(a.value) ? 'Text, line number or unit for this command.' : /^copy-/.test(a.value) ? 'Start of the name of the paste buffer.' : 'Argument that this command does not use.', parent); if (n) this.format(x.start, x.end, n);
      });
      return;
    }
    if (used.has('l') || used.has('H')) { for (const a of rest) this.add(used.has('l') ? 'string' : 'number', a.start, a.end, used.has('l') ? 'Text that is typed as it is.' : 'Character as a hexadecimal number.', parent); return; }
    rest.forEach((a, k) => {
      const one = [...a.value].length === 1, name = one ? undefined : keyName(a.value);
      const last = k === rest.length - 1;
      if (name || one) { this.add('argument', a.start, a.end, one ? `Types ${code(a.value)}.` : `Presses ${name}.`, parent); return; }
      const n = this.add('string', a.start, a.end, `Types this text.${last && /\s/.test(a.value) ? ' Enter is not pressed. For that, add `Enter` as the last word.' : ''}`, parent);
      // The program in the pane is not known, but a line with Enter goes to a shell most of the time.
      if (n && /^(enter|c-m|kpenter)$/i.test(rest[k + 1]?.value ?? '')) this.shellInto(a, n);
    });
  }

  /** `set -g name value`, `show -g name`, `set-hook -g name command`. */
  setting(full: string, used: Map<string, Arg | undefined>, rest: Arg[], parent: Node, top: boolean) {
    const a = rest[0], v = rest[1], hook = /hook/.test(full), set = full.startsWith('set');
    if (!a) return;
    if (a.block) { this.error('Here tmux expects a name.', a); this.nested(a, this.add('scriptblock', a.start, a.end, 'Commands in braces.', parent)); return; }
    const key = /^([^[]*)\[([^\]]*)\]$/.exec(a.value), typed = (key ? key[1] : a.value).replace(/(colou?r)(s?)$/, 'colour$2');
    if (/[#$]|%%/.test(typed)) { const n = this.add('argument', a.start, a.end, 'Name that is filled in later.', parent); if (n) this.format(a.start, a.end, n); if (v) this.plain(v, parent); return; }
    const nth = key ? ` Entry ${code(key[2])} of the list.` : '', local = !used.has('g') && !used.has('s') && !used.has('t') && !used.has('p');
    const noSession = (scope: string) => { if (top && this.file && set && local && this.depth === 0) this.warn(`When tmux starts and reads its file, there is no ${scope === 'e' ? 'session' : 'window'} yet, so this line fails. Write ${code(`${full === 'set-window-option' || used.has('w') ? 'setw' : hook ? 'set-hook' : 'set'} -g`)}.`, a); };
    if (typed[0] === '@') {
      const plugin: Record<string, string> = { '@plugin': 'Plugin for the plugin manager TPM.', '@tpm_plugins': 'List of plugins for the plugin manager TPM.' };
      this.add('identifier', a.start, a.end, Object.hasOwn(plugin, typed) ? plugin[typed] : 'Setting of your own or of a plugin. Tmux itself only keeps the text.', parent);
      noSession('e');
      if (hook && v) this.run(rest.slice(1), parent, 'Command of the hook.'); else if (v) this.plain(v, parent);
      return;
    }
    if (HOOK.has(typed)) {
      this.add('identifier', a.start, a.end, `Hook. ${HOOK.get(typed)}${nth}`, parent);
      if (/^(window|pane)-/.test(typed)) noSession('w'); else noSession('e');
      if (v) this.run(hook ? rest.slice(1) : [v], parent, 'Command that runs then.');
      return;
    }
    const fits = [...SETTINGS.keys()].filter(n => n.startsWith(typed)), o = SETTINGS.get(typed) ?? (fits.length === 1 ? SETTINGS.get(fits[0]) : undefined);
    if (hook || !o) {
      const gone = removed(typed);
      this.add('unknown', a.start, a.end, hook ? 'No hook of tmux 3.8.' : 'No setting of tmux 3.8.', parent, 'unknown');
      if (!used.has('q') || gone) this.error(gone ?? (hook ? o ? `${code(typed)} is a setting and not a hook. Write ${code(`set-option ${typed}`)}.` : `Tmux has no hook ${code(typed)}.${near(typed, HOOK.keys())}` : fits.length > 1 ? `${code(typed)} fits several settings: ${fits.slice(0, 5).map(code).join(', ')}.` : `Tmux has no setting ${code(typed)}. Settings of your own start with ${code('@')}.${near(typed, SETTINGS.keys())}`), a);
      if (v) this.plain(v, parent);
      return;
    }
    const facts = [`Setting for ${o.scope.length > 1 ? 'windows and panes' : SCOPE_TEXT[o.scope]}`, ...(o.initial ? [`default ${code(o.initial)}${o.unit ? ` ${o.unit === 'ms' ? 'milliseconds' : o.unit === 's' ? 'seconds' : o.unit}` : ''}`] : [])];
    this.add('identifier', a.start, a.end, `${o.name === typed ? '' : `Short for ${code(o.name)}. `}${o.text} ${facts.join(', ')}.${o.since ? ` Since tmux ${o.since}.` : ''}${nth}${o.name === 'mouse' ? ' On by default since tmux 3.8, off before.' : ''}`, parent);
    if (key && !o.list) this.error(`${code(o.name)} is not a list, so ${code(`[${key[2]}]`)} does not work.`, a);
    if (o.scope !== 's') noSession(o.scope[0]);
    if (!set) return;
    if (used.has('u') || used.has('U')) { if (v) this.plain(v, parent); return; }
    if (!v) {
      if (o.type === 'F' || o.type === 'C') this.b.diagnostics.push({ severity: 'info', message: `Without a value, ${code(o.name)} changes from ${o.type === 'F' ? 'on to off' : `${code(o.choices[0])} to ${code(o.choices[1])}`} or back.`, start: a.start, end: a.end });
      else this.error(`${code(o.name)} needs a value.`, a);
      return;
    }
    if (rest[2]) this.warn('A value with spaces needs quotes.', rest[2]);
    this.settingValue(o, v, parent, used.has('F'), used.has('a'));
    if (/^prefix2?$/.test(o.name) && top) this.prefix = { value: v.value, start: v.start, end: v.end, name: o.name };
  }
  plain(v: Arg, parent: Node) { if (v.block) { this.nested(v, this.add('scriptblock', v.start, v.end, 'Commands in braces.', parent)); return; } const n = this.add(v.quoted ? 'string' : 'option-value', v.start, v.end, 'Value.', parent); if (n) this.format(v.start, v.end, n); }

  settingValue(o: Setting, v: Arg, parent: Node, expands: boolean, append: boolean) {
    const s = v.value, dynamic = expands || /#[{(]|\$\{?\w/.test(this.src.slice(v.start, v.end)) && o.type !== 'S';
    if (v.block && o.type !== 'M') { this.error(`${code(o.name)} needs a text and not a block in braces.`, v); this.plain(v, parent); return; }
    if (o.type === 'M') { this.run([v], parent, 'Command of tmux.'); return; }
    if (o.type === 'K') { this.key(v, parent); return; }
    if (o.type === 'T') { this.style(v, append ? 'Adds to the style' : 'Style', parent); return; }
    if (o.type === 'O' && !o.list) {
      const c = colorText(s), n = this.add('option-value', v.start, v.end, c ? `${upper(c)}.` : s ? 'Color.' : 'Empty: the color of the program or terminal.', parent, c || dynamic || !s ? 'verified' : 'unknown');
      if (n) this.format(v.start, v.end, n);
      if (!c && !dynamic && s) this.error(`${code(s)} is not a color. Write a name such as ${code('red')}, ${code('colour39')} or ${code('#3a7bd5')}.${s[0] === '#' ? ' A color with `#` needs 6 digits and quotes.' : ''}`, v);
      return;
    }
    if (o.type === 'F') {
      const on = /^(1|on|yes)$/i.test(s), off = /^(0|off|no)$/i.test(s);
      this.add('option-value', v.start, v.end, on ? 'Turns it on.' : off ? 'Turns it off.' : 'Value for on or off.', parent, on || off || dynamic ? 'verified' : 'unknown');
      if (!on && !off && !dynamic) this.error(`${code(o.name)} takes ${code('on')} or ${code('off')}.`, v);
      return;
    }
    if (o.type === 'C') {
      const ok = o.choices.includes(s);
      const extra: Record<string, string> = { 'set-clipboard external': 'Tmux may set the clipboard, programs in panes may not.', 'set-clipboard on': 'Tmux and programs in panes may set the clipboard.', 'mode-keys vi': 'Keys as in vi.', 'mode-keys emacs': 'Keys as in Emacs.', 'status-keys vi': 'Keys as in vi.', 'status-keys emacs': 'Keys as in Emacs.', 'detach-on-destroy off': 'Goes to another session instead.', 'remain-on-exit failed': 'Keeps the pane only if the program failed.' };
      this.add('option-value', v.start, v.end, extra[`${o.name} ${s}`] ?? (s === 'on' ? 'Turns it on.' : s === 'off' ? 'Turns it off.' : `One of ${o.choices.map(code).join(', ')}.`), parent, ok || dynamic ? 'verified' : 'unknown');
      if (!ok && !dynamic) this.error(`${code(o.name)} takes one of ${o.choices.map(code).join(', ')}.${s === 'center' ? ' Tmux writes `centre`.' : near(s, o.choices)}`, v);
      return;
    }
    if (o.type === 'N') {
      const [lo, hi] = o.limits.split('-'), ok = /^\d+$/.test(s);
      this.add('number', v.start, v.end, o.unit ? `${o.unit === 'ms' ? 'Milliseconds' : o.unit === 's' ? 'Seconds' : 'Lines'}.` : 'Number.', parent, ok || dynamic ? 'verified' : 'unknown');
      if (!ok && !dynamic) this.error(`${code(o.name)} needs a whole number.`, v);
      else if (ok && (lo && +s < +lo || +s > (hi ? +hi : 2147483647))) this.error(`${code(o.name)} takes numbers from ${lo || 0} to ${hi || 2147483647}.`, v);
      return;
    }
    if (o.name === 'default-shell') { this.add('path', v.start, v.end, 'Full path of the shell.', parent); if (!/[/$#]/.test(s)) this.error('`default-shell` needs the full path, for example `/bin/zsh`.', v); return; }
    if (o.name === 'default-size' && !/^\d+x\d+$/.test(s) && !dynamic) this.error('`default-size` has the form `WIDTHxHEIGHT`, for example `120x40`.', v);
    if (/^(default-command|copy-command|lock-command|editor)$/.test(o.name)) { this.shellText(v, 'Program', parent); return; }
    if (o.name === 'default-terminal' && !/^(tmux|screen)/.test(s) && !/[#$]/.test(s)) this.warn(`The manual says that ${code('default-terminal')} must be ${code('screen')}, ${code('tmux')} or one that starts with these. With ${code(s)}, keys and colors can be wrong. Write ${code('tmux-256color')}.`, v);
    const n = this.add('string', v.start, v.end, /^terminal-(overrides|features)$/.test(o.name) ? 'Terminal and its features, with colons between them.' : s ? 'Text.' : 'Empty text.', parent);
    if (n) this.format(v.start, v.end, n, /^(status-(left|right|format)|set-titles-string)$/.test(o.name));
  }

  style(a: Arg, what: string, parent: Node) {
    const s = a.value, dynamic = /#\{/.test(s), n = this.add('option-value', a.start, a.end, `${what}.`, parent);
    if (!n) return;
    if (dynamic) { this.format(a.start, a.end, n); return; }
    const parts = s.split(/[ ,\n]+/).filter(Boolean), texts = parts.map(stylePart);
    n.explanation = `${what}: ${texts.filter(Boolean).join(', ') || 'nothing changes'}.`;
    parts.forEach((p, i) => { if (!texts[i] && !/[$%]/.test(p)) this.error(`${code(p)} is not a part of a style.${/^#/.test(p) ? ` Write ${code(`fg=${p}`)} or ${code(`bg=${p}`)}.` : colorText(p) ? ` Write ${code(`fg=${p}`)} for the text or ${code(`bg=${p}`)} for the background.` : /^(underline|italic|strike)/i.test(p) ? ` Write ${code({ u: 'underscore', i: 'italics', s: 'strikethrough' }[p[0].toLowerCase()]!)}.` : near(p, Object.keys(ATTRIBUTES))}`, a); });
  }

  /** A shell command line in one word. */
  shellText(a: Arg, text: string, parent: Node) {
    if (a.block) { this.error('Here tmux expects a program as text, and not a block with commands of tmux.', a); this.nested(a, this.add('scriptblock', a.start, a.end, 'Commands in braces.', parent)); return; }
    const n = this.add('string', a.start, a.end, a.value ? `${text}.` : 'Empty: no program.', parent);
    if (n) this.shellInto(a, n);
  }
  shellInto(a: Arg, n: SyntaxNode) {
    if (!this.shell || a.inner === undefined || !a.value.trim() || this.depth >= 4) { this.format(a.start, a.end, n); return; }
    // Tmux fills in formats before the shell reads the line, so they stand in it like words of the same length.
    const base = a.inner, kept: string[] = [], spots: [number, number][] = [], text = a.value;
    let line = '';
    for (let i = 0; i < text.length;) {
      const e = text[i] !== '#' ? -1 : text[i + 1] === '{' ? formatEnd(text, i) : Object.hasOwn(SHORT, text[i + 1] ?? '') ? i + 2 : text[i + 1] === '(' ? text.indexOf(')', i) + 1 || -1 : -1;
      if (e < 0) { line += text[i++]; continue; }
      line += '\uE000'.repeat(e - i - 1) + String.fromCharCode(0xe100 + kept.length % 2000);
      kept.push(text.slice(i, e)); spots.push([base + i, base + e]); i = e;
    }
    const back = (s: string) => s.replace(/\uE000*([\uE100-\uE8FF])/g, (_, c: string) => kept[c.charCodeAt(0) - 0xe100] ?? '').replace(/\uE000+/g, '…');
    const r = this.shell(line, 'bash');
    const graft = (x: SyntaxNode, up: SyntaxNode) => { const m = this.b.add(x.kind, base + x.start, base + x.end, back(x.explanation ?? ''), up, x.confidence); if (m) { m.command = x.command; m.role = x.role; m.docUrl = x.docUrl; for (const c of x.children) graft(c, m); } };
    for (const x of r.nodes) graft(x, n);
    for (const [from, to] of spots) {
      let at = n;
      for (let next: SyntaxNode | undefined = n; next; next = at.children.find(c => c.start <= from && c.end >= to)) at = next;
      this.format(from, to, at);
    }
    this.b.diagnostics.push(...r.diagnostics.filter(d => d.severity !== 'info').map(d => ({ ...d, message: back(d.message), start: d.start + base, end: d.end + base })));
    this.started(r, base);
    r.risks.forEach(x => this.risks.add(x));
  }
  /** A program whose words stand alone: `tmux new-window vim notes.txt`. */
  words(args: Arg[], parent: Node) {
    const from = args[0].start, to = args[args.length - 1].end;
    if (this.shell && !this.file && !args.some(a => a.block)) {
      const r = this.shell(this.src.slice(from, to), 'bash');
      const graft = (x: SyntaxNode, up: Node) => { const m = this.b.add(x.kind, from + x.start, from + x.end, x.explanation ?? '', up, x.confidence); if (m) { m.command = x.command; m.role = x.role; m.docUrl = x.docUrl; for (const c of x.children) graft(c, m); } };
      for (const x of r.nodes) graft(x, parent);
      this.b.diagnostics.push(...r.diagnostics.filter(d => d.severity !== 'info').map(d => ({ ...d, start: d.start + from, end: d.end + from })));
      this.started(r, from);
      r.risks.forEach(x => this.risks.add(x));
      return;
    }
    args.forEach((a, i) => this.add(i ? 'argument' : 'program', a.start, a.end, i ? 'Argument of the program.' : 'Program to run, without a shell.', parent, 'structural'));
  }

  /** The parts of a format between two places: `#{…}`, `#(…)`, `#[…]`, `#S`, `%H`. */
  format(start: number, end: number, parent: SyntaxNode, time = false, depth = 0) {
    const s = this.src;
    for (let i = start; i < end; i++) {
      if (time && s[i] === '%' && depth === 0) {
        const m = /^%%?[-_0^#EO]?([A-Za-z])/.exec(s.slice(i, i + 4));
        if (m && Object.hasOwn(TIME, m[1]) && s[i + 1] !== '%') { this.add('placeholder', i, i + m[0].length, `Time: ${TIME[m[1]]}.`, parent); i += m[0].length - 1; }
        continue;
      }
      if (s[i] !== '#') continue;
      const c = s[i + 1];
      if (c === '{') {
        const e = formatEnd(s, i);
        if (e < 0 || e > end) { this.error('This `#{` is not closed.', { start: i, end: Math.min(end, i + 30) }); return; }
        this.expression(i, e, parent, depth);
        i = e - 1;
      } else if (c === '(') {
        let k = i + 2, level = 1;
        while (k < end && level) { if (s[k] === '(') level++; else if (s[k] === ')') level--; k++; }
        if (level) { this.error('This `#(` is not closed.', { start: i, end: Math.min(end, i + 30) }); return; }
        const n = this.add('substitution', i, k, 'Runs a program in the shell and inserts the last line of its output.', parent);
        this.risks.add('unknown');
        const text = s.slice(i + 2, k - 1);
        if (n) this.shellInto({ start: i + 2, end: k - 1, value: text, inner: /\\/.test(text) ? undefined : i + 2 }, n);
        i = k - 1;
      } else if (c === '[') {
        const e = s.indexOf(']', i);
        if (e < 0 || e >= end) { this.error('This `#[` is not closed.', { start: i, end: Math.min(end, i + 30) }); return; }
        const text = s.slice(i + 2, e).replace(/#,/g, ',');
        if (/#\{/.test(text)) { const f = this.styleEnd(i, end), n = this.add('type', i, f, 'Style for the text after it.', parent); if (n && depth < MAX_DEPTH) this.format(i + 2, f - 1, n, false, depth + 1); i = f - 1; continue; }
        const parts = text.split(/[ ,\n]+/).filter(Boolean), texts = parts.map(stylePart);
        this.add('type', i, e + 1, `Style for the text after it: ${texts.filter(Boolean).join(', ') || 'nothing changes'}.`, parent, texts.every(Boolean) ? 'verified' : 'unknown');
        parts.forEach((p, k) => { if (!texts[k] && !/[$%]/.test(p)) this.error(`${code(p)} is not a part of a style.${colorText(p) ? ` Write ${code(`fg=${p}`)}.` : near(p, Object.keys(ATTRIBUTES))}`, { start: i, end: e + 1 }); });
        i = e;
      } else if (c && Object.hasOwn(SHORT, c)) { this.add('variable', i, i + 2, `${VARS.get(SHORT[c])} Short for ${code(`#{${SHORT[c]}}`)}.`, parent); i++; }
      else if (c && /[#,}]/.test(c)) { this.add('operator', i, i + 2, `The character ${code(c)} itself.`, parent); i++; }
    }
  }
  styleEnd(i: number, end: number): number { let k = i + 2; while (k < end && this.src[k] !== ']') { if (this.src.startsWith('#{', k)) { const e = formatEnd(this.src, k); k = e < 0 ? end : e; } else k++; } return Math.min(end, k + 1); }

  expression(start: number, end: number, parent: SyntaxNode, depth: number) {
    const s = this.src, body = s.slice(start + 2, end - 1), inner = start + 2;
    if (depth >= MAX_DEPTH) { this.add('variable', start, end, 'Format.', parent, 'structural'); return; }
    if (body[0] === '?') {
      const parts = this.commas(inner + 1, end - 1), n = this.add('variable', start, end, parts.length < 2 ? `The text ${code(s.slice(...parts[0]))}.` : `If ${code(s.slice(...parts[0]))} is true, the text after the first comma counts. Otherwise the last one.`, parent);
      if (n) parts.forEach(([a, b], k) => { if (k % 2 === 0 && k < parts.length - 1 || k === 0) this.operand(a, b, n, depth); else if (/#/.test(s.slice(a, b))) this.format(a, b, n, false, depth + 1); });
      if (parts.length < 2) this.warn('Without a comma, this is only a text and no condition. As a test it is always true. Write `#{?condition,yes,no}`.', { start, end });
      return;
    }
    // Modifiers end at the first colon outside of `#{`: `=/5/…:`, `s/a/b/:`, `==:`.
    let colon = -1;
    if (/^(?:[=!<>|&]|[a-zA-Z](?:[:;]|[^\w\s])|p-?\d)/.test(body)) for (let k = inner; k < end - 1; k++) { if (s.startsWith('#{', k)) { k = formatEnd(s, k) - 1; continue; } if (s[k] === '#') { k++; continue; } if (s[k] === ':') { colon = k; break; } }
    if (colon >= 0) {
      const mods = s.slice(inner, colon), list = /^[mCs]\W|^[=!<>|&]{1,2}$|^t\/f/.test(mods) ? [mods] : mods.split(';'), texts = list.map(modifier);
      const n = this.add('variable', start, end, texts.filter(Boolean).join(' ') || 'Format with a modifier.', parent, texts.every(Boolean) ? 'verified' : 'unknown');
      if (!n) return;
      if (mods[0] === 'l') return;
      const two = /^(?:[=!<>]=|[<>]|\|\||&&|m|e\W|R|N|I|A)/.test(mods), loop = /^[SWPLOV](?:\W|$)/.test(mods);
      if (two || loop) { for (const [a, b] of this.commas(colon + 1, end - 1)) if (/#/.test(s.slice(a, b))) this.format(a, b, n, false, depth + 1); }
      else this.operand(colon + 1, end - 1, n, depth);
      return;
    }
    if (/#/.test(body)) { const n = this.add('variable', start, end, 'Format.', parent, 'structural'); if (n) this.format(inner, end - 1, n, false, depth + 1); return; }
    const text = this.variable(body);
    this.add('variable', start, end, text ?? 'Not a variable of tmux 3.8. It can be an environment variable. Otherwise nothing is inserted.', parent, text ? 'verified' : 'unknown');
  }
  variable(name: string): string | undefined {
    if (VARS.has(name)) return VARS.get(name);
    const o = SETTINGS.get(name.replace(/\[.*\]$/, ''));
    if (o) return `Value of the setting ${code(o.name)}: ${o.text}`;
    if (/^((next|prev)_)?@[\w-]+/.test(name)) return 'Value of a setting of your own or of a plugin.';
    if (/^\d+$/.test(name)) return `Argument ${name} of the command.`;
    if (/^[A-Z_][A-Z\d_]*$/.test(name)) return `Value of the environment variable ${code(name)}.`;
    return undefined;
  }
  /** A name or a text inside of `#{…}`. */
  operand(a: number, b: number, parent: SyntaxNode, depth: number) {
    const text = this.src.slice(a, b);
    if (/#/.test(text)) { this.format(a, b, parent, false, depth + 1); return; }
    const v = this.variable(text);
    if (v) this.add('identifier', a, b, v, parent);
  }
  /** Splits a range at the commas that are not inside of `#{…}` or `#[…]`. */
  commas(from: number, to: number): [number, number][] {
    const out: [number, number][] = [], s = this.src;
    let last = from;
    for (let k = from; k < to; k++) {
      if (s.startsWith('#{', k)) { const e = formatEnd(s, k); k = e < 0 ? to : e - 1; } else if (s[k] === '#') k++;
      else if (s[k] === ',') { out.push([last, k]); last = k + 1; }
    }
    out.push([last, to]);
    return out;
  }
}

/** Explains the lines of a `.tmux.conf`, or commands as typed after the prefix and `:`. */
export function tmux(src: string, shell?: Shell): Found {
  const r = new Reader(src), items = r.items(0), commands = items.filter(x => x.kind === 'command');
  // A single command is typed at the prompt; several lines with settings or keys are a file.
  const file = commands.length > 1 || commands.some(c => /^(set|setw|bind|unbind|source|run)/.test(c.args[0].value));
  const t = new Tmux(src, shell, file);
  t.b.diagnostics.push(...r.out.diagnostics);
  for (const c of commands) if (/^(set|set-option)$/.test(c.args[0].value)) c.args.forEach((a, i) => { const m = /^command-alias(\[|$)/.test(a.value) && /^([\w-]+)=([^]+)$/.exec(c.args[i + 1]?.value ?? ''); if (m) t.aliases.set(m[1], m[2]); });
  t.items(items, undefined, true);
  if (t.prefix && !t.sendsPrefix && t.prefix.name === 'prefix' && commands.length > 1 && sameKey(t.prefix.value) !== 'Ctrl+b' && keyName(t.prefix.value) && t.prefix.value.toLowerCase() !== 'none')
    t.b.diagnostics.push({ severity: 'info', message: `No key sends the new prefix to programs, for example to a second tmux. For that, add ${code(`bind ${t.prefix.value} send-prefix`)}.`, start: t.prefix.start, end: t.prefix.end });
  return { nodes: t.b.nodes, diagnostics: t.b.diagnostics, risks: [...t.risks], programs: t.programs };
}

/** Explains the words of a shell line after `tmux`, from the name of the command on. */
export function tmuxWords(src: string, words: { start: number; end: number; raw: string; value: string; quoted: boolean }[], shell: Shell): Found {
  const t = new Tmux(src, shell, false);
  t.sequence(words.map(w => {
    const q = /^(["'])([^]*)\1$/.exec(w.raw), body = q ? q[2] : w.raw;
    return { start: w.start, end: w.end, value: w.value, quoted: w.quoted, inner: body === w.value ? w.start + (q ? 1 : 0) : undefined };
  }));
  return { nodes: t.b.nodes, diagnostics: t.b.diagnostics, risks: [...t.risks], programs: t.programs };
}

/** Tells if text looks like a configuration of tmux or like a command from its prompt. */
export function looksLikeTmux(src: string): boolean {
  if (src.length > 200_000 || !/^[ \t]*(?:set|setw|set-|bind|unbind|source-file|if-shell|%if|[a-z]+-[a-z]+)/m.test(src)) return false;
  let sure = 0, other = 0;
  for (const line of src.split('\n').slice(0, 400)) {
    const l = line.trim();
    if (!l || l[0] === '#' || l === '}' || /^[A-Za-z_]\w*=/.test(l)) continue;
    const w = l.split(/[ \t]+/), name = w[0];
    let k = 1;
    while (k < w.length && /^-[a-zA-Z]+$/.test(w[k])) k++;
    if (/^(set|set-option|setw|set-window-option)$/.test(name)) {
      const o = (w[k] ?? '').replace(/\[.*$/, '').replace(/^["']|["']$/g, '');
      if (name.includes('-') || name === 'setw' || SETTINGS.has(o) && (k > 1 || w.length > 2) || k > 1 && w[1].includes('g') && (o[0] === '@' || removed(o)) || k > 1 && /^-[a-z]*g/.test(w[1]) && /^[a-z]+-[a-z-]+$/.test(o)) sure++; else other++;
    } else if (/^(bind|bind-key)$/.test(name)) {
      const rest = l.replace(/^\S+\s+(?:-[nr]+\s+|-T\s*\S+\s+|-N\s*(?:"[^"]*"|'[^']*'|\S+)\s+)*/, ''), m = /^(?:"[^"]+"|'[^']+'|\S+)\s+["'{]?\s*([a-z-]+)/.exec(rest);
      if (name === 'bind-key' || m && findCommand(m[1]).name) sure++; else other++;
    } else if (/^(unbind|unbind-key)$/.test(name)) sure += /^unbind(-key)?(\s+-[aTnq]\S*)*(\s+\S+){0,2}$/.test(l) ? 1 : 0;
    else if (/^%(if|elif|else|endif|hidden)\b/.test(name)) sure++;
    else if (name.includes('-') && Object.hasOwn(COMMANDS, name)) sure++;
    else if (!/^(run|run-shell|source|if|new|display|\}|["'])/.test(name)) other++;
  }
  return sure > 0 && sure >= other;
}

export interface KeyRow { table: string; key: string; name: string; command: string; text: string; repeat: boolean; own?: boolean }
const TABLE: Record<string, string> = { p: 'prefix', n: 'root', c: 'copy-mode', v: 'copy-mode-vi' };
/** What a command line of tmux does, in one sentence. */
export function summary(command: string): string {
  const items = new Reader(command).items(0), texts: string[] = [];
  const walk = (list: Item[], depth: number) => {
    for (const x of list) {
      if (x.kind !== 'command' || texts.length > 2) continue;
      const full = findCommand(x.args[0].value).name, copy = x.args.findIndex(a => /^-[a-zA-Z]*X$/.test(a.value)), block = x.args.filter(a => a.block);
      if (full === 'send-keys' && copy > 0) { const c = x.args.slice(copy + 1).find(a => a.value !== '--'); const t = c && COPIES.get(c.value); if (t) texts.push(t); }
      else if (full && /^(command-prompt|confirm-before)$/.test(full) && depth < 3) {
        const last = x.args[x.args.length - 1];
        texts.push(full === 'command-prompt' ? 'Asks for input.' : 'Asks first.');
        if (block.length) walk(block[0].block!, depth + 1); else if (x.args.length > 1 && last.value[0] !== '-') { const f = findCommand(last.value.split(/\s/)[0]).name; if (f) texts.push(COMMANDS[f].description); }
      } else if (full === 'if-shell' && block.length && depth < 3) walk(block[block.length - 1].block!, depth + 1);
      else if (full) {
        const spec = COMMANDS[full], flags = x.args.slice(1).filter(a => /^-[A-Za-z]/.test(a.value)).map(a => a.value[1]);
        const extra = full === 'select-layout' ? LAYOUTS[x.args[x.args.length - 1].value] : (spec.options ?? []).find(o => !o.arg && o.flags[0] === `-${flags[0]}` && /^(select-pane|select-window|swap-pane|split-window|resize-pane|switch-client)$/.test(full))?.description ?? (/^(resize-pane|move-pane)$/.test(full) ? (spec.options ?? []).find(o => o.flags[0] === `-${flags[0]}`)?.description : undefined);
        texts.push(extra ?? spec.description);
      }
    }
  };
  walk(items, 0);
  return [...new Set(texts)].join(' ');
}
let defaults: KeyRow[] | undefined;
export function defaultKeys(): KeyRow[] {
  return defaults ??= KEYS.trim().split('\n').map(l => {
    const m = /^([pncv])(\+?) (\S+) (.*)$/.exec(l.replace(/~~/g, '`').replace(/\$~\{/g, '${'))!;
    return { table: TABLE[m[1]], key: m[3], name: keyName(m[3]) ?? m[3], command: m[4], text: summary(m[4]), repeat: !!m[2] };
  });
}
/** Keys after a configuration was read: the default ones, changed by its `bind` and `unbind` lines. */
export function keysOf(conf: string): { keys: KeyRow[]; prefix: string } {
  let keys = [...defaultKeys()], prefix = 'C-b';
  for (const x of new Reader(conf).items(0)) {
    if (x.kind !== 'command') continue;
    const full = findCommand(x.args[0].value).name, args = x.args.slice(1);
    if (full === 'set-option' && args.some(a => a.value === 'prefix')) { const v = args[args.length - 1].value; if (keyName(v) && v !== 'prefix') prefix = v; }
    if (full !== 'bind-key' && full !== 'unbind-key') continue;
    let table = 'prefix', k = 0, all = false, repeat = false, note = '';
    for (; k < args.length && /^-[A-Za-z]/.test(args[k].value) && !args[k].block; k++) {
      const v = args[k].value, t = v.search(/[TN]/);
      if (/n/.test(t < 0 ? v : v.slice(0, t))) table = 'root';
      if (/r/.test(t < 0 ? v : v.slice(0, t))) repeat = true;
      if (/a/.test(t < 0 ? v : v.slice(0, t))) all = true;
      if (t > 0) { const value = v.slice(t + 1) || args[++k]?.value || ''; if (v[t] === 'T') table = value; else note = value; }
    }
    const key = args[k]?.value;
    if (full === 'unbind-key') { keys = keys.filter(y => y.table !== table || !all && sameKey(y.key) !== sameKey(key ?? '')); continue; }
    if (!key || args[k].block || !args[k + 1]) continue;
    const one = args.length === k + 2 ? args[k + 1] : undefined, end = args[args.length - 1].end;
    const command = one ? (one.block ? conf.slice(one.start + 1, one.end - 1).trim() : one.value) : conf.slice(args[k + 1].start, end).replace(/\\;/g, ';');
    keys = keys.filter(y => y.table !== table || sameKey(y.key) !== sameKey(key));
    keys.push({ table, key, name: keyName(key) ?? key, command, text: note || summary(command), repeat, own: true });
  }
  return { keys, prefix };
}
