import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { lookup } from '../src/knowledge/core';
import { convertPattern, translate } from '../src/toolbox/grep';
import sheets from '../data/cheatsheets.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).filter(n => n.raw === raw).map(n => n.explanation).join(' | ');
const said = (s: string, env: 'bash' | 'cmd' | 'powershell' = 'bash') => explain(s, env).diagnostics.map(d => d.message).join('\n');
const sheet = sheets.find(s => s.id === 'grep')!;

describe('grep', () => {
  it('knows the family', () => {
    for (const n of ['rgrep', 'zegrep', 'zfgrep', 'bzgrep', 'xzgrep', 'xzegrep', 'lzgrep', 'zipgrep', 'ugrep', 'ug', 'ngrep', 'pgrep', 'pkill', 'ggrep']) expect(lookup(n, 'bash'), n).toBeTruthy();
    expect(text("xzegrep 'a|b' f.xz", '|')).toMatch(/Or/);
    expect(text("git grep -E 'a|b'", '|')).toMatch(/Or/);
    expect(text("GREP_COLORS='mt=01;32' grep x f", "GREP_COLORS='mt=01;32'")).toMatch(/matching text/);
    expect(explain('pkill -9 node', 'bash').risks).toContain('data-loss');
  });

  it('explains the command of find -exec', () => {
    const s = "find . -name '*.c' -exec grep -l 'x' {} + -print";
    expect(text(s, '-l')).toMatch(/names of files/);
    expect(text(s, '+')).toMatch(/End of the command/);
    expect(text(s, '-print')).not.toBe('');
    expect(text('find . -exec rm {} \\;', '\\;')).toMatch(/once for each/);
    expect(said('find . -exec grep x {}')).toMatch(/needs an end/);
  });

  // What these commands do was tried with GNU grep.
  it('finds mistakes', () => {
    for (const [c, m] of [
      ['grep -E -P x f', /do not belong together/], ['grep -ov x f', /show nothing/], ['grep -oc x f', /counts lines/], ['grep -lv x f', /`-L`/], ['grep -ei foo f', /`-e` last/], ['grep "-foo" f', /as an option/],
      ["grep '*.txt' f", /form for file names/], ['grep -r foo *.py', /--include='\*\.py'/], ['grep foo src/', /needs `-r`/], ["grep -r --include='*.{js,ts}' foo .", /--include='\*\.js'` `--include='\*\.ts'/],
      ['grep -r --exclude-dir=src/build foo .', /--exclude-dir=build/], ['ps aux | grep nginx', /\[n\]ginx/], ['grep foo', /waits for text/],
    ] as const) expect(said(c), c).toMatch(m);
    for (const c of ['grep x f', 'grep -- "-foo" f', 'grep -e "-foo" f', 'grep -rn x src', 'cat f | grep x', 'grep x < f', "ps aux | grep '[n]ginx'", 'find . | xargs grep x', 'while read l; do grep x; done', "grep -r --exclude-dir=node_modules --include='*.ts' x .", 'grep -r --include=*.{js,ts} x .', 'grep -c x f', 'grep -E x f']) expect(said(c), c).toBe('');
    expect(said('grep x f', 'powershell')).toMatch(/Select-String/);
    expect(said('findstr "two words" a.txt', 'cmd')).toMatch(/\/c:"two words"/);
    expect(said('findstr /c:"two words" a.txt', 'cmd')).toBe('');
  });
});

