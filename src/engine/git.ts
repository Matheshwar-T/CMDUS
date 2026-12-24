/** Explains the values of Git commands: revisions, ranges, refspecs, paths, formats and settings. */
import { Builder, code, type Out } from './builder';
import { FIELDS, NAMED, PRETTY, SETTINGS } from './gitdata';
import type { SyntaxNode } from './types';

const HEADS: Record<string, string> = {
  HEAD: 'The last commit of the current branch.', '@': 'Short for `HEAD`: the last commit of the current branch.', FETCH_HEAD: 'What the last `git fetch` got.', ORIG_HEAD: 'Where `HEAD` was before the last merge, rebase or reset.',
  MERGE_HEAD: 'Commit that is being merged.', CHERRY_PICK_HEAD: 'Commit that is being cherry-picked.', REVERT_HEAD: 'Commit that is being reverted.', REBASE_HEAD: 'Commit where the rebase stopped.', BISECT_HEAD: 'Commit that the bisect tests.', stash: 'The newest stash.',
};
/** What a plain name most likely is. */
export function refText(name: string): string {
  if (Object.hasOwn(HEADS, name)) return HEADS[name];
  const full = /^refs\/(heads|tags|remotes|notes)\/(.+)$/.exec(name);
  if (full) return `${{ heads: 'Branch', tags: 'Tag', remotes: 'Remote-tracking branch', notes: 'Notes' }[full[1]]} ${code(full[2])}.`;
  const remote = /^(origin|upstream)\/(.+)$/.exec(name);
  if (remote) return `Branch ${code(remote[2])} of the remote ${code(remote[1])}, as of the last fetch.`;
  if (/^[0-9a-f]{7,64}$/.test(name) && /\d/.test(name)) return 'Commit with an ID that begins like this.';
  return `Branch, tag or commit ${code(name)}.`;
}
const nth = (n: number) => (n === 1 ? 'first' : n === 2 ? 'second' : n === 3 ? 'third' : `${n}th`);

function at(inner: string, base: string): string {
  if (/^\d+$/.test(inner) && /^(refs\/)?stash$/.test(base)) return +inner === 0 ? 'The newest stash.' : `The stash with the number ${inner}. The newest has 0.`;
  if (/^\d+$/.test(inner)) return +inner === 0 ? 'Entry 0 of the reflog: the current one.' : `Entry ${inner} of the reflog: where the reference was ${inner} ${+inner === 1 ? 'change' : 'changes'} ago.`;
  if (/^-\d+$/.test(inner)) return `The branch that was open before, ${inner.slice(1)} ${inner === '-1' ? 'step' : 'steps'} back.`;
  if (/^(u|upstream)$/i.test(inner)) return 'The upstream of the branch.';
  if (/^push$/i.test(inner)) return 'The branch that a push goes to.';
  return `Where the reference was at this time: ${code(inner)}.`;
}
function caret(inner: string): string {
  if (inner === '') return 'If this is a tag, the object behind it.';
  if (inner.startsWith('/')) return `The newest commit from here on with a message that matches ${code(inner.slice(1))}.`;
  if (/^(commit|tree|tag|object|blob)$/.test(inner)) return `The ${inner} behind this name.`;
  return 'Object of this type.';
}

