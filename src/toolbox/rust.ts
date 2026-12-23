/** JSON → Rust structs for serde. */
import { classes, fieldNames, words, type T } from './jsonTypes';

/** Names that the output itself uses, or that would hide something from the standard library. */
const TYPES = new Set('Box Clone Copy Debug Default Deserialize Drop Eq Err Fn FnMut FnOnce From Into Iterator None Ok Option Ord PartialEq PartialOrd Result Self Send Serialize Some String Sync ToString Value Vec'.split(' '));
const KEYWORDS = new Set('abstract as async await become box break const continue do dyn else enum extern false final fn for gen if impl in let loop macro match mod move mut override priv pub ref return static struct trait true try type typeof unsafe unsized use virtual where while yield'.split(' '));

function fieldName(key: string): string {
  const n = words(key).join('_').toLowerCase() || 'field';
  if (/^\d/.test(n)) return `n${n}`;
  // These cannot be written as r#name.
  return ['self', 'super', 'crate'].includes(n) ? `${n}_value` : n;
}
const str = (s: string) => `"${s.replace(/["\\]/g, '\\$&').replace(/[\p{C}\u2028\u2029]/gu, c => (/\p{Cs}/u.test(c) ? '\\u{fffd}' : `\\u{${c.codePointAt(0)!.toString(16)}}`))}"`;

export function jsonToRust(src: string, root = 'Root'): string {
  const { names, order } = classes(src, root, TYPES);
  const type = (t: T): string => {
    // A Value can hold null itself.
    if (t.k === 'null' || t.k === 'any') return 'serde_json::Value';
    const base = t.k === 'list' ? `Vec<${t.of ? type(t.of) : 'serde_json::Value'}>` : t.k === 'object' ? names.get(t)! : { string: 'String', double: 'f64', int: 'i64', long: 'i64', bool: 'bool' }[t.k];
    return t.nullable ? `Option<${base}>` : base;
  };
  const field = (t: T) => (t.k === 'null' || t.k === 'any' ? 'Option<serde_json::Value>' : type(t));
  return ['use serde::{Deserialize, Serialize};', ...order.map(c => {
    const lines = fieldNames(c, fieldName).flatMap(x => [
      ...(x.f === x.key ? [] : [`    #[serde(rename = ${str(x.key)})]`]),
      `    pub ${KEYWORDS.has(x.f) ? 'r#' : ''}${x.f}: ${field(x.t)},`,
    ]);
    return ['#[derive(Debug, Clone, Serialize, Deserialize)]', lines.length ? `pub struct ${names.get(c)!} {\n${lines.join('\n')}\n}` : `pub struct ${names.get(c)!} {}`].join('\n');
  })].join('\n\n');
}
