/** JSON → Vue component with typed props and a template that shows the data. */
import { classes, words, type T } from './jsonTypes';
import { jsonToTypeScript, TS_GLOBALS } from './typescript';

const RESERVED = new Set('arguments await break case catch class const continue debugger default delete do else enum eval export extends false finally for function if implements import in index instanceof interface let new null package private protected public return static super switch this throw true try typeof undefined var void while with yield'.split(' '));

export function jsonToVue(src: string, root = 'Item'): string {
  const { names, order } = classes(src, root, TS_GLOBALS);
  const used = new Set<string>();
  const variable = (name: string) => {
    const base = name[0].toLowerCase() + name.slice(1);
    let n = RESERVED.has(base) ? `${base}Item` : base;
    for (let i = 2; used.has(n); i++) n = `${base}${i}`;
    used.add(n);
    return n;
  };
  // The path stands in attributes and in {{ }}, so quotes and braces of a key are written as numbers.
  const path = (from: string, key: string) => (/^[A-Za-z_$][\w$]*$/.test(key) ? `${from}.${key}` : `${from}['${key.replace(/[^\w .-]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}']`);
  const label = (key: string) => { const s = words(key).join(' ').toLowerCase() || 'value'; return s[0].toUpperCase() + s.slice(1); };

  const lines: string[] = [];
  const out = (depth: number, s: string) => { lines.push('  '.repeat(depth) + s); };
  const fields = (t: T, at: string, depth: number, when = '') => {
    if (t.k !== 'object') return;
    out(depth, `<dl${when}>`);
    for (const [key, x] of t.fields) { out(depth + 1, `<dt>${label(key)}</dt>`); value(x, path(at, key), depth + 1); }
    out(depth, '</dl>');
  };
  const value = (t: T, at: string, depth: number) => {
    if (t.k === 'object') { out(depth, '<dd>'); fields(t, at, depth + 1, t.nullable ? ` v-if="${at}"` : ''); out(depth, '</dd>'); return; }
    if (t.k === 'list' && t.of) {
      const of = t.of, name = variable(of.k === 'object' ? names.get(of)! : 'Entry');
      const id = of.k === 'object' && !of.nullable ? of.fields.get('id') : undefined;
      const hasId = !!id && !id.nullable && (id.k === 'int' || id.k === 'long' || id.k === 'string');
      out(depth, '<dd>');
      out(depth + 1, '<ul>');
      const head = `<li v-for="${hasId ? name : `(${name}, index)`} in ${at}" :key="${hasId ? `${name}.id` : 'index'}">`;
      if (of.k === 'object') { out(depth + 2, head); fields(of, name, depth + 3, of.nullable ? ` v-if="${name}"` : ''); out(depth + 2, '</li>'); } else out(depth + 2, `${head}${show(of, name)}</li>`);
      out(depth + 1, '</ul>');
      out(depth, '</dd>');
      used.delete(name);
      return;
    }
    out(depth, `<dd>${show(t, at)}</dd>`);
  };
  const show = (t: T, at: string) => (t.k === 'bool' ? `{{ ${at} ? 'Yes' : 'No' }}` : `{{ ${at} }}`);

  const type = names.get(order[0])!, prop = variable(type);
  fields(order[0], prop, 1);
  const types = jsonToTypeScript(src, root).trim().replace(/^export /gm, '');
  return `<script setup lang="ts">\n${types}\n\ndefineProps<{ ${prop}: ${type} }>();\n</script>\n\n<template>\n${lines.join('\n')}\n</template>\n`;
}
