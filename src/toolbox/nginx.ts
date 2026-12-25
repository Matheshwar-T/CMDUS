/** nginx helpers: writes a website, checks a configuration and finds the location for an address. Nothing is run. */
import type { Diagnostic } from '../engine/types';
import { nginx, placeIn, placeOf, readLocation, readNginx, sizeText, type Statement } from '../engine/nginx';

/* ---- Writing ---- */

export type SiteKind = 'static' | 'spa' | 'proxy' | 'balance' | 'php' | 'redirect';
export const SITE_KINDS: Record<SiteKind, string> = { static: 'Website with files', spa: 'App with one page (React, Vue)', proxy: 'Pass on to a program (reverse proxy)', balance: 'Spread over several servers', php: 'PHP website', redirect: 'Redirect to another website' };
export interface Site {
  kind: SiteKind; names: string; folder: string; target: string; to: string;
  https: boolean; websocket: boolean; compress: boolean; cache: boolean; password: boolean; upload: string;
}
export interface SiteFile { path: string; text: string; commands: string[] }

const NAME = /^(\*\.)?([a-z\d]([a-z\d-]{0,61}[a-z\d])?\.)*[a-z\d]([a-z\d-]{0,61}[a-z\d])?$/i;
const words = (s: string) => s.split(/[\s,]+/).filter(Boolean);
const quoted = (s: string) => /[\s;{}"'\\#]/.test(s) ? `"${s.replace(/["\\]/g, '\\$&')}"` : s;

function backend(s: string): { host: string; tls: boolean } {
  const m = /^(?:(https?):\/\/)?([a-z\d.-]+|\[[\da-f:]+\])(?::(\d{1,5}))?\/?$/i.exec(s);
  if (/^\d{1,5}$/.test(s)) return backend(`127.0.0.1:${s}`);
  if (!m || m[3] && (+m[3] < 1 || +m[3] > 65535)) throw new Error(`\`${s}\` is no address of a program. Write it like \`127.0.0.1:3000\`.`);
  return { host: `${m[2]}${m[3] ? `:${m[3]}` : ''}`, tls: m[1]?.toLowerCase() === 'https' };
}

export function writeSite(v: Site): SiteFile {
  const names = words(v.names);
  if (!names.length) throw new Error('Which name does the website have?');
  for (const n of names) if (!NAME.test(n)) throw new Error(`\`${n}\` is no name of a website. Write only the name, such as \`example.com\`.`);
  const first = names[0].replace(/^\*\./, ''), files = v.kind === 'static' || v.kind === 'spa' || v.kind === 'php', folder = v.folder.trim().replace(/(?<=.)\/+$/, '');
  if (files && !/^\/[^\n$]*$/.test(folder)) throw new Error('Write the full path of the folder, such as `/var/www/example.com`.');
  if (files && /^\/(etc|root|home|var|usr)?$/.test(folder)) throw new Error('Visitors could then see a whole folder of the system. Choose a folder that has only the website.');
  const upload = v.upload.trim();
  if (v.kind !== 'redirect' && upload && !sizeText(upload)) throw new Error('Write the size of uploads like `20m`.');
  const out: string[] = [], server: string[] = [], add = (...l: string[]) => server.push(...l.map(x => x && `    ${x}`));

  const proxied = v.kind === 'proxy' || v.kind === 'balance', group = `${first.replace(/[^a-z\d]+/gi, '_')}_servers`;
  let pass = '';
  if (v.kind === 'proxy') { const t = backend(v.target.trim()); pass = `${t.tls ? 'https' : 'http'}://${t.host}`; }
  if (v.kind === 'balance') {
    const list = words(v.target).map(backend);
    if (list.length < 2) throw new Error('Write at least two servers, one in each line.');
    if (list.some(x => x.tls !== list[0].tls)) throw new Error('Use either `http` or `https` for all servers.');
    pass = `${list[0].tls ? 'https' : 'http'}://${group}`;
    out.push(`upstream ${group} {`, '    least_conn;', ...list.map(x => `    server ${/:\d+$/.test(x.host) || !x.tls ? x.host : `${x.host}:443`};`), '}', '');
  }
  if (proxied && v.websocket) out.push('map $http_upgrade $connection_upgrade {', '    default upgrade;', '    ""      "";', '}', '');
  const to = v.to.trim().replace(/\/+$/, '');
  if (v.kind === 'redirect' && !/^https?:\/\/[^\s;{}"'$\\/]+$/.test(to)) throw new Error('Write the new address like `https://example.org`.');

  if (v.kind === 'redirect') add(`return 301 ${to}$request_uri;`);
  if (files) add(`root ${quoted(folder)};`, `index ${v.kind === 'php' ? 'index.php index.html' : 'index.html'};`);
  if (upload && v.kind !== 'redirect') add(`client_max_body_size ${upload};`);
  if (v.compress && v.kind !== 'redirect') add('', 'gzip on;', 'gzip_vary on;', 'gzip_min_length 1024;', ...(proxied ? ['gzip_proxied any;'] : []), 'gzip_types text/css text/plain text/javascript application/javascript application/json application/manifest+json image/svg+xml;');
  if (v.password && v.kind !== 'redirect') add('', 'auth_basic "Please log in";', `auth_basic_user_file /etc/nginx/${first}.htpasswd;`);
  // The first regular expression that fits wins, so this one stands before those for PHP and pictures.
  if (files) add('', '# Files such as .git and .env stay hidden.', 'location ~ /\\.(?!well-known) {', '    deny all;', '}');
  if (v.kind === 'static') add('', 'location / {', '    try_files $uri $uri/ =404;', '}');
  if (v.kind === 'spa') add('', 'location / {', '    try_files $uri $uri/ /index.html;', '}', '', '# Browsers always ask if there is a new version.', 'location = /index.html {', '    expires -1;', '}');
  if (v.kind === 'php') add('', 'location / {', '    try_files $uri $uri/ /index.php?$args;', '}', '', 'location ~ \\.php$ {', '    try_files $uri =404;', '    include fastcgi_params;', '    fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;', '    fastcgi_pass unix:/run/php/php-fpm.sock;', '}');
  if (files && v.cache) add('', 'location ~* \\.(css|js|png|jpe?g|gif|webp|avif|svg|ico|woff2?)$ {', '    expires 30d;', '    try_files $uri =404;', '}');
  if (proxied) add('', 'location / {', `    proxy_pass ${pass};`, '    proxy_http_version 1.1;', '    proxy_set_header Host $host;', '    proxy_set_header X-Real-IP $remote_addr;', '    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;', '    proxy_set_header X-Forwarded-Proto $scheme;', ...(v.websocket ? ['    proxy_set_header Upgrade $http_upgrade;', '    proxy_set_header Connection $connection_upgrade;', '    proxy_read_timeout 1h;'] : []), ...(pass.startsWith('https') ? ['    proxy_ssl_server_name on;'] : []), '}');
  if (server[0] === '') server.shift();

  const list = names.join(' ');
  if (v.https) {
    out.push('server {', '    listen 80;', '    listen [::]:80;', `    server_name ${list};`, '    return 301 https://$host$request_uri;', '}', '');
    out.push('server {', '    listen 443 ssl;', '    listen [::]:443 ssl;', '    http2 on;', `    server_name ${list};`, '', `    ssl_certificate /etc/letsencrypt/live/${first}/fullchain.pem;`, `    ssl_certificate_key /etc/letsencrypt/live/${first}/privkey.pem;`, '    ssl_protocols TLSv1.2 TLSv1.3;', '', ...server, '}');
  } else out.push('server {', '    listen 80;', '    listen [::]:80;', `    server_name ${list};`, '', ...server, '}');

  const path = `/etc/nginx/conf.d/${first}.conf`, wild = names.some(n => n.startsWith('*.'));
  return {
    path, text: out.join('\n'),
    commands: [
      ...(v.password && v.kind !== 'redirect' ? [`sudo htpasswd -c /etc/nginx/${first}.htpasswd alice`] : []),
      ...(v.https ? [wild ? `sudo certbot certonly --manual --preferred-challenges dns ${names.map(n => `-d '${n}'`).join(' ')}` : `sudo certbot certonly --nginx ${names.map(n => `-d ${n}`).join(' ')} --deploy-hook 'systemctl reload nginx'`] : []),
      `sudoedit ${path}`, 'sudo nginx -t', 'sudo systemctl reload nginx',
    ],
  };
}

/* ---- Checking ---- */

export interface Problem { line: number; text: string; severity: Diagnostic['severity']; message: string }
export function checkNginx(src: string): Problem[] {
  if (src.length > 200000) throw new Error('The text is too long.');
  const rank = { error: 0, warning: 1, info: 2 };
  return nginx(src).diagnostics.map(d => ({ line: src.slice(0, d.start).split('\n').length, text: src.slice(d.start, d.end).replace(/\s+/g, ' ').slice(0, 120), severity: d.severity, message: d.message })).sort((a, b) => rank[a.severity] - rank[b.severity] || a.line - b.line);
}

/* ---- Which location? ---- */

export type Test = (pattern: string, ignoreCase: boolean, text: string) => boolean;
export interface Found {
  path: string;
  server: string;
  location: string;
  line: number;
  steps: string[];
  /** File or address that nginx uses then. */
  result: string;
}

/** Path as nginx compares it: decoded, without arguments, `//` and `..`. */
export function cleanPath(url: string): string {
  const raw = url.replace(/[?#][\s\S]*$/, '') || '/';
  let s: string;
  try { s = decodeURIComponent(raw); } catch { throw new Error('The address has a wrong `%` code.'); }
  const parts: string[] = [], all = s.replace(/\/{2,}/g, '/').split('/');
  for (const p of all.slice(1)) { if (p === '..') { if (!parts.length) throw new Error('The address leaves the website. nginx answers with 400.'); parts.pop(); } else if (p !== '.') parts.push(p); }
  const end = /^\.{1,2}$/.test(all.at(-1)!) && parts.length ? '/' : '';
  return `/${parts.join('/')}${end}`;
}

const named = (list: Statement[], n: string) => list.filter(s => s.name.value === n);
const title = (s: Statement, src: string) => src.slice(s.start, s.open < 0 ? s.end : s.open).replace(/\s+/g, ' ').trim();

function pickServer(servers: Statement[], host: string, port: string, test: Test, steps: string[]): Statement {
  const ports = (s: Statement) => { const l = named(s.block ?? [], 'listen'); return l.length ? l : null; };
  const portOf = (l: Statement) => /(?:^|:)(\d+)$/.exec(l.args[0]?.value ?? '')?.[1] ?? '80';
  const open = servers.filter(s => { const l = ports(s); return l ? l.some(x => !x.args[0]?.value.startsWith('unix:') && portOf(x) === port) : port === '80'; });
  if (!open.length) throw new Error(`No server listens on port ${port}.`);
  const names = open.flatMap(s => { const n = named(s.block!, 'server_name').flatMap(x => x.args.map(w => w.value.toLowerCase())); return (n.length ? n : ['']).map(name => ({ s, name })); });
  const raw = open.flatMap(s => named(s.block!, 'server_name').flatMap(x => x.args.map(w => ({ s, name: w.value }))));
  const best = (l: { s: Statement; name: string }[]) => l.sort((a, b) => b.name.length - a.name.length)[0];
  const hit = names.find(x => x.name === host || x.name.startsWith('.') && x.name.slice(1) === host)
    ?? best(names.filter(x => /^\*?\./.test(x.name) && host.endsWith(x.name.replace(/^\*/, '')) && host.length > x.name.replace(/^\*/, '').length))
    ?? best(names.filter(x => x.name.endsWith('.*') && host.startsWith(x.name.slice(0, -1))))
    ?? raw.find(x => x.name.startsWith('~') && test(x.name.slice(1), true, host));
  if (hit) { steps.push(`The name \`${host}\` fits \`server_name ${hit.name}\` in line ${hit.s.line}.`); return hit.s; }
  const main = open.find(s => ports(s)?.some(l => portOf(l) === port && l.args.some(w => /^default(_server)?$/.test(w.value))));
  steps.push(main ? `No name fits \`${host}\`, so the server with \`default_server\` in line ${main.line} answers.` : `No name fits \`${host}\`, so the first server for port ${port} answers (line ${open[0].line}).`);
  return main ?? open[0];
}

/** Finds the location like nginx: longest beginning first, then regular expressions in order. */
export function findLocation(src: string, address: string, test: Test): Found {
  if (src.length > 200000) throw new Error('The text is too long.');
  const m = /^(?:(https?):\/\/([^/?#:]+|\[[^\]]+\])(?::(\d+))?)?([/?#][\s\S]*)?$/i.exec(address.trim());
  if (!m || !address.trim()) throw new Error('Write an address like `https://example.com/images/logo.png`, or only the path.');
  const { statements } = readNginx(src), steps: string[] = [], servers: Statement[] = [], root = placeOf(statements);
  const outer: Statement[][][] = [];
  const look = (list: Statement[], at: string, above: Statement[][]) => { for (const s of list) { if (s.name.value === 'server' && s.block && at === 'h') { servers.push(s); outer.push([list, ...above]); } else if (s.name.value === 'http' && s.block) look(s.block, placeIn('http', at), [list, ...above]); } };
  look(statements, root, []);
  const path = cleanPath(m[4] ?? '/');
  let block: Statement[], above: Statement[][] = [], server = '';
  if (!servers.length) { block = statements; if (!named(statements, 'location').length) throw new Error('There is no `server` and no `location` in this text.'); }
  else {
    const s = m[2] ? pickServer(servers, m[2].toLowerCase(), m[3] ?? (m[1].toLowerCase() === 'https' ? '443' : '80'), test, steps) : servers[0];
    if (!m[2] && servers.length > 1) steps.push(`Only a path was given, so CMDUS takes the first server (line ${s.line}).`);
    block = s.block!; above = outer[servers.indexOf(s)]; server = `line ${s.line}${named(block, 'server_name')[0] ? `: ${named(block, 'server_name')[0].args.map(w => w.value).join(' ')}` : ''}`;
  }
  if (path !== (m[4] ?? '/')) steps.push(`nginx compares the path \`${path}\`.`);
  if (servers.length) {
    const early = block.find(s => /^(return|rewrite)$/.test(s.name.value));
    if (early?.name.value === 'return') return { path, server, location: '', line: early.line, steps: [...steps, `\`return\` in line ${early.line} stands directly in the server. It answers before nginx looks at any location.`], result: `Answers with ${early.args.map(w => w.value).join(' ')}.` };
    if (early) steps.push(`\`rewrite\` in line ${early.line} runs before and can change the path. CMDUS does not follow it.`);
    if (named(block, 'if').length) steps.push('`if` in the server runs before the locations. CMDUS does not follow it.');
  }

  const chain: Statement[] = [];
  let slash: Statement | undefined;
  /** `true`: decided, regular expressions of outer blocks do not count any more. */
  const find = (list: Statement[], inside = ''): boolean => {
    const all = named(list, 'location').filter(s => s.block).map(s => ({ s, ...readLocation(s) })).filter(l => !/^[@$]/.test(l.path));
    const exact = all.find(l => l.sign === '=' && l.path === path);
    if (exact) { steps.push(`\`${title(exact.s, src)}\` is exactly this path. nginx looks no further.`); chain.push(exact.s); return true; }
    const long = all.filter(l => (l.sign === '' || l.sign === '^~') && path.startsWith(l.path)).sort((a, b) => b.path.length - a.path.length)[0];
    let stop = false;
    const prefix = all.filter(l => l.sign === '' || l.sign === '^~');
    if (!prefix.some(l => l.path === path)) slash = prefix.find(l => l.path === `${path}/` && l.s.block!.some(x => /^(proxy|fastcgi|uwsgi|scgi|grpc|memcached)_pass$/.test(x.name.value)))?.s;
    if (slash) { chain.push(slash); steps.push(`Only the \`/\` at the end is missing for \`${title(slash, src)}\`. nginx sends the visitor there with code 301.`); return true; }
    if (long) {
      steps.push(`\`${title(long.s, src)}\` is the longest beginning that fits${inside}.`);
      chain.push(long.s); stop = long.sign === '^~';
      if (named(long.s.block!, 'location').length && find(long.s.block!, ' inside it')) return true;
      if (stop) steps.push('Because of `^~`, nginx does not check regular expressions.');
    }
    if (stop) return false;
    for (const l of all) if (l.sign.startsWith('~')) {
      const yes = test(l.path, l.sign === '~*', path);
      if (!yes) continue;
      steps.push(`The regular expression \`${title(l.s, src)}\` in line ${l.s.line} fits and wins${long ? ' over the beginning' : ''}.`);
      if (long) while (chain.length && !list.includes(chain.at(-1)!)) chain.pop();
      if (long) chain.pop();
      chain.push(l.s); find(l.s.block!, ' inside it');
      return true;
    }
    if (all.some(l => l.sign.startsWith('~'))) steps.push(`No regular expression fits${inside}.`);
    return false;
  };
  find(block);
  const last = chain.at(-1);
  if (!last) steps.push('No location fits. The settings of the server apply.');
  const levels = [...[...chain].reverse().map(s => s.block!), block, ...above];
  return { path, server, location: last ? title(last, src) : '', line: last?.line ?? 0, steps, result: slash ? `Answers with 301 ${path}/.` : outcome(levels, last, path) };
}

function outcome(levels: Statement[][], last: Statement | undefined, path: string): string {
  const own = last?.block ?? [], value = (n: string) => named(own, n)[0]?.args.map(w => w.value).join(' ');
  const ret = value('return');
  if (ret) return `Answers with ${ret}.`;
  const pass = value('proxy_pass') ?? value('fastcgi_pass') ?? value('uwsgi_pass') ?? value('scgi_pass') ?? value('grpc_pass');
  if (pass) {
    const m = /^(https?:\/\/(?:unix:[^:]+:|[^/]+))(\/.*)$/.exec(pass), l = readLocation(last!);
    if (pass.includes('$') || !value('proxy_pass')) return `Goes to ${pass}`;
    return `Goes to ${m && !l.sign.startsWith('~') ? `${m[1]}${m[2]}${path.slice(l.path.length)}` : `${pass}${path}`}`;
  }
  const alias = value('alias'), l = last && readLocation(last);
  if (alias && l) return l.sign.startsWith('~') ? `File: ${alias}` : `File: ${alias}${path.slice(l.path.length)}`;
  const root = levels.map(b => named(b, 'root')[0]).find(Boolean)?.args[0]?.value;
  return root ? `File: ${root.replace(/\/$/, '')}${path}` : `File: ${path} in the default folder of nginx`;
}
