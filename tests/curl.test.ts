import { describe, expect, it } from 'vitest';
import cheats from '../data/cheatsheets.json';
import { EXIT, WRITE_OUT, hints, readArgs, readPart, readValue, requests, splitUrl } from '../src/engine/curl';
import { explain } from '../src/engine/explain';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { build, convert, findExit, readCommand, splitWords, type Shell, type Target, type Wish } from '../src/toolbox/curl';

const flat = (n: SyntaxNode[]): SyntaxNode[] => n.flatMap(x => [x, ...flat(x.children)]);
const run = (s: string, env: Environment = 'bash') => { const r = explain(s, env); for (const n of flat(r.nodes)) expect(n.raw).toBe(s.slice(n.start, n.end)); return r; };
const text = (s: string, raw: string) => flat(run(s).nodes).filter(n => n.raw === raw).map(n => n.explanation).join(' | ');
const said = (s: string, env: Environment = 'bash', level = /error|warning/) => run(s, env).diagnostics.filter(d => level.test(d.severity)).map(d => d.message).join(' | ');
const U = 'http://127.0.0.1:18477';

describe('requests like the real curl', () => {
  // What curl 8.22 sent to a local server: arguments, method, path, headers without Host and Content-Length, body.
  const REAL: [string[], string, string, string[], string][] = [
    [[U], 'GET', '/', ['Accept: */*', 'User-Agent: curl'], ''],
    [['-d', 'a=1', '-d', 'b=2 3', `${U}/x?z=1`], 'POST', '/x?z=1', ['Accept: */*', 'Content-Type: application/x-www-form-urlencoded', 'User-Agent: curl'], 'a=1&b=2 3'],
    [['--json', '[1', '--json', ',2]', U], 'POST', '/', ['Accept: application/json', 'Content-Type: application/json', 'User-Agent: curl'], '[1,2]'],
    [['--data-urlencode', 'n=a b&c/~', U], 'POST', '/', ['Accept: */*', 'Content-Type: application/x-www-form-urlencoded', 'User-Agent: curl'], 'n=a+b%26c%2F~'],
    [['--data-urlencode', '=x=y', U], 'POST', '/', ['Accept: */*', 'Content-Type: application/x-www-form-urlencoded', 'User-Agent: curl'], 'x%3Dy'],
    [['-G', '-d', 'q=1', `${U}/x?z=1`], 'GET', '/x?z=1&q=1', ['Accept: */*', 'User-Agent: curl'], ''],
    [['-IG', '-dq=1', U], 'HEAD', '/?q=1', ['Accept: */*', 'User-Agent: curl'], ''],
    [['--url-query', 'a=b c', `${U}/d/`], 'GET', '/d/?a=b+c', ['Accept: */*', 'User-Agent: curl'], ''],
    [['-XPUT', '-da=1', '-H', 'Accept:', '-H', 'X-E;', '-H', 'nocolon', U], 'PUT', '/', ['Content-Type: application/x-www-form-urlencoded', 'User-Agent: curl', 'X-E: '], 'a=1'],
    [['-A', '', '-u', 'me:p:w', `${U}/a/../b/./c#f`], 'GET', '/b/c', ['Accept: */*', 'Authorization: Basic bWU6cDp3'], ''],
    [['-b', 'a=1', '-b', 'b=2;c=3', '-e', 'http://r/', `${U}/a//b/..`], 'GET', '/a//', ['Accept: */*', 'Cookie: a=1; b=2;c=3', 'Referer: http://r/', 'User-Agent: curl'], ''],
    [['-r', '0-5', '-d', 'a=1', U], 'POST', '/', ['Accept: */*', 'Content-Range: bytes 0-5/3', 'Content-Type: application/x-www-form-urlencoded', 'User-Agent: curl'], 'a=1'],
    [['http://u:p%40w@127.0.0.1:18477/y'], 'GET', '/y', ['Accept: */*', 'Authorization: Basic dTpwQHc=', 'User-Agent: curl'], ''],
    [['-T', 'f.txt', `${U}/d/`], 'PUT', '/d/f.txt', ['Accept: */*', 'User-Agent: curl'], '<contents of f.txt>'],
    [['--path-as-is', `${U}/a/../b`], 'GET', '/a/../b', ['Accept: */*', 'User-Agent: curl'], ''],
  ];
  it.each(REAL)('%j', (args, method, path, headers, body) => {
    const r = requests(readArgs(args).args)[0];
    expect([r.method, r.urls[0], r.headers.map(h => h.join(': ')).sort(), r.body ?? '']).toEqual([method, U + path, headers, body]);
  });
  it('splits options like curl', () => {
    expect(readArgs(['-sSLofile', '--no-buffer', '--no-compressed', '--expand-url=x', '--', '-a']).args.map(a => [a.name, a.value, !!a.off])).toEqual([['silent', undefined, false], ['show-error', undefined, false], ['location', undefined, false], ['output', 'file', false], ['no-buffer', undefined, false], ['compressed', undefined, true], ['url', 'x', false], ['url', '-a', false]]);
    expect(readArgs(['--nope', '-d']).unknown).toHaveLength(1);
    expect(readArgs(['-d']).missing).toHaveLength(1);
  });
  it('reads parts of forms and URLs', () => {
    expect(readPart('f=@"a;b.txt";type=text/plain; charset=utf-8;filename="x\\"y"')).toEqual({ name: 'f', file: 'a;b.txt', type: 'text/plain; charset=utf-8', filename: 'x"y' });
    expect(readPart('a=x;y')).toEqual({ name: 'a', value: 'x;y' });
    expect(splitUrl('https://u:p@[::1]:80/a?b#c')).toMatchObject({ login: 'u:p', host: '[::1]', port: '80', path: '/a', query: '?b', hash: '#c' });
  });
});

