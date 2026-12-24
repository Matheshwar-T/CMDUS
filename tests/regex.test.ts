import { describe, expect, it } from 'vitest';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import { looksLikeRegex } from '../src/engine/regex';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { CODE_LANGS, EXAMPLES, regexCode } from '../src/toolbox/regex';
import { explainRegex } from '../src/toolbox/tools';

const all = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...all(n.children)]);
const run = (src: string, env: Environment = 'regex') => {
  const e = explain(src, env), nodes = all(e.nodes);
  for (const n of nodes) expect(n.raw).toBe(src.slice(n.start, n.end));
  return { ...e, nodes, text: (raw: string) => nodes.filter(n => n.raw === raw).at(-1)?.explanation ?? '', messages: e.diagnostics.map(d => d.message).join('\n') };
};

describe('explains patterns', () => {
  it.each([
    ['^a', '^', 'Start'], ['a$', '$', 'End'], ['\\d{2}', '\\d{2}', 'exactly 2 times'], ['a{2,}', 'a{2,}', '2'], ['a+?', 'a+?', 'as few as possible'],
    ['(ab)', '(ab)', 'Group 1'], ['(?:ab)', '(?:ab)', 'remembers nothing'], ['(?<y>a)', '(?<y>a)', 'name `y`'], ['(?P<y>a)', '(?P<y>a)', 'name `y`'], ['(a)\\1', '\\1', 'group `1`'],
    ['(?=a)', '(?=a)', 'Look ahead'], ['(?<!a)', '(?<!a)', 'must not stand'], ['[^ab]', '[^ab]', 'not one of'], ['[[:alpha:]_]', '[:alpha:]', 'Letters'], ['a|b', '|', 'Or'], ['\\bcat', '\\b', 'Border of a word'],
    ['\\x41', '\\x41', '`A`'], ['\\p{Lu}', '\\p{Lu}', 'capital letter'], ['/a/gi', 'gi', 'ignore capital'], ['(?i)a', '(?i)', 'ignore capital'],
  ])('%s', (src, raw, words) => { const r = run(src); expect(r.text(raw)).toContain(words); expect(r.diagnostics).toEqual([]); });

  it.each([
    ['(a', 'never closed'], ['[a', 'never closed'], ['a)', 'closes nothing'], ['[z-a]', 'wrong way round'], ['[A-z]', 'Write `A-Za-z`'], ['(a)\\2', 'no group `2`'], ['\\k<x>', 'no group `x`'],
    ['(a+)+$', 'extremely long'], ['^foo|bar$', 'only to the first'], ['[foo|bar]', 'single character'], ['a@example.com', 'real dot'],
  ])('finds the mistake in %s', (src, words) => { expect(run(src).messages).toContain(words); });

  it.each(EXAMPLES.map(e => [e.name, e] as const))('example: %s', (_, e) => {
    expect(new RegExp(e.pattern, e.flags).test(e.text)).toBe(true);
    const r = explainRegex(e.pattern, e.flags);
    expect(r.rows.every(x => x.text)).toBe(true);
    expect(r.problems.filter(p => p.severity === 'error')).toEqual([]);
  });
});

describe('patterns in commands', () => {
  it.each([
    ["grep -E '^a+$' f", 'a+', 'once or more'], ["grep 'a\\+' f", 'a\\+', 'once or more'], ["grep -oP '(?<=x)\\d' f", '\\d', 'digit'], ["rg -n '\\w+' src", '\\w+', 'letter'],
    ["sed -E 's/(a)/[\\1]/g' f", 'g', 'All matches'], ["sed '/^#/d' f", '/^#/d', 'deletes the line'], ["fd '\\.py$'", '$', 'End'], ['grep -5 a f', '-5', '5 lines around'], ["sed -i.bak 's/a/b/' f", '.bak', 'ending'],
  ])('%s', (src, raw, words) => { const r = run(src, 'bash'); expect(r.text(raw)).toContain(words); expect(r.diagnostics).toEqual([]); });
  it.each([
    ["grep 'a|b' f", '`-E`'], ["grep -E '\\d' f", '`[0-9]`'], ["sed 's/(a)/\\1/' f", 'no group 1'], ["rg '(?=a)' src", '`-P`'],
  ])('finds the mistake in %s', (src, words) => { expect(run(src, 'bash').messages).toContain(words); });
  it('leaves texts alone that are no pattern or that the shell changes', () => {
    for (const s of ["grep -F 'a.*(b' f", "fgrep 'a.*(b' f", 'grep "a$b(" f', 'sed "s/a/$b/" f']) { const r = run(s, 'bash'); expect(r.diagnostics).toEqual([]); expect(r.nodes.some(n => n.kind === 'clause')).toBe(false); }
  });
  it('knows that the first argument is a file after -e', () => {
    expect(run("grep -e 'a' x.txt", 'bash').nodes.find(n => n.raw === 'x.txt')?.kind).toBe('path');
  });
  it('explains Select-String', () => { expect(run("Select-String -Path a.log -Pattern '^\\d+'", 'powershell').text('\\d+')).toContain('digit'); });
});

describe('recognizes patterns', () => {
  it.each(['^\\d{3}-\\d{4}$', '/^a+$/gi', '(?i)colou?r', '[\\w.+-]+@[\\w-]+', '"([^"\\\\]|\\\\.)*"', '(a+)+$'])('%s', s => { expect(detect(s)[0].env).toBe('regex'); });
  it.each(['ls *.txt', '[type="email"]', '[1, 2, 3]', 'C:\\dir\\s', '/usr/bin/env', 'a = b * c;', '[section]', 'rm -rf [a-z]*', '# title', 'SELECT * FROM a'])('is not one: %s', s => { expect(looksLikeRegex(s)).toBe(false); });
});

describe('code from a pattern', () => {
  it('writes every language', () => { for (const l of CODE_LANGS) for (const e of EXAMPLES) expect(regexCode(e.pattern, e.flags, l).code).not.toContain('undefined'); });
  it('keeps the meaning', () => {
    expect(regexCode('a/b', 'i', 'JavaScript').code).toContain('/a\\/b/ig');
    expect(regexCode('(?<y>\\d)\\k<y>', 'im', 'Python').code).toContain('r"(?P<y>\\d)(?P=y)", re.IGNORECASE | re.MULTILINE');
    expect(regexCode('(?<!a)"\\d', '', 'Python').code).toContain('"(?<!a)\\"\\\\d"');
    expect(regexCode('\\d"', '', 'Java').code).toContain('"\\\\d\\""');
    expect(regexCode('\\d"', '', 'C#').code).toContain('@"\\d"""');
    expect(regexCode("it's", '', 'grep').code).toContain("'it'\\''s'");
    expect(regexCode('(?=a)', '', 'Go').notes.join()).toContain('look-around');
    expect(regexCode("a'\\d", 's', 'PHP').code).toContain("'/a\\'\\\\d/s'");
  });
});

it('stays fast on hostile input', () => {
  for (const s of ['(', '[', '(a+)+', '(?<a>', '\\1', 'a{2,', '[[:', '|', '(?x) #']) for (const env of ['regex', 'bash'] as Environment[]) {
    const src = env === 'bash' ? `grep -P '${s.repeat(3000)}' f` : s.repeat(20000 / s.length | 0), t = performance.now();
    explain(src, env);
    expect(performance.now() - t).toBeLessThan(2000);
  }
});
