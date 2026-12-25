/** Explainers for non-shell languages used in cheat sheets: JSON, YAML, TOML, HTML, CSS, JavaScript, Vue, Nix, Lua, Vim, Arduino, Markdown, regex, key sequences, the files of Git, .tmux.conf, unit files of systemd the configuration of nginx, and Redis. */
import { MAX_DEPTH } from './script';
import { Builder, code, type Out } from './builder';
import { arduino } from './arduino';
import { gitFile } from './gitfiles';
import { html } from './html';
import { javascript } from './js';
import { lua } from './lua';
import { nix } from './nix';
import { regex } from './regex';
import { tmux } from './tmux';
import { mysql } from './mysql';
import { nginx } from './nginx';
import { redis } from './redis';
import { systemd } from './systemd';
import { vim } from './vim';
import { vue } from './vue';
import { json } from './json';
import { looksLikeHelm, manifestKey, manifestOf, manifestValue, templateText, type Manifest } from './k8s';
import { Outline, explainFlow, flowKind, type RunShell } from './actions';
import type { Confidence, Environment, SyntaxKind, SyntaxNode } from './types';

export type Lang = Extract<Environment, 'json' | 'yaml' | 'toml' | 'html' | 'css' | 'javascript' | 'vue' | 'nix' | 'lua' | 'vim' | 'arduino' | 'markdown' | 'regex' | 'keys' | 'git' | 'tmux' | 'systemd' | 'nginx' | 'mysql' | 'redis'>;
export const LANGS: Lang[] = ['json', 'yaml', 'toml', 'html', 'css', 'javascript', 'vue', 'nix', 'lua', 'vim', 'arduino', 'markdown', 'regex', 'keys', 'git', 'tmux', 'systemd', 'nginx', 'mysql', 'redis'];
export const isLang = (e: Environment): e is Lang => (LANGS as Environment[]).includes(e);

/** End of a quoted string starting at i (index after the closing quote), or -1. */
function quoteEnd(src: string, i: number, escapes: boolean, doubled = false): number {
  const q = src[i];
  for (let k = i + 1; k < src.length; k++) {
    if (escapes && src[k] === '\\') { k++; continue; }
    if (src[k] === q) { if (doubled && src[k + 1] === q) { k++; continue; } return k + 1; }
  }
  return -1;
}

/** End of a bracketed value starting at i, skipping strings and # comments, or -1. */
function bracketEnd(src: string, i: number): number {
  let depth = 0;
  for (let k = i; k < src.length; k++) {
    const c = src[k];
    if (c === '"' || c === "'") { const e = quoteEnd(src, k, c === '"'); if (e < 0) return -1; k = e - 1; }
    else if (c === '#' && /\s/.test(src[k - 1] ?? ' ')) { const e = src.indexOf('\n', k); if (e < 0) return -1; k = e; }
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') { if (--depth === 0) return k + 1; }
  }
  return -1;
}

/** Ranges of the top-level comma-separated items between start and end. */
function items(src: string, start: number, end: number): [number, number][] {
  const out: [number, number][] = [];
  let from = start;
  for (let k = start; k < end; k++) {
    const c = src[k];
    if (c === '"' || c === "'") { const e = quoteEnd(src, k, c === '"'); if (e > 0 && e <= end) k = e - 1; }
    else if (c === '[' || c === '{') { const e = bracketEnd(src, k); if (e > 0 && e <= end) k = e - 1; }
    else if (c === '#' && /\s/.test(src[k - 1] ?? ' ')) { const e = src.indexOf('\n', k); k = e < 0 || e > end ? end : e; from = k; }
    else if (c === ',') { out.push([from, k]); from = k + 1; }
  }
  out.push([from, end]);
  return out;
}

// ---------------------------------------------------------------- YAML

function yamlScalar(v: string): { kind: SyntaxKind; text: string; warn?: string } {
  if (/^(~|null|Null|NULL)$/.test(v)) return { kind: 'keyword', text: 'Null: no value.' };
  if (/^(true|false)$/i.test(v)) return { kind: 'keyword', text: `Boolean ${v.toLowerCase()}.` };
  if (/^(y|n|yes|no|on|off)$/i.test(v)) return { kind: 'string', text: `Text ${code(v)} in YAML 1.2, but older YAML 1.1 tools read it as a boolean.`, warn: `Quote ${code(v)} if you mean text: YAML 1.1 tools read it as a boolean.` };
  if (/^0\d+$/.test(v)) return { kind: 'number', text: 'Number. The leading zero makes YAML 1.1 tools read it as octal.', warn: `${code(v)} may be read as octal. Quote it, or write 0o${v.slice(1)} for octal in YAML 1.2.` };
  if (/^[-+]?\d+$/.test(v)) return { kind: 'number', text: 'Integer.' };
  if (/^0(x[\da-f]+|o[0-7]+)$/i.test(v)) return { kind: 'number', text: v[1] === 'x' ? 'Hexadecimal integer.' : 'Octal integer.' };
  if (/^[-+]?(\d+\.\d*|\.\d+)(e[-+]?\d+)?$/i.test(v) || /^[-+]?\d+e[-+]?\d+$/i.test(v)) {
    const zero = /\.\d*0$/.test(v) && Number(v) !== 0;
    return { kind: 'number', text: `Decimal number${zero ? `: read as ${Number(v)}, so the final zero is lost` : ''}.`, warn: zero ? `${code(v)} becomes the number ${Number(v)}. Quote it if it is a version or an ID.` : undefined };
  }
  if (/^[-+]?\.(inf|nan)$/i.test(v)) return { kind: 'number', text: 'Special number (infinity or not-a-number).' };
  if (/^\d{1,2}(:\d{2}){1,2}$/.test(v)) return { kind: 'string', text: 'Text in YAML 1.2, but YAML 1.1 tools may read it as a base-60 number.', warn: `Quote ${code(v)}: YAML 1.1 tools may read it as a base-60 number.` };
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return { kind: 'string', text: 'Date-like text. Some tools convert it to a date.' };
  return { kind: 'string', text: 'Plain (unquoted) text.' };
}