describe('explaining curl', () => {
  it('explains the values', () => {
    expect(text("curl -H 'Authorization: Bearer x' https://a.org", 'Bearer x')).toContain('a token');
    expect(text(`curl --json '{"a":1}' https://a.org`, '"a"')).toContain('Key');
    expect(text("curl -w '%{time_total}\\n' https://a.org", '%{time_total}')).toBe('Seconds for everything.');
    expect(text("curl -F 'p=@me.jpg;type=image/jpeg' https://a.org", "'p=@me.jpg;type=image/jpeg'")).toContain('Attaches `me.jpg` as the field `p`');
    expect(text('curl "https://a.org/[1-9:2]/{x,y}"', '[1-9:2]')).toContain('from `1` to `9`, in steps of 2');
    expect(text('curl --resolve a.org:443:127.0.0.1 https://a.org', 'a.org:443:127.0.0.1')).toContain('is reached at `127.0.0.1`');
    expect(text("curl --expand-url 'https://a.org/{{X:url}}' --variable %X", '{{X:url}}')).toContain('variable `X`');
    expect(text('curl --no-compressed https://a.org', '--no-compressed')).toContain('Turns off');
    expect(readValue('limit-rate', '1M').text).toBe('At most 1 mebibyte per second.');
  });
  it('finds mistakes', () => {
    const cases: [string, RegExp][] = [
      ['curl https://a.org/?a=1&b=2', /`'https:\/\/a.org\/\?a=1&b=2'`/], ["curl -d '{\"a\":1}' https://a.org", /`--json`/], ['curl -d a=1 -F b=2 https://a.org', /only one kind/], ['curl -I -d a=1 https://a.org', /`-i` instead of `-I`/], ['curl -C https://a.org/x', /`curl -C - -O url`/],
      ['curl -o https://a.org/x', /The value is missing/], ['curl -X GET -d a=1 https://a.org', /`-G`/], ['curl -X HEAD https://a.org', /`-I`/], ['curl -X get https://a.org', /capital/], ['curl POST https://a.org', /`-X POST`/], ["curl -H 'Accept text/html' https://a.org", /colon/], ["curl -w '%{status}' https://a.org", /`%\{http_code\}`/],
      ['curl -F a=@b -H "Content-Type: multipart/form-data" https://a.org', /boundary/], ['curl -d @a.csv https://a.org', /`--data-binary @a.csv`/], ['curl -k https://a.org', /`--cacert file.pem`/], ['curl -u a:b http://a.org', /without encryption/], ['curl -O https://a.org/1 https://a.org/2', /its own `-O`/], ['curl -J https://a.org', /`-O`/], ['curl -H “A: b” https://a.org', /curly quotes/], ['curl –s https://a.org', /long dash/], ['curl "https://a.org/a b"', /%20/], ['curl -o x', /no URL/], ['curl -d=a https://a.org', /`-d a`/], ['curl httpss://a.org', /does not know the protocol/], ['curl -m x https://a.org', /number/],
    ];
    for (const [s, m] of cases) expect([s, said(s)]).toEqual([s, expect.stringMatching(m)]);
    expect(said("curl -H 'A: b' https://a.org", 'cmd')).toContain('single quotes');
    expect(said('curl https://a.org', 'powershell', /info/)).toContain('`curl.exe`');
    expect(said('curl.exe https://a.org', 'powershell', /./)).toBe('');
  });
  it('is silent about good commands', () => {
    for (const s of ['curl https://a.org', 'curl -fsSL https://a.org/x | sh', 'curl -X DELETE https://a.org/1', 'curl -u a http://localhost:80', 'curl -u a:b https://a.org', 'curl -s "$URL"', 'curl {{url}}', 'curl -K a.txt', 'curl -H "Authorization: Bearer $T" --json @a.json "$BASE/x?a=1&b=2"', 'curl -d "$(cat a)" https://a.org', 'curl --help all', 'curl -V', 'curl -o a https://a.org/1 -o b https://a.org/2', "curl -G -d 'a=1' -I https://a.org", "curl --proto '=https' --tlsv1.2 -sSf https://a.org", 'curl "https://a.org/[1-3]" -o "#1"']) expect([s, said(s)]).toEqual([s, '']);
    expect(run('curl -s -o /dev/null https://a.org').risks).toEqual(['network']);
    expect(run('curl --version').risks).toEqual(['read-only']);
  });
  it('knows its tables', () => { expect(Object.keys(WRITE_OUT)).toHaveLength(73); expect(EXIT[60][1]).toContain('--cacert'); });
  it('stays fast with odd input', () => {
    const t = performance.now();
    for (const s of ['{a,'.repeat(6000), '[1-'.repeat(6000), '%{'.repeat(9000), '%header{\\'.repeat(2000), ';type='.repeat(3000), '"\\'.repeat(9000), ':'.repeat(18000), 'a@'.repeat(9000), '/..'.repeat(6000), '&='.repeat(9000), ' '.repeat(18000), '-'.repeat(18000)]) {
      for (const o of ['header', 'form', 'write-out', 'url', 'data', 'data-urlencode', 'cookie', 'resolve', 'connect-to', 'proxy', 'variable', 'range', 'user']) readValue(o, `a=${s}`);
      hints(['-d', s, '-F', `a=${s}`, s]); requests(readArgs(['-F', `a=x${s}`, '--url-query', s, s]).args); explain(`curl '${s}'`, 'bash');
      for (const k of ['http', 'fetch', 'python'] as Target[]) try { convert(`curl -d '${s}' 'http://a/${s}'`, k); } catch { /* A clear message is fine. */ }
    }
    expect(performance.now() - t).toBeLessThan(6000);
  });
});

