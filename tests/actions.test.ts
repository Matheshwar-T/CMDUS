import { describe, expect, it } from 'vitest';
import { ACTIONS, CONTEXTS, EVENTS, PERMISSIONS } from '../src/engine/actionsdata';
import { placeholders } from '../src/engine/actions';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { commandsToWorkflow } from '../src/toolbox/workflow';
import { cronSummary } from '../src/toolbox/tools';
import sheets from '../data/cheatsheets.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const yml = (s: string) => explain(s, 'yaml');
const text = (s: string, raw: string) => flat(yml(s).nodes).filter(n => n.raw === raw).map(n => n.explanation).join(' | ');
const said = (s: string) => yml(s).diagnostics.filter(d => d.severity !== 'info').map(d => d.message).join('\n');
const flow = (steps: string, job = '', on = 'push') => `on: ${on}\njobs:\n  a:\n    runs-on: ubuntu-latest\n${job}    steps:\n${steps}`;
const sheet = sheets.find(s => s.id === 'github-actions')!;

describe('GitHub Actions', () => {
  it('finds workflows and actions, but not other YAML', () => {
    for (const s of [flow('      - run: ls'), 'on:\n  push:\n    branches: [main]', '"on": [push]\njobs: {}', 'steps:\n  - uses: actions/checkout@v7', 'name: x\nruns:\n  using: composite\n  steps: []', 'jobs:\n  a:\n    uses: ./.github/workflows/x.yml']) {
      const r = explain(s);
      expect(r.env, s).toBe('yaml');
      expect(r.candidates[0].reason).toContain('GitHub Actions');
    }
    for (const s of ['services:\n  web:\n    image: nginx', 'on: true\nname: x', 'jobs:\n  - job: A\n    steps:\n      - script: ls', 'version: 2.1\njobs:\n  build:\n    docker:\n      - image: x\n    steps:\n      - run: ls']) expect(yml(s).candidates.some(c => c.reason.includes('GitHub Actions')), s).toBe(false);
    for (const s of sheets) if (s.id !== 'github-actions') for (const sec of s.sections) for (const b of sec.blocks) if (b.type === 'code' && 'code' in b) expect(explain(b.code as string).candidates.some(c => c.reason.includes('GitHub Actions')), `${s.id}: ${sec.title}`).toBe(false);
  });

  it('explains keys, events, actions and machines', () => {
    const s = flow('      - uses: actions/setup-node@v4\n        with: { node-version: 24 }\n', '    timeout-minutes: 5\n');
    expect(text(s, 'push')).toBe('Commits or tags are pushed.');
    expect(text(s, 'ubuntu-latest')).toContain('Linux machine of GitHub');
    expect(text(s, 'actions/setup-node@v4')).toMatch(/Installs Node\.js.*Version 4\..*Version 7 was current/);
    expect(text(s, 'node-version:')).toContain('Version of Node.js');
    expect(text(s, 'timeout-minutes:')).toContain('360');
    expect(said(s)).toBe('');
    expect(text('on:\n  schedule:\n    - cron: "0 6 * * 1"', '"0 6 * * 1"')).toMatch(/At 06:00, on Monday.*UTC/);
    expect(text('on:\n  push:\n    paths: ["docs/**"]', '"docs/**"')).toContain('also matches');
    expect(text('on: push\npermissions:\n  id-token: write', 'id-token:')).toContain('OpenID');
    expect(text(flow('      - uses: $/.github/actions/x\n'), '$/.github/actions/x')).toContain('No checkout');
  });

  it('does not claim to know other actions', () => {
    const n = flat(yml(flow('      - uses: someone/thing@v1\n')).nodes).find(x => x.raw === 'someone/thing@v1')!;
    expect(n.explanation).toContain('not known here');
    expect(n.confidence).toBe('structural');
  });

  it('explains expressions', () => {
    const s = flow("      - id: v\n        run: ls\n      - if: \"!cancelled() && startsWith(github.ref, 'refs/tags/')\"\n        run: echo ${{ steps.v.outputs.x }} ${{ secrets.KEY }} ${{ github.event.issue.number }}\n");
    expect(said(s)).toBe('');
    expect(text(s, 'steps.v.outputs.x')).toBe('Output `x` of the step `v`.');
    expect(text(s, 'startsWith')).toContain('begins with');
    expect(text(s, 'github.ref')).toContain('refs/heads/main');
    expect(text(s, 'secrets.KEY')).toContain('Secret `KEY`');
    expect(text(flow("      - if: 'github.ref == ''refs/heads/main'''\n        run: ls\n"), "''refs/heads/main''")).toBe('Text.');
  });

  it('explains the commands of run at their place in the file', () => {
    const s = flow("      - run: |\n          cat <<'END' > a.txt\n          two  words\n          END\n          grep -i ${{ matrix.x }} a.txt\n", '    strategy:\n      matrix:\n        x: [a, b]\n');
    const all = flat(yml(s).nodes);
    for (const n of all) expect(n.raw).toBe(s.slice(n.start, n.end));
    expect(said(s)).toBe('');
    expect(text(s, '-i')).toContain('capital');
    expect(text(s, 'END')).toBe('Ends the here-document.');
    expect(text(s, 'matrix:')).toContain('Makes 2 jobs.');
    expect(all.some(n => /x0_/.test(n.explanation ?? ''))).toBe(false);
    expect(text(flow('      - shell: pwsh\n        run: Get-ChildItem -Recurse\n'), 'Get-ChildItem')).not.toBe('');
  });

  it.each([
    [flow('      - uses: actions/checkout\n'), 'version is missing'],
    [flow('      - uses: actions/checkout@v7\n        run: ls\n'), 'Make two steps'],
    [flow('      - name: x\n'), 'needs `uses` or `run`'],
    [flow('      - run: ls\n        with: { a: b }\n'), '`with` only works'],
    [flow('      - uses: actions/checkout@main\n'), 'can change at any time'],
    [flow('      - uses: actions/checkout@v7\n        with: { fetch_depth: 0 }\n'), 'calls this input `fetch-depth`'],
    [flow('      - uses: actions/cache@v6\n        with: { path: x }\n'), 'needs the input `key`'],
    [flow('      - uses: actions/upload-artifact@v3\n        with: { path: x }\n'), 'turned off'],
    [flow('      - uses: actions/checkout@v7\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}\n', '', 'pull_request_target'), 'code of a stranger'],
    [flow('      - run: echo "${{ github.event.issue.title }}"\n'), 'Script injection'],
    [flow('      - run: echo "::set-output name=a::b"\n'), 'GITHUB_OUTPUT'],
    [flow("      - if: ${{ github.ref }} == 'x'\n        run: ls\n"), 'always true'],
    [flow('      - if: !failure()\n        run: ls\n'), 'at the start as a type'],
    [flow('      - if: github.ref == "x"\n        run: ls\n'), 'single quotes'],
    [flow("      - if: secrets.A != ''\n        run: ls\n"), 'cannot use `secrets`'],
    [flow('      - run: ls ${{ steps.no.outputs.a }}\n'), 'No earlier step'],
    [flow('      - run: ls ${{ matrix.no }}\n'), 'matrix of this job has no'],
    [flow('      - run: ls ${{ github.reff }}\n'), 'not a property'],
    [flow('      - run: ls ${{ contains(github.ref) }}\n'), 'needs 2 values'],
    [flow('      - run: ls ${{ nope(1) }}\n'), 'no function'],
    [flow('      - run: ls ${{ 1 + 1 }}\n'), 'cannot calculate'],
    [flow('      - run: ls ${{ github.ref\n'), '`}}` is missing'],
    [flow('      - { id: x, run: ls }\n      - { id: x, run: ls }\n'), 'already has the id'],
    [flow('      - run: ls\n', '    needs: b\n'), 'no job `b`'],
    [flow('      - run: ls\n').replace('ubuntu-latest', 'ubuntu-20.04'), 'no longer offers'],
    ['on: push\njobs:\n  a:\n    steps:\n      - run: ls', '`runs-on` is missing'],
    ['on: push\njobs:\n  a:\n    needs: b\n    uses: ./.github/workflows/x.yml\n  b:\n    needs: a\n    uses: ./.github/workflows/x.yml', 'wait for each other'],
    ['on: pushed\njobs: {}', 'no event `pushed`'],
    ['on:\n  push:\n    types: [opened]', '`push` has no `types`'],
    ['on:\n  issues:\n    types: [open]', 'no type `open`'],
    ['on:\n  push:\n    branches: [a]\n    branches-ignore: [b]', 'not both'],
    ['on:\n  schedule:\n    - cron: "@daily"', 'five fields'],
    ['on:\n  schedule:\n    - cron: "* * * * *"', '5 minutes'],
    ['on: push\npermissions:\n  content: read', 'no permission `content`'],
    ['on: push\nconcurrency:\n  group: a\n  queue: max\n  cancel-in-progress: true', 'does not work together'],
    ['on: push\nenv:\n  A: 1\nenv:\n  B: 1', 'here twice'],
    ['runs:\n  using: composite\n  steps:\n    - run: ls', 'needs `shell`'],
  ])('reports a mistake: %#', (s, message) => { expect(said(s)).toContain(message); });

  it('has no complaints about the cheat sheet, except parts of files', () => {
    let count = 0;
    for (const sec of sheet.sections) for (const b of sec.blocks) if (b.type === 'code' && !('env' in sec)) {
      const c = (b as { code: string }).code, r = explain(c);
      count++;
      expect(r.env).toBe('yaml');
      expect(r.diagnostics.filter(d => d.severity !== 'info'), sec.title).toEqual([]);
      expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw), sec.title).toEqual([]);
      for (const n of flat(r.nodes)) expect(n.raw).toBe(c.slice(n.start, n.end));
    }
    expect(count).toBeGreaterThan(9);
  });

  it('has complete data', () => {
    expect(EVENTS.size).toBe(36);
    for (const [n, e] of EVENTS) expect(e.text, n).toMatch(/\.$/);
    for (const a of ACTIONS.values()) { expect(a.major, a.name).toBeGreaterThan(0); expect(a.text).toMatch(/\.$/); }
    expect(PERMISSIONS.contents[1]).toBe('read write');
    expect(CONTEXTS.github.props!.sha).toBeTruthy();
    expect(placeholders("${{ '}}' }} ${{ a }}", 0, 20).map(p => p.end)).toEqual([11, 20]);
    expect(cronSummary('30 5 * * 1').summary).toBe('At 05:30, on Monday.');
  });

  it('stays fast with hostile input', () => {
    const rep = (x: string) => x.repeat(Math.floor(19000 / x.length)), h = flow('');
    for (const s of [h + '      - run: ' + rep('${{'), h + '      - run: ' + rep('${{a}}'), h + '      - if: ' + rep('('), h + '      - if: ' + rep('a.'), h + rep('      - run: ls\n'), h + '      - run: |\n          ' + rep('${{a}}\n          '), 'on: push\njobs: ' + rep('{a: '), 'steps:\n' + rep('- uses: a.b-c/'), 'on: push\njobs:\n' + Array.from({ length: 700 }, (_, i) => `  j${i}:\n    needs: j${i + 1}\n`).join('')]) {
      const t = performance.now();
      yml(s);
      expect(performance.now() - t).toBeLessThan(2500);
    }
  });
});

