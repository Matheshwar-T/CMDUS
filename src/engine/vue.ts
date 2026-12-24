/** Explains Vue 3 components: the blocks of a .vue file, directives, `{{ }}` and the script. Nothing is run. */
import { Builder, code, type Out } from './builder';
import { ATTRS, attrText, BOOLEAN, ELEMENTS, OBSOLETE, references, VOID } from './html';
import { javascript } from './js';
import type { SyntaxNode } from './types';
import { BIND_MODIFIERS, BLOCKS, COMPONENTS, DIRECTIVES, KEYS, MAKES_REF, MODEL_MODIFIERS, ON_MODIFIERS, PROPS } from './vueApi';

const SPACE = /[\t\n\f\r ]/;
const OUTSIDE = /, (?:which is )?defined outside this code/;
const pascal = (s: string) => s.replace(/(^|-)([a-z])/g, (_, _d, c: string) => c.toUpperCase());
/** `<div>` in HTML is an element, `<Div>` in Vue is a component. */
const isComponent = (name: string) => /^[A-Z]/.test(name) || name.includes('.') || name.includes('-') && !ELEMENTS.has(name);

interface Attr { start: number; end: number; raw: string; value: string | null; vs: number; ve: number }
interface Open { name: string; start: number; end: number; scope: Map<string, string>; pre: boolean; /** The element before it had `v-if` or `v-else-if`. */ chain: boolean }
interface Script { names: Set<string>; refs: Set<string>; imports: Set<string> }

