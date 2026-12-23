import type { Explanation, SyntaxNode } from './types';

/** The parts of an imported tldr page that explanations are built from. */
export interface Page { id: string; name: string; description: string; examples: { description: string; command: string }[] }

type Example = Page['examples'][number];

/** Same collapse the library uses for its Explain links: {{[-r|--recursive]}} becomes -r. */
export const collapse = (cmd: string) => cmd.replace(/\{\{\[([^\]|]+)\|[^\]]+\]\}\}/g, '$1');

/** Splits on whitespace, keeping {{placeholders}} and quoted text whole. */
export function tokens(cmd: string): string[] {
  const out: string[] = [];
  let cur = '', quote = '', i = 0;
  while (i < cmd.length) {
    if (!quote && cmd.startsWith('{{', i)) {
      const end = cmd.indexOf('}}', i);
      if (end > 0) { cur += cmd.slice(i, end + 2); i = end + 2; continue; }
    }
    const c = cmd[i++];
    if (quote) { if (c === quote) quote = ''; cur += c; }
    else if (c === '"' || c === "'") { quote = c; cur += c; }
    else if (/\s/.test(c)) { if (cur) out.push(cur); cur = ''; }
    else cur += c;
  }
  if (cur) out.push(cur);
  return out;
}

/** Spellings of an example token: both sides of {{[-r|--recursive]}}, or the token itself. */
function spellings(t: string): string[] {
  const m = /^\{\{\[([^\]]+)\]\}\}(.*)$/.exec(t);
  return m ? m[1].split('|').map(s => s + m[2]) : [t];
}

function tokenMatches(t: string, u: string): boolean {
  const all = spellings(t);
  if (all.includes(u)) return true;
  return all.some(s => {
    const a = s.indexOf('{{'), b = s.lastIndexOf('}}');
    if (a < 0 || b < a) return false;
    const pre = s.slice(0, a), post = s.slice(b + 2);
    return u.length > pre.length + post.length && u.startsWith(pre) && u.endsWith(post) && (pre !== '' || !u.startsWith('-'));
  });
}

function exampleMatches(e: Example, source: string): boolean {
  if (collapse(e.command) === source || e.command === source) return true;
  const t = tokens(e.command), u = tokens(source);
  return t.length === u.length && t.every((x, k) => tokenMatches(x, u[k]));
}

/** `docker build` has the id common/docker-build. */
const slug = (p: Page) => p.id.split('/')[1];
const base = (program: string) => program.replace(/^.*[/\\]/, '').replace(/\.exe$/i, '').toLowerCase();
const flagOf = (raw: string) => (raw.startsWith('--') ? raw.split('=')[0] : /^\/[^:]+:/.test(raw) ? raw.split(':')[0] : raw);
const cite = (e: Example) => `tldr example: “${e.description}” — \`${collapse(e.command).replace(/\{\{/g, '<').replace(/\}\}/g, '>').replace(/`/g, "'")}\``;

