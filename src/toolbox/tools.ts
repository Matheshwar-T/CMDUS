/** Pure functions behind the Developer Toolbox. All run locally. */

// ---------- cron ----------
const FIELDS = [
  { name: 'minute', min: 0, max: 59 }, { name: 'hour', min: 0, max: 23 }, { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] },
  { name: 'day of week', min: 0, max: 7, names: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] },
];
const MACROS: Record<string, string> = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MON = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface CronResult { fields: { name: string; raw: string; values: number[]; text: string }[]; summary: string; next: Date[] }

function parseField(raw: string, f: typeof FIELDS[number]): number[] {
  const out = new Set<number>();
  for (const part of raw.toLowerCase().split(',')) {
    const [range, stepS] = part.split('/');
    const step = stepS === undefined ? 1 : Number(stepS);
    if (!Number.isInteger(step) || step < 1) throw new Error(`Invalid step '${stepS}' in ${f.name}`);
    let lo: number, hi: number;
    const num = (s: string) => {
      const i = f.names?.indexOf(s.slice(0, 3)) ?? -1;
      const n = i >= 0 && /^[a-z]{3}$/.test(s) ? i + (f.name === 'month' ? 1 : 0) : Number(s);
      if (!Number.isInteger(n) || n < f.min || n > f.max) throw new Error(`'${s}' is out of range for ${f.name} (${f.min}-${f.max})`);
      return n;
    };
    if (range === '*') { lo = f.min; hi = f.max; }
    else if (range.includes('-')) { const [a, b] = range.split('-'); lo = num(a); hi = num(b); if (lo > hi) throw new Error(`Range ${range} is reversed in ${f.name}`); }
    else { lo = num(range); hi = stepS ? f.max : lo; }
    for (let v = lo; v <= hi; v += step) out.add(f.name === 'day of week' && v === 7 ? 0 : v);
  }
  return [...out].sort((a, b) => a - b);
}

function describe(raw: string, values: number[], f: typeof FIELDS[number]): string {
  if (raw === '*') return `every ${f.name}`;
  const fmt = (v: number) => (f.name === 'month' ? MON[v] : f.name === 'day of week' ? DOW[v] : String(v));
  if (/^\*\/\d+$/.test(raw)) return `every ${raw.slice(2)} ${f.name}s`;
  return `${f.name} ${values.map(fmt).join(', ')}`;
}

export function explainCron(expr: string, from = new Date()): CronResult {
  const src = MACROS[expr.trim().toLowerCase()] ?? expr.trim();
  const parts = src.split(/\s+/);
  if (parts.length !== 5) throw new Error(`Expected 5 fields (minute hour day month weekday), got ${parts.length}.`);
  const fields = parts.map((raw, k) => { const values = parseField(raw, FIELDS[k]); return { name: FIELDS[k].name, raw, values, text: describe(raw, values, FIELDS[k]) }; });
  const [mi, ho, dom, mo, dow] = fields;
  const time = mi.values.length === 1 && ho.values.length === 1 ? `At ${String(ho.values[0]).padStart(2, '0')}:${String(mi.values[0]).padStart(2, '0')}` : `At ${mi.text} past ${ho.text}`;
  const day = dom.raw === '*' && dow.raw === '*' ? 'every day' : [dom.raw !== '*' ? `on ${dom.text}` : '', dow.raw !== '*' ? `${dom.raw !== '*' ? 'or ' : 'on '}${dow.values.map(v => DOW[v]).join(', ')}` : ''].filter(Boolean).join(' ');
  const month = mo.raw === '*' ? '' : ` in ${mo.values.map(v => MON[v]).join(', ')}`;
  // Next runs: brute force minute by minute, capped at ~1 year. Classic cron ORs day-of-month and day-of-week when both are restricted.
  const next: Date[] = [];
  const d = new Date(from.getTime());
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  for (let k = 0; k < 527040 && next.length < 5; k++) {
    const domOk = dom.values.includes(d.getDate()), dowOk = dow.values.includes(d.getDay());
    const dayOk = dom.raw !== '*' && dow.raw !== '*' ? domOk || dowOk : domOk && dowOk;
    if (mi.values.includes(d.getMinutes()) && ho.values.includes(d.getHours()) && mo.values.includes(d.getMonth() + 1) && dayOk) next.push(new Date(d));
    d.setMinutes(d.getMinutes() + 1);
  }
  return { fields, summary: `${time}, ${day}${month}.`, next };
}

