import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { Explanation, SyntaxNode } from '../src/engine/types';
import sheets from '../data/cheatsheets.json';
import tips from '../data/tips.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const find = (r: Explanation, raw: string) => flat(r.nodes).find(n => n.raw === raw);

describe('javascript', () => {
  it.each([
    'node --watch server.js', 'node -e "console.log(1)"', 'node --env-file .env app.js', 'npm install -D vite typescript',
    'npm ci --ignore-scripts', 'npm run build', 'npm uninstall -g typescript', 'npm audit --audit-level high', 'npm cache clean --force',
    'npx --yes serve dist', 'yarn add -D vitest', 'yarn install --frozen-lockfile', 'pnpm add -D typescript', 'pnpm --filter web build',
    'pnpm -r test', 'bun add zod', 'bun build ./src/index.ts --outdir dist', 'deno run --allow-net server.ts', 'deno fmt --check',
    'tsc --noEmit -p tsconfig.json',
  ])('%s is known with exact ranges', src => {
    const r = explain(src, 'bash');
    expect(r.commands[0].known).toBe(true);
    for (const n of flat(r.nodes)) {
      expect(r.source.slice(n.start, n.end)).toBe(n.raw);
      if (n.kind === 'option') expect(n.confidence).toBe('verified');
    }
  });
  it('resolves npm subcommands and risks', () => {
    const r = explain('npm install react', 'bash');
    expect(find(r, 'install')!.kind).toBe('subcommand');
    expect(r.risks).toContain('network');
  });
  it('flags a cache wipe and Deno -A', () => {
    expect(explain('npm cache clean --force', 'bash').risks).toContain('data-loss');
    expect(explain('deno run -A main.ts', 'bash').risks).toContain('system-modification');
  });
  it('ships a JavaScript cheat sheet and tip', () => {
    expect((sheets as { id: string }[]).some(s => s.id === 'javascript')).toBe(true);
    expect((tips as { id: string }[]).some(t => t.id === 'javascript')).toBe(true);
  });
});
