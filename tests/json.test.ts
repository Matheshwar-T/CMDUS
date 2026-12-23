import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import { json, looksLikeJson } from '../src/engine/json';
import type { SyntaxNode } from '../src/engine/types';
import { csvToJson, jsonProblems, jsonToCsv } from '../src/toolbox/csv';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(json(s).nodes).find(n => n.raw === raw)?.explanation;
const errors = (s: string) => json(s).diagnostics.filter(d => d.severity === 'error').map(d => d.message);
const parses = (s: string) => { try { JSON.parse(s); return true; } catch { return false; } };

describe('JSON explainer', () => {
  it('shows paths, counts and escapes', () => {
    const s = '{"a": [1, {"b-c": "x\\ny"}], "u": "https://x.org"}';
    expect(text(s, '"b-c"')).toContain('.a[1]["b-c"]');
    expect(text(s, '{')).toContain('2 keys');
    expect(text(s, '\\n')).toBe('Line break.');
    expect(json(s).nodes.find(n => n.raw === '"https://x.org"')!.kind).toBe('url');
    for (const n of flat(json(s).nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });
  it.each([
    ["{'a': 1}", 'double quotes'], ['{a: 1}', 'Put the key'], ['[1,]', 'Remove this comma'], ['{"a":1,}', 'Remove this comma'], ['[1 2]', 'comma is missing'], ['{"a" 1}', 'colon is missing'], ['{"a":}', 'no value'], ['[1]x', 'Only one value'], ['[1', 'never closed'], ['[1}', 'Expected `]`'], [']', 'no open'],
    ['// x\n1', 'comments'], ['[True]', '`true`'], ['[NaN]', 'NaN'], ['[01]', 'start with 0'], ['[+1]', 'start with +'], ['[.5]', 'not a number'], ['["\\q"]', 'escape'], ['["a\tb"]', 'control character'], ['["a', 'closing quote'], ['[,1]', 'no value before'], ['[hello]', 'double quotes'],
  ])('reports %s', (s, m) => { expect(errors(s).join('\n')).toContain(m); });
  it('agrees with JSON.parse on random input', () => {
    const bits = ['{', '}', '[', ']', ',', ':', '"a"', '"b"', '1', '-0', '01', 'true', 'null', 'x', ' ', '"\\n"', '"\\x"', '"', '1e5', '-', '\t'];
    let seed = 7;
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    const value = (d: number): string => (d && rnd(3) ? (rnd(2) ? `[${Array.from({ length: rnd(4) }, () => value(d - 1)).join(',')}]` : `{${Array.from({ length: rnd(4) }, (_, k) => `"${k}": ${value(d - 1)}`).join(', ')}}`) : bits[6 + rnd(10)].trim() || '1');
    let good = 0;
    for (let k = 0; k < 20000; k++) {
      let s = value(3);
      if (k % 2) { const at = rnd(s.length + 1); s = s.slice(0, at) + bits[rnd(bits.length)] + s.slice(at + rnd(2)); }
      const ok = parses(s);
      if (ok) good++;
      expect(errors(s).length === 0, s).toBe(ok);
    }
    expect(good).toBeGreaterThan(2000);
  });
  it('warns about lost data', () => {
    const w = (s: string) => json(s).diagnostics.map(d => d.message).join('\n');
    expect(w('{"a":1,"a":2}')).toContain('twice');
    expect(w('[12345678901234567890]')).toContain('round');
    expect(w('{"a":1}\n{"a":2}')).toContain('JSON Lines');
  });
  it('knows package.json, tsconfig.json and JSON Schema', () => {
    const p = '{"name":"x","scripts":{"name":"tsc"},"dependencies":{"react":"1"}}';
    expect(text(p, '"name"')).toContain('Name of the package');
    expect(json(p).nodes.filter(n => n.raw === '"name"')[1].explanation).toContain('npm run name');
    expect(errors('{"compilerOptions":{"strict":true,/* x */},}')).toEqual([]);
    expect(text('{"compilerOptions":{"strict":true}}', '"strict"')).toContain('strict checks');
    const s = '{"$schema":"https://json-schema.org/draft/2020-12/schema","properties":{"type":{"minLength":1}},"type":"object","default":{"title":1}}';
    const types = json(s).nodes.filter(n => n.raw === '"type"');
    expect(types[0].explanation).not.toContain('Allowed type');
    expect(types[1].explanation).toContain('Allowed type');
    expect(text(s, '"minLength"')).toContain('Smallest number of characters');
    expect(text(s, '"title"')).not.toContain('Short name');
    expect(text('{"name":"x"}', '"name"')).toBe('Key. Path: `.name`.');
  });
  it('is detected without taking over shell tests and groups', () => {
    for (const s of ['{"a":1}', '{}', "{'a': 1}", '[1, 2]', '["a","b"]', '[\n{"a":1}]']) expect(explain(s).env, s).toBe('json');
    for (const s of ['[ "a" = "b" ]', '{ echo x; }', '[ -f a ]', '[[ -f a ]]', '[section]', '{ "ls"; }']) expect(looksLikeJson(s), s).toBe(false);
  });
});

describe('JSON and CSV', () => {
  it('converts objects', () => {
    expect(jsonToCsv('[{"a":1,"b":"x,y"},{"b":"q\\"","c":[1]}]')).toBe('a,b,c\n1,"x,y",\n,"q""",[1]');
    expect(jsonToCsv('{"a":"x;y","b":null}', ';')).toBe('a;b\n"x;y";');
  });
  it('keeps cells as text', () => {
    expect(JSON.parse(csvToJson('\uFEFFid,n\r\n007,"a\n""b"""\r\n'))).toEqual([{ id: '007', n: 'a\n"b"' }]);
    expect(Object.keys(JSON.parse(csvToJson('__proto__,b\n1,2'))[0])).toEqual(['__proto__', 'b']);
  });
  it('round-trips', () => {
    const d = [{ a: ' x ', b: '' }, { a: '"', b: 'l1\nl2' }, { a: ',', b: 'é' }];
    expect(JSON.parse(csvToJson(jsonToCsv(JSON.stringify(d))))).toEqual(d);
    expect(JSON.parse(csvToJson(jsonToCsv('[{"a":""},{"a":"1"}]')))).toEqual([{ a: '' }, { a: '1' }]);
  });
  it('reports errors with a position', () => {
    expect(jsonProblems('{\n  "a": 1,\n}').error).toBe('Line 2, column 9: Remove this comma: JSON does not allow one after the last item.');
    for (const s of ['[1]', '[]', '[{}]', '{"a":']) expect(() => jsonToCsv(s), s).toThrow();
    for (const s of ['', 'a,a\n1,2', 'a,b\n1', 'a\n"x', 'a\n"x"y']) expect(() => csvToJson(s), s).toThrow();
  });
});