describe('curl in the toolbox', () => {
  it('splits words of Bash and Command Prompt', () => {
    expect(splitWords("curl $'a\\nb\\u0021' \"x\\\"$Y\" a\\ b 'c' | sh")).toEqual({ words: ['curl', 'a\nb!', 'x"$Y', 'a b', 'c'], variables: true });
    expect(splitWords('curl ^"http://a/?a=1^&b=2^" ^\n  --data-raw ^"^{^\\^"a^\\^":1^}^"').words).toEqual(['curl', 'http://a/?a=1&b=2', '--data-raw', '{"a":1}']);
    expect(() => splitWords("curl 'a")).toThrow('quote');
  });
  it('translates', () => {
    const c = `curl -X PATCH -u me:pw -H "X-B: it's" --json '{"a":"b"}' -m 3 -L https://a.org/x`;
    expect(convert(c, 'http').code).toBe('PATCH /x HTTP/1.1\nHost: a.org\nAuthorization: Basic bWU6cHc=\nUser-Agent: curl\nAccept: application/json\nContent-Type: application/json\nX-B: it\'s\nContent-Length: 9\n\n{"a":"b"}');
    expect(convert(c, 'fetch').code).toContain('signal: AbortSignal.timeout(3000)');
    expect(convert(c, 'python').code).toContain('auth=("me", "pw")');
    expect(convert(c, 'powershell').code).toContain("'X-B' = 'it''s'");
    expect(convert(c, 'config').code).toContain('json = "{\\"a\\":\\"b\\"}"');
    expect(convert('curl -F f=@a.txt https://a.org', 'python').code).toContain('("f", ("a.txt", open("a.txt", "rb")))');
    expect(convert('curl -H "A: $T" --http2 https://a.org', 'fetch').notes.join()).toMatch(/Variables.*--http2/);
    for (const s of ['wget x', 'curl', 'curl ftp://a.org', 'curl --nope https://a.org', 'curl https://a.org -d']) expect(() => readCommand(s)).toThrow();
  });
  const W: Wish = { method: '', url: 'https://a.org/z?a=1&b=2', headers: 'X-A: b c', kind: 'json', body: '{"a":"it\'s"}', follow: true, fail: false, save: '', timeout: '' };
  it('writes commands for each shell', () => {
    const one = (w: Partial<Wish>, s: Shell) => build({ ...W, ...w }, s).command.replace(/ [\\^`]\n {2}/g, ' ');
    expect(one({}, 'bash')).toBe(`curl -H 'X-A: b c' --json '{"a":"it'\\''s"}' -L 'https://a.org/z?a=1&b=2'`);
    expect(one({}, 'cmd')).toBe('curl -H "X-A: b c" --json "{\\"a\\":\\"it\'s\\"}" -L "https://a.org/z?a=1&b=2"');
    expect(one({}, 'powershell')).toBe(`'{"a":"it''s"}' | curl.exe -H 'X-A: b c' --json '@-' -L 'https://a.org/z?a=1&b=2'`);
    for (const w of [{}, { kind: 'form', body: 'a=1 2' }, { kind: 'upload', body: 'f=@a b.txt' }, { method: 'HEAD', kind: 'none' }] as Partial<Wish>[]) for (const s of ['bash', 'cmd'] as Shell[]) expect([s, said(one(w, s), s)]).toEqual([s, '']);
    for (const w of [{ url: 'a b' }, { body: '{' }, { headers: 'x' }, { kind: 'form', body: 'x' }, { timeout: 'x' }, { method: 'HEAD' }] as Partial<Wish>[]) expect(() => one(w, 'bash')).toThrow();
    for (const body of ['{"a":"x&y"}', '"%PATH%"']) expect(() => one({ body }, 'cmd')).toThrow('Command Prompt');
  });
  it('finds errors by number and word', () => {
    expect(findExit('curl: (60) SSL certificate problem').map(r => r.code)).toEqual([60]);
    expect(findExit('proxy').length).toBeGreaterThan(1);
  });
  it('has a cheat sheet without mistakes', () => {
    for (const x of cheats.find(c => c.id === 'curl')!.sections as { env?: Environment; title: string; blocks: { type: string; code?: string }[] }[]) for (const b of x.blocks) if (b.code) for (const l of b.code.split('\n')) expect([l, said(l, x.env)]).toEqual([l, '']);
  });
});
