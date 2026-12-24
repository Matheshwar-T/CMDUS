import { describe, expect, it } from 'vitest';
import { b64decode, b64encode, convertToml, convertYaml, explainCron, formatCss, minifyCss, explainRegex, fromTimestamp, octalToSymbolic, subnet, symbolicToOctal } from '../src/toolbox/tools';
import { redact } from '../src/engine/secrets';
import { validate } from '../src/store';

describe('toolbox', () => {
  it('cron', () => {
    const r = explainCron('*/15 9-17 * * 1-5', new Date(2026, 0, 5, 8, 0));
    expect(r.next[0].getHours()).toBe(9);
    expect(r.next[0].getMinutes()).toBe(0);
    expect(() => explainCron('61 * * * *')).toThrow();
  });
  it('chmod', () => {
    expect(octalToSymbolic('755')).toBe('rwxr-xr-x');
    expect(symbolicToOctal('rw-r--r--')).toBe('644');
  });
  it('subnet', () => {
    const s = subnet('192.168.1.10/24');
    expect([s.network, s.broadcast, s.hosts]).toEqual(['192.168.1.0', '192.168.1.255', 254]);
    expect(() => subnet('300.1.1.1/24')).toThrow();
  });
  it('base64 round-trips unicode', () => expect(b64decode(b64encode('héllo ✓'))).toBe('héllo ✓'));
  it('timestamps accept seconds and ms', () => {
    expect(fromTimestamp('0').toISOString()).toBe('1970-01-01T00:00:00.000Z');
    expect(fromTimestamp('1700000000000').getUTCFullYear()).toBe(2023);
  });
  it('regex explainer tokenizes', () => {
    const t = explainRegex('^a+\\d{2}$').rows.map(x => x.token);
    expect(t[0]).toBe('^');
    expect(t).toContain('\\d{2}');
  });
});

describe('privacy & import safety', () => {
  it('redacts secrets', () => expect(redact('curl -H "Authorization: Bearer abcdefghijklmnop1234"')).not.toContain('abcdefghijklmnop1234'));
  it('rejects non-objects and drops unknown keys', () => {
    expect(() => validate('x')).toThrow();
    const v = validate({ theme: 'dark', evil: '<img onerror=x>', bookmarks: [{ id: '1', command: 'ls' }, { bad: 1 }] });
    expect(v).toEqual({ theme: 'dark', bookmarks: [{ id: '1', command: 'ls' }] });
  });
});

describe('css tools', () => {
  it('minifies without touching strings or selector spaces', () => {
    expect(minifyCss('/* x */ a :hover , b > c { content: "a ; b" ; color: red ; }')).toBe('a :hover,b>c{content:"a ; b";color:red}');
    expect(minifyCss('/*! keep */a{b:c}')).toBe('/*! keep */a{b:c}');
  });
  it('formats nested rules', () => {
    expect(formatCss('@media (x){a{color:red;margin:0}}')).toBe('@media (x) {\n  a {\n    color: red;\n    margin: 0;\n  }\n}');
  });
  it('reports broken input', () => {
    expect(() => formatCss('a{')).toThrow('Missing closing brace.');
    expect(() => minifyCss('a{content:"x}')).toThrow('Unclosed string.');
    expect(() => minifyCss('/* x')).toThrow('Unclosed comment.');
    expect(() => minifyCss('a'.repeat(200_001))).toThrow();
  });
});

describe('yaml tool', () => {
  it('converts YAML 1.2 to JSON', async () => {
    const r = await convertYaml('a: 1\nb: [x, y]\nc: NO\nv: "1.10"', 'json');
    expect(JSON.parse(r.text)).toEqual({ a: 1, b: ['x', 'y'], c: 'NO', v: '1.10' });
  });
  it('returns an array for several documents', async () => {
    const r = await convertYaml('a: 1\n---\nb: 2', 'json');
    expect(r.documents).toBe(2);
    expect(JSON.parse(r.text)).toEqual([{ a: 1 }, { b: 2 }]);
  });
  it('converts JSON to YAML', async () => expect((await convertYaml('{"a":[1,2]}', 'yaml')).text).toBe('a:\n  - 1\n  - 2\n'));
  it('rejects duplicate keys, bad syntax and alias bombs', async () => {
    await expect(convertYaml('a: 1\na: 2', 'json')).rejects.toThrow();
    await expect(convertYaml('a: [1, 2', 'json')).rejects.toThrow();
    const bomb = ['a: &a [x, x, x, x, x, x, x, x, x, x]', ...'bcdefghi'.split('').map((k, i) => `${k}: &${k} [${Array(10).fill('*' + 'abcdefghi'[i]).join(', ')}]`)].join('\n');
    await expect(convertYaml(bomb, 'json')).rejects.toThrow();
  });
});

describe('toml tool', () => {
  it('converts TOML to JSON', async () => {
    const r = JSON.parse(await convertToml('a = 1\nd = 2026-12-23\nx = -inf\nn = nan\n[s]\nk = "v"\n[[u]]\nn = 1\n[[u]]\nn = 2', 'json'));
    expect(r).toEqual({ a: 1, d: '2026-12-23', x: '-inf', n: 'nan', s: { k: 'v' }, u: [{ n: 1 }, { n: 2 }] });
  });
  it('round-trips JSON through TOML', async () => {
    const v = { a: 1, s: { list: ['x', 'y'] }, u: [{ n: 1 }] };
    expect(JSON.parse(await convertToml(await convertToml(JSON.stringify(v), 'toml'), 'json'))).toEqual(v);
  });
  it('rejects invalid TOML, lossy integers, nulls, non-objects and long input', async () => {
    for (const bad of ['a = 1\na = 2', 'a = web', 'a = 0755', 'a = 9007199254740993']) await expect(convertToml(bad, 'json')).rejects.toThrow();
    await expect(convertToml('{"a":{"b":null}}', 'toml')).rejects.toThrow('$.a.b');
    await expect(convertToml('[1]', 'toml')).rejects.toThrow('top level');
    await expect(convertToml('#'.repeat(200_001), 'json')).rejects.toThrow('longer');
  });
});
