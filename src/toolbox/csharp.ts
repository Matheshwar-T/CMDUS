/** JSON → C# classes for System.Text.Json. */
import { classes, fieldNames, pascal, type T } from './jsonTypes';

/** Names that the output itself uses, or that are easily confused with .NET types. */
const TYPES = new Set('Action Array Attribute Boolean Console Convert DateTime Decimal Dictionary Double Enum Environment Exception File Func Guid HttpClient JsonPropertyName JsonPropertyNameAttribute JsonSerializer List Math Object Path Program Random String System Task Thread Timer Tuple Type Uri Version'.split(' '));
/** Members that every C# object already has. */
const MEMBERS = new Set('Equals Finalize GetHashCode GetType MemberwiseClone ReferenceEquals ToString'.split(' '));

function propertyName(key: string, owner: string): string {
  const p = pascal(key) || 'Field';
  if (/^\d/.test(p)) return `N${p}`;
  // A property cannot have the name of its class.
  return p === owner || MEMBERS.has(p) ? `${p}Value` : p;
}
/** C# does not allow these line separators inside a string. */
const str = (s: string) => JSON.stringify(s).replace(/[\u0085\u2028\u2029]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

export function jsonToCsharp(src: string, root = 'Root'): string {
  const { names, order } = classes(src, root, TYPES);
  const type = (t: T): string => {
    if (t.k === 'null' || t.k === 'any') return 'object?';
    const base = t.k === 'list' ? `List<${t.of ? type(t.of) : 'object?'}>` : t.k === 'object' ? names.get(t)! : t.k;
    return base + (t.nullable ? '?' : '');
  };
  return ['using System.Text.Json.Serialization;', ...order.map(c => {
    const n = names.get(c)!;
    const fields = fieldNames(c, k => propertyName(k, n), [n]);
    return `public class ${n}\n{\n${fields.map(x => `    [JsonPropertyName(${str(x.key)})]\n    public ${type(x.t).endsWith('?') ? '' : 'required '}${type(x.t)} ${x.f} { get; set; }\n`).join('\n')}}`;
  })].join('\n\n');
}
