import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import { check, readRules } from '../src/engine/gitignore';
import type { SyntaxNode } from '../src/engine/types';
import { lookup } from '../src/knowledge/core';
import sheets from '../data/cheatsheets.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string, env: 'bash' | 'git' = 'bash') => flat(explain(s, env).nodes).filter(n => n.raw === raw).map(n => n.explanation).join(' | ');
const said = (s: string, env: 'bash' | 'cmd' | 'powershell' | 'git' = 'bash') => explain(s, env).diagnostics.map(d => d.message).join('\n');
const sheet = sheets.find(s => s.id === 'git')!;

describe('Git commands', () => {
  it('shares options between subcommands and knows --no- forms', () => {
    const git = lookup('git', 'bash')!;
    for (const c of ['log', 'show', 'diff']) expect(git.subcommands![c].options!.some(o => o.flags.includes('--name-only')), c).toBe(true);
    for (const [c, s] of Object.entries(git.subcommands!)) { const f = (s.options ?? []).flatMap(o => o.flags); expect(new Set(f).size, c).toBe(f.length); }
    expect(text('git merge --no-stat x', '--no-stat')).toMatch(/Turns off `--stat`/);
    expect(flat(explain('git merge --no-nonsense x', 'bash').nodes).find(n => n.raw === '--no-nonsense')!.confidence).toBe('unknown');
    expect(text('git log -5', '-5')).toMatch(/at most this many/);
  });

  it('explains revisions, ranges and refspecs', () => {
    expect(text('git show HEAD~2', 'HEAD~2')).toMatch(/2 steps before/);
    expect(text('git show HEAD^2', '^2')).toMatch(/second parent of a merge/);
    expect(text('git log main..dev', 'main..dev')).toMatch(/`dev` has and `main` does not/);
    expect(text('git diff main...dev', 'main...dev')).toMatch(/since it split/);
    expect(text('git show v1:src/a.ts', 'src/a.ts')).toMatch(/top of the repository/);
    expect(text('git show "stash@{2}"', '"stash@{2}"')).toMatch(/number 2/);
    expect(text('git push origin a:b', 'a:b')).toMatch(/Sends `a` to `b`/);
    expect(text('git push origin :b', ':b')).toMatch(/Deletes `b`/);
    expect(explain('git push origin +a:b', 'bash').risks).toContain('data-loss');
    expect(text("git diff -- ':!dist'", "':!dist'")).toMatch(/Leaves out `dist`/);
  });

  it('explains formats and settings', () => {
    expect(text("git log --format='%h %xx'", '%h')).toMatch(/Short ID/);
    expect(text("git branch --format='%(refname:short)'", '%(refname:short)')).toMatch(/Name of the reference/);
    expect(text('git config set pull.rebase true', 'pull.rebase')).toMatch(/on top when you pull/);
    expect(said('git -c http.sslVerify=false fetch')).toMatch(/sslCAInfo/);
  });

  it('finds mistakes', () => {
    for (const [c, m] of [['git comit -m x', /git commit/], ['git add', /Nothing is staged/], ['git commit -am x a.txt', /do not work together/], ['git reset --hard a.txt', /git restore/], ['git switch origin/dev', /git switch dev/], ['git clean -d', /-n/], ['git push --force', /--force-with-lease/], ['git config user.email ann', /not an email/]] as const) expect(said(c), c).toMatch(m);
    for (const c of ['git add .', 'git commit -m x a.txt', 'git reset --hard HEAD~1', 'git switch dev', 'git clean -n', 'git push', 'git lfs track x']) expect(said(c).replace(/^Unknown.*$/gm, ''), c).toBe('');
    expect(said('git show HEAD^', 'cmd')).toMatch(/HEAD~1/);
    expect(said('git stash pop stash@{0}', 'powershell')).toMatch(/'stash@\{0\}'/);
    expect(explain('git clean -n', 'bash').risks).not.toContain('data-loss');
  });
});

