import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { Explanation, SyntaxNode } from '../src/engine/types';
import sheets from '../data/cheatsheets.json';
import tips from '../data/tips.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const find = (r: Explanation, raw: string) => flat(r.nodes).find(n => n.raw === raw);

describe('jq', () => {
  it.each([
    "jq . data.json", "jq -r '.name' user.json", "jq -rc '.[] | select(.active)' users.json", "jq -s 'add' a.json b.json",
    "jq -n --arg v 1.2 '{version: $v}'", "jq --argjson n 3 '.[:$n]' items.json", "jq --slurpfile cfg c.json -n '$cfg[0]'",
    "jq --indent 4 -S . config.json", "jq -e '.ok' status.json", "curl -s https://example.com/a.json | jq -r '.items[].id'",
  ])('%s is known with exact ranges', src => {
    const r = explain(src, 'bash');
    expect(r.commands.some(c => c.program === 'jq' && c.known)).toBe(true);
    for (const n of flat(r.nodes)) {
      expect(r.source.slice(n.start, n.end)).toBe(n.raw);
      if (n.kind === 'option') expect(n.confidence).toBe('verified');
    }
  });
  it('--arg consumes both its name and its value', () => {
    const r = explain("jq --arg name bob '.[] | select(.n == $name)' f.json", 'bash');
    expect(find(r, 'name')!.explanation).toContain('name');
    expect(find(r, 'bob')!.explanation).toContain('value');
    expect(find(r, "'.[] | select(.n == $name)'")!.explanation).toContain('jq program');
  });
  it('splits bundled short flags', () => expect(find(explain("jq -rc . f.json", 'bash'), '-rc')!.children.length).toBe(2));
  it('is read-only', () => expect(explain('jq . f.json', 'bash').risks).toEqual(['read-only']));
  it('ships a jq cheat sheet and tip', () => {
    expect((sheets as { id: string }[]).some(s => s.id === 'jq')).toBe(true);
    expect((tips as { id: string }[]).some(t => t.id === 'jq')).toBe(true);
  });
});
