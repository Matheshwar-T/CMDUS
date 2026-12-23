import { describe, expect, it } from 'vitest';
import { parse } from 'smol-toml';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import sheets from '../data/cheatsheets.json';
import tips from '../data/tips.json';
import categories from '../data/categories.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);

describe('toml tools', () => {
  it.each([
    'taplo fmt --check', 'taplo format -o column_width=100 --diff Cargo.toml', 'taplo lint --no-schema "**/*.toml"', 'taplo get -f Cargo.toml -o json package.version',
    'taplo lsp tcp --address 127.0.0.1:9181', 'tombi format --check .', 'tombi lint --offline --error-on-warnings', 'tombi cache clean',
  ])('%s is known with exact ranges', src => {
    const r = explain(src, 'bash');
    expect(r.commands[0].known).toBe(true);
    for (const n of flat(r.nodes)) {
      expect(r.source.slice(n.start, n.end)).toBe(n.raw);
      if (n.kind === 'option') expect(n.confidence).toBe('verified');
    }
  });
  it('flags in-place formatting but not reads', () => {
    expect(explain('taplo fmt a.toml', 'bash').risks).toContain('file-modification');
    expect(explain('taplo get -f a.toml x', 'bash').risks).toEqual(['read-only']);
  });
  it('ships a sheet with valid TOML, a tip and category entries', () => {
    const sheet = (sheets as { id: string; sections: { title: string; blocks: { type: string; code?: string }[] }[] }[]).find(s => s.id === 'toml')!;
    for (const s of sheet.sections.filter(s => ['Values', 'Strings', 'Tables'].includes(s.title))) expect(() => parse(s.blocks[0].code!)).not.toThrow();
    expect((tips as { id: string }[]).some(t => t.id === 'toml')).toBe(true);
    expect((categories as { id: string; commands: string[] }[]).find(c => c.id === 'yaml')!.commands).toEqual(expect.arrayContaining(['taplo', 'tombi', 'yq']));
  });
});
