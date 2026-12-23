/** JSON → Dart classes with fromJson and toJson. */
export const MAX_JSON = 200_000;
const MAX_DEPTH = 32;

type T = { nullable: boolean } & (
  | { k: 'null' | 'any' | 'bool' | 'int' | 'double' | 'string' }
  | { k: 'list'; of?: T }
  | { k: 'object'; fields: Map<string, T>; name: string });

const RESERVED = new Set(('abstract as assert async await base break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for function get hide if implements import in interface is late library mixin new null of on operator part required rethrow return sealed set show static super switch sync this throw true try type typedef var void when while with yield '
  + 'fromjson tojson hashcode runtimetype tostring nosuchmethod json').split(' '));
const CORE = new Set('BigInt Comparable DateTime Duration Enum Error Exception Expando Function Future Iterable Iterator List Map MapEntry Match Never Null Object Pattern Record RegExp Set Sink StackTrace Stream String StringBuffer Symbol Type Uri bool double int num'.split(' '));

const words = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean);
const pascal = (s: string) => words(s).map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('');
function fieldName(key: string): string {
  const p = pascal(key);
  const n = p ? p[0].toLowerCase() + p.slice(1) : 'field';
  return /^\d/.test(n) ? `n${n}` : RESERVED.has(n.toLowerCase()) ? `${n}Value` : n;
}
function className(key: string): string {
  const p = pascal(key) || 'Item';
  return /^\d/.test(p) ? `N${p}` : CORE.has(p) ? `${p}Model` : p;
}
/** Class for the items of a list: tags → Tag. */
const singular = (s: string) => (/ies$/i.test(s) ? s.replace(/ies$/i, 'y') : /(ss|us|is)$/i.test(s) ? s : s.replace(/s$/i, ''));
const str = (s: string) => `'${JSON.stringify(s).slice(1, -1).replace(/\\"/g, '"').replace(/['$]/g, '\\$&')}'`;

function infer(v: unknown, name: string, depth: number): T {
  if (depth > MAX_DEPTH) throw new Error(`The data is nested deeper than ${MAX_DEPTH} levels.`);
  if (v === null) return { k: 'null', nullable: true };
  if (Array.isArray(v)) {
    let of: T | undefined;
    for (const x of v) { const t = infer(x, singular(name), depth + 1); of = of ? merge(of, t) : t; }
    return { k: 'list', of, nullable: false };
  }
  if (typeof v === 'object') return { k: 'object', nullable: false, name, fields: new Map(Object.entries(v).map(([k, x]) => [k, infer(x, k, depth + 1)])) };
  if (typeof v === 'number') return { k: Number.isInteger(v) ? 'int' : 'double', nullable: false };
  return { k: typeof v === 'string' ? 'string' : 'bool', nullable: false };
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
  if (a.k === b.k) return { ...a, nullable };
  if ((a.k === 'int' && b.k === 'double') || (a.k === 'double' && b.k === 'int')) return { k: 'double', nullable };
  return { k: 'any', nullable: true };
}

export function jsonToDart(src: string, root = 'Root'): string {
  if (src.length > MAX_JSON) throw new Error(`Input is longer than ${MAX_JSON.toLocaleString()} characters.`);
  let top = infer(JSON.parse(src), root, 0);
  while (top.k === 'list' && top.of) top = top.of;
  if (top.k !== 'object') throw new Error('Enter a JSON object, or an array of objects.');

  const used = new Set<string>();
  const names = new Map<T, string>();
  const order: Extract<T, { k: 'object' }>[] = [];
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

  const type = (t: T): string => {
    if (t.k === 'null' || t.k === 'any') return 'Object?';
    const base = t.k === 'list' ? `List<${t.of ? type(t.of) : 'Object?'}>` : t.k === 'object' ? names.get(t)! : t.k === 'string' ? 'String' : t.k;
    return base + (t.nullable ? '?' : '');
  };
  const read = (t: T, e: string): string => {
    const q = t.nullable ? '?' : '';
    switch (t.k) {
      case 'null': case 'any': return e;
      case 'double': return `(${e} as num${q})${q}.toDouble()`;
      case 'list': return `(${e} as List<dynamic>${q})${q}${t.of ? `.map((e) => ${read(t.of, 'e')})` : '.cast<Object?>()'}.toList()`;
      case 'object': { const v = `${names.get(t)!}.fromJson(${e} as Map<String, dynamic>)`; return t.nullable ? `${e} == null ? null : ${v}` : v; }
      default: return `${e} as ${type(t)}`;
    }
  };
  const holds = (t: T): boolean => t.k === 'object' || (t.k === 'list' && !!t.of && holds(t.of));
  const write = (t: T, e: string): string => {
    if (!holds(t)) return e;
    const q = t.nullable ? '?' : '';
    return t.k === 'list' ? `${e}${q}.map((e) => ${write(t.of!, 'e')}).toList()` : `${e}${q}.toJson()`;
  };

  return order.map(c => {
    const n = names.get(c)!;
    const taken = new Set<string>();
    const fields = [...c.fields].map(([key, t]) => {
      const base = fieldName(key);
      let f = base;
      for (let i = 2; taken.has(f); i++) f = `${base}${i}`;
      taken.add(f);
      return { key: str(key), f, t };
    });
    if (!fields.length) return `class ${n} {\n  const ${n}();\n\n  factory ${n}.fromJson(Map<String, dynamic> json) => const ${n}();\n\n  Map<String, dynamic> toJson() => {};\n}`;
    const optional = (t: T) => t.nullable || t.k === 'any' || t.k === 'null';
    return [
      `class ${n} {`,
      `  const ${n}({`, ...fields.map(x => `    ${optional(x.t) ? '' : 'required '}this.${x.f},`), '  });', '',
      `  factory ${n}.fromJson(Map<String, dynamic> json) => ${n}(`, ...fields.map(x => `        ${x.f}: ${read(x.t, `json[${x.key}]`)},`), '      );', '',
      ...fields.map(x => `  final ${type(x.t)} ${x.f};`), '',
      '  Map<String, dynamic> toJson() => {', ...fields.map(x => `        ${x.key}: ${write(x.t, x.f)},`), '      };',
      '}',
    ].join('\n');
  }).join('\n\n');
}
