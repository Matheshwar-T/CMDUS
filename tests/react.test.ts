import { describe, expect, it } from 'vitest';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import { jsxName } from '../src/engine/react';
import type { SyntaxNode } from '../src/engine/types';
import { htmlToJsx } from '../src/toolbox/jsx';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const js = (s: string) => explain(s, 'javascript');
const text = (s: string, raw: string, env: 'bash' | 'javascript' = 'javascript') => flat(explain(s, env).nodes).find(n => n.raw === raw)?.explanation;
const messages = (s: string) => js(s).diagnostics.map(d => d.message).join('\n');

describe('JSX', () => {
  it.each([
    '<Card title="x" {...rest} big />', '<><b>a</b>{/* note */}</>', '<Menu.Item key={1}>x</Menu.Item>', '<p>{a ? <b/> : null} &amp; text</p>', 'const x = <svg viewBox="0 0 1 1"><path strokeWidth={2} d="M0 0"/></svg>;',
    'export default function A({ a = 1, ...rest }) { return <div {...rest}>{a}</div>; }', "'use client';\nimport * as React from 'react';\nconst [a, setA] = React.useState(0);", 'class A extends React.Component { render() { return <p>{this.props.a}</p>; } }', '<a:b c:d="e" />',
  ])('reads %s', s => {
    const r = js(s), n = flat(r.nodes);
    expect(r.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
    expect(n.filter(x => x.confidence === 'unknown')).toEqual([]);
    for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
  });
  it('explains elements, components, props and events', () => {
    const s = '<label htmlFor="q" onClick={go} data-a="1" hidden><Card big size={2} /></label>';
    expect(text(s, 'htmlFor')).toContain('label belongs to');
    expect(text(s, 'onClick')).toContain('clicked');
    expect(text(s, 'data-a')).toContain('Own data');
    expect(text(s, 'hidden')).toContain('`true`');
    expect(text(s, 'big')).toContain('Prop `big`');
    expect(text(s, '<Card big size={2} />')).toContain('component `Card`');
    expect(text('<Suspense fallback={a}><B /></Suspense>', '<Suspense fallback={a}>')).toContain('still loading');
  });
  it('explains hooks, also with another name and as React.useState', () => {
    expect(text("import { useState as u } from 'react'; const [a, setA] = u(0);", 'u')).toBeDefined();
    expect(text('const [a, setA] = useState(0);', 'setA')).toContain('renders again');
    expect(text('const [a, setA] = React.useState(0);', 'useState')).toContain('React hook');
    expect(text('function A() { const q = useQuery(1); }', 'useQuery')).toContain('Own hook');
    expect(text('useEffect(() => {}, [])', '[]')).toContain('once');
    expect(text('useEffect(() => {}, [a])', '[a]')).toContain('changes');
  });
  it('does not take other names for React', () => {
    expect(text("import { memo } from './mine'; memo(1);", 'memo')).not.toContain('Skips');
    expect(text("import { useState } from 'preact/hooks'; useState(1);", 'useState')).not.toContain('React hook');
    expect(text('cache(1)', 'cache')).toContain('outside this code');
  });
});

describe('React mistakes', () => {
  it.each([
    ['<p class="a" />', '`className`'], ['<label for="a" />', '`htmlFor`'], ['<a onclick={f} />', '`onClick`'], ['<input tabindex="1" />', '`tabIndex`'], ['<path stroke-width="1" />', '`strokeWidth`'], ['<p style="color:red" />', 'object'], ["<p style={{ 'font-size': 1 }} />", '`fontSize`'],
    ['<button onClick={save()} />', '() => save()'], ['<button onClick="save()" />', 'function in braces'], ['<div dangerouslySetInnerHTML={{ __html: x }} />', 'XSS'], ['<input value={a} />', '`onChange`'], ['<input type="checkbox" checked={a} />', '`defaultChecked`'],
    ['a.map(x => <li>{x}</li>)', '`key`'], ['a.map(x => { return <li>{x}</li>; })', '`key`'], ['a.map(x => <><b/></>)', 'Fragment key'], ['a.map((x, i) => <li key={i}>{x}</li>)', 'poor key'], ['<p>{a.length && <b/>}</p>', '`0`'],
    ['useEffect(async () => {}, [])', 'async'], ['useEffect(() => {})', 'after every render'], ['useMemo(() => 1)', 'keeps nothing'], ['ReactDOM.render(<App />, root)', 'createRoot'],
    ['const [a, setA] = useState([]); a.push(1);', '`setA`'], ['const [a, setA] = useState({}); a.b = 1;', '`setA`'],
    ['function A() { if (b) { useState(0); } }', 'in a condition'], ['function A() { if (b) return null; useState(0); }', 'after a `return`'], ['function A() { for (const x of y) useRef(x); }', 'in a loop'], ['function A() { const f = () => { useState(0); }; }', 'inside another function'], ['function A() { b && useState(0); }', 'in a condition'],
    ['function go() { useState(0); }', 'capital letter'], ['class A { b() { useState(0); } }', 'class components'], ['function card() {} <card />', 'capital letter'],
    ['function A({ a }: Props) { return <p>{a}</p>; }', 'TypeScript'],
  ])('%s', (s, part) => { expect(messages(s)).toContain(part); });
  it.each([
    '<input value={a} onChange={f} />', '<input defaultValue="a" />', '<input type="submit" value="Go" />', '<input {...p} value={a} />', 'a.map(x => <li key={x.id}>{x}</li>)', 'a.map(x => <Li {...x} />)', 'a.map(x => x + 1)', '<Card class="a" />', '<my-tag class="a" />',
    'const A = memo(function () { useState(0); return <p/>; });', 'const A = forwardRef((props, ref) => { useState(0); return <p/>; });', 'function useA() { return useState(0); }', 'function A() { const a = b ? 1 : 2; useState(a); if (a) return null; return <p/>; }', 'function A() { useEffect(() => { if (a) return; go(); }, [a]); }', 'function A({ s }) { const x = use(s); return <p>{x}</p>; }',
    'const [a, setA] = useState([]); setA([...a, 1]); a.map(f);', '<p>{a.length > 0 && <b/>}</p>', '<button onClick={() => save()} />', "import { useState } from 'react';\nconst A = () => { const [a] = useState(0); return <p>{a}</p>; };",
  ])('accepts %s', s => { expect(js(s).diagnostics).toEqual([]); });
  it('stays fast on hostile input', () => {
    for (const s of ['<a>'.repeat(5000), '<a b={'.repeat(5000), '<A '.repeat(20000), 'if(a)'.repeat(3000) + 'useState()', 'a.map(x=>'.repeat(2000), `function A(){${'if(a){return}'.repeat(5000)}}`]) {
      const t = performance.now(); js(s); detect(s); expect(performance.now() - t).toBeLessThan(2000);
    }
  });
});

describe('detection', () => {
  it.each(['<Card />', '<>a</>', '<p className="a">b</p>', '<button onClick={() => go()}>a</button>', 'function A() { return <p>a</p>; }', "'use client';\nimport a from 'b';", 'const a = () => (\n  <p>b</p>\n);', 'ReactDOM.render(a, b)'])('%s is JavaScript', s => { expect(detect(s)[0].env).toBe('javascript'); });
  it.each(['<p class="a">b</p>', '<!doctype html><p>a', '<DIV>a</DIV>', '<button onclick="go()">a</button>'])('%s is HTML', s => { expect(detect(s)[0].env).toBe('html'); });
  it('leaves shell commands alone', () => { for (const s of ['sort <file.txt >out', 'export A=1', 'cat <<EOF\n<p>a</p>\nEOF']) expect(detect(s)[0].env).toBe('bash'); });
});

describe('React commands', () => {
  it.each([
    'vite', 'vite --host --port 3000 --strictPort', 'vite docs --open /a', 'vite build --sourcemap --minify terser --outDir=out', 'npx vite preview --host 0.0.0.0', 'next dev -p 4000 -H localhost --webpack', 'next build --debug-prerender', 'next start -p 80', 'next telemetry disable', 'npx create-next-app@latest app --ts --no-tailwind --import-alias "@/*" --use-pnpm',
    'npm create vite@latest app -- --template react-ts', 'npm init vite@latest', 'pnpm create vite app --template react', 'yarn create vite app --template react', 'bun create vite app --template react', 'npm create next-app@latest',
    'react-router build --sourcemapClient', 'react-router reveal entry.client', 'vitest run --coverage -t "adds two"', 'vitest --bail 1 --test-timeout=1000 src/a', 'vitest list --json', 'vitest related a.ts --run', 'npx shadcn@latest add button card -o', 'npx shadcn@latest init -t vite -y', 'npx create-react-app app --template typescript', 'react-scripts test --watchAll=false',
  ])('explains %s', s => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it('leaves out an optional value before the next option', () => {
    expect(text('vite --host --port 3000', '--port', 'bash')).toContain('Port to listen on');
    expect(text('vite --host 0.0.0.0', '0.0.0.0', 'bash')).toContain('--host');
    expect(explain('vite --host', 'bash').diagnostics).toEqual([]);
    expect(explain('vite --port', 'bash').diagnostics).toHaveLength(1);
  });
  it('tells which options reach the starter', () => {
    expect(text('npm create vite app -- --template vue', '--', 'bash')).toContain('starter');
    expect(text('npm create vite app -- --template vue', '--template', 'bash')).toContain('Template');
    expect(explain('npm create vite app --template vue', 'bash').diagnostics.map(d => d.message).join()).toContain('does not reach');
    expect(explain('pnpm create vite app --template vue', 'bash').diagnostics).toEqual([]);
    expect(flat(explain('npm create no-such-thing', 'bash').nodes).map(n => n.explanation).join()).toContain('Starter package');
  });
  it('knows risks', () => {
    expect(explain('npx shadcn@latest add button --overwrite', 'bash').risks).toContain('data-loss');
    expect(explain('create-next-app app', 'bash').risks).toContain('file-modification');
    expect(flat(explain('vite --no-such-option', 'bash').nodes).some(n => n.confidence === 'unknown')).toBe(true);
  });
});

describe('HTML to JSX', () => {
  const jsx = (s: string) => htmlToJsx(s).jsx;
  it.each([
    ['<p class="a" onclick="go()">x</p>', '<p className="a" onClick={() => { go() }}>x</p>'], ['<label for=q tabindex="1">x</label>', '<label htmlFor="q" tabIndex="1">x</label>'],
    ['<img src="a.png"><br>', '<>\n  <img src="a.png" /><br />\n</>'], ['<input value="a" checked disabled="">', '<input defaultValue="a" defaultChecked disabled />'], ['<input type="submit" value="Go">', '<input type="submit" value="Go" />'],
    ['<p style="color:red; background-image: url(a;b.png); --x: 1; -webkit-box-flex: 1">x</p>', '<p style={{ color: "red", backgroundImage: "url(a;b.png)", "--x": "1", WebkitBoxFlex: "1" }}>x</p>'],
    ['<ul><li>a<li>b</ul>', '<ul><li>a</li><li>b</li></ul>'], ['<div><p>a<div>b</div></div>', '<div><p>a</p><div>b</div></div>'], ['<p>{a} > b</p>', "<p>{'{'}a{'}'} {'>'} b</p>"], ['<p>a &amp; b</p>', '<p>a &amp; b</p>'],
    ['<!-- a */ b --><p>x</p>', '<>\n  {/* a * / b */}<p>x</p>\n</>'], ['<pre>a\n {b}</pre>', '<pre>{"a\\n {b}"}</pre>'], ['<textarea rows="2">a\nb</textarea>', '<textarea rows="2" defaultValue={"a\\nb"} />'], ['<style>a { b: c }</style>', '<style>{"a { b: c }"}</style>'],
    ['<svg viewBox="0 0 1 1"><path stroke-width="2" xlink:href="#a"/></svg>', '<svg viewBox="0 0 1 1"><path strokeWidth="2" xlinkHref="#a" /></svg>'], ["<a title='say \"hi\"'>x</a>", '<a title={"say \\"hi\\""}>x</a>'], ['<DIV CLASS="a">x</DIV>', '<div className="a">x</div>'], ['<my-tag class="a">x</my-tag>', '<my-tag class="a">x</my-tag>'], ['a', '<>\n  a\n</>'], ['<p>a < b</p>', "<p>a {'<'} b</p>"],
  ])('%s', (html, out) => {
    expect(jsx(html)).toBe(out);
    expect(js(out).diagnostics.filter(d => d.severity === 'error')).toEqual([]);
  });
  it('tells what it changed or left out', () => {
    expect(htmlToJsx('<div><b>x').notes).toHaveLength(2);
    expect(htmlToJsx('<p @click="a">x</p>')).toEqual({ jsx: '<p>x</p>', notes: [expect.stringContaining('@click')] });
    expect(htmlToJsx('<script>a()</script>').notes[0]).toContain('script');
    expect(htmlToJsx('<p>x</p></div>').notes[0]).toContain('</div>');
    expect(htmlToJsx('<!doctype html><p>x</p>').jsx).toBe('<p>x</p>');
  });
  it('makes a component', () => {
    expect(htmlToJsx('<p>x</p>', 'Card').jsx).toBe('export default function Card() {\n  return (\n    <p>x</p>\n  );\n}\n');
    expect(() => htmlToJsx('<p>x</p>', 'card')).toThrow('capital');
    expect(() => htmlToJsx('<p>x</p>', 'A(){}')).toThrow();
  });
  it('stays fast on hostile input', () => {
    for (const s of ['<', '<p ', '<p>', '<!--', '<p style="' + '(', '</p>', '<li>', '{', '<p a="', '<textarea>', '<p style=";;"']) { const t = performance.now(); try { htmlToJsx(s.repeat(5000)); } catch { /* an error message is fine */ } expect(performance.now() - t).toBeLessThan(2000); }
  });
  it('knows names of attributes', () => {
    expect([jsxName('className'), jsxName('id'), jsxName('aria-label'), jsxName('ondblclick'), jsxName('CLASS')]).toEqual([undefined, undefined, undefined, 'onDoubleClick', 'className']);
  });
});
