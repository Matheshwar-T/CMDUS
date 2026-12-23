/** HTML → JSX for React. Only text is written; nothing runs. */
import { BOOLEAN, CLOSES_P, ELEMENTS, ENDS, VOID } from '../engine/html';
import { jsxName } from '../engine/react';
import { MAX_HTML, unescapeHtml } from './html';

const RAW = new Set(['script', 'style', 'textarea', 'title']);
/** Tags that people may leave open in HTML. Closing them is not worth a note. */
const QUIET = new Set(['p', ...Object.keys(ENDS), 'colgroup', 'caption', 'head', 'html']);
const text = (s: string) => unescapeHtml(s).text;
const js = (s: string) => JSON.stringify(s);

function css(value: string): string {
  const out: string[] = [];
  // A semicolon inside quotes or parentheses belongs to the value.
  for (const d of value.match(/(?:[^;"'(]|"[^"]*"|'[^']*'|\([^)]*\)|["'(])+/g) ?? []) {
    const i = d.indexOf(':');
    if (i < 0) continue;
    const name = d.slice(0, i).trim(), v = d.slice(i + 1).trim();
    if (!name || !v) continue;
    const key = name.startsWith('--') ? js(name) : name.toLowerCase().replace(/^-ms-/, 'ms-').replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    out.push(`${/^["\w$]+$/.test(key) || key.startsWith('"') ? key : js(key)}: ${js(v)}`);
  }
  return `{{ ${out.join(', ')} }}`;
}

export function htmlToJsx(src: string, component = ''): { jsx: string; notes: string[] } {
  if (src.length > MAX_HTML) throw new Error(`Input is longer than ${MAX_HTML.toLocaleString()} characters.`);
  if (component && !/^[A-Z][\w$]*$/.test(component)) throw new Error('The name of a component starts with a capital letter and has only letters, digits and _.');
  const notes = new Set<string>();
  const open: string[] = [];
  let out = '', roots = 0, i = 0, loose = false;
  const root = () => { if (!open.length) roots++; };
  const close = () => { out += `</${open.pop()}>`; };
  const inPre = () => open.includes('pre');
  const words = (s: string) => {
    if (!s) return;
    if (!open.length && s.trim()) { roots++; loose = true; }
    if (inPre()) { out += `{${js(text(s))}}`; return; }
    out += s.replace(/[{}>]/g, c => `{'${c}'}`);
  };
  const attributes = (tag: string, from: number): { at: number; self: boolean; inner: string } => {
    const custom = tag.includes('-'), seen = new Set<string>();
    let at = from, inner = '';
    for (;;) {
      const space = /^[\s/]*/.exec(src.slice(at, at + 5000))![0];
      at += space.length;
      if (at >= src.length) throw new Error(`The tag <${tag}> has no end.`);
      if (src[at] === '>') return { at: at + 1, self: space.trimEnd().endsWith('/'), inner };
      const m = /^([^\s=>/]+|=)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>"']+))?/.exec(src.slice(at));
      if (!m) { at++; continue; }
      at += m[0].length;
      const name = m[1], raw = m[2]?.replace(/^(["'])([^]*)\1$/, '$2');
      if (!/^[A-Za-z_][\w-]*(:[A-Za-z_][\w-]*)?$/.test(name)) { notes.add(`Left out ${name}: not a valid name for an attribute in JSX.`); continue; }
      const lower = name.toLowerCase();
      if (seen.has(lower)) { notes.add(`Left out the second ${lower}.`); continue; }
      seen.add(lower);
      if (lower === 'xmlns:xlink') continue;
      if (/^on[a-z]+$/.test(lower) && raw !== undefined) {
        out += ` ${jsxName(lower) ?? name}={() => { ${text(raw).trim()} }}`;
        notes.add('Event attributes became functions. Check the code in them: names such as `this` and `event` do not work there.');
        continue;
      }
      if (lower === 'style' && raw !== undefined) { out += ` style=${css(text(raw))}`; continue; }
      let key = custom ? name : jsxName(name) ?? (/^(aria|data)-/.test(lower) ? lower : jsxName(lower) ?? (name === name.toUpperCase() ? lower : name));
      if (tag === 'input' && lower === 'value' && !/\btype\s*=\s*["']?(submit|button|reset|hidden|radio|checkbox)\b/i.test(src.slice(from, src.indexOf('>', from)))) key = 'defaultValue';
      if (tag === 'input' && lower === 'checked') key = 'defaultChecked';
      if (tag === 'option' && lower === 'selected') { notes.add('Left out `selected`. In React, put `defaultValue` on the `<select>`.'); continue; }
      if (raw === undefined || BOOLEAN.has(lower) && !custom) { out += ` ${key}`; continue; }
      if (/^\s*javascript:/i.test(text(raw))) notes.add('React blocks addresses that start with `javascript:`. Use onClick.');
      out += /["\n\\]/.test(text(raw)) ? ` ${key}={${js(text(raw))}}` : ` ${key}="${raw}"`;
    }
  };

  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { words(src.slice(i)); break; }
    if (src.startsWith('<!--', lt)) {
      words(src.slice(i, lt));
      const e = src.indexOf('-->', lt + 4), stop = e < 0 ? src.length : e;
      // A comment in braces is only possible inside an element.
      root();
      if (!open.length) loose = true;
      out += `{/*${src.slice(lt + 4, stop).replace(/\*\//g, '* /')}*/}`;
      i = e < 0 ? src.length : e + 3;
      continue;
    }
    const m = /^<(?:(\/?)([A-Za-z][\w:-]*)|[!?][^>]*>)/.exec(src.slice(lt, lt + 5000));
    if (!m) { words(src.slice(i, lt)); if (!open.length) { roots++; loose = true; } out += inPre() ? '{"<"}' : "{'<'}"; i = lt + 1; continue; }
    words(src.slice(i, lt));
    i = lt + m[0].length;
    if (!m[2]) { notes.add('Left out the document type.'); continue; }
    const low = m[2].toLowerCase(), tag = ELEMENTS.has(low) || VOID.has(low) ? low : m[2];
    if (m[1]) {
      const e = src.indexOf('>', i);
      i = e < 0 ? src.length : e + 1;
      if (VOID.has(tag)) continue;
      const k = open.lastIndexOf(tag);
      if (k < 0) { notes.add(`Left out </${tag}>, because nothing opens it.`); continue; }
      while (open.length > k + 1) { if (!QUIET.has(open[open.length - 1])) notes.add(`Closed <${open[open.length - 1]}>. JSX needs an end for every tag.`); close(); }
      close();
      continue;
    }
    while (open.length && (ENDS[tag]?.includes(open[open.length - 1]) || open[open.length - 1] === 'p' && CLOSES_P.has(tag))) {
      // Put the end before the line break that leads to the next tag.
      const gap = /\s*$/.exec(out)![0];
      out = out.slice(0, out.length - gap.length); close(); out += gap;
    }
    root();
    out += `<${tag}`;
    const at = attributes(tag, i);
    i = at.at;
    if (VOID.has(tag) || at.self && !ELEMENTS.has(tag)) { out += ' />'; continue; }
    if (RAW.has(tag)) {
      const e = src.slice(i).search(new RegExp(`</${tag}\\s*>`, 'i')), stop = e < 0 ? src.length : i + e;
      const body = src.slice(i, stop);
      if (tag === 'textarea') out += `${body ? ` defaultValue={${js(text(body))}}` : ''} />`;
      else out += `>${body ? `{${js(tag === 'title' ? text(body) : body)}}` : ''}</${tag}>`;
      if (tag === 'script') notes.add('React does not run a `<script>` that a component adds in the browser. Move the code into the component or an effect.');
      i = e < 0 ? src.length : src.indexOf('>', stop) + 1;
      continue;
    }
    out += '>';
    open.push(tag);
  }
  while (open.length) { if (!QUIET.has(open[open.length - 1])) notes.add(`Closed <${open[open.length - 1]}>. JSX needs an end for every tag.`); close(); }

  let jsx = out.trim();
  const indent = (s: string, by: string) => s.replace(/^(?=.)/gm, by);
  if (roots > 1 || loose) { jsx = `<>\n${indent(jsx, '  ')}\n</>`; }
  if (component) jsx = `export default function ${component}() {\n  return (\n${indent(jsx || '<></>', '    ')}\n  );\n}\n`;
  return { jsx, notes: [...notes] };
}
