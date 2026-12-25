import { describe, expect, it } from 'vitest';
import sheets from '../data/cheatsheets.json';
import { explain } from '../src/engine/explain';
import { detect } from '../src/engine/detect';
import { looksLikeNginx, sizeText, timeText } from '../src/engine/nginx';
import { SITE_KINDS, checkNginx, cleanPath, findLocation, writeSite, type Site, type SiteKind } from '../src/toolbox/nginx';
import type { SyntaxNode } from '../src/engine/types';

const all = (nodes: SyntaxNode[]): SyntaxNode[] => nodes.flatMap(n => [n, ...all(n.children)]);
const hints = (src: string) => explain(src, 'nginx').diagnostics.map(d => d.message).join('\n');
const inServer = (s: string) => `server {\n    listen 80;\n    server_name a.com;\n    ${s}\n}`;

describe('nginx configuration', () => {
  it('explains directives, values and variables', () => {
    const src = inServer('client_max_body_size 20m;\n    location ~* \\.(png|jpg)$ { expires 30d; }\n    lisen 1;');
    const nodes = all(explain(src, 'nginx').nodes);
    for (const n of nodes) expect(n.raw).toBe(src.slice(n.start, n.end));
    expect(nodes.some(n => n.raw.startsWith('client_max_body_size') && n.confidence !== 'unknown')).toBe(true);
    expect(nodes.some(n => n.raw.includes('lisen') && n.confidence === 'unknown')).toBe(true);
    expect(sizeText('20m')).toBeTruthy(); expect(sizeText('20MB')).toBeFalsy(); expect(timeText('30d')).toBeTruthy();
  });
  it('recognizes a configuration', () => {
    expect(detect(inServer('root /srv;'))[0].env).toBe('nginx');
    expect(detect('sudo nginx -t')[0].env).toBe('bash');
  });
  it('finds mistakes', () => {
    expect(hints(inServer('root /srv\n    index a.html;'))).toMatch(/;/);
    expect(hints(inServer('lisen 80;'))).toContain('listen');
    expect(hints(inServer('gzip yes;'))).toMatch(/on/);
    expect(hints(inServer('location /img { alias /data/img/; }'))).toMatch(/slash|\//);
    expect(hints(inServer('proxy_set_header Host $hostt;'))).toContain('$host');
    expect(hints('server {\n listen 80;')).toMatch(/\}/);
  });
  it('gives no wrong hints for its own cheat sheet', () => {
    const sheet = sheets.find(s => s.id === 'nginx')! as unknown as { sections: { env?: string; blocks: { type: string; code?: string }[] }[] };
    const codes = sheet.sections.filter(s => s.env === 'nginx').flatMap(s => s.blocks.filter(b => b.type === 'code').map(b => b.code!));
    expect(codes.length).toBeGreaterThan(10);
    for (const c of codes) expect(checkNginx(c).filter(p => p.severity !== 'info'), c).toEqual([]);
  });
  it('recognizes other text fast', () => {
    for (const start of ['', 'location ', 'if ($a', 'root a;\n']) for (const part of [' ', '\n', 'location  ', 'if ($a ', 'a ']) {
      const at = Date.now(); looksLikeNginx(start + part.repeat(100000 / part.length));
      expect(Date.now() - at, start + part).toBeLessThan(500);
    }
  });
  it('stays fast and exact with hostile text', () => {
    for (const src of ['{'.repeat(20000), 'a '.repeat(20000), '"'.repeat(20001), '"'.repeat(60000), `location ~ ${'('.repeat(5000)} {`, '${'.repeat(10000), '#'.repeat(20000), '\\'.repeat(20001)]) {
      const at = Date.now(), r = explain(src, 'nginx');
      expect(Date.now() - at).toBeLessThan(3000);
      for (const n of all(r.nodes)) expect(n.raw).toBe(src.slice(n.start, n.end));
    }
  });
});

