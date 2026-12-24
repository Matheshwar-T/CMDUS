/** Patterns of `.gitignore`: reading and matching. The matcher follows all positions at once, so its time grows only with pattern × path. */

type Item = { t: 'char'; c: string } | { t: 'one' } | { t: 'star' } | { t: 'dirs' } | { t: 'rest' } | { t: 'set'; not: boolean; has: (c: string) => boolean } | { t: 'never' };
export interface Rule { raw: string; line: number; start: number; end: number; negated: boolean; dirOnly: boolean; /** It belongs to this directory; otherwise the name counts at any depth. */ anchored: boolean; pattern: string; items: Item[] }

const CLASSES: Record<string, RegExp> = { alnum: /[A-Za-z0-9]/, alpha: /[A-Za-z]/, digit: /\d/, lower: /[a-z]/, upper: /[A-Z]/, space: /\s/, xdigit: /[0-9A-Fa-f]/, punct: /[!-/:-@[-`{-~]/, blank: /[ \t]/ };

function readSet(p: string, i: number): [Item, number] {
  let k = i + 1;
  const not = p[k] === '!' || p[k] === '^';
  if (not) k++;
  const tests: ((c: string) => boolean)[] = [];
  for (let first = true; k < p.length && (p[k] !== ']' || first); first = false) {
    const named = /^\[:(\w+):\]/.exec(p.slice(k, k + 12));
    if (named) { const r = Object.hasOwn(CLASSES, named[1]) ? CLASSES[named[1]] : /(?!)/; tests.push(c => r.test(c)); k += named[0].length; continue; }
    if (p[k] === '\\') k++;
    const from = p[k++];
    if (from === undefined) break;
    if (p[k] === '-' && p[k + 1] !== undefined && p[k + 1] !== ']') {
      k++;
      if (p[k] === '\\') k++;
      const to = p[k++];
      tests.push(c => c >= from && c <= to);
    } else tests.push(c => c === from);
  }
  return k < p.length ? [{ t: 'set', not, has: c => tests.some(f => f(c)) }, k + 1] : [{ t: 'never' }, p.length];
}

function compile(p: string): Item[] {
  const out: Item[] = [];
  for (let i = 0; i < p.length;) {
    if (p[i] === '*') {
      let k = i;
      while (p[k] === '*') k++;
      const open = i === 0 || p[i - 1] === '/';
      if (k - i === 2 && open && p[k] === '/') { out.push({ t: 'dirs' }); i = k + 1; }
      else if (k - i === 2 && open && k === p.length) { out.push({ t: 'rest' }); i = k; }
      else { out.push({ t: 'star' }); i = k; }
    } else if (p[i] === '?') { out.push({ t: 'one' }); i++; }
    else if (p[i] === '[') { const [s, k] = readSet(p, i); out.push(s); i = k; }
    else if (p[i] === '\\') { out.push(i + 1 < p.length ? { t: 'char', c: p[i + 1] } : { t: 'never' }); i += 2; }
    else out.push({ t: 'char', c: p[i++] });
  }
  return out;
}

/** Whether the whole text fits the pattern. `*`, `?` and `[...]` never match a slash. */
export function fits(items: Item[], text: string): boolean {
  let now = new Set<number>();
  const enter = (set: Set<number>, k: number) => { for (; !set.has(k); k++) { set.add(k); const t = items[k]?.t; if (t !== 'star' && t !== 'dirs') return; } };
  enter(now, 0);
  for (let i = 0; i < text.length && now.size; i++) {
    const c = text[i], next = new Set<number>();
    for (const k of now) {
      const it = items[k];
      if (!it) continue;
      if (it.t === 'char' ? it.c === c : it.t === 'one' ? c !== '/' : it.t === 'set' ? c !== '/' && it.has(c) !== it.not : false) enter(next, k + 1);
      else if (it.t === 'star' && c !== '/') enter(next, k);
      else if (it.t === 'rest') next.add(k).add(k + 1);
      // A negative number means: inside a directory name of `**/`. After its slash, the rest can begin.
      else if (it.t === 'dirs' && c !== '/') next.add(-k - 1);
    }
    for (const k of now) if (k < 0) { if (c === '/') enter(next, -k - 1); else next.add(k); }
    now = next;
  }
  return now.has(items.length);
}

export function readRules(src: string): Rule[] {
  const out: Rule[] = [];
  let pos = 0;
  src.split('\n').forEach((whole, n) => {
    const start = pos;
    pos += whole.length + 1;
    let l = whole.replace(/\r$/, '');
    while (l.endsWith(' ') && !/(^|[^\\])(\\\\)*\\ $/.test(l.slice(-40))) l = l.slice(0, -1);
    if (!l || l.startsWith('#')) return;
    const negated = l.startsWith('!');
    let p = negated ? l.slice(1) : l;
    const dirOnly = p.endsWith('/');
    if (dirOnly) p = p.slice(0, -1);
    const anchored = p.includes('/');
    if (p.startsWith('/')) p = p.slice(1);
    if (!p) return;
    out.push({ raw: l, line: n + 1, start, end: start + l.length, negated, dirOnly, anchored, pattern: p, items: compile(p) });
  });
  return out;
}

const last = (rules: Rule[], path: string, dir: boolean): Rule | undefined => {
  const name = path.slice(path.lastIndexOf('/') + 1);
  for (let k = rules.length - 1; k >= 0; k--) { const r = rules[k]; if ((dir || !r.dirOnly) && fits(r.items, r.anchored ? path : name)) return r; }
  return undefined;
};

export interface Verdict { ignored: boolean; rule?: Rule; /** The rule matched this directory above the path. */ parent?: string }

/** The answer of `git check-ignore` for one path. A slash at the end marks a directory. */
export function check(rules: Rule[], input: string): Verdict {
  const dir = input.endsWith('/'), parts = input.replace(/^\.\//, '').replace(/\/+$/, '').split('/');
  for (let k = 1; k < parts.length; k++) {
    const up = parts.slice(0, k).join('/'), r = last(rules, up, true);
    if (r && !r.negated) return { ignored: true, rule: r, parent: up };
  }
  const rule = last(rules, parts.join('/'), dir);
  return { ignored: !!rule && !rule.negated, rule };
}
