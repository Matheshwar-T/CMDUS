/** Knowledge about curl: its command line, the request that it sends, and the values of its options. Nothing is sent. */
import { lookup } from '../knowledge/core';
import type { OptionSpec } from '../knowledge/schema';
import type { Part, Reading } from './mode';

const code = (s: string) => `\`${s.replace(/`/g, "'").slice(0, 80)}\``;
const own = <T,>(t: Record<string, T>, k: string): T | undefined => (Object.hasOwn(t, k) ? t[k] : undefined);

export interface Arg { /** Long name without dashes, or `url` for a plain word. */ name: string; value?: string; off?: boolean; expand?: boolean; /** Place of the option and of its value among the words. */ at: number; valueAt?: number; plain?: boolean; short?: string }
export interface Line { args: Arg[]; unknown: { at: number; text: string }[]; missing: Arg[] }

let table: Map<string, { name: string; takes: boolean; optional: boolean }> | undefined;
function options() {
  if (table) return table;
  table = new Map();
  for (const o of lookup('curl', 'bash')?.options ?? [] as OptionSpec[]) {
    const long = o.flags.find(f => f.startsWith('--'))!.slice(2);
    for (const f of o.flags) table.set(f, { name: long, takes: !!o.arg, optional: !!o.optionalValue });
  }
  return table;
}

/** Splits the words after `curl` into options and URLs, in the way curl does. */
export function readArgs(words: string[]): Line {
  const t = options(), out: Line = { args: [], unknown: [], missing: [] };
  let ended = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const take = (a: Arg, optional: boolean) => {
      if (i + 1 < words.length) { a.value = words[++i]; a.valueAt = i; } else if (!optional) out.missing.push(a);
      out.args.push(a);
    };
    if (ended || !w.startsWith('-') || w === '-') { out.args.push({ name: 'url', value: w, at: i, valueAt: i, plain: true }); continue; }
    if (w === '--') { ended = true; continue; }
    if (w.startsWith('--')) {
      const eq = w.indexOf('='), flag = eq > 0 ? w.slice(0, eq) : w, expand = flag.startsWith('--expand-'), base = expand ? `--${flag.slice(9)}` : flag;
      const o = t.get(base), off = !o && base.startsWith('--no-') ? t.get(`--${base.slice(5)}`) : undefined, on = !o && !off ? t.get(`--no-${base.slice(2)}`) : undefined;
      if (off && !off.takes) out.args.push({ name: off.name, off: true, at: i });
      else if (on && !on.takes) out.args.push({ name: on.name, off: true, at: i });
      else if (!o) out.unknown.push({ at: i, text: w });
      else if (!o.takes) out.args.push({ name: o.name, at: i });
      else if (eq > 0) out.args.push({ name: o.name, value: w.slice(eq + 1), at: i, valueAt: i, expand });
      else take({ name: o.name, at: i, expand }, o.optional);
      continue;
    }
    for (let k = 1; k < w.length; k++) {
      const o = t.get(`-${w[k]}`);
      if (!o) { out.unknown.push({ at: i, text: `-${w[k]}` }); break; }
      if (!o.takes) { out.args.push({ name: o.name, at: i, short: w[k] }); continue; }
      if (k + 1 < w.length) out.args.push({ name: o.name, value: w.slice(k + 1), at: i, valueAt: i, short: w[k] });
      else take({ name: o.name, at: i, short: w[k] }, o.optional);
      break;
    }
  }
  return out;
}

export interface FormPart { name: string; value?: string; file?: string; textFile?: string; type?: string; filename?: string }
export interface Request {
  method: string; urls: string[]; headers: [string, string][]; body?: string;
  /** The body, or a part of it, comes from these files. */
  files: string[]; form?: FormPart[]; follow: boolean; insecure: boolean; user?: string; timeout?: string; proxy?: string; outputs: string[]; compressed: boolean;
  /** Options that change how curl works and are not part of the request. */
  other: string[];
}

const utf8 = (s: string) => [...new TextEncoder().encode(s)];
/** Encoding of `--data-urlencode`: a space becomes `+` in the body, and only letters, digits and `-._~` stay. */
export const encode = (s: string) => utf8(s).map(b => { const c = String.fromCharCode(b); return /[A-Za-z0-9._~-]/.test(c) ? c : c === ' ' ? '+' : `%${b.toString(16).toUpperCase().padStart(2, '0')}`; }).join('');
export const base64 = (s: string) => btoa(utf8(s).map(b => String.fromCharCode(b)).join(''));

const fileText = (f: string) => `<contents of ${f === '-' ? 'the standard input' : f}>`;
/** `name=text`, `=text`, `text`, `@file` or `name@file` of --data-urlencode. */
function encoded(v: string, files: string[]): string {
  const m = /^([^=@]*)([=@])([^]*)$/.exec(v);
  if (!m) return encode(v);
  if (m[2] === '@') { files.push(m[3]); return `${m[1] ? `${m[1]}=` : ''}${fileText(m[3])}`; }
  return `${m[1] ? `${m[1]}=` : ''}${encode(m[3])}`;
}

/** Reads a part of a form: `name=text`, `name=@file;type=image/png` or `name=<file`. */
export function readPart(v: string, plain = false): FormPart | undefined {
  const eq = v.indexOf('=');
  if (eq < 0) return undefined;
  const name = v.slice(0, eq);
  let rest = v.slice(eq + 1);
  if (plain) return { name, value: rest };
  const part: FormPart = { name }, kind = /^[@<]/.exec(rest)?.[0];
  if (kind) rest = rest.slice(1);
  const word = (s: string): [string, string] => {
    if (s[0] === '"') { const m = /^"((?:[^"\\]|\\[^])*)"/.exec(s); if (m) return [m[1].replace(/\\(["\\])/g, '$1'), s.slice(m[0].length)]; }
    const end = s.indexOf(';');
    return end < 0 ? [s, ''] : [s.slice(0, end), s.slice(end)];
  };
  let [text, more] = word(rest);
  const extra = /^;\s*(type|filename|encoder|headers)=/;
  // A semicolon that starts no known word belongs to the text.
  while (more && !extra.test(more) && !kind) { const [a, b] = word(more.slice(1)); text += `;${a}`; more = b; }
  for (let m; (m = extra.exec(more));) {
    let [a, b] = word(more.slice(m[0].length));
    if (m[1] === 'type') while (b && !extra.test(b)) { const [c, d] = word(b.slice(1)); a += `;${c}`; b = d; }
    if (m[1] === 'type') part.type = a; else if (m[1] === 'filename') part.filename = a;
    more = b;
  }
  if (kind === '@') { part.file = text; part.filename ??= text.replace(/^.*[\\/]/, ''); } else if (kind) part.textFile = text; else part.value = text;
  return part;
}

