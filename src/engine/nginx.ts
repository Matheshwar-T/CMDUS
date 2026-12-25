/** Explains configuration files of nginx and finds mistakes in them. */
import { Builder, code, type Out } from './builder';
import { CODES, DIRECTIVES, PARAMS, PARAMS_OF, PLACES, VARIABLES, VARIABLE_GROUPS } from './nginxdata';
import { near } from './near';
import type { SyntaxNode } from './types';

/* ---- Reading ---- */

export interface NginxWord { value: string; raw: string; start: number; end: number; quoted: boolean }
export interface Statement {
  name: NginxWord;
  args: NginxWord[];
  start: number;
  end: number;
  /** Statements in the braces. */
  block?: Statement[];
  open: number;
  /** Position of `}`, or -1 if it is missing. */
  close: number;
  /** Text of a block that is not nginx, such as Lua code. */
  code?: [number, number];
  line: number;
}
export interface NginxProblem { severity: 'error' | 'warning' | 'info'; message: string; start: number; end: number }
export interface NginxFile { statements: Statement[]; comments: [number, number][]; /** Three dots of an example. */ gaps: [number, number][]; problems: NginxProblem[] }

const MAX_DEPTH = 40, MAX_STATEMENTS = 20000;
const SPACE = /[ \t\r\n]/;