/** Index just after an unquoted key (at its colon) on this line, or -1. */
function yamlColon(src: string, i: number, end: number): number {
  if (/[[{&*!|>%@`#]/.test(src[i])) return -1;
  if (src[i] === '"' || src[i] === "'") {
    const e = quoteEnd(src, i, src[i] === '"', src[i] === "'");
    return e > 0 && e < end && /^\s*:(\s|$)/.test(src.slice(e, end)) ? src.indexOf(':', e) : -1;
  }
  for (let k = i; k < end; k++) {
    if (src[k] === ':' && (k + 1 >= end || /\s/.test(src[k + 1]))) return k;
    if (src[k] === '#' && /\s/.test(src[k - 1] ?? '')) return -1;
  }
  return -1;
}

/** What may follow a finished value on its line: nothing, or a comment. */
function yamlTail(b: Builder, i: number, end: number, parent?: SyntaxNode): number {
  while (i < end && /\s/.test(b.src[i])) i++;
  if (i < end && b.src[i] === '#') b.add('comment', i, end, 'Comment: ignored.', parent);
  else if (i < end) { b.add('unknown', i, end, 'Not valid here: the value has already ended.', parent, 'structural'); b.error('Unexpected text after the value.', i, end); }
  return end;
}

function yamlValue(b: Builder, i: number, end: number, indent: number, parent?: SyntaxNode): number {
  const { src } = b;
  for (;;) {
    while (i < end && /[ \t]/.test(src[i])) i++;
    if (i >= end) return end;
    const word = /^\S+/.exec(src.slice(i, end))![0];
    if (src[i] === '#') { b.add('comment', i, end, 'Comment: ignored.', parent); return end; }
    if (src[i] === '&') { b.add('variable', i, i + word.length, `Anchor: names this value so ${code('*' + word.slice(1))} can reuse it.`, parent); i += word.length; continue; }
    if (src[i] === '!') { b.add('keyword', i, i + word.length, 'Tag: tells the parser which type to use.', parent); i += word.length; continue; }
    break;
  }
  const c = src[i];
  if (c === '*') { const w = /^\S+/.exec(src.slice(i, end))![0]; b.add('variable', i, i + w.length, `Alias: inserts the value anchored as ${code('&' + w.slice(1))}.`, parent); return yamlTail(b, i + w.length, end, parent); }
  if (c === '|' || c === '>') {
    const head = /^[|>][-+\d]*/.exec(src.slice(i, end))![0];
    b.add('operator', i, i + head.length, `${c === '|' ? 'Literal block: keeps line breaks' : 'Folded block: joins lines with spaces'}${head.includes('-') ? ', without a final newline' : head.includes('+') ? ', keeping all final newlines' : ''}.`, parent);
    yamlTail(b, i + head.length, end, parent);
    let last = end, p = end + 1;
    while (p < src.length) {
      const e = b.lineEnd(p), line = src.slice(p, e);
      if (line.trim() && line.search(/\S/) <= indent) break;
      if (line.trim()) last = e;
      p = e + 1;
    }
    b.add('string', end, last, 'Text of the block. Its indentation is removed.', parent);
    return last;
  }
  if (c === '"' || c === "'") {
    const e = quoteEnd(src, i, c === '"', c === "'");
    if (e < 0) { b.error('Unclosed quote.', i, end); b.add('string', i, end, 'Unclosed quoted text.', parent, 'structural'); return end; }
    b.add('string', i, e, c === '"' ? 'Double-quoted text: always a string; escapes such as `\\n` work.' : "Single-quoted text: always a string, taken literally (`''` is one quote).", parent);
    const stop = e > end ? b.lineEnd(e) : end;
    return yamlTail(b, e, stop, parent);
  }
  if (c === '[' || c === '{') {
    const e = bracketEnd(src, i);
    if (e < 0) { b.error(`Missing closing ${c === '[' ? ']' : '}'}.`, i, end); b.add('argument', i, end, 'Unclosed inline collection.', parent, 'structural'); return end; }
    const n = b.add('argument', i, e, c === '[' ? 'Inline list.' : 'Inline map of keys and values.', parent)!;
    b.depth++;
    if (b.depth < MAX_DEPTH) for (const [s, t] of items(src, i + 1, e - 1)) {
      let k = s; while (k < t && /\s/.test(src[k])) k++;
      const colon = k < t && c === '{' ? yamlColon(src, k, t) : -1;
      if (colon > 0) { b.add('identifier', k, colon + 1, 'Key.', n); yamlValue(b, colon + 1, t, indent, n); } else if (k < t && /\S/.test(src.slice(k, t))) yamlValue(b, k, t, indent, n);
    }
    b.depth--;
    const stop = e > end ? b.lineEnd(e) : end;
    return yamlTail(b, e, stop, parent);
  }
  const hash = /\s#/.exec(src.slice(i, end));
  const stop = hash ? i + hash.index : end;
  const v = src.slice(i, stop).trim();
  const s = yamlScalar(v);
  const n = b.add(s.kind, i, stop, s.text, parent);
  if (s.warn && n) b.warn(s.warn, n.start, n.end);
  if (/: /.test(v) && n) b.error('A second unquoted ": " is not allowed in a value. Put the value in quotes.', n.start, n.end);
  if (hash) b.add('comment', stop, end, 'Comment: ignored.', parent);
  return end;
}

const COMPOSE: Record<string, Record<string, string>> = {
  top: { name: 'Project name.', services: 'The containers of the application.', volumes: 'Named volumes, kept when containers are removed.', networks: 'Networks for the services.', secrets: 'Secrets that services can use.', configs: 'Configuration files that services can use.', include: 'Other Compose files to load.' },
  service: {
    image: 'Image to run.', build: 'Build the image from this context.', container_name: 'Fixed container name. It prevents running several copies.', command: 'Replaces the CMD of the image.', entrypoint: 'Replaces the ENTRYPOINT of the image.', ports: 'Published ports, as `host:container`.', expose: 'Ports open to other services only.',
    volumes: 'Mounted volumes and host paths, as `source:target[:ro]`.', environment: 'Environment variables.', env_file: 'File with environment variables.', depends_on: 'Services to start first. It waits for health only with `condition: service_healthy`.', restart: 'Restart policy: `no`, `always`, `on-failure` or `unless-stopped`.', healthcheck: 'How to test that the service works.',
    networks: 'Networks to join. Services on the same network reach each other by service name.', network_mode: 'Network mode, e.g. `host`.', user: 'User that runs the process.', working_dir: 'Working directory.', deploy: 'Replicas and resource limits.', profiles: 'Start only when one of these profiles is active.', secrets: 'Secrets available in /run/secrets.', configs: 'Configuration files to mount.', labels: 'Metadata labels.', platform: 'Platform, e.g. `linux/amd64`.',
    develop: 'Rules for `docker compose watch`.', privileged: 'Nearly full access to the host.', init: 'Runs a small init process.', read_only: 'Read-only root file system.', tmpfs: 'In-memory directories.', cap_add: 'Extra Linux capabilities.', cap_drop: 'Removed Linux capabilities.', extra_hosts: 'Extra lines for /etc/hosts.', logging: 'Log driver settings.', stdin_open: 'Keeps standard input open (`-i`).', tty: 'Allocates a terminal (`-t`).', pull_policy: 'When to pull the image.', hostname: 'Host name in the container.', mem_limit: 'Memory limit.', cpus: 'CPU limit.', extends: 'Reuses another service definition.',
  },
  build: { context: 'Directory with the files for the build.', dockerfile: 'Path of the Dockerfile inside the context.', args: 'Build-time ARG values.', target: 'Stage to build.', platforms: 'Platforms to build for.', secrets: 'Secrets for the build.' },
  healthcheck: { test: 'Command that checks the service.', interval: 'Time between checks.', timeout: 'Longest time for one check.', retries: 'Failures in a row before it is unhealthy.', start_period: 'Start-up time during which failures do not count.', start_interval: 'Time between checks during the start period.', disable: 'Turns off the health check of the image.' },
};
/** Meaning of a key in a Compose file, given the keys above it. */
function composeKey(path: string[]): string | undefined {
  const key = path[path.length - 1];
  const table = path.length === 1 ? 'top' : path[0] !== 'services' ? '' : path.length === 3 ? 'service' : path.length === 4 && /^(build|healthcheck)$/.test(path[2]) ? path[2] : '';
  if (path[0] === 'services' && path.length === 2) return 'Service: also its host name for the other services.';
  return table && Object.hasOwn(COMPOSE[table], key) ? COMPOSE[table][key] : undefined;
}

/** A Deployment, StatefulSet and so on must select the labels of its own pods. */
function checkSelector(b: Builder, m: Manifest | undefined, wanted: [string, string, SyntaxNode][], labels: Map<string, string>, helm: boolean) {
  if (!m || helm || !/^(Deployment|ReplicaSet|StatefulSet|DaemonSet)$/.test(m.kind)) return;
  for (const [k, v, n] of wanted) if (labels.get(k) !== v) b.error(`The pod template has no label ${code(`${k}: ${v}`)}, so the cluster refuses this ${m.kind}.`, n.start, n.end);
}

function yaml(src: string, shell?: RunShell): Out {
  const b = new Builder(src);
  const flow = flowKind(src), outline = flow && new Outline(b);
  const helm = !flow && looksLikeHelm(src);
  const docOf = (from: number) => { const e = /^---(\s|$)/m.exec(src.slice(from)); return manifestOf(src.slice(from, e ? from + e.index : undefined)); };
  let manifest = docOf(0);
  let wanted: [string, string, SyntaxNode][] = [], labels = new Map<string, string>();
  const compose = /^services:\s*(#.*)?$/m.test(src);
  const path: { indent: number; key: string }[] = [];
  let p = 0;
  while (p < src.length) {
    const end = b.lineEnd(p);
    const line = src.slice(p, end);
    let i = p + Math.max(line.search(/\S/), 0);
    const indent = i - p;
    if (!line.trim()) { p = end + 1; continue; }
    if (line.slice(0, indent).includes('\t')) b.error('YAML does not allow tabs for indentation.', p, i);
    if (helm && src.startsWith('{{', i)) {
      const close = src.indexOf('}}', i), stop = close < 0 ? end : Math.max(b.lineEnd(close), end);
      b.add('substitution', i, stop, templateText(src.slice(i, stop).trim()));
      p = stop + 1; continue;
    }
    if (/^---(\s|$)/.test(line)) { checkSelector(b, manifest, wanted, labels, helm); wanted = []; labels = new Map(); path.length = 0; manifest = docOf(end + 1); }
    if (/^(---|\.\.\.)(\s|$)/.test(line)) { b.add('operator', p, p + 3, line.startsWith('---') ? 'Starts a new document.' : 'Ends the document.'); i = p + 3; }
    else if (line.startsWith('%')) { b.add('keyword', p, end, 'Directive for the YAML parser.'); p = end + 1; continue; }
    while (src[i] === '-' && (i + 1 >= end || /\s/.test(src[i + 1]))) {
      b.add('operator', i, i + 1, 'List item.');
      outline?.dash(i - p);
      i++; while (i < end && /[ \t]/.test(src[i])) i++;
    }
    if (i < end && /\S/.test(src[i])) {
      const colon = yamlColon(src, i, end);
      if (colon >= 0) {
        const key = src.slice(i, colon).trim();
        const rest = src.slice(colon + 1, end).replace(/(^|\s)#.*$/, '').trim();
        const next = src.slice(end + 1).split('\n', 40).find(l => l.trim() && !l.trim().startsWith('#'));
        const deeper = !!next && (next.search(/\S/) > indent || (next.search(/\S/) === indent && /^\s*-(\s|$)/.test(next)));
        while (path.length && path[path.length - 1].indent >= i - p) path.pop();
        path.push({ indent: i - p, key });
        const keys = path.map(x => x.key.replace(/^(["'])(.*)\1$/, '$2'));
        const field = manifest ? manifestKey(manifest, keys) : undefined;
        if (field?.warn) b.warn(field.warn, i, colon);
        const known = compose ? composeKey(keys) : field?.text;
        const node = b.add(key === '<<' ? 'operator' : 'identifier', i, colon + 1, key === '<<' ? 'Merge key: copies the keys of the referenced map into this one (YAML 1.1 extension).' : `Key ${code(key)}.${known ? ` ${known}` : ''}${rest ? '' : deeper ? ' Its value is the indented block below.' : ' No value, so it is null.'}`);
        outline?.key(path[path.length - 1].indent, keys[keys.length - 1], node);
        i = colon + 1;
        if (helm && rest.includes('{{')) {
          b.add('substitution', i, end, templateText(/\{\{.*?\}\}/.exec(rest)?.[0] ?? rest));
          p = end + 1; continue;
        }
        if (manifest && rest) {
          const at = b.nodes.length;
          const stop = yamlValue(b, i, end, indent);
          const n = b.nodes.slice(at).find(x => x.raw === rest);
          if (n && /^(string|number|keyword)$/.test(n.kind)) {
            const v = manifestValue(manifest, keys, rest), plain = rest.replace(/^(["'])(.*)\1$/, '$2'), where = keys.slice(0, -1).join('.');
            if (v.text) n.explanation = v.text;
            if (v.warn) b.warn(v.warn, n.start, n.end);
            if (v.error) b.error(v.error, n.start, n.end);
            if (where === 'spec.selector.matchLabels') wanted.push([keys[keys.length - 1], plain, n]);
            if (where === 'spec.template.metadata.labels') labels.set(keys[keys.length - 1], plain);
          }
          p = (stop > end ? b.lineEnd(stop) : end) + 1;
          continue;
        }
      } else if (helm && src.slice(i, end).includes('{{')) {
        b.add('substitution', i, end, templateText(/\{\{.*?\}\}/.exec(src.slice(i, end))?.[0] ?? ''));
        p = end + 1; continue;
      }
      const at = b.nodes.length, stop = yamlValue(b, i, end, indent);
      outline?.value(b.nodes.slice(at));
      p = (stop > end ? b.lineEnd(stop) : end) + 1;
      continue;
    }
    p = end + 1;
  }
  checkSelector(b, manifest, wanted, labels, helm);
  if (flow && outline) explainFlow(b, outline.root, flow, shell);
  return b;
}

// ---------------------------------------------------------------- TOML

function tomlValue(b: Builder, i: number, parent?: SyntaxNode, stopAt = b.src.length): number {
  const { src } = b;
  while (i < stopAt && /\s/.test(src[i])) i++;
  if (i >= stopAt) return i;
  const c = src[i];
  const triple = src.startsWith('"""', i) || src.startsWith("'''", i);
  if (triple) {
    const q = src.slice(i, i + 3);
    let e = src.indexOf(q, i + 3);
    if (q === '"""') while (e > 0 && src[e - 1] === '\\') e = src.indexOf(q, e + 1);
    if (e < 0) { b.error('Unclosed multi-line string.', i, src.length); b.add('string', i, src.length, 'Unclosed string.', parent, 'structural'); return src.length; }
    b.add('string', i, e + 3, q === '"""' ? 'Multi-line string: escapes work; a newline right after the opening quotes is dropped.' : 'Multi-line literal string: nothing is escaped.', parent);
    return e + 3;
  }
  if (c === '"' || c === "'") {
    const e = quoteEnd(src, i, c === '"');
    const line = Math.min(b.lineEnd(i), stopAt);
    if (e < 0 || e > line) { b.error('Unclosed string.', i, line); b.add('string', i, line, 'Unclosed string.', parent, 'structural'); return line; }
    const bad = c === '"' ? /\\(?!["\\bfnrte]|x[\da-fA-F]{2}|u[\da-fA-F]{4}|U[\da-fA-F]{8})./.exec(src.slice(i, e).replace(/\\\\/g, '__')) : null;
    if (bad) b.error(`${code(bad[0])} is not a valid escape. Use single quotes for Windows paths, or double every backslash.`, i, e);
    b.add('string', i, e, c === '"' ? 'String: escapes such as `\\n` work.' : 'Literal string: backslashes are kept as they are.', parent);
    return e;
  }
  if (c === '[' || c === '{') {
    const e = bracketEnd(src, i);
    if (e < 0 || e > stopAt) { const l = Math.min(b.lineEnd(i), stopAt); b.error('Missing closing bracket.', i, l); b.add('argument', i, l, 'Unclosed value.', parent, 'structural'); return l; }
    const n = b.add('argument', i, e, c === '[' ? 'Array.' : 'Inline table.', parent)!;
    b.depth++;
    if (b.depth < MAX_DEPTH) for (const [s, t] of items(src, i + 1, e - 1)) {
      const eq = c === '{' ? src.indexOf('=', s) : -1;
      if (eq > 0 && eq < t) { b.add('identifier', s, eq, 'Key.', n); tomlValue(b, eq + 1, n, t); } else tomlValue(b, s, n, t);
    }
    b.depth--;
    return e;
  }
  const line = Math.min(b.lineEnd(i), stopAt);
  const hash = src.indexOf('#', i);
  const e = hash >= 0 && hash < line ? hash : line;
  const v = src.slice(i, e).trim();
  const at = i + v.length;
  let kind: SyntaxKind = 'number', text = '';
  if (v === 'true' || v === 'false') { kind = 'keyword'; text = `Boolean ${v}.`; }
  else if (/^[-+]?(0|[1-9](_?\d)*)$/.test(v)) text = `Integer${v.includes('_') ? '; underscores only make it easier to read' : ''}.`;
  else if (/^0x[\da-f_]+$/i.test(v)) text = 'Hexadecimal integer.';
  else if (/^0o[0-7_]+$/.test(v)) text = 'Octal integer.';
  else if (/^0b[01_]+$/.test(v)) text = 'Binary integer.';
  else if (/^[-+]?(inf|nan)$/.test(v)) text = 'Special decimal number (infinity or not-a-number).';
  else if (/^[-+]?(0|[1-9][\d_]*)(\.\d[\d_]*)?(e[-+]?\d+)?$/i.test(v)) text = 'Decimal number.';
  else if (/^\d{4}-\d{2}-\d{2}([Tt ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?([Zz]|[-+]\d{2}:\d{2})?)?$/.test(v)) text = /[Zz]$|[-+]\d{2}:\d{2}$/.test(v) ? 'Date and time with a UTC offset.' : v.length > 10 ? 'Local date and time, without a time zone.' : 'Date.';
  else if (/^\d{2}:\d{2}(:\d{2})?/.test(v)) text = 'Local time.';
  else {
    kind = 'unknown';
    text = v === 'null' ? 'Not valid: TOML has no null. Leave the key out.' : /^0\d+$/.test(v) ? `Not valid: leading zeros are not allowed. Octal is written 0o${v.slice(1)}.` : 'Not valid: text must be in quotes.';
    b.error(text.replace('Not valid: ', '').replace(/^./, x => x.toUpperCase()), i, Math.max(at, i + 1));
  }
  b.add(kind, i, Math.max(at, i), text || 'Value.', parent, kind === 'unknown' ? 'structural' : 'verified');
  return Math.max(at, i);
}

function toml(src: string): Out {
  const b = new Builder(src);
  let p = 0, table = '';
  while (p < src.length) {
    if (/\s/.test(src[p])) { p++; continue; }
    const end = b.lineEnd(p);
    if (src[p] === '#') { b.add('comment', p, end, 'Comment: ignored.'); p = end + 1; continue; }
    const head = /^(\[\[?)\s*([^\]\n]+?)\s*(\]\]?)/.exec(src.slice(p, end));
    if (head && head[1].length === head[3].length) {
      table = head[2];
      b.add('clause', p, p + head[0].length, head[1] === '[[' ? `Adds a new element to the array of tables ${code(table)}. The keys below belong to it.` : `Table ${code(table)}. The keys below belong to it until the next header.${table.includes('.') ? ' Dots mean nesting.' : ''}`);
      p += head[0].length;
      continue;
    }
    let eq = -1;
    for (let k = p; k < end; k++) {
      if (src[k] === '"' || src[k] === "'") { const e = quoteEnd(src, k, src[k] === '"'); if (e < 0 || e > end) break; k = e - 1; }
      else if (src[k] === '=') { eq = k; break; }
    }
    if (eq < 0) { b.error('Expected `key = value` or a `[table]` header.', p, end); b.add('unknown', p, end, 'Not valid TOML on its own.', undefined, 'structural'); p = end + 1; continue; }
    const key = src.slice(p, eq).trim();
    b.add('identifier', p, eq, `Key ${code(key)}${table ? ` in table ${code(table)}` : ' at the top level'}.${/^[^"']+\./.test(key) ? ' Dots mean nesting.' : ''}`);
    b.add('operator', eq, eq + 1, 'Assigns the value to the key.');
    let k = eq + 1; while (k < end && /[ \t]/.test(src[k])) k++;
    if (k >= end || src[k] === '#') { b.error('A key needs a value.', p, eq + 1); p = k; continue; }
    p = Math.max(tomlValue(b, k), eq + 1);
  }
  return b;
}

// ---------------------------------------------------------------- CSS

const PROPS: Record<string, string> = {
  display: 'how the element and its children are laid out', position: 'how the element is positioned', top: 'offset from the top', right: 'offset from the right', bottom: 'offset from the bottom', left: 'offset from the left', 'z-index': 'stacking order',
  width: 'width', 'min-width': 'smallest allowed width', 'max-width': 'largest allowed width', height: 'height', 'min-height': 'smallest allowed height', 'max-height': 'largest allowed height', 'box-sizing': 'whether width and height include padding and border',
  margin: 'space outside the border', padding: 'space between the border and the content', border: 'border width, style and color', 'border-radius': 'corner rounding', outline: 'line drawn outside the border, taking no space', 'box-shadow': 'shadow around the box',
  color: 'text color', background: 'background color, image and position', 'background-color': 'background color', opacity: 'transparency, from 0 to 1',
  font: 'font shorthand', 'font-family': 'fonts to use, in order of preference', 'font-size': 'text size', 'font-weight': 'text thickness', 'line-height': 'height of each text line', 'text-align': 'horizontal text alignment', 'text-decoration': 'underline and similar lines', 'white-space': 'how spaces and line breaks are handled',
  flex: 'how a flex item grows, shrinks and its starting size', 'flex-direction': 'main axis direction', 'flex-wrap': 'whether flex items wrap onto new lines', gap: 'space between flex or grid items', 'justify-content': 'alignment along the main axis', 'align-items': 'alignment of items across the main axis', 'align-self': 'cross-axis alignment of this one item', order: 'visual order of a flex or grid item',
  'grid-template-columns': 'the grid columns', 'grid-template-rows': 'the grid rows', 'grid-template-areas': 'named grid areas, drawn row by row', 'grid-area': 'which grid area the element occupies', 'grid-column': 'columns the element spans', 'grid-row': 'rows the element spans',
  'container-type': 'makes the element a container that `@container` rules can query', overflow: 'what happens to content that does not fit', content: 'text of a `::before` or `::after` element', cursor: 'mouse pointer shape', transition: 'smooth changes between values', animation: 'keyframe animation', transform: 'moves, rotates or scales the element', visibility: 'whether the element is visible', filter: 'graphical effects such as blur',
};
const VALUES: Record<string, string> = {
  'var(': 'Uses a custom property; text after a comma is the fallback.', 'calc(': 'Computes a value.', 'min(': 'Uses the smallest of the values.', 'max(': 'Uses the largest of the values.', 'clamp(': 'Preferred value kept between a minimum and a maximum.',
  'minmax(': 'Track size between a minimum and a maximum.', 'repeat(': 'Repeats grid tracks.', 'oklch(': 'Color from lightness, chroma and hue.', 'rgb(': 'Color from red, green and blue.', 'hsl(': 'Color from hue, saturation and lightness.', 'url(': 'Loads a file.',
};
const AT: Record<string, string> = {
  media: 'Applies the rules inside only when the screen or user settings match', container: 'Applies the rules inside only when the container matches', layer: 'Cascade layers: later layers win over earlier ones', supports: 'Applies the rules inside only when the browser supports this', import: 'Loads another stylesheet', keyframes: 'Defines the steps of an animation', 'font-face': 'Defines a custom font', property: 'Registers a custom property', charset: 'Character encoding of the file', tailwind: 'Tailwind CSS v3 directive', use: 'Sass: loads a module', mixin: 'Sass: defines a mixin', include: 'Sass: uses a mixin',
};
const PSEUDO: Record<string, string> = {
  hover: 'while the pointer is over it', focus: 'while it has focus', 'focus-visible': 'while it has focus that should be shown, such as from the keyboard', 'focus-within': 'while it or a descendant has focus', active: 'while it is being pressed', visited: 'a link already visited', disabled: 'a disabled control', checked: 'a checked control', root: 'the document root (`html`)', 'first-child': 'the first child of its parent', 'last-child': 'the last child of its parent',
  'nth-child': 'children whose position matches', 'nth-of-type': 'elements of its type whose position matches', not: 'elements that do not match the list', is: 'elements that match any in the list', where: 'like `:is()`, but adds no specificity', has: 'elements that contain a match', before: 'generated content before the element’s content', after: 'generated content after the element’s content', placeholder: 'placeholder text of an input', selection: 'text the user has selected', marker: 'the bullet or number of a list item', empty: 'elements without children',
};

function cssSelector(b: Builder, start: number, end: number) {
  const { src } = b;
  const n = b.add('identifier', start, end, src.slice(start, end).includes(',') ? 'Selector list: the rule applies to elements that match any of these.' : 'Selector: the rule applies to elements that match.');
  if (!n) return;
  let i = n.start, seen = false;
  while (i < n.end) {
    const rest = src.slice(i, n.end);
    let m: RegExpExecArray | null;
    const add = (kind: SyntaxKind, len: number, text: string, conf: Confidence = 'verified') => { b.add(kind, i, i + len, text, n, conf); i += len; };
    if ((m = /^\s*([>+~,])\s*/.exec(rest))) {
      const t: Record<string, string> = { '>': 'Child: directly inside the element before it.', '+': 'Next sibling: right after the element before it.', '~': 'Later sibling: anywhere after the element before it, same parent.', ',': 'Or: starts another selector.' };
      add('operator', m[0].length, t[m[1]]); seen = false;
    } else if ((m = /^\s+/.exec(rest))) { i += m[0].length; if (seen) n.explanation = n.explanation!.replace(/( A space means.*)?$/, ' A space means “anywhere inside”.'); }
    else if ((m = /^\.[\w-]+/.exec(rest))) { add('identifier', m[0].length, `Elements with class ${code(m[0].slice(1))}.`); seen = true; }
    else if ((m = /^#[\w-]+/.exec(rest))) { add('identifier', m[0].length, `The element with id ${code(m[0].slice(1))}.`); seen = true; }
    else if ((m = /^\[[^\]]*\]/.exec(rest))) { add('identifier', m[0].length, m[0].includes('=') ? 'Elements whose attribute matches this value.' : 'Elements that have this attribute.'); seen = true; }
    else if ((m = /^::?([\w-]+)/.exec(rest))) {
      let len = m[0].length;
      if (rest[len] === '(') { let d = 0, k = len; for (; k < rest.length; k++) { if (rest[k] === '(') d++; else if (rest[k] === ')' && --d === 0) { k++; break; } } len = k; }
      const d = PSEUDO[m[1]];
      add('keyword', len, d ? `Matches ${d}.` : `Pseudo-${m[0].startsWith('::') ? 'element' : 'class'} ${code(m[0])}.`, d ? 'verified' : 'structural'); seen = true;
    } else if ((m = /^[*&]/.exec(rest))) { add('operator', 1, m[0] === '*' ? 'Any element.' : 'The selector of the surrounding rule.'); seen = true; }
    else if ((m = /^[\w-]+%?/.exec(rest))) { add('identifier', m[0].length, /%$|^(from|to)$/.test(m[0]) ? 'Point in the animation.' : `${code(`<${m[0]}>`)} elements.`); seen = true; }
    else i++;
  }
}

function cssDeclaration(b: Builder, start: number, end: number) {
  const { src } = b;
  const colon = src.indexOf(':', start);
  if (colon < 0 || colon >= end) { if (src.slice(start, end).trim()) { b.add('unknown', start, end, 'Not a `property: value` pair.', undefined, 'structural'); b.error('Expected `property: value`.', start, end); } return; }
  const prop = src.slice(start, colon).trim();
  const known = PROPS[prop];
  b.add('option', start, colon, prop.startsWith('--') ? `Custom property. Use it with ${code(`var(${prop})`)}.` : known ? `Sets ${known}.` : `CSS property ${code(prop)}.`, undefined, known || prop.startsWith('--') ? 'verified' : 'structural');
  const v = b.add('option-value', colon + 1, end, `Value of ${code(prop)}.`);
  if (!v) { b.error('A property needs a value.', start, end); return; }
  if (/!important$/.test(v.raw)) v.explanation += ' `!important` makes it win over normal rules.';
  const re = /(--)?[a-z-]+\(/g;
  for (let m = re.exec(v.raw); m; m = re.exec(v.raw)) if (VALUES[m[0]]) {
    let d = 0, k = m.index;
    for (; k < v.raw.length; k++) { if (v.raw[k] === '(') d++; else if (v.raw[k] === ')' && --d === 0) { k++; break; } }
    b.add('substitution', v.start + m.index, v.start + k, VALUES[m[0]], v);
    re.lastIndex = k;
  }
}

function css(src: string): Out {
  const b = new Builder(src);
  if (!/[{};]/.test(src)) {
    // A lone selector or declaration, as in the selector table.
    if (/^\s*(--)?[a-z-]+\s*:\s/.test(src)) cssDeclaration(b, 0, src.length); else cssSelector(b, 0, src.length);
    return b;
  }
  let start = 0, depth = 0, paren = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') {
      let e = src.indexOf('*/', i + 2);
      if (e < 0) { b.error('Unclosed comment.', i, src.length); e = src.length - 2; }
      const stop = Math.max(e + 2, i + 1);
      if (!src.slice(start, i).trim()) { b.add('comment', i, stop, 'Comment: ignored.'); start = stop; }
      i = stop - 1;
    } else if (c === '"' || c === "'") {
      const e = quoteEnd(src, i, true);
      if (e < 0) { b.error('Unclosed string.', i, src.length); break; }
      i = e - 1;
    } else if (c === '(') paren++;
    else if (c === ')') paren = Math.max(0, paren - 1);
    else if (!paren && (c === '{' || c === ';' || c === '}')) {
      const text = src.slice(start, i).trim();
      const at = /^@([\w-]+)/.exec(text);
      if (at) b.add('clause', start, i, `${AT[at[1]] ?? `At-rule ${code(at[0])}`}.`, undefined, AT[at[1]] ? 'verified' : 'structural');
      else if (text && c === '{') cssSelector(b, start, i);
      else if (text) cssDeclaration(b, start, i);
      if (c === '{') depth++;
      if (c === '}' && --depth < 0) { b.error('Unexpected closing brace.', i, i + 1); depth = 0; }
      start = i + 1;
    }
  }
  if (src.slice(start).trim()) cssDeclaration(b, start, src.length);
  if (depth > 0) b.error('Missing closing brace.', src.length - 1, src.length);
  return b;
}

// ---------------------------------------------------------------- Markdown

function mdInline(b: Builder, parent: SyntaxNode | undefined, start: number, end: number) {
  const { src } = b;
  const rules: [RegExp, SyntaxKind, string][] = [
    [/^\\[^\w\s]/, 'string', 'Backslash: shows the next character as it is.'], [/^(`+)[^`]+?\1/, 'string', 'Inline code.'],
    [/^!\[[^\]\n]*\]\([^)\n]*\)/, 'url', 'Image: alternative text, then the address.'], [/^\[\^[^\]\n]+\]/, 'operator', 'Footnote reference.'],
    [/^\[[^\]\n]*\]\([^)\n]*\)/, 'url', 'Link: visible text, then the address.'], [/^\[[^\]\n]+\]\[[^\]\n]*\]/, 'url', 'Reference link: the address is defined elsewhere.'],
    [/^<https?:[^>\s]+>|^https?:\/\/[^\s)]+/, 'url', 'Address turned into a link.'], [/^(\*\*\*|___)\S[^\n]*?\1/, 'keyword', 'Bold and italic text.'], [/^(\*\*|__)\S[^\n]*?\1/, 'keyword', 'Bold text.'],
    [/^~~\S[^\n]*?~~/, 'keyword', 'Struck-through text (GitHub Flavored Markdown).'], [/^(\*|_)[^\s*_][^\n*_]*\1/, 'keyword', 'Italic text.'], [/^<\/?[a-z][^>\n]*>/i, 'clause', 'Raw HTML. Many sites remove or restrict it.'],
  ];
  const limit = Math.min(end, start + 2000);
  for (let i = start; i < limit;) {
    if (!/[\\`!\[<h*_~]/.test(src[i])) { i++; continue; }
    const rest = src.slice(i, limit);
    const r = rules.find(([re, k]) => re.test(rest) && !(k === 'keyword' && src[i] === '_' && /\w/.test(src[i - 1] ?? '')));
    if (!r) { i++; continue; }
    const len = r[0].exec(rest)![0].length;
    b.add(r[1], i, i + len, r[2], parent);
    i += len;
  }
}

function markdown(src: string): Out {
  const b = new Builder(src);
  let p = 0, first = true;
  while (p < src.length) {
    const end = b.lineEnd(p), line = src.slice(p, end);
    const next = end < src.length ? src.slice(end + 1, b.lineEnd(end + 1)) : '';
    const i = p + Math.max(line.search(/\S/), 0);
    const body = src.slice(i, end);
    let m: RegExpExecArray | null, stop = end;
    const block = (kind: SyntaxKind, to: number, text: string, inline = true) => { const n = b.add(kind, i, to, text); if (inline && n) mdInline(b, n, n.start, n.end); };
    if (!body.trim()) { /* blank line: separates blocks */ }
    else if ((m = /^(`{3,}|~{3,})\s*(\S*)/.exec(body))) {
      let q = end + 1, close = -1;
      while (q < src.length) { const e = b.lineEnd(q); if (src.slice(q, e).trim().startsWith(m[1])) { close = e; break; } q = e + 1; }
      if (close < 0) b.warn('This code block is not closed.', i, end);
      stop = close < 0 ? src.length : close;
      block('scriptblock', stop, `Code block${m[2] ? ` in ${code(m[2])}` : ''}: shown exactly as written.`, false);
    } else if (first && body.trim() === '---') {
      const e = src.indexOf('\n---', end); stop = e < 0 ? end : e + 4;
      block('clause', stop, e < 0 ? 'Horizontal line.' : 'Front matter: page settings in YAML, used by many site generators.', false);
    } else if ((m = /^(#{1,6})\s/.exec(body))) block('clause', end, `Heading, level ${m[1].length}.`);
    else if (/^#{1,6}[^\s#]/.test(body)) { block('argument', end, 'Plain text: a heading needs a space after `#`.'); }
    else if (/^([-*_])(\s*\1){2,}\s*$/.test(body)) block('operator', end, 'Horizontal line.', false);
    else if (/^\|?[\s:|-]*-[\s:|-]*$/.test(body) && body.includes('-') && /[|:]/.test(body)) block('operator', end, 'Table separator. `:---` aligns left, `:---:` centers, `---:` aligns right.', false);
    else if (/^\|/.test(body) || (body.includes('|') && /^\s*\|?\s*:?-+/.test(next))) block('clause', end, /^\s*\|?[\s:|-]*-[\s:|-]*$/.test(next) && next.includes('|') ? 'Table header row.' : 'Table row. `|` separates the cells.');
    else if ((m = /^([-*+])\s+\[([ xX])\]\s/.exec(body))) block('operator', end, `Task list item, ${m[2] === ' ' ? 'not done' : 'done'} (GitHub Flavored Markdown).`);
    else if (/^[-*+]\s/.test(body)) block('operator', end, `Bullet list item${i > p ? ', nested by indentation' : ''}.`);
    else if (/^\d{1,9}[.)]\s/.test(body)) block('operator', end, 'Numbered list item. Only the first number matters; the rest count up.');
    else if ((m = /^>\s*\[!(\w+)\]/.exec(body))) block('keyword', end, `Alert box of type ${m[1].toLowerCase()} (GitHub).`, false);
    else if (/^>/.test(body)) block('string', end, 'Quote.');
    else if (/^\[\^[^\]]+\]:/.test(body)) block('operator', end, 'Footnote text.');
    else if (/^\[[^\]]+\]:/.test(body)) block('url', end, 'Defines the address for a reference link.', false);
    else if (/^(=+|-+)\s*$/.test(next) && !first) block('argument', end, 'Heading, underlined by the next line.');
    else block('argument', end, `Paragraph text.${/ {2}$/.test(line) || /\\$/.test(body) ? ' The ending forces a line break.' : ''}`);
    if (body.trim()) first = false;
    p = stop + 1;
  }
  return b;
}

