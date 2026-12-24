/** JSON → TypeScript interfaces. */
import { classes, type Obj, type T } from './jsonTypes';

/** Global types that an interface should not hide. */
export const TS_GLOBALS = new Set('Array ArrayBuffer BigInt Blob Body Boolean Cache Comment DataView Date Document Element Error Event File Function Headers History Iterator Image JSON Location Map Math Navigator Node Notification Number Object Option Partial Pick Omit Promise Proxy Range Readonly Record Reflect RegExp Request Required Response Screen Selection Set Storage String Symbol Text URL WeakMap WeakSet Window Worker'.split(' '));

interface Seen { count: number; keys: Map<string, number>; nulls: Set<string> }

export function jsonToTypeScript(src: string, root = 'Root'): string {
  const { names, order } = classes(src, root, TS_GLOBALS);
  const objects = new Map<Obj, Seen>(), mixed = new Map<T, Set<string>>();

  // The shared types only know "may be missing or null". TypeScript tells these apart, so look at the data again.
  const look = (t: T, v: unknown): void => {
    if (v === null) return;
    if (t.k === 'list' && Array.isArray(v)) { if (t.of) for (const x of v) look(t.of, x); }
    else if (t.k === 'any') {
      const s = mixed.get(t) ?? new Set();
      s.add(typeof v === 'object' ? 'unknown' : typeof v);
      mixed.set(t, s);
    } else if (t.k === 'object' && typeof v === 'object') {
      const s = objects.get(t) ?? { count: 0, keys: new Map(), nulls: new Set() };
      s.count++;
      for (const [k, x] of Object.entries(v)) {
        s.keys.set(k, (s.keys.get(k) ?? 0) + 1);
        if (x === null) s.nulls.add(k);
        const f = t.fields.get(k);
        if (f) look(f, x);
      }
      objects.set(t, s);
    }
  };
  // `classes` takes an array of objects for its items.
  const all = (v: unknown): void => { if (Array.isArray(v)) v.forEach(all); else look(order[0], v); };
  all(JSON.parse(src));

  const type = (t: T): string => {
    switch (t.k) {
      case 'null': return 'null';
      case 'any': { const s = [...mixed.get(t) ?? []]; return !s.length || s.includes('unknown') ? 'unknown' : s.join(' | '); }
      case 'list': {
        const of = t.of ? withNull(t.of, t.of.nullable) : 'unknown';
        return / /.test(of) ? `(${of})[]` : `${of}[]`;
      }
      case 'object': return names.get(t)!;
      case 'string': return 'string';
      case 'bool': return 'boolean';
      default: return 'number';
    }
  };
  const withNull = (t: T, nullable: boolean) => { const x = type(t); return nullable && x !== 'null' && x !== 'unknown' ? `${x} | null` : x; };

  return `${order.map(o => {
    const s = objects.get(o);
    const lines = [...o.fields].map(([key, t]) => {
      const name = /^[A-Za-z_$][\w$]*$/.test(key) ? key : `'${JSON.stringify(key).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`;
      const optional = !!s && (s.keys.get(key) ?? 0) < s.count;
      return `  ${name}${optional ? '?' : ''}: ${withNull(t, !!s?.nulls.has(key))};`;
    });
    return `export interface ${names.get(o)!} {${lines.length ? `\n${lines.join('\n')}\n` : ''}}`;
  }).join('\n\n')}\n`;
}
