import { describe, expect, it } from 'vitest';
import { inlineText, parseInline, parseMarkdown, safeHref } from '../src/markdown/parse';
import { explanationToMarkdown, mdCode, mdFence, sheetToMarkdown } from '../src/markdown/export';
import { explain } from '../src/engine/explain';
import sheets from '../data/cheatsheets.json';

describe('markdown parser', () => {
  it('parses common blocks', () => {
    const b = parseMarkdown('# Title\n\nSome **bold** and `code`.\n\n- a\n- [x] b\n\n1. one\n\n> quote\n\n---\n\n```bash\nls -la\n```\n\n| A | B |\n| :- | -: |\n| 1 | 2 |');
    expect(b.map(x => x.t)).toEqual(['heading', 'para', 'list', 'list', 'quote', 'hr', 'code', 'table']);
    const list = b[2] as Extract<typeof b[number], { t: 'list' }>;
    expect(list.items[1]).toMatchObject({ task: true, done: true });
    expect(b[6]).toMatchObject({ lang: 'bash', v: 'ls -la' });
    expect(b[7]).toMatchObject({ align: ['left', 'right'] });
  });
  it('parses inline marks', () => {
    expect(parseInline('a **b** *c* ~~d~~ `e` [f](https://x.y)').map(n => n.t)).toEqual(['text', 'strong', 'text', 'em', 'text', 'del', 'text', 'code', 'text', 'link']);
    expect(inlineText(parseInline('use `rm -rf` *carefully*'))).toBe('use rm -rf carefully');
  });
  it('keeps snake_case words intact', () => expect(inlineText(parseInline('my_var_name'))).toBe('my_var_name'));
  it('treats raw HTML as text', () => {
    const b = parseMarkdown('<script>alert(1)</script> <img src=x onerror=alert(1)>');
    expect(b).toEqual([{ t: 'para', c: [{ t: 'text', v: '<script>alert(1)</script> <img src=x onerror=alert(1)>' }] }]);
  });
  it('drops unsafe link targets', () => {
    for (const h of ['javascript:alert(1)', 'JaVaScRiPt:x', 'data:text/html,x', 'vbscript:x', '//evil.com']) expect(safeHref(h)).toBeNull();
    const n = parseInline('[click](javascript:alert(1))');
    expect(n.some(x => x.t === 'link')).toBe(false);
    expect(inlineText(n)).toBe('click');
  });
  it('survives hostile nesting and size', () => {
    expect(() => parseMarkdown('> '.repeat(5000) + 'x')).not.toThrow();
    expect(() => parseMarkdown('- '.repeat(3000) + 'x')).not.toThrow();
    expect(() => parseInline('['.repeat(5000) + '**'.repeat(5000))).not.toThrow();
    const t = Date.now();
    parseMarkdown('*a* `b` [c](/d) '.repeat(20000));
    expect(Date.now() - t).toBeLessThan(3000);
  });
});

describe('markdown export', () => {
  it('code spans and fences survive backticks', () => {
    expect(mdCode('a`b')).toBe('``a`b``');
    expect(mdFence('```x```')).toMatch(/^````/);
  });
  it('explanation export round-trips through the parser', () => {
    const md = explanationToMarkdown(explain('tar -czf a.tar.gz dir/ | wc -l'));
    const b = parseMarkdown(md);
    expect(b[0]).toMatchObject({ t: 'heading' });
    expect(b.some(x => x.t === 'table')).toBe(true);
    expect(b.find(x => x.t === 'code')).toMatchObject({ lang: 'bash', v: 'tar -czf a.tar.gz dir/ | wc -l' });
  });
  it('every built-in cheat sheet exports', () => {
    for (const s of sheets as Parameters<typeof sheetToMarkdown>[0][]) expect(sheetToMarkdown(s).startsWith(`# ${s.title}`)).toBe(true);
  });
  it('markdown sheet exists', () => expect((sheets as { id: string }[]).some(s => s.id === 'markdown')).toBe(true));
  it('pandoc is curated', () => {
    const r = explain('pandoc -s notes.md -o notes.html --toc');
    expect(r.commands[0].known).toBe(true);
    expect(r.risks).toContain('file-modification');
  });
});
