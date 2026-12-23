import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import { decodeEntity, ENTITIES } from '../src/engine/entities';
import type { SyntaxNode } from '../src/engine/types';
import { escapeAscii, escapeHtml, unescapeHtml } from '../src/toolbox/html';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const all = (s: string) => flat(explain(s, 'html').nodes);
const text = (s: string, raw: string) => all(s).find(n => n.raw === raw)?.explanation;
const messages = (s: string) => explain(s, 'html').diagnostics.map(d => d.message).join('\n');

describe('HTML explainer', () => {
  it('explains tags, attributes and values with exact ranges', () => {
    const s = '<!DOCTYPE html>\n<a class=x href="/a?b=1&amp;c=2" target="_blank">Hi &copy;</a><style>p { color: red }</style><p style="color:blue;margin:0">x</p>';
    const nodes = all(s);
    for (const n of nodes) expect(n.raw).toBe(s.slice(n.start, n.end));
    expect(new Set(nodes.map(n => n.id)).size).toBe(nodes.length);
    for (const n of nodes) for (const c of n.children) expect(c.parent).toBe(n.id);
    expect(text(s, 'target="_blank"')).toContain('new tab');
    expect(text(s, '_blank')).toContain('New tab');
    expect(text(s, '&copy;')).toContain('©');
    expect(nodes.filter(n => n.raw === 'color').length).toBe(2);
    expect(nodes.some(n => n.raw === 'margin')).toBe(true);
    expect(messages(s)).toBe('');
  });
  it('gives an attribute its meaning for the element', () => {
    expect(text('<ol type="a"></ol>', 'type="a"')).toContain('numbers');
    expect(text('<input type="email">', 'email')).toContain('E-mail');
    expect(text('<p data-user-id="1"></p>', 'data-user-id="1"')).toContain('dataset.userId');
  });
  it('never invents a meaning', () => {
    const n = all('<foo zap="1"></foo>');
    expect(n[0].explanation).toContain('not an element');
    expect(n[0].confidence).toBe('structural');
    expect(n[1].confidence).toBe('structural');
    expect(text('<script>let a = 1</script>', 'let a = 1')).toContain('does not explain');
  });
  it.each([
    ['<div><b>x</div>', 'not closed before'], ['<p><div></div></p>', 'no open `<p>`'], ['<br></br>', 'no end tag'], ['<p id="a"></p><p id="a"></p>', 'used twice'], ['<img src="a.png">', 'alt'],
    ['<input disabled="false">', 'on whenever'], ['<center>x</center>', 'obsolete'], ['<p href="x">y</p>', 'does not define'], ['<a href="x>y</a>', 'closing quote'], ['<div/>', 'does not close'], ['<!-- x', '-->'], ['<a class="a" class="b">x</a>', 'twice'], ['a < b', '&lt;'], ['<a href="javascript:x()">y</a>', 'runs JavaScript'], ['<div', 'no `>`'],
  ])('reports %s', (s, m) => { expect(messages(s)).toContain(m); });
  it.each([
    '<ul><li>a<li>b</ul>', '<table><tr><td>a<td>b<tr><td>c</table>', '<p>a<p>b<div>c</div>', '<dl><dt>a<dd>b</dl>', '<svg viewBox="0 0 1 1"><path d="M0 0"/><title>x</title></svg><br/>', '<select><option>a<option>b</select>', '<script>if (a < b) "<div>"</script>', '<title>a <b></title>', '<my-card size="1"></my-card>',
  ])('accepts %s', s => { expect(messages(s)).toBe(''); });
});

describe('HTML detection', () => {
  it.each(['<!DOCTYPE html><p>', '<p>Hi</p>', '<br>', '  <a href="/">x</a>', '<!-- x -->', '<my-tag a="1">'])('finds %s', s => { expect(explain(s).env).toBe('html'); });
  it.each(['<Ctrl b><d>', '<a><b>', '<Enter>', 'cat < a.html', '<file> x', 'echo "<p>x</p>"'])('leaves %s alone', s => { expect(explain(s).env).not.toBe('html'); });
});

describe('HTML escaping', () => {
  it('escapes and decodes', () => {
    expect(escapeHtml(`<a b="c">&'`)).toBe('&lt;a b=&quot;c&quot;&gt;&amp;&#39;');
    expect(escapeAscii('é😀')).toBe('&#233;&#128512;');
    expect(unescapeHtml('&lt;&#x41;&eacute;&amp;lt;&zzz;&#0;')).toEqual({ text: '<Aé&lt;&zzz;&#0;', unknown: ['&zzz;', '&#0;'] });
    for (const s of ['', '&amp;', 'Zoë <b> "😀"']) { expect(unescapeHtml(escapeHtml(s)).text).toBe(s); expect(unescapeHtml(escapeAscii(s)).text).toBe(s); }
  });
  it('has the names of HTML 4', () => { expect(ENTITIES.size).toBe(253); expect(decodeEntity('&rarr;')).toBe('→'); expect(decodeEntity('&#xD800;')).toBeUndefined(); });
});

describe('tidy', () => {
  it('is explained', () => {
    expect(flat(explain('tidy -q -i -w 100 --tidy-mark no -o out.html in.html', 'bash').nodes).every(n => n.confidence !== 'unknown')).toBe(true);
    expect(explain('tidy -m a.html', 'bash').risks).toContain('file-modification');
  });
});