// ---------- permissions ----------
export function octalToSymbolic(oct: string): string {
  if (!/^[0-7]{3,4}$/.test(oct)) throw new Error('Use 3 or 4 octal digits, e.g. 755.');
  const o = oct.padStart(4, '0').split('').map(Number);
  const [sp, ...ugo] = o;
  const chars = ugo.map(n => `${n & 4 ? 'r' : '-'}${n & 2 ? 'w' : '-'}${n & 1 ? 'x' : '-'}`.split(''));
  if (sp & 4) chars[0][2] = chars[0][2] === 'x' ? 's' : 'S';
  if (sp & 2) chars[1][2] = chars[1][2] === 'x' ? 's' : 'S';
  if (sp & 1) chars[2][2] = chars[2][2] === 'x' ? 't' : 'T';
  return chars.map(c => c.join('')).join('');
}
export function symbolicToOctal(sym: string): string {
  if (!/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(sym)) throw new Error('Use 9 characters like rwxr-xr-x.');
  let special = 0;
  const digits = [0, 3, 6].map((i, k) => {
    const s = sym.slice(i, i + 3);
    if (/[sStT]/.test(s[2])) special |= [4, 2, 1][k];
    return (s[0] === 'r' ? 4 : 0) + (s[1] === 'w' ? 2 : 0) + (/[xst]/.test(s[2]) ? 1 : 0);
  });
  return (special ? String(special) : '') + digits.join('');
}

// ---------- subnet ----------
export interface SubnetInfo { network: string; broadcast: string; mask: string; wildcard: string; first: string; last: string; hosts: number; prefix: number; total: number }
const ipToInt = (ip: string) => {
  const p = ip.split('.');
  if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || Number(x) > 255)) throw new Error(`'${ip}' is not a valid IPv4 address.`);
  return p.reduce((a, x) => (a << 8) + Number(x), 0) >>> 0;
};
const intToIp = (n: number) => [24, 16, 8, 0].map(s => (n >>> s) & 255).join('.');
export function subnet(cidr: string): SubnetInfo {
  const [ip, pre = '32'] = cidr.trim().split('/');
  const prefix = Number(pre);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) throw new Error('Prefix must be 0-32.');
  const addr = ipToInt(ip);
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (addr & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const total = 2 ** (32 - prefix);
  const hosts = prefix >= 31 ? total : total - 2;
  return { network: intToIp(network), broadcast: intToIp(broadcast), mask: intToIp(mask), wildcard: intToIp(~mask >>> 0), first: intToIp(prefix >= 31 ? network : network + 1), last: intToIp(prefix >= 31 ? broadcast : broadcast - 1), hosts, prefix, total };
}

// ---------- encoders ----------
export function b64encode(s: string): string { return btoa(String.fromCharCode(...new TextEncoder().encode(s))); }
export function b64decode(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, ''));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}

// ---------- timestamps ----------
export function fromTimestamp(input: string): Date {
  const t = input.trim();
  if (!/^-?\d+(\.\d+)?$/.test(t)) throw new Error('Enter seconds or milliseconds since 1970-01-01 UTC.');
  const n = Number(t);
  const d = new Date(Math.abs(n) < 1e11 ? n * 1000 : n);
  if (isNaN(d.getTime())) throw new Error('Out of range.');
  return d;
}