describe('Git files', () => {
  it('finds them, but not similar texts', () => {
    for (const s of ['node_modules/\n*.log', '[user]\n\tname = Ann', '[remote "origin"]\n\turl = x', '* text=auto\n*.png binary']) expect(explain(s).env, s).toBe('git');
    for (const s of ['[package]\nname = "x"', '[Unit]\nDescription=x', 'ls\npwd', 'git status\ngit diff', '/usr/bin/env', '[tool.black]\nline-length = 88']) expect(explain(s).env, s).not.toBe('git');
  });

  it('explains patterns and their mistakes', () => {
    expect(text('/dist/', '/dist/', 'git')).toMatch(/directory `dist`, only next to this file/);
    expect(text('*.log', '*.log', 'git')).toMatch(/in all directories/);
    expect(said('dist/\n!dist/keep.txt', 'git')).toMatch(/no effect/);
    expect(said('dist/*\n!dist/keep.txt', 'git')).toBe('');
    expect(said('./dist', 'git')).toMatch(/never matches/);
    expect(said('*.log # logs', 'git')).toMatch(/line of its own/);
    expect(said('!*.a text', 'git')).toMatch(/not allowed/);
  });

  it('explains commands of an alias in place', () => {
    const s = '[alias]\n\tlg = log --oneline\n\tun = !git reset --hard HEAD~1\n[credential]\n\thelper = store';
    expect(text(s, '--oneline', 'git')).toMatch(/One line/);
    expect(text(s, '--hard', 'git')).toMatch(/lost/);
    expect(said(s, 'git')).toMatch(/plain text/);
    for (const n of flat(explain(s, 'git').nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });

  // The answers come from `git check-ignore` of Git 2.56.
  it('matches paths like Git', () => {
    const cases: [string, string, boolean][] = [
      ['a/b', 'x/a/b', false], ['b', 'x/b/c', true], ['/b', 'x/b', false], ['b/', 'b', false], ['b/', 'b/', true], ['**/b', 'x/y/b', true], ['a/**/b', 'a/b', true], ['a/**/b', 'a/x/y/b', true], ['a/**', 'a/', false], ['a/**', 'a/x', true],
      ['*.log', 'x/a.log', true], ['a*b', 'a/b', false], ['[!a]', 'b', true], ['[a-c]b', 'bb', true], ['[a', '[a', false], ['\\!x', '!x', true], ['*.a\n!k.a', 'k.a', false], ['d/\n!d/k', 'd/k', true], ['d/*\n!d/k', 'd/k', false], ['a ', 'a', true], ['a\\ ', 'a ', true], ['[[:digit:]]', '7', true],
    ];
    for (const [rules, path, ignored] of cases) expect(check(readRules(rules), path).ignored, `${rules} ${path}`).toBe(ignored);
  });
});

it('explains every item of the Git cheat sheet without warnings of its own', () => {
  let count = 0;
  for (const s of sheet.sections as { title: string; env?: 'git'; blocks: { type: string; code?: string; rows?: string[][] }[] }[]) for (const b of s.blocks) {
    const items = b.code ? (s.env ? [b.code] : b.code.split('\n')) : (b.rows ?? []).map(r => r[0]);
    for (const c of items) {
      const r = explain(c, s.env ?? 'bash');
      expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw), c).toEqual([]);
      expect(r.diagnostics, c).toEqual([]);
      expect(explain(c).env, c).toBe(s.env ?? 'bash');
      count++;
    }
  }
  expect(count).toBeGreaterThan(90);
});

it('stays fast with hostile input', () => {
  const rep = (x: string) => x.repeat(Math.floor(15000 / x.length));
  const t = performance.now();
  expect(check(readRules(rep('*a') + 'b'), 'a'.repeat(900)).ignored).toBe(false);
  for (const s of [rep('*a') + '\n' + 'a'.repeat(900), rep('**/'), rep('['), rep('[user]\na = b\n'), '[a]\nb = ' + rep('\\\n'), '[a]\nb = ' + rep('"'), rep('*.a text\n')]) explain(s, 'git');
  for (const s of [rep('a~'), rep('^{'), rep('@{'), rep('..'), `--format='${rep('%(')}'`]) explain(`git log ${s}`, 'bash');
  expect(performance.now() - t).toBeLessThan(4000);
});