describe('nginx commands', () => {
  it.each(['sudo nginx -t', 'nginx -s reload', 'nginx -g "daemon off;"', 'htpasswd -cB -C 10 /etc/nginx/.htpasswd alice', 'certbot certonly --webroot -w /var/www -d a.com', 'certbot renew --dry-run'])('knows %s', c => {
    expect(all(explain(c, 'bash').nodes).filter(n => n.confidence === 'unknown')).toEqual([]);
  });
});

const site: Site = { kind: 'static', names: 'example.com', folder: '/var/www/example.com', target: '127.0.0.1:3000', to: 'https://example.org', https: true, websocket: true, compress: true, cache: true, password: true, upload: '20m' };
describe('nginx writer', () => {
  it.each(Object.keys(SITE_KINDS) as SiteKind[])('writes %s without mistakes', kind => {
    for (const https of [true, false]) expect(checkNginx(writeSite({ ...site, kind, https, target: kind === 'balance' ? '10.0.0.1:80 10.0.0.2:80' : '3000' }).text).filter(p => p.severity !== 'info')).toEqual([]);
  });
  it('keeps hidden files hidden, also pictures and scripts in them', () => {
    for (const kind of ['static', 'spa', 'php'] as SiteKind[]) expect(findLocation(writeSite({ ...site, kind, https: false }).text, '/.git/a.js', test).location).toContain('well-known');
  });
  it('refuses text that would break out', () => {
    for (const bad of [{ names: 'a.com;' }, { names: '' }, { folder: '/etc' }, { folder: 'www' }, { folder: '/a$b' }, { upload: '1m;' }]) expect(() => writeSite({ ...site, ...bad })).toThrow();
    expect(() => writeSite({ ...site, kind: 'proxy', target: 'a; b' })).toThrow();
    expect(() => writeSite({ ...site, kind: 'redirect', to: 'https://a;b' })).toThrow();
    expect(writeSite({ ...site, folder: '/a"b;' }).text).toContain('root "/a\\"b;";');
  });
});

const test = (p: string, i: boolean, s: string) => new RegExp(p, i ? 'i' : '').test(s);
describe('nginx location', () => {
  const config = `server {
    listen 80 default_server;
    server_name example.com *.example.org;
    root /var/www;
    location / { try_files $uri =404; }
    location = / { return 200 home; }
    location /images/ { location ~ \\.gif$ { root /gif; } }
    location ^~ /download/ { root /srv; }
    location ~* \\.(png|jpg)$ { expires 7d; }
    location /api/ { proxy_pass http://127.0.0.1:3000/; }
}
server { listen 80; server_name a.com; return 301 https://a.com$request_uri; }`;
  it.each([
    ['http://example.com/', 'location = /', '200 home'],
    ['http://example.com/images/a.PNG', 'location ~* \\.(png|jpg)$', '/var/www/images/a.PNG'],
    ['http://example.com/images/a.gif', 'location ~ \\.gif$', '/gif/images/a.gif'],
    ['http://example.com/download/a.png', 'location ^~ /download/', '/srv/download/a.png'],
    ['http://x.example.org/api/users?a=1', 'location /api/', 'http://127.0.0.1:3000/users'],
    ['http://example.com/api', 'location /api/', '301 /api/'],
    ['http://nobody.net/x', 'location /', '/var/www/x'],
    ['http://a.com/x', '', '301 https://a.com'],
  ])('answers %s', (url, location, result) => {
    const f = findLocation(config, url, test);
    expect(f.location).toBe(location); expect(f.result).toContain(result);
  });
  it('cleans the path like nginx', () => {
    expect(cleanPath('/a/../b//c%20d?x=1')).toBe('/b/c d');
    expect(() => cleanPath('/a/../../b')).toThrow(); expect(() => cleanPath('/%zz')).toThrow();
    expect(() => findLocation(config, 'http://example.com:81/', test)).toThrow();
  });
});
