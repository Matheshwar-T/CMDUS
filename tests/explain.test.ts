import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { Explanation, SyntaxNode } from '../src/engine/types';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const all = (r: Explanation) => flat(r.nodes);
const find = (r: Explanation, raw: string) => all(r).find(n => n.raw === raw);

/** Every node must point at exactly the text it claims to explain. */
function rangesExact(r: Explanation) {
  for (const n of all(r)) {
    expect(n.start).toBeGreaterThanOrEqual(0);
    expect(n.end).toBeLessThanOrEqual(r.source.length);
    expect(r.source.slice(n.start, n.end)).toBe(n.raw);
  }
}

const ACCEPTANCE: [string, string?][] = [
  ['cd /home/user/Documents'], ['cd ..'], ['cd ~'], ['cd <file location>'], ['ls -lah'], ['grep -rn "TODO" src'],
  ['cat log.txt | grep error | wc -l'], ['git commit -m "fix bug"'], ['git log --oneline --graph'],
  ['docker run -it --rm ubuntu bash'], ['tar -czf archive.tar.gz folder/'], ['find . -name "*.js" -type f'],
  ['chmod 644 file.txt'], ['ssh -p 2222 user@example.com'], ['curl -I https://example.com'], ['python -m venv .venv'],
  ['kubectl get pods -n kube-system'], ['adb devices -l'], ['cd /d D:\\Projects', 'cmd'], ['ipconfig /all', 'cmd'],
  ['dir /a /b', 'cmd'], ['Get-ChildItem -Recurse -Filter *.log', 'powershell'],
  ['Get-Process | Where-Object { $_.CPU -gt 100 }', 'powershell'], ['SELECT name FROM users WHERE id = 1;', 'sql'],
  ['mycustomtool --frobnicate x'], ['echo "unclosed'], ['cd My\\ Documents'], ['sudo rm -rf /'],
  ['echo $(date +%Y-$(whoami))'], ['for f in *.txt; do echo "$f"; done'], ['diff <(sort a) <(sort b)'],
];

describe('acceptance inputs', () => {
  it.each(ACCEPTANCE)('%s maps every node to its exact source range', (src, env) => {
    const r = explain(src);
    if (env) expect(r.env).toBe(env);
    expect(r.nodes.length).toBeGreaterThan(0);
    rangesExact(r);
  });
});

describe('semantics', () => {
  it('detects bash for unix cd', () => expect(explain('cd /home/user/Documents').env).toBe('bash'));
  it('expands combined short flags', () => {
    const r = explain('ls -lah');
    const opt = find(r, '-lah')!;
    expect(opt.children.map(c => c.raw)).toEqual(['l', 'a', 'h']);
    expect(opt.confidence).toBe('verified');
  });
  it('keeps attached values intact', () => {
    const n = find(explain('head -n5 f'), '-n5')!;
    expect(n.kind).toBe('option');
  });
  it('resolves git subcommands', () => {
    expect(find(explain('git commit -m "fix bug"'), 'commit')!.kind).toBe('subcommand');
  });
  it('explains nested command after docker image', () => {
    const r = explain('docker run -it --rm ubuntu bash');
    expect(r.commands.map(c => c.program)).toContain('bash');
  });
  it('explains octal modes', () => {
    expect(find(explain('chmod 644 file.txt'), '644')!.explanation).toMatch(/read/i);
  });
  it('never invents meaning for unknown programs', () => {
    const r = explain('mycustomtool --frobnicate x');
    expect(r.commands[0].known).toBe(false);
    for (const n of all(r)) expect(['unknown', 'inferred', 'structural']).toContain(n.confidence);
    expect(r.risks).toContain('unknown');
  });
  it('flags unknown options on known programs', () => {
    expect(find(explain('ls --definitely-not-real'), '--definitely-not-real')!.confidence).toBe('unknown');
  });
  it('warns about rm -rf /', () => {
    const r = explain('sudo rm -rf /');
    expect(r.risks).toEqual(expect.arrayContaining(['data-loss', 'elevated']));
    expect(r.diagnostics.some(d => d.severity !== 'info')).toBe(true);
  });
  it('reports unclosed quotes', () => {
    expect(explain('echo "unclosed').diagnostics.some(d => d.severity === 'error')).toBe(true);
  });
  it('narrates pipes', () => {
    expect(explain('cat log.txt | grep error | wc -l').flow.length).toBeGreaterThan(0);
  });
  it('detects secrets', () => {
    const r = explain('export AWS_SECRET_ACCESS_KEY=AKIAIOSFODNN7EXAMPLE');
    expect(r.secrets.length).toBeGreaterThan(0);
    expect(r.risks).toContain('privacy');
  });
  it('powershell is case-insensitive', () => {
    expect(explain('get-childitem -recurse', 'powershell').commands[0].known).toBe(true);
  });
  it('sql UPDATE without WHERE warns', () => {
    expect(explain('UPDATE users SET admin = 1;', 'sql').diagnostics.some(d => d.severity === 'warning')).toBe(true);
  });
});

describe('robustness', () => {
  it('treats markup as text, not HTML', () => {
    const r = explain('<script>alert(1)</script>');
    rangesExact(r);
  });
  it('handles empty input', () => expect(explain('').nodes).toEqual([]));
  it('caps very large input quickly', () => {
    const t = Date.now();
    const r = explain('echo a | '.repeat(5000));
    expect(Date.now() - t).toBeLessThan(3000);
    expect(r.diagnostics.length).toBeGreaterThan(0);
  });
  it('survives deep nesting', () => {
    const src = 'echo ' + '$('.repeat(200) + 'x' + ')'.repeat(200);
    expect(() => explain(src)).not.toThrow();
  });
  it('random garbage never throws', () => {
    const chars = 'ab -|&;<>()$`"\'\\{}[]*?~=/%^@:';
    let seed = 7;
    for (let i = 0; i < 2000; i++) {
      let s = '';
      for (let j = 0; j < 40; j++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; s += chars[seed % chars.length]; }
      for (const env of ['bash', 'cmd', 'powershell', 'sql'] as const) { const r = explain(s, env); rangesExact(r); }
    }
  });
});
