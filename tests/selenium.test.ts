import { describe, expect, it } from 'vitest';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { code, locators, type Lang } from '../src/toolbox/locators';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string, env: 'bash' | 'javascript' = 'bash') => flat(explain(s, env).nodes).filter(n => n.raw === raw).map(n => n.explanation).join('\n');
const said = (s: string) => explain(s, 'javascript').diagnostics.map(d => `${d.severity}: ${d.message}`).join('\n');

describe('Selenium commands', () => {
  it.each([
    'java -jar selenium-server.jar standalone', 'java -jar selenium-server-4.27.0.jar hub --port 4445', 'java -Xmx2g -jar ./lib/selenium-server-4.27.0.jar node --hub http://hub:4444 -I firefox --max-sessions 2',
    'java -jar selenium-server.jar --ext a.jar standalone', 'java -jar selenium-server.jar standalone --selenium-manager true --username a --password b', 'java -jar selenium-server.jar info security', 'selenium-server standalone -p 4444',
    'chromedriver --port=9515 --allowed-ips= --allowed-origins=*', 'chromedriver', 'msedgedriver --version', 'geckodriver -p 4444 -vv --allow-hosts localhost example.com', 'geckodriver -b /usr/bin/firefox --log trace',
    'selenium-manager --grid', 'selenium-manager --grid 4.27.0 --output JSON', 'selenium-manager --browser chrome --clear-cache', 'selenium-side-runner -c browserName=firefox -w 4 tests/*.side', 'selenium-side-runner -s http://localhost:4444 a.side',
  ])('explains %s', s => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it('knows the server behind java -jar', () => {
    const s = 'java -jar selenium-server.jar node --hub http://hub:4444';
    expect(text(s, 'node')).toContain('browsers of this computer');
    expect(text(s, '--hub')).toContain('Address of the hub');
    expect(flat(explain(s, 'bash').nodes).filter(n => n.raw === 'selenium-server.jar')).toHaveLength(1);
    expect(text('java -jar app.jar node --hub x', '--hub')).toContain('Argument for the program');
    expect(flat(explain('java -jar selenium-server.jar hub --nope', 'bash').nodes).some(n => n.confidence === 'unknown')).toBe(true);
  });
});

describe('Selenium code', () => {
  const start = "import { Builder, By, until, Key } from 'selenium-webdriver';\nconst driver = await new Builder().forBrowser('chrome').build();\n";
  it('explains names and methods', () => {
    const s = `${start}const box = await driver.findElement(By.name('q'));\nawait box.sendKeys('x', Key.ENTER);\nawait driver.wait(until.titleIs('x'), 1000);\nfor (const e of await driver.findElements(By.css('a'))) await e.getText();\nawait driver.quit();`;
    expect(text(s, 'forBrowser', 'javascript')).toContain('Chooses the browser');
    expect(text(s, 'sendKeys', 'javascript')).toContain('Types text');
    expect(text(s, 'titleIs', 'javascript')).toContain('exactly this title');
    expect(text(s, 'getText', 'javascript')).toContain('visible text');
    expect(text(s, 'ENTER', 'javascript')).toContain('Enter key');
    expect(said(s)).toBe('');
    for (const n of flat(explain(s, 'javascript').nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });
  it('knows require, a renamed import and other variable names', () => {
    const s = "const { Builder, By: Find } = require('selenium-webdriver');\n(async () => { const b = await new Builder().build(); try { await b.get('x'); const e = await b.findElement(Find.id('a')); await e.click(); } finally { await b.quit(); } })();";
    expect(text(s, 'get', 'javascript')).toContain('Opens the address');
    expect(text(s, 'id', 'javascript')).toContain('Finds by `id`');
    expect(text(s, 'click', 'javascript')).toContain('Clicks the element');
    expect(said(s)).toBe('');
  });
  it('finds common mistakes', () => {
    const q = '\nawait driver.quit();';
    expect(said(start)).toContain('Nothing calls `driver.quit()`');
    expect(said(`${start}driver.get('x');${q}`)).toContain('Without `await`');
    expect(said(`${start}const t = driver.getTitle();${q}`)).toContain('This is a promise');
    expect(said(`${start}await driver.sleep(3000);${q}`)).toContain('Wait for a condition');
    expect(said(`${start}await driver.findElement(By.className('a b'));${q}`)).toContain("error: `By.className` takes only one class. Write `By.css('.a.b')`");
    expect(said(`${start}await driver.findElement(By.id('#a'));${q}`)).toContain('without `#`');
    expect(said(`${start}await driver.findElement('#a');${q}`)).toContain('error: `findElement` needs a locator');
    expect(said(`${start}await driver.wait(until.elementIsVisible(By.id('a')), 1);${q}`)).toContain('needs an element, not a locator');
    expect(said(`${start}await driver.actions().click();${q}`)).toContain('.perform()');
    expect(said(`${start}await driver.findElement(By.xpath('/html/body/div'));${q}`)).toContain('/html');
  });
  it('is detected without its imports', () => {
    expect(detect("await driver.findElement(By.id('a')).click();")[0].env).toBe('javascript');
  });
  it('leaves other code alone', () => {
    const s = "const box = { click() {} };\nbox.click();\nconst driver = { name: 'Ann' };\ndriver.name;";
    expect(said(s)).toBe('');
    expect(text(s, 'click', 'javascript')).not.toContain('It must be visible');
  });
  it('stays fast with long input', () => {
    const t = performance.now();
    explain(`driver.get('x')${'.a()'.repeat(3000)};`, 'javascript');
    explain(`let a0 = driver.findElement(By.id('x'));${Array.from({ length: 1500 }, (_, i) => `let a${i + 1} = a${i}.findElement(By.id('x'));`).join('')}`, 'javascript');
    explain("let x = x.findElement(By.id('a')); x.click();", 'javascript');
    expect(performance.now() - t).toBeLessThan(4000);
  });
});

describe('Selenium locators', () => {
  const first = (h: string, l: Lang = 'javascript') => code(l, locators(h)[0]);
  it('prefers test ids, then ids', () => {
    expect(locators('<button id="save" class="btn primary" data-testid="save-user">Save</button>').map(l => code('python', l))).toEqual([
      'driver.find_element(By.CSS_SELECTOR, "[data-testid=\\"save-user\\"]")', 'driver.find_element(By.ID, "save")', 'driver.find_element(By.XPATH, "//button[normalize-space()=\'Save\']")', 'driver.find_element(By.CSS_SELECTOR, "button.btn.primary")']);
  });
  it('writes five languages', () => {
    const h = '<input name="q">';
    expect((['python', 'java', 'javascript', 'csharp', 'ruby'] as const).map(l => first(h, l))).toEqual(['driver.find_element(By.NAME, "q")', 'driver.findElement(By.name("q"));', 'await driver.findElement(By.name("q"));', 'driver.FindElement(By.Name("q"));', 'driver.find_element(name: "q")']);
  });
  it('puts generated ids last', () => {
    const l = locators('<input id="react-select-3-input" name="city">');
    expect(l[0].by).toBe('name');
    expect(l.at(-1)!.note).toContain('generated');
  });
  it('handles quotes and entities', () => {
    expect(first('<a href="#">Tom &amp; Ann\'s</a>')).toContain("Tom & Ann's");
    expect(locators(`<p>it's "x"</p>`)[0].value).toBe(`//p[normalize-space()=concat('it', "'", 's "x"')]`);
    expect(first('<b name="#{exit}">x</b>', 'ruby')).toContain('\\#{exit}');
    expect(locators('<img alt="a&quot;]b">')[0].value).toBe('img[alt="a\\"]b"]');
  });
  it('refuses what it cannot do', () => {
    expect(() => locators('hello')).toThrow('Enter an HTML element');
    expect(() => locators('<div></div>')).toThrow('nothing that tells it');
    const t = performance.now();
    try { locators('<a ' + 'x="'.repeat(6000)); } catch { /* fine */ }
    try { locators('<a' + ' b'.repeat(9000)); } catch { /* fine */ }
    expect(performance.now() - t).toBeLessThan(2000);
  });
});

it('reads an option with a quoted value after =', () => {
  const n = flat(explain('docker run --name="my web" --shm-size="2g" selenium/standalone-chrome', 'bash').nodes);
  expect(n.find(x => x.raw === '--name="my web"')!.kind).toBe('option');
  expect(n.find(x => x.raw === 'selenium/standalone-chrome')!.explanation).toContain('Image');
});
