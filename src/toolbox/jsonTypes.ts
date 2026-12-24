/** Types for classes, taken from an example in JSON. Used by the Dart, C#, Rust, Kotlin, TypeScript, Swift, Ruby, Perl, Django, Flask and C converters. */
export const MAX_JSON = 200_000;
const MAX_DEPTH = 32;

export type Like = 'datetime' | 'date' | 'uuid' | 'email' | 'url';
export type T = { nullable: boolean } & (
  | { k: 'null' | 'any' | 'bool' | 'int' | 'long' | 'double' }
  /** `like` is set when all examples look like it, `max` is the length of the longest one. */
  | { k: 'string'; like?: Like; max?: number }
  | { k: 'list'; of?: T }
  | { k: 'object'; fields: Map<string, T>; name: string });
export type Obj = Extract<T, { k: 'object' }>;

export const words = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean);
export const pascal = (s: string) => words(s).map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('');
/** Class for the items of a list: tags → Tag. */
const singular = (s: string) => (/ies$/i.test(s) ? s.replace(/ies$/i, 'y') : /(ss|us|is)$/i.test(s) ? s : s.replace(/s$/i, ''));

function looksLike(s: string): Like | undefined {
  if (/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s)) return 'date';
  if (/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[T ]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?$/.test(s)) return 'datetime';
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s)) return 'uuid';
  if (s.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s)) return 'email';
  return /^https?:\/\/[^\s/]+\S*$/i.test(s) ? 'url' : undefined;
}

function infer(v: unknown, name: string, depth: number): T {
  if (depth > MAX_DEPTH) throw new Error(`The data is nested deeper than ${MAX_DEPTH} levels.`);
  if (v === null) return { k: 'null', nullable: true };
  if (Array.isArray(v)) {
    let of: T | undefined;
    for (const x of v) { const t = infer(x, singular(name), depth + 1); of = of ? merge(of, t) : t; }
    return { k: 'list', of, nullable: false };
  }
  if (typeof v === 'object') return { k: 'object', nullable: false, name, fields: new Map(Object.entries(v).map(([k, x]) => [k, infer(x, k, depth + 1)])) };
  if (typeof v === 'number') return { k: !Number.isInteger(v) || Math.abs(v) >= 2 ** 63 ? 'double' : Math.abs(v) < 2 ** 31 ? 'int' : 'long', nullable: false };
  return typeof v === 'string' ? { k: 'string', nullable: false, like: looksLike(v), max: v.length } : { k: 'bool', nullable: false };
}

/** The narrowest type that holds both. */
function merge(a: T, b: T): T {
  const nullable = a.nullable || b.nullable;
  if (a.k === 'null') return { ...b, nullable };
  if (b.k === 'null') return { ...a, nullable };
  if (a.k === 'list' && b.k === 'list') return { k: 'list', nullable, of: a.of && b.of ? merge(a.of, b.of) : a.of ?? b.of };
  if (a.k === 'object' && b.k === 'object') {
    const fields = new Map<string, T>();
    for (const k of new Set([...a.fields.keys(), ...b.fields.keys()])) {
      const x = a.fields.get(k), y = b.fields.get(k);
      // A key that is missing in one object may be missing in others too.
      fields.set(k, x && y ? merge(x, y) : { ...(x ?? y)!, nullable: true });
    }
    return { k: 'object', nullable, name: a.name, fields };
  }
  if (a.k === 'string' && b.k === 'string') return { k: 'string', nullable, like: a.like === b.like ? a.like : undefined, max: Math.max(a.max ?? 0, b.max ?? 0) };
  if (a.k === b.k) return { ...a, nullable };
  const wide = ['int', 'long', 'double'] as const;
  const x = wide.findIndex(k => k === a.k), y = wide.findIndex(k => k === b.k);
  if (x >= 0 && y >= 0) return { k: wide[Math.max(x, y)], nullable };
  return { k: 'any', nullable: true };
}

/** Reads the example and gives every object a class name. `reserved` names get the ending Model. */
export function classes(src: string, root: string, reserved: Set<string>): { names: Map<T, string>; order: Obj[] } {
  if (src.length > MAX_JSON) throw new Error(`Input is longer than ${MAX_JSON.toLocaleString()} characters.`);
  let top = infer(JSON.parse(src), root, 0);
  while (top.k === 'list' && top.of) top = top.of;
  if (top.k !== 'object') throw new Error('Enter a JSON object, or an array of objects.');

  const className = (key: string) => {
    const p = pascal(key) || 'Item';
    return /^\d/.test(p) ? `N${p}` : reserved.has(p) ? `${p}Model` : p;
  };
  const used = new Set<string>();
  const names = new Map<T, string>();
  const order: Obj[] = [];
  const visit = (t: T) => {
    if (t.k === 'list') { if (t.of) visit(t.of); return; }
    if (t.k !== 'object') return;
    const base = className(t.name);
    let n = base;
    for (let i = 2; used.has(n); i++) n = `${base}${i}`;
    used.add(n); names.set(t, n); order.push(t);
    for (const f of t.fields.values()) visit(f);
  };
  visit(top);
  return { names, order };
}

/** Gives each key of an object its own name: a-b and a_b must not become the same. */
export function fieldNames(c: Obj, name: (key: string) => string, avoid: string[] = []): { key: string; f: string; t: T }[] {
  const taken = new Set<string>(avoid);
  return [...c.fields].map(([key, t]) => {
    const base = name(key);
    let f = base;
    for (let i = 2; taken.has(f); i++) f = `${base}${i}`;
    taken.add(f);
    return { key, f, t };
  });
}
