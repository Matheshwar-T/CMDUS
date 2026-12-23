import { describe, expect, it } from 'vitest';
import sheets from '../data/cheatsheets.json';
import { collapse, enrich, wanted, type Page } from '../src/engine/enrich';
import { explain } from '../src/engine/explain';
import type { Environment, Explanation, SyntaxNode } from '../src/engine/types';
import type { SheetLike } from '../src/markdown/export';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const SHELLS = ['bash', 'powershell', 'cmd', 'sql'];

type Rec = Page & { platform: string };
const shards = import.meta.glob<Rec[]>('../public/packs/tldr/shard-*.json', { eager: true, import: 'default' });
const recs = new Map(Object.values(shards).flat().map(r => [r.id, r]));
const names = new Map<string, string>();
for (const id of recs.keys()) { const n = id.split('/')[1]; if (!names.has(n)) names.set(n, id); }
const pages = (r: Explanation) => wanted(r).flatMap(n => (names.has(n) ? [recs.get(names.get(n)!)!] : []));
const full = (src: string, env: Environment, hint?: Page) => { const r = explain(src, env); return enrich(r, pages(r), hint); };

describe('explain covers everything in the cheat sheets', () => {
  for (const s of sheets as (SheetLike & { id: string })[]) {
    it(s.id, () => {
      for (const sec of s.sections) for (const b of sec.blocks) {
        const env = (sec.env ?? s.env) as Environment | undefined;
        if (b.type === 'table') {
          expect(!!b.env || b.notes?.length === b.rows.length, `${sec.title}: table rows have no explanation`).toBe(true);
          if (b.env) for (const r of b.rows) expect(full(r[b.col ?? 0], b.env as Environment).nodes.length, r[0]).toBeGreaterThan(0);
        } else if (b.type === 'code') {
          expect(env, `${sec.title} has no environment`).toBeDefined();
          const parts = b.whole || !SHELLS.includes(env!) ? [b.code] : b.code.split('\n').filter(l => l.trim() && !l.startsWith('#'));
          for (const p of parts) {
            const r = full(p, env!);
            expect(r.nodes.length, p).toBeGreaterThan(0);
            expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw), p).toEqual([]);
            expect(r.diagnostics.filter(d => d.severity === 'error').map(d => d.message), p).toEqual([]);
            for (const n of flat(r.nodes)) expect(n.raw).toBe(p.slice(n.start, n.end));
          }
        }
      }
    });
  }
});

describe('explain covers every library example', () => {
  it('says what the example does and leaves no part unexplained', () => {
    const bad: string[] = [];
    for (const rec of recs.values()) {
      const env = rec.platform !== 'windows' ? 'bash' : /^[A-Z][A-Za-z]+-/.test(rec.name) ? 'powershell' : 'cmd';
      for (const e of rec.examples) {
        const r = full(collapse(e.command), env, rec);
        if (!r.meaning || flat(r.nodes).some(n => n.confidence === 'unknown' || n.raw !== r.source.slice(n.start, n.end))) bad.push(`${rec.id}: ${e.command}`);
        // Words inside a {{placeholder}} are not programs.
        if (r.commands.some(c => /^\{?[^{]*\}\}?$/.test(c.program) || (env !== 'bash' && e.command.includes(`{{${c.program}}}`) && !e.command.startsWith('{{') && !e.command.startsWith(c.program)))) bad.push(`placeholder as program: ${rec.id}: ${e.command}`);
      }
    }
    expect(recs.size).toBeGreaterThan(7000);
    expect(bad).toEqual([]);
  }, 60000);
});