/** One revision between two positions, e.g. `v1.0^{commit}~2:src/a.c`. */
function one(b: Builder, s: number, e: number, plain: string | undefined, up?: SyntaxNode) {
  const src = b.src;
  let i = s;
  if (src[i] === '^' && i < e) { b.add('operator', i, i + 1, 'Leaves out this commit and everything before it.', up); i++; }
  if (src.startsWith(':/', i)) { b.add('string', i, e, `The newest commit with a message that matches ${code(src.slice(i + 2, e))}.`, up); return; }
  if (src[i] === ':') {
    const m = /^:([0-3]):/.exec(src.slice(i, i + 3));
    b.add('operator', i, i + (m ? 3 : 1), !m || m[1] === '0' ? 'File in the index.' : `In a conflict: ${['', 'the common ancestor', 'the version of the current branch', 'the version of the other branch'][+m[1]]}.`, up);
    b.add('path', i + (m ? 3 : 1), e, 'File, from the top of the repository.', up);
    return;
  }
  let k = i;
  while (k < e && !/[~^:]/.test(src[k]) && !(src[k] === '@' && src[k + 1] === '{')) k++;
  if (k > i) b.add('identifier', i, k, plain ?? refText(src.slice(i, k)), up);
  const base = k;
  while (k < e) {
    const rest = src.slice(k, Math.min(e, k + 300));
    const m = /^~(\d*)|^\^\{([^}]*)\}|^@\{([^}]*)\}|^\^(@|!|-\d*)|^\^(\d*)/.exec(rest);
    if (!m) break;
    const text = m[1] !== undefined ? (m[1] === '0' ? 'This commit itself.' : `Goes back ${+(m[1] || 1)} ${+(m[1] || 1) === 1 ? 'commit' : 'commits'}, always along the first parent.`)
      : m[2] !== undefined ? caret(m[2]) : m[3] !== undefined ? at(m[3], src.slice(i, base))
      : m[4] ? (m[4] === '@' ? 'All parents of the commit.' : m[4] === '!' ? 'Only this commit, without its parents.' : 'The commits that this merge brought in.')
      : m[5] === '0' ? 'The commit itself.' : `The ${nth(+(m[5] || 1))} parent${+(m[5] || 1) > 1 ? ' of a merge: the branch that was merged' : ''}.`;
    b.add('operator', k, k + m[0].length, text, up);
    k += m[0].length;
  }
  if (src[k] === ':' && k < e) {
    b.add('operator', k, k + 1, 'A file or directory in this commit.', up);
    b.add('path', k + 1, e, 'Path from the top of the repository. `./` starts at the current directory.', up);
  } else if (k < e) b.add('unknown', k, e, 'This does not belong to a revision.', up, 'unknown');
}

/** Position of `..` or `...` that joins two revisions, or -1. A path after `:` can contain dots. */
function range(src: string): number {
  let depth = 0;
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    else if (src[i] === ':' && !depth) return -1;
    else if (src[i] === '.' && src[i + 1] === '.' && !depth) return src[i - 1] === '/' || src[i + 2] === '/' ? -1 : i;
  }
  return -1;
}

export interface Revision extends Out { /** Meaning of the whole word. */ text: string }
export const isRange = (src: string) => range(src) >= 0;

/** `HEAD~2`, `v1^`, `main@{u}` and `v1:file` in one sentence. */
function short(v: string): string {
  const back = /^([^~^:@{}]+|@)(?:~(\d*)|(\^))$/.exec(v), file = /^([^:{}]+):(.+)$/.exec(v), log = /^([^~^:@{}]*)@\{([^}]*)\}$/.exec(v);
  if (back) { const n = back[3] ? 1 : +(back[2] || 1); return n === 1 ? `The commit before ${code(back[1])}.` : `The commit ${n} steps before ${code(back[1])}.`; }
  if (log) return at(log[2], log[1]);
  return file ? `${code(file[2])} as it is in ${code(file[1])}.` : 'A commit, starting from a name.';
}