// ---------- regex explainer ----------
const ESC: Record<string, string> = {
  d: 'a digit (0-9)', D: 'a non-digit', w: 'a word character (letter, digit, _)', W: 'a non-word character', s: 'whitespace', S: 'non-whitespace',
  b: 'a word boundary', B: 'a non-boundary', n: 'a newline', t: 'a tab', r: 'a carriage return',
};
export function explainRegex(p: string): { token: string; text: string }[] {
  const out: { token: string; text: string }[] = [];
  let i = 0;
  const quant = () => {
    const m = /^(\*|\+|\?|\{\d+(,\d*)?\})(\?)?/.exec(p.slice(i));
    if (!m) return '';
    i += m[0].length;
    const q = m[1] === '*' ? 'zero or more times' : m[1] === '+' ? 'one or more times' : m[1] === '?' ? 'optionally' : m[2] === undefined ? `exactly ${m[1].slice(1, -1)} times` : m[2] === ',' ? `${m[1].slice(1, -2)} or more times` : `between ${m[1].slice(1, -1).replace(',', ' and ')} times`;
    return ` — ${q}${m[3] ? ' (lazy: as few as possible)' : ''}`;
  };
  while (i < p.length && out.length < 500) {
    const s = i;
    const c = p[i];
    let text: string;
    if (c === '\\') { const e = p[i + 1] ?? ''; i += 2; text = ESC[e] ? `Matches ${ESC[e]}` : /\d/.test(e) ? `Back-reference to group ${e}` : `Literal '${e}'`; }
    else if (c === '[') {
      let k = i + 1; if (p[k] === '^') k++; if (p[k] === ']') k++;
      while (k < p.length && p[k] !== ']') k += p[k] === '\\' ? 2 : 1;
      const body = p.slice(i + 1, k);
      i = Math.min(k + 1, p.length);
      text = k >= p.length ? 'Unclosed character class' : body.startsWith('^') ? `Any one character except: ${body.slice(1)}` : `Any one character from: ${body}`;
    } else if (c === '(') {
      const m = /^\((\?:|\?=|\?!|\?<=|\?<!|\?<\w+>)?/.exec(p.slice(i))!;
      i += m[0].length;
      text = !m[1] ? 'Start of capture group' : m[1] === '?:' ? 'Start of non-capturing group' : m[1] === '?=' ? 'Start of lookahead (must be followed by)' : m[1] === '?!' ? 'Start of negative lookahead (must not be followed by)' : m[1] === '?<=' ? 'Start of lookbehind' : m[1] === '?<!' ? 'Start of negative lookbehind' : `Start of named group ${m[1].slice(2, -1)}`;
    } else if (c === ')') { i++; text = 'End of group'; }
    else if (c === '|') { i++; text = 'OR: alternative to everything before it in this group'; }
    else if (c === '^') { i++; text = 'Start of line/string'; }
    else if (c === '$') { i++; text = 'End of line/string'; }
    else if (c === '.') { i++; text = 'Any character except newline'; }
    else { while (i < p.length && !/[\\[()|^$.*+?{]/.test(p[i])) i++; if (i === s) i++; if (i - s > 1 && /[*+?{]/.test(p[i] ?? '')) i--; const lit = p.slice(s, i); text = `Literal text '${lit}'`; }
    text += quant();
    out.push({ token: p.slice(s, i), text });
  }
  return out;
}

export const MAX_CSS = 200_000;

/** Splits CSS into strings, comments and plain text in one linear pass (no regex backtracking). */
function cssTokens(src: string): { kind: 'str' | 'comment' | 'text'; v: string }[] {
  if (src.length > MAX_CSS) throw new Error(`Input is longer than ${MAX_CSS.toLocaleString()} characters.`);
  const out: { kind: 'str' | 'comment' | 'text'; v: string }[] = [];
  let i = 0, text = '';
  const flush = () => { if (text) { out.push({ kind: 'text', v: text }); text = ''; } };
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) throw new Error('Unclosed comment.');
      flush(); out.push({ kind: 'comment', v: src.slice(i, end + 2) }); i = end + 2;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; if (src[j] === '\n') throw new Error('Unclosed string.'); j++; }
      if (j >= src.length) throw new Error('Unclosed string.');
      flush(); out.push({ kind: 'str', v: src.slice(i, j + 1) }); i = j + 1;
    } else { text += c; i++; }
  }
  flush();
  return out;
}