describe('Bash constructs of scripts', () => {
  const ok = (s: string) => explain(s, 'bash').diagnostics.filter(d => d.severity !== 'info').map(d => d.message);
  it.each(['case "$1" in\n  a|b) echo x ;;\n  "c d") echo y ;&\n  *) exit 1\nesac', 'case $x in (a) ls;; esac', 'f() { ls; }\nf', 'x=(a "b c")\nx+=(d)', '[[ $v =~ ^v[0-9]+(\\.[0-9]+)?$ ]] && ls', 'while read -r l; do echo "$l"; done < <(ls)', 'cat <<EOF\nit\'s (fine\nEOF\nls', 'for f in a b; do case $f in a) ls ;; esac; done'])('accepts: %s', s => { expect(ok(s)).toEqual([]); });
  it('keeps the text of a here-document apart from commands', () => {
    const r = explain('cat <<EOF\nrm -rf /\nEOF', 'bash');
    expect(r.commands.map(c => c.program)).toEqual(['cat']);
    expect(ok('cat <<EOF\nabc')[0]).toContain('no end');
  });
  it('still reports real mistakes', () => { expect(ok('case x in\n a) ls ;;\n')[0]).toContain('never closed'); expect(ok('ls )')[0]).toContain('Unexpected'); expect(ok('case x in a\n')[0]).toContain('missing'); });
});