/** A revision or a range. `diff` says that two states are compared, as in `git diff a..b`. */
export function gitRev(src: string, diff = false): Revision {
  const b = new Builder(src), r = range(src);
  if (r < 0) {
    const hidden = src.startsWith('^') ? src.slice(1) : src;
    one(b, 0, src.length, undefined);
    return { nodes: b.nodes, diagnostics: b.diagnostics, text: b.nodes.length === 1 ? b.nodes[0].explanation! : src.startsWith('^') ? `Leaves out ${code(hidden)} and everything before it.` : src.startsWith(':') ? '' : short(src) };
  }
  const three = src[r + 2] === '.', to = r + (three ? 3 : 2), left = src.slice(0, r) || 'HEAD', right = src.slice(to) || 'HEAD';
  if (r) one(b, 0, r, undefined);
  b.add('operator', r, to, `${three ? diff ? 'From the common ancestor to the right side.' : 'Commits that only one of both sides has.' : diff ? 'From the left to the right side.' : 'Commits of the right side that the left side does not have.'}${!r || to === src.length ? ' The missing side is `HEAD`.' : ''}`);
  if (to < src.length) one(b, to, src.length, undefined);
  const text = diff ? (three ? `What changed on ${code(right)} since it split from ${code(left)}.` : `Changes from ${code(left)} to ${code(right)}.`)
    : three ? `Commits that only ${code(left)} or only ${code(right)} has.` : `Commits that ${code(right)} has and ${code(left)} does not have.`;
  return { nodes: b.nodes, diagnostics: b.diagnostics, text };
}

export interface Refspec extends Revision { force: boolean; remove: boolean }
/** `+main:refs/heads/main`. `push` sends from left to right; a fetch stores what it gets on the right. */
export function gitRefspec(src: string, push: boolean): Refspec {
  const b = new Builder(src), force = src.startsWith('+'), s = force ? 1 : 0, c = src.indexOf(':', s);
  if (force) b.add('operator', 0, 1, 'Overwrites the target, even if history gets lost.');
  if (src.startsWith('^')) { b.add('operator', 0, 1, 'Leaves out what follows.'); one(b, 1, src.length, undefined); return { ...b, text: `Leaves out ${code(src.slice(1))}.`, force, remove: false }; }
  const from = src.slice(s, c < 0 ? undefined : c), to = c < 0 ? '' : src.slice(c + 1);
  const name = (n: string) => (Object.hasOwn(HEADS, n) ? n === 'HEAD' && push ? 'The current branch.' : HEADS[n] : n.startsWith('refs/') ? refText(n) : `Branch or tag ${code(n)}.`);
  const star = src.includes('*') ? ' `*` stands for any name.' : '';
  if (from) one(b, s, c < 0 ? src.length : c, name(from));
  if (c >= 0) b.add('operator', c, c + 1, push ? 'Left: what is sent. Right: name on the remote.' : 'Left: name on the remote. Right: where it is stored here.');
  if (to) b.add('identifier', c + 1, src.length, to.startsWith('refs/for/') ? `Gerrit: opens a review for the branch ${code(to.slice(9))}.` : name(to));
  const remove = push && c >= 0 && !from && !!to;
  const text = remove ? `Deletes ${code(to)} on the remote.` : c < 0 ? name(from) : push && !to && !from ? 'Sends all branches that exist on both sides.' : push ? `Sends ${code(from)} to ${code(to)} on the remote.` : !to ? `Gets ${code(from)} without storing it in a branch.` : `Gets ${code(from)} from the remote and stores it as ${code(to)}.`;
  return { nodes: b.nodes, diagnostics: b.diagnostics, text: text + star + (force ? ' The `+` overwrites the target.' : ''), force, remove };
}

const MAGIC: Record<string, string> = { top: 'from the top of the repository', literal: 'without wildcards', icase: 'capital and small letters are the same', glob: '`*` does not match `/`, and `**` matches directories', exclude: 'left out', attr: 'only files with this attribute' };
/** `:!dist`, `:/src`, `:(icase)*.md`, `*.js`, `.` — or undefined for a plain path. */
export function gitPath(v: string): string | undefined {
  if (v === '.') return 'Everything in this directory and below.';
  if (v === ':/' || v === ':') return v === ':' ? 'No limit: all files.' : 'Everything, from the top of the repository.';
  const long = /^:\(([^)]*)\)(.*)$/.exec(v);
  if (long) {
    const words = long[1].split(',').filter(Boolean);
    return `Path ${code(long[2] || '.')}: ${words.map(w => (Object.hasOwn(MAGIC, w.split(':')[0]) ? MAGIC[w.split(':')[0]] : `${code(w)} is not known here`)).join('; ')}.`;
  }
  const short = /^:([!^/]+):?(.+)$/.exec(v);
  if (short) return `${/[!^]/.test(short[1]) ? 'Leaves out' : 'Path'} ${code(short[2])}${short[1].includes('/') ? ', from the top of the repository' : ''}.`;
  if (/[*?[]/.test(v)) return 'Git compares this pattern with the whole path. `*` also matches `/`.';
  return undefined;
}