/** Reads words as nginx does: `#` begins a comment only at the start of a word, and quotes count only there too. */
export function readNginx(src: string): NginxFile {
  const top: Statement[] = [], stack: Statement[] = [], comments: [number, number][] = [], gaps: [number, number][] = [], problems: NginxProblem[] = [];
  const error = (message: string, start: number, end: number) => { if (problems.length < 100) problems.push({ severity: 'error', message, start, end }); };
  let words: NginxWord[] = [], i = 0, line = 1, counted = 0, total = 0, breaks: number[] = [];
  const list = () => stack.length ? stack[stack.length - 1].block! : top;
  const lineOf = (at: number) => { for (; counted < at; counted++) if (src[counted] === '\n') line++; return line; };
  const push = (from: NginxWord[], end: number, extra: Partial<Statement> = {}) => {
    const s: Statement = { name: from[0], args: from.slice(1), start: from[0].start, end, open: -1, close: -1, line: lineOf(from[0].start), ...extra };
    list().push(s); total++;
    return s;
  };
  /** A line without `;` swallows the next one. If that one begins with a directive, the sign most likely is missing. */
  const finish = (end: number, extra?: Partial<Statement>) => {
    let from = 0;
    const known = DIRECTIVES.get(words[0].value);
    if (known && !words[0].quoted && !isTable(stack.at(-1))) for (const k of breaks) {
      const w = words[k], next = !w.quoted && DIRECTIVES.get(w.value);
      if (!next || k <= from || /^(ssl|http2|default|proxy|status|scope|state)$/.test(w.value) || w.value === words[from].value && /_types$/.test(w.value)) continue;
      const before = words[k - 1];
      error(`A ${code(';')} is missing at the end of this line.`, words[from].start, before.end);
      push(words.slice(from, k), before.end);
      from = k;
    }
    const s = push(words.slice(from), end, extra);
    words = []; breaks = [];
    return s;
  };

  while (i < src.length && total < MAX_STATEMENTS) {
    const c = src[i];
    if (SPACE.test(c)) { i++; continue; }
    if (c === '#') { const e = src.indexOf('\n', i), end = e < 0 ? src.length : e; comments.push([i, end]); i = end; continue; }
    if (c === ';') {
      if (words.length) finish(i + 1); else error(`This ${code(';')} is too much.`, i, i + 1);
      i++; continue;
    }
    if (c === '{') {
      if (!words.length) { error('A name must stand before the brace.', i, i + 1); words = [{ value: '', raw: '{', start: i, end: i + 1, quoted: false }]; }
      const foreign = /_by_lua_block$/.test(words[0].value);
      if (foreign) {
        const end = closing(src, i), stop = end < 0 ? src.length : end;
        finish(end < 0 ? src.length : end + 1, { open: i, close: end, code: [i + 1, stop] });
        if (end < 0) error(`The ${code('}')} for this brace is missing.`, i, i + 1);
        i = end < 0 ? src.length : end + 1; continue;
      }
      const s = finish(i + 1, { block: [], open: i });
      if (stack.length >= MAX_DEPTH) { error('The blocks are nested too deeply.', i, i + 1); s.end = src.length; break; }
      stack.push(s); i++; continue;
    }
    if (c === '}') {
      if (words.length) { error(`A ${code(';')} is missing at the end of this line.`, words[0].start, words.at(-1)!.end); finish(words.at(-1)!.end); }
      const s = stack.pop();
      if (s) { s.close = i; s.end = i + 1; } else error(`This ${code('}')} is too much.`, i, i + 1);
      i++; continue;
    }
    // Examples leave lines out with three dots.
    if (!words.length && /^(\.\.\.|…)[ \t]*(#.*)?(?=\r?\n|\s*\}|;|$)/.test(src.slice(i, i + 200))) { gaps.push([i, i + (c === '…' ? 1 : 3)]); i += c === '…' ? 1 : 3; if (src[i] === ';') i++; continue; }
    const start = i, quote = c === '"' || c === "'" ? c : '';
    let value = '', variable = c === '$';
    if (quote) i++;
    for (; i < src.length; i++) {
      const d = src[i];
      if (d === '\\' && i + 1 < src.length) {
        const n = src[++i];
        value += /["'\\]/.test(n) ? n : n === 't' ? '\t' : n === 'r' ? '\r' : n === 'n' ? '\n' : d + n;
        variable = false; continue;
      }
      if (quote ? d === quote : SPACE.test(d) || d === ';' || d === '{' && !variable) break;
      variable = d === '$'; value += d;
    }
    if (quote) {
      if (i >= src.length) error(`The closing ${code(quote)} is missing.`, start, Math.min(src.length, start + 40));
      else {
        i++;
        if (src[i] === ')') { /* nginx allows this for conditions */ }
        else if (i < src.length && !SPACE.test(src[i]) && src[i] !== ';' && src[i] !== '{') {
          let e = i; while (e < src.length && e < i + 200 && !SPACE.test(src[e]) && src[e] !== ';') e++;
          error('After the closing quote, a space is needed. Put the whole value in quotes.', start, e);
        }
      }
    }
    if (words.length && /\n/.test(src.slice(words.at(-1)!.end, start))) breaks.push(words.length);
    words.push({ value, raw: src.slice(start, i), start, end: i, quoted: !!quote });
  }
  if (total >= MAX_STATEMENTS) problems.push({ severity: 'info', message: 'The file is too long. CMDUS explains only the first part.', start: i, end: Math.min(src.length, i + 1) });
  else if (words.length) { error(`A ${code(';')} is missing at the end of this line.`, words[0].start, words.at(-1)!.end); finish(words.at(-1)!.end); }
  for (const s of stack) { s.end = src.length; error(`The ${code('}')} for this brace is missing.`, s.open, s.open + 1); }
  return { statements: top, comments, gaps, problems };
}

/** End of a block of Lua, whose strings and comments can have braces. */
function closing(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') { if (!--depth) return i; }
    else if (c === '-' && src[i + 1] === '-') { const e = src.startsWith('--[[', i) ? src.indexOf(']]', i) : src.indexOf('\n', i); if (e < 0) return -1; i = e; }
    else if (c === '[' && src[i + 1] === '[') { const e = src.indexOf(']]', i); if (e < 0) return -1; i = e + 1; }
    else if (c === '"' || c === "'") { for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++; }
  }
  return -1;
}

const TABLES = new Set(['map', 'geo', 'num_map', 'split_clients', 'types', 'charset_map', 'match', 'otel_exporter']);
const isTable = (s?: Statement) => !!s && TABLES.has(s.name.value);

/** Letter of the place inside a block; empty if CMDUS does not know it. */
export function placeIn(name: string, up: string): string {
  switch (name) {
    case 'http': return 'h'; case 'events': return 'e'; case 'stream': return 'S'; case 'mail': return 'M'; case 'mgmt': return 'G';
    case 'server': return up === 'S' ? 'T' : up === 'M' ? 'N' : 's';
    case 'location': return 'l'; case 'limit_except': return 'x'; case 'oidc_provider': return 'O'; case 'acme_issuer': return 'A';
    case 'if': return up === 's' ? 'i' : 'j';
    case 'upstream': return up === 'S' ? 'U' : 'u';
  }
  return '';
}
const fits = (name: string, at: string) => DIRECTIVES.get(name)?.places.find(p => p.in === '*' || p.in.includes(at));

/** A snippet does not say where it belongs, so CMDUS takes the place where most of its directives are allowed. */
export function placeOf(list: Statement[]): string {
  const score = (items: Statement[], at: string): number => items.reduce((n, s) => {
    const p = fits(s.name.value, at), own = DIRECTIVES.has(s.name.value) ? p && p.args.includes('b') === !!s.block ? 1 : -1 : 0;
    const inner = s.block && !isTable(s) ? placeIn(s.name.value, at) : '';
    return n + own + (inner ? score(s.block!, inner) : 0);
  }, 0);
  let best = 'm', most = -Infinity;
  for (const at of 'mhsluSTUMNeijxOAG') { const n = score(list, at); if (n > most) { most = n; best = at; } }
  return best;
}

/* ---- Words ---- */

const UNITS: Record<string, string> = { ms: 'millisecond', s: 'second', m: 'minute', h: 'hour', d: 'day', w: 'week', M: 'month', y: 'year' };
const many = (n: string, w: string) => `${n} ${w}${+n === 1 ? '' : 's'}`;
export function timeText(v: string): string | undefined {
  if (/^\d{1,12}$/.test(v)) return many(v, 'second');
  if (v.length > 40 || !/^(\d+(ms|[smhdwMy])\s*)+\d*$/.test(v)) return undefined;
  return [...v.matchAll(/(\d+)(ms|[smhdwMy])?/g)].map(m => many(m[1], UNITS[m[2] ?? 's'])).join(', ');
}
export function sizeText(v: string): string | undefined {
  const m = /^(\d{1,15})([kKmMgG]?)$/.exec(v);
  return m ? m[2] ? `${m[1]} ${{ k: 'kilobytes', m: 'megabytes', g: 'gigabytes' }[m[2].toLowerCase()]}` : many(m[1], 'byte') : undefined;
}
const codeText = (v: string) => CODES[v] ? `Code ${v}: ${CODES[v]}.` : /^\d{3}$/.test(v) ? `Code ${v}.` : undefined;

export function variableText(name: string): string | undefined {
  if (/^\d$/.test(name)) return name === '0' ? undefined : `Text of group ${name} of the regular expression.`;
  const own = VARIABLES.get(name);
  if (own) return own;
  const g = VARIABLE_GROUPS.find(([p]) => name.startsWith(p) && name.length > p.length);
  return g?.[1](name.slice(g[0].length));
}

const SIGNS: Record<string, string> = { '=': 'Only exactly this path. Such a location is checked first.', '~': 'A regular expression follows. Capital letters count.', '~*': 'A regular expression follows. Capital letters do not count.', '^~': 'If this beginning is the longest that fits, regular expressions are not checked.' };
const FLAGS: Record<string, string> = { last: 'Then looks for a fitting location again.', break: 'Then stays in this location and runs no more rewrite rules.', redirect: 'Sends the visitor to the new address with code 302.', permanent: 'Sends the visitor to the new address with code 301.' };
const FILE_TEST: Record<string, string> = { '-f': 'true if this file exists', '!-f': 'true if this file does not exist', '-d': 'true if this folder exists', '!-d': 'true if this folder does not exist', '-e': 'true if this file, folder or link exists', '!-e': 'true if there is no such file, folder or link', '-x': 'true if this file can be run', '!-x': 'true if this file cannot be run' };
const COMPARE: Record<string, string> = { '=': 'is this text', '!=': 'is not this text', '~': 'fits this regular expression', '~*': 'fits this regular expression (capital letters do not count)', '!~': 'does not fit this regular expression', '!~*': 'does not fit this regular expression (capital letters do not count)' };
const HEADERS: Record<string, string> = {
  'strict-transport-security': 'Browsers use only HTTPS for this website from now on (HSTS).', 'x-frame-options': 'If other websites can show this page in a frame.', 'x-content-type-options': '`nosniff`: browsers do not guess the type of a file.', 'content-security-policy': 'From where the page can load scripts, pictures and more.', 'referrer-policy': 'How much of the address other websites see.', 'permissions-policy': 'Which abilities of the browser the page can use.', 'x-xss-protection': 'Old protection. Browsers do not use it any more.', 'cache-control': 'How long and where the answer can be kept.', 'access-control-allow-origin': 'Which other websites can read the answer (CORS).', 'access-control-allow-methods': 'Which methods other websites can use (CORS).', 'access-control-allow-headers': 'Which header fields other websites can send (CORS).', 'access-control-allow-credentials': 'If other websites can send cookies (CORS).', 'alt-svc': 'Tells browsers that HTTP/3 is available.',
  host: 'Name of the website. Without this line, the server gets the name from `proxy_pass`.', 'x-real-ip': 'Address of the visitor.', 'x-forwarded-for': 'Address of the visitor and of all proxies.', 'x-forwarded-proto': 'If the visitor used `http` or `https`.', 'x-forwarded-host': 'Name of the website that the visitor used.', upgrade: 'For changing to another protocol, such as WebSocket.', connection: 'If the connection stays open, or changes to another protocol.', 'accept-encoding': 'Which kinds of compressing the server can use.', authorization: 'Login for the server.', cookie: 'Cookies for the server.',
};

/** Regular expressions that match only a file ending without a backslash. */
const LOOSE_DOT = /(^|[^\\.\][*+)])\.(\(|[a-z]{2,5}(\$|$|\||\)))/;
const WEB = /^(https?):\/\//;

/* ---- Explaining ---- */

export function nginx(src: string): Out {
  const b = new Builder(src), { statements, comments, gaps, problems } = readNginx(src);
  b.diagnostics.push(...problems);
  const seen = new Set<string>();
  const say = (severity: 'error' | 'warning' | 'info', message: string, w: { start: number; end: number }) => {
    const key = `${message}@${w.start}`;
    if (b.diagnostics.length < 300 && !seen.has(key)) { seen.add(key); b.diagnostics.push({ severity, message, start: w.start, end: w.end }); }
  };
  const root = placeOf(statements);
  const own = new Map<string, string>(), all: Statement[] = [];
  const collect = (list: Statement[]) => {
    for (const s of list) {
      all.push(s);
      const n = s.name.value, a = s.args, last = a.at(-1)?.value ?? '';
      const set = (v: string | undefined, text: string) => { const m = /^\$(\w+)$/.exec(v ?? ''); if (m && !own.has(m[1])) own.set(m[1], text); };
      if (['map', 'geo', 'num_map', 'split_clients'].includes(n) && s.block) set(last, `Set by ${code(n)} in this file.`);
      else if (/^(set|js_set|js_var|perl_set|auth_request_set|json_set|db_var|auth_jwt_claim_set|auth_jwt_header_set|mqtt_set_connect)$/.test(n)) set(a[0]?.value, `Set by ${code(n)} in this file.`);
      else if (n === 'keyval') set(a[1]?.value, 'Set by `keyval` in this file.');
      for (const w of [s.name, ...a]) for (const m of w.value.matchAll(/\(\?P?<(\w+)>/g)) own.set(m[1], 'Part of a regular expression in this file.');
      if (s.block) collect(s.block);
    }
  };
  collect(statements);
  const includes = all.some(s => s.name.value === 'include' && !/mime\.types|_params|fastcgi\.conf/.test(s.args[0]?.value ?? '')) || gaps.length > 0;

  /** Adds nodes for the variables in a word. */
  const variables = (w: NginxWord, up: SyntaxNode | undefined) => {
    if (!up) return;
    for (const m of w.raw.matchAll(/\$(?:\{(\w+)\}?|(\w+))/g)) {
      const name = m[1] ?? m[2], at = w.start + m.index, end = at + m[0].length;
      if (w.raw[m.index - 1] === '\\') continue;
      const digit = !m[1] && /^\d/.test(name) ? name[0] : name, text = own.get(name) ?? variableText(digit), stop = digit === name ? end : at + 2;
      if (up.start === at && up.end === stop) { up.kind = 'variable'; up.explanation = text ? `${text}` : up.explanation; if (!text) { up.confidence = 'unknown'; up.explanation = 'Variable. This file does not set it, and CMDUS does not know it.'; } }
      else b.add('variable', at, stop, text ?? 'Variable. This file does not set it, and CMDUS does not know it.', up, text ? 'verified' : 'unknown');
      if (!text && !includes) { const hint = near(name, [...own.keys(), ...VARIABLES.keys()]); if (hint) say('error', `nginx has no variable ${code(`$${name}`)}, and this file does not set it.${hint.replace(/`(?=\w)/, '`$')}`, { start: at, end: stop }); }
    }
  };
  const word = (w: NginxWord, text: string, up: SyntaxNode | undefined, kind: Parameters<Builder['add']>[0] = 'argument', sure: 'verified' | 'structural' = 'verified') => {
    const node = b.add(kind, w.start, w.end, text, up, sure);
    variables(w, node);
    return node;
  };

  /** `name` or `name=value` from a list of parameters. */
  const param = (w: NginxWord, list: Record<string, string>, up: SyntaxNode | undefined): boolean => {
    const whole = Object.hasOwn(list, w.value) ? list[w.value] : undefined;
    if (whole) { word(w, whole, up, 'keyword'); return true; }
    const at = w.value.indexOf('='), key = at > 0 ? w.value.slice(0, at + 1) : /^(shared|builtin):/.exec(w.value)?.[0] ?? '';
    if (!key || !Object.hasOwn(list, key)) return false;
    const v = w.value.slice(key.length), node = b.add('option', w.start, w.end, list[key], up);
    if (!node) return true;
    if (!w.quoted && v) {
      const zone = /^(\w[\w.-]*):(\S+)$/.exec(v), time = /time|inactive|valid|flush|sleep|threshold|expires|interval|jitter|slow_start/.test(key), size = /size|free|buffer|buf/.test(key);
      const value = b.add('option-value', w.start + key.length, w.end, (zone && /zone|shared/.test(key) ? `Name ${code(zone[1])}, size ${sizeText(zone[2]) ?? zone[2]}.` : /^\d+r\/[sm]$/.test(v) ? `${v.slice(0, -3)} requests per ${v.endsWith('s') ? 'second' : 'minute'}.` : time && timeText(v) ? `${timeText(v)}.` : size && sizeText(v) ? `${sizeText(v)}.` : v === 'on' ? 'Yes.' : v === 'off' ? 'No.' : 'Value.'), node);
      if (value) variables({ ...w, raw: src.slice(w.start + key.length, w.end), start: w.start + key.length }, value);
      if (/^rate=/.test(key) && !v.includes('$') && !/^\d+r\/[sm]$/.test(v)) say('error', `Write the speed like ${code('10r/s')} or ${code('30r/m')}.`, w);
      if (/^(zone|keys_zone)=$/.test(key) && zone && !sizeText(zone[2])) say('error', `${code(zone[2])} is no size. Write it like ${code('10m')}.`, w);
    } else variables(w, node);
    return true;
  };

  const plain = (w: NginxWord, type: string, up: SyntaxNode | undefined, name: string) => {
    const v = w.value, only = /^\$\{?\w+\}?$/.test(v);
    if (only) return word(w, 'Variable.', up, 'variable');
    if (/^(on|off)$/.test(v)) return word(w, v === 'on' ? 'Yes.' : 'No.', up, 'keyword');
    const digit = /^\d/.test(v) && !v.includes('$');
    if (type === 't') {
      const t = timeText(v);
      if (digit && !t) say('error', `${code(v)} is no time for nginx. Write it like ${code('30s')}, ${code('5m')} or ${code('1h')}.`, w);
      return word(w, t ? `${t}.` : 'Time.', up, t ? 'number' : 'argument');
    }
    if (type === 's') {
      const t = sizeText(v);
      if (digit && !t && !/\//.test(v)) say('error', `${code(v)} is no size for nginx. Write it like ${code('16k')} or ${code('10m')}.`, w);
      return word(w, t ? `${t}.` : 'Size.', up, t ? 'number' : 'argument');
    }
    if (type === 'n') { if (digit && !/^\d+$/.test(v)) say('error', `${code(name)} needs a number.`, w); return word(w, v === 'auto' ? 'nginx chooses the number itself.' : 'Number.', up, /^\d+$/.test(v) ? 'number' : 'argument'); }
    if (type === 'c') return word(w, codeText(v) ?? 'Code of the answer.', up, 'number');
    if (type === 'f') return word(w, /\*/.test(v) ? 'All files that match.' : 'File or folder.', up, 'path');
    if (type === 'u') return word(w, WEB.test(v) ? 'Address.' : 'Address on this server.', up, 'url');
    if (type === 'a') return word(w, addressText(v), up, 'url');
    if (type === 'r') return word(w, 'Regular expression.', up, 'string');
    return word(w, 'Value.', up, w.quoted ? 'string' : 'argument', 'structural');
  };

  const target = (w: NginxWord, up: SyntaxNode | undefined, group: Set<string>) => {
    const v = w.value, m = /^(?:(\w+):\/\/)?([^/$?]+)?(.*)$/.exec(v)!, host = m[2] ?? '';
    const what = v.startsWith('unix:') || host === 'unix:' ? 'Socket file on this computer.' : group.has(host) ? `The group ${code(host)} from ${code('upstream')}.` : /^(localhost|127\.|\[::1\])/.test(host) ? `Program on this computer${/:(\d+)$/.test(host) ? `, port ${/:(\d+)$/.exec(host)![1]}` : ''}.` : 'Server that gets the request.';
    word(w, `${what}${m[1] === 'https' || m[1] === 'grpcs' || m[1] === 'suwsgi' ? ' The connection uses TLS.' : ''}`, up, 'url');
  };

  /** Checks and explains the values of a directive. */
  const values = (s: Statement, at: string, node: SyntaxNode | undefined, up: Statement[]) => {
    const n = s.name.value, a = s.args, d = DIRECTIVES.get(n), v = a.map(x => x.value), w0 = a[0];
    if (!a.length) return;
    const group = new Set(all.filter(x => x.name.value === 'upstream').map(x => x.args[0]?.value ?? ''));
    const rest = (from: number, f: (w: NginxWord, i: number) => void) => { for (let i = from; i < a.length; i++) f(a[i], i); };
    const listed = (key: string, from: number, text: string, strict = false) => rest(from, w => {
      if (param(w, PARAMS[key], node)) return;
      const hint = near(w.value, Object.keys(PARAMS[key]));
      if (strict && !w.value.includes('$')) say(hint ? 'error' : 'warning', `${code(n)} does not know ${code(w.value)}.${hint}`, w);
      word(w, text, node, 'argument', 'structural');
    });
    if (['proxy_pass', 'fastcgi_pass', 'uwsgi_pass', 'scgi_pass', 'grpc_pass', 'memcached_pass'].includes(n)) {
      target(w0, node, group); return rest(1, w => { word(w, 'Value.', node, 'argument', 'structural'); });
    }
    switch (n) {
      case 'listen': {
        const m = /^(?:(\[[^\]]+\]|[^:]*):)?(\d+)$/.exec(v[0]), port = m ? m[2] : '80', host = m?.[1];
        const known = port === '80' ? ' (HTTP)' : port === '443' ? ' (HTTPS)' : '';
        word(w0, v[0].startsWith('unix:') ? 'Socket file on this computer.' : `Port ${port}${at === 's' ? known : ''}${!m ? ` at ${code(v[0])}` : !host || host === '*' ? ', at all IPv4 addresses of this computer' : host === '[::]' ? ', at all IPv6 addresses of this computer' : /^(127\.|localhost|\[::1\])/.test(host) ? ', only for this computer itself' : `, only at ${code(host)}`}.`, node, 'number');
        if (WEB.test(v[0])) say('error', `${code('listen')} needs a port or an address, not a URL.`, w0);
        else if (m && +port > 65535 || port === '0' && m) say('error', 'A port is a number from 1 to 65535.', w0);
        return listed('listen', 1, 'Parameter.', true);
      }
      case 'server_name': return rest(0, w => {
        const x = w.value;
        word(w, x === '_' ? 'A name that never fits. Used for servers that catch all other requests.' : x === '' ? 'Requests without a name.' : x.startsWith('~') ? 'All names that fit this regular expression.' : x.startsWith('*.') ? 'All names with this ending.' : x.endsWith('.*') ? 'All names with this beginning.' : x.startsWith('.') ? 'This name and all names under it.' : 'Name of the website.', node, x.startsWith('~') ? 'string' : 'identifier');
        if (WEB.test(x)) say('error', `Only the name, please, without ${code(WEB.exec(x)![0])}.`, w);
        else if (!x.startsWith('~') && /\//.test(x)) say('error', 'A name of a website has no path. Use `location` for it.', w);
        else if (/^[^~[]*:\d+$/.test(x)) say('error', 'A name of a website has no port. The port belongs to `listen`.', w);
        else if (/,$/.test(x)) say('error', 'Names are divided by spaces, not by commas.', w);
        else if (!x.startsWith('~') && /\*/.test(x) && !/^\*\.[^*]+$|^[^*]+\.\*$/.test(x)) say('error', `${code('*')} can only stand at the beginning or the end of a name, next to a dot.`, w);
      });
      case 'location': {
        const glued = a.length === 1 ? /^(\^~|~\*|~|=)(?=.)/.exec(v[0]) : null;
        if (a.length === 2) {
          const sign = SIGNS[v[0]];
          if (sign) b.add('operator', w0.start, w0.end, sign, node); else { word(w0, 'Unknown sign.', node, 'unknown', 'structural'); say('error', `${code('location')} knows only the signs ${code('=')}, ${code('~')}, ${code('~*')} and ${code('^~')}.`, w0); }
        }
        const w = a.at(-1)!, sign = a.length === 2 ? v[0] : glued?.[1] ?? '', text = glued ? v[0].slice(sign.length) : w.value, regex = sign === '~' || sign === '~*';
        word(w, regex ? 'Paths that fit this regular expression.' : sign === '=' ? 'This path.' : text.startsWith('@') ? 'Name for redirects inside nginx. Visitors cannot open it.' : text === '/' ? 'All paths that fit no other location.' : text.startsWith('$') ? 'Applies if this variable is not empty and not `0`.' : 'All paths with this beginning.', node, regex ? 'string' : 'path');
        if (glued) b.nodes.length && node && (node.children[0].explanation = `${SIGNS[sign]} ${node.children[0].explanation}`);
        if (!regex && !text.startsWith('@') && !text.startsWith('$')) {
          if (/\\\.|[$^|]|\.\*|\(.*\)/.test(text)) say('warning', `This looks like a regular expression, but without ${code('~')} it is only plain text.`, w);
          else if (!text.startsWith('/')) say('warning', `Paths begin with ${code('/')}, so this location never fits.`, w);
          else if (/[?]/.test(text)) say('warning', `${code('location')} sees only the path, without the arguments after ${code('?')}. Use ${code('$arg_name')} for them.`, w);
        }
        if (regex && LOOSE_DOT.test(text)) say('info', `A dot stands for any character. Write ${code('\\.')} if you mean a real dot.`, w);
        return;
      }
      case 'if': return condition(s, node);
      case 'return': {
        const c = codeText(v[0]);
        word(w0, c && at !== 'T' ? c : at === 'T' ? 'Text for the visitor.' : 'Address for a redirect with code 302.', node, c ? 'number' : 'url');
        if (a[1]) word(a[1], /^30[12378]$/.test(v[0]) ? 'New address.' : 'Text of the answer.', node, /^30[12378]$/.test(v[0]) ? 'url' : 'string');
        const to = /^30[12378]$/.test(v[0]) ? a[1] : c ? undefined : w0;
        if (to && at !== 'T' && /\$(uri|document_uri)\b|\$\{(uri|document_uri)\}/.test(to.value)) say('warning', `${code('$uri')} is decoded, so a visitor can put line breaks and own header fields into the answer. Use ${code('$request_uri')}.`, to);
        if (!c && at !== 'T' && a.length === 1 && !WEB.test(v[0]) && !v[0].startsWith('$')) say('error', `A single value must be a code, or an address that begins with ${code('http://')}, ${code('https://')} or ${code('$scheme')}.`, w0);
        return;
      }
      case 'rewrite': {
        word(w0, 'Regular expression for the path, without arguments.', node, 'string');
        if (a[1]) word(a[1], `New address.${v[1].endsWith('?') ? ' The `?` at the end drops the old arguments.' : ''}`, node, 'url');
        if (a[2]) { if (FLAGS[v[2]]) b.add('keyword', a[2].start, a[2].end, FLAGS[v[2]], node); else { word(a[2], 'Unknown flag.', node, 'unknown', 'structural'); say('error', `${code('rewrite')} knows only ${code('last')}, ${code('break')}, ${code('redirect')} and ${code('permanent')}.`, a[2]); } }
        if (/^\^(\/?\(\.\*\)\$?|\/?\.?\*?)$/.test(v[0]) && WEB.test(v[1] ?? '')) say('info', `For a redirect of all pages, ${code('return 301 https://…$request_uri;')} is simpler and faster.`, s);
        return;
      }
      case 'try_files': return rest(0, (w, i) => {
        const x = w.value, end = i === a.length - 1;
        word(w, /^=\d{3}$/.test(x) ? `If nothing was found: ${CODES[x.slice(1)] ? `code ${x.slice(1)}, ${CODES[x.slice(1)]}` : `code ${x.slice(1)}`}.` : end ? x.startsWith('@') ? 'If nothing was found: this named location.' : 'If nothing was found: this address.' : x.endsWith('/') ? 'Tries this folder.' : 'Tries this file.', node, 'path');
        if (!end && /^(=\d{3}|@)/.test(x)) say('warning', 'This works only as the last entry.', w);
        if (end && /\.php$/.test(x) && !x.startsWith('$')) say('info', `The arguments of the address are lost here. Write ${code(`${x}?$args`)} if the program needs them.`, w);
        if (end && a.length > 1 && /^\$uri\/?$/.test(x)) say('warning', `The last entry is not checked but used. If the file does not exist, nginx goes in a circle and answers with 500. Add ${code('=404')}.`, w);
      });
      case 'error_page': return rest(0, (w, i) => {
        const x = w.value;
        if (i === a.length - 1) word(w, 'Page to show.', node, 'url');
        else if (/^=\d*$/.test(x)) word(w, x === '=' ? 'Takes the code from the page.' : `Changes the code to ${x.slice(1)}.`, node, 'operator');
        else { word(w, codeText(x) ?? 'Code.', node, 'number'); if (!/^\d{3}$/.test(x)) say('error', `${code(x)} is no code of an answer.`, w); }
      });
      case 'add_header': case 'add_trailer': case 'proxy_set_header': case 'grpc_set_header': case 'proxy_hide_header': case 'proxy_pass_header':
        word(w0, HEADERS[v[0].toLowerCase()] ?? 'Name of the header field.', node, 'identifier');
        if (a[1]) word(a[1], v[1] === '' ? 'Empty: the field is not sent.' : 'Value.', node, 'string');
        if (a[2]) { word(a[2], v[2] === 'always' ? 'Also with errors such as 404 and 500.' : 'Value.', node, 'keyword', v[2] === 'always' ? 'verified' : 'structural'); if (v[2] !== 'always') say('error', `Only ${code('always')} can stand here. Put a value with spaces in quotes.`, a[2]); }
        if (/:$/.test(v[0])) say('error', 'The name of a header field has no colon here.', w0);
        return;
      case 'set': word(w0, 'Name of the variable.', node, 'variable'); if (!v[0].startsWith('$')) say('error', `The name of a variable begins with ${code('$')}.`, w0); return rest(1, w => { word(w, w.value === '' ? 'Empty value.' : 'Value.', node, 'string'); });
      case 'map': case 'num_map': case 'split_clients': word(w0, 'Value that decides.', node, 'string'); if (a[1]) word(a[1], 'Variable that gets the result.', node, 'variable'); return;
      case 'geo': rest(0, (w, i) => { word(w, i === a.length - 1 ? 'Variable that gets the result.' : 'Address that decides.', node, 'variable'); }); return;
      case 'upstream': word(w0, 'Name of the group.', node, 'identifier'); return;
      case 'server': word(w0, addressText(v[0]), node, 'url'); if (WEB.test(v[0])) say('error', `Only the address here, without ${code(WEB.exec(v[0])![0])}. The protocol belongs to ${code('proxy_pass')}.`, w0); return listed('server', 1, 'Parameter.', true);
      case 'allow': case 'deny': word(w0, v[0] === 'all' ? 'Everyone.' : v[0] === 'unix:' ? 'Connections over sockets.' : /\/\d+$/.test(v[0]) ? 'This network.' : 'This address.', node, v[0] === 'all' ? 'keyword' : 'identifier');
        if (!/^(all|unix:|[\d.]+(\/\d{1,2})?|[\da-f:.]+(\/\d{1,3})?|\$.*)$/i.test(v[0])) say('error', `${code(n)} needs an address, a network or ${code('all')}, not a name.`, w0);
        return;
      case 'access_log': word(w0, v[0] === 'off' ? 'Writes no log.' : v[0].startsWith('syslog:') ? 'Sends the log to syslog.' : 'File of the log.', node, 'path'); return rest(1, w => { if (!param(w, PARAMS.access_log, node)) word(w, w.value === 'combined' ? 'The usual format.' : 'Name of the format.', node, 'identifier'); });
      case 'error_log': word(w0, v[0] === 'stderr' ? 'Error output of nginx.' : v[0].startsWith('syslog:') ? 'Sends the log to syslog.' : 'File of the log.', node, 'path'); if (v[0] === 'off') say('warning', `This writes to a file with the name ${code('off')}. For no log, write ${code('error_log /dev/null;')}.`, w0); return listed('error_log', 1, 'Level.', true);
      case 'log_format': word(w0, 'Name of the format.', node, 'identifier'); return rest(1, w => { if (!param(w, PARAMS.log_format, node)) word(w, 'Text of one line. nginx fills in the variables.', node, 'string'); });
      case 'resolver': return rest(0, w => { if (!param(w, PARAMS.resolver, node)) word(w, 'DNS server.', node, 'url'); });
      case 'limit_req_zone': case 'limit_conn_zone': word(w0, 'Key. Each value is counted by itself.', node, 'variable'); return listed(n, 1, 'Value.', true);
      case 'limit_req': return listed(n, 0, 'Value.', true);
      case 'limit_conn': word(w0, 'Name from `limit_conn_zone`.', node, 'identifier'); if (a[1]) word(a[1], 'Allowed connections.', node, 'number'); return;
      case 'expires': return rest(0, w => {
        if (param(w, PARAMS.expires, node)) return;
        const daily = /^@(.+)$/.exec(w.value), t = timeText((daily?.[1] ?? w.value).replace(/^[-+]/, ''));
        word(w, !t ? 'Time.' : daily ? `Every day at this time: ${t} after midnight.` : w.value.startsWith('-') ? 'In the past: browsers must ask again.' : `${t}.`, node, t ? 'number' : 'argument');
        if (/^[-+@]?\d/.test(w.value) && !t) say('error', `${code(w.value)} is no time for nginx. Write it like ${code('30d')}.`, w);
      });
      case 'user': word(w0, 'User.', node, 'identifier'); if (a[1]) word(a[1], 'Group.', node, 'identifier'); if (v[0] === 'root') say('warning', 'The workers then run as root. An attacker who gets into nginx controls the whole computer.', w0); return;
      case 'include': word(w0, /[*?]/.test(v[0]) ? 'All files that match, in order of their names.' : /mime\.types$/.test(v[0]) ? 'File of nginx with the types of content.' : /fastcgi_params$|fastcgi\.conf$/.test(v[0]) ? 'File of nginx with the values for FastCGI.' : /(uwsgi|scgi)_params$/.test(v[0]) ? 'File of nginx with the values for Python and similar servers.' : 'File to read.', node, 'path'); return;
      case 'zone': word(w0, 'Name of the memory.', node, 'identifier'); if (a[1]) plain(a[1], 's', node, n); return;
      case 'auth_basic': word(w0, v[0] === 'off' ? 'No password here.' : 'Text for the login window.', node, v[0] === 'off' ? 'keyword' : 'string'); return;
      case 'keepalive_timeout': rest(0, (w, i) => { if (i) { const t = timeText(w.value); word(w, t ? `Tells browsers: ${t}.` : 'Time.', node, 'number'); } else plain(w, 't', node, n); }); return;
      case 'sub_filter': word(w0, 'Text to replace.', node, 'string'); if (a[1]) word(a[1], 'New text.', node, 'string'); return;
      case 'env': word(w0, v[0].includes('=') ? 'Sets this environment variable.' : 'Keeps this environment variable.', node, 'assignment'); return;
      case 'proxy_redirect': return rest(0, (w, i) => { word(w, w.value === 'off' ? 'Changes nothing.' : w.value === 'default' ? 'Replaces the address from `proxy_pass` by that of the location.' : i ? 'New address.' : 'Address to replace.', node, /^(off|default)$/.test(w.value) ? 'keyword' : 'url'); });
      case 'satisfy': case 'limit_except': if (n === 'limit_except') return rest(0, w => { word(w, `The method ${code(w.value)} is not limited.`, node, 'keyword'); });
    }
    if (/^(fastcgi|scgi|uwsgi)_param$/.test(n)) { word(w0, 'Name of the value.', node, 'identifier'); if (a[1]) word(a[1], 'Value.', node, 'string'); if (a[2]) word(a[2], 'Only if the value is not empty.', node, 'keyword', v[2] === 'if_not_empty' ? 'verified' : 'structural'); return; }
    if (/_cache$/.test(n) && /^(proxy|fastcgi|uwsgi|scgi)/.test(n)) { word(w0, v[0] === 'off' ? 'No cache.' : 'Name from `keys_zone`.', node, v[0] === 'off' ? 'keyword' : 'identifier'); return; }
    if (/_cache_valid$/.test(n)) return rest(0, (w, i) => { if (i === a.length - 1) plain(w, 't', node, n); else word(w, w.value === 'any' ? 'All codes.' : codeText(w.value) ?? 'Code.', node, 'number'); });
    if (/_types$/.test(n)) return rest(0, w => { word(w, w.value === '*' ? 'All types.' : 'Type of content.', node, 'type'); if (n === 'gzip_types' && w.value === 'text/html') say('info', `nginx always compresses ${code('text/html')}. It warns if the type is named here.`, w); });
    if (n === 'index') return rest(0, w => { word(w, 'File for the start page of a folder.', node, 'path'); });
    if (/^(ssl_certificate|ssl_certificate_key|root|alias)$/.test(n)) { word(w0, n === 'ssl_certificate' ? 'File with the certificate.' : n === 'ssl_certificate_key' ? 'File with the secret key.' : 'Folder.', node, 'path'); return rest(1, w => { word(w, 'Value.', node, 'argument', 'structural'); }); }
    const key = PARAMS_OF.find(([re]) => re.test(n))?.[1] ?? (Object.hasOwn(PARAMS, n) ? n : '');
    if (key) {
      const free = new Set(['cache_path', 'cookie_flags', 'bind', 'hash', 'sticky', 'valid_referers', 'image_filter', 'thread_pool', 'health_check']);
      return rest(0, (w, i) => {
        if (param(w, PARAMS[key], node)) {
          if (key === 'protocols' && /^(SSLv[23]|TLSv1(\.1)?)$/.test(w.value)) say('warning', `${code(w.value)} is old and unsafe. Use ${code('TLSv1.2 TLSv1.3')}.`, w);
          return;
        }
        if (!free.has(key) && !w.value.includes('$')) { const hint = near(w.value, Object.keys(PARAMS[key])); say(hint ? 'error' : 'warning', `${code(n)} does not know ${code(w.value)}.${hint}`, w); }
        word(w, key === 'cache_path' && !i ? 'Folder of the cache.' : key === 'thread_pool' && !i ? 'Name of the threads.' : key === 'hash' ? 'Value that decides.' : 'Value.', node, 'argument', key === 'cache_path' || key === 'hash' ? 'verified' : 'structural');
      });
    }
    const type = d?.type ?? '';
    if (type.startsWith('{') && a.length === 1) {
      const allowed = type.slice(1, -1).split(',');
      if (!allowed.includes(v[0]) && !v[0].includes('$')) say('error', `${code(n)} allows only ${allowed.map(code).join(', ')}.`, w0);
      word(w0, v[0] === 'on' ? 'Yes.' : v[0] === 'off' ? 'No.' : 'One of the allowed values.', node, 'keyword');
      return;
    }
    rest(0, (w, i) => { const types = type.replace('*', ''); plain(w, types[Math.min(i, types.length - 1)] ?? '', node, n); });
    void up;
  };

  const condition = (s: Statement, node: SyntaxNode | undefined) => {
    const a = s.args, first = a[0], last = a.at(-1)!, inner = src.slice(first.start, last.end);
    if (!inner.startsWith('(') ) { rawWords(a, node); return say('error', `The condition needs round brackets: ${code('if ($variable = value)')}.`, first); }
    // nginx also accepts `)` after a quoted word, so the brackets are found in the text.
    const text = src.slice(first.start, s.open < 0 ? last.end : s.open).trimEnd(), end = first.start + text.length;
    if (!text.endsWith(')')) { rawWords(a, node); return say('error', `The ${code(')')} of the condition is missing.`, first); }
    b.add('operator', first.start, first.start + 1, 'Start of the condition.', node);
    const body = text.slice(1, -1), base = first.start + 1, m = /^(\s*)(?:(!?-[fdex])\s+([\s\S]+?)|(\$\{?\w+\}?)(?:(\s*)(!=|!~\*|!~|~\*|~|=)(\s*)([\s\S]+?))?)(\s*)$/.exec(body);
    const at = (off: number, len: number, raw = src.slice(off, off + len)): NginxWord => ({ value: raw.replace(/^(["'])([\s\S]*)\1$/, '$2'), raw, start: off, end: off + len, quoted: /^["']/.test(raw) });
    if (!m) { b.add('argument', base, end - 1, 'Condition.', node, 'unknown'); if (body.trim()) say('error', /&&|\|\|/.test(body) ? 'nginx knows no `&&` and `||`. Use `map`, or several `if` with a variable.' : `nginx knows only conditions like ${code('$variable')}, ${code('$variable = text')}, ${code('$variable ~ regex')} and ${code('-f file')}.`, { start: base, end: end - 1 }); else say('error', 'The condition is empty.', first); }
    else if (m[2]) {
      const p = base + m[1].length;
      b.add('operator', p, p + m[2].length, `Is ${FILE_TEST[m[2]]}.`, node);
      word(at(base + body.length - m[9].length - m[3].length, m[3].length), 'File to check.', node, 'path');
      if (/^!-[fe]$/.test(m[2])) say('info', `${code('try_files')} does the same, faster and without surprises.`, { start: first.start, end });
    } else {
      const p = base + m[1].length;
      word(at(p, m[4].length), 'Variable.', node, 'variable');
      if (m[6]) {
        const o = p + m[4].length + m[5].length, r = o + m[6].length + m[7].length, value = at(r, m[8].length);
        b.add('operator', o, o + m[6].length, `True if the variable ${COMPARE[m[6]]}.`, node);
        word(value, m[6].includes('~') ? 'Regular expression.' : value.value === '' ? 'Empty text.' : 'Text to compare.', node, 'string');
        if (/&&|\|\|/.test(m[8]) && !m[6].includes('~')) say('error', 'nginx knows no `&&` and `||`. Use `map`, or several `if` with a variable.', value);
        if (m[6] === '=' && m[8].startsWith('=')) say('error', `One ${code('=')} is enough in nginx.`, value);
      } else if (node) node.children.at(-1)!.explanation += ' True if it is not empty and not `0`.';
    }
    b.add('operator', end - 1, end, 'End of the condition.', node);
  };
  const rawWords = (a: NginxWord[], node: SyntaxNode | undefined) => { for (const w of a) word(w, 'Value.', node, 'argument', 'structural'); };

  /** Lines in tables such as `map` and `types`. */
  const row = (s: Statement, table: string, up: SyntaxNode | undefined) => {
    const w = s.name, x = w.value, a = s.args;
    const node = b.add('clause', s.start, s.end, '', up);
    if (!node) return;
    const first = (text: string, kind: Parameters<Builder['add']>[0] = 'string') => word(w, text, node, kind), others = (text: string, kind: Parameters<Builder['add']>[0] = 'string') => { for (const y of a) word(y, text, node, kind); };
    node.explanation = 'Line of the table.';
    if (x === 'include') { node.explanation = 'Reads more lines from this file.'; first('Reads a file.', 'keyword'); others('File to read.', 'path'); return; }
    if (table === 'types') { node.explanation = `Files with ${a.length === 1 ? 'this ending have' : 'these endings have'} this type.`; first('Type of content.', 'type'); others('Ending of a file.', 'identifier'); if (!/\//.test(x)) say('error', `First comes the type, such as ${code('text/css')}, then the endings.`, w); return; }
    if (table === 'split_clients') { node.explanation = x === '*' ? 'All others get this value.' : 'This share of the visitors gets this value.'; first(x === '*' ? 'The rest.' : 'Share of the visitors.', 'number'); others('Value.'); if (!/^(\*|\d{1,3}(\.\d{1,2})?%)$/.test(x)) say('error', `Write the share like ${code('10%')}, or ${code('*')} for the rest.`, w); return; }
    if (table === 'match') { node.explanation = 'Condition for a good answer.'; first({ status: 'Code of the answer.', header: 'Header field of the answer.', body: 'Text of the answer.', require: 'Variables that must have a value.', send: 'Data to send.', expect: 'Data that must arrive.' }[x] ?? 'Setting.', 'keyword'); others('Value.'); return; }
    if (table === 'geo' || table === 'map' || table === 'num_map') {
      if (x === 'default') { node.explanation = 'If nothing else fits.'; first('All others.', 'keyword'); }
      else if (table === 'map' && (x === 'hostnames' || x === 'volatile') && !a.length) { node.explanation = x === 'volatile' ? 'The value is not remembered.' : 'Allows names of websites with `*`.'; first(node.explanation, 'keyword'); }
      else if (table === 'geo' && /^(ranges|proxy|proxy_recursive|delete|volatile)$/.test(x)) { node.explanation = { ranges: 'Addresses are written from–to.', proxy: 'Trusted proxy.', proxy_recursive: 'Skips all trusted proxies.', delete: 'Removes this network.', volatile: 'The value is not remembered.' }[x]!; first(node.explanation, 'keyword'); }
      else { node.explanation = table === 'geo' ? 'Value for these addresses.' : 'Value for this text.'; first(table === 'geo' ? 'Address or network.' : x.startsWith('~*') ? 'Regular expression, capital letters do not count.' : x.startsWith('~') ? 'Regular expression.' : x === '' ? 'Empty text.' : 'Text to compare.'); }
      others('Value.');
      if (a.length > 1) say('error', 'Only one value can stand here. Put text with spaces in quotes.', s);
      else if (!a.length && !/^(hostnames|volatile|ranges|proxy_recursive)$/.test(x)) say('error', 'The value is missing.', s);
      return;
    }
    first('Setting.', 'keyword'); others('Value.');
  };

  const walk = (list: Statement[], at: string, parents: Statement[], up?: SyntaxNode) => {
    const once = new Map<string, Statement>();
    for (const s of list) {
      const n = s.name.value, table = parents.at(-1);
      if (table && isTable(table)) { row(s, table.name.value, up); if (s.block) walk(s.block, '', [...parents, s], b.nodes.at(-1)); continue; }
      const d = s.name.quoted ? undefined : DIRECTIVES.get(n), here = d && at ? fits(n, at) : undefined, unchecked = !at;
      const extra = d?.kind === 'p' ? ' Only in NGINX Plus.' : d?.kind === 'x' ? ' Needs an extra module.' : '';
      const node = b.add(s.block || s.code ? 'keyword' : 'clause', s.start, s.end, d ? `${n === 'server' && !s.block ? 'One server of the group.' : d.text}${extra}${d.usual && !s.block && d.usual !== '""' && !/_set_header$/.test(n) ? ` Default: ${code(d.usual)}.` : ''}` : s.code ? 'Lua code of OpenResty. CMDUS does not explain it here.' : 'CMDUS does not know this directive. It can come from an extra module.', up, d ? 'verified' : 'unknown');
      if (!node) continue;
      b.add(d ? 'option' : 'unknown', s.name.start, s.name.end, d ? 'Name of the directive.' : 'Unknown directive.', node, d ? 'structural' : 'unknown');
      if (!d) {
        const letters = [...DIRECTIVES.values()].filter(x => !at || x.places.some(p => p.in === '*' || p.in.includes(at))).map(x => x.name);
        const hint = near(n, letters);
        if (/[=:]$/.test(n) || /^[=:]$/.test(s.args[0]?.value ?? '')) say('error', `nginx writes ${code('name value;')} without ${code('=')} or ${code(':')}.`, s.name);
        else if (hint && !s.code) say('error', `nginx has no directive ${code(n)}.${hint}`, s.name);
        rawWords(s.args, node);
        if (s.block) walk(s.block, '', [...parents, s], node);
        continue;
      }
      if (!here && !unchecked) {
        const where = [...new Set(d.places.flatMap(p => [...p.in]))].map(l => PLACES[l]).filter(Boolean);
        say('error', `${code(n)} is not allowed in ${PLACES[at] ?? 'this place'}. It belongs in ${where.slice(0, 5).join(', ')}.`, s.name);
      } else if (here && here.args !== '?') {
        const c = s.args.length, need = here.args, block = need.includes('b');
        if (block && !s.block) say('error', `${code(n)} needs a block in braces.`, s);
        else if (!block && s.block) say('error', `${code(n)} has no block. It ends with ${code(';')}.`, s.name);
        else if (!need.includes('?')) {
          const digits = need.replace(/[^0-9]/g, '');
          const ok = need.includes('.') || (need.includes('f') ? c === 1 : need.includes('+') ? c >= 1 : need.includes('#') ? c >= 2 : digits.includes(String(c)));
          if (!ok) say('error', `${code(n)} needs ${need.includes('f') ? '`on` or `off`' : need.includes('+') ? 'a value' : need.includes('#') ? 'at least two values' : digits === '0' ? 'no value' : `${[...digits].join(' or ')} value${digits === '1' ? '' : 's'}`}, but has ${c || 'none'}.${c > 1 && /header|log_format|auth_basic/.test(n) ? ' Put a value with spaces in quotes.' : ''}`, s);
        }
        if (need.includes('f') && s.args.length === 1 && !/^(on|off)$/i.test(s.args[0].value)) say('error', `${code(n)} allows only ${code('on')} and ${code('off')}.`, s.args[0]);
        const single = need.includes('f') || need === '1' && /^[tsn]$/.test(d.type) || /^(root|alias|proxy_pass|fastcgi_pass|location_pass)$/.test(n);
        const before = once.get(n);
        if (single && before) say('error', `${code(n)} already is in line ${before.line}. nginx allows it only once here.`, s);
        once.set(n, s);
      }
      if (d.kind === 'o') obsolete(s, at);
      values(s, at, node, parents);
      if (s.code) continue;
      if (s.block) {
        b.add('operator', s.open, s.open + 1, 'Start of the block.', node, 'structural');
        walk(s.block, placeIn(n, at), [...parents, s], node);
        if (s.close >= 0) b.add('operator', s.close, s.close + 1, 'End of the block.', node, 'structural');
        node.children.sort((x, y) => x.start - y.start);
      }
    }
    checks(list, at, parents);
  };

  const obsolete = (s: Statement, at: string) => {
    const n = s.name.value;
    if (n === 'ssl') { if (!/[MN]/.test(at)) say('error', `${code('ssl')} was removed in nginx 1.25.1. Write ${code('listen 443 ssl;')} instead.`, s); }
    else if (/^http2_(push|push_preload|max_concurrent_pushes)$/.test(n)) say('warning', `${code(n)} has no effect since nginx 1.25.1. Delete the line.`, s);
    else say('warning', `${code(n)} is obsolete. ${DIRECTIVES.get(n)!.text.replace(/^Old\. /, '')}`, s);
  };

  /* ---- Checks across several lines ---- */
  const find = (list: Statement[], n: string) => list.filter(s => s.name.value === n);
  const inherited = (n: string, list: Statement[], parents: Statement[]) => find(list, n).length > 0 || parents.some(p => find(p.block ?? [], n).length > 0);
  const checks = (list: Statement[], at: string, parents: Statement[]) => {
    const me = parents.at(-1), foreign = list.some(s => s.name.value === 'include' && !/mime\.types|_params$|fastcgi\.conf/.test(s.args[0]?.value ?? '')) || gaps.some(([g]) => !me || me.start < g && g < me.end);
    // Lines that nginx takes over from outside only if there is none here.
    for (const n of ['add_header', 'proxy_set_header', 'grpc_set_header', 'fastcgi_param', 'uwsgi_param']) {
      const mine = find(list, n);
      if (!mine.length || n === 'add_header' && inherited('add_header_inherit', list, parents)) continue;
      const outer = [...parents.slice(0, -1)].reverse().map(p => find(p.block ?? [], n)).find(l => l.length);
      const lost = outer?.filter(o => !mine.some(m => m.args[0]?.value.toLowerCase() === o.args[0]?.value.toLowerCase()));
      if (lost?.length) say('warning', `Because of this line, nginx ignores all ${code(n)} lines of the outer block here, for example ${code(lost[0].args[0].value)} in line ${lost[0].line}. Repeat them here if you need them.`, mine[0]);
    }
    // The first fitting rule wins.
    const rules = list.filter(s => /^(allow|deny)$/.test(s.name.value)), all0 = rules.findIndex(s => s.args[0]?.value === 'all');
    if (all0 >= 0 && all0 < rules.length - 1) say('warning', `nginx takes the first rule that fits, so the rules after ${code(`${rules[all0].name.value} all`)} have no effect.`, rules[all0 + 1]);
    else if (rules.length && all0 < 0 && !foreign && rules.every(s => s.name.value === 'allow')) say('warning', `Without ${code('deny all;')} at the end, everyone else can enter too.`, rules.at(-1)!);
    for (const s of [...find(list, 'root'), ...find(list, 'alias')]) if (/^\/(etc|root|home|var|usr)?\/?$/.test(s.args[0]?.value ?? '')) say('warning', 'This shows visitors a whole folder of the system. Use a folder that has only the website.', s);
    if (find(list, 'alias').length && find(list, 'root').length) say('error', `${code('root')} and ${code('alias')} cannot be used together.`, find(list, 'alias')[0]);

    if (at === 's' || at === 'l') locations(list);
    if (at === 'l' && me) inLocation(me, list, parents);
    if (at === 's' && me) inServer(me, list, parents, foreign);
    if (at === 'j' && me) {
      const risky = list.find(s => !/^(return|rewrite|set|break|limit_rate|limit_rate_after)$/.test(s.name.value));
      if (risky) say('info', `Inside of ${code('if')} in a location, only ${code('return')}, ${code('rewrite … last')} and ${code('set')} are safe. ${code(risky.name.value)} can bring surprises. Another location or ${code('map')} is better.`, risky);
    }
    if (at === 'h' || at === 'S') servers(list, at);
    if (at === 'm' && root === 'm' && !me && !foreign && (find(list, 'http').length || find(list, 'stream').length) && !find(list, 'events').length) say(list.some(s => /^(worker_processes|user|pid)$/.test(s.name.value)) ? 'error' : 'info', `nginx does not start without a block ${code('events { }')}, even if it is empty.`, list[0]);
    if (at === 'u' || at === 'U') {
      const servers = find(list, 'server');
      if (me && !servers.length && !foreign && !find(list, 'state').length) say('error', `The group needs at least one ${code('server')}.`, me);
      else if (servers.length && servers.every(s => s.args.some(w => w.value === 'down'))) say('warning', 'All servers of this group are turned off.', servers[0]);
      const keep = find(list, 'keepalive')[0], order = keep && list.slice(list.indexOf(keep)).find(s => /^(ip_hash|least_conn|hash|random|least_time)$/.test(s.name.value));
      if (order) say('warning', `${code(order.name.value)} must stand before ${code('keepalive')}.`, order);
      const plan = list.find(s => /^(ip_hash|hash|random)$/.test(s.name.value)), backup = plan && list.slice(list.indexOf(plan)).filter(s => s.name.value === 'server').flatMap(s => s.args).find(w => w.value === 'backup');
      if (backup) say('error', `${code('backup')} does not work after ${code(plan!.name.value)}. nginx does not start.`, backup);
    }
  };

  const pathOf = (s: Statement) => { const r = readLocation(s); return r; };
  const locations = (list: Statement[]) => {
    const seenAt = new Map<string, Statement>();
    for (const s of find(list, 'location')) {
      const l = pathOf(s), key = `${l.sign === '^~' ? '' : l.sign} ${l.path}`, before = seenAt.get(key);
      if (before) say('error', `The same location already is in line ${before.line}.`, { start: s.start, end: s.open < 0 ? s.end : s.open });
      seenAt.set(key, s);
    }
  };
  const inLocation = (me: Statement, list: Statement[], parents: Statement[]) => {
    const { sign, path } = pathOf(me), regex = sign === '~' || sign === '~*', alias = find(list, 'alias')[0], pass = find(list, 'proxy_pass')[0], head = { start: me.start, end: me.open < 0 ? me.end : me.open };
    if (alias && !regex && sign !== '=') {
      const to = alias.args[0]?.value ?? '';
      if (to.endsWith('/') && !path.endsWith('/')) say('warning', `With ${code(`${path}../`)} a visitor gets out of this folder. End the location with ${code('/')} too: ${code(`location ${path}/`)}.`, head);
      else if (path.endsWith('/') && to && !to.endsWith('/') && !to.includes('$')) say('warning', `The ${code('/')} is missing at the end of the folder: ${code(`${path}a.txt`)} becomes ${code(`${to}a.txt`)}.`, alias);
    }
    if (alias && regex && !/\$\w/.test(alias.args[0]?.value ?? '')) say('warning', `With a regular expression, ${code('alias')} needs the found text, for example ${code('alias /srv/files/$1;')}.`, alias);
    if (pass) checkPass(pass, me, sign, path);
    if (path.startsWith('@') && parents.at(-2)?.name.value === 'location') say('error', 'A location with a name must stand directly in `server`.', head);
    if (find(list, 'stub_status').length || find(list, 'api').length) if (!inherited('allow', list, parents) && !inherited('deny', list, parents) && !inherited('auth_basic', list, parents) && !find(list, 'include').length) say('warning', `Everyone can see these numbers. Add ${code('allow 127.0.0.1;')} and ${code('deny all;')}.`, find(list, 'stub_status')[0] ?? find(list, 'api')[0]);
    const dav = find(list, 'dav_methods')[0];
    if (dav && dav.args[0]?.value !== 'off' && !inherited('deny', list, parents) && !inherited('auth_basic', list, parents) && !find(list, 'limit_except').length && !inherited('auth_request', list, parents)) say('warning', 'Everyone can change files here. Protect the location with a password.', dav);
    const up = find(list, 'proxy_set_header').find(s => s.args[0]?.value.toLowerCase() === 'upgrade');
    if (up && !find(list, 'proxy_set_header').some(s => s.args[0]?.value.toLowerCase() === 'connection')) say('warning', `WebSocket also needs ${code('proxy_set_header Connection "upgrade";')}.`, up);
  };
  const checkPass = (pass: Statement, me: Statement, sign: string, path: string) => {
    const w = pass.args[0], v = w?.value ?? '', m = /^https?:\/\/(?:unix:[^:]*:?|[^/]*)(\/.*)?$/.exec(v);
    if (!w) return;
    if (!/^https?:\/\//.test(v) && !v.startsWith('$')) return say('error', `The address must begin with ${code('http://')} or ${code('https://')}.`, w);
    const uri = m?.[1] ?? '', variable = v.includes('$');
    if (variable) {
      const host = /^\w+:\/\/([^/]*)/.exec(v)?.[1] ?? v;
      const literal = host.replace(/\$\{?(request_uri|uri|is_args|args)\b\}?.*$/, '');
      if (!/^[\d.:]+$|^\[/.test(literal) && !all.some(s => s.name.value === 'upstream' && s.args[0]?.value === literal) && !all.some(s => s.name.value === 'resolver') && !includes) say('info', `With a variable in the address, nginx looks the name up for each request and needs a ${code('resolver')}. An address or a group from ${code('upstream')} works without it.`, w);
      return;
    }
    if (uri && (sign === '~' || sign === '~*' || path.startsWith('@'))) return say('error', `In a location with ${path.startsWith('@') ? 'a name' : 'a regular expression'}, the address cannot have a path. Delete ${code(uri)}.`, w);
    if (!uri || sign === '=' || !path.startsWith('/')) return;
    const example = `${uri}${'/users'.slice(path.endsWith('/') ? 1 : 0)}`;
    if (path !== '/' && path.endsWith('/') !== uri.endsWith('/')) say('warning', `${code(path)} is replaced by ${code(uri)}, so ${code(`${path.replace(/\/$/, '')}/users`)} becomes ${code(example)}. Both should end with ${code('/')}, or both should not.`, w);
    else if (path !== '/') say('info', `${code(path)} is replaced by ${code(uri)}: ${code(`${path.replace(/\/$/, '')}/users`)} becomes ${code(example)}. Without a path in ${code('proxy_pass')}, the address stays as it is.`, w);
    void me;
  };
  const inServer = (me: Statement, list: Statement[], parents: Statement[], foreign: boolean) => {
    const listens = find(list, 'listen'), tls = listens.find(s => s.args.some(w => /^(ssl|quic)$/.test(w.value))), outer = parents.some(p => p !== me && (p.block ?? []).some(s => s.name.value === 'include'));
    for (const s of listens) {
      const old = s.args.find(w => w.value === 'http2');
      if (old) say('info', `Since nginx 1.25.1, ${code('http2 on;')} as a line of its own replaces this word.`, old);
      if (/(^|:)443$/.test(s.args[0]?.value ?? '') && !s.args.some(w => /^(ssl|quic)$/.test(w.value)) && !find(list, 'ssl').length) say('warning', `Port 443 is for HTTPS, but ${code('ssl')} is missing: ${code(`listen ${s.args[0].value} ssl;`)}.`, s);
      if (/(^|:)80$/.test(s.args[0]?.value ?? '') && s.args.some(w => w.value === 'ssl')) say('warning', 'Port 80 is for HTTP. With `ssl` browsers get an error here.', s);
    }
    if (tls && !foreign && !outer && !find(list, 'ssl_reject_handshake').length && !inherited('acme_certificate', list, parents)) {
      if (!inherited('ssl_certificate', list, parents)) say('error', `HTTPS needs a certificate. Add ${code('ssl_certificate')} and ${code('ssl_certificate_key')}.`, tls);
      else if (!inherited('ssl_certificate_key', list, parents)) say('error', `The secret key is missing. Add ${code('ssl_certificate_key')}.`, find(list, 'ssl_certificate')[0] ?? tls);
    }
    const redirect = find(list, 'return').find(s => /^30[12378]$/.test(s.args[0]?.value ?? ''));
    if (redirect && tls && /^https:\/\/(\$host|\$server_name)\$(request_uri|uri)$/.test(redirect.args[1]?.value ?? '')) say('warning', 'This server already uses HTTPS, so the redirect leads to itself. Put it into a server for port 80.', redirect);
  };
  const servers = (list: Statement[], at: string) => {
    const defaults = new Map<string, Statement>(), names = new Map<string, Statement>(), zones = new Set<string>();
    for (const s of find(list, 'server')) {
      const listens = find(s.block ?? [], 'listen'), ports = listens.length ? listens.map(l => { const p = l.args[0]?.value ?? ''; return `${/^\d+$/.test(p) ? `*:${p}` : p}${l.args.some(w => /^(udp|quic)$/.test(w.value)) ? '/udp' : ''}`; }) : ['*:80'];
      if (at === 'S' && !listens.length && !find(s.block ?? [], 'include').length) say('error', `A server in ${code('stream')} needs ${code('listen')}.`, s.name);
      listens.forEach((l, i) => {
        if (!l.args.some(w => /^default(_server)?$/.test(w.value))) return;
        const before = defaults.get(ports[i]);
        if (before) say('error', `Only one server can be the default for this port. The other one is in line ${before.line}.`, l); else defaults.set(ports[i], l);
      });
      if (at !== 'h') continue;
      const own = find(s.block ?? [], 'server_name').flatMap(x => x.args);
      for (const w of own.length ? own : [undefined]) for (const p of new Set(ports)) {
        const key = `${p} ${w?.value.toLowerCase() ?? ''}`, before = names.get(key);
        if (before && before !== s) say('warning', w ? `The server in line ${before.line} already has the name ${code(w.value)} on this port. nginx ignores it here.` : `The server in line ${before.line} already answers requests without a name on this port. Add a ${code('server_name')}.`, w ?? s.name);
        else names.set(key, s);
      }
    }
    if (root !== 'm' || includes) return;
    for (const s of all) for (const w of s.args) { const m = /^(?:keys_)?zone=([\w.-]+):/.exec(w.value); if (m && /_zone$|_path$/.test(s.name.value)) zones.add(m[1]); }
    for (const s of all) {
      const n = s.name.value, z = n === 'limit_req' ? /^zone=(.+)$/.exec(s.args.find(w => /^zone=/.test(w.value))?.value ?? '')?.[1] : n === 'limit_conn' ? s.args[0]?.value : /^(proxy|fastcgi|uwsgi|scgi)_cache$/.test(n) && s.args[0]?.value !== 'off' && !s.args[0]?.value.includes('$') ? s.args[0]?.value : undefined;
      if (z && !zones.has(z)) say('error', `This file does not create the memory ${code(z)}. Add ${code(n === 'limit_req' ? `limit_req_zone $binary_remote_addr zone=${z}:10m rate=10r/s;` : n === 'limit_conn' ? `limit_conn_zone $binary_remote_addr zone=${z}:10m;` : `${n}_path … keys_zone=${z}:10m;`)} to ${code(at === 'h' ? 'http' : 'stream')}.`, s);
    }
  };

  walk(statements, root, []);
  for (const [s, e, text] of [...comments.map(c => [...c, 'Comment. nginx ignores it.'] as const), ...gaps.map(g => [...g, 'Placeholder: lines were left out here.'] as const)]) {
    let up: SyntaxNode | undefined;
    for (let next = b.nodes.find(x => x.start <= s && x.end >= e); next; next = up.children.find(x => x.start <= s && x.end >= e)) up = next;
    b.add('comment', s, e, text, up);
    if (up) up.children.sort((x, y) => x.start - y.start);
  }
  b.nodes.sort((x, y) => x.start - y.start);
  for (const m of src.matchAll(/[“”„‘’]/g)) if (!comments.some(([s, e]) => s <= m.index && m.index < e)) { say('warning', 'This is a typographic quote. nginx knows only `"` and `\'`.', { start: m.index, end: m.index + 1 }); break; }
  return { nodes: b.nodes, diagnostics: b.diagnostics };
}

function addressText(v: string): string {
  if (v === 'off') return 'None.';
  if (v.startsWith('unix:')) return 'Socket file on this computer.';
  const port = /:(\d+)$/.exec(v)?.[1];
  return /^(localhost|127\.|\[::1\])/.test(v) ? `This computer${port ? `, port ${port}` : ''}.` : port ? `Address, port ${port}.` : 'Address.';
}

/** Sign and path of a location. */
export function readLocation(s: Statement): { sign: string; path: string } {
  const a = s.args;
  if (a.length > 1) return { sign: a[0].value, path: a[1].value };
  const m = /^(\^~|~\*|~|=)?([\s\S]*)$/.exec(a[0]?.value ?? '')!;
  return { sign: m[1] ?? '', path: m[2] };
}

/** Words that other languages also have at the beginning of a line. */
const COMMON = /^(return|break|if|include|use|set|env|user|match|state|pass|scope|default|uri|status|map|hash|zone|proxy|protocol|timeout|types|stream|http|mail|server|events)$/;
/** Text with a block or line that only nginx has. */
export function looksLikeNginx(src: string): boolean {
  // Only short pieces go through the patterns, so that no text can make them slow.
  const text = src.slice(0, 20000).split('\n').filter(l => !l.trimStart().startsWith('#')).join('\n').trimStart(), s = text.slice(0, 1500);
  if (/^(http|events|stream|server|upstream\s+[\w.-]+|location\s+[^\s{};][^{};]*|(map|split_clients)\s+\S+\s+\$\w+|geo(\s+\$\w+)?\s+\$\w+|types)\s*\{\s*(\}|\.\.\.|["'$~\w.*/-]+[^{}:=]*?(;|\{|\}))/.test(s) && /;|\{\s*(\.\.\.)?\s*\}/.test(s)) return true;
  if (/^(upstream\s+[\w.-]+|location\s+(=\s*\/|~|\^~|[/@])[^{};]*|(map|split_clients|num_map)\s+\S+\s+\$\w+|charset_map\s+\S+\s+\S+)\s*\{[^{};]*[;}]/.test(s) || /^log_format\s+\w+\s+(escape=\w+\s+)?['"]/.test(s)) return true;
  if (/^if\s*\((\$\w+|!?-[fdex]\s)[^{}]*\)\s*\{[^{}]*;\s*\}/.test(s) || /^server\s+(unix:|[\w-]+[.:]\S*[\s;])[^{}()]*;\s*(\n|$)/.test(s) || /^rewrite\s+\^\S+\s+\S+(\s+(last|break|redirect|permanent))?;/.test(s)) return true;
  const lines = text.split('\n', 400).map(l => l.trim().slice(0, 300)).filter(Boolean);
  const known = (l: string) => { const m = /^([a-z][a-z\d_]*)\s+(?![=:(])\S.*[;{]\s*(#.*)?$/.exec(l); return !!m && DIRECTIVES.has(m[1]) && !COMMON.test(m[1]); };
  const hits = lines.filter(known).length;
  return hits > 0 && lines.some(l => /^(http|events|stream|server|upstream\s+[\w.-]+|location\s+\S[^{]*)\s*\{/.test(l)) || hits > 0 && (hits >= 2 || lines.length === 1 && /_|^(listen|gzip|root|expires|allow|deny|sendfile|resolver|alias)\s/.test(lines[0])) && hits * 3 >= lines.length;
}
