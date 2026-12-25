/** Explains commands, answers, redis.conf and sentinel.conf of Redis, and finds mistakes in them. */
import { Builder, code, type Out } from './builder';
import { lua } from './lua';
import { near } from './near';
import { ARGS, CATEGORIES, COMMANDS, ERRORS, EVENTS, OLD_SETTINGS, SENTINEL, SETTINGS, SETTING_VALUES, TOKENS, type RedisCommand } from './redisdata';
import type { RiskTag, SyntaxKind, SyntaxNode } from './types';

/* ---- Words ---- */

export interface RedisWord { value: string; raw: string; start: number; end: number; quoted: boolean }

/** Reads words as Redis does. Quotes can begin inside of a word; after the closing quote, the word must end. `bad` is the place of a mistake. */
export function readWords(src: string, from: number, to: number): { words: RedisWord[]; bad?: { message: string; start: number; end: number } } {
  const words: RedisWord[] = [];
  let i = from;
  for (;;) {
    while (i < to && /\s/.test(src[i])) i++;
    if (i >= to) return { words };
    const start = i;
    let value = '', quote = '', quoted = false;
    for (; i < to; i++) {
      const c = src[i];
      if (quote === '"' && c === '\\' && i + 1 < to) {
        const hex = /^x([\da-f]{2})/i.exec(src.slice(i + 1, i + 4));
        if (hex) { value += String.fromCharCode(parseInt(hex[1], 16)); i += 3; } else { const n = src[++i]; value += { n: '\n', r: '\r', t: '\t', b: '\b', a: '\x07' }[n] ?? n; }
      } else if (quote === "'" && c === '\\' && src[i + 1] === "'") { value += "'"; i++; }
      else if (quote && c === quote) {
        if (i + 1 < to && !/\s/.test(src[i + 1])) return { words, bad: { message: 'After the closing quote, a space is needed.', start, end: i + 2 } };
        i++; quote = ''; break;
      } else if (!quote && (c === '"' || c === "'")) { quote = c; quoted = true; }
      else if (!quote && /\s/.test(c)) break;
      else value += c;
    }
    if (quote) return { words, bad: { message: `The closing ${code(quote)} is missing.`, start, end: to } };
    words.push({ value, raw: src.slice(start, i), start, end: i, quoted });
  }
}

/* ---- Grammar ---- */

type G = { t: 'seq'; items: G[] } | { t: 'tok'; v: string } | { t: 'arg'; type: string; name: string } | { t: 'opt'; g: G } | { t: 'rep'; g: G } | { t: 'alt'; gs: G[] };
const cache = new Map<string, G>();
function grammar(text: string): G {
  const old = cache.get(text);
  if (old) return old;
  const parts = text.match(/<[^>]*>|\)\+|[[\](){}|]|[^\s[\](){}|<>]+/g) ?? [];
  let i = 0;
  const seq = (stop: RegExp): G => {
    const items: G[] = [];
    while (i < parts.length && !stop.test(parts[i])) {
      const p = parts[i++];
      if (p === '[') { items.push({ t: 'opt', g: seq(/^\]$/) }); i++; }
      else if (p === '(') { items.push({ t: 'rep', g: seq(/^\)\+$/) }); i++; }
      else if (p === '{') { const gs: G[] = []; do gs.push(seq(/^[|}]$/)); while (parts[i++] === '|'); items.push({ t: 'alt', gs }); }
      else if (p[0] === '<') { const m = /^<([!#%?@]?)(.*)>$/.exec(p)!; items.push({ t: 'arg', type: m[1], name: m[2] }); }
      else items.push({ t: 'tok', v: p.toUpperCase() });
    }
    return items.length === 1 ? items[0] : { t: 'seq', items };
  };
  const g = seq(/^$/);
  cache.set(text, g);
  return g;
}
interface First { toks: Set<string>; args: { type: string; name: string }[]; empty: boolean }
const firsts = new WeakMap<G, First>(), mins = new WeakMap<G, number>();
/** Words with which a part can begin. */
function first(g: G): First {
  let f = firsts.get(g);
  if (f) return f;
  f = { toks: new Set(), args: [], empty: false };
  const join = (x: First) => { x.toks.forEach(t => f!.toks.add(t)); f!.args.push(...x.args); };
  if (g.t === 'tok') f.toks.add(g.v);
  else if (g.t === 'arg') f.args.push(g);
  else if (g.t === 'opt') { join(first(g.g)); f.empty = true; }
  else if (g.t === 'rep') { join(first(g.g)); f.empty = first(g.g).empty; }
  else if (g.t === 'alt') for (const x of g.gs) { join(first(x)); f.empty ||= first(x).empty; }
  else { f.empty = true; for (const x of g.items) { join(first(x)); if (!first(x).empty) { f.empty = false; break; } } }
  firsts.set(g, f);
  return f;
}
function min(g: G): number {
  let n = mins.get(g);
  if (n !== undefined) return n;
  n = g.t === 'opt' ? 0 : g.t === 'rep' ? min(g.g) : g.t === 'seq' ? g.items.reduce((a, x) => a + min(x), 0) : g.t === 'alt' ? Math.min(...g.gs.map(min)) : 1;
  mins.set(g, n);
  return n;
}
function allTokens(g: G, out = new Set<string>()): Set<string> {
  if (g.t === 'tok') out.add(g.v); else if (g.t === 'seq') g.items.forEach(x => allTokens(x, out)); else if (g.t === 'alt') g.gs.forEach(x => allTokens(x, out)); else if (g.t === 'opt' || g.t === 'rep') allTokens(g.g, out);
  return out;
}
/** Form of a command for people. */
export function formOf(name: string): string {
  const c = COMMANDS.get(name);
  return c ? `${name} ${c.syntax.replace(/<[!#%?@]?([^>]*)>/g, (_, x: string) => x.replace(/^(pop|lrem|rand|scan)count$/, 'count').replace(/-(range|block|ms|bits)$/, '').replace(/^z(start|stop)$/, '$1').replace(/^(id|lex|score)(min|max)$/, '$2').replace(/^id(read|group|start)$/, 'id').replace('indexname', 'index')).replace(/\(([^()\s]+)\)\+/g, '$1 …').replace(/\)\+/g, ' …)')}`.trim() : name;
}
const short = (s: string, n = 78) => s.length > n ? `${s.slice(0, s.lastIndexOf(' ', n))} …` : s;