/** Names that a script declares. They only decide how a name in the template is described. */
function scan(src: string, into: Script) {
  const add = (list: string, set: Set<string>[]) => { for (const part of list.split(',')) { const n = /([\p{L}$_][\p{L}\p{N}$_]*)\s*(?:=.*)?$/u.exec(part.trim())?.[1]; if (n) for (const s of set) s.add(n); } };
  for (const m of src.matchAll(/\b(?:const|let|var|function|class)\s+([\p{L}$_][\p{L}\p{N}$_]*)(?:\s*(?::[^=\n]{0,200})?=\s*([A-Za-z]+)\s*(?:<[^()\n]{0,200}>)?\()?/gu)) { into.names.add(m[1]); if (m[2] && MAKES_REF.test(m[2])) into.refs.add(m[1]); }
  for (const m of src.matchAll(/\b(?:const|let|var)\s*[{[]([^{}[\]]{0,2000})[}\]]\s*=/g)) add(m[1], [into.names]);
  for (const m of src.matchAll(/\bimport\s+(?:type\s+)?([^'"`;]{1,2000}?)\s+from\b/g)) add(m[1].replace(/[{}]/g, ','), [into.names, into.imports]);
}

class Template {
  readonly open: Open[] = [];
  private readonly script: Script = { names: new Set(), refs: new Set(), imports: new Set() };
  private file = false;
  constructor(private readonly src: string, private readonly b: Builder, private readonly css: (s: string) => Out) {}

  /** Copies the nodes of an embedded language. The code can have extra text around it, which has no place in the source. */
  private embed(r: Out, from: number, shift: number, length: number, parent?: SyntaxNode, scope?: Map<string, string>) {
    const { b } = this;
    const move = (n: SyntaxNode, to: SyntaxNode | undefined): SyntaxNode[] => {
      const s = n.start - shift, e = n.end - shift;
      if (s < 0 || e > length) return n.children.flatMap(c => move(c, to));
      const x: SyntaxNode = { ...n, id: `v${from}-${n.id}`, start: s + from, end: e + from, raw: b.src.slice(s + from, e + from), parent: to?.id, children: [] };
      if (scope && x.explanation && OUTSIDE.test(x.explanation)) {
        const at = scope.get(x.raw), own = this.script.names.has(x.raw);
        if (at) { x.explanation = at; x.confidence = 'verified'; }
        else if (own) { x.explanation = x.explanation.replace(OUTSIDE, ' from the script'); x.confidence = 'verified'; }
        else x.explanation = x.explanation.replace(OUTSIDE, ', a prop or a name from the script');
      }
      x.children = n.children.flatMap(c => move(c, x));
      return [x];
    };
    (parent ? parent.children : b.nodes).push(...r.nodes.flatMap(n => move(n, parent)));
    const clip = (i: number) => Math.min(Math.max(i - shift, 0), length) + from;
    for (const d of r.diagnostics) b.diagnostics.push({ ...d, start: clip(d.start), end: clip(d.end) });
  }

  /** Explains JavaScript from the template. An expression goes in parentheses, so that `{` starts an object. */
  private js(text: string, from: number, parent: SyntaxNode | undefined, how: 'expression' | 'statement' | 'parameters', scope: Map<string, string>) {
    const [before, after] = how === 'expression' ? ['(', '\n)'] : how === 'parameters' ? ['(', '\n) => 0'] : ['', ''];
    this.embed(javascript(before + text + after, true), from, before.length, text.length, parent, scope);
    if (how === 'parameters') return;
    for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\.value\b/g)) if (this.script.refs.has(m[1]) && !scope.has(m[1])) this.b.warn(`In the template, Vue adds \`.value\` by itself. Write ${code(m[1])}.`, from + m.index, from + m.index + m[0].length);
  }

  private names(text: string, scope: Map<string, string>, about: string) {
    // In { a: b }, the new name is b.
    for (const m of text.matchAll(/[\p{L}$_][\p{L}\p{N}$_]*(?=\s*(?:[,}\]=)]|$))/gu)) scope.set(m[0], about);
  }

  /** `(item, index) in items` */
  private loop(a: Attr, n: SyntaxNode, scope: Map<string, string>): string | undefined {
    const { b } = this, text = a.value!, m = /\s(in|of)\s/.exec(text);
    if (!m) { b.error('`v-for` needs the form `item in items`.', a.start, a.end); return undefined; }
    let s = 0, e = m.index;
    while (s < e && SPACE.test(text[s])) s++;
    while (e > s && SPACE.test(text[e - 1])) e--;
    if (text[s] === '(' && text[e - 1] === ')') { s++; e--; }
    const at = m.index + 1, list = at + m[1].length;
    // The list cannot use the names of the loop.
    const outer = new Map(scope);
    let depth = 0, from = s, k = 0, index: string | undefined;
    for (let i = s; i <= e; i++) {
      const c = text[i];
      if (i < e && '{[('.includes(c)) depth++;
      else if (i < e && '}])'.includes(c)) depth--;
      else if (i === e || c === ',' && !depth) {
        const part = text.slice(from, i), single = /^\s*([\p{L}$_][\p{L}\p{N}$_]*)\s*$/u.exec(part)?.[1];
        const says = ['Name for the current item.', 'Second name: the position in the list, from 0. For an object, the name of the property.', 'Third name: the position, when the loop runs over an object.'][k] ?? 'Name of the loop.';
        b.add(single ? 'identifier' : 'argument', a.vs + from, a.vs + i, single ? says : 'Takes these values out of the current item.', n);
        if (single) { scope.set(single, k === 0 ? 'Current item of the loop.' : k === 1 ? 'Position in the loop, or name of the property.' : 'Position in the loop.'); if (k === 1) index = single; } else this.names(part, scope, 'Value of the current item.');
        from = i + 1; k++;
      }
    }
    b.add('keyword', a.vs + at, a.vs + list, 'Takes the items from the list, object or number after it.', n);
    this.js(text.slice(list), a.vs + list, n, 'expression', outer);
    return index;
  }

  /** Reads the attributes after a tag name. The index after `>` is -1 when it is missing. */
  private attributes(i: number): { list: Attr[]; end: number; closed: boolean } {
    const { src, b } = this, list: Attr[] = [];
    for (;;) {
      while (i < src.length && SPACE.test(src[i])) i++;
      if (i >= src.length) return { list, end: -1, closed: false };
      if (src[i] === '>') return { list, end: i + 1, closed: false };
      if (src[i] === '/') { if (src[i + 1] === '>') return { list, end: i + 2, closed: true }; i++; continue; }
      const start = i++;
      while (i < src.length && !/[\t\n\f\r />=]/.test(src[i])) i++;
      const a: Attr = { start, end: i, raw: src.slice(start, i), value: null, vs: i, ve: i };
      let k = i;
      while (k < src.length && SPACE.test(src[k])) k++;
      if (src[k] === '=') {
        k++;
        while (k < src.length && SPACE.test(src[k])) k++;
        if (src[k] === '"' || src[k] === "'") {
          const q = src.indexOf(src[k], k + 1);
          a.vs = k + 1;
          if (q < 0) { b.error('The attribute value has no closing quote.', k, src.length); a.ve = a.end = src.length; } else { a.ve = q; a.end = q + 1; }
        } else { a.vs = k; while (k < src.length && !/[\t\n\f\r >]/.test(src[k])) k++; a.ve = a.end = k; }
        a.value = src.slice(a.vs, a.ve);
        i = a.end;
      }
      list.push(a);
    }
  }

  private modifiers(a: Attr, list: string[], known: Map<string, string>, n: SyntaxNode, other: (m: string) => string | undefined) {
    let i = a.start + a.raw.indexOf('.', 1);
    for (const m of list) { const t = known.get(m) ?? other(m); this.b.add('option', i, i + 1 + m.length, t ?? `Modifier ${code(m)}. The component or directive decides what it does.`, n, t ? 'verified' : 'structural'); i += 1 + m.length; }
  }

  /** Explains one attribute of an element or component. */
  private attribute(a: Attr, name: string, tag: SyntaxNode, scope: Map<string, string>, all: Map<string, Attr>, svg: boolean) {
    const { b } = this, comp = isComponent(name), el = name.toLowerCase(), props = PROPS[pascal(name)];
    const short = a.raw[0];
    const own = (key: string) => {
      if (key === 'key') return 'Tells Vue which item this is, so that it can move elements instead of making them again.';
      if (key === 'ref') return 'Name to reach this element or component from the script, with `useTemplateRef` or a ref of the same name.';
      if (key === 'is' && el === 'component') return 'Component or element to show here.';
      if (props?.has(key)) return props.get(key)!;
      if (el === 'slot') return key === 'name' ? 'Name of the slot.' : `Gives this value to the parent, for the content of the slot.`;
      return undefined;
    };
    const m = /^(?:v-([a-z][a-z0-9-]*)(?::(\[[^\]]*\]|[^.]+))?|([:@#.])(\[[^\]]*\]|[^.]*))((?:\.[^.]+)*)$/i.exec(a.raw);
    if (!m) {
      const k = own(a.raw);
      const info = k ? { text: k, known: true } : comp ? { text: attrText('', a.raw.toLowerCase()).known && ATTRS.get(a.raw.toLowerCase())?.some(x => x.on.has('*')) ? attrText('', a.raw.toLowerCase()).text : `Prop or attribute ${code(a.raw)} for the component${a.value === null ? ', set to true' : ', as text'}.`, known: false } : svg && !attrText('', a.raw.toLowerCase()).known ? { text: `SVG attribute ${code(a.raw)}.`, known: false } : attrText(el, a.raw.toLowerCase());
      const n = b.add('option', a.start, a.end, info.text, tag, info.known ? 'verified' : 'structural')!;
      if (/^(slot-scope|slot)$/.test(a.raw) && el !== 'slot' && a.value !== null) b.warn('This is the old way of Vue 2. Use `v-slot`, or `#name` for short.', a.start, a.end);
      if (!a.value?.trim()) return;
      if (a.value.includes('{{')) b.error(`Vue does not read \`{{ }}\` in attributes. Write ${code(`:${a.raw}="..."`)}.`, a.vs, a.ve);
      if (!comp && BOOLEAN.has(a.raw.toLowerCase()) && /^(false|no|0|off)$/i.test(a.value)) b.warn(`${code(a.raw)} is on whenever it is present. Write ${code(`:${a.raw}="${a.value}"`)}.`, a.start, a.end);
      if (comp && /^(true|false|\d+)$/.test(a.value.trim())) b.warn(`The component gets the text ${code(`"${a.value}"`)}. Write ${code(`:${a.raw}="${a.value}"`)} for the value itself.`, a.start, a.end);
      const v = b.add(/^(href|src|to|action)$/.test(a.raw) ? 'url' : 'option-value', a.vs, a.ve, `Value of ${code(a.raw)}.`, n);
      if (v) references(b, a.vs, a.ve, v);
      return;
    }
    const dir = m[1]?.toLowerCase() ?? { ':': 'bind', '.': 'bind', '@': 'on', '#': 'slot' }[m[3]]!;
    const arg = m[2] ?? m[4] ?? '', mods = (m[5] || '').split('.').filter(Boolean), dynamic = arg.startsWith('[');
    const long = short === 'v' ? '' : ` Short for ${code(`v-${dir}${arg ? `:${arg}` : ''}`)}.`;
    const add = (text: string, known = true) => b.add('option', a.start, a.end, text + long, tag, known ? 'verified' : 'structural')!;
    const empty = !a.value?.trim();
    const value = (n: SyntaxNode, how: 'expression' | 'statement' | 'parameters' = 'expression') => { if (!empty) this.js(a.value!, a.vs, n, how, scope); };
    const needs = (what: string) => { if (empty) b.error(`${code(a.raw)} needs ${what}.`, a.start, a.end); };
    switch (dir) {
      case 'on': {
        const event = arg.replace(/^vue:/, '');
        const key = /^key(down|up|press)$/.test(arg);
        const what = !arg ? 'Connects several events, given as an object.' : dynamic ? 'Runs this code when the event happens. An expression gives its name.' : comp && !ATTRS.has(arg) && !/^(click|focus|blur)$/.test(arg) ? `Runs this code when the component sends the event ${code(event)}.` : attrText('', `on${arg.toLowerCase()}`).text.replace('JavaScript', 'code');
        const n = add(what);
        this.modifiers(a, mods, ON_MODIFIERS, n, x => (Object.hasOwn(KEYS, x) && !(/^(left|right)$/.test(x) && !key) ? `Only for the key ${KEYS[x]}.` : /^(left|right)$/.test(x) ? `Only for the ${x} mouse button.` : key ? `Only for the key ${code(pascal(x))}.` : undefined));
        if (mods.includes('native')) b.warn('Vue 3 has no `.native` any more. Remove it.', a.start, a.end);
        if (key && mods.some(x => /^\d+$/.test(x))) b.warn('Vue 3 knows no key numbers. Use the name, e.g. `.enter`.', a.start, a.end);
        if (empty && !mods.length) needs('code to run');
        value(n, !arg || /^\s*(async\s+)?function\b|^\s*\{/.test(a.value ?? '') ? 'expression' : 'statement');
        return;
      }
      case 'bind': {
        const k = arg && !dynamic ? own(arg) : undefined, html = arg && !dynamic ? attrText(comp ? '' : el, arg.toLowerCase()) : undefined;
        const n = add(!arg ? 'Sets all attributes or props of this object.' : dynamic ? 'Sets an attribute or prop whose name comes from an expression.' : k ? `${k} The value comes from an expression.`
          : arg === 'class' ? 'Sets CSS classes. In an object, a class is on when its value is true.' : arg === 'style' ? 'Sets CSS from an object or a list.'
            : comp ? `Gives the component the prop ${code(arg)}.` : `Sets ${code(arg)} to the value of an expression.${html?.known && !svg ? ` ${html.text}` : ''}`);
        this.modifiers(a, mods, BIND_MODIFIERS, n, () => undefined);
        if (mods.includes('sync')) b.warn(`Vue 3 has no \`.sync\` any more. Write ${code(`v-model:${arg}`)}.`, a.start, a.end);
        if (a.value !== null) { needs('a value'); value(n); } else if (arg && !dynamic) n.explanation += ` Without a value, it takes the variable ${code(arg.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()))} (Vue 3.4).`;
        if (arg === 'key' && all.has('for') && all.get('index')?.raw === a.value?.trim()) b.warn('The position is a poor key: when items move, Vue mixes up their state. Use an id from the data.', a.start, a.end);
        return;
      }
      case 'model': {
        const n = add(comp ? `Connects ${arg ? `the value ${code(arg)}` : 'a value'} of the component with a variable, in both directions.` : 'Connects the field with a variable: each one changes when the other does.');
        this.modifiers(a, mods, MODEL_MODIFIERS, n, () => undefined);
        needs('a variable'); value(n);
        const type = all.get('type')?.value?.toLowerCase();
        if (!comp && !/^(input|select|textarea|component)$/.test(el)) b.error('`v-model` works only on `<input>`, `<select>`, `<textarea>` and components.', a.start, a.end);
        else if (el === 'input' && type === 'file') b.error('`v-model` cannot set a file field. Use `@change`.', a.start, a.end);
        const start = !comp && (all.get('checked') ?? (el === 'textarea' || el === 'input' && !/^(radio|checkbox)$/.test(type ?? '') ? all.get('value') : undefined));
        if (start) b.warn(`\`v-model\` ignores ${code(start.raw)}. Set the start value in the script.`, start.start, start.end);
        return;
      }
      case 'slot': {
        const n = add(`Content for ${dynamic ? 'a slot whose name comes from an expression' : arg && arg !== 'default' ? `the slot ${code(arg)}` : 'the main slot'} of the component.`);
        if (!comp && el !== 'template') b.error('`v-slot` works only on `<template>` and components.', a.start, a.end);
        if (!empty) { const v = b.add('argument', a.vs, a.ve, 'Values that the component gives to this slot.', n); this.js(a.value!, a.vs, v, 'parameters', scope); }
        return;
      }
      case 'for': {
        const n = add(DIRECTIVES.get('for')!);
        if (empty) needs('a list, e.g. `item in items`'); else { const index = this.loop(a, n, scope); if (index) all.set('index', { ...a, raw: index }); }
        if (!all.has('key') && el !== 'slot') b.warn('Give each item a `:key`, e.g. its id. Without it, Vue can mix up the state of the elements.', a.start, a.end);
        if (all.has('if')) b.warn('With `v-if` and `v-for` on one element, `v-if` runs first and does not know the item. Put `v-for` on a `<template>` around it.', a.start, a.end);
        return;
      }
      default: {
        const text = DIRECTIVES.get(dir);
        const n = add(text ?? `Own directive ${code(`v-${dir}`)}. The app defines what it does.`, !!text);
        if (/^(if|else-if|show|text|html|memo)$/.test(dir)) needs(dir === 'if' || dir === 'else-if' || dir === 'show' ? 'a condition' : 'a value');
        if (!text) this.modifiers(a, mods, new Map(), n, () => undefined);
        if (dir === 'html') b.warn('Vue does not check this HTML. Text from users can then run scripts in the page (XSS). Clean it first, or show it with `{{ }}`.', a.start, a.end);
        if (dir === 'else' && !empty) b.error('`v-else` takes no condition. Use `v-else-if`.', a.start, a.end); else value(n);
      }
    }
  }

  /** Text with `{{ }}`. */
  private text(from: number, to: number, scope: Map<string, string>, pre: boolean) {
    const { src, b } = this;
    const plain = (s: number, e: number) => { const n = b.add('string', s, e, pre && src.slice(s, e).includes('{{') ? 'Text. Because of `v-pre`, Vue shows the braces as they are.' : 'Text.'); if (n) references(b, s, e, n); };
    if (pre) { plain(from, to); return; }
    for (let i = from; i < to;) {
      const s = src.indexOf('{{', i);
      if (s < 0 || s >= to) { plain(i, to); return; }
      plain(i, s);
      const e = src.indexOf('}}', s + 2);
      if (e < 0 || e + 2 > to) { b.error('`{{` has no `}}`.', s, to); b.add('unknown', s, to, 'Not complete.', undefined, 'structural'); return; }
      const n = b.add('substitution', s, e + 2, 'Shows the value of this expression as text. The page follows its changes.')!;
      const inner = src.slice(s + 2, e);
      if (!inner.trim()) b.warn('There is no expression in the braces.', s, e + 2);
      else {
        this.js(inner, s + 2, n, 'expression', scope);
        if (/[^|]\|\s*[A-Za-z_]\w*\s*(\([^()]*\)\s*)?$/.test(inner.slice(-200))) b.warn('Vue 3 has no filters any more. Call a function instead: `{{ format(value) }}`.', s, e + 2);
      }
      i = e + 2;
    }
  }

  /** A block of a .vue file. Returns the place after it, or undefined for a template, which is read tag by tag. */
  private block(name: string, at: number, stop: number, list: Attr[], tag: SyntaxNode, seen: Map<string, number>): number | undefined {
    const { src, b } = this, info = BLOCKS[name], attrs = new Map(list.map(a => [a.raw, a]));
    const kind = name === 'script' && attrs.has('setup') ? 'script setup' : name;
    if (name !== 'style' && info) { if (seen.has(kind)) b.error(`A file can have only one ${code(`<${kind}>`)}.`, tag.start, tag.end); seen.set(kind, at); }
    for (const a of list) {
      const text = info?.attrs.get(a.raw);
      const n = b.add('option', a.start, a.end, text ?? `Attribute ${code(a.raw)} of the block.`, tag, text ? 'verified' : 'structural')!;
      if (a.value) b.add('option-value', a.vs, a.ve, `Value of ${code(a.raw)}.`, n);
    }
    const lang = attrs.get('lang')?.value?.toLowerCase() ?? '';
    if (name === 'template' && (!lang || lang === 'html')) return undefined;
    // The browser does not read this file, so only the end tag counts.
    const e = src.indexOf(`</${name}`, stop), end = e < 0 ? src.length : e;
    const body = src.slice(stop, end);
    const whole = (text: string) => b.add('scriptblock', stop, end, text, undefined, 'structural');
    if (name === 'script') this.embed(javascript(body, true), stop, 0, body.length);
    else if (name === 'style' && (!lang || /^(css|postcss)$/.test(lang))) this.embed(vueCss(this.css(body)), stop, 0, body.length);
    else whole(name === 'style' ? `Styles in ${code(lang)}. CMDUS explains only CSS.` : name === 'template' ? `Template in ${code(lang)}. CMDUS explains only HTML templates.` : 'Own block. A tool of the project reads it.');
    return end;
  }

  run() {
    const { src, b, open } = this;
    this.file = isFile(src);
    for (const m of src.matchAll(/<script\b[^>]*>/g)) { const e = src.indexOf('</script', m.index); scan(src.slice(m.index + m[0].length, e < 0 ? src.length : e), this.script); }
    const seen = new Map<string, number>();
    let i = 0, chain = false;
    const top = () => open[open.length - 1];
    const setChain = (v: boolean) => { if (top()) top().chain = v; else chain = v; };
    while (i < src.length) {
      if (src.startsWith('<!--', i)) {
        const e = src.indexOf('-->', i + 4), stop = e < 0 ? src.length : e + 3;
        if (e < 0) b.error('The comment has no `-->`.', i, stop);
        b.add('comment', i, stop, 'Comment. Vue leaves it out of the finished page.');
        i = stop; continue;
      }
      const m = /^<(\/?)([A-Za-z][^\t\n\f\r />]*)/.exec(src.slice(i, i + 200));
      const scope = top()?.scope ?? new Map<string, string>();
      if (!m) {
        let e = i + 1;
        while (e < src.length && !(src[e] === '<' && /[A-Za-z/!]/.test(src[e + 1] ?? ''))) {
          // A `<` inside {{ }} is no tag.
          if (src.startsWith('{{', e - 1)) { const c = src.indexOf('}}', e + 1); if (c > 0 && c - e < 5000) { e = c + 2; continue; } }
          e++;
        }
        if (src.slice(i, e).trim()) setChain(false);
        this.text(i, e, scope, !!top()?.pre);
        i = e; continue;
      }
      const name = m[2];
      if (m[1]) {
        const gt = src.indexOf('>', i), stop = gt < 0 ? src.length : gt + 1;
        if (gt < 0) b.error('The tag has no `>`.', i, stop);
        b.add('keyword', i, stop, `End of ${code(`<${name}>`)}.`);
        let k = open.length - 1;
        while (k >= 0 && open[k].name !== name) k--;
        if (k < 0) { if (VOID.has(name)) b.error(`${code(`<${name}>`)} has no end tag.`, i, stop); else b.error(`There is no open ${code(`<${name}>`)} here.`, i, stop); }
        else { for (const o of open.splice(k + 1)) b.error(`${code(`<${o.name}>`)} is not closed before ${code(`</${name}>`)}.`, o.start, o.end); open.pop(); }
        i = stop; continue;
      }
      const lower = name.toLowerCase(), comp = isComponent(name), built = COMPONENTS.get(pascal(name));
      const block = this.file && !open.length, svg = lower === 'svg' || open.some(o => o.name === 'svg');
      const text = block ? BLOCKS[name]?.text ?? 'Own block of the file. A tool of the project reads it.'
        : built ?? (name === 'component' ? 'Shows the component or element that `is` names.' : name === 'slot' ? 'Place that the parent component fills. The content inside is shown if it does not.' : name === 'template' ? 'Groups elements for a directive or a slot. It adds no element to the page.'
          : comp ? `Shows the component ${code(name)}${this.script.imports.has(pascal(name).split('.')[0]) ? ' from the script' : ''}.` : ELEMENTS.get(lower) ?? (OBSOLETE.has(lower) ? `Obsolete element. Use ${OBSOLETE.get(lower)} instead.` : `${svg ? 'SVG element' : 'Element'} ${code(name)}.`));
      const tag = b.add(comp ? 'program' : 'keyword', i, i + m[0].length, text, undefined, comp && !built || !comp && !ELEMENTS.has(lower) && !/^(component|slot|template)$/.test(name) && !block ? 'structural' : 'verified')!;
      const { list, end, closed } = this.attributes(i + m[0].length);
      const stop = end < 0 ? src.length : end;
      if (end < 0) b.error('The tag has no `>`.', i, i + m[0].length);
      tag.end = stop;
      while (SPACE.test(src[tag.end - 1])) tag.end--;
      tag.raw = src.slice(tag.start, tag.end);
      if (block) {
        const to = this.block(name, i, stop, list, tag, seen);
        if (closed) { i = stop; continue; }
        open.push({ name, start: tag.start, end: tag.end, scope: new Map(), pre: false, chain: false });
        i = to ?? stop; continue;
      }
      const inner = new Map(scope), pre = !!top()?.pre, all = new Map<string, Attr>();
      for (const a of list) {
        const key = a.raw.replace(/^(v-bind:|:)/, '').replace(/^v-(for|if|else-if|else|html|model|pre)$/, '$1');
        if (all.has(a.raw === key ? key : a.raw)) b.error(`${code(a.raw)} is given twice.`, a.start, a.end);
        all.set(key, a); all.set(a.raw, a);
      }
      // `v-for` and `v-slot` come first, because the other attributes use their names.
      const names = list.filter(a => /^(v-for$|v-slot|#)/.test(a.raw)), done = new Map<Attr, SyntaxNode[]>();
      for (const a of names) {
        if (a.raw !== 'v-for' && a.value) this.names(a.value, inner, 'Value that the component gives to this slot.');
        if (a.raw === 'v-for' && !pre) { const n = tag.children.length; this.attribute(a, name, tag, inner, all, svg); done.set(a, tag.children.splice(n)); }
      }
      for (const a of list) {
        if (done.has(a)) tag.children.push(...done.get(a)!);
        else if (pre && a.raw !== 'v-pre') b.add('option', a.start, a.end, `Attribute ${code(a.raw)}. Vue does not read it because of \`v-pre\`.`, tag, 'structural');
        else this.attribute(a, name, tag, inner, all, svg);
      }
      const other = all.get('else') ?? all.get('else-if');
      if (other && !(top()?.chain ?? chain)) b.error(`${code(other.raw)} must come directly after an element with \`v-if\` or \`v-else-if\`.`, other.start, other.end);
      setChain(all.has('if') || all.has('else-if'));
      if (name === 'img' && !all.has('alt') && !all.has('v-bind')) b.warn('The image has no `alt` text. Use `alt=""` if it is only decoration.', i, stop);
      if ((lower === 'script' || lower === 'style') && !comp) b.error(`Vue ignores ${code(`<${lower}>`)} inside a template.`, i, stop);
      i = stop;
      if (closed || VOID.has(name)) continue;
      open.push({ name, start: tag.start, end: tag.end, scope: inner, pre: pre || all.has('pre'), chain: false });
      if (lower === 'script' || lower === 'style') { const e = src.indexOf(`</${name}`, i), to = e < 0 ? src.length : e; b.add('scriptblock', i, to, 'Vue ignores this.', undefined, 'structural'); i = to; }
    }
    for (const o of open) b.error(`${code(`<${o.name}>`)} is not closed.`, o.start, o.end);
  }
}

/** Selectors and functions that only Vue knows. */
const VUE_CSS: [RegExp, string][] = [
  [/^:deep\b/, 'Vue: also applies to elements inside child components.'],
  [/^:slotted\b/, 'Vue: applies to content that the parent put into a slot.'],
  [/^:global\b/, 'Vue: applies to the whole page, although the block is scoped.'],
  [/^v-bind\(/, 'Vue: takes the value from the script and follows its changes.'],
];
function vueCss(r: Out): Out {
  const hit: SyntaxNode[] = [];
  const walk = (n: SyntaxNode) => { const t = VUE_CSS.find(([re]) => re.test(n.raw)); if (t) { n.explanation = t[1]; n.confidence = 'verified'; hit.push(n); } n.children.forEach(walk); };
  r.nodes.forEach(walk);
  return { nodes: r.nodes, diagnostics: r.diagnostics.filter(d => !hit.some(n => d.start >= n.start && d.end <= n.end)) };
}

const LEADING = /^(?:\s*<!--(?:(?!-->)[^])*-->)*\s*/;
/** True for a whole .vue file, and false for a part of a template. */
const isFile = (src: string) => {
  const m = /^<(script|template|style)\b([^>]*)>/.exec(src.replace(LEADING, ''));
  return !!m && (m[1] !== 'template' || !/(^|\s)(v-|[#:@])/.test(m[2]));
};

export function vue(src: string, css: (s: string) => Out): Out {
  const b = new Builder(src);
  new Template(src, b, css).run();
  return b;
}

/** True for a .vue file, and for HTML with Vue directives. */
export function looksLikeVue(src: string): boolean {
  const s = src.slice(0, 6000).replace(LEADING, '');
  // Alpine.js uses the same short forms.
  if (!/^<[A-Za-z]/.test(s) || /\sx-(data|init|show|bind|on)\b/.test(s)) return false;
  if (/^<script\b[^>]*\ssetup[\s>]/.test(s) || /^<style\b[^>]*\sscoped[\s>]/.test(s)) return true;
  if (/^<script\b[^>]*>/.test(s) && /\bexport\s+default\b/.test(s.slice(0, s.indexOf('</script') + 1 || undefined))) return true;
  // An HTML template without an id would be useless, but a .vue file has one like this.
  if (/^<template(\s+lang="?\w+"?)?>/m.test(s) && /^<(template|script|style)\b/.test(s) && /^<\/template>/m.test(s)) return true;
  if (/^<(RouterLink|RouterView|Teleport|KeepAlive|Transition|TransitionGroup|NuxtLink|NuxtPage|NuxtLayout)\b/.test(s) && !s.includes('={')) return true;
  return /<[A-Za-z][^<>]*\s(v-(if|else-if|for|model|show|bind|on|slot|html|text|memo)\b[^\s=>]*=|v-(else|once|pre|cloak)[\s/>]|@[a-z][\w:.-]*="|:[a-z][\w.-]*=")/.test(s) || /<template\s+(#|v-slot)/.test(s);
}
