import { describe, expect, it } from 'vitest';
import sheets from '../data/cheatsheets.json';
import { explain } from '../src/engine/explain';
import { ghSearch } from '../src/engine/gh';
import { jqFilter } from '../src/engine/jqfilter';
import type { SyntaxNode } from '../src/engine/types';
import { urlToGh } from '../src/toolbox/gh';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).filter(n => n.raw === raw).map(n => n.explanation).join('\n');
const problems = (s: string) => explain(s, 'bash').diagnostics.map(d => d.message).join('\n');
const commands = (u: string) => urlToGh(u).map(c => c.command);

describe('GitHub CLI', () => {
  it('knows every command of the cheat sheet', () => {
    const sheet = sheets.find(s => s.id === 'gh')!;
    let count = 0;
    for (const s of sheet.sections) for (const b of s.blocks as { type: string; code?: string; env?: string; rows?: string[][] }[]) {
      for (const c of b.type === 'code' ? b.code!.split('\n') : b.env ? b.rows!.map(r => r[0]) : []) {
        const r = explain(c, 'bash'), all = flat(r.nodes);
        expect(all.filter(n => n.confidence === 'unknown').map(n => n.raw), c).toEqual([]);
        expect(r.diagnostics.filter(d => d.severity !== 'info'), c).toEqual([]);
        for (const n of all) expect(n.raw).toBe(c.slice(n.start, n.end));
        count++;
      }
    }
    expect(count).toBeGreaterThan(100);
  });
  it('knows aliases, short options and words after --', () => {
    expect(text('gh co 12 -f', '-f')).toContain('Local commits');
    expect(text('gh pr new -f', '-f')).toContain('from the commits');
    expect(text('gh repo clone cli/cli -- --depth 1', '--depth')).toContain('git clone');
    expect(flat(explain('gh cs ssh -- ls -la', 'bash').nodes).some(n => n.kind === 'program' && n.raw === 'ls')).toBe(true);
    expect(text('gh pr -R a/b list', '-R')).toContain('OWNER/REPO');
  });
  it('explains JSON fields and finds wrong ones', () => {
    expect(text('gh pr list --json number,isDraft', 'isDraft')).toContain('draft');
    expect(problems('gh pr list --json number,Title')).toContain('Did you mean `title`');
    expect(problems('gh pr view --json')).toBe('');
    expect(problems('gh pr list --jq .x')).toContain('--json');
    expect(problems('gh api user --jq .login')).toBe('');
  });
  it('explains search terms', () => {
    const s = 'gh pr list --search "is:open -label:wip created:>2026-01-01 sort:updated-asc crash"';
    expect(text(s, 'is:open')).toContain('are open');
    expect(text(s, '-label:wip')).toContain('not `wip`');
    expect(text(s, 'created:>2026-01-01')).toContain('later than');
    expect(text(s, 'sort:updated-asc')).toContain('lowest first');
    expect(ghSearch('foo:bar').nodes[0].confidence).toBe('unknown');
  });
  it('explains paths and parameters of the API', () => {
    const s = 'gh api repos/{owner}/{repo}/issues/12/comments -F count=3 -f body=Hi';
    expect(text(s, '{owner}')).toContain('fills it in');
    expect(text(s, '12')).toContain('number');
    expect(text(s, '3')).toContain('JSON type');
    expect(problems(s)).toContain('POST');
    expect(problems('gh api -X GET search/issues -f q=x')).toBe('');
    expect(text("gh api graphql -f query='{ viewer { login } }'", 'query')).toContain('GraphQL');
  });
  it('finds mistakes that gh would report', () => {
    expect(problems('gh pr merge 1 --squash --rebase')).toContain('exclude each other');
    expect(problems('gh pr merge 1 -sd')).toBe('');
    expect(problems('gh repo create app')).toContain('--public');
    expect(problems('gh repo create')).toBe('');
    expect(problems('gh secret set KEY --body abc')).toContain('history');
  });
  it('marks risks, and says when a command is not known', () => {
    expect(explain('gh repo delete a/b --yes', 'bash').risks).toContain('data-loss');
    expect(explain('gh pr list', 'bash').risks).toEqual(['network']);
    const n = flat(explain('gh dash', 'bash').nodes)[1];
    expect(n.confidence).toBe('unknown');
    expect(n.explanation).toContain('extension');
  });
  it('leaves text alone that the shell changes', () => {
    expect(flat(explain('gh pr list --search "author:$ME is:open"', 'bash').nodes).some(n => n.raw === 'is:open')).toBe(false);
  });
});

