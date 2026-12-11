/**
 * Small, safe Markdown parser (CommonMark subset). It produces a plain data tree,
 * never HTML strings: raw HTML in the source stays literal text, and links are
 * kept only for http(s), mailto and in-app paths.
 */

export const MAX_MARKDOWN = 100_000;

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'code'; v: string }
  | { t: 'strong' | 'em' | 'del'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] }
  | { t: 'br' };

export type Block =
  | { t: 'heading'; level: number; c: Inline[] }
  | { t: 'para'; c: Inline[] }
  | { t: 'code'; lang: string; v: string }
  | { t: 'quote'; c: Block[] }
  | { t: 'list'; ordered: boolean; start: number; items: { task?: boolean; done?: boolean; c: Block[] }[] }
  | { t: 'table'; align: ('left' | 'center' | 'right' | null)[]; head: Inline[][]; rows: Inline[][][] }
  | { t: 'hr' };

export function safeHref(raw: string): string | null {
  const h = raw.trim();
  if (/^https?:\/\//i.test(h) || /^mailto:/i.test(h)) return h;
  if (/^\/(?!\/)/.test(h) || h.startsWith('#')) return h;
  return null;
}

const MAX_NEST = 8;

export function parseInline(src: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let buf = '';
  const flush = () => { if (buf) { out.push({ t: 'text', v: buf }); buf = ''; } };
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\' && i + 1 < src.length && /[\\`*_~[\]()#+\-.!|<>]/.test(src[i + 1])) { buf += src[i + 1]; i += 2; continue; }
    if (c === '\n') { if (buf.endsWith('  ') || buf.endsWith('\\')) { buf = buf.replace(/( +|\\)$/, ''); flush(); out.push({ t: 'br' }); } else buf += ' '; i++; continue; }
    if (c === '`') {
      let n = 0; while (src[i + n] === '`') n++;
      const fence = '`'.repeat(n);
      const end = src.indexOf(fence, i + n);
      if (end > 0) { flush(); let v = src.slice(i + n, end); if (/^ .* $/.test(v)) v = v.slice(1, -1); out.push({ t: 'code', v }); i = end + n; continue; }
      buf += fence; i += n; continue;
    }
    if (depth < MAX_NEST && (c === '*' || c === '_' || c === '~')) {
      const two = src.slice(i, i + 2);
      const marker = two === '**' || two === '__' || two === '~~' ? two : c === '~' ? '' : c;
      if (marker) {
        const end = src.indexOf(marker, i + marker.length + 1);
        const inner = end > 0 ? src.slice(i + marker.length, end) : '';
        const wordish = c === '_' && /\w/.test(src[i - 1] ?? '');
        if (end > 0 && inner.trim() === inner && inner && !wordish) {
          flush();
          out.push({ t: marker === '~~' ? 'del' : marker.length === 2 ? 'strong' : 'em', c: parseInline(inner, depth + 1) });
          i = end + marker.length; continue;
        }
      }
    }
    if (c === '[' && depth < MAX_NEST) {
      const close = findClose(src, i);
      if (close > 0 && src[close + 1] === '(') {
        let pe = -1;
        for (let d = 0, j = close + 1; j < src.length && j < close + 2048; j++) { if (src[j] === '(') d++; else if (src[j] === ')' && --d === 0) { pe = j; break; } }
        if (pe > 0) {
          const label = src.slice(i + 1, close);
          const href = safeHref(src.slice(close + 2, pe).split(/\s+"/)[0]);
          flush();
          if (href) out.push({ t: 'link', href, c: parseInline(label, depth + 1) });
          else out.push(...parseInline(label, depth + 1));
          i = pe + 1; continue;
        }
      }
    }
    if (c === '<') {
      const m = /^<(https?:\/\/[^\s<>]+)>/.exec(src.slice(i));
      if (m) { flush(); out.push({ t: 'link', href: m[1], c: [{ t: 'text', v: m[1] }] }); i += m[0].length; continue; }
    }
    buf += c; i++;
  }
  flush();
  return out;
}

function findClose(s: string, open: number): number {
  let d = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '[') d++;
    else if (s[i] === ']' && --d === 0) return i;
  }
  return -1;
}