describe('enrichment stays honest', () => {
  const page: Page = { id: 'common/frob', name: 'frob', description: 'Frobs files.', examples: [{ description: '[r]ecursively frob a directory', command: 'frob {{[-r|--recursive]}} {{path/to/dir}}' }] };
  it('uses the page for parts it documents and nothing else', () => {
    const r = enrich(explain('frob -r --zap src', 'bash'), [page]);
    const by = (raw: string) => r.nodes.find(n => n.raw === raw)!;
    expect(by('frob').explanation).toBe('Frobs files.');
    expect(by('-r').confidence).toBe('tldr');
    expect(by('-r').explanation).toContain('--recursive');
    expect(by('--zap').confidence).toBe('unknown');
    expect(r.meaning).toBeUndefined();
  });
  it('matches an example after the user fills in the placeholder', () => {
    expect(enrich(explain('frob --recursive src', 'bash'), [page]).meaning?.text).toBe('[r]ecursively frob a directory');
  });
  it('ignores the page the user came from when the command is another program', () => {
    expect(enrich(explain('other -r x', 'bash'), [], page).nodes.some(n => n.confidence === 'tldr')).toBe(false);
  });
});

describe('engine additions', () => {
  const kinds = (s: string, e: Environment = 'bash') => explain(s, e).nodes;
  it('explains [[ ]] and [ ] conditions', () => {
    const n = kinds('if [[ -f a.txt && $n -gt 3 ]]; then echo x; fi');
    expect(n.find(x => x.raw === '-f')!.explanation).toContain('regular file');
    expect(n.find(x => x.raw === '&&')!.explanation).toContain('And');
    expect(n.find(x => x.raw === '-gt')!.explanation).toContain('greater');
    expect(kinds('[ -z "$x" ]').every(x => x.confidence !== 'unknown')).toBe(true);
  });
  it('explains counting loops but keeps nested subshells', () => {
    expect(kinds('for ((i=0; i<3; i++)); do echo $i; done').some(x => x.explanation?.startsWith('Counting loop'))).toBe(true);
    expect(explain('((echo a); echo b)', 'bash').commands.map(c => c.program)).toEqual(['echo', 'echo']);
  });
  it('reads Go style -flag=value', () => {
    const o = kinds('go test -count=1 ./...').find(x => x.raw === '-count=1')!;
    expect(o.confidence).toBe('verified');
    expect(o.children[0].raw).toBe('1');
  });
  it('explains languages without running anything through a shell parser', () => {
    expect(kinds('a: [1, 2]\nb: "x"', 'yaml').some(x => x.raw === '[1, 2]')).toBe(true);
    expect(explain('x = null', 'toml').diagnostics.some(d => d.severity === 'error')).toBe(true);
    expect(kinds('a > .b:hover { color: red }', 'css').some(x => x.raw === 'color')).toBe(true);
    expect(kinds('<Ctrl b><d>')[0].explanation).toContain('Hold');
  });
  it('finishes on malformed and hostile input', () => {
    const inputs = ['['.repeat(4000) + ']'.repeat(4000), 'a = ' + '['.repeat(4000) + ']'.repeat(4000), 'a: ' + '""'.repeat(4000), '| '.repeat(5000), 'a: ' + '['.repeat(4000), '[\n'.repeat(5000), '['.repeat(5000), '{'.repeat(5000), '"'.repeat(4999), '*a '.repeat(4000), '<Ctrl '.repeat(3000), '(('.repeat(5000), '`'.repeat(5000), '&a '.repeat(4000), '- '.repeat(8000), '"""', "'''x", ': : :', '/*', '@media (', '<a>'.repeat(5000), '<a>'.repeat(2500) + '</b>'.repeat(2500), '<a '.repeat(5000), '<a b="'.repeat(3000), '{"a":'.repeat(3000), '\\u0041'.repeat(3000), '"\\q'.repeat(3000), '<!--'.repeat(4000), '<style>'.repeat(2500), '<svg><'.repeat(2500), '&amp;'.repeat(3000), '<p style="' + '{'.repeat(4000)];
    for (const env of ['json', 'yaml', 'toml', 'html', 'css', 'javascript', 'markdown', 'regex', 'keys', 'bash'] as Environment[]) for (const s of inputs) {
      const t = performance.now();
      const wrong = flat(explain(s, env).nodes).filter(n => n.raw !== s.slice(n.start, n.end)).length;
      expect(wrong, `${env}: ${s.slice(0, 12)}`).toBe(0);
      expect(performance.now() - t, `${env}: ${s.slice(0, 12)}`).toBeLessThan(2000);
    }
  });
});