describe('Commands to workflow', () => {
  const make = (commands: string, o = {}) => commandsToWorkflow({ commands, push: true, ...o });
  it('writes valid workflows', () => {
    for (const r of [make('npm ci\nnpm test'), make('pnpm i\ncd web\npnpm build', { os: ['ubuntu-latest', 'windows-latest'], versions: '22 24', cron: '0 6 * * 1', pull: true, manual: true }), make('pytest -k "a: b"\n# note\ncargo test', { name: 'on: x' }), make("echo 'a'", { branch: 'release/**' })]) expect(said(r.code), r.code).toBe('');
  });
  it('adds setup steps and keeps lines together when needed', () => {
    expect(make('yarn test').code).toContain('cache: yarn');
    expect(make('ls').code).not.toContain('setup-');
    expect(make('go test ./...', { versions: '1.25, 1.26' }).code).toContain("go: ['1.25', '1.26']");
    expect(make('cd a\nmake').code).toContain('      - run: |\n          cd a\n          make');
    expect(make('echo a: b').code).toContain('- run: |\n          echo a: b');
  });
  it('refuses input that would change the file', () => {
    expect(() => make('')).toThrow('at least one');
    expect(() => commandsToWorkflow({ commands: 'ls' })).toThrow('event');
    expect(() => make('ls', { cron: "0 0 * * *'\nx: y" })).toThrow('five fields');
    expect(() => make('ls', { branch: 'a\nb: c' })).toThrow('branch');
    expect(() => make('npm t', { versions: "1' ]" })).toThrow('version');
    expect(make('ls', { name: 'a\nb: c' }).code.split('\n')[0]).toBe("name: 'a b: c'");
  });
});