describe('jq filters', () => {
  it('explains the parts', () => {
    const s = `jq -r '.items[0:2] | map(select(.a // "x")) | {name, n: length}' a.json`;
    expect(text(s, '.items')).toContain('`items`');
    expect(text(s, '[0:2]')).toContain('Part of the list');
    expect(text(s, 'select')).toContain('condition');
    expect(text(s, 'name')).toContain('same name');
    expect(text(s, 'length')).toContain('Number of');
  });
  it('finds open brackets and unknown functions', () => {
    expect(jqFilter('.a | select(.b').diagnostics[0].message).toContain('never closed');
    expect(jqFilter('.a)').diagnostics[0].message).toContain('no opening');
    expect(jqFilter('foo').nodes[0].confidence).toBe('unknown');
    expect(jqFilter('"a \\(.b | "c") d"').nodes).toHaveLength(1);
  });
  it('reads a file after -f, not a filter', () => {
    expect(flat(explain('jq -f x.jq data.json', 'bash').nodes).some(n => n.raw === '.json')).toBe(false);
  });
  it('stays fast and exact on hostile text', () => {
    for (const p of ['(', '"\\(', '.[', '{a:', '.a|', "is:'", '-a:"', '%', '[]=']) {
      const s = p.repeat(Math.floor(9000 / p.length)), t = performance.now();
      for (const n of [...flat(jqFilter(s).nodes), ...flat(ghSearch(s).nodes)]) expect(n.raw === s.slice(n.start, n.end)).toBe(true);
      expect(performance.now() - t, p).toBeLessThan(3000);
    }
  });
});

describe('GitHub URL to gh', () => {
  it.each([
    ['https://github.com/cli/cli', 'gh repo clone cli/cli'],
    ['git@github.com:a/b.git', 'gh repo clone a/b'],
    ['github.com/a/b/tree/dev', 'gh repo clone a/b -- --branch dev'],
    ['https://github.com/a/b/pull/12/files', 'gh pr diff 12 -R a/b'],
    ['https://github.com/a/b/issues/5#issuecomment-1', 'gh issue view 5 -R a/b --comments'],
    ['https://github.com/a/b/actions/runs/99/job/7', 'gh run view -R a/b --job 7 --log'],
    ['https://github.com/a/b/releases/download/v1/x.zip', 'gh release download v1 -R a/b --pattern x.zip'],
    ['https://github.com/a/b/blob/main/src/x.ts#L10', 'gh browse src/x.ts:10 --branch main -R a/b'],
    ['https://api.github.com/repos/a/b/issues?state=all&page=2', "gh api 'repos/a/b/issues?state=all&page=2'"],
    ['https://github.com/search?q=is%3Aopen+-label%3Abug&type=issues', 'gh search issues -- is:open -label:bug'],
    ['https://git.example.com/a/b/pull/3', 'gh pr view 3 -R git.example.com/a/b'],
  ])('%s', (u, c) => {
    expect(commands(u)).toContain(c);
    for (const x of commands(u)) expect(flat(explain(x, 'bash').nodes).filter(n => n.confidence === 'unknown').map(n => n.raw), x).toEqual([]);
  });
  it('puts dangerous text in quotes and refuses options', () => {
    expect(commands("https://github.com/a/b/issues?q=it%27s+$(id)")[0]).toBe(`gh issue list -R a/b --search 'it'\\''s $(id)'`);
    expect(() => urlToGh('https://github.com/a/b/releases/tag/--yes')).toThrow('option');
    expect(() => urlToGh('https://github.com/$(id)/b')).toThrow('valid');
    expect(() => urlToGh('https://example.com/a/b')).toThrow('GitHub');
    expect(urlToGh('  ')).toEqual([]);
  });
});