describe('grep translator', () => {
  const to = (c: string, name: string) => translate(c).find(t => t.name === name)!;

  // Compared with GNU grep on about 900 random patterns; these are the special cases.
  it('rewrites patterns', () => {
    const net = (p: string, f: 'bre' | 'ere' = 'bre') => convertPattern(p, f, 'net').text;
    for (const [p, out] of [['a+b', 'a\\+b'], ['a\\+b', 'a+b'], ['\\(a\\|b\\)', '(a|b)'], ['(a)', '\\(a\\)'], ['*a', '\\*a'], ['a^b$c', 'a\\^b\\$c'], ['[]a]', '[\\]a]'], ['[a\\]', '[a\\\\]'], ['[[:digit:]_]', '[0-9_]'], ['a\\{,2\\}', 'a{0,2}'], ['\\d', 'd']]) expect(net(p), p).toBe(out);
    expect(net('a{', 'ere')).toBe('a\\{');
    expect(convertPattern('\\<a', 'bre', 'rust').text).toBe('\\b{start}a');
    for (const p of ['[a', 'a\\', '\\<\\{2\\}', '[[:nope:]]']) expect(() => net(p), p).toThrow();
  });

  it('writes commands for other programs', () => {
    const c = "grep -rn --include='*.ts' --exclude-dir=node_modules 'TO\\|DO' .";
    expect(to(c, 'ripgrep').code).toBe("rg -n -g '*.ts' -g '!node_modules/' 'TO|DO' .");
    expect(to(c, 'Git').code).toBe("git grep -n 'TO\\|DO' -- '*.ts' ':(exclude,glob)**/node_modules/**'");
    expect(to(c, 'PowerShell').code).toBe("Get-ChildItem -Path . -Recurse -File -Include '*.ts' | Where-Object FullName -NotMatch '[\\\\/]node_modules[\\\\/]' | Select-String -Pattern 'TO|DO' -CaseSensitive");
    expect(to(c, 'findstr').code).toBeUndefined();
    expect(to("egrep '(a)\\1' f", 'ripgrep').code).toBe("rg -P '(a)\\1' f");
    expect(to("grep \"it's\" f", 'PowerShell').code).toBe("Select-String -Pattern 'it''s' -Path f -CaseSensitive");
    expect(to('grep -in "a b" src/x.txt', 'findstr').code).toBe('findstr /i /n /l /c:"a b" src\\x.txt');
  });

  it('refuses what it cannot read, and unsafe text for CMD', () => {
    for (const c of ['', 'ls', 'grep', 'grep x f | sh', 'grep $x f', 'grep $(id) f', 'grep x > f', 'grep -K x f', 'grep -A x y f', 'grep -e']) expect(() => translate(c), c).toThrow();
    for (const p of ['"&calc"', '%PATH%', 'a\\']) expect(to(`grep -F '${p}' f`, 'findstr').code, p).toBeUndefined();
    expect(to("grep x 'a\" & calc'", 'findstr').code).toBeUndefined();
  });

  it('writes commands that CMDUS can explain', () => {
    for (const c of ["grep -rn 'a.*b' src", "grep -iw -C 2 'x' a.txt", 'grep -F -c x a.txt']) for (const t of translate(c)) if (t.code) expect(explain(t.code, t.env).diagnostics.filter(d => d.severity === 'error'), t.code).toEqual([]);
  });
});

it('explains the grep cheat sheet without errors', () => {
  let count = 0;
  for (const s of sheet.sections as { env?: 'cmd' | 'powershell'; blocks: { type: string; code?: string; rows?: string[][] }[] }[]) for (const b of s.blocks) for (const c of b.code?.split('\n') ?? (b.rows ?? []).map(r => r[0])) {
    expect(explain(c, s.env ?? 'bash').diagnostics.filter(d => d.severity !== 'info').map(d => d.message), c).toEqual([]);
    count++;
  }
  expect(count).toBeGreaterThan(65);
});

it('stays fast with hostile input', () => {
  const rep = (x: string, n = 15000) => x.repeat(Math.floor(n / x.length)), t = performance.now();
  for (const c of [`grep ${rep('-a ')}`, `grep x ${rep('a/ ')}`, `grep ${rep("--include='{a,b}' ")}`, `find . ${rep('-exec a ')}`, `${rep('ps |')}grep x`, rep('grep x|')]) explain(c, 'bash');
  for (const p of ['a*', '\\(', '[', 'a\\{1\\}', '*']) try { convertPattern(rep(p, 5000), 'bre', 'net'); } catch { /* An error is fine here. */ }
  expect(performance.now() - t).toBeLessThan(5000);
}, 20000);
