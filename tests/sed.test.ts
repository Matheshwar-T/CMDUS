import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import { sed } from '../src/engine/sed';
import type { SyntaxNode } from '../src/engine/types';
import { FIELDS, TASKS, sedCommands, type Edit, type Task } from '../src/toolbox/sed';
import sheets from '../data/cheatsheets.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const said = (s: string) => explain(s, 'bash').diagnostics.map(d => d.message).join('\n');

describe('sed scripts', () => {
  it('finds what GNU sed 4.9 refuses', () => {
    for (const [s, m] of [
      ['k', /no command `k`/], ['5,p', /second address is missing/], [',5p', /before the comma/], ['1{p', /closing `}`/], ['}', /closes nothing/], ['p;p x', /must follow/], ['1{p}p', /must follow/], ['1', /command must follow/], ['y/abc/de/', /3 and 2/],
      ['b end', /no label `end`/], ['s/a/b', /three times/], ['s/a/\\1/', /no group 1/i], ['/a', /no closing `\/`/], ['a', /text is missing/], ['0p', /no line 0/], ['0,3p', /no line 0/], ['s/a/b/gg', /only once/], ['s/a/b/0', /from 1/], ['1!!d', /One `!`/],
      [':', /name of the label/], ['1:a', /cannot have an address/], ['1,2q', /only one address/], ['r', /file name/], ['s/a/b/w', /file name/], ['s', /two parts/], ['+1p', /second address/], ['s/usr/local/bin/', /another sign/],
    ] as const) { const r = explain(`sed '${s}' f`, 'bash'); expect(r.diagnostics.some(d => d.severity === 'error' && m.test(d.message)), s).toBe(true); }
  });

  it('accepts what GNU sed 4.9 accepts', () => {
    for (const s of ['s/o/X/;', '1~2d', '0~3d', '0,/x/d', '2,/x/d', '=;=', 'q5', '1i\\', '1i\\  hi', '1ihi', '1aX;p', '$!N;s/\\n/ /', 'y/a\\/b/123/', 'y/one/\\n12/', ':a;N;$!ba;s/\\n/,/g', 's/one/\\U&\\E-\\u&/', 'l 3', '1 , 2d', '$!{h;d};x;G', 'v 4.2', '/one/Id', 's,a\\,b,X,', 's/a/b/ g', '1{h;d}']) expect(explain(`sed '${s}' f`, 'bash').diagnostics.filter(d => d.severity === 'error'), s).toEqual([]);
    expect(said(`sed -e '1{' -e 's/a/b/' -e '}' -e 'b x' -e ':x' f`)).toBe('');
  });

  it('keeps the exact text of every part', () => {
    for (const s of ['1{p;s/a/b/', '#n\n/a/{=;p}', 's/a/b/w out.txt', '1e date', '5,p', '1!{/x/{s/a/b/g}}']) for (const n of flat(sed(s, 'bre')!.nodes)) expect(n.raw, s).toBe(s.slice(n.start, n.end));
  });
});

describe('sed commands', () => {
  it('finds mistakes', () => {
    for (const [c, m] of [
      ["sed -ie 's/a/b/' f", /`-e -i`/], ["sed -iE 's/a/b/' f", /`-E -i`/], ["sed -i 's/a/b/'", /no file/], ["sed -ni 's/a/b/' f", /empties the file/], ["sed -n 's/a/b/' f", /no output/], ['sed p f', /appear twice/], ["sed 's/\\n/ /' f", /one line at a time/],
      ["sed 's/$HOME/x/' f", /single quotes/], ["sed 's/a/b/' f > f", /empties `f`/], ["sed 's/[0-9]+/x/' f", /`-E`/], ["sed 's/a{2}/x/' f", /`-E`/], ["sed -E 's/<.*?>//' f", /shortest match/], ["sed -i '' 's/a/b/' f", /Only macOS/], ["sed -i .bak 's/a/b/' f", /`-i\.bak`/],
      ["sed 's/a/echo/e' f", /shell command/], ["sed '3,1d' f", /only line 3/],
    ] as const) expect(said(c), c).toMatch(m);
    for (const c of ["sed 's/a/b/' f", "sed -i.bak 's/a/b/' f", "sed -i -e 's/a/b/' f", "sed -n 's/a/b/p' f", "sed -n '/a/{=;p}' f", "sed -z 's/\\n/,/g' f", "xargs sed -i 's/a/b/'", "find . -exec sed -i 's/a/b/' {} +", "sed 's/a/b/' f > g", 'sed "s/a/$b/" f', 'sed -f s.sed f', "sed -E 's/a{2}+/x/' f", "sed 's/a\\.+/x/' f", 'sed --version']) expect(said(c), c).toBe('');
    expect(said("sed 's/\\d/x/' f")).not.toContain('grep');
  });

  it('knows the script behind the ending of macOS', () => {
    const r = explain("sed -i '' 's/a/b/' f", 'bash');
    expect(r.nodes.find(n => n.raw === "'s/a/b/'")?.role).toBe('script');
    expect(r.nodes.find(n => n.raw === 'f')?.role).toBe('file');
  });

  it('shows what a script can change', () => {
    expect(explain("sed '1e date' f", 'bash').risks).toEqual(['system-modification']);
    expect(explain("sed 's/a/b/w g' f", 'bash').risks).toEqual(['file-modification']);
    expect(explain("sed 's/a/b/' f", 'bash').risks).toEqual(['read-only']);
  });
});

