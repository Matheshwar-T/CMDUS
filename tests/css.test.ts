import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import sheets from '../data/cheatsheets.json';
import tips from '../data/tips.json';
import categories from '../data/categories.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);

describe('css tools', () => {
  it.each([
    'sass src/main.scss dist/main.css --style compressed', 'sass --watch --no-source-map src:dist', 'lessc --source-map styles.less styles.css',
    'postcss src/app.css -o dist/app.css -u autoprefixer', 'stylelint "src/**/*.css" --fix --max-warnings 0', 'tailwindcss -i input.css -o output.css --watch --minify',
    'tailwindcss init -p',
  ])('%s is known with exact ranges', src => {
    const r = explain(src, 'bash');
    expect(r.commands[0].known).toBe(true);
    for (const n of flat(r.nodes)) {
      expect(r.source.slice(n.start, n.end)).toBe(n.raw);
      if (n.kind === 'option') expect(n.confidence).toBe('verified');
    }
  });
  it('flags in-place rewrites', () => expect(explain('stylelint a.css --fix', 'bash').risks).toContain('file-modification'));
  it('ships a CSS sheet, tip and category', () => {
    expect((sheets as { id: string }[]).some(s => s.id === 'css')).toBe(true);
    expect((tips as { id: string }[]).some(t => t.id === 'css')).toBe(true);
    expect((categories as { id: string }[]).some(c => c.id === 'css')).toBe(true);
  });
});
