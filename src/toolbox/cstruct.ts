/** JSON → C structs with the data itself. C has no JSON in its standard library, so the values become constants. */
import { classes, fieldNames, pascal, words, type Obj, type T } from './jsonTypes';

/** C and C++ keywords, names from the headers used here, and macros that common compilers define. */
const RESERVED = new Set(('alignas alignof and asm auto bitand bitor bool break case catch char class compl const constexpr continue decltype default delete do double else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not nullptr operator or private protected public register requires restrict return short signed sizeof static struct switch template this throw true try typedef typeid typename typeof union unsigned using virtual void volatile wchar while xor '
  + 'null offsetof linux unix near far interface small').split(' '));

function fieldName(key: string): string {
  const n = words(key).join('_').toLowerCase() || 'field';
  return /^\d/.test(n) ? `n${n}` : RESERVED.has(n) ? `${n}_value` : n;
}

/** Everything but plain ASCII becomes octal UTF-8 bytes, which every compiler reads the same way. */
function str(s: string): string {
  let out = '';
  for (const b of new TextEncoder().encode(s)) {
    if (b === 0) throw new Error('C text cannot contain the character \\u0000.');
    const c = String.fromCharCode(b);
    // \? prevents trigraphs such as ??/.
    out += c === '\n' ? '\\n' : c === '\t' ? '\\t' : '"\\?'.includes(c) ? `\\${c}` : b < 32 || b > 126 ? `\\${b.toString(8).padStart(3, '0')}` : c;
  }
  // A digit after an octal escape is correct, but compilers warn: "\251" "7".
  return `"${out.replace(/(\\[0-7]{3})(?=\d)/g, '$1" "')}"`;
}

export function jsonToC(src: string, root = 'Root'): string {
  const { names, order } = classes(src, root, new Set());
  const used = new Set(names.values());
  const typeNames = new Map<string, string>();
  const defs: string[] = [];
  const done = new Set<T>();
  const optional = (t: T) => t.nullable && t.k !== 'string' && t.k !== 'list';

  /** Fields whose type C can express. The others are named in a comment. */
  const known = (t: T): boolean => t.k !== 'null' && t.k !== 'any' && (t.k !== 'list' || (!!t.of && known(t.of)));
  const layout = new Map<Obj, { key: string; f: string; t: T }[]>(order.map(c => [c, fieldNames(c, fieldName)]));

  const named = (id: string, wish: string, body: (n: string) => string): string => {
    const old = typeNames.get(id);
    if (old) return old;
    let n = wish;
    for (let i = 2; used.has(n); i++) n = `${wish}${i}`;
    used.add(n); typeNames.set(id, n); defs.push(body(n));
    return n;
  };
  const plain = (t: T): string => {
    if (t.k === 'object') { define(t); return names.get(t)!; }
    if (t.k === 'list') {
      const e = type(t.of!);
      return named(`list ${e}`, `${label(e)}List`, n => `typedef struct {\n    ${e === STRING ? 'const char *const *' : `const ${e} *`}items;\n    size_t count;\n} ${n};`);
    }
    return t.k === 'string' ? STRING : t.k === 'long' ? 'long long' : t.k;
  };
  const STRING = 'const char *';
  const label = (e: string) => (e === STRING ? 'String' : e.includes(' ') ? pascal(e) : e[0].toUpperCase() + e.slice(1));
  const type = (t: T): string => {
    const p = plain(t);
    return optional(t) ? named(`optional ${p}`, `Optional${label(p)}`, n => `typedef struct {\n    bool has_value;\n    ${p} value;\n} ${n};`) : p;
  };
  /** Writes the types that a struct needs before the struct. */
  function define(c: Obj) {
    if (done.has(c)) return;
    done.add(c);
    const lines = layout.get(c)!.map(x => {
      if (!known(x.t)) return `    /* ${x.f}: left out, because the example does not give it one type */`;
      const e = type(x.t);
      return `    ${e}${e === STRING ? '' : ' '}${x.f};`;
    });
    if (!layout.get(c)!.some(x => known(x.t))) lines.push('    char unused; /* C does not allow an empty struct */');
    defs.push(`typedef struct {\n${lines.join('\n')}\n} ${names.get(c)!};`);
  }

  const value = (t: T, v: unknown, pad: string): string => {
    if (v === null || v === undefined) return t.k === 'string' ? 'NULL' : t.k === 'list' ? '{ NULL, 0 }' : '{ 0 }';
    if (optional(t)) return `{ .has_value = true, .value = ${value({ ...t, nullable: false }, v, pad)} }`;
    const deep = `${pad}    `;
    switch (t.k) {
      case 'string': return str(v as string);
      case 'long': return `${v}LL`;
      case 'double': return /^-?\d+$/.test(String(v)) ? `${v}.0` : String(v);
      case 'list': {
        const a = v as unknown[];
        if (!a.length) return '{ NULL, 0 }';
        const e = type(t.of!), flat = t.of!.k !== 'object' && t.of!.k !== 'list';
        const items = a.map(x => value(t.of!, x, deep));
const inner = flat ? ` ${items.join(', ')} ` : `\n${items.map(x => deep + x).join(',\n')}\n${pad}`;
        return `{ .items = (${e === STRING ? 'const char *const' : `const ${e}`}[]){${inner}}, .count = ${a.length} }`;
      }
      case 'object': {
        const o = v as Record<string, unknown>;
        // Fields are looked up in the type that was defined: `t` may be a copy.
        const set = fieldNames(t, fieldName).filter(x => known(x.t) && Object.hasOwn(o, x.key) && o[x.key] !== null);
        return set.length ? `{\n${set.map(x => `${deep}.${x.f} = ${value(x.t, o[x.key], deep)},`).join('\n')}\n${pad}}` : '{ 0 }';
      }
      default: return String(v);
    }
  };

  const top = order[0];
  const data: unknown = JSON.parse(src);
  define(top);
  const name = `${words(names.get(top)!).join('_').toLowerCase()}_data`;
  const rows = Array.isArray(data) ? (data.flat(Infinity) as unknown[]).filter(x => x !== null) : undefined;
  const base = { ...top, nullable: false };
  const constant = rows
    ? `const ${names.get(top)!} ${name}[] = {\n${rows.map(x => `    ${value(base, x, '    ')}`).join(',\n')}\n};\nconst size_t ${name}_count = ${rows.length};`
    : `const ${names.get(top)!} ${name} = ${value(base, data, '')};`;
  return ['#include <stdbool.h>\n#include <stddef.h>', ...defs, constant].join('\n\n');
}