describe('toolbox', () => {
  const make = (o: Partial<Edit>) => sedCommands({ task: 'replace', find: 'a', text: 'b', from: '2', to: '4', file: 'f.txt', save: false, ...o }).map(x => x.code);
  it('writes commands. Their results were compared with real files', () => {
    expect(make({ find: 'a.b/*', text: 'x&\\$1' })).toEqual(["sed 's|a\\.b/\\*|x\\&\\\\$1|g' f.txt", "sed 's|a\\.b/\\*|x\\&\\\\$1|g' f.txt", "perl -pe 's/a\\.b\\/\\*/x&\\\\\\$1/g' f.txt", "@(Get-Content 'f.txt') -creplace 'a\\.b/\\*', 'x&\\$$1'"]);
    expect(make({ task: 'keep', to: '$', save: true })).toEqual(["sed -i -n '2,$p' f.txt", "sed -i '' -n '2,$p' f.txt", "perl -i -ne 'print if $. >= 2' f.txt", "(Get-Content 'f.txt') | Where-Object { $_.ReadCount -ge 2 } | Set-Content 'f.txt'"]);
    expect(make({ task: 'before', text: "it's" }).slice(0, 2)).toEqual(["sed '2i\\it'\\''s' f.txt", "sed '2i\\\nit'\\''s' f.txt"]);
  });
  it('writes commands that CMDUS can explain without hints', () => {
    for (const task of Object.keys(TASKS) as Task[]) for (const find of ['a', 'a|b/c#d,e', '[x]+ $y']) for (const save of [false, true]) make({ task, find, save }).forEach((c, i) => { if (i !== 1) expect(explain(c, i === 3 ? 'powershell' : 'bash').diagnostics.map(d => d.message), c).toEqual([]); });
    expect(Object.keys(FIELDS)).toEqual(Object.keys(TASKS));
  });
  it('refuses values that cannot work', () => {
    for (const o of [{ find: '' }, { file: ' ' }, { text: 'a\nb' }, { task: 'keep', from: '0' }, { task: 'keep', from: '1;d' }, { task: 'cut', from: '5', to: '2' }, { task: 'cut', to: 'x' }, { task: 'after', text: '' }] as Partial<Edit>[]) expect(() => make(o), JSON.stringify(o)).toThrow();
    expect(make({ file: '-n' })[0]).toMatch(/ \.\/-n$/);
    expect(make({ file: 'a;rm b' })[0]).toMatch(/'a;rm b'$/);
    expect(make({ text: '’; x' })[3]).toContain("'’’; x'");
  });
});

it('has a cheat sheet without errors', () => {
  let n = 0;
  for (const s of sheets.find(x => x.id === 'sed')!.sections as { env?: 'powershell'; blocks: { code?: string }[] }[]) for (const b of s.blocks) for (const c of b.code?.split('\n') ?? []) { expect(explain(c, s.env ?? 'bash').diagnostics.map(d => d.message), c).toEqual([]); n++; }
  expect(n).toBeGreaterThan(60);
});

it('stays fast with hostile input', () => {
  const rep = (x: string) => x.repeat(Math.floor(15000 / x.length)), t = performance.now();
  for (const s of [rep('{'), rep('1{'), rep('s/a/b/;'), rep('['), rep('p;'), 's/' + rep('\\\\'), 's/' + rep('[a') + '/b/', 's/' + rep('a.*') + '/b/', rep('b x;'), 'y/' + rep('\\') + '/', rep('/'), 's/a/' + rep('&') + '/', rep('1,')]) explain(`sed '${s}' f`, 'bash');
  expect(performance.now() - t).toBeLessThan(5000);
}, 20000);
