import { EXIT, readArgs, requests, splitUrl, type Arg, type Request } from '../engine/curl';

const LIMIT = 100_000;
/** Splits a pasted command into words, as bash does, or as Command Prompt does if it is written for that. Nothing is run. */
export function splitWords(text: string): { words: string[]; variables: boolean } {
  const cmd = /\^\r?\n|\^"/.test(text), words: string[] = [];
  let word = '', open = false, variables = false;
  const end = () => { if (open) words.push(word); word = ''; open = false; };
  const src = cmd ? text.replace(/\^\r?\n\s*/g, ' ').replace(/\^([^])/g, '$1') : text.replace(/\\\r?\n/g, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (/\s/.test(c)) { if (c === '\n' && words.length && !cmd) { end(); break; } end(); continue; }
    if (!cmd && /[|;&<>]/.test(c) || cmd && /[|&<>]/.test(c)) { if (/[<>]/.test(c) && /^\d$/.test(word)) { word = ''; open = false; } end(); break; }
    open = true;
    if (cmd) {
      if (c === '\\' && src[i + 1] === '"') { word += '"'; i++; } else if (c === '"') {
        for (i++; i < src.length && src[i] !== '"'; i++) if (src[i] === '\\' && /["\\]/.test(src[i + 1] ?? '')) word += src[++i]; else word += src[i];
        if (i >= src.length) throw new Error('A closing quote is missing.');
      } else word += c;
    } else if (c === '$' && src[i + 1] === "'") {
      const names: Record<string, string> = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', f: '\f', v: '\v' };
      for (i += 2; i < src.length && src[i] !== "'"; i++) {
        if (src[i] !== '\\') { word += src[i]; continue; }
        const m = /^(?:x([\da-f]{1,2})|u([\da-f]{1,4})|U([\da-f]{1,8})|([0-7]{1,3}))/i.exec(src.slice(i + 1, i + 10));
        if (m) { const n = m[4] ? parseInt(m[4], 8) : parseInt(m[1] ?? m[2] ?? m[3], 16); word += n <= 0x10ffff ? String.fromCodePoint(n) : ''; i += m[0].length; } else { i++; word += names[src[i]] ?? src[i] ?? ''; }
      }
      if (i >= src.length) throw new Error('A closing quote is missing.');
    } else if (c === "'") {
      const to = src.indexOf("'", i + 1);
      if (to < 0) throw new Error('A closing quote is missing.');
      word += src.slice(i + 1, to); i = to;
    } else if (c === '"') {
      for (i++; i < src.length && src[i] !== '"'; i++) { if (src[i] === '\\' && /["\\$`]/.test(src[i + 1] ?? '')) word += src[++i]; else { variables ||= /[$`]/.test(src[i]); word += src[i]; } }
      if (i >= src.length) throw new Error('A closing quote is missing.');
    } else if (c === '\\') word += src[++i] ?? ''; else { variables ||= /[$`]/.test(c); word += c; }
  }
  end();
  return { words, variables };
}

export interface Read { request: Request; args: Arg[]; notes: string[] }
export function readCommand(text: string): Read {
  if (text.length > LIMIT) throw new Error('This text is too long. The limit is 100,000 characters.');
  const { words, variables } = splitWords(text.trim().replace(/^\$ /, ''));
  if (!/^(?:.*[\\/])?curl(?:\.exe)?$/i.test(words[0] ?? '')) throw new Error('The command must start with curl.');
  const line = readArgs(words.slice(1));
  if (line.unknown.length) throw new Error(`curl does not know the option ${line.unknown[0].text.slice(0, 60)}.`);
  if (line.missing.length) throw new Error(`The value of ${line.missing[0].short ? `-${line.missing[0].short}` : `--${line.missing[0].name}`} is missing.`);
  const all = requests(line.args), request = all[0], notes: string[] = [];
  if (!request.urls.length) throw new Error('There is no URL.');
  const first = splitUrl(request.urls[0]);
  if (!first?.host) throw new Error('The URL is not written correctly.');
  if (!/^https?$/i.test(first.scheme ?? '')) throw new Error('Only HTTP and HTTPS can be translated.');
  if (request.urls.length > 1 || all.length > 1) notes.push('Only the first request is translated.');
  if (!line.args.some(a => a.name === 'globoff') && /\{[^{}]*,[^{}]*\}|\[\w+-\w+(:\d+)?\]/.test(first.path + first.host)) notes.push('The URL stands for several addresses. The other languages do not know this form.');
  if (variables) notes.push('Variables of the shell, such as `$TOKEN`, stay as plain text. Put in their values.');
  if (request.other.length) notes.push(`Not translated: ${request.other.map(o => `\`--${o}\``).join(', ')}.`);
  if (request.proxy) notes.push('The proxy is not translated.');
  return { request, args: line.args, notes };
}

const plainHeaders = (r: Request) => r.headers.filter(([k, v]) => !(k === 'User-Agent' && v === 'curl') && !(k === 'Accept' && v === '*/*') && k !== 'Accept-Encoding' && !(r.form && k === 'Content-Type' && v === 'multipart/form-data'));
/** The file that is the whole body, if there is one. */
const bodyFile = (r: Request) => r.files.find(f => r.body === `<contents of ${f === '-' ? 'the standard input' : f}>`);
const js = (s: string) => JSON.stringify(s).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const ps = (s: string) => `'${s.replace(/['‘’‚‛]/g, '$&$&')}'`;
const unsure = (r: Request) => { if (r.files.length && r.body?.includes('<contents of ') && !bodyFile(r)) throw new Error('A mix of text and files in the data cannot be translated.'); };

/** The request as text, as it goes over the network with HTTP/1.1. */
export function toHttp(r: Request): string {
  const u = splitUrl(r.urls[0])!, own = r.headers.find(([k]) => /^host$/i.test(k)), length = r.body !== undefined && !r.files.length && !r.headers.some(([k]) => /^(content-length|transfer-encoding)$/i.test(k)) ? [`Content-Length: ${new TextEncoder().encode(r.body).length}`] : [];
  const head = [`${r.method} ${u.path}${u.query ?? ''} HTTP/1.1`, ...(own ? [] : [`Host: ${u.host}${u.port ? `:${u.port}` : ''}`]), ...r.headers.map(([k, v]) => (r.form && v === 'multipart/form-data' ? `${k}: ${v}; boundary=X` : `${k}: ${v}`)), ...length];
  const form = r.form?.flatMap(p => ['--X', `Content-Disposition: form-data; name="${p.name}"${p.filename !== undefined ? `; filename="${p.filename}"` : ''}`, ...(p.type ? [`Content-Type: ${p.type}`] : []), '', p.value ?? `<contents of ${p.file ?? p.textFile}>`]);
  return [...head, '', ...(form ? [...form, '--X--'] : r.body !== undefined ? [r.body] : [])].join('\n');
}

export function toFetch(r: Request): string {
  unsure(r);
  const headers = plainHeaders(r), file = bodyFile(r), out: string[] = [], options: string[] = [];
  const needsFile = file !== undefined || r.form?.some(p => p.file ?? p.textFile);
  if (needsFile) out.push("import { readFile } from 'node:fs/promises';", '');
  if (r.form) {
    out.push('const form = new FormData();');
    for (const p of r.form) out.push(p.file !== undefined ? `form.append(${js(p.name)}, new Blob([await readFile(${js(p.file)})]${p.type ? `, { type: ${js(p.type)} }` : ''}), ${js(p.filename ?? p.file)});` : `form.append(${js(p.name)}, ${p.textFile !== undefined ? `await readFile(${js(p.textFile)}, 'utf8')` : js(p.value ?? '')});`);
    out.push('');
  }
  if (r.method !== 'GET') options.push(`method: ${js(r.method)},`);
  if (headers.length) options.push('headers: {', ...headers.map(([k, v]) => `  ${js(k)}: ${js(v)},`), '},');
  if (r.form) options.push('body: form,'); else if (r.body !== undefined) options.push(file !== undefined ? `body: await readFile(${js(file)}),` : `body: ${js(r.body)},`);
  if (!r.follow) options.push("redirect: 'manual',");
  if (r.timeout) options.push(`signal: AbortSignal.timeout(${Math.round(parseFloat(r.timeout) * 1000) || 0}),`);
  out.push(options.length ? `const response = await fetch(${js(r.urls[0])}, {\n${options.map(o => `  ${o}`).join('\n')}\n});` : `const response = await fetch(${js(r.urls[0])});`, r.method === 'HEAD' ? 'console.log(response.status, Object.fromEntries(response.headers));' : 'console.log(response.status, await response.text());');
  return out.join('\n');
}

export function toPython(r: Request): string {
  unsure(r);
  const headers = plainHeaders(r).filter(([k]) => !(k === 'Authorization' && r.user !== undefined)), file = bodyFile(r), args = [js(r.method), js(r.urls[0])];
  if (headers.length) args.push(`headers={\n${headers.map(([k, v]) => `        ${js(k)}: ${js(v)},`).join('\n')}\n    }`);
  if (r.user !== undefined && r.headers.some(([k, v]) => k === 'Authorization' && v.startsWith('Basic '))) { const c = r.user.indexOf(':'); args.push(`auth=(${js(c < 0 ? r.user : r.user.slice(0, c))}, ${js(c < 0 ? '' : r.user.slice(c + 1))})`); }
  if (r.form) args.push(`files=[\n${r.form.map(p => `        (${js(p.name)}, (${p.file !== undefined ? js(p.filename ?? p.file) : 'None'}, ${p.file !== undefined ? `open(${js(p.file)}, "rb")` : p.textFile !== undefined ? `open(${js(p.textFile)}, "rb")` : js(p.value ?? '')}${p.type ? `, ${js(p.type)}` : ''})),`).join('\n')}\n    ]`);
  else if (r.body !== undefined) args.push(file !== undefined ? `data=open(${js(file)}, "rb")` : `data=${js(r.body)}${/[^\x00-\x7f]/.test(r.body) ? '.encode()' : ''}`);
  if (!r.follow) args.push('allow_redirects=False');
  if (r.timeout) args.push(`timeout=${parseFloat(r.timeout) || 0}`);
  if (r.insecure) args.push('verify=False');
  return `import requests\n\nresponse = requests.request(\n${args.map(a => `    ${a},`).join('\n')}\n)\nprint(response.status_code, response.${r.method === 'HEAD' ? 'headers' : 'text'})`;
}

export function toPowerShell(r: Request): string {
  unsure(r);
  const all = plainHeaders(r), type = all.find(([k]) => /^content-type$/i.test(k)), agent = all.find(([k]) => /^user-agent$/i.test(k)), headers = all.filter(h => h !== type && h !== agent), file = bodyFile(r), args = [`Uri = ${ps(r.urls[0])}`];
  if (/^(GET|HEAD|POST|PUT|DELETE|TRACE|OPTIONS|MERGE|PATCH)$/.test(r.method)) args.push(`Method = ${ps(r.method)}`); else args.push(`CustomMethod = ${ps(r.method)}`);
  if (headers.length) args.push(`Headers = @{\n${headers.map(([k, v]) => `    ${ps(k)} = ${ps(v)}`).join('\n')}\n  }`);
  if (agent) args.push(`UserAgent = ${ps(agent[1])}`);
  if (type) args.push(`ContentType = ${ps(type[1])}`);
  if (r.form) {
    if (r.form.some(p => p.type || p.file !== undefined && p.filename !== p.file.replace(/^.*[\\/]/, ''))) throw new Error('PowerShell cannot set the content type or another file name for a part of a form.');
    args.push(`Form = @{\n${r.form.map(p => `    ${ps(p.name)} = ${p.file !== undefined ? `Get-Item ${ps(p.file)}` : p.textFile !== undefined ? `Get-Content -Raw ${ps(p.textFile)}` : ps(p.value ?? '')}`).join('\n')}\n  }`);
  } else if (file !== undefined) args.push(`InFile = ${ps(file)}`); else if (r.body !== undefined) args.push(`Body = ${ps(r.body)}`);
  if (!r.follow) args.push('MaximumRedirection = 0');
  if (r.timeout) args.push(`TimeoutSec = ${Math.ceil(parseFloat(r.timeout)) || 0}`);
  if (r.insecure) args.push('SkipCertificateCheck = $true');
  if (r.outputs[0] && r.outputs[0] !== '-') args.push(`OutFile = ${ps(r.outputs[0])}`);
  return `$request = @{\n${args.map(a => `  ${a}`).join('\n')}\n}\nInvoke-WebRequest @request`;
}

/** The same options as a file for `curl -K`. */
export function toConfig(args: Arg[]): string {
  const quote = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t')}"`;
  return args.map(a => { const name = a.off ? (a.name.startsWith('no-') ? a.name.slice(3) : `no-${a.name}`) : `${a.expand ? 'expand-' : ''}${a.name}`; return a.value === undefined ? name : `${name} = ${quote(a.value)}`; }).join('\n');
}

export const TARGETS = { http: 'HTTP request (what is sent)', fetch: 'JavaScript (fetch)', python: 'Python (requests)', powershell: 'PowerShell (Invoke-WebRequest)', config: 'File for curl -K' };
export type Target = keyof typeof TARGETS;
export function convert(text: string, to: Target): { code: string; notes: string[] } {
  const { request: r, args, notes } = readCommand(text), more: string[] = [];
  const out = to === 'http' ? toHttp(r) : to === 'fetch' ? toFetch(r) : to === 'python' ? toPython(r) : to === 'powershell' ? toPowerShell(r) : toConfig(args);
  if (to === 'config') return { code: out, notes: [...notes.filter(n => n.startsWith('Variables')), 'Save it as `request.txt` and run `curl -K request.txt`.'] };
  const stripped = args.some(a => /^data(-ascii)?$/.test(a.name) && a.value?.startsWith('@'));
  if (stripped && to !== 'http') more.push('`-d @file` takes out line breaks. The translation keeps them.');
  if (to === 'fetch') {
    if (r.insecure) more.push('`fetch` always checks certificates. In Node.js, `NODE_EXTRA_CA_CERTS` adds your own.');
    if (r.method === 'GET' && r.body !== undefined) more.push('`fetch` refuses `GET` with a body.');
    if (r.headers.some(([k]) => /^(cookie|host|origin|referer)$/i.test(k))) more.push('Browsers do not let you set `Cookie`, `Host`, `Origin` and `Referer`.');
  }
  if (to === 'python') more.push('Needs the package `requests`. It sends its own `User-Agent` if there is none here.');
  if (to === 'powershell') more.push('For PowerShell 7. Errors such as 404 stop the command, unless you add `SkipHttpErrorCheck = $true`.');
  if (to === 'http' && r.form) more.push('curl takes a long random text as the boundary instead of `X`.');
  if (r.outputs.some(o => o && o !== '-') && /^(fetch|python)$/.test(to)) more.push('The translation shows the content and does not save it.');
  return { code: out, notes: [...notes, ...more] };
}

export type Shell = 'bash' | 'cmd' | 'powershell';
export interface Wish { method: string; url: string; headers: string; kind: 'none' | 'json' | 'form' | 'upload' | 'text'; body: string; follow: boolean; fail: boolean; save: string; timeout: string }

/** Writes a curl command for a shell. */
export function build(w: Wish, shell: Shell): { command: string; notes: string[] } {
  const notes: string[] = [], url = w.url.trim(), u = splitUrl(url);
  if (!url || !u?.host || /\s/.test(url)) throw new Error('Write a URL without spaces, for example https://example.com/users.');
  if ([url, w.headers, w.save, w.method].some(s => /[\0]/.test(s)) || w.body.length > LIMIT) throw new Error('The text is too long, or it contains a character that a command cannot hold.');
  let pipe = '';
  const q = (s: string): string => {
    if (/^[\w./:@%+=,-]+$/.test(s) && !(shell === 'powershell' && /^@|,/.test(s)) && !(shell === 'cmd' && /%/.test(s))) return s;
    if (shell === 'bash') return `'${s.replace(/'/g, "'\\''")}'`;
    if (/[\r\n]/.test(s)) throw new Error(`${shell === 'cmd' ? 'Command Prompt' : 'This form for PowerShell'} cannot hold line breaks. Put the data into a file and use --data-binary @file.`);
    if (shell === 'powershell') { if (s.includes('"')) throw new Error('Old versions of PowerShell lose double quotes here. Put this line into a file and use @file.'); return ps(s); }
    if (/["]/.test(s) && /[&|<>^]/.test(s) || /%[^%\s]+%/.test(s)) throw new Error('Command Prompt cannot hold these characters safely. Put the data into a file and use @file.');
    return `"${s.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`;
  };
  const args: string[] = [], kind = w.kind, usual = kind === 'none' ? 'GET' : 'POST', method = w.method.trim().toUpperCase();
  if (method && !/^[A-Z][A-Z-]*$/.test(method)) throw new Error('The method is a word such as GET or POST.');
  if (method === 'HEAD') { if (kind !== 'none') throw new Error('HEAD sends no data.'); args.push('-I'); } else if (method && method !== usual) args.push(`-X ${method}`);
  if (method === 'GET' && kind !== 'none') notes.push('Many servers ignore data that comes with `GET`.');
  for (const h of w.headers.split(/\r?\n/).map(x => x.trim()).filter(Boolean)) { if (!/^[^\s:;]+\s*:/.test(h)) throw new Error(`This header has no colon after its name: ${h.slice(0, 60)}`); args.push(`-H ${q(h)}`); }
  const data = (flag: string, s: string) => {
    if (shell === 'powershell' && /["\r\n]/.test(s)) { pipe = `${/[\r\n]/.test(s) ? `@'\n${s}\n'@` : ps(s)} | `; if (/^\s*'@/m.test(s)) throw new Error('Put the data into a file and use @file.'); notes.push('PowerShell adds a line break at the end of the data.'); if (/[^\x00-\x7f]/.test(s)) notes.push('Windows PowerShell 5.1 turns letters such as ü into question marks here. PowerShell 7 does not.'); return `${flag} '@-'`; }
    return `${flag} ${q(s)}`;
  };
  if (kind === 'json') {
    let value: unknown;
    try { value = JSON.parse(w.body); } catch (e) { throw new Error(`This is not valid JSON: ${(e as Error).message}`); }
    // Numbers can be longer than JavaScript keeps, so the text stays unless a shell needs one line.
    args.push(data('--json', shell === 'bash' ? w.body.trim() : /[\r\n]/.test(w.body) ? JSON.stringify(value) : w.body.trim()));
    notes.push('`--json` needs curl 7.82 or newer.');
  } else if (kind === 'text') { if (w.body.startsWith('@')) notes.push('`@` at the start means a file.'); args.push(data('--data-binary', w.body)); if (!/^content-type\s*:/im.test(w.headers)) args.push(`-H ${q('Content-Type: text/plain')}`); }
  else if (kind === 'form' || kind === 'upload') for (const l of w.body.split(/\r?\n/).filter(x => x.trim())) {
    if (l.indexOf('=') < 1) throw new Error(`Write one field per line as name=value: ${l.slice(0, 60)}`);
    args.push(`${kind === 'form' ? '--data-urlencode' : '-F'} ${q(l)}`);
  }
  if ((kind === 'form' || kind === 'upload') && !args.some(a => /^(--data-urlencode|-F)/.test(a))) throw new Error('Write one field per line as name=value.');
  if (w.follow) args.push('-L');
  if (w.fail) args.push('-f');
  if (w.timeout.trim()) { if (!/^\d+(\.\d+)?$/.test(w.timeout.trim())) throw new Error('The time is a number of seconds.'); args.push(`-m ${w.timeout.trim()}`); }
  if (w.save.trim()) args.push(`-o ${q(w.save.trim())}`);
  if (/[{}[\]]/.test(url)) args.push('-g');
  if (shell === 'cmd' && /%/.test(url)) notes.push('In a batch file, write `%%` for each `%`.');
  if (!u.scheme) notes.push('Without `https://`, curl uses HTTP without encryption.');
  if (url.startsWith('-')) throw new Error('A URL cannot start with a minus.');
  const all = [`${pipe}curl${shell === 'powershell' ? '.exe' : ''}`, ...args, q(url)], one = all.join(' ');
  const next = { bash: ' \\\n  ', cmd: ' ^\n  ', powershell: ' `\n  ' }[shell];
  return { command: one.length > 90 && all.length > 2 ? all.join(next) : one, notes };
}

export function findExit(q: string): { code: number; text: string; help?: string }[] {
  const t = q.trim().toLowerCase(), m = /^(?:curl:\s*)?\(?(\d{1,3})\)?/.exec(t);
  const rows = Object.entries(EXIT).map(([k, [text, help]]) => ({ code: +k, text, help }));
  return m ? rows.filter(r => r.code === +m[1]) : rows.filter(r => !t || `${r.text} ${r.help ?? ''}`.toLowerCase().includes(t));
}
