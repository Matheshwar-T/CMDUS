import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import sheets from '../data/cheatsheets.json';
import tips from '../data/tips.json';
import categories from '../data/categories.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);

describe('yaml tools', () => {
  it.each([
    "yq '.metadata.name' deploy.yaml", "yq -i '.spec.replicas = 3' deploy.yaml", 'yq -o json . config.yaml', 'yq -p json -o yaml . data.json',
    "yq eval-all '. as $i ireduce ({}; . * $i)' a.yaml b.yaml", 'yq -P -I 4 . x.yaml', 'yamllint -s config.yaml', 'yamllint -d relaxed -f github k8s/',
  ])('%s is known with exact ranges', src => {
    const r = explain(src, 'bash');
    expect(r.commands[0].known).toBe(true);
    for (const n of flat(r.nodes)) {
      expect(r.source.slice(n.start, n.end)).toBe(n.raw);
      if (n.kind === 'option') expect(n.confidence).toBe('verified');
    }
  });
  it('flags in-place edits', () => expect(explain("yq -i '.a = 1' f.yaml", 'bash').risks).toContain('file-modification'));
  it('ships a YAML sheet, tip and category', () => {
    expect((sheets as { id: string }[]).some(s => s.id === 'yaml')).toBe(true);
    expect((tips as { id: string }[]).some(t => t.id === 'yaml')).toBe(true);
    expect((categories as { id: string; commands: string[] }[]).find(c => c.id === 'yaml')!.commands).toContain('yq');
  });
});
