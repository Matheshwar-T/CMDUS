/** Java .properties ⇄ JSON, and .properties → YAML (as Spring Boot reads it). */
export const MAX_PROPERTIES = 200_000;

function check(src: string) {
  if (src.length > MAX_PROPERTIES) throw new Error(`Input is longer than ${MAX_PROPERTIES.toLocaleString()} characters.`);
}

const trailing = (s: string) => { let n = 0; while (s[s.length - 1 - n] === '\\') n++; return n; };

/** Follows the rules of java.util.Properties.load. A repeated key keeps its last value. */
export function parseProperties(src: string): Map<string, string> {
  check(src);
  const out = new Map<string, string>();
  const lines = src.split(/\r\n|\r|\n/);
  const unescape = (s: string, line: number) => s.replace(/\\(u[\s\S]{0,4}|[\s\S]|$)/g, (_, c: string) => {
    if (c[0] === 'u') {
      if (!/^u[0-9a-fA-F]{4}$/.test(c)) throw new Error(`Line ${line}: \\u needs four hexadecimal digits.`);
      return String.fromCharCode(parseInt(c.slice(1), 16));
    }
    return { t: '\t', n: '\n', r: '\r', f: '\f' }[c] ?? c;
  });
  for (let i = 0; i < lines.length; i++) {
    const start = i + 1;
    let line = lines[i].replace(/^[ \t\f]+/, '');
    if (!line || line[0] === '#' || line[0] === '!') continue;
    // An odd number of backslashes at the end continues the line.
    const parts: string[] = [];
    while (trailing(line) % 2 === 1) {
      parts.push(line.slice(0, -1));
      line = i + 1 < lines.length ? lines[++i].replace(/^[ \t\f]+/, '') : '';
    }
    const full = parts.join('') + line;
    let k = 0;
    while (k < full.length && !/[=: \t\f]/.test(full[k])) k += full[k] === '\\' ? 2 : 1;
    let v = Math.min(k, full.length);
    while (v < full.length && /[ \t\f]/.test(full[v])) v++;
    if (full[v] === '=' || full[v] === ':') { v++; while (v < full.length && /[ \t\f]/.test(full[v])) v++; }
    out.set(unescape(full.slice(0, k), start), unescape(full.slice(v), start));
  }
  return out;
}
export const propertiesToJson = (src: string) => JSON.stringify(Object.fromEntries(parseProperties(src)), null, 2);

/** Nested objects become dotted keys and arrays become `key[0]`. */
export function jsonToProperties(src: string): string {
  check(src);
  const value: unknown = JSON.parse(src);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('The top level must be a JSON object.');
  const esc = (s: string, key: boolean) => s
    .replace(/[\\\t\n\r\f]/g, c => ({ '\\': '\\\\', '\t': '\\t', '\n': '\\n', '\r': '\\r', '\f': '\\f' })[c]!)
    .replace(key ? /[ =:]|^[#!]/g : /^ /, '\\$&')
    .replace(/[^\x20-\x7e]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const out: string[] = [];
  const go = (v: unknown, path: string, depth: number) => {
    if (depth > 100) throw new Error('Too many nested levels.');
    const items = typeof v === 'object' && v !== null ? Object.entries(v) : [];
    if (!items.length) { out.push(`${esc(path, true)}=${typeof v === 'object' ? '' : esc(String(v), false)}`); return; }
    for (const [k, x] of items) go(x, Array.isArray(v) ? `${path}[${k}]` : path ? `${path}.${k}` : k, depth + 1);
  };
  if (Object.keys(value).length) go(value, '', 0);
  return out.join('\n');
}

type Tree = Map<string | number, Tree | string>;

/** Dotted keys become nested YAML keys and `key[0]` becomes a list. */
export async function propertiesToYaml(src: string): Promise<string> {
  const root: Tree = new Map();
  for (const [key, value] of parseProperties(src)) {
    const path: (string | number)[] = [];
    for (const part of key.split('.')) {
      const m = /^([^[\]]*)((?:\[\d{1,6}\])*)$/.exec(part);
      if (!m) { path.push(part); continue; }
      if (m[1] || !m[2]) path.push(m[1]);
      for (const n of m[2].matchAll(/\d+/g)) path.push(Number(n[0]));
    }
    if (path.length > 100) throw new Error(`${key.slice(0, 40)}… has too many levels.`);
    let at = root;
    path.forEach((p, i) => {
      const next = at.get(p);
      if (i === path.length - 1) {
        if (next instanceof Map) throw new Error(`${key} has a value and also keys below it. YAML cannot hold both.`);
        at.set(p, value);
      } else if (next === undefined) { const m: Tree = new Map(); at.set(p, m); at = m; } else if (typeof next === 'string') throw new Error(`${path.slice(0, i + 1).join('.')} has a value and also keys below it. YAML cannot hold both.`);
      else at = next;
    });
  }
  // Plain integers and booleans need no quotes; everything else stays text.
  const plain = (v: Tree | string): unknown => {
    if (typeof v === 'string') return v === 'true' ? true : v === 'false' ? false : /^(0|-?[1-9]\d{0,14})$/.test(v) ? Number(v) : v;
    const keys = [...v.keys()];
    if (keys.every(k => typeof k === 'number')) {
      const sorted = (keys as number[]).sort((a, b) => a - b);
      if (sorted.some((k, i) => k !== i)) throw new Error('List indexes must start at 0 and have no gaps.');
      return sorted.map(k => plain(v.get(k)!));
    }
    return new Map([...v].map(([k, x]) => [String(k), plain(x)]));
  };
  if (!root.size) return '';
  const YAML = await import('yaml');
  return YAML.stringify(plain(root), { lineWidth: 0 });
}
