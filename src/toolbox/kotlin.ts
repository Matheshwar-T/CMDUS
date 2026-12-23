/** JSON → Kotlin data classes for kotlinx.serialization. */
import { classes, fieldNames, pascal, type T } from './jsonTypes';

/** Names that the output itself uses. */
const TYPES = new Set('Any Boolean Double Int JsonElement List Long SerialName Serializable String'.split(' '));
const KEYWORDS = new Set('as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while'.split(' '));

function fieldName(key: string): string {
  const p = pascal(key) || 'Field';
  const n = p[0].toLowerCase() + p.slice(1);
  return /^\d/.test(n) ? `n${n}` : n;
}
const str = (s: string) => `"${s.replace(/["\\$]/g, '\\$&').replace(/[\p{C}\u2028\u2029]/gu, c => [...Array(c.length).keys()].map(i => `\\u${c.charCodeAt(i).toString(16).padStart(4, '0')}`).join(''))}"`;

export function jsonToKotlin(src: string, root = 'Root'): string {
  const { names, order } = classes(src, root, TYPES);
  let json = false, renamed = false;
  const type = (t: T): string => {
    if (t.k === 'null' || t.k === 'any') { json = true; return 'JsonElement?'; }
    const base = t.k === 'list' ? `List<${t.of ? type(t.of) : (json = true, 'JsonElement')}>` : t.k === 'object' ? names.get(t)! : { string: 'String', double: 'Double', int: 'Int', long: 'Long', bool: 'Boolean' }[t.k];
    return t.nullable ? `${base}?` : base;
  };
  const body = order.map(c => {
    const lines = fieldNames(c, fieldName).flatMap(({ key, f, t }) => {
      const k = type(t);
      if (f !== key) renamed = true;
      return [...(f === key ? [] : [`    @SerialName(${str(key)})`]), `    val ${KEYWORDS.has(f) ? `\`${f}\`` : f}: ${k}${k.endsWith('?') ? ' = null' : ''},`];
    });
    // A data class needs at least one property.
    return `@Serializable\n${lines.length ? `data class ${names.get(c)!}(\n${lines.join('\n')}\n)` : `class ${names.get(c)!}`}`;
  });
  const imports = [...(renamed ? ['SerialName'] : []), 'Serializable', ...(json ? ['json.JsonElement'] : [])].map(i => `import kotlinx.serialization.${i}`);
  return [imports.join('\n'), ...body].join('\n\n');
}