const COLORS = 'normal|default|black|red|green|yellow|blue|magenta|cyan|white|reset';
const TIME: Record<string, string> = { Y: 'Year.', y: 'Year with two digits.', m: 'Month as a number.', d: 'Day of the month.', H: 'Hour, 0 to 23.', M: 'Minute.', S: 'Second.', I: 'Hour, 1 to 12.', p: 'AM or PM.', B: 'Name of the month.', b: 'Short name of the month.', A: 'Name of the weekday.', a: 'Short name of the weekday.', j: 'Day of the year.', z: 'Time zone as a number.', Z: 'Name of the time zone.', F: 'Year, month and day.', T: 'Hour, minute and second.', s: 'Unix time.', e: 'Day of the month.', V: 'Week number.', G: 'Year of the week number.', u: 'Weekday as a number.', w: 'Weekday as a number, Sunday is 0.', c: 'Date and time in the usual form.', x: 'Date in the usual form.', X: 'Time in the usual form.', D: 'Month, day and year.', R: 'Hour and minute.', '%': 'A percent sign.' };

/** `format:%h %s` of `git log`. `dates` reads the value of `--date`. */
export function gitPretty(src: string, dates = false): Out {
  const b = new Builder(src);
  if (!dates && NAMED.has(src)) { b.add('keyword', 0, src.length, NAMED.get(src)!); return b; }
  const head = dates ? /^format(-local)?:/.exec(src) : /^t?format:/.exec(src);
  let i = head?.[0].length ?? 0, text = i;
  if (head) b.add('keyword', 0, i, dates ? 'Own date format.' : head[0] === 'tformat:' ? 'Own format. Every entry ends with a line break.' : 'Own format. A line break stands between the entries, but not after the last one.');
  const flush = (to: number) => { if (to > text) b.add('string', text, to, 'Text that is printed as it is.'); };
  while (i < src.length) {
    if (src[i] !== '%') { i++; continue; }
    const rest = src.slice(i, i + 200);
    const m = dates ? /^%-?([A-Za-z%])/.exec(rest)
      : /^%([+\- ]?)(?:(C)(?:(red|green|blue|reset)|\(([^)]*)\))|(x[0-9a-fA-F]{2})|(w\([^)]*\))|((?:<\||<|>>\||>>|>\||>|><\||><)\([^)]*\))|\((\w+)(?::([^)]*))?\)|(a[nNeElLdDrtiIsh]|c[nNeElLdDrtiIsh]|G[G?SKFPT]|g[DdnNeEs]|[HhTtPpdDSesfbBNmn%]))/.exec(rest);
    if (!m) { i++; continue; }
    flush(i);
    const e = i + m[0].length;
    if (dates) b.add('variable', i, e, Object.hasOwn(TIME, m[1]) ? TIME[m[1]] : 'Part of the date that is not known here.', undefined, Object.hasOwn(TIME, m[1]) ? 'verified' : 'unknown');
    else {
      const extra = m[1] === '+' ? ' Begins with a line break if it is not empty.' : m[1] === '-' ? ' Removes the line breaks before it if it is empty.' : m[1] === ' ' ? ' Begins with a space if it is not empty.' : '';
      const word: Record<string, string> = { decorate: 'Branches and tags, in a form of your choice.', describe: 'Name based on the last tag.', trailers: 'Trailers of the message, e.g. `Signed-off-by`.', count: 'Number of the patch.', total: 'Number of patches.' };
      const say = m[2] ? (m[3] === 'reset' || m[4] === 'reset' ? 'Back to the normal color.' : `From here on: ${m[3] ?? m[4].replace(/^(auto|always),/, '')}${m[4]?.startsWith('auto') ? ', if colors are on' : ''}.`)
        : m[5] ? `The character with the code ${m[5].slice(1)}.${/^x00$/i.test(m[5]) ? ' NUL is a safe separator for scripts.' : ''}` : m[6] ? 'Wraps long lines.'
        : m[7] ? `${m[7].startsWith('><') ? 'Centers' : m[7].startsWith('<') ? 'Fills up to a width, text on the left:' : 'Fills up to a width, text on the right:'} the next placeholder.` : m[8] ? word[m[8]] : PRETTY.get(m[10]);
      b.add(m[2] ? 'keyword' : 'variable', i, e, (say ?? 'Placeholder that is not known here.') + extra, undefined, say ? 'verified' : 'unknown');
    }
    i = text = e;
  }
  flush(src.length);
  return b;
}

