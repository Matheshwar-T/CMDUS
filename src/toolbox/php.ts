/** PHP serialize format ⇄ JSON. Parses data only: no class is ever created, unlike unserialize() in PHP. */
export const MAX_PHP = 200_000;
const MAX_DEPTH = 200;

/** Reads PHP `serialize()` output. Objects become `{ "__class": "Name", ... }`. */
export function phpToJson(src: string, indent = 2): string {
  if (src.length > MAX_PHP) throw new Error(`Input is longer than ${MAX_PHP.toLocaleString()} characters.`);
  // String lengths count bytes, not characters.
  const bytes = new TextEncoder().encode(src.trim());
  const dec = new TextDecoder();
  let p = 0;
  const fail = (m: string): never => { throw new Error(`${m} at byte ${p}.`); };
  const ch = () => String.fromCharCode(bytes[p]);
  const eat = (c: string) => { if (p >= bytes.length || ch() !== c) fail(`Expected ${JSON.stringify(c)}`); p++; };
  const until = (c: string) => { const e = bytes.indexOf(c.charCodeAt(0), p); if (e < 0) fail(`Expected ${JSON.stringify(c)}`); const s = dec.decode(bytes.subarray(p, e)); p = e + 1; return s; };
  const count = () => { const n = until(':'); return /^\d{1,9}$/.test(n) ? Number(n) : fail('Invalid length'); };
  const str = () => {
    const n = count();
    eat('"');
    if (p + n >= bytes.length || bytes[p + n] !== 34) fail(`The string is not ${n} bytes long. The text was changed after it was serialized, starting`);
    const s = dec.decode(bytes.subarray(p, p + n));
    p += n + 1;
    return s;
  };
  const int = (n: string): unknown => { if (!/^[+-]?\d+$/.test(n)) fail('Invalid integer'); const v = Number(n); return Number.isSafeInteger(v) ? v : n; };
  const body = (depth: number): [string | number, unknown][] => {
    const n = count(), out: [string | number, unknown][] = [];
    eat('{');
    for (let i = 0; i < n; i++) {
      if (p >= bytes.length || !/[is]/.test(ch())) fail('Expected an array key');
      out.push([value(depth) as string | number, value(depth)]);
    }
    eat('}');
    return out;
  };
  const value = (depth: number): unknown => {
    if (depth > MAX_DEPTH) fail('Too many nested levels');
    if (p >= bytes.length) fail('Unexpected end');
    const t = ch();
    p++;
    if (t === 'N') { eat(';'); return null; }
    if (!/[bidsaOErRC]/.test(t)) { p--; fail('Unknown type'); }
    eat(':');
    if (t === 'b') { const v = until(';'); return v === '1' ? true : v === '0' ? false : fail('Invalid boolean'); }
    if (t === 'i') return int(until(';'));
    if (t === 'd') { const v = until(';'); if (/^-?INF$|^NAN$/.test(v)) return v; return /^[+-]?(\d+\.?\d*|\.\d+)(E[+-]?\d+)?$/i.test(v) ? Number(v) : fail('Invalid number'); }
    if (t === 's') { const s = str(); eat(';'); return s; }
    if (t === 'E') { const s = str(); eat(';'); return { __enum: s }; }
    if (t === 'r' || t === 'R') return { __reference: int(until(';')) };
    if (t === 'a') {
      const items = body(depth + 1);
      return items.every(([k], i) => k === i) ? items.map(([, v]) => v) : Object.fromEntries(items);
    }
    const cls = str();
    eat(':');
    if (t === 'C') { const n = count(); eat('{'); if (p + n >= bytes.length) fail('Unexpected end'); const data = dec.decode(bytes.subarray(p, p + n)); p += n; eat('}'); return { __class: cls, __data: data }; }
    // Private and protected names look like \0Class\0name and \0*\0name.
    return Object.fromEntries([['__class', cls], ...body(depth + 1).map(([k, v]) => [String(k).replace(/^\0[^\0]*\0/, ''), v])]);
  };
  const v = value(0);
  if (p < bytes.length) fail('Extra text');
  return JSON.stringify(v, null, indent);
}

function parse(src: string): unknown {
  if (src.length > MAX_PHP) throw new Error(`Input is longer than ${MAX_PHP.toLocaleString()} characters.`);
  return JSON.parse(src);
}
/** PHP turns array keys such as "5" into integers. */
const intKey = (k: string) => /^(0|-?[1-9]\d{0,14})$/.test(k);
const guard = (d: number) => { if (d > MAX_DEPTH) throw new Error('Too many nested levels.'); };

/** JSON as PHP `serialize()` output. JSON objects become associative arrays. */
export function jsonToPhp(src: string): string {
  const enc = new TextEncoder();
  const go = (v: unknown, d: number): string => {
    guard(d);
    if (v === null) return 'N;';
    if (typeof v === 'boolean') return `b:${Number(v)};`;
    if (typeof v === 'number') return Number.isSafeInteger(v) ? `i:${v === 0 ? 0 : v};` : `d:${String(v).toUpperCase().replace('INFINITY', 'INF')};`;
    if (typeof v === 'string') return `s:${enc.encode(v).length}:"${v}";`;
    const items = Object.entries(v as object);
    return `a:${items.length}:{${items.map(([k, x]) => (Array.isArray(v) || intKey(k) ? `i:${k};` : go(k, d)) + go(x, d + 1)).join('')}}`;
  };
  return go(parse(src), 0);
}

/** JSON as PHP array code. */
export function jsonToPhpCode(src: string): string {
  const q = (s: string) => `'${s.replace(/[\\']/g, '\\$&')}'`;
  const go = (v: unknown, d: number): string => {
    guard(d);
    if (typeof v === 'string') return q(v);
    if (typeof v === 'number' && !Number.isFinite(v)) return v < 0 ? '-INF' : 'INF';
    if (typeof v !== 'object' || v === null) return String(v);
    const items = Object.entries(v);
    if (!items.length) return '[]';
    const pad = '    '.repeat(d + 1);
    return `[\n${items.map(([k, x]) => `${pad}${Array.isArray(v) ? '' : `${intKey(k) ? k : q(k)} => `}${go(x, d + 1)},\n`).join('')}${'    '.repeat(d)}]`;
  };
  return go(parse(src), 0);
}