function describeOption(raw: string, pages: Page[], matched: Example | undefined): string | undefined {
  const flag = flagOf(raw);
  const has = (e: Example) => tokens(e.command).some(t => spellings(t).some(s => s === raw || flagOf(s) === flag));
  const uses = pages.flatMap(p => p.examples).filter(has);
  if (matched && has(matched)) uses.unshift(matched);
  if (!uses.length) return undefined;
  // The example with the fewest options says the most about this one.
  const count = (e: Example) => tokens(e.command).filter(t => /^(\{\{\[)?-/.test(t)).length;
  const best = [...uses].sort((a, b) => count(a) - count(b))[0];
  const other = uses.flatMap(e => tokens(e.command)).map(spellings).find(s => s.length > 1 && s.some(x => flagOf(x) === flag))?.map(flagOf).filter(s => s !== flag);
  const letter = /^-(\w)$/.exec(flag)?.[1];
  // tldr marks the word a letter stands for, as in "[r]ecursively".
  const word = letter && uses.map(e => new RegExp(`(\\w*)\\[${letter}\\](\\w*)`).exec(e.description)).find(Boolean);
  return [
    other?.length ? `Same as \`${other.join('`, `')}\`.` : '',
    word ? `Stands for “${word[1]}${letter}${word[2]}”.` : '',
    `Used in this ${cite(best)}.`,
  ].filter(Boolean).join(' ');
}

function describePlaceholder(raw: string): string | undefined {
  const names = [...raw.matchAll(/\{\{([^{}]+)\}\}/g)].map(m => m[1]);
  if (!names.length) return undefined;
  if (names.length === 1 && names[0].includes('|')) return `Choose one: ${names[0].split('|').map(s => `\`${s}\``).join(', ')}.`;
  return `Placeholder: replace ${names.map(n => `\`${n}\``).join(' and ')} with your own value.`;
}

/** Programs and leading words whose pages could explain what the curated specs do not. */
export function wanted(r: Explanation): string[] {
  const out = new Set<string>();
  const all = flat(r.nodes);
  for (const c of r.commands) {
    const own = all.filter(n => n.command === c.program && n.start >= c.start && n.end <= c.end);
    if (c.known && !own.some(n => n.confidence === 'unknown')) continue;
    const words = own.filter(n => n.kind !== 'program' && n.kind !== 'option' && /^[\w.+-]+$/.test(n.raw)).slice(0, 2).map(n => n.raw.toLowerCase());
    const p = base(c.program);
    out.add(p);
    if (words[0]) out.add(`${p}-${words[0]}`);
    if (words[1]) out.add(`${p}-${words[0]}-${words[1]}`);
  }
  return [...out];
}

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);

/**
 * Fills gaps in an explanation from imported tldr pages. Nothing is guessed: every
 * added text is a page description, or quotes the example that uses the part.
 * `hint` is the page the user came from, if any.
 */
export function enrich(r: Explanation, pages: Page[], hint?: Page): Explanation {
  const all = hint ? [hint, ...pages.filter(p => p.id !== hint.id)] : pages;
  if (!all.length) return r;
  const source = r.source.trim();
  const find = (text: string) => {
    for (const p of all) { const e = p.examples.find(x => exampleMatches(x, text)); if (e) return { p, e }; }
    return undefined;
  };
  const whole = find(source);
  const byName = (n: string) => all.find(p => slug(p) === n);
  const commands = r.commands.map(c => {
    const page = c.known ? undefined : byName(base(c.program));
    return page ? { ...c, description: page.description, page: page.id } : c;
  });

  const visit = (n: SyntaxNode, inherited: SyntaxNode | undefined): SyntaxNode => {
    const children = n.children.map(c => visit(c, n));
    const c = n.command === undefined ? undefined : r.commands.filter(x => x.program === n.command && x.start <= n.start && x.end >= n.end).pop();
    if (!c || (n.confidence !== 'unknown' && n.confidence !== 'inferred') || inherited?.kind === 'path') return { ...n, children };
    const told = (explanation: string, extra: Partial<SyntaxNode> = {}): SyntaxNode => ({ ...n, children, explanation, confidence: 'tldr', ...extra });
    const p = base(c.program);
    const words = flat(r.nodes).filter(x => x.command === c.program && x.start >= c.start && x.end <= c.end && x.kind !== 'program' && x.kind !== 'option');
    const at = words.findIndex(x => x.id === n.id);
    const names = words.slice(0, 2).map(x => x.raw.toLowerCase());
    const sub = [byName(`${p}-${names.join('-')}`), byName(`${p}-${names[0]}`)].filter((x): x is Page => !!x);
    const own = byName(p);
    const evidence = [...new Set([...sub, ...(own ? [own] : []), ...(hint && (whole?.p === hint || slug(hint).split('-')[0] === p.split('-')[0]) ? [hint] : [])])];
    const matched = whole?.e ?? find(r.source.slice(c.start, c.end).trim())?.e;

    if (n.kind === 'program') {
      if (own) return told(own.description, { role: own.name });
    } else if (n.kind === 'option') {
      const text = describeOption(n.raw, evidence, matched);
      if (text) return told(text);
    } else {
      const ph = describePlaceholder(n.raw);
      if (ph && evidence.length) return told(ph, { kind: 'placeholder' });
      if (at === 0 || at === 1) {
        const page = byName(`${p}-${names.slice(0, at + 1).join('-')}`);
        if (page) return told(page.description, { kind: 'subcommand', role: page.name });
        const e = evidence.flatMap(x => x.examples).find(x => tokens(x.command).slice(1).some(t => !t.startsWith('-') && spellings(t).includes(n.raw)));
        if (e) return told(`A fixed word, not a value you choose. Used in this ${cite(e)}.`, { kind: 'subcommand' });
      }
      if (matched) {
        const slot = tokens(matched.command).find(t => t.includes('{{') && tokenMatches(t, n.raw));
        if (slot) return told(`Your value for \`${slot.replace(/[{}[\]]/g, '')}\` in the tldr example “${matched.description}”.`);
      }
    }
    // Every part of a documented example at least belongs to that example.
    return matched ? told(`Part of this ${cite(matched)}.`) : { ...n, children };
  };
  return { ...r, commands, nodes: r.nodes.map(n => visit(n, undefined)), meaning: whole ? { text: whole.e.description, page: whole.p.id } : undefined };
}