const splitRow = (l: string) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
const LIST_RE = /^( {0,3})([-*+]|(\d{1,9})[.)])( +|$)/;

export function parseMarkdown(src: string, depth = 0): Block[] {
  const lines = src.slice(0, MAX_MARKDOWN).replace(/\r\n?/g, '\n').split('\n');
  const out: Block[] = [];
  let i = 0;
  const isBreak = (l: string) => /^ {0,3}(#{1,6}( |$)|```|~~~|>|([-*_])( *\3){2,} *$)/.test(l) || LIST_RE.test(l);
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    let m: RegExpExecArray | null;
    if ((m = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)/.exec(l))) {
      const fence = m[1];
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith(fence)) body.push(lines[i++]);
      i++;
      out.push({ t: 'code', lang: m[2].toLowerCase(), v: body.join('\n') });
      continue;
    }
    if ((m = /^ {0,3}(#{1,6})(?: +(.*?))?(?: +#+)? *$/.exec(l))) { out.push({ t: 'heading', level: m[1].length, c: parseInline(m[2] ?? '') }); i++; continue; }
    if (/^ {0,3}([-*_])( *\1){2,} *$/.test(l)) { out.push({ t: 'hr' }); i++; continue; }
    if (/^ {0,3}>/.test(l)) {
      const body: string[] = [];
      while (i < lines.length && lines[i].trim() && /^ {0,3}>/.test(lines[i])) body.push(lines[i++].replace(/^ {0,3}> ?/, ''));
      out.push({ t: 'quote', c: depth < MAX_NEST ? parseMarkdown(body.join('\n'), depth + 1) : [{ t: 'para', c: parseInline(body.join('\n')) }] });
      continue;
    }
    if (l.includes('|') && i + 1 < lines.length && /^ *\|? *:?-+:? *(\| *:?-+:? *)*\|? *$/.test(lines[i + 1])) {
      const head = splitRow(l);
      const align = splitRow(lines[i + 1]).map(a => (a.startsWith(':') && a.endsWith(':') ? 'center' : a.endsWith(':') ? 'right' : a.startsWith(':') ? 'left' : null));
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(splitRow(lines[i++]).slice(0, head.length).map(c => parseInline(c)));
      out.push({ t: 'table', align, head: head.map(h => parseInline(h)), rows });
      continue;
    }
    if ((m = LIST_RE.exec(l))) {
      const ordered = !!m[3];
      const start = ordered ? parseInt(m[3], 10) : 1;
      const items: { task?: boolean; done?: boolean; c: Block[] }[] = [];
      while (i < lines.length) {
        const im = LIST_RE.exec(lines[i]);
        if (!im || !!im[3] !== ordered) break;
        const indent = im[0].length;
        const body = [lines[i].slice(indent)];
        i++;
        while (i < lines.length) {
          const n = lines[i];
          if (!n.trim()) { if (i + 1 < lines.length && /^ {2,}/.test(lines[i + 1])) { body.push(''); i++; continue; } break; }
          if (/^ {2,}/.test(n)) { body.push(n.replace(new RegExp(`^ {1,${Math.max(indent, 2)}}`), '')); i++; continue; }
          if (LIST_RE.test(n) || isBreak(n)) break;
          body.push(n); i++;
        }
        let text = body.join('\n');
        const task = /^\[([ xX])\] /.exec(text);
        if (task) text = text.slice(4);
        items.push({ ...(task ? { task: true, done: task[1] !== ' ' } : {}), c: depth < MAX_NEST ? parseMarkdown(text, depth + 1) : [{ t: 'para', c: parseInline(text) }] });
      }
      out.push({ t: 'list', ordered, start, items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !(para.length && isBreak(lines[i]))) para.push(lines[i++]);
    out.push({ t: 'para', c: parseInline(para.join('\n').trim()) });
  }
  return out;
}

/** Plain text of inline nodes (for search, aria labels and copying). */
export function inlineText(ns: Inline[]): string {
  return ns.map(n => (n.t === 'text' || n.t === 'code' ? n.v : n.t === 'br' ? '\n' : inlineText(n.c))).join('');
}