/** Adds the protocol that curl would guess. */
export function withScheme(url: string): string {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) return url;
  const m = /^(dict|ftp|imap|ldap|pop3|smtp)\./i.exec(url);
  return `${m ? m[1].toLowerCase() : 'http'}://${url}`;
}

/** Splits a URL by hand, so that `{a,b}`, `[1-9]` and `$name` in it do no harm. */
export function splitUrl(url: string) {
  const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(?:([^/?#@]*)@)?(\[[^\]/]*\]|[^/?#:]*)(?::([^/?#]*))?([^?#]*)(\?[^#]*)?(#[^]*)?$/i.exec(url);
  return m && { scheme: m[1], login: m[2], host: m[3], port: m[4], path: m[5], query: m[6], hash: m[7] };
}
function squash(path: string): string {
  const out: string[] = [], parts = path.split('/').slice(1);
  parts.forEach((p, i) => { const q = p.replace(/%2e/gi, '.'), last = i === parts.length - 1; if (q === '..') { out.pop(); if (last) out.push(''); } else if (q === '.') { if (last) out.push(''); } else out.push(p); });
  return `/${out.join('/')}`;
}

/** The request that curl would send first, for each part between `--next`. */
export function requests(args: Arg[]): Request[] {
  const groups: Arg[][] = [[]];
  for (const a of args) if (a.name === 'next') groups.push([]); else groups[groups.length - 1].push(a);
  return groups.map(g => {
    const get = (n: string) => g.filter(a => a.name === n), last = (n: string) => get(n).at(-1), on = (n: string) => { const a = last(n); return !!a && !a.off; };
    const files: string[] = [], pieces: string[] = [], headers: [string, string][] = [], form: FormPart[] = [];
    let body: string | undefined, json = false;
    for (const a of g) {
      const v = a.value ?? '';
      if (/^(data|data-ascii|data-binary|data-raw|data-urlencode|json)$/.test(a.name)) {
        let piece = v;
        if (a.name === 'data-urlencode') piece = encoded(v, files);
        else if (a.name !== 'data-raw' && v.startsWith('@')) { files.push(v.slice(1)); piece = fileText(v.slice(1)); }
        json ||= a.name === 'json';
        body = body === undefined ? piece : a.name === 'json' ? body + piece : `${body}&${piece}`;
      } else if (a.name === 'form' || a.name === 'form-string') { const p = readPart(v, a.name === 'form-string'); if (p) form.push(p); }
      else if (a.name === 'url-query') pieces.push(v.startsWith('+') ? v.slice(1) : encoded(v, files));
    }
    const upload = last('upload-file')?.value, head = on('head'), viaGet = on('get');
    if (viaGet && body !== undefined) { pieces.unshift(body); body = undefined; }
    const custom = get('header').map(a => a.value ?? ''), set = (k: string, v: string) => headers.push([k, v]);
    const named = (k: string) => custom.some(h => new RegExp(`^${k}\\s*[:;]`, 'i').test(h));
    let user = last('user')?.value;
    const urls = get('url').map(a => {
      const u = splitUrl(withScheme(a.value ?? ''));
      if (!u) return a.value ?? '';
      if (u.login && user === undefined) { try { user = decodeURIComponent(u.login); } catch { user = u.login; } }
      let path = u.path || '/';
      if (!on('path-as-is')) path = squash(path);
      const bare = !u.query || u.query === '?', named = !!upload && bare && path.endsWith('/');
      if (upload && bare && path.endsWith('/')) path += encodeURIComponent(upload.replace(/^.*[\\/]/, ''));
      const query = [...(u.query && u.query.length > 1 ? [u.query.slice(1)] : []), ...pieces].join('&');
      return `${u.scheme}://${u.host}${u.port ? `:${u.port}` : ''}${path}${query || u.query && !named ? `?${query}` : ''}`;
    });
    const token = last('oauth2-bearer')?.value, other = [...new Set(g.filter(a => (on('digest') || on('ntlm') || on('negotiate') || on('anyauth')) && /^(digest|ntlm|negotiate|anyauth)$/.test(a.name) || /^(cert|key|aws-sigv4|config|netrc|netrc-file|variable|http2|http3|http1\.0|resolve|connect-to|unix-socket|cookie-jar|retry|limit-rate|parallel|continue-at|time-cond|request-target|etag-compare)$/.test(a.name) || a.expand).map(a => a.name))];
    if (token !== undefined) set('Authorization', `Bearer ${token}`);
    else if (user !== undefined && !other.some(o => /^(digest|ntlm|negotiate|anyauth|aws-sigv4)$/.test(o))) set('Authorization', `Basic ${base64(user.includes(':') ? user : `${user}:`)}`);
    const sends = body !== undefined || upload !== undefined;
    // With a body, the range says which part of the file is sent.
    if (last('range')?.value && !form.length) set(sends ? 'Content-Range' : 'Range', sends ? `bytes ${last('range')!.value}/${body !== undefined && !files.length ? utf8(body).length : '*'}` : `bytes=${last('range')!.value}`);
    const agent = last('user-agent');
    if (!agent || agent.value) set('User-Agent', agent?.value ?? 'curl');
    set('Accept', json ? 'application/json' : '*/*');
    if (on('compressed')) set('Accept-Encoding', 'deflate, gzip, br, zstd');
    if (last('referer')?.value) set('Referer', last('referer')!.value!.replace(/;auto$/, ''));
    const jar = get('cookie').map(a => a.value ?? ''), cookies = jar.filter(c => c.includes('='));
    if (cookies.length) set('Cookie', cookies.join('; '));
    files.push(...jar.filter(c => c && !c.includes('=')));
    if (json) set('Content-Type', 'application/json');
    else if (body !== undefined) set('Content-Type', 'application/x-www-form-urlencoded');
    else if (form.length) set('Content-Type', 'multipart/form-data');
    const kept = headers.filter(([k]) => !named(k));
    for (const h of custom) {
      if (h.startsWith('@')) { files.push(h.slice(1)); continue; }
      const m = /^([^:;]+?)\s*(?::([^]*)|;\s*)$/.exec(h);
      if (m && (m[2] === undefined || m[2].trim())) kept.push([m[1], (m[2] ?? '').trim()]);
    }
    if (upload !== undefined) files.push(upload);
    const method = last('request')?.value || (head ? 'HEAD' : upload !== undefined ? 'PUT' : body !== undefined || form.length ? 'POST' : 'GET');
    return { method, urls, headers: kept, body: upload !== undefined ? fileText(upload) : body, files, form: form.length ? form : undefined, follow: on('location') || on('follow') || on('location-trusted'), insecure: on('insecure'), user, timeout: last('max-time')?.value, proxy: last('proxy')?.value, outputs: get('output').map(a => a.value ?? ''), compressed: on('compressed'), other };
  });
}

const HEADERS: Record<string, string> = {
  accept: 'Kinds of content that the client wants.', 'accept-encoding': 'Compressions that the client can unpack. With `--compressed`, curl unpacks them too.', 'accept-language': 'Languages that the client wants.',
  authorization: 'Login for the server.', 'cache-control': 'Rules for stored copies.', connection: 'Keeps the connection open or closes it.', 'content-type': 'Kind of the data that is sent.', 'content-length': 'Length of the data. curl counts it by itself.',
  'content-encoding': 'Compression of the data that is sent.', cookie: 'Cookies for the server. `-b` does the same.', host: 'Name of the site that the server should use. Good for tests with an IP address.', origin: 'Site that a browser request comes from (CORS).', referer: 'Page that the request comes from. `-e` does the same.',
  'user-agent': 'Name of the client. `-A` does the same.', 'if-none-match': 'Sends the content only if its ETag is a different one.', 'if-modified-since': 'Sends the content only if it is newer than this date.', 'if-match': 'Changes something only if its ETag is still this one.', range: 'Part of the file. `-r` does the same.',
  'x-forwarded-for': 'Address of the real client behind a proxy.', 'x-requested-with': 'Often marks requests from JavaScript.', 'x-api-key': 'Often holds a key for the API.', 'transfer-encoding': '`chunked` sends the data in pieces without a known length.', expect: '`Expect:` with nothing behind it stops curl from waiting for the answer 100.',
  'access-control-request-method': 'Question of a browser before the real request (CORS).', 'access-control-request-headers': 'Question of a browser before the real request (CORS).', 'idempotency-key': 'Often keeps the server from doing the same request twice.', upgrade: 'Asks for a different protocol, such as WebSocket.', 'proxy-authorization': 'Login for the proxy.',
};
const TYPES: Record<string, string> = { 'application/json': 'JSON', 'application/x-www-form-urlencoded': 'a web form', 'multipart/form-data': 'a form with parts', 'text/plain': 'plain text', 'text/html': 'HTML', 'application/xml': 'XML', 'text/xml': 'XML', 'application/octet-stream': 'any bytes', 'text/csv': 'CSV', 'application/graphql': 'GraphQL', 'application/x-ndjson': 'one JSON value per line', 'application/pdf': 'PDF', 'image/png': 'a PNG image', 'image/jpeg': 'a JPEG image', 'text/event-stream': 'a stream of events' };

/** Values that curl fills in after `-w`. */
export const WRITE_OUT: Record<string, string> = {
  certs: 'Certificates of the server.', conn_id: 'Number of the connection.', content_type: 'Content type of the answer.', errormsg: 'Error message.', exitcode: 'Exit code of curl.', filename_effective: 'File that curl wrote to.', ftp_entry_path: 'First folder after the FTP login.', header_json: 'All headers of the answer as JSON.',
  http_code: 'Status code of the answer, for example 200.', response_code: 'Status code of the answer, for example 200.', http_connect: 'Status code of the proxy for `CONNECT`.', http_version: 'HTTP version that was used.', json: 'All values as JSON.', local_ip: 'Own IP address.', local_port: 'Own port.', method: 'Method of the last request.', num_certs: 'Number of certificates from the server.',
  num_connects: 'Number of new connections.', num_headers: 'Number of headers in the answer.', num_redirects: 'Number of redirects that were followed.', num_retries: 'Number of new tries.', onerror: 'What follows appears only after an error.', proxy_ssl_verify_result: 'Result of the certificate check of the proxy. 0 is good.', proxy_used: '1 if a proxy was used, else 0.',
  redirect_url: 'Address that a redirect would go to, without `-L`.', referer: 'Page that the request came from.', remote_ip: 'IP address of the server.', remote_port: 'Port of the server.', scheme: 'Protocol of the URL.', size_delivered: 'Bytes that were saved or shown.', size_download: 'Bytes that were downloaded, without headers.', size_header: 'Bytes of the headers.', size_request: 'Bytes that were sent in the request.', size_upload: 'Bytes that were uploaded.',
  speed_download: 'Average download speed in bytes per second.', speed_upload: 'Average upload speed in bytes per second.', ssl_verify_result: 'Result of the certificate check. 0 is good.', stderr: 'What follows goes to the error output.', stdout: 'What follows goes to the normal output.',
  time_namelookup: 'Seconds until the name was looked up (DNS).', time_connect: 'Seconds until the TCP connection stood.', time_appconnect: 'Seconds until TLS or SSH was ready.', time_pretransfer: 'Seconds until just before the transfer.', time_posttransfer: 'Seconds until the last byte was sent.', time_queue: 'Seconds in the queue.', time_redirect: 'Seconds for all redirects.', time_starttransfer: 'Seconds until the first byte of the answer.', time_total: 'Seconds for everything.',
  tls_earlydata: 'Bytes that were sent as early data of TLS 1.3.', urlnum: 'Number of the URL, from 0.', url_effective: 'Address that was fetched last.', url: 'Address that was fetched.', xfer_id: 'Number of the transfer.',
  ...Object.fromEntries(Object.entries({ scheme: 'Protocol', user: 'User', password: 'Password', options: 'Options', host: 'Host', port: 'Port', path: 'Path', query: 'Query', fragment: 'Fragment', zoneid: 'Zone' }).flatMap(([k, v]) => [[`url.${k}`, `${v} of the URL.`], [`urle.${k}`, `${v} of the URL that was fetched last.`]])),
};

/** Exit codes of curl. */
export const EXIT: Record<number, [string, string?]> = {
  0: ['Everything worked. HTTP errors such as 404 also end with 0, unless you use `-f`.'], 1: ['This curl does not know the protocol.', 'Check the start of the URL. `curl -V` lists the protocols.'], 2: ['curl could not start, often because of a wrong option.', 'Read the message. `curl --help all` lists the options.'], 3: ['The URL is not written correctly.', 'Put the URL in quotes. Write spaces as `%20`. Use `-g` if it contains `[]` or `{}`.'],
  4: ['This curl was built without a feature that you need.', '`curl -V` lists the features.'], 5: ['The name of the proxy was not found.', 'Check `-x` and the variables `http_proxy` and `https_proxy`.'], 6: ['The name of the server was not found.', 'Check the spelling, the network and DNS: `nslookup example.com`.'], 7: ['No connection to the server.', 'Does the server run, on this port? Is there a firewall? `nc -vz example.com 443` tests the port.'],
  8: ['The answer of the server makes no sense.', 'Perhaps another protocol runs on this port.'], 9: ['FTP: login or folder refused.'], 10: ['FTP: the server could not connect back.'], 11: ['FTP: strange answer to the password.'], 12: ['FTP: the server did not connect back in time.', 'Try `--ftp-pasv`.'], 13: ['FTP: strange answer to passive mode.'], 14: ['FTP: strange answer 227.'], 15: ['FTP: the address in the answer 227 was not found.'],
  16: ['Error in HTTP/2.', 'Try `--http1.1`.'], 17: ['FTP: could not change to binary mode.'], 18: ['Only a part of the file arrived.', 'Go on with `-C -`, or use `--retry 3`.'], 19: ['FTP: the file could not be fetched.'], 21: ['A command after `-Q` failed.'], 22: ['The server answered with 400 or more, and `-f` was used.', '`--fail-with-body` also shows the answer.'], 23: ['curl could not write the output.', 'Is the disk full? May you write there? It also happens if the next program in a pipe ends early, such as `head`.'],
  25: ['The upload could not start.'], 26: ['A local file could not be read.', 'Check the name after `@`, `-T` or `-K`.'], 27: ['Not enough memory.'], 28: ['It took too long.', 'Check `-m` and `--connect-timeout`. A firewall that drops packets looks the same.'], 30: ['FTP: active mode failed.', 'Try `--ftp-pasv`.'], 31: ['FTP: the transfer could not go on in the middle.'], 33: ['The server cannot send only a part of the file.', 'Fetch the whole file without `-r` or `-C`.'], 34: ['Internal error with `POST`.'],
  35: ['The TLS connection failed.', 'Often, one side has only old versions of TLS, or the port speaks plain HTTP. `-v` shows more.'], 36: ['The transfer could not go on in the middle.'], 37: ['A `file://` address could not be read.'], 38: ['LDAP: login failed.'], 39: ['LDAP: search failed.'], 41: ['LDAP: a function is missing.'], 42: ['A program stopped the transfer.'], 43: ['Internal error.'], 45: ['The network interface could not be used.', 'Check `--interface`.'], 47: ['Too many redirects.', 'Often two addresses point to each other. `curl -sIL url` shows the way.'],
  48: ['The library does not know an option.'], 49: ['Wrong option for Telnet.'], 52: ['The server closed the connection without an answer.', 'Perhaps the server wants HTTPS, or it crashed.'], 53: ['Encryption engine not found.'], 54: ['The encryption engine cannot be the default.'], 55: ['Sending failed.'], 56: ['Receiving failed.', 'The connection broke. `--retry 3 --retry-all-errors` tries again.'], 58: ['Problem with your own certificate.', 'Check `--cert`, `--key` and the password.'], 59: ['The encryption method cannot be used.'],
  60: ['The certificate of the server could not be checked.', 'Is it out of date, for another name, or self-signed? Give its certificate with `--cacert`. `-k` only hides the problem.'], 61: ['Unknown compression in the answer.'], 63: ['The file is larger than `--max-filesize`.'], 64: ['TLS was required, but the server refused it.'], 65: ['The data could not be sent a second time.'], 66: ['The encryption engine did not start.'], 67: ['The server refused user or password.'], 68: ['TFTP: file not found.'], 69: ['TFTP: no permission.'], 70: ['TFTP: the disk of the server is full.'],
  71: ['TFTP: not allowed.'], 72: ['TFTP: unknown transfer.'], 73: ['The file already exists (TFTP).'], 74: ['TFTP: no such user.'], 77: ['The file with trusted certificates could not be read.', 'Check `--cacert` and the package `ca-certificates`.'], 78: ['The file in the URL does not exist.'], 79: ['Error in the SSH connection.'], 80: ['The TLS connection did not close correctly.'], 82: ['The list of revoked certificates could not be read.'], 83: ['The issuer of the certificate is not the right one.'], 84: ['FTP: `PRET` failed.'], 85: ['RTSP: numbers do not match.'], 86: ['RTSP: sessions do not match.'], 87: ['FTP: the list of files could not be read.'],
  88: ['FTP: a program reported an error.'], 89: ['No free connection.'], 90: ['The public key is not the one from `--pinnedpubkey`.'], 91: ['The OCSP answer is not valid.'], 92: ['Error in a stream of HTTP/2.', 'Try `--http1.1`.'], 93: ['Internal error: a function was called at the wrong place.'], 94: ['A login function reported an error.'], 95: ['Error in HTTP/3.', 'Try `--http2`.'], 96: ['The QUIC connection for HTTP/3 failed.', 'Networks often block UDP. Try `--http2`.'], 97: ['The connection with the proxy failed.'], 98: ['The server wants a certificate from you.', 'Use `--cert` and `--key`.'], 99: ['Waiting for the network failed.'], 100: ['A value is too large.'], 101: ['Encrypted Client Hello was required, but it failed.'],
};

const at = (parts: Part[], start: number, end: number, text: string) => { if (end > start) parts.push({ start, end, text }); };

export function readHeader(v: string): Reading {
  if (v.startsWith('@')) return { text: `Reads headers from ${v === '@-' ? 'the standard input' : code(v.slice(1))}, one per line.` };
  const m = /^([^:;]+)(:|;)([^]*)$/.exec(v);
  if (!m) return { text: '', error: `A header needs a colon after its name: ${code(`${v.trim().split(/\s+/)[0] || 'Name'}: value`)}. curl leaves this one out.` };
  const name = m[1].trim(), value = m[3].trim(), about = own(HEADERS, name.toLowerCase()), parts: Part[] = [], start = v.length - m[3].trimStart().length;
  at(parts, 0, m[1].length, about ?? 'Name of the header.');
  if (m[2] === ';') return value ? { text: '', error: `Write a colon after the name: ${code(`${name}: ${value}`)}.` } : { text: `Sends ${code(name)} with an empty value.`, parts };
  if (!value) return { text: `Removes the header ${code(name)} that curl would send.`, parts };
  const low = name.toLowerCase(), type = own(TYPES, value.split(';')[0].trim().toLowerCase()), scheme = /^(\w+)\s/.exec(value)?.[1].toLowerCase();
  const meaning = /^(content-type|accept)$/.test(low) ? (type ? `${type[0].toUpperCase()}${type.slice(1)}.` : value === '*/*' ? 'Everything.' : '')
    : low === 'authorization' ? (scheme === 'bearer' ? 'Bearer: a token. Whoever has it is logged in.' : scheme === 'basic' ? 'Basic: user and password in Base64. This is not encryption.' : scheme === 'digest' ? 'Digest login.' : '') : '';
  at(parts, start, v.trimEnd().length, meaning || 'Value of the header.');
  return { text: `Header ${code(name)}.${about ? ` ${about}` : ''}${meaning ? ` ${meaning}` : ''}`, parts };
}

export function readWriteOut(v: string): Reading {
  if (v.startsWith('@')) return { text: `Reads the text from ${v === '@-' ? 'the standard input' : code(v.slice(1))}.` };
  const parts: Part[] = [], bad: string[] = [];
  for (const m of v.matchAll(/%(?:\{([^{}]{0,100})\}|(header|output|time)\{((?:[^}\\]|\\[^]){0,300})\}|%)|\\[nrt]/g)) {
    let text = '';
    if (m[0] === '%%') text = 'A percent sign.';
    else if (m[0][0] === '\\') text = m[0] === '\\n' ? 'Line break.' : m[0] === '\\t' ? 'Tab.' : 'Carriage return.';
    else if (m[2]) text = m[2] === 'header' ? `Value of the header ${code(m[3].split(':')[0])} in the answer.` : m[2] === 'output' ? `What follows goes to the file ${code(m[3].replace(/^>>/, ''))}${m[3].startsWith('>>') ? ', at its end' : ''}.` : 'The time now, in UTC.';
    else text = own(WRITE_OUT, m[1]) ?? '';
    if (!text) { bad.push(m[0]); continue; }
    at(parts, m.index, m.index + m[0].length, text);
  }
  if (bad.length) return { text: '', error: `curl does not know ${code(bad[0])}${/code|status/.test(bad[0]) ? `. The status code is ${code('%{http_code}')}` : ''}.`, parts };
  return { text: parts.length ? 'Names in `%{…}` are filled in.' : 'Fixed text.', parts };
}

export function readForm(v: string): Reading {
  const p = readPart(v);
  if (!p) return { text: '', error: `A part of a form needs a name: ${code(`name=${v}`)}.` };
  const parts: Part[] = [], eq = v.indexOf('=');
  at(parts, 0, eq, 'Name of the field.');
  const first = p.file !== undefined || p.textFile !== undefined ? 2 : 1, end = v.slice(eq).search(/;\s*(?:type|filename|encoder|headers)=/);
  at(parts, eq + 1, end < 0 ? v.length : eq + end, p.file !== undefined ? 'File that is attached.' : p.textFile !== undefined ? 'File with the text.' : 'Text.');
  if (end >= 0) for (const m of v.slice(eq + end).matchAll(/;\s*((type|filename|encoder|headers)=[^;]*)/g)) at(parts, eq + end + m.index + m[0].indexOf(m[1]), eq + end + m.index + m[0].length, { type: 'Content type of this part.', filename: 'File name that the server sees.', encoder: 'Encoding of this part.', headers: 'Extra header of this part.' }[m[2]]!);
  if (first === 2 && !(p.file ?? p.textFile)) return { text: '', error: 'The name of the file is missing.', parts };
  return { text: p.file !== undefined ? `Attaches ${p.file === '-' ? 'the standard input' : code(p.file)} as the field ${code(p.name)}${p.type ? `, as ${code(p.type)}` : ''}${p.filename && p.filename !== p.file ? `. The server sees the name ${code(p.filename)}` : ''}.` : p.textFile !== undefined ? `The field ${code(p.name)} gets the text from ${code(p.textFile)}.` : `The field ${code(p.name)} gets this text.`, parts };
}

/** Fields of a web form or a query: `a=1&b=2`. */
function fields(v: string, from: number, parts: Part[]) {
  let pos = from;
  for (const f of v.split('&').slice(0, 60)) {
    const eq = f.indexOf('=');
    if (eq > 0) { at(parts, pos, pos + eq, 'Name.'); at(parts, pos + eq + 1, pos + f.length, 'Value.'); } else at(parts, pos, pos + f.length, 'Name without a value.');
    pos += f.length + 1;
  }
}

export function readData(name: string, v: string): Reading {
  const parts: Part[] = [];
  if (name === 'data-urlencode' || name === 'url-query') {
    if (name === 'url-query' && v.startsWith('+')) return { text: 'Goes into the URL as it is.' };
    const files: string[] = [], text = encoded(v, files), m = /^([^=@]*)([=@])/.exec(v);
    if (m) { at(parts, 0, m[1].length, 'Name. curl does not encode it.'); at(parts, m[0].length, v.length, m[2] === '@' ? 'File with the value.' : 'Value. curl encodes it.'); }
    return { text: files.length ? `Reads ${files[0] === '-' ? 'the standard input' : code(files[0])} and encodes it.` : `Sent as ${code(text)}.`, parts };
  }
  if (name !== 'data-raw' && v.startsWith('@')) return { text: `Reads the data from ${v === '@-' ? 'the standard input' : code(v.slice(1))}${/^data(-ascii)?$/.test(name) ? ' and takes out the line breaks' : ''}.` };
  if (/^\s*[[{]/.test(v)) return { text: 'JSON.' };
  if (/^[\w.[\]%+-]+=/.test(v)) { fields(v, 0, parts); return { text: 'Fields of a web form.', parts }; }
  return { text: '' };
}

const SCHEMES: Record<string, string> = { http: 'HTTP: not encrypted.', https: 'HTTPS: encrypted.', ftp: 'FTP: not encrypted.', ftps: 'FTP with TLS.', sftp: 'SFTP: files over SSH.', scp: 'SCP: files over SSH.', file: 'A file on this computer.', ws: 'WebSocket: not encrypted.', wss: 'WebSocket with TLS.', smtp: 'Sends mail.', smtps: 'Sends mail with TLS.', imap: 'Reads mail.', imaps: 'Reads mail with TLS.', pop3: 'Reads mail.', pop3s: 'Reads mail with TLS.', ldap: 'Directory service.', ldaps: 'Directory service with TLS.', telnet: 'Telnet: not encrypted.', dict: 'Dictionary service.', gopher: 'Gopher.', gophers: 'Gopher with TLS.', mqtt: 'MQTT messages.', mqtts: 'MQTT messages with TLS.', rtsp: 'Media streams.', tftp: 'TFTP: simple transfer without a login.', smb: 'Windows share.', smbs: 'Windows share with TLS.', ipfs: 'IPFS.', ipns: 'IPNS.' };
export function readUrl(v: string, globs = true): Reading {
  const u = splitUrl(v);
  if (!u) return { text: '' };
  const parts: Part[] = [];
  let pos = 0;
  if (u.scheme) {
    const s = own(SCHEMES, u.scheme.toLowerCase());
    if (!s) return { text: '', error: `curl does not know the protocol ${code(u.scheme)}.` };
    at(parts, 0, u.scheme.length, s); pos = u.scheme.length + 3;
  }
  if (u.login !== undefined) { const c = u.login.indexOf(':'); at(parts, pos, pos + (c < 0 ? u.login.length : c), 'User.'); if (c >= 0) at(parts, pos + c + 1, pos + u.login.length, 'Password.'); pos += u.login.length + 1; }
  const glob = (t: string, from: number, name: string) => {
    const g = globs ? [...t.matchAll(/\{([^{}]{1,500})\}|\[(?:<\w+>)?(\w+)-(\w+)(?::(\d+))?\]/g)] : [];
    if (!g.length) { at(parts, from, from + t.length, name); return; }
    for (const m of g) at(parts, from + m.index, from + m.index + m[0].length, m[1] ? `curl fetches one URL for each: ${m[1].split(',').slice(0, 5).map(code).join(', ')}${m[1].split(',').length > 5 ? ', …' : ''}.` : `curl fetches one URL for each value from ${code(m[2])} to ${code(m[3])}${m[4] ? `, in steps of ${m[4]}` : ''}.`);
  };
  glob(u.host, pos, 'Server.'); pos += u.host.length;
  if (u.port !== undefined) { at(parts, pos + 1, pos + 1 + u.port.length, 'Port.'); pos += u.port.length + 1; }
  if (u.path.length > 1) glob(u.path, pos, 'Path on the server.');
  pos += u.path.length;
  if (u.query) { fields(u.query.slice(1), pos + 1, parts); pos += u.query.length; }
  if (u.hash) at(parts, pos, pos + u.hash.length, 'Place in the page. curl does not send it.');
  return { text: `${u.scheme ? '' : `Without a protocol, curl takes ${code(`${withScheme(v).split(':')[0]}://`)}. `}${parts.some(p => p.text.startsWith('curl fetches one')) ? 'It stands for several URLs.' : ''}`.trim(), parts };
}

/** Explains the value of an option. */
export function readValue(name: string, v: string): Reading {
  if (name === 'header' || name === 'proxy-header') return readHeader(v);
  if (name === 'write-out') return readWriteOut(v);
  if (name === 'form') return readForm(v);
  if (name === 'form-string') return v.includes('=') ? { text: `The field ${code(v.split('=')[0])} gets this text.` } : readForm(v);
  if (/^(data|data-ascii|data-binary|data-raw|data-urlencode|url-query|json)$/.test(name)) return readData(name, v);
  if (name === 'url') return v.startsWith('@') ? { text: `Reads the URLs from ${code(v.slice(1))}, one per line, and saves each under its file name.` } : readUrl(v);
  if (/^(proxy|preproxy|socks\w+|socks5-hostname|proxy1\.0)$/.test(name)) {
    const u = splitUrl(v);
    if (!u?.host) return { text: '' };
    const kind = own({ http: 'HTTP proxy', https: 'HTTPS proxy', socks4: 'SOCKS4 proxy', socks4a: 'SOCKS4a proxy that looks up names', socks5: 'SOCKS5 proxy', socks5h: 'SOCKS5 proxy that looks up names' } as Record<string, string>, (u.scheme ?? (name === 'proxy' ? 'http' : '')).toLowerCase());
    return { text: `${kind ?? 'Proxy'}. Address ${code(u.host)}, port ${u.port ?? (u.scheme === 'https' ? '443' : '1080')}.` };
  }
  if (name === 'user' || name === 'proxy-user') {
    const c = v.indexOf(':'), parts: Part[] = [];
    if (c < 0) return { text: `User ${code(v)}. curl asks for the password.` };
    at(parts, 0, c, 'User.'); at(parts, c + 1, v.length, 'Password.');
    return { text: c ? `User ${code(v.slice(0, c))} with a password.` : 'No user. With Kerberos or NTLM, curl then takes your own login.', parts };
  }
  if (name === 'cookie') return v === '' ? { text: 'Turns cookies on without reading any.' } : v.includes('=') ? { text: `Sends the cookies ${v.split(';').slice(0, 5).map(c => code(c.split('=')[0].trim())).join(', ')}.` } : { text: `Reads the cookies from the file ${code(v)}.` };
  if (name === 'request') return /^[A-Z]+$/.test(v) ? { text: own({ GET: 'Fetches something.', POST: 'Sends data or creates something.', PUT: 'Replaces something.', PATCH: 'Changes a part of something.', DELETE: 'Deletes something.', HEAD: 'Asks only for the headers.', OPTIONS: 'Asks what is allowed.' } as Record<string, string>, v) ?? '' } : { text: '' };
  if (name === 'resolve') {
    const m = /^([+-]?)(\*|\[[^\]]*\]|[^:]+):(\d+)(?::(.+))?$/.exec(v);
    if (!m || !m[4] && m[1] !== '-') return { text: '', error: `Write host, port and address: ${code('example.com:443:127.0.0.1')}.` };
    return { text: m[1] === '-' ? `Forgets the address of ${code(m[2])}.` : `${m[2] === '*' ? 'Every host' : code(m[2])} with port ${m[3]} is reached at ${code(m[4])}.` };
  }
  if (name === 'connect-to') {
    const m = /^(\[[^\]]*\]|[^:]*):(\d*):(\[[^\]]*\]|[^:]*):(\d*)$/.exec(v);
    return m ? { text: `Instead of ${m[1] ? code(m[1]) : 'every host'}${m[2] ? ` with port ${m[2]}` : ''}, it connects to ${m[3] ? code(m[3]) : 'the same host'}${m[4] ? `, port ${m[4]}` : ''}.` } : { text: '', error: `Write two hosts with ports: ${code('example.com:443:localhost:8443')}. Each part can be empty.` };
  }
  if (name === 'range') {
    const m = /^(\d*)-(\d*)$/.exec(v);
    if (/^\d+$/.test(v)) return { text: '', error: `Write a range with a minus: ${code(`${v}-`)} for everything from this byte.` };
    return { text: !m || !m[1] && !m[2] ? '' : !m[1] ? `The last ${m[2]} bytes.` : !m[2] ? `Everything from byte ${m[1]}.` : `Bytes ${m[1]} to ${m[2]}.` };
  }
  if (name === 'continue-at') return v === '-' ? { text: 'curl looks at the file and finds the place by itself.' } : /^\d+$/.test(v) ? { text: `Skips the first ${v} bytes.` } : { text: '', error: `${code('-C')} needs a number or a minus. To go on with a broken download: ${code('curl -C - -O url')}.` };
  if (name === 'limit-rate') { const m = /^(\d+(?:\.\d+)?)([kmgtpb]?)$/i.exec(v); return m ? { text: `At most ${m[1]} ${({ '': 'bytes', b: 'bytes', k: 'kibibytes', m: 'mebibytes', g: 'gibibytes', t: 'tebibytes', p: 'pebibytes' } as Record<string, string>)[m[2].toLowerCase()].slice(0, m[1] === '1' ? -1 : undefined)} per second.` } : { text: '', error: `Write a number with ${code('K')}, ${code('M')} or ${code('G')}: ${code('500K')}.` }; }
  if (name === 'rate') { const m = /^(\d+)(?:\/(\d*)([smhd]))?$/.exec(v); return m ? { text: `At most ${m[1]} ${m[1] === '1' ? 'request' : 'requests'} per ${m[2] ? `${m[2]} ` : ''}${({ s: 'second', m: 'minute', h: 'hour', d: 'day' } as Record<string, string>)[m[3] ?? 'h']}${m[2] && m[2] !== '1' ? 's' : ''}.` } : { text: '' }; }
  if (/^(max-time|connect-timeout|retry-delay|retry-max-time|retry|max-redirs|expect100-timeout|speed-limit|speed-time|parallel-max|parallel-max-host|keepalive-time|keepalive-cnt)$/.test(name)) return /^-?\d+(\.\d+)?$/.test(v) ? { text: '' } : { text: '', error: `This option needs a number, not ${code(v)}.` };
  if (name === 'variable') {
    const m = /^(%?)(\w+)(\[\d+-\d*\])?(?:([=@])([^]*))?$/.exec(v);
    if (!m || !m[1] && !m[4]) return { text: '', error: `Write ${code('name=content')}, ${code('name@file')} or ${code('%NAME')}.` };
    return { text: `${m[1] ? `Takes the variable ${code(m[2])} of the shell${m[4] ? `, or ${m[4] === '@' ? 'the file' : 'the text'} after ${code(m[4])} if it is not set` : ' and stops if it is not set'}` : `Sets ${code(m[2])} to ${m[4] === '@' ? `the content of ${m[5] === '-' ? 'the standard input' : code(m[5])}` : 'this text'}`}. Use it as ${code(`{{${m[2]}}}`)} in ${code('--expand-…')} options.` };
  }
  if (name === 'output' || name === 'dump-header') return v === '-' ? { text: 'The minus means the screen.' } : v === '/dev/null' || /^nul$/i.test(v) ? { text: 'The content is thrown away.' } : /#\d/.test(v) ? { text: '`#1` is the first part in braces or brackets of the URL.' } : { text: '' };
  if (/^proto(-redir)?$/.test(name)) return { text: v.startsWith('=') ? `Only ${v.slice(1).split(',').map(code).join(', ')}.` : '' };
  if (name === 'user-agent') return { text: v ? '' : 'Sends no name.' };
  if (name === 'upload-file') return { text: v === '-' ? 'Reads the standard input.' : '' };
  return { text: '' };
}

export interface Hint { severity: 'error' | 'warning' | 'info'; message: string; word: number }
const LOCAL = /^(localhost|127\.|\[?::1|0\.0\.0\.0|host\.docker\.internal|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.(local|localhost|test|internal)$/i;

/** Mistakes in a line of curl. The places count from the first word after `curl`. */
export function hints(words: string[], dynamic: (word: number) => boolean = () => false): Hint[] {
  const { args, missing } = readArgs(words), out: Hint[] = [];
  const add = (severity: Hint['severity'], message: string, a: Arg | undefined, value = true) => { out.push({ severity, message, word: (value ? a?.valueAt : undefined) ?? a?.at ?? 0 }); };
  if (args.some(a => /^(help|version|manual|dump-ca-embed)$/.test(a.name)) || missing.length) return out;
  const groups: Arg[][] = [[]];
  for (const a of args) if (a.name === 'next') groups.push([]); else groups[groups.length - 1].push(a);
  for (const g of groups) {
    const has = (n: string) => g.findLast(a => a.name === n && !a.off), urls = g.filter(a => a.name === 'url'), url = urls[0]?.value ?? '';
    const data = g.filter(a => /^(data|data-ascii|data-binary|data-raw|data-urlencode|json)$/.test(a.name)), form = g.find(a => a.name.startsWith('form') && a.name !== 'form-escape'), upload = has('upload-file'), head = has('head'), method = has('request'), get = has('get');
    const headers = g.filter(a => a.name === 'header'), type = headers.find(a => /^content-type\s*:/i.test(a.value ?? ''));
    if (!urls.length && !has('config') && !dynamicAny(g, dynamic)) {
      const eaten = g.find(a => /^https?:\/\//.test(a.value ?? '') && /^(output|header|data|user|cookie|cookie-jar|request|dump-header|form|user-agent|write-out)$/.test(a.name));
      if (eaten) add('error', `curl takes this address as the value of ${code(eaten.short ? `-${eaten.short}` : `--${eaten.name}`)}. The value is missing in front of it.`, eaten);
      else if (!g.some(a => /^https?:\/\//.test(a.value ?? ''))) add('error', 'There is no URL.', g[0] ?? args[0], false);
    }
    const kinds = [data[0], form, upload, head].filter((a): a is Arg => !!a && !(get && (a === data[0] || a === head)));
    if (kinds.length > 1) add('error', `curl can send only one kind of request. ${data[0] && form ? `Write all fields with ${code('-F')}, or all with ${code('-d')}.` : head && data[0] ? `For the headers of a ${code('POST')}, use ${code('-i')} instead of ${code('-I')}.` : 'Leave out one of these options.'}`, kinds[1], false);
    if (method && !dynamic(method.valueAt ?? -1)) {
      const m = (method.value ?? '').toUpperCase();
      if (/^[a-z]+$/.test(method.value ?? '')) add('warning', `Write the method in capital letters: ${code(m)}. curl sends it as it stands.`, method);
      else if (m === 'HEAD' && !head) add('warning', `With ${code('-X HEAD')}, curl waits for content that never comes. Use ${code('-I')}.`, method);
      else if (m === 'GET' && data.length && !get) add('warning', `This sends the data as the body of a ${code('GET')}. Many servers ignore it. ${code('-G')} puts the data into the URL.`, method);
      else if (m === 'POST' && (data.length && !get || form) && kinds.length === 1) add('info', `${code(form ? '-F' : data[0].name === 'json' ? '--json' : '-d')} already uses ${code('POST')}. You can leave out ${code('-X POST')}${has('location') ? `, and with ${code('-L')} you should: it also sends ${code('POST')} after a redirect` : ''}.`, method);
      else if (m === 'GET' && !data.length && !form && !upload && !head) add('info', `${code('GET')} is the default.`, method);
    }
    for (const d of data) {
      const v = d.value ?? '';
      if (dynamic(d.valueAt ?? -1) && !/^\s*[[{]/.test(v)) continue;
      if (/^\s*(\{\s*"|\[\s*[[{"\d])/.test(v) && d.name !== 'json' && d.name !== 'data-urlencode' && !type && !get) { add('warning', `The server is told that this is a web form, not JSON. Use ${code('--json')}, or add ${code("-H 'Content-Type: application/json'")}.`, d); break; }
      if (/^\s*\{\s*'/.test(v)) { add('warning', 'JSON needs double quotes around names and texts.', d); break; }
      if (/^data(-ascii)?$/.test(d.name) && /^@.+\.(csv|txt|md|ya?ml|png|jpe?g|gif|pdf|zip|gz|bin|ndjson|jsonl)$/i.test(v)) { add('warning', `${code('-d')} takes the line breaks out of the file. Use ${code(`--data-binary ${v}`)}.`, d); break; }
      if (/^data(-ascii|-raw)?$/.test(d.name) && !type && /^[\w.-]+=[^&=]* [^&=]*$/.test(v)) { add('info', `Spaces and special characters should be encoded in a form: ${code('--data-urlencode')} does that.`, d); break; }
    }
    if (form && type && /multipart\/form-data/i.test(type.value ?? '') && !/boundary=/i.test(type.value ?? '')) add('warning', `Leave this header out. ${code('-F')} sets it by itself, with the boundary that the server needs.`, type);
    if (has('insecure')) add('warning', `Everybody between you and the server can then read and change the data. For your own certificate, use ${code('--cacert file.pem')}.`, has('insecure'), false);
    const secret = has('user') ?? has('oauth2-bearer') ?? headers.find(a => /^(authorization|x-api-key)\s*:/i.test(a.value ?? '')), host = splitUrl(url)?.host ?? '';
    if (secret && /^http:\/\//i.test(url) && host && !LOCAL.test(host)) add('warning', `The login goes over the network without encryption. Use ${code('https://')}.`, urls[0]);
    if (has('location-trusted') && secret) add('warning', 'The login also goes to every server that a redirect names.', has('location-trusted'), false);
    const outs = g.filter(a => (a.name === 'output' || a.name === 'remote-name' || a.name === 'out-null') && !a.off);
    if (urls.length > 1 && outs.length && outs.length < urls.length && !has('remote-name-all')) add('warning', `Each URL needs its own ${code(outs[0].name === 'output' ? '-o' : '-O')}. The others go to the screen. ${code('--remote-name-all')} saves all of them.`, urls[outs.length]);
    if (outs.length > urls.length && urls.length && !has('config')) { const extra = outs[urls.length]; if (!/[[{]/.test(urls.map(u => u.value).join())) add('warning', 'There are more outputs than URLs. curl does not use this one.', extra, false); }
    if (has('remote-header-name') && !has('remote-name') && !has('remote-name-all')) add('warning', `${code('-J')} works only together with ${code('-O')}.`, has('remote-header-name'), false);
    if (has('retry-all-errors') && !has('retry') || has('retry-connrefused') && !has('retry')) add('warning', `This works only together with ${code('--retry')}.`, has('retry-all-errors') ?? has('retry-connrefused'), false);
    for (const a of g) {
      const v = a.value ?? '';
      if (a.short && a.valueAt === a.at && v.startsWith('=')) add('error', `After a short option, the equals sign is part of the value. Write ${code(`-${a.short} ${v.slice(1)}`)}.`, a);
      if (/^[“”‘’]|[“”‘’]$/.test(v)) { add('error', `These are curly quotes from a text program. The shell does not know them. Write ${code('"')} or ${code("'")}.`, a); break; }
      if (/^[–—]/.test(v) && a.plain) { add('error', `This is a long dash from a text program. Write ${code('-')} or ${code('--')}.`, a); break; }
      if (a.name === 'url' && !dynamic(a.valueAt ?? -1) && / /.test(v.trim())) add('error', `A URL cannot contain spaces. Write ${code('%20')}.`, a);
      else if (a.plain && /^(GET|POST|PUT|PATCH|DELETE)$/.test(v)) add('error', `curl takes this word as a URL. Write ${code(`-X ${v}`)}.`, a);
    }
  }
  return out;
}
const dynamicAny = (g: Arg[], dynamic: (word: number) => boolean) => g.some(a => a.name === 'url' || a.valueAt !== undefined && a.name === 'variable' && dynamic(a.valueAt));
