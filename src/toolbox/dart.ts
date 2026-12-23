/** JSON → Dart classes with fromJson and toJson. */
import { classes, fieldNames, pascal, type T } from './jsonTypes';

const RESERVED = new Set(('abstract as assert async await base break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for function get hide if implements import in interface is late library mixin new null of on operator part required rethrow return sealed set show static super switch sync this throw true try type typedef var void when while with yield '
  + 'fromjson tojson hashcode runtimetype tostring nosuchmethod json').split(' '));
const CORE = new Set('BigInt Comparable DateTime Duration Enum Error Exception Expando Function Future Iterable Iterator List Map MapEntry Match Never Null Object Pattern Record RegExp Set Sink StackTrace Stream String StringBuffer Symbol Type Uri bool double int num'.split(' '));


function fieldName(key: string): string {
  const p = pascal(key);
  const n = p ? p[0].toLowerCase() + p.slice(1) : 'field';
  return /^\d/.test(n) ? `n${n}` : RESERVED.has(n.toLowerCase()) ? `${n}Value` : n;
}
const str = (s: string) => `'${JSON.stringify(s).slice(1, -1).replace(/\\"/g, '"').replace(/['$]/g, '\\$&')}'`;

export function jsonToDart(src: string, root = 'Root'): string {
  const { names, order } = classes(src, root, CORE);

  const type = (t: T): string => {
    if (t.k === 'null' || t.k === 'any') return 'Object?';
    const base = t.k === 'list' ? `List<${t.of ? type(t.of) : 'Object?'}>` : t.k === 'object' ? names.get(t)! : t.k === 'string' ? 'String' : t.k === 'long' ? 'int' : t.k;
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
    const fields = fieldNames(c, fieldName).map(x => ({ ...x, key: str(x.key) }));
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