// ---------------------------------------------------------------- keys

const KEYS = /<([^<>\s]|[^<>\n]+)>/g;
/** True for tldr key sequences such as `<Ctrl b><d>`; `<path/to/file>` is not one. */
export const isKeySequence = (s: string) => /^\s*(\{\{)?<(([^<>\s])|(Ctrl|Alt|Shift|Super|Cmd|Option|Fn|Win|Windows|Command|Meta)( [^<>\n]+)?|Esc|Escape|Enter|Return|Tab|Space|Spacebar|Backspace|Delete|Del|Insert|Home|End|PageUp|PageDown|Page Up|Page Down|F\d{1,2}|Arrow ?\w+|Up|Down|Left|Right|\w+Click|\w+ click)>/i.test(s);

function keys(src: string): Out {
  const b = new Builder(src);
  let last = 0, count = 0;
  const rest = (to: number) => { const t = src.slice(last, to).trim(); if (t && !/^[{}|\s]*$/.test(t)) b.add('argument', last, to, 'Type this text.', undefined, 'structural'); else if (t.includes('|')) b.add('operator', last + src.slice(last, to).indexOf('|'), last + src.slice(last, to).indexOf('|') + 1, 'Or: either key works.'); };
  for (const m of src.matchAll(KEYS)) {
    rest(m.index);
    const parts = m[1].trim().split(/\s+/);
    const mod = parts.length > 1 && /^(ctrl|alt|shift|super|cmd|option|fn|win|windows|command|meta)$/i.test(parts[0]);
    b.add('keyword', m.index, m.index + m[0].length, mod ? `${count ? 'Then hold' : 'Hold'} ${code(parts.slice(0, -1).join(' + '))} and press ${code(parts[parts.length - 1])}.` : `${count ? 'Then press' : 'Press'} ${code(m[1])}.`);
    last = m.index + m[0].length;
    count++;
  }
  rest(src.length);
  return b;
}

const IMPL: Record<Lang, (s: string, shell?: RunShell) => Out> = { git: gitFile, tmux: (s, shell) => tmux(s, shell), systemd: (s, shell) => systemd(s, shell), nginx: s => nginx(s), mysql: s => mysql(s), redis: s => redis(s), json: s => json(s), yaml, toml, html: s => html(s, css), css, javascript: s => javascript(s), vue: s => vue(s, css), nix, lua, vim, arduino, markdown, regex, keys };
/** `shell` explains commands inside of a file, such as `run` in a workflow. */
export function explainLang(src: string, lang: Lang, shell?: RunShell): Out { const { nodes, diagnostics, programs, risks, flow } = IMPL[lang](src, shell); return { nodes, diagnostics, programs, risks, flow }; }