/** Removes comments (except `/*! ... *\/` license comments) and unneeded whitespace. Content of strings is never changed. */
export function minifyCss(src: string): string {
  let out = '';
  for (const t of cssTokens(src)) {
    if (t.kind === 'comment') { if (t.v.startsWith('/*!')) out += t.v; continue; }
    if (t.kind === 'str') { out += t.v; continue; }
    let s = t.v.replace(/\s+/g, ' ');
    s = s.replace(/ ?([{};,>]) ?/g, '$1').replace(/: /g, ':');
    out += s;
  }
  // The space before `:` is kept: in a selector, `a :hover` differs from `a:hover`.
  return out.replace(/;}/g, '}').trim();
}

/** Puts each rule and declaration on its own line, indented. */
export function formatCss(src: string, indent = 2): string {
  const pad = (n: number) => ' '.repeat(indent * Math.max(n, 0));
  let depth = 0, line = '';
  const lines: string[] = [];
  const push = () => { const t = line.trim(); if (t) lines.push(pad(depth) + t); line = ''; };
  for (const t of cssTokens(src)) {
    if (t.kind === 'str') { line += t.v; continue; }
    if (t.kind === 'comment') { push(); line = t.v; push(); continue; }
    for (const ch of t.v.replace(/\s+/g, ' ')) {
      if (ch === '{') { line = line.trim() + ' {'; push(); depth++; }
      else if (ch === '}') { if (line.trim() && !line.trim().endsWith(';')) line = line.trim() + ';'; push(); depth--; line = '}'; push(); }
      else if (ch === ';') { line = line.trim() + ';'; push(); }
      else line += ch;
    }
  }
  push();
  if (depth !== 0) throw new Error(depth > 0 ? 'Missing closing brace.' : 'Unexpected closing brace.');
  return lines.map(l => l.replace(/\s*:\s*(?=[^;{]*;$)/, ': ')).join('\n');
}

export const MAX_YAML = 200_000;

/**
 * Parses YAML 1.2 (all documents) and returns JSON, or turns JSON into YAML.
 * Alias expansion is capped to stop "billion laughs" inputs; custom tags are not executed.
 */
export async function convertYaml(src: string, to: 'json' | 'yaml', indent = 2): Promise<{ text: string; documents: number }> {
  if (src.length > MAX_YAML) throw new Error(`Input is longer than ${MAX_YAML.toLocaleString()} characters.`);
  const YAML = await import('yaml');
  if (to === 'yaml') return { text: YAML.stringify(JSON.parse(src), { indent }), documents: 1 };
  const docs = YAML.parseAllDocuments(src, { uniqueKeys: true, prettyErrors: true });
  if (!Array.isArray(docs)) throw new Error('Could not parse the input.');
  for (const d of docs) {
    const e = d.errors[0];
    if (e) throw new Error(e.message);
  }
  const values = docs.map(d => d.toJS({ maxAliasCount: 100 }));
  return { text: JSON.stringify(values.length === 1 ? values[0] : values, null, indent), documents: values.length };
}

export const MAX_TOML = 200_000;

function rejectNull(v: unknown, path = '$'): void {
  if (v === null) throw new Error(`TOML has no null (at ${path}). Remove the key or give it a value.`);
  if (typeof v === 'object') for (const [k, x] of Object.entries(v as object)) rejectNull(x, `${path}.${k}`);
}

/** Parses TOML and returns JSON, or turns a JSON object into TOML. Dates, `inf` and `nan` become JSON strings. */
export async function convertToml(src: string, to: 'json' | 'toml', indent = 2): Promise<string> {
  if (src.length > MAX_TOML) throw new Error(`Input is longer than ${MAX_TOML.toLocaleString()} characters.`);
  const TOML = await import('smol-toml');
  if (to === 'json') {
    // JSON.stringify would silently turn inf and nan into null.
    return JSON.stringify(TOML.parse(src), (_k, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v).replace('Infinity', 'inf').replace('NaN', 'nan') : v), indent);
  }
  const value: unknown = JSON.parse(src);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('A TOML document must be an object at the top level.');
  rejectNull(value);
  return TOML.stringify(value);
}
