/** Selenium locators for one HTML element. Text in, text out. */
import { unescapeHtml } from './html';

export const LANGS = { python: 'Python', java: 'Java', javascript: 'JavaScript', csharp: 'C#', ruby: 'Ruby' } as const;
export type Lang = keyof typeof LANGS;
type By = 'id' | 'name' | 'css' | 'xpath' | 'linkText';
export interface Locator { by: By; value: string; note: string }

const NAMES: Record<Exclude<Lang, 'ruby'>, Record<By, string>> = {
  python: { id: 'By.ID', name: 'By.NAME', css: 'By.CSS_SELECTOR', xpath: 'By.XPATH', linkText: 'By.LINK_TEXT' },
  java: { id: 'By.id', name: 'By.name', css: 'By.cssSelector', xpath: 'By.xpath', linkText: 'By.linkText' },
  javascript: { id: 'By.id', name: 'By.name', css: 'By.css', xpath: 'By.xpath', linkText: 'By.linkText' },
  csharp: { id: 'By.Id', name: 'By.Name', css: 'By.CssSelector', xpath: 'By.XPath', linkText: 'By.LinkText' },
};

export function code(lang: Lang, { by, value }: Locator): string {
  const s = JSON.stringify(value);
  switch (lang) {
    case 'python': return `driver.find_element(${NAMES.python[by]}, ${s})`;
    case 'java': return `driver.findElement(${NAMES.java[by]}(${s}));`;
    case 'javascript': return `await driver.findElement(${NAMES.javascript[by]}(${s}));`;
    case 'csharp': return `driver.FindElement(${NAMES.csharp[by]}(${s}));`;
    case 'ruby': return `driver.find_element(${by === 'linkText' ? 'link_text' : by}: ${s.replace(/#(?=[{$@])/g, '\\#')})`;
  }
}

const css = (s: string) => `"${s.replace(/["\\]/g, '\\$&').replace(/[\n\r\f]/g, c => `\\${c.charCodeAt(0).toString(16)} `)}"`;
/** XPath has no escapes, so text with both kinds of quotes is put together from parts. */
const xpath = (s: string) => (!s.includes("'") ? `'${s}'` : !s.includes('"') ? `"${s}"` : `concat(${s.split("'").map(p => `'${p}'`).join(`, "'", `)})`);
/** Names that a framework or build tool made, which can change with every build. */
const generated = (s: string) => /\d{4,}|[0-9a-f]{8,}|^:?r[0-9a-z]*:|^(ember|ext-gen|mui-|radix-|headlessui-|react-select-)/i.test(s) || /^(css|sc|jss|svelte|_)-?[a-z0-9]*\d[a-z0-9]*$/i.test(s);
const TEST = ['data-testid', 'data-test-id', 'data-test', 'data-cy', 'data-qa'];

export function locators(src: string): Locator[] {
  if (src.length > 20_000) throw new Error('Enter only one element. The input is too long.');
  const m = /<([A-Za-z][\w-]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/.exec(src);
  if (!m) throw new Error('Enter an HTML element, for example `<button id="save">Save</button>`.');
  const tag = m[1].toLowerCase(), attrs = new Map<string, string>();
  for (const a of m[2].matchAll(/([^\s=/"']+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"']+))?/g)) if (!attrs.has(a[1].toLowerCase())) attrs.set(a[1].toLowerCase(), unescapeHtml((a[2] ?? '').replace(/^(["'])([^]*)\1$/, '$2')).text);
  const rest = src.slice(m.index + m[0].length), end = rest.indexOf('<');
  const own = unescapeHtml(end < 0 ? rest : rest.slice(0, end)).text.replace(/[ \t\r\n]+/g, ' ').trim();
  // Text is only sure when the next tag closes this element.
  const text = new RegExp(`^</${tag}\\s*>`, 'i').test(end < 0 ? '' : rest.slice(end)) && own.length <= 80 ? own : '';
  const out: Locator[] = [], odd = 'It looks generated and may change.';

  for (const t of TEST) if (attrs.get(t)) out.push({ by: 'css', value: `[${t}=${css(attrs.get(t)!)}]`, note: 'Made for tests, so it seldom changes.' });
  const id = attrs.get('id'), name = attrs.get('name');
  const weak: Locator[] = [];
  if (id) (generated(id) ? weak : out).push({ by: 'id', value: id, note: generated(id) ? odd : 'Short and quick. An id should be unique in the page.' });
  if (name) out.push({ by: 'name', value: name, note: tag === 'input' && /^(radio|checkbox)$/i.test(attrs.get('type') ?? '') ? 'Several fields can share this name. The first one is found.' : 'Good for form fields.' });
  if (tag === 'a' && text) out.push({ by: 'linkText', value: text, note: 'Changes when the text or language changes.' });
  for (const a of ['aria-label', 'placeholder', 'title', 'alt']) if (attrs.get(a)) out.push({ by: 'css', value: `${tag}[${a}=${css(attrs.get(a)!)}]`, note: 'Changes when the text or language changes.' });
  if (tag === 'a' && attrs.get('href') && attrs.get('href') !== '#') out.push({ by: 'css', value: `a[href=${css(attrs.get('href')!)}]`, note: 'Finds the link by its address.' });
  if (tag === 'input' && attrs.get('type')) out.push({ by: 'css', value: `input[type=${css(attrs.get('type')!)}]`, note: 'Only when the page has one such field.' });
  if (text) out.push({ by: 'xpath', value: `//${tag}[normalize-space()=${xpath(text)}]`, note: 'Finds by the text. Changes when the text or language changes.' });
  const classes = (attrs.get('class') ?? '').split(/\s+/).filter(c => /^-?[A-Za-z_][\w-]*$/.test(c));
  const good = classes.filter(c => !generated(c)).slice(0, 2);
  if (good.length) weak.push({ by: 'css', value: `${tag}.${good.join('.')}`, note: 'Classes are made for the design. Others can have them too, and they change.' });
  if (!out.length && !weak.length) throw new Error(`<${tag}> has nothing that tells it from others. Ask for a \`data-testid\` attribute, or start from an element around it.`);
  return [...out, ...weak];
}