/** `%(refname:short) %(upstream:track)` of `git for-each-ref`, `git branch` and `git tag`. */
export function gitFields(src: string): Out {
  const b = new Builder(src);
  let text = 0;
  for (const m of src.matchAll(/%(?:\((\*?)([\w-]+)(?::([^()]*))?\)|%|[0-9a-fA-F]{2})/g)) {
    if (m.index > text) b.add('string', text, m.index, 'Text that is printed as it is.');
    text = m.index + m[0].length;
    if (!m[2]) { b.add('variable', m.index, text, m[0] === '%%' ? 'A percent sign.' : `The character with the code ${m[0].slice(1)}.`); continue; }
    const t = FIELDS.get(m[2]);
    b.add('variable', m.index, text, t ? `${m[1] ? 'Of the object behind the tag: ' : ''}${t}${m[3] ? ` Form: ${code(m[3])}.` : ''}` : 'Field that is not known here.', undefined, t ? 'verified' : 'unknown');
  }
  if (text < src.length) b.add('string', text, src.length, 'Text that is printed as it is.');
  return b;
}

const LOWER = new Map([...SETTINGS].map(([k, v]) => [k.toLowerCase(), v]));
/** Meaning of a setting, e.g. `branch.main.remote`. The first and last part do not depend on capital letters. */
export function settingText(key: string): string | undefined {
  const parts = key.toLowerCase().split('.'), first = parts[0], last = parts[parts.length - 1];
  if (parts.length < 2) return undefined;
  if (first === 'alias') return `Short name: \`git ${key.slice(6).replace(/\.command$/, '').replace(/`/g, "'")}\` runs this.`;
  const mid = parts.slice(1, -1).join('.');
  return LOWER.get(key.toLowerCase()) ?? (mid ? LOWER.get(`${first}.*.${last}`) ?? LOWER.get(`${first}.*.*`) : undefined) ?? (LOWER.get(`${first}.*`) as string | undefined);
}
/** Settings that make Git less safe. */
export function settingRisk(key: string, value: string): string | undefined {
  const k = key.toLowerCase(), off = /^(false|no|off|0)$/i.test(value);
  if (/^http\.(.*\.)?sslverify$/.test(k) && off) return 'Without this check, someone in the network can read and change what you send. Add the certificate with `http.sslCAInfo` instead.';
  if (/^credential\.(.*\.)?helper$/.test(k) && /^store\b/.test(value)) return '`store` writes your passwords as plain text into a file. Use `manager`, `osxkeychain`, `libsecret` or `cache`.';
  if (k === 'safe.directory' && value === '*') return 'With `*`, Git trusts every repository, and a repository can contain settings that run programs.';
  if (k === 'sendemail.smtppass') return 'The password is stored as plain text.';
  return undefined;
}

export const COLOR = new RegExp(`^(${COLORS}|bold|dim|ul|blink|reverse|italic|strike|bright\\w+|#[0-9a-f]{6}|\\d+)(\\s+\\S+)*$`, 'i');