const INT = /^[+-]?\d+$/, FLOAT = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$|^[+-]?inf(inity)?$/i;
/** A text that stands for something else, as in an example. */
const HOLE = /<[^<>]+>|\{\{|…|\.\.\./;
const isBlank = (v: string) => HOLE.test(v) || /^\{[\w-]+\}$|\$[\w({]|`|%\w+%|^\[.*\]$/.test(v) || ARGS.has(v.replace(/_/g, '-')) || /^(n|min|max|start|stop|end|seconds|milliseconds|count|score|key|value|port|index|timestamp|cursor|numkeys)$/i.test(v);
function fits(type: string, v: string): boolean {
  if (type === '#' || type === '@') return INT.test(v) || isBlank(v);
  if (type === '%') return FLOAT.test(v) || isBlank(v);
  return true;
}

interface Got { name: string; type: string; w: RedisWord; /** The fixed word before. */ after: string }
interface Issue { severity: 'error' | 'warning' | 'info'; message: string; start: number; end: number }
interface Matched { got: Got[]; toks: Map<string, RedisWord>; marks: { w: RedisWord; g?: Got; tok?: string; after?: string }[]; issues: Issue[]; ok: boolean }

/** Compares the words after a command with its grammar. Every word is looked at once, so the time is limited. */
function match(g: G, words: RedisWord[], whole: RedisWord): Matched {
  const m: Matched = { got: [], toks: new Map(), marks: [], issues: [], ok: false };
  let i = 0, after = '', lastNumber: Got | undefined;
  const fail = (message: string, w = words[Math.min(i, words.length - 1)] ?? whole) => { m.issues.push({ severity: 'error', message, start: w.start, end: w.end }); return false; };
  const up = () => i < words.length ? words[i].value.toUpperCase() : '';
  const missing = (what: string) => fail(`Something is missing at the end: ${what}`, words.at(-1) ?? whole);
  const text = (x: G): string => { const f = first(x); return f.args.length ? ARGS.get(f.args[0].name) ?? f.args[0].name : [...f.toks].slice(0, 8).map(code).join(', ') + '.'; };
  const union = (...s: Set<string>[]) => { const o = new Set<string>(); for (const x of s) for (const t of x) o.add(t); return o; };

  const run = (x: G, limit: number, stops: Set<string>, rest: number, count?: { n: number; words: boolean; from: Got }): boolean => {
    if (x.t === 'seq') return sequence(x.items, limit, stops, rest);
    if (count?.n === 0) return true;
    if (x.t === 'opt') return i < limit ? run(x.g, limit, stops, rest, count) : true;
    if (i >= limit) return limit < words.length ? fail(`Here, something is missing: ${text(x)}`) : missing(text(x));
    const w = words[i];
    if (x.t === 'tok') {
      if (up() !== x.v) return fail(`Here, ${code(x.v)} must stand.${near(up(), [x.v])}`);
      m.toks.set(x.v, w); m.marks.push({ w, tok: x.v, after }); after = x.v; i++;
      return true;
    }
    if (x.t === 'arg') {
      const g: Got = { name: x.name, type: x.type, w, after };
      if (!fits(x.type, w.value)) m.issues.push({ severity: 'error', message: x.type === '%' ? `Here, a number is needed: ${ARGS.get(x.name)}` : `Here, a whole number is needed: ${ARGS.get(x.name)}`, start: w.start, end: w.end });
      if (x.type === '#') lastNumber = g;
      m.got.push(g); m.marks.push({ w, g }); i++;
      return true;
    }
    if (x.t === 'alt') {
      const g = x.gs.find(a => first(a).toks.has(up())) ?? x.gs.find(a => first(a).args.some(y => fits(y.type, w.value)));
      if (g) return run(g, limit, stops, rest);
      const f = first(x), list = [...f.toks];
      return fail(`Here, ${list.length > 1 ? 'one of these must stand: ' : 'this must stand: '}${list.slice(0, 12).map(code).join(', ')}.${near(up(), list)}`);
    }
    // Repeated part.
    const own = first(x.g), one = Math.max(1, min(x.g));
    if (count) {
      const end = count.words ? i + count.n : Infinity;
      if (count.words && end > limit) return fail(`The number is ${count.n}, but only ${limit - i} ${limit - i === 1 ? 'word follows' : 'words follow'}.`, count.from.w);
      for (let n = 0; count.words ? i < end : n < count.n; n++) {
        if (i >= limit) return fail(`The number is ${count.n}, but only ${n} ${n === 1 ? 'follows' : 'follow'}.`, count.from.w);
        if (!own.toks.size && n && stops.has(up()) && words[i].value === up() && !words[i].quoted) return fail(`The number is ${count.n}, but ${code(up())} already follows after ${n}.`, count.from.w);
        if (!run(x.g, count.words ? end : limit, stops, 0)) return false;
      }
      return true;
    }
    for (let n = 0; i < limit && (!n || limit - i >= rest + 1 && !(limit - i < rest + one && rest)); n++) {
      if (n && (own.args.length ? stops.has(up()) && !own.toks.has(up()) : !own.toks.has(up()))) break;
      if (!run(x.g, limit, union(stops, own.toks), rest)) return false;
    }
    return true;
  };

  const sequence = (items: G[], limit: number, stops: Set<string>, rest: number): boolean => {
    let count: { n: number; words: boolean; from: Got } | undefined;
    for (let k = 0; k < items.length; k++) {
      const g = items[k];
      if (g.t === 'opt' && !(count && g.g.t === 'rep')) {
        let e = k;
        while (e < items.length && items[e].t === 'opt') e++;
        const group = items.slice(k, e), later = items.slice(e), need = later.reduce((a, x) => a + min(x), 0) + rest;
        const next = first({ t: 'seq', items: later }), known = union(stops, ...group.map(x => first(x).toks), next.toks), used = new Set<G>();
        while (limit - i > (next.toks.has(up()) ? Infinity : need)) {
          let c = group.find(x => !used.has(x) && first(x).toks.has(up()));
          if (!c && group.some(x => used.has(x) && first(x).toks.has(up()) && first(x).toks.size)) {
            const same = m.toks.has(up());
            return fail(same ? `${code(up())} stands here twice.` : `${code(up())} does not go together with an option before it.`);
          }
          if (!c) { const open = group.find(x => !used.has(x) && first(x).args.length); if (open && !stops.has(up()) && first(open).args.some(y => fits(y.type, words[i].value)) && limit - i - need >= min((open as { g: G }).g)) c = open; }
          if (!c) break;
          used.add(c);
          if (!run((c as { g: G }).g, limit, known, 0)) return false;
        }
        k = e - 1; continue;
      }
      const later = items.slice(k + 1), need = later.reduce((a, x) => a + min(x), 0) + rest, inner = g.t === 'opt' ? g.g : g;
      // XREAD: first all streams, then as many IDs.
      const twin = later[0];
      if (g.t === 'rep' && twin?.t === 'rep' && g.g.t === 'arg' && twin.g.t === 'arg' && !count) {
        const left = limit - i;
        if (left < 2 || left % 2) return left ? fail(`Each stream needs an ID. First come all streams, then all IDs in the same order.`, words[limit - 1]) : missing(text(g));
        for (const [r, n] of [[g, left / 2], [twin, left / 2]] as const) for (let j = 0; j < n; j++) if (!run(r.g, limit, new Set(), 0)) return false;
        k++; continue;
      }
      if (!run(inner, limit, union(stops, first({ t: 'seq', items: later }).toks), need, inner.t === 'rep' ? count : undefined)) return false;
      count = undefined;
      // A number that says how many words or groups follow.
      const next = later[0], body = next?.t === 'opt' ? next.g : next;
      if (g.t === 'arg' && g.type === '#' && body?.t === 'rep' && lastNumber && /^(num|nargs|nprop|count)/.test(g.name) && INT.test(lastNumber.w.value)) {
        const n = Number(lastNumber.w.value);
        if (n < 0 || n > 1e6) return fail('This number is not possible here.', lastNumber.w);
        count = { n, words: /^(nargs|num_fields|count|nproperties)$/.test(g.name), from: lastNumber };
      }
    }
    return true;
  };

  m.ok = run(g, words.length, new Set(), 0);
  if (m.ok && i < words.length) {
    m.ok = false;
    const u = up(), list = allTokens(g);
    const counted = m.got.findLast(x => x.type === '#' && /^num/.test(x.name));
    if (list.has(u)) fail(m.toks.has(u) ? `${code(u)} stands here twice.` : `${code(u)} is in the wrong place, or does not go together with an option before it.`);
    else fail(`This is too much here.${/^[a-z_-]{2,}$/i.test(u) ? near(u, list) : ''}${counted ? ` Does the number ${code(counted.w.value)} fit?` : /^["']/.test(words[i].raw) || words.length - i < 2 ? '' : ' A value with spaces needs quotes.'}`);
  }
  // Rest that nobody explained.
  for (; i < words.length; i++) m.marks.push({ w: words[i] });
  return m;
}

/* ---- Meaning of the arguments ---- */

const plural = (n: number, one: string) => `${Math.round(n * 10) / 10} ${one}${n === 1 ? '' : 's'}`;
/** Length of time for people. */
export function spanText(seconds: number): string {
  const a = Math.abs(seconds);
  for (const [n, name] of [[31536000, 'year'], [86400, 'day'], [3600, 'hour'], [60, 'minute']] as const) if (a >= n && Number.isInteger(a / n * 10)) return plural(a / n, name);
  if (a >= 86400) return `about ${plural(Math.round(a / 86400), 'day')}`;
  if (a >= 3600) return `about ${plural(Math.round(a / 3600), 'hour')}`;
  return plural(a, 'second');
}
const dateText = (ms: number) => { const d = new Date(ms); return isNaN(+d) ? '' : `${d.toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'long', timeStyle: 'short' })} UTC`; };
const KIND: Record<string, string> = { string: 'value', list: 'list', set: 'set', zset: 'sorted set', hash: 'hash', stream: 'stream', array: 'array', json: 'JSON document', timeseries: 'time series', vectorset: 'vector set', bloom: 'Bloom filter', cuckoo: 'cuckoo filter', cms: 'count-min sketch', topk: 'top-k list', tdigest: 't-digest' };
const SECONDS = /^(EX|EXPIRE|SETEX|HEXPIRE|SEXPIRE|TEMPORARY)$/, MILLIS = /^(PX|PEXPIRE|PSETEX|HPEXPIRE|SPEXPIRE|BLOCK|MIGRATE|TIMEOUT|RETENTION)$/;

function argText(g: Got, cmd: RedisCommand): { text: string; kind: SyntaxKind; issue?: Omit<Issue, 'start' | 'end'> } {
  const v = g.w.value, n = Number(v), base = ARGS.get(g.name) ?? 'Argument.', is = INT.test(v);
  const at = g.after && !cmd.name.startsWith(g.after) ? g.after : cmd.name.split(' ')[0];
  if (HOLE.test(v)) return { text: `Placeholder. ${base}`, kind: 'placeholder' };
  if (g.type === '!') {
    const glob = /[*?]/.test(v) && !g.w.quoted && !/^X/.test(cmd.name);
    return { text: `${/^(key|key1|key2)$/.test(g.name) && KIND[cmd.type] ? `Key of the ${KIND[cmd.type]}.` : base}${/\{[^}]+\}/.test(v) ? ' In a cluster, only the part in braces decides about the node.' : ''}`, kind: 'identifier', ...glob ? { issue: { severity: 'warning', message: `${code(cmd.name)} does not know patterns: ${code(v)} is an exact name here. Search with ${code('SCAN')} first.` } } : {} };
  }
  if (g.type === '?') return { text: `${base}${/[*?[]/.test(v) ? ` ${globText(v)}` : v === '#' ? '' : ' Without a wildcard, it must fit exactly.'}`, kind: 'glob' };
  if (g.type === '@' && is) {
    const milli = /milli/.test(g.name), ms = milli ? n : n * 1000;
    if (milli ? n > 0 && n < 1e11 : n > 1e11) return { text: base, kind: 'number', issue: { severity: 'warning', message: milli ? 'This looks like seconds, but here milliseconds are needed.' : 'This looks like milliseconds, but here seconds are needed.' } };
    return { text: `${base} ${dateText(ms)}.`, kind: 'number' };
  }
  if (g.name === 'cursor') return { text: v === '0' ? '`0` begins from the start. Use the number from the answer for the next step, until it is `0` again.' : base, kind: 'number' };
  if (/^(start-range|end-range|zstart|zstop|index)$/.test(g.name) && is) return { text: `${g.name === 'start-range' || g.name === 'zstart' ? 'Start: the ' : g.name === 'index' ? 'Position: the ' : 'End, included: the '}${n >= 0 ? n === 0 ? 'first' : ordinal(n + 1) : n === -1 ? 'last' : `${ordinal(-n)} from the end`}.`, kind: 'number' };
  if (/^(zstart|zstop|lexmin|lexmax|scoremin|scoremax)$/.test(g.name)) return { text: rangeText(v, /start|min/.test(g.name)) || base, kind: is ? 'number' : 'argument' };
  if (g.name === 'timeout-block' || g.name === 'milliseconds-block') return { text: n === 0 && FLOAT.test(v) ? 'Waits for ever.' : FLOAT.test(v) ? `Waits at most ${spanText(g.name === 'timeout-block' ? n : n / 1000)}.` : base, kind: 'number' };
  const time = /second|time|ttl|idle|retention|^ms$|duration/i.test(g.name);
  if (g.type === '#' && is && time && SECONDS.test(at)) return { text: `${base} ${spanText(n)}.`, kind: 'number' };
  if (g.type === '#' && is && time && (MILLIS.test(at) || /^milliseconds$|^retention|^bucketDuration$/.test(g.name))) return { text: `${base} ${spanText(n / 1000)}.`, kind: 'number' };
  if (g.name === 'lremcount' && is) return { text: n ? `Removes ${n === 1 || n === -1 ? 'the first hit' : `${Math.abs(n)} hits`}, from the ${n > 0 ? 'front' : 'end'}.` : 'Removes all hits.', kind: 'number' };
  if (g.name === 'randcount' && n < 0) return { text: `${-n} times. The same can come several times.`, kind: 'number' };
  if (/slot/.test(g.name) && is && (n < 0 || n > 16383)) return { text: base, kind: 'number', issue: { severity: 'error', message: 'Hash slots go from 0 to 16383.' } };
  if (g.name === 'encoding' && !/^[ui]\d+$/.test(v) && !isBlank(v)) return { text: base, kind: 'argument', issue: { severity: 'error', message: 'Here stands the type of a number, such as `u8` or `i16`.' } };
  if (g.name === 'encoding' && /^\w\d+$/.test(v)) { const b = Number(v.slice(1)), bad = b < 1 || b > (v[0] === 'u' ? 63 : 64); return { text: `Number with ${b} bits${v[0] === 'u' ? ', never negative' : ', with sign'}.`, kind: 'type', ...bad ? { issue: { severity: 'error', message: `${code('u')} goes up to 63 bits, ${code('i')} up to 64.` } } : {} }; }
  if (g.name === 'offset-bits' && /^#\d+$/.test(v)) return { text: `The ${ordinal(Number(v.slice(1)) + 1)} number of this width.`, kind: 'number' };
  if (g.name === 'type' && KIND[v.toLowerCase()]) return { text: `Only ${KIND[v.toLowerCase()].replace(/hash$/, 'hashe').replace(/y$/, 'ie')}s.`, kind: 'type' };
  if (/^(id(min|max|read|group|start)?|last-id)$/.test(g.name)) {
    if (v === '$') return { text: 'Only messages that come from now on.', kind: 'argument' };
    if (v === '>') return { text: 'Messages that no consumer has yet.', kind: 'argument' };
    if (v === '-' || v === '+') return { text: v === '-' ? 'The very first message.' : 'The very last message.', kind: 'argument' };
    if (v === '0' || v === '0-0') return { text: g.name === 'idgroup' ? 'All messages of this consumer that are not confirmed, from the start.' : 'From the very beginning.', kind: 'number' };
    const t = /^\(?(\d{12,14})(-(\d+|\*))?$/.exec(v);
    if (t) return { text: `${base} Time: ${dateText(Number(t[1]))}.`, kind: 'number' };
    if (!/^\(?\d+(-(\d+|\*))?$/.test(v) && !isBlank(v) && !/^id\d*$/i.test(v)) return { text: base, kind: 'argument', issue: { severity: 'error', message: `${code(v)} is no ID of a message. An ID has the form ${code('1766656800000-0')}.` } };
  }
  if (/^(json|json-value|attributes)$/.test(g.name)) {
    let ok = true;
    try { JSON.parse(v); } catch { ok = isBlank(v) && !/[{}]/.test(v) || /\.\.\.|…/.test(v); }
    return { text: base, kind: 'string', ...ok ? {} : { issue: { severity: 'error', message: `This is no valid JSON. Texts need double quotes, and the whole value single quotes: ${code("'\"text\"'")} or ${code("'{\"a\": 1}'")}.` } } };
  }
  return { text: base, kind: FLOAT.test(v) ? 'number' : g.w.quoted ? 'string' : 'argument' };
}
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
function rangeText(v: string, low: boolean): string {
  if (v === '-' || v === '+') return v === '-' ? 'The very first.' : 'The very last.';
  if (/^[[(][^\d]/.test(v) && !/^\([+-]?inf/i.test(v) || v[0] === '[') return `${low ? 'From' : 'Up to'} ${code(v.slice(1))}, ${v[0] === '[' ? 'included' : 'without it'}.`;
  if (/^[+-]?inf$/i.test(v)) return v[0] === '-' ? 'No lower limit.' : 'No upper limit.';
  const m = /^(\(?)([+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?)$/i.exec(v);
  return m ? `${low ? m[1] ? 'More than' : 'At least' : m[1] ? 'Less than' : 'At most'} ${m[2]}.` : '';
}
/** What a pattern of Redis finds. */
export function globText(v: string): string {
  if (v === '*') return '`*` fits everything.';
  const m = /^([^*?[\\]+)\*$/.exec(v);
  if (m) return `Everything that begins with ${code(m[1])}.`;
  const e = /^\*([^*?[\\]+)(\*?)$/.exec(v);
  if (e) return `Everything that ${e[2] ? 'contains' : 'ends with'} ${code(e[1])}.`;
  return `${v.includes('*') ? '`*` stands for any text. ' : ''}${v.includes('?') ? '`?` stands for one sign. ' : ''}${/\[[^\]]+\]/.test(v) ? '`[…]` stands for one of these signs.' : ''}`.trim();
}
/** Does a name fit a pattern? Works without regular expressions, so that no pattern makes it slow. */
export function globFits(p: string, s: string): boolean {
  let row = new Array<boolean>(s.length + 1).fill(false); row[0] = true;
  for (let i = 0; i < p.length; i++) {
    const next = new Array<boolean>(s.length + 1).fill(false);
    if (p[i] === '*') { next[0] = row[0]; for (let k = 1; k <= s.length; k++) next[k] = row[k] || next[k - 1]; }
    else {
      let test: (c: string) => boolean;
      const close = p[i] === '[' ? p.indexOf(']', i + 1) : -1;
      if (close > 0) {
        const set = p.slice(i + 1, close), not = set[0] === '^', body = not ? set.slice(1) : set;
        test = c => { let hit = false; for (let k = 0; k < body.length; k++) if (body[k + 1] === '-' && k + 2 < body.length) { const [a, b] = [body[k], body[k + 2]].sort(); hit ||= c >= a && c <= b; k += 2; } else hit ||= body[k] === c; return hit !== not; };
        i = close;
      } else if (p[i] === '?') test = () => true;
      else { if (p[i] === '\\' && i + 1 < p.length) i++; const c = p[i]; test = x => x === c; }
      for (let k = 1; k <= s.length; k++) next[k] = row[k - 1] && test(s[k - 1]);
    }
    row = next;
  }
  return row[s.length];
}

/* ---- Rules for users ---- */

const ACL_WORDS: Record<string, string> = {
  on: 'The user can log in.', off: 'The user cannot log in. Open connections stay.', nopass: 'The user needs no password.', resetpass: 'Deletes all passwords. Then the user cannot log in until there is a new one.',
  allkeys: 'All keys.', resetkeys: 'Takes away all keys.', allchannels: 'All channels.', resetchannels: 'Takes away all channels.', allcommands: 'All commands.', nocommands: 'No commands.',
  reset: 'Takes away everything: passwords, keys, channels and commands. The user is turned off.', clearselectors: 'Deletes all extra rules in parentheses.', 'sanitize-payload': 'Checks data of `RESTORE` thoroughly.', 'skip-sanitize-payload': 'Does not check data of `RESTORE`.',
};
export function aclRule(v: string): { text: string; bad?: string; secret?: boolean } | undefined {
  const low = v.toLowerCase();
  if (Object.hasOwn(ACL_WORDS, low)) return { text: ACL_WORDS[low] };
  if (v[0] === '>') return { text: 'Adds this password.', secret: true };
  if (v[0] === '<') return { text: 'Deletes this password.', secret: true };
  if (v[0] === '#' || v[0] === '!') return { text: v[0] === '#' ? 'Adds a password as a SHA-256 number.' : 'Deletes the password with this SHA-256 number.', ...!/^.[\da-f]{64}$/.test(v) && !isBlank(v) ? { bad: 'Here, a SHA-256 number with 64 lowercase hex digits is needed.' } : {} };
  if (v[0] === '~') return { text: `The user can use these keys. ${globText(v.slice(1)) || `Only the key ${code(v.slice(1))}.`}` };
  const r = /^%([rw]{1,2})~(.*)$/i.exec(v);
  if (r) return { text: `The user can ${r[1].length > 1 ? 'read and write' : /r/i.test(r[1]) ? 'only read' : 'only write'} these keys. ${globText(r[2]) || `Only the key ${code(r[2])}.`}` };
  if (v[0] === '&') return { text: `The user can use these channels. ${globText(v.slice(1)) || `Only the channel ${code(v.slice(1))}.`}` };
  const c = /^([+-])(@?)([\w.-]+)(?:\|([\w-]+))?$/.exec(v);
  if (c) {
    const [, sign, group, name, sub] = c, verb = sign === '+' ? 'Allows' : 'Forbids';
    if (group) { const t = CATEGORIES.get(name.toLowerCase()); return t ? { text: `${verb}: ${t[0].toLowerCase()}${t.slice(1)}` } : { text: `${verb} a group of commands.`, bad: `There is no group ${code(`@${name}`)}.${near(`@${name.toLowerCase()}`, [...CATEGORIES.keys()].map(k => `@${k}`))}` }; }
    const full = (sub ? `${name} ${sub}` : name).toUpperCase(), known = COMMANDS.get(full) ?? (hasSubs(full) ? full : undefined);
    return known ? { text: `${verb} ${code(full)}${typeof known === 'string' ? ' with all its actions' : ''}.` } : { text: `${verb} a command.`, bad: `Redis has no command ${code(full)}.${near(full, COMMANDS.keys())} It could belong to a module.` };
  }
  return undefined;
}
function aclRules(b: Builder, words: RedisWord[], say: (severity: Issue['severity'], message: string, w: { start: number; end: number }) => void, risks: Set<RiskTag>, starts = false) {
  let on = !starts, pass = false, keys = false, commands = false, depth = 0;
  for (const w of words) {
    let v = w.value;
    if (v.startsWith('(')) { depth++; v = v.slice(1); }
    const closes = depth > 0 && v.endsWith(')'); if (closes) v = v.slice(0, -1);
    const r = aclRule(v);
    if (r?.secret && !HOLE.test(w.raw)) { risks.add('privacy'); say('warning', 'The password stands here in plain text. It can stay in the history and in files. Better use a SHA-256 number with `#`.', w); }
    b.add(r ? 'argument' : 'unknown', w.start, w.end, `${w.value.startsWith('(') ? 'Begins a set of extra rules. ' : ''}${r?.text ?? 'Rule that CMDUS does not know.'}${closes ? ' End of the extra rules.' : ''}`, undefined, r ? 'verified' : 'unknown');
    if (r?.bad) say('error', r.bad, w);
    else if (!r && !isBlank(v)) say('error', 'This is no rule. Rules begin with `+`, `-`, `~`, `%`, `&`, `>`, `<` or `#`, or are words such as `on`.', w);
    if (closes) depth--;
    const low = v.toLowerCase();
    if (low === 'on') on = true;
    if (/^[>#]|^nopass$/.test(low)) pass = true;
    if (/^[~%]|^allkeys$/.test(low)) keys = true;
    if (/^\+|^allcommands$/.test(low)) commands = true;
    if (low === 'nopass') say('warning', 'With `nopass`, everybody can log in as this user.', w);
  }
  if (depth) say('error', `The ${code(')')} of the extra rules is missing.`, words.at(-1)!);
  if (starts && words.length && !words.some(w => HOLE.test(w.value.slice(1)))) {
    if (!on) say('info', 'New users are turned off. Add `on` so that this user can log in.', words[0]);
    else if (!pass) say('info', 'Without a password or `nopass`, a new user cannot log in.', words[0]);
    else if (commands !== keys) say('info', commands ? 'A new user cannot use any keys. Add keys, for example `~app:*`.' : 'A new user cannot use any commands. Add some, for example `+@read`.', words[0]);
  }
}

/* ---- Checks of commands ---- */

const SUBS = new Map<string, string[]>();
for (const n of COMMANDS.keys()) { const i = n.indexOf(' '); if (i > 0) SUBS.set(n.slice(0, i), [...SUBS.get(n.slice(0, i)) ?? [], n.slice(i + 1)]); }
const hasSubs = (n: string) => SUBS.has(n);
const SINGLE = [...new Set([...COMMANDS.keys()].map(k => k.split(' ')[0]))];

/** What is known from the lines before. */
interface State { types: Map<string, { type: string; by: string }>; ttl: Set<string>; multi?: { start: number; end: number }; last?: { name: string; key: string }; subscribed: boolean; resp3: boolean }
const DANGER: Record<string, string> = {
  FLUSHALL: 'This deletes all keys of all databases, at once and without a question.', FLUSHDB: 'This deletes all keys of this database, at once and without a question.',
  'CLUSTER RESET': 'The node forgets the cluster. A replica loses its data too.', 'FUNCTION FLUSH': 'This deletes all functions.', SWAPDB: 'All clients see the other data at once.',
  MONITOR: 'This shows every command of all clients, also private data, and can halve the speed. Do not leave it running.', DEBUG: 'This command is for developers of Redis. It can stop the server.',
};
const RISK: [RegExp, RiskTag][] = [
  [/^(FLUSHALL|FLUSHDB|CLUSTER RESET|SFLUSH|FUNCTION FLUSH|CLUSTER FLUSHSLOTS)$/, 'data-loss'],
  [/^(CONFIG (SET|REWRITE)|ACL (SETUSER|DELUSER|LOAD|SAVE)|MODULE (LOAD|LOADEX|UNLOAD)|REPLICAOF|SLAVEOF|FAILOVER|SHUTDOWN|DEBUG|CLUSTER (MEET|FORGET|FAILOVER|REPLICATE|SETSLOT|ADDSLOTS|DELSLOTS|ADDSLOTSRANGE|DELSLOTSRANGE|RESET|MIGRATION)|SENTINEL (SET|REMOVE|MONITOR|FAILOVER|RESET)|FUNCTION (LOAD|DELETE|FLUSH|RESTORE)|SCRIPT (KILL|FLUSH)|CLIENT KILL)$/, 'system-modification'],
  [/^(MIGRATE|REPLICAOF|SLAVEOF|CLUSTER MEET|FAILOVER)$/, 'network'], [/^(MONITOR|AUTH|ACL SETUSER)$/, 'privacy'],
];
const SWEEP: Record<string, string> = { HGETALL: 'HSCAN', SMEMBERS: 'SSCAN' };
const GENERIC = /^(my)?(key|list|set|zset|hash|stream|k|foo|bar)\d*$/i;

function check(cmd: RedisCommand, m: Matched, name: RedisWord, st: State, say: (severity: Issue['severity'], message: string, w?: { start: number; end: number }) => void) {
  const n = cmd.name, has = (t: string) => m.toks.has(t), arg = (a: string) => m.got.find(g => g.name === a), keys = m.got.filter(g => g.type === '!').map(g => g.w), key = keys[0], sample = m.got.some(g => HOLE.test(g.w.value));
  if (cmd.old) say('info', `This command is old. New code should use ${cmd.old.replace(/\s+/g, ' ').replace(/`([^`]*)`/g, (_, x) => code(x))}.`);
  const danger = DANGER[n];
  if (danger) say(n === 'SWAPDB' ? 'info' : 'warning', danger);
  if (n === 'KEYS') say('warning', `This goes through all keys and stops the server for all others in the meantime. In production, use ${code(`SCAN 0 MATCH ${m.got[0]?.w.value ?? '*'} COUNT 1000`)}.`);
  if (SWEEP[n]) say('info', `With many ${n === 'SMEMBERS' ? 'members' : 'fields'}, this stops the server for a moment. ${code(SWEEP[n])} reads them step by step.`);
  if (n === 'LRANGE' && arg('start-range')?.w.value === '0' && arg('end-range')?.w.value === '-1') say('info', 'This reads the whole list. For long lists, read only a part.');
  if (n === 'SHUTDOWN' && has('NOSAVE')) say('warning', 'All changes since the last save are lost.');
  if (n === 'SHUTDOWN' && has('ABORT') && m.toks.size > 1) say('error', '`ABORT` stands alone.');
  if (n === 'SAVE') say('warning', 'This stops the server for all others until everything is saved. `BGSAVE` saves in the background.');
  if (n === 'SCRIPT FLUSH') say('info', 'Programs that use `EVALSHA` get the error `NOSCRIPT` afterwards and must send their scripts again.');
  if (n === 'REPLICAOF' && !has('NO')) say('warning', 'This server deletes all its own data and takes the data of the master.');
  if (n === 'BGREWRITEAOF' || n === 'BGSAVE') say('info', 'The copy of the process needs extra memory, in the worst case as much as the data.');
  if (n === 'AUTH' || n === 'HELLO' && has('AUTH')) say('info', 'The password stands here in plain text. `redis-cli --askpass` asks for it.', arg('password')?.w);
  // Lifetimes
  const secs = arg('seconds') ?? arg('milliseconds'), amount = secs && INT.test(secs.w.value) ? Number(secs.w.value) : NaN;
  if (amount <= 0 && /^P?EXPIRE$/.test(n)) say('warning', 'A lifetime of 0 or less deletes the key at once.', secs!.w);
  else if (amount <= 0 && /^(SET|SETEX|PSETEX|GETEX)$/.test(n)) say('error', 'The lifetime must be larger than 0.', secs!.w);
  if (n === 'SET' && has('NX') && has('GET') && !sample) say('info', 'Together with `NX`, `GET` needs Redis 7.0 or newer.');
  if (n === 'SET' && key && !GENERIC.test(key.value) && st.ttl.has(key.value) && !['EX', 'PX', 'EXAT', 'PXAT', 'KEEPTTL'].some(has)) say('warning', 'This removes the lifetime that the key has. Add `KEEPTTL` to keep it.');
  if (/^P?EXPIRE$/.test(n) && key && st.last?.key === key.value && /^(SETNX|SET NX)$/.test(st.last.name)) say('warning', `If the program ends between the two commands, the key stays for ever. Use one command: ${code(`SET ${key.raw} … NX ${n === 'EXPIRE' ? 'EX' : 'PX'} ${secs?.w.value ?? '30'}`)}.`);
  else if (/^P?EXPIRE$/.test(n) && key && st.last?.key === key.value && st.last.name === 'SET' && !st.multi) say('info', `One command does both: ${code(`SET ${key.raw} … ${n === 'EXPIRE' ? 'EX' : 'PX'} ${secs?.w.value ?? '60'}`)}.`);
  if (has('NX') && ['XX', 'GT', 'LT'].some(has) && /EXPIRE/.test(n)) say('error', '`NX` does not go together with `XX`, `GT` or `LT`.', m.toks.get('NX'));
  // Sorted sets
  if (n === 'ZADD') {
    if (has('NX') && (has('GT') || has('LT'))) say('error', '`NX` does not go together with `GT` or `LT`.', m.toks.get('NX'));
    if (has('INCR') && m.got.filter(g => g.name === 'member').length > 1) say('error', '`INCR` allows only one member.', m.toks.get('INCR'));
  }
  if (n === 'ZRANGE' || n === 'ZRANGESTORE') {
    if (has('LIMIT') && !has('BYSCORE') && !has('BYLEX')) say('error', '`LIMIT` needs `BYSCORE` or `BYLEX`.', m.toks.get('LIMIT'));
    if (has('WITHSCORES') && has('BYLEX')) say('error', '`WITHSCORES` does not go together with `BYLEX`.', m.toks.get('WITHSCORES'));
  }
  const lo = arg('zstart') ?? arg('scoremin') ?? arg('lexmin'), hi = arg('zstop') ?? arg('scoremax') ?? arg('lexmax');
  if (lo && hi && !sample) {
    const lex = lo.name === 'lexmin' || has('BYLEX'), score = lo.name === 'scoremin' || has('BYSCORE'), back = lo.name === 'zstart' && has('REV');
    for (const g of [lo, hi]) {
      const v = g.w.value;
      if (isBlank(v)) continue;
      if (lex && !/^([-+]$|[[(])/.test(v)) say('error', `Here, ${code('[')} (included) or ${code('(')} (without it) must stand before the text, or only ${code('-')} or ${code('+')}.`, g.w);
      if (score && !/^\(?([+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?|[+-]?inf)$/i.test(v)) say('error', 'Here, a score is needed: a number, `-inf` or `+inf`.', g.w);
      if (lo.name === 'zstart' && !lex && !score && !INT.test(v)) say('error', `Here, whole numbers are needed. For scores, add ${code('BYSCORE')}, for text ${code('BYLEX')}.`, g.w);
    }
    const num = (x: string) => /inf/i.test(x) ? (/-/.test(x) ? -Infinity : Infinity) : Number(x.replace('(', ''));
    const a = num(lo.w.value), z = num(hi.w.value), rev = /^ZREV/.test(n) || back;
    if (score && (rev ? lo.name === 'zstart' && a < z : a > z)) say('warning', rev ? 'With `REV`, the highest score comes first. This range is empty.' : 'The first score is higher than the second. This range is empty.', lo.w);
  }
  const s = arg('start-range'), e = arg('end-range');
  if (s && e && INT.test(s.w.value) && INT.test(e.w.value) && Math.sign(Number(s.w.value) + .5) === Math.sign(Number(e.w.value) + .5) && Number(s.w.value) > Number(e.w.value)) say('warning', n === 'LTRIM' ? 'The start is after the end. This deletes the whole list.' : 'The start is after the end. The answer is empty.', s.w);
  // Streams
  if ((n === 'XADD' || n === 'XTRIM') && has('LIMIT') && !has('~')) say('error', '`LIMIT` only works together with `~`.', m.toks.get('LIMIT'));
  if ((n === 'XADD' || n === 'XTRIM') && has('MAXLEN') && !INT.test(arg('threshold')?.w.value ?? '0') && !isBlank(arg('threshold')!.w.value)) say('error', 'Here, a whole number is needed: how many messages stay.', arg('threshold')!.w);
  if ((n === 'XADD' || n === 'XTRIM') && has('MAXLEN') && !has('~') && Number(arg('threshold')?.w.value) >= 100) say('info', '`MAXLEN ~` is much faster and keeps only a few messages more.', m.toks.get('MAXLEN'));
  const id = m.got.find(g => g.name === 'idread' && g.w.value === '$'), badId = m.got.find(g => g.name === 'idread' && g.w.value === '>');
  if (n === 'XREAD' && id && !has('BLOCK')) say('warning', 'Without `BLOCK`, `$` never finds anything.', id.w);
  if (badId) say('error', '`>` is only for `XREADGROUP`.', badId.w);
  if (n === 'XREADGROUP' && m.got.some(g => g.name === 'idgroup' && g.w.value === '$')) say('error', '`$` is only for `XREAD`. Use `>` for new messages.');
  // Transactions
  if (n === 'MULTI') { if (st.multi) say('error', 'A transaction is already open. Redis does not nest them.'); st.multi = name; }
  else if (n === 'EXEC' || n === 'DISCARD') { if (!st.multi && !sample && st.last) say('error', `There is no open transaction. It begins with ${code('MULTI')}.`); st.multi = undefined; }
  else if (st.multi) {
    if (n === 'WATCH') say('error', '`WATCH` must stand before `MULTI`.');
    else if (cmd.flags.includes('b') && (/^B/.test(n) || has('BLOCK'))) say('info', 'In a transaction, this never waits. If there is nothing, the answer is empty.');
  }
  if (st.subscribed && !st.resp3 && !/^(P|S)?(UN)?SUBSCRIBE$|^(PING|QUIT|RESET)$/.test(n)) say('info', 'After `SUBSCRIBE`, this connection can only change its channels. Use another connection for other commands.');
  if (/^[PS]?SUBSCRIBE$/.test(n)) st.subscribed = true;
  if (/^(RESET|QUIT|[PS]?UNSUBSCRIBE)$/.test(n)) st.subscribed = false;
  if (n === 'HELLO') st.resp3 = arg('protover')?.w.value === '3';
  if (n === 'HELLO' && arg('protover') && !/^[23]$/.test(arg('protover')!.w.value) && !isBlank(arg('protover')!.w.value)) say('error', 'There are only the versions 2 and 3.', arg('protover')!.w);
  // Others
  if ((n === 'MSET' || n === 'MGET') && keys.length === 1 && !sample) say('info', `For one key, ${code(n.slice(1))} is enough.`);
  const op = [...m.toks.keys()][0];
  if (n === 'BITOP' && op === 'NOT' && keys.length > 2) say('error', '`NOT` allows only one key.');
  if ((n === 'GEOADD' || n === 'GEOSEARCH') && !sample) {
    for (const g of m.got) {
      const v = Number(g.w.value);
      if (g.name === 'latitude' && Math.abs(v) > 85.05112878) say('error', `The latitude goes from -85.05 to 85.05.${Math.abs(v) <= 180 ? ' Redis wants the longitude first.' : ''}`, g.w);
      if (g.name === 'longitude' && Math.abs(v) > 180) say('error', 'The longitude goes from -180 to 180.', g.w);
    }
  }
  if (n === 'MIGRATE' && has('KEYS') && arg('key')?.w.value !== '' && !sample) say('error', `With ${code('KEYS')}, an empty text ${code('""')} must stand in place of the key.`, m.got[2]?.w);
  if (n === 'SELECT' && Number(m.got[0]?.w.value) > 15) say('info', 'Redis has 16 databases (0 to 15) if `databases` is not changed.');
  if (/^(INCR|DECR)(BY)?$/.test(n) && m.got[1] && /^-?\d*\.\d+$/.test(m.got[1].w.value)) say('info', 'For decimal numbers, there is `INCRBYFLOAT`.');
  if (n === 'COMMAND INFO' || n === 'COMMAND DOCS') for (const g of m.got) { const u = g.w.value.toUpperCase().replace('|', ' '); if (!COMMANDS.has(u) && !hasSubs(u) && !isBlank(g.w.value)) say('warning', `Redis has no command ${code(u)}.${near(u, SINGLE)}`, g.w); }
  if (n === 'INFO') for (const g of m.got) if (!INFO.has(g.w.value.toLowerCase()) && !isBlank(g.w.value)) say('warning', `${code('INFO')} has no part ${code(g.w.value)}.${near(g.w.value.toLowerCase(), INFO)} Modules can add parts.`, g.w);
  if (/^FT\.(SEARCH|AGGREGATE)$/.test(n) && /=>\s*\[/.test(arg('query')?.w.value ?? '') && !has('DIALECT')) say('info', 'A vector search needs `DIALECT 2` or a higher default.', arg('query')!.w);

  // The type of the keys, over several lines.
  if (/^(SELECT|SWAPDB|FLUSHALL|FLUSHDB)$/.test(n)) { st.types.clear(); st.ttl.clear(); }
  if (key && !sample) {
    const target = m.got.find(g => /^(destination|dst|storekey|storedistkey|destkey|destination-key)$/.test(g.name))?.w.value;
    if (/^(DEL|UNLINK|RENAME|RENAMENX|MOVE|DELEX|RESTORE|COPY|MIGRATE|GETDEL)$/.test(n)) for (const k of keys) { st.types.delete(k.value); st.ttl.delete(k.value); }
    else if (n === 'SET' || n === 'MSET') for (const k of keys) { st.types.set(k.value, { type: 'string', by: n }); st.ttl.delete(k.value); }
    else if (cmd.type && !/^(Z\w*(STORE|UNION|INTER|DIFF|CARD)|PFMERGE|BITOP|MGET)$/.test(n)) for (const k of keys) {
      const old = st.types.get(k.value), dest = k.value === target;
      if (GENERIC.test(k.value)) continue;
      if (old && old.type !== cmd.type && !dest) say('error', `${code(k.value)} is a ${KIND[old.type]} here, because of ${code(old.by)} before. ${code(n)} needs a ${KIND[cmd.type]} and answers with the error ${code('WRONGTYPE')}.`, k);
      else if (!old || dest) st.types.set(k.value, { type: cmd.type, by: n });
    }
    if (['EX', 'PX', 'EXAT', 'PXAT'].some(has) && /^(SET|GETEX)$/.test(n) || /^(P?EXPIRE(AT)?|P?SETEX)$/.test(n) && !(amount <= 0)) st.ttl.add(key.value);
    if (n === 'PERSIST' || has('PERSIST')) st.ttl.delete(key.value);
  }
  st.last = { name: n === 'SET' && has('NX') ? 'SET NX' : n, key: key?.value ?? '' };
}
const INFO = new Set(['server', 'clients', 'memory', 'persistence', 'threads', 'stats', 'replication', 'cpu', 'commandstats', 'latencystats', 'sentinel', 'cluster', 'modules', 'keyspace', 'errorstats', 'debug', 'hotkeys', 'keysizes', 'all', 'default', 'everything']);

/** Three dots, and optional parts in brackets as manuals write them: `[EX seconds]`. */
function blanks(args: RedisWord[], name: string): RedisWord[] {
  const out: RedisWord[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i].quoted) continue;
    if (/^(\.\.\.|…)$/.test(args[i].value)) { out.push(args[i]); continue; }
    if (!/^\[[A-Za-z]/.test(args[i].value) || /^JSON\./.test(name)) continue;
    const e = args.slice(i, i + 12).findIndex(w => /\]$/.test(w.value));
    if (e >= 0) { out.push(...args.slice(i, i + e + 1)); i += e; }
  }
  return out;
}
/** Explains one command whose words are already split. */
function command(b: Builder, words: RedisWord[], st: State, risks: Set<RiskTag>) {
  const say = (severity: Issue['severity'], message: string, w: { start: number; end: number } = words[0]) => { if (b.diagnostics.length < 200) b.diagnostics.push({ severity, message, start: w.start, end: w.end }); };
  const one = words[0].value.toUpperCase(), two = words[1] ? `${one} ${words[1].value.toUpperCase()}` : '', subs = SUBS.get(one);
  let cmd = two ? COMMANDS.get(two) : undefined, used = 2;
  if (!cmd) { cmd = COMMANDS.get(one); used = 1; }
  if (cmd && used === 1 && subs && words[1] && !cmd.syntax) { say('error', `${code(one)} has no action ${code(words[1].value)}.${near(words[1].value.toUpperCase(), subs)}`, words[1]); cmd = undefined; }
  if (!cmd) {
    if (subs) {
      b.add('program', words[0].start, words[0].end, `Redis command with several actions: ${subs.filter(x => x !== 'HELP').slice(0, 12).map(code).join(', ')}${subs.length > 13 ? ' and others' : ''}.`);
      if (!words[1]) say('error', `After ${code(one)}, an action is missing, for example ${code(`${one} ${subs.find(x => x !== 'HELP')}`)}.`);
      else if (!isBlank(words[1].value) && !COMMANDS.has(one)) say('error', `${code(one)} has no action ${code(words[1].value)}.${near(words[1].value.toUpperCase(), subs)}`, words[1]);
    } else {
      b.add('unknown', words[0].start, words[0].end, 'CMDUS does not know this command of Redis.', undefined, 'unknown');
      say('error', `Redis 8.12 has no command ${code(words[0].value)}.${near(one, SINGLE)} It could belong to a module or a script.`);
    }
    for (const w of words.slice(1)) b.add('unknown', w.start, w.end, 'CMDUS does not know this part.', undefined, 'unknown');
    risks.add('unknown');
    return;
  }
  const since = Number(cmd.since.split('.')[0]) >= 7 && !cmd.name.includes('.') ? ` Needs Redis ${cmd.since.replace(/\.0$/, '')} or newer.` : '';
  if (used === 2) { b.add('program', words[0].start, words[0].end, `Redis command for ${GROUPS[one] ?? 'several actions'}.`); b.add('subcommand', words[1].start, words[1].end, cmd.text + since); }
  else b.add('program', words[0].start, words[0].end, cmd.text + since);
  const args = words.slice(used);
  for (const [r, tag] of RISK) if (r.test(cmd.name)) risks.add(tag);
  if (cmd.flags.includes('w')) risks.add('file-modification');
  if (/^(CONFIG SET|CONFIG GET|ACL SETUSER)$/.test(cmd.name) && args.length) {
    if (cmd.name === 'ACL SETUSER') {
      b.add('identifier', args[0].start, args[0].end, 'User name. A new user is created, an old one is changed.');
      aclRules(b, args.slice(1), say, risks);
    } else if (cmd.name === 'CONFIG GET') for (const w of args) {
      const wild = /[*?[]/.test(w.value), name = w.value.toLowerCase(), s = SETTINGS.get(OLD_SETTINGS.get(name) ?? name);
      b.add(wild ? 'glob' : 'identifier', w.start, w.end, wild ? `Shows all settings that fit. ${globText(w.value)}` : s ? s.text : 'Setting that CMDUS does not know.', undefined, wild || s ? 'verified' : 'unknown');
      if (!s && !wild && !isBlank(w.value)) say('warning', `Redis has no setting ${code(w.value)}.${near(name, SETTINGS.keys())}`, w);
    } else for (let k = 0; k < args.length; k += 2) {
      if (!args[k + 1]) { b.add('identifier', args[k].start, args[k].end, 'Setting.'); say('error', 'The value of this setting is missing.', args[k]); break; }
      setting(b, args[k], [args[k + 1]], say, risks, true);
    }
    if (cmd.name === 'CONFIG SET') say('info', `This only lasts until the next restart. ${code('CONFIG REWRITE')} writes it into ${code('redis.conf')}.`);
    st.last = { name: cmd.name, key: '' };
    return;
  }
  // Three dots leave something out.
  const dots = blanks(args, cmd.name), real = args.filter(w => !dots.includes(w));
  for (const w of dots) b.add('placeholder', w.start, w.end, /^(\.\.\.|…)$/.test(w.value) ? 'Placeholder: more of the same can follow.' : 'Placeholder for something that you can add.');
  const m = match(grammar(cmd.syntax), real, words[used - 1]);
  for (const { w, g, tok, after } of m.marks) {
    if (tok) {
      const t = TOKENS.get(`${after} ${tok}`) ?? TOKENS.get(`${cmd.name} ${tok}`) ?? TOKENS.get(tok);
      if (tok === 'NO' && m.toks.has('ONE')) b.add('keyword', w.start, w.end, TOKENS.get('NO ONE')!);
      else if (tok === 'ONE' && m.toks.has('NO')) b.add('keyword', w.start, w.end, 'Belongs to `NO`.');
      else b.add('keyword', w.start, w.end, t ?? 'Fixed word.');
    } else if (g) {
      const r = argText(g, cmd), node = b.add(r.kind, w.start, w.end || w.start, w.value === '' ? 'Empty text.' : r.text);
      if (r.issue) say(r.issue.severity, r.issue.message, w);
      if (node && g.name === 'script') script(b, w, node, m, say);
    } else b.add('unknown', w.start, w.end, 'CMDUS does not know this part.', undefined, 'unknown');
  }
  if (!dots.length || m.issues.some(x => !/missing|number is|Each stream/.test(x.message))) for (const x of m.issues) if (!dots.length || !/missing|number is|Each stream/.test(x.message)) say(x.severity, `${x.message}${/missing|too much|must stand/.test(x.message) ? ` Form: ${code(short(formOf(cmd.name)))}.` : ''}`, x);
  check(cmd, m, words[0], st, say);
}
const GROUPS: Record<string, string> = { CONFIG: 'the settings of the server', ACL: 'users and their rights', CLIENT: 'connections', CLUSTER: 'the cluster', COMMAND: 'information about commands', DEBUG: 'developers', FUNCTION: 'libraries of functions', LATENCY: 'delays', MEMORY: 'the use of memory', MODULE: 'modules', OBJECT: 'details about a key', PUBSUB: 'information about channels', SCRIPT: 'scripts', SENTINEL: 'Redis Sentinel', SLOWLOG: 'slow commands', XGROUP: 'groups of a stream', XINFO: 'information about a stream', BACKUP: 'backups', HOTKEYS: 'keys that are used most', BLESS: 'the protection of keys', HIMPORT: 'the fast import of hashes' };

/** The Lua code of a script, and its use of keys and arguments. */
function script(b: Builder, w: RedisWord, node: SyntaxNode, m: Matched, say: (s: Issue['severity'], message: string, w?: { start: number; end: number }) => void) {
  const raw = w.raw, q = /^(["'])[\s\S]*\1$/.test(raw) && raw.length > 1 ? 1 : 0, text = raw.slice(q, raw.length - q), n = m.got.find(g => g.name === 'numkeys');
  const keys = n && INT.test(n.w.value) ? Number(n.w.value) : undefined, args = m.got.filter(g => g.name === 'arg').length;
  if (keys !== undefined && m.ok) {
    let most = 0, mostArg = 0;
    for (const x of text.matchAll(/\b(KEYS|ARGV)\[(\d{1,4})\]/g)) if (x[1] === 'KEYS') most = Math.max(most, Number(x[2])); else mostArg = Math.max(mostArg, Number(x[2]));
    if (most > keys) say('error', `The script uses ${code(`KEYS[${most}]`)}, but the number of keys is ${keys}.`, n!.w);
    if (mostArg > args) say('warning', `The script uses ${code(`ARGV[${mostArg}]`)}, but ${args ? `only ${args} ${args === 1 ? 'value follows' : 'values follow'} the keys` : 'no values follow the keys'}.`, w);
    if (/\b(KEYS|ARGV)\[0\]/.test(text)) say('error', 'In Lua, lists begin with 1.', w);
  }
  if (/redis\.p?call\s*\(\s*(["'])(?![^"']*KEYS)\w+\1\s*,\s*["'][^"']+["']/.test(text.slice(0, 5000))) say('info', 'Keys should come from `KEYS`, not stand in the script. Otherwise it does not work in a cluster.', w);
  if (!/\s|\(/.test(text) || /\\/.test(text)) return;
  const r = lua(text), from = w.start + q;
  let id = 0;
  const move = (x: SyntaxNode, up: string): SyntaxNode => { const o: SyntaxNode = { ...x, id: `${node.id}.${id++}`, start: x.start + from, end: x.end + from, parent: up, children: [] }; o.children = x.children.map(c => move(c, o.id)); return o; };
  node.children = r.nodes.map(x => move(x, node.id));
  for (const d of r.diagnostics.slice(0, 20)) b.diagnostics.push({ ...d, start: d.start + from, end: d.end + from });
}

/* ---- Answers ---- */

/** Error of Redis and what helps. */
export function findError(text: string): { key: string; title: string; help: string } | undefined {
  const s = text.slice(0, 600).replace(/^\s*(\(error\)|-|Error:|ReplyError:|redis\.exceptions\.\w+:)\s*/, '').trim(), low = s.toLowerCase();
  const word = /^([A-Z]{3,}):?(\s|$)/.exec(s)?.[1];
  const hit = word && word !== 'ERR' ? ERRORS.find(e => e.key === word) : undefined;
  if (hit) return hit;
  const plain = low.replace(/^err\s+/, '');
  for (const e of ERRORS) if (/[a-z]/.test(e.key)) { const k = e.key.replace(/^ERR /, '').toLowerCase(); if (plain.includes(k) || k === 'wrong number of arguments' && /wrong number of arg/.test(plain)) return e; }
  return ERRORS.find(e => /^[A-Z]+$/.test(e.key) && new RegExp(`(^|[\\s:(])${e.key}\\s`).test(s));
}
function answer(line: string): string {
  const s = line.trim();
  if (/^\(error\)/.test(s)) { const e = findError(s); return e ? `Error: ${e.title}. ${e.help}` : 'Answer: an error.'; }
  const n = /\(integer\) (-?\d+)$/.exec(s);
  if (n) return `Answer: the number ${n[1]}.`;
  if (/\(nil\)$/.test(s)) return 'Answer: nothing there. The key or element does not exist, or a condition did not fit.';
  if (/^\(empty /.test(s)) return 'Answer: an empty list.';
  if (/^\(\d+\.\d+s\)$/.test(s)) return 'So long the command took.';
  if (s === 'OK') return 'Answer: it worked.';
  if (s === 'QUEUED') return 'Answer: the command waits for `EXEC`.';
  if (s === 'PONG') return 'Answer: the server is there.';
  if (/^\(true\)|^\(false\)/.test(s)) return 'Answer: yes or no.';
  if (/^(\d+[)#~>]\s*)+/.test(s)) return 'Answer: one element of a list.';
  if (/^"/.test(s)) return 'Answer: a text.';
  return 'Answer of the server.';
}

/* ---- Settings ---- */

const SIZE = /^-?\d+(b|k|kb|m|mb|g|gb|t|tb|p|pb)?$/i;
const TIMES: Record<string, number> = { b: 1, k: 1e3, kb: 1024, m: 1e6, mb: 1024 ** 2, g: 1e9, gb: 1024 ** 3, t: 1e12, tb: 1024 ** 4, p: 1e15, pb: 1024 ** 5 };
/** Bytes of a size such as `100mb`. */
export function sizeOf(v: string): number { const m = /^(-?\d+)([a-z]*)$/i.exec(v); return m ? Number(m[1]) * (m[2] ? TIMES[m[2].toLowerCase()] ?? NaN : 1) : NaN; }
export function sizeText(n: number): string {
  if (n < 1024) return `${n} bytes`;
  const u = ['KB', 'MB', 'GB', 'TB', 'PB']; let i = -1; do { n /= 1024; i++; } while (n >= 1024 && i < 4);
  return `${Math.round(n * 100) / 100} ${u[i]}`;
}
const MASTERLESS = new Set(['include', 'user', 'loadmodule', 'rename-command', 'sentinel']);

/** One setting with its values. */
function setting(b: Builder, name: RedisWord, values: RedisWord[], say: (severity: Issue['severity'], message: string, w?: { start: number; end: number }) => void, risks: Set<RiskTag>, live: boolean | 'start' = false): string {
  const low = name.value.toLowerCase(), now = OLD_SETTINGS.get(low) ?? low, s = SETTINGS.get(now);
  if (!s) {
    b.add('unknown', name.start, name.end, 'CMDUS does not know this setting.', undefined, 'unknown');
    for (const v of values) b.add('argument', v.start, v.end, 'Value.', undefined, 'structural');
    if (!isBlank(name.value)) say('error', `Redis 8.12 has no setting ${code(name.value)}.${near(low, SETTINGS.keys())} It could belong to a module.`, name);
    return low;
  }
  b.add('keyword', name.start, name.end, s.text);
  if (now !== low) say('info', `This name is old. Today, the setting is called ${code(now)}.`, name);
  if (live === true && s.flags.includes('i')) say('error', `${code('CONFIG SET')} cannot change this. Write it into ${code('redis.conf')} and restart the server.`, name);
  if (s.flags.includes('s') && values[0]?.value) { risks.add('privacy'); }
  const parts = live && values.length === 1 && /\s/.test(values[0].value) ? values[0].value.split(/\s+/) : undefined;
  const show = (w: RedisWord, text: string, kind: SyntaxKind = 'argument') => b.add(kind, w.start, w.end, text);
  if (parts && s.flags.includes('m')) {
    show(values[0], now === 'save' ? saveText(parts) : 'Values.', 'string');
    return now;
  }
  if (!values.length) { say('error', 'The value is missing.', name); return now; }
  const multi = s.flags.includes('m') || now === 'replicaof';
  if (values.length > 1 && !multi) say('error', values[1].value.startsWith('#') ? 'A comment must stand in its own line. Here, Redis takes it as a value.' : 'This setting has only one value. A value with spaces needs quotes.', values[1]);
  if (now === 'save') {
    if (values.length === 1 && !values[0].value) { show(values[0], 'Turns snapshots off.'); return now; }
    values.forEach((v, k) => { show(v, k % 2 ? `If at least ${v.value} ${v.value === '1' ? 'key' : 'keys'} changed.` : `After ${INT.test(v.value) ? spanText(Number(v.value)) : 'this many seconds'},`, 'number'); if (!INT.test(v.value) && !isBlank(v.value)) say('error', 'Here, a whole number is needed.', v); });
    if (values.length % 2) say('error', 'Each time needs a number of changes: `save 60 1000`.', values.at(-1));
    return now;
  }
  if (now === 'client-output-buffer-limit') {
    values.forEach((v, k) => show(v, k % 4 === 0 ? `Kind of client: ${{ normal: 'normal clients', replica: 'replicas', slave: 'replicas', pubsub: 'clients that listen to channels' }[v.value] ?? 'unknown'}.` : k % 4 === 3 ? 'So many seconds above the soft limit are allowed.' : `${k % 4 === 1 ? 'Hard limit: the connection ends at once' : 'Soft limit'}. ${v.value === '0' ? 'No limit.' : Number.isNaN(sizeOf(v.value)) ? '' : `${sizeText(sizeOf(v.value))}.`}`));
    if (values.length % 4) say('error', 'Four values belong together: kind, hard limit, soft limit and seconds.', values.at(-1));
    values.forEach((v, k) => { if (k % 4 === 0 && !/^(normal|replica|slave|pubsub)$/.test(v.value)) say('error', 'Allowed are `normal`, `replica` and `pubsub`.', v); else if (k % 4 && !SIZE.test(v.value)) say('error', 'Here, a size such as `64mb` is needed.', v); });
    return now;
  }
  if (now === 'replicaof') { values.forEach((v, k) => show(v, v.value.toLowerCase() === 'no' ? 'No master.' : k ? 'Port of the master.' : 'Computer of the master.')); if (values.length !== 2) say('error', 'Here, a computer and a port are needed.', values[0]); return now; }
  if (now === 'bind') { for (const v of values) show(v, `${v.value.startsWith('-') ? 'If it exists: ' : ''}${{ '127.0.0.1': 'Only this computer.', '::1': 'Only this computer, with IPv6.', '0.0.0.0': 'All addresses of this computer.', '*': 'All addresses of this computer.', '::': 'All addresses, with IPv6.', '::*': 'All addresses, with IPv6.' }[v.value.replace(/^-/, '')] ?? 'Own address of this computer.'}`); return now; }
  if (now === 'notify-keyspace-events') {
    const v = values[0], letters = [...v.value], bad = letters.find(c => !EVENTS.has(c));
    show(v, v.value ? letters.filter(c => EVENTS.has(c)).map(c => `${code(c)}: ${EVENTS.get(c)}`).join(' ') : 'No messages.');
    if (bad && !isBlank(v.value)) say('error', `${code(bad)} is no letter for events.`, v);
    else if (v.value && !/[KESTIV]/.test(v.value)) say('error', '`K` or `E` is missing. Without them, no messages are sent.', v);
    else if (/^[KESTIV]+$/.test(v.value)) say('error', 'The kinds of events are missing, for example `x` for expired keys or `A` for all.', v);
    return now;
  }
  const v = values[0], x = v.value;
  if (s.kind === 'yes') {
    show(v, x.toLowerCase() === 'yes' ? 'On.' : x.toLowerCase() === 'no' ? 'Off.' : 'Value.', 'keyword');
    if (!/^(yes|no)$/i.test(x) && !isBlank(x)) say('error', `Allowed are only ${code('yes')} and ${code('no')}.`, v);
  } else if (s.kind === 'enum') {
    const list = s.limits.split(' ');
    for (const w of s.flags.includes('m') ? values : [v]) {
      const k = w.value.toLowerCase(), ok = list.find(l => l.toLowerCase() === k);
      show(w, SETTING_VALUES.get(ok ?? '') ?? (k === 'yes' ? 'On.' : k === 'no' ? 'Off.' : 'Value.'), 'keyword');
      if (!ok && !isBlank(w.value)) say('error', `Allowed are ${list.map(code).join(', ')}.${near(k, list)}`, w);
    }
  } else if (s.kind === 'number' || s.kind === 'octal') {
    const [lo, hi] = s.limits.split('..').map(l => l ? Number(l) : NaN), n = Number(x);
    show(v, (/seconds?/.test(s.text) && INT.test(x) && n >= 60 && !/milli|micro/.test(s.text) ? spanText(n) + '.' : /millisecond/.test(s.text) && n >= 1000 ? spanText(n / 1000) + '.' : 'Number.').replace(/^./, c => c.toUpperCase()), 'number');
    if (!INT.test(x) && !isBlank(x)) say('error', SIZE.test(x) ? 'Here, a plain number without a unit is needed.' : 'Here, a whole number is needed.', v);
    else if (s.kind === 'number' && (n < lo || n > hi)) say('error', `Allowed is a number ${Number.isNaN(hi) ? `from ${lo}` : Number.isNaN(lo) ? `up to ${hi}` : `from ${lo} to ${hi}`}.`, v);
  } else if (s.kind.startsWith('size')) {
    const percent = /^\d+%$/.test(x) && s.kind === 'size%';
    show(v, percent ? `${x.slice(0, -1)} percent of ${code('maxmemory')}.` : SIZE.test(x) ? `${sizeText(sizeOf(x))}.`.replace(/^0 bytes/, 'No limit') : 'Size.', 'number');
    if (!SIZE.test(x) && !percent && !isBlank(x)) say('error', `Here, a size is needed, such as ${code('100mb')} or ${code('2gb')}, without a space.`, v);
    else if (/\d[kmgt]$/i.test(x)) say('info', `${code(x)} counts with 1000. With 1024, write ${code(`${x}b`)}.`, v);
  } else {
    for (const w of multi ? values : [v]) show(w, now === 'requirepass' || s.flags.includes('s') ? 'Password.' : w.value === '' ? 'Empty: turned off.' : 'Value.', w.quoted ? 'string' : 'argument');
  }
  if (live === true && /^(dir|dbfilename)$/.test(now)) say('warning', `Attackers use this setting to write files on the server. ${code('enable-protected-configs')} normally forbids it.`, name);
  return now;
}
const saveText = (p: string[]) => p.length % 2 ? 'Times and changes.' : `Saves ${Array.from({ length: p.length / 2 }, (_, k) => `after ${INT.test(p[2 * k]) ? spanText(Number(p[2 * k])) : p[2 * k]} if ${p[2 * k + 1]} ${p[2 * k + 1] === '1' ? 'key' : 'keys'} changed`).join(', or ')}.`;

/** Explains redis.conf or sentinel.conf. */
function config(src: string): Out {
  const b = new Builder(src), risks = new Set<RiskTag>(), seen = new Map<string, { values: string[]; w: RedisWord }>();
  let line = 0;
  for (let at = 0; at < src.length; at = b.lineEnd(at) + 1) {
    const end = b.lineEnd(at), text = src.slice(at, end).trim();
    if (!text) continue;
    const from = at + src.slice(at, end).search(/\S/);
    if (text[0] === '#') { b.add('comment', from, end, 'Comment. Redis ignores it.'); continue; }
    if (/^(\.\.\.|…)$/.test(text)) { b.add('comment', from, end, 'Placeholder: lines were left out here.'); continue; }
    if (++line > 3000) { b.diagnostics.push({ severity: 'info', message: 'The file is too long. CMDUS explains only the first part.', start: from, end: from + 1 }); break; }
    const say = (severity: Issue['severity'], message: string, w: { start: number; end: number } = { start: from, end }) => { if (b.diagnostics.length < 200) b.diagnostics.push({ severity, message, start: w.start, end: w.end }); };
    const { words, bad } = readWords(src, from, end);
    if (bad) { say('error', bad.message, bad); if (!words.length) { b.add('unknown', from, end, 'CMDUS cannot read this line.', undefined, 'unknown'); continue; } }
    const [name, ...rest] = words, low = name.value.toLowerCase();
    if (/^[\w-]+[:=]/.test(name.value) || rest[0]?.value === '=') say('error', `Between the name and the value, there is only a space, no ${code(/[:=]/.exec(src.slice(from, end))![0])}.`, name);
    if (low === 'user') {
      b.add('keyword', name.start, name.end, 'Creates a user with these rules.');
      if (!rest.length) say('error', 'The name of the user is missing.', name);
      else { b.add('identifier', rest[0].start, rest[0].end, rest[0].value === 'default' ? 'The user for connections without a user name.' : 'User name.'); aclRules(b, rest.slice(1), say, risks, rest[0].value !== 'default'); }
      seen.set(`user ${rest[0]?.value}`, { values: rest.map(r => r.value), w: name });
    } else if (low === 'sentinel') {
      b.add('keyword', name.start, name.end, 'Setting of Redis Sentinel.');
      const key = rest[0]?.value.toLowerCase() ?? '', s = SENTINEL.get(key);
      if (!s) { if (rest[0]) b.add('unknown', rest[0].start, rest[0].end, 'CMDUS does not know this setting.', undefined, 'unknown'); say('error', rest[0] ? `Sentinel has no setting ${code(rest[0].value)}.${near(key, SENTINEL.keys())}` : 'The name of the setting is missing.', rest[0] ?? name); rest.slice(1).forEach(w => b.add('argument', w.start, w.end, 'Value.', undefined, 'structural')); }
      else {
        const [form, help] = s.split('|'), parts = form.split(' '), own = rest.slice(1);
        b.add('identifier', rest[0].start, rest[0].end, help);
        own.forEach((w, k) => {
          const p = parts[k];
          b.add(p && /^(port|quorum|number|milliseconds)$/.test(p) ? 'number' : 'argument', w.start, w.end, { name: 'Name of the master.', ip: 'Address of the master.', address: 'Address.', port: 'Port.', quorum: `${w.value} ${w.value === '1' ? 'Sentinel' : 'Sentinels'} must agree that the master is down.`, milliseconds: INT.test(w.value) ? `${spanText(Number(w.value) / 1000)}.` : 'Milliseconds.', number: 'Number.', file: 'Program.', password: 'Password.', user: 'User name.', command: 'Command.', yes: w.value === 'yes' ? 'On.' : 'Off.', id: 'ID.' }[p] ?? 'Value.');
          if (p === 'password') risks.add('privacy');
          if (p && /^(port|quorum|number|milliseconds)$/.test(p) && !INT.test(w.value) && !isBlank(w.value)) say('error', 'Here, a whole number is needed.', w);
          if (p === 'yes' && !/^(yes|no)$/i.test(w.value)) say('error', `Allowed are only ${code('yes')} and ${code('no')}.`, w);
        });
        if (own.length < parts.length) say('error', `Something is missing. Form: ${code(`sentinel ${key} ${form}`)}.`, rest.at(-1));
        if (own.length > parts.length) say('error', `This is too much. Form: ${code(`sentinel ${key} ${form}`)}.`, own[parts.length]);
        if (key === 'monitor') { if (own[3]?.value === '1') say('info', 'With 1, a single Sentinel decides. Use at least three Sentinels and the number 2.', own[3]); if (/^(127\.|localhost)/.test(own[1]?.value ?? '')) say('info', 'Other Sentinels and clients cannot use this address. Write the address in the network.', own[1]); seen.set(`master ${own[0]?.value}`, { values: [], w: name }); }
        else if (parts[0] === 'name' && own[0] && !seen.has(`master ${own[0].value}`)) say('error', `The master ${code(own[0].value)} is not known yet. ${code('sentinel monitor')} must stand before this line.`, own[0]);
      }
    } else if (MASTERLESS.has(low)) {
      b.add('keyword', name.start, name.end, { include: 'Reads another file at this place.', loadmodule: 'Loads a module.', 'rename-command': 'Gives a command another name, or an empty one to forbid it.' }[low]!);
      rest.forEach((w, k) => b.add(low === 'rename-command' ? 'argument' : 'path', w.start, w.end, low === 'include' ? 'File.' : low === 'loadmodule' ? k ? 'Argument for the module.' : 'File of the module.' : k ? w.value ? 'New name.' : 'Empty: nobody can use the command.' : 'Command.'));
      if (!rest.length) say('error', 'The value is missing.', name);
      if (low === 'include' && rest.length > 1) say('error', 'Only one file for each line.', rest[1]);
      if (low === 'rename-command') { if (rest.length !== 2) say('error', `Here, the command and its new name are needed. An empty name is ${code('""')}.`, name); else if (!SINGLE.includes(rest[0].value.toUpperCase()) && !isBlank(rest[0].value)) say('error', `Redis has no command ${code(rest[0].value)}.${near(rest[0].value.toUpperCase(), SINGLE)}`, rest[0]); say('info', 'Users with rights (`user`, `ACL SETUSER`) are the better way to forbid commands.', name); }
      if (low === 'loadmodule') risks.add('system-modification');
    } else {
      const now = setting(b, name, rest, say, risks), old = seen.get(now);
      if (old && !/^(save|client-output-buffer-limit)$/.test(now) && SETTINGS.has(now)) say('warning', `${code(now)} is already set before. Only the last value counts.`, name);
      seen.set(now, { values: now === 'save' && old ? [...old.values, ...rest.map(r => r.value)] : rest.map(r => r.value), w: name });
    }
  }
  const get = (k: string) => seen.get(k), one = (k: string) => get(k)?.values[0]?.toLowerCase();
  const note = (severity: Issue['severity'], message: string, k: string) => b.diagnostics.push({ severity, message, start: get(k)!.w.start, end: get(k)!.w.end });
  const pass = !!get('requirepass')?.values[0] || [...seen].some(([k, v]) => k === 'user default' && v.values.some(x => /^[>#]/.test(x) || x === 'off')) || !!get('aclfile'), open = (get('bind')?.values ?? []).some(v => !/^-?(127\.|::1$|localhost)/.test(v)) || !!get('bind') && !get('bind')!.values.length;
  const watch = [...seen.keys()].some(k => k.startsWith('master '));
  if (one('protected-mode') === 'no' && !pass && !watch) note('warning', 'Without a password, everybody who can reach this server can read and delete everything, and often take over the computer. Set `requirepass`, or leave `protected-mode` on.', 'protected-mode');
  else if (open && !pass && !watch) note('info', 'The server listens for other computers, but this text sets no password. Then `protected-mode` refuses them. Set `requirepass`.', 'bind');
  if (get('maxmemory') && one('maxmemory') !== '0' && !get('maxmemory-policy')) note('info', 'When this memory is full, writes get the error `OOM`. For a cache, add `maxmemory-policy allkeys-lru`.', 'maxmemory');
  if (get('maxmemory-policy') && !get('maxmemory') && one('maxmemory-policy') !== 'noeviction') note('info', 'This only has an effect together with `maxmemory`.', 'maxmemory-policy');
  if (get('save') && get('save')!.values.join('') === '' && one('appendonly') !== 'yes') note('info', 'Nothing is saved to disk. After a restart, all data is gone. This is fine only for a cache.', 'save');
  if (get('appendfsync') && one('appendonly') === 'no') note('info', 'This only has an effect with `appendonly yes`.', 'appendfsync');
  if (one('daemonize') === 'yes' && one('supervised') === 'systemd') note('warning', 'With systemd, `daemonize` must be `no`.', 'daemonize');
  if (get('replicaof') && !get('masterauth') && pass) note('info', 'If the master has a password too, `masterauth` is needed here.', 'replicaof');
  if (get('requirepass')?.values[0] && get('requirepass')!.values[0].length < 16 && !isBlank(get('requirepass')!.values[0])) note('warning', 'This password is short. Redis allows very many tries for each second. Use a long random one.', 'requirepass');
  if (!line && !b.nodes.length) b.add('unknown', 0, src.length, 'Empty.', undefined, 'unknown');
  return { nodes: b.nodes, diagnostics: b.diagnostics, risks: [...risks] };
}

/* ---- Entry ---- */

/** Prompt of redis-cli, such as `127.0.0.1:6379[1]>`. */
const PROMPT = /^\s*(redis ?)?((\d{1,3}(\.\d{1,3}){3}|localhost|\[?[\da-f:]*::[\da-f:]*\]?|[\w-]+(\.[\w-]+)*):\d{2,5}|redis|not connected)(\[\d+\])?(\([a-z ]+\))?> ?/i;
const REPLY = /^\s*((\d+[)#~>]|\((integer|nil|error|empty [^)]*|true|false|double|\d+\.\d+s)\)|"[^"]*"\s*$)|(OK|QUEUED|PONG)\s*$)/;

export function isConfig(src: string): boolean {
  const lines = src.slice(0, 20000).split('\n', 400).map(l => l.trim().slice(0, 200)).filter(l => l && l[0] !== '#');
  if (!lines.length) return false;
  let known = 0, clear = 0;
  for (const l of lines) {
    const [name, a, c] = l.split(/\s+/);
    if (/;$/.test(l) || a === undefined || name !== name.toLowerCase()) continue;
    if (name === 'sentinel' ? SENTINEL.has(a) : SETTINGS.has(name) || OLD_SETTINGS.has(name) || /^(include|loadmodule|rename-command)$/.test(name) || name === 'user' && /^(on|off|[+~>#&%-])/.test(c ?? '')) known++; else continue;
    if (name === 'sentinel' || name === 'save' && /^\d+$/.test(a) && /^\d+$/.test(c ?? '') || /^(rename-command|maxmemory|requirepass|appendonly|appendfsync|replicaof|slaveof|masterauth|masteruser|dbfilename|appendfilename|protected-mode|maxclients|rdbcompression|rdbchecksum|aclfile|unixsocketperm|activedefrag|activerehashing)$/.test(name) || name === 'daemonize' && /^(yes|no)$/.test(a) || (name.match(/-/g)?.length ?? 0) > 1 || name === 'user' || /^(maxmemory|repl|replica|slave|cluster|lazyfree|aof|slowlog|latency|hll|zset|hash|list|stream|lua)-/.test(name)) clear++;
  }
  return clear > 0 && known * 3 >= lines.length * 2;
}

/** Explains words of a command that another shell has already split. `open`: the last argument comes from elsewhere. */
export function redisWords(src: string, words: RedisWord[], open = false): Out {
  const b = new Builder(src), risks = new Set<RiskTag>();
  if (words.length) command(b, words, { types: new Map(), ttl: new Set(), subscribed: false, resp3: false }, risks);
  // A variable or a placeholder can stand for several words.
  const loose = open || words.some(w => !w.quoted && (/^\$|[$`]\(|^`/.test(w.raw) || HOLE.test(w.raw)));
  return { nodes: b.nodes, diagnostics: loose ? b.diagnostics.filter(d => !/missing at the end|^The number is|^Each stream needs/.test(d.message)) : b.diagnostics, risks: risks.size ? [...risks] : ['read-only'] };
}
/** A setting in the command of redis-server: `--maxmemory 100mb`. */
export function redisSetting(src: string, name: RedisWord, values: RedisWord[]): Out {
  const b = new Builder(src), risks = new Set<RiskTag>();
  setting(b, name, values, (severity, message, w = name) => b.diagnostics.push({ severity, message, start: w.start, end: w.end }), risks, 'start');
  return { nodes: b.nodes, diagnostics: b.diagnostics, risks: [...risks] };
}
export const isRedisCommand = (v: string) => SINGLE.includes(v.toUpperCase());

export function redis(src: string): Out {
  if (isConfig(src)) return config(src);
  const b = new Builder(src), risks = new Set<RiskTag>(), st: State = { types: new Map(), ttl: new Set(), subscribed: false, resp3: false };
  const prompts = src.split('\n', 2000).some(l => PROMPT.test(l.slice(0, 300)) && !/^\s*[\w-]+:\d+>\s*$/.test(l));
  const say = (severity: Issue['severity'], message: string, w: { start: number; end: number }) => { if (b.diagnostics.length < 200) b.diagnostics.push({ severity, message, start: w.start, end: w.end }); };
  let count = 0, commands = 0;
  for (let at = 0; at < src.length;) {
    let end = b.lineEnd(at);
    const begin = at, text = src.slice(at, end), from = at + Math.max(0, text.search(/\S/)), next = end + 1;
    at = next;
    if (!text.trim()) continue;
    if (++count > 3000) { say('info', 'The text is too long. CMDUS explains only the first part.', { start: from, end: from + 1 }); break; }
    if (/^\s*(#|\/\/|--\s)/.test(text)) { b.add('comment', from, end, 'Comment for readers.'); continue; }
    if (/^\s*(\.\.\.|…)\s*$/.test(text)) { b.add('comment', from, end, 'Placeholder: lines were left out here.'); continue; }
    const p = prompts ? PROMPT.exec(text.slice(0, 300)) : null;
    let start = from;
    if (p) {
      const db = /\[(\d+)\]/.exec(p[0]), tx = /\(TX\)/i.test(p[0]);
      const stop = begin + p[0].length;
      b.add('comment', from, stop, `Prompt of redis-cli${db ? `, database ${db[1]}` : ''}${tx ? ', inside of a transaction' : ''}. It does not belong to the command.`);
      start = stop;
      if (!src.slice(start, end).trim()) continue;
    } else if (prompts || REPLY.test(text)) { b.add('comment', from, end, answer(text)); continue; }
    else {
      const e = /^\s*(ERR |-?[A-Z]{3,}\b)/.test(text) && !SINGLE.includes(/[A-Z]+/.exec(text)![0]) || /^\s*(Could not connect|Error:|ReplyError)/i.test(text) ? findError(text) : undefined;
      if (e) { b.add('comment', from, end, `Error: ${e.title}. ${e.help}`); continue; }
    }
    let r = readWords(src, start, end);
    if (r.bad && /closing/.test(r.bad.message) && /^\s*(EVAL|EVAL_RO|SCRIPT\s+LOAD|FUNCTION\s+LOAD|JSON\.SET|FT\.|SET)\b/i.test(src.slice(start, start + 60))) {
      // A script over several lines.
      const q = src[r.bad.start], close = src.slice(end, end + 20000).search(new RegExp(`${q}(\\s|$)`));
      if ((q === '"' || q === "'") && close >= 0) {
        const stop = b.lineEnd(end + close), all = readWords(src, start, stop);
        if (!all.bad) { r = all; end = stop; at = stop + 1; say('info', 'redis-cli reads each line as its own command. Write the script in one line, or in a file for `redis-cli --eval`.', { start, end: start + 1 }); }
      }
    }
    const note = r.words.findIndex((w, k) => k > 0 && w.raw === '#' && src[w.end] === ' ' && !/^sort/i.test(r.words[0].value) || k > 0 && w.raw === '//');
    let words = r.words;
    if (note > 0 && !r.bad) { b.add('comment', words[note].start, end, 'Comment for readers. Leave it out: Redis would take it as arguments.'); words = words.slice(0, note); }
    if (r.bad) say('error', r.bad.message, r.bad);
    if (words.length) { command(b, words, st, risks); commands++; }
    if (r.bad) b.add('unknown', r.bad.start, end, 'CMDUS cannot read this part.', undefined, 'unknown');
  }
  if (st.multi) say('warning', 'The transaction is not finished. `EXEC` runs it, `DISCARD` drops it.', st.multi);
  b.nodes.sort((x, y) => x.start - y.start);
  if (commands && ![...risks].some(r => r !== 'privacy')) risks.add('read-only');
  return { nodes: b.nodes, diagnostics: b.diagnostics, risks: [...risks] };
}

/** Names that shells, Windows, SQL, Dockerfiles or other tools use too. */
const SHARED = new Set('ACL APPEND ASKING AUTH BACKUP CLIENT CLUSTER COMMAND CONFIG COPY DEBUG DEL DIGEST DISCARD DUMP ECHO EVAL EXEC EXISTS EXPIRE FAILOVER FUNCTION GET HELLO INFO KEYS LATENCY MEMORY MIGRATE MODULE MONITOR MOVE MULTI OBJECT PERSIST PING PUBLISH QUIT RENAME RESET RESTORE ROLE SAVE SCAN SCRIPT SELECT SET SHUTDOWN SORT SUBSTR SUBSCRIBE SYNC TIME TOUCH TTL TYPE UNLINK WAIT WATCH HOTKEYS BLESS SENTINEL TRIMSLOTS'.split(' '));
/** Is a line certainly a command of Redis (2), perhaps (1), or not (0)? */
function sure(line: string): 0 | 1 | 2 {
  const { words, bad } = readWords(line, 0, line.length);
  if (!words.length || words[0].quoted) return 0;
  const raw = words[0].value, one = raw.toUpperCase(), cmd = words[1] && COMMANDS.get(`${one} ${words[1].value.toUpperCase()}`) || COMMANDS.get(one);
  if (!cmd || raw !== one && raw !== raw.toLowerCase()) return 0;
  const args = words.slice(cmd.name.split(' ').length), upper = raw === one;
  if (/^(MGET|SDIFF|ZDIFF)$/.test(one) && !upper && !/:/.test(args[0]?.value ?? '')) return 0;
  if (!SHARED.has(one)) return upper ? args.length || !cmd.syntax || /^\[/.test(cmd.syntax) ? 2 : 1 : /^(FLUSHALL|FLUSHDB|DBSIZE|RANDOMKEY|BGSAVE|BGREWRITEAOF|LASTSAVE)$/.test(one) && !args.length || /[.]/.test(one) && args.length || args.length && args[0].value[0] !== '-' && !bad && match(grammar(cmd.syntax), args, words[0]).ok ? 2 : 0;
  const gone = blanks(args, cmd.name), real = args.filter(a => !gone.includes(a)), fits = !bad && match(grammar(cmd.syntax), real, words[0]).ok;
  if (!cmd.name.includes(' ') && args.some(a => /^[/\\]|\\|^--?[a-z]|^https?:/i.test(a.value) && !a.quoted)) return 0;
  // A mistake in the rest must not hide the command.
  if (!fits) return upper && /^(SET|GET|DEL|EXPIRE|EXISTS|TTL|COPY|RENAME)$/.test(one) && /^[\w-]+:[\w:-]+$/.test(args[0]?.value ?? '') || upper && cmd.name.includes(' ') || upper && one === 'EVAL' && args[0]?.quoted ? 2 : 0;
  // In small letters, a key such as `user:1` or a known setting must show that it is Redis.
  if (!upper) return /^(DEL|GET|SET|EXISTS|EXPIRE|TTL|PERSIST|UNLINK|APPEND|DUMP|SCAN)$/.test(one) && /^[\w-]+(:[\w{}$<>*?-]+)+$/.test(args[0]?.value ?? '') || /^CONFIG (GET|SET)$/.test(cmd.name) && SETTINGS.has(args[0].value.toLowerCase()) || /^(FUNCTION FLUSH|CONFIG RESETSTAT|CONFIG REWRITE|CLIENT SETNAME|CLIENT LIST|MEMORY USAGE|OBJECT ENCODING|ACL SETUSER|ACL LIST|ACL WHOAMI|CLUSTER INFO|CLUSTER NODES|SCRIPT FLUSH)$/.test(cmd.name) ? 2 : /^(SET|GET|DEL|EXISTS|EXPIRE|TTL|PING|MULTI|EXEC|SCAN|DISCARD|INFO|PERSIST)$/.test(one) ? 1 : 0;
  if (cmd.name.includes(' ')) return one === 'SENTINEL' || !/^(CONFIG SET|FUNCTION|SCRIPT)/.test(cmd.name) || args.length > 0 ? 2 : 1;
  if (args.some(a => /^[\w-]+(:[\w{}$<>*?-]+)+$/.test(a.value))) return 2;
  if (one === 'KEYS' || one === 'EVAL' || one === 'TTL' && args.length === 1 || one === 'SCAN' || one === 'SUBSCRIBE' || one === 'PUBLISH' || one === 'MIGRATE') return 2;
  if (one === 'SET') return real.length === 2 ? real[0].value !== real[0].value.toUpperCase() && !/[=@]/.test(real[0].value) && !/^(statistics|names|to|on|off)$/i.test(real[1].value) ? 2 : 1 : args.some(a => /^(EX|PX|NX|XX|KEEPTTL|EXAT|PXAT)$/i.test(a.value)) ? 2 : 1;
  if (one === 'EXPIRE' || one === 'INFO' && args.length && INFO.has(args[0].value) || one === 'GET' && args.length === 1 && /^[\w.-]+$/.test(args[0].value)) return 2;
  return 1;
}
/** Text with commands, answers, errors or settings of Redis. */
export function looksLikeRedis(src: string): boolean {
  // Only short pieces go through the patterns, so that no text can make them slow.
  const lines = src.slice(0, 8000).split('\n', 80).map(l => l.trim().slice(0, 400)).filter(l => l && !/^(#|\/\/|--\s)/.test(l));
  if (isConfig(src)) return true;
  if (!lines.length) return false;
  if (lines.some(l => { const p = PROMPT.exec(l); return !!p && (/^(redis|not)|\d+\.\d+\.\d+\.\d+:|:6379|:26379|:700\d/i.test(p[0]) || p[7] !== undefined) && isRedisCommand(l.slice(p[0].length).split(/\s/, 1)[0]); })) return true;
  if (/^(\(error\)|-?(WRONGTYPE|NOAUTH|WRONGPASS|NOPERM|OOM command|MISCONF|MOVED \d+|ASK \d+|CROSSSLOT|CLUSTERDOWN|MASTERDOWN|EXECABORT|NOREPLICAS|BUSYGROUP|BUSYKEY|NOSCRIPT|NOGROUP|READONLY You|LOADING Redis)\b)/.test(lines[0]) || /^Could not connect to Redis/.test(lines[0])) return true;
  let strong = 0, weak = 0, dots = 0;
  for (const l of lines) { if (/^(\.\.\.|…)$/.test(l)) { dots++; continue; } const s = sure(l); if (s === 2) strong++; else if (s) weak++; }
  return strong > 0 && (strong + weak) * 10 >= (lines.length - dots) * 7;
}
