import { describe, expect, it } from 'vitest';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const run = (s: string) => explain(s, 'javascript');
const text = (s: string, raw: string, k = 0) => flat(run(s).nodes).filter(n => n.raw === raw)[k]?.explanation ?? `no ${raw}`;
const messages = (s: string) => run(s).diagnostics.map(d => `${d.severity}: ${d.message}`).join('\n');

describe('ES6 syntax', () => {
  it.each([
    ['const a = 1', 'const', 'Constant'], ['let a = 1', 'let', 'only in this block'], ['var a = 1', 'var', 'Old way'],
    ['const f = (a, b) => a + b', '=>', 'gives back the value'], ['const f = a => { return a }', '=>', 'needs `return`'],
    ['const { a, b: c = 2, ...d } = o', 'a', 'same name'], ['const { a, b: c = 2 } = o', 'b', 'calls it `c`'], ['const { a, b: c = 2 } = o', '=', 'Default value'], ['const { a, ...d } = o', '...', 'Rest'],
    ['const [x, , y] = l', 'y', 'Item 3'], ['f(...l)', '...', 'passes the items'], ['[...l]', '...', 'into this array'], ['({ ...l })', '...', 'copies all properties'],
    ['x = { a, [b]: 1, m() {} }', 'a', 'Shorthand'], ['x = { [b]: 1 }', '[', 'Computed name'], ['x = { m() {} }', 'm', 'short form'],
    ['`a ${b} c`', '${b}', 'into the text'], ['`a ${b} c`', '`a ${b} c`', 'Template literal'], ['tag`a`', '`a`', 'Tagged'],
    ['class A extends B { #p = 1; static s() {} constructor() { super() } }', 'extends', 'parent class'], ['class A { #p = 1 }', '#p', 'Private field'], ['class A { static s() {} }', 'static', 'class itself'], ['class A extends B { constructor() { super() } }', 'super', 'constructor of the parent'],
    ['import a, { b as c } from "./m.js"', 'a', 'default export'], ['import a, { b as c } from "./m.js"', 'as', 'another name'], ['import "x"', 'import', 'without taking names'], ['export default 1', 'default', 'Main export'], ['export * from "./a.js"', '*', 'not the default'],
    ['function* g() { yield 1 }', '*', 'Generator'], ['function* g() { yield 1 }', 'yield', 'pauses'], ['for (const a of b) c(a)', 'of', 'each value'], ['new Map()', 'Map', 'keys and values'],
    ['async () => { await x }', 'async', 'returns a promise'], ['async () => { await x }', 'await', 'Waits'], ['a?.b', '?.', 'undefined instead of an error'], ['a ?? b', '??', 'null or undefined'], ['a ||= b', '||=', 'falsy'], ['a || b', '||', 'falsy'], ['a | b', '|', 'Bitwise or'],
    ['Promise.all([a])', 'all', 'Waits for all'], ['l.map(f)', 'map', 'new array'], ['0b11', '0b11', 'Binary'], ['5n', '5n', 'BigInt'], ['/a/gu.test(b)', '/a/gu', '`gu`'],
  ])('%s: %s', (s, raw, part) => {
    expect(text(s, raw)).toContain(part);
    expect(run(s).diagnostics).toEqual([]);
    for (const n of flat(run(s).nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });
  it('tells own names from names outside the code', () => {
    expect(text('const a = 1; b(a)', 'a', 1)).toBe('Constant `a`.');
    expect(text('const a = 1; b(a)', 'b')).toContain('outside this code');
    expect(text('const Map = 1; Map', 'Map', 1)).toBe('Constant `Map`.');
    expect(flat(run('o.frobnicate()').nodes).find(n => n.raw === 'frobnicate')?.confidence).toBe('structural');
  });
  it('finds common mistakes', () => {
    const bad: [string, string][] = [['const a = 1; a = 2', 'error: `a` is a constant'], ['const a = 1; a++', 'error: `a` is a constant'], ['if (a = 1) b()', 'Use `===` to compare'], ['a == 1', 'converts types'], ['a === NaN', 'Number.isNaN'], ['l.map(x => { a: x })', '=> ({ ... })'],
      ['l.forEach(async x => { await x })', 'does not wait'], ['const o = { n: 1, f: () => this.n }', 'not this object'], ['class A extends B { constructor() { this.a = 1 } }', 'super()'], ['l.sort()', '10 comes before 9'], ['eval(a)', 'runs text as code'], ['x = 9007199254740993', 'BigInt'], ['new Promise(async r => r())', 'is lost'], ['for (const i in [1]) i', 'for...of']];
    for (const [s, m] of bad) expect(messages(s), s).toContain(m);
    for (const s of ['const a = { b: 1 }; a.b = 2', 'a == null', 'let a = 1; a = 2', 'const a = 1; function f(a) { a = 2 }', 'const o = { f() { return () => this.n } }', 'while ((m = r.exec(s))) m']) expect(messages(s), s).toBe('');
  });
  it('reports the place of a syntax error and still explains the words', () => {
    const r = run('const a = ;');
    expect(r.diagnostics).toEqual([{ severity: 'error', message: 'Unexpected token.', start: 10, end: 11 }]);
    expect(flat(r.nodes).find(n => n.raw === 'const')?.explanation).toContain('constant');
    for (const s of ['const', 'a => {', '`${', '"abc', 'class {', '/*', '#', 'let let = 1']) expect(run(s).diagnostics.some(d => d.severity === 'error'), s).toBe(true);
  });
  it('never runs the code', () => {
    (globalThis as { hit?: number }).hit = 0;
    run('globalThis.hit = 1; (() => { globalThis.hit = 2 })(); `${globalThis.hit = 3}`');
    expect((globalThis as { hit?: number }).hit).toBe(0);
  });
  it('stays fast on deep and long code', () => {
    for (const s of ['`${'.repeat(5000), 'a=>'.repeat(5000) + 'a', 'a+'.repeat(9000) + 'a', 'a?.b'.repeat(4000), '('.repeat(9000) + 'a' + ')'.repeat(9000), '{'.repeat(9000) + '}'.repeat(9000), 'a.b'.repeat(1) + '.c()'.repeat(4500), '[...'.repeat(4000), 'a==1;'.repeat(3900)]) {
      const t = performance.now(), r = run(s);
      expect(performance.now() - t, s.slice(0, 12)).toBeLessThan(2000);
      for (const n of flat(r.nodes)) if (n.raw !== s.slice(n.start, n.end)) throw new Error('wrong range');
    }
  });
  it('is detected, but shell code is not', () => {
    for (const s of ['const a = 1', 'export const f = () => 1', 'import x from "y"', 'class A extends B {}', 'async function f() {}', 'function f(a, b) { return a }']) expect(detect(s)[0].env, s).toBe('javascript');
    for (const s of ['let x=5', 'let i++', 'function f() { echo hi; }', 'export PATH=$PATH:/x', 'import -window root a.png', 'echo "const a = 1"', 'var=1', '{"a": 1}']) expect(detect(s)[0].env, s).not.toBe('javascript');
  });
});
