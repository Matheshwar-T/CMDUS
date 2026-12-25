/** MySQL 9.7: statements, commands of the program `mysql` and option files (my.cnf). Nothing is run. */
import { Builder, code, type Out } from './builder';
import { CLAUSES, CLIENT, FUNCTIONS, LEXICON, OLD, PHRASES, RESERVED, SECTIONS, SERVER_SETTINGS, SETTINGS, STATEMENTS, TIGHT, TYPES, WORDS } from './mysqldata';
import { near } from './near';
import type { RiskTag, SyntaxKind, SyntaxNode } from './types';

const MAX_TOKENS = 30000, MAX_NESTING = 40;
type Kind = 'word' | 'name' | 'string' | 'number' | 'op' | 'var' | 'param' | 'comment' | 'mark';
export interface SqlToken { kind: Kind; start: number; end: number; raw: string; /** Upper case for words, content for quoted text. */ value: string }
export interface SqlStatement { tokens: SqlToken[]; start: number; end: number; /** Sign at the end, if it is there. */ ending?: { start: number; end: number }; client?: string }
interface Problem { severity: 'error' | 'warning' | 'info'; message: string; start: number; end: number }

/* ---- Reading ---- */

const SPACE = /\s/, LETTER = /[A-Za-z_$\u0080-\uffff]/, WORD = /[\w$\u0080-\uffff]/;
const STARTS_BLOCK = new Set(['IF', 'LOOP', 'WHILE', 'REPEAT']);

export function readMysql(src: string): { statements: SqlStatement[]; comments: SqlToken[]; problems: Problem[]; delimiter: boolean } {
  const statements: SqlStatement[] = [], comments: SqlToken[] = [], problems: Problem[] = [];
  let tokens: SqlToken[] = [], i = 0, delimiter = ';', own = false, depth = 0, total = 0;
  const problem = (severity: Problem['severity'], message: string, start: number, end: number) => { if (problems.length < 100) problems.push({ severity, message, start, end }); };
  const add = (kind: Kind, start: number, end: number, value = src.slice(start, end)) => { tokens.push({ kind, start, end, raw: src.slice(start, end), value }); total++; };
  const finish = (ending?: { start: number; end: number }) => {
    if (tokens.some(t => t.kind !== 'mark')) statements.push({ tokens, start: tokens[0].start, end: ending?.end ?? tokens[tokens.length - 1].end, ending });
    else if (tokens.length) for (const t of tokens) comments.push({ ...t, kind: 'comment' });
    tokens = []; depth = 0;
  };
  const lineEnd = (at: number) => { const e = src.indexOf('\n', at); return e < 0 ? src.length : e; };
  const program = () => tokens[0]?.value === 'CREATE' && tokens.slice(1, 14).some(t => t.kind === 'word' && /^(PROCEDURE|FUNCTION|TRIGGER|EVENT)$/.test(t.value));
  const fresh = () => { let k = i - 1; while (k >= 0 && (src[k] === ' ' || src[k] === '\t')) k--; return k < 0 || src[k] === '\n'; };

  while (i < src.length && total < MAX_TOKENS) {
    const c = src[i];
    if (SPACE.test(c)) { i++; continue; }
    if (c === 'm' && src.startsWith('mysql> ', i) && fresh() || c === '-' && src.startsWith('-> ', i) && fresh() && comments.some(x => x.raw === 'mysql>')) { const n = c === 'm' ? 6 : 2; comments.push({ kind: 'comment', start: i, end: i + n, raw: src.slice(i, i + n), value: 'prompt' }); i += n; continue; }
    if (src.startsWith(delimiter, i) && !(depth > 0 && delimiter === ';')) { if (!tokens.length) { if (delimiter === ';') problem('info', `This ${code(';')} ends nothing.`, i, i + 1); } else finish({ start: i, end: i + delimiter.length }); i += delimiter.length; continue; }
    // Commands of the program `mysql`
    if (c === '\\' && /^\\[A-Za-z?#.!]/.test(src.slice(i, i + 2))) {
      const letter = src[i + 1];
      if (/[gG]/.test(letter)) { if (tokens.length) finish({ start: i, end: i + 2 }); i += 2; continue; }
      const e = /[.!uTdPRrC]/.test(letter) ? lineEnd(i) : i + 2;
      if (tokens.length && letter === 'c') { statements.push({ tokens, start: tokens[0].start, end: tokens.at(-1)!.end }); tokens = []; }
      if (!tokens.length) { statements.push({ tokens: [], start: i, end: e, client: `\\${letter}` }); if (letter === 'd') { delimiter = src.slice(i + 2, e).trim().split(/\s/)[0] || ';'; own = true; } }
      i = e; continue;
    }
    if (!tokens.length && fresh()) {
      const m = /^(delimiter|source|system|tee|notee|pager|nopager|prompt|rehash|status|quit|exit|warnings|nowarning)\b[ \t]*([^\n]*)/i.exec(src.slice(i, i + 400)), name = m?.[1].toLowerCase() ?? '';
      if (m && (name === 'delimiter' || !/^\s*=/.test(m[2]) && (/^(source|system|tee|pager|prompt)$/.test(name) ? m[2].trim() : /^\s*;?\s*$/.test(m[2])))) {
        const e = lineEnd(i); statements.push({ tokens: [], start: i, end: e, client: name });
        if (name === 'delimiter') {
          delimiter = m[2].trim().split(/\s/)[0]; own = true;
          if (!delimiter || delimiter.includes('\\')) { problem('error', `${code('DELIMITER')} needs a sign, for example ${code('DELIMITER //')}.`, i, e); delimiter = ';'; }
          else if (delimiter.length > 1 && delimiter.endsWith(';')) problem('warning', `The new sign is ${code(delimiter)}, with the semicolon. Write a space before it, or leave it out.`, i, e);
        }
        i = e; continue;
      }
    }
    if (c === '#') { const e = lineEnd(i); comments.push({ kind: 'comment', start: i, end: e, raw: src.slice(i, e), value: '' }); i = e; continue; }
    if (c === '-' && src[i + 1] === '-') {
      if (i + 2 >= src.length || SPACE.test(src[i + 2])) { const e = lineEnd(i); comments.push({ kind: 'comment', start: i, end: e, raw: src.slice(i, e), value: '' }); i = e; continue; }
      if (fresh()) problem('warning', `MySQL needs a space after ${code('--')}. Without it, this is no comment, but two minus signs.`, i, lineEnd(i));
    }
    if (c === '/' && src[i + 1] === '*') {
      const run = /^\/\*M?!(\d{5,6})?/.exec(src.slice(i, i + 12));
      if (run) { add('mark', i, i + run[0].length, run[1] ?? 'run'); i += run[0].length; continue; }
      const e = src.indexOf('*/', i + 2), end = e < 0 ? src.length : e + 2;
      if (e < 0) problem('error', `The end ${code('*/')} of this comment is missing.`, i, i + 2);
      comments.push({ kind: 'comment', start: i, end, raw: src.slice(i, end), value: src[i + 2] === '+' ? 'hint' : '' }); i = end; continue;
    }
    if (c === '*' && src[i + 1] === '/' && tokens.some(t => t.kind === 'mark')) { add('mark', i, i + 2, 'end'); i += 2; continue; }
    if (src.startsWith('{{', i)) { const e = src.indexOf('}}', i), end = e < 0 ? src.length : e + 2; add('param', i, end); i = end; continue; }
    const intro = /^(?:_[a-z]\w*\s*|[xXbBnN])(?=')/.exec(src.slice(i, i + 30)), start = i;
    if (c === "'" || c === '"' || c === '`' || intro) {
      let k = i + (intro?.[0].length ?? 0), value = ''; const q = src[k]; k++;
      for (; k < src.length; k++) {
        if (src[k] === '\\' && q !== '`') { value += src[k] + (src[k + 1] ?? ''); k++; continue; }
        if (src[k] === q) { if (src[k + 1] === q) { value += q; k++; continue; } break; }
        value += src[k];
      }
      if (k >= src.length) problem('error', `The closing ${q === '`' ? 'backquote' : code(q)} is missing.`, start, Math.min(src.length, start + 40));
      i = Math.min(src.length, k + 1); add(q === '`' ? 'name' : 'string', start, i, value); continue;
    }
    if (c === '@' && /^@@?[\w$.]/.test(src.slice(i, i + 3)) && !(tokens.length && tokens.at(-1)!.end === i && /^(string|name|word)$/.test(tokens.at(-1)!.kind))) { i++; if (src[i] === '@') i++; while (i < src.length && (WORD.test(src[i]) || src[i] === '.')) i++; add('var', start, i); continue; }
    if (c === '@' && /^@['"`]/.test(src.slice(i, i + 2)) && !(tokens.length && tokens.at(-1)!.end === i)) { const e = src.indexOf(src[i + 1], i + 2); i = e < 0 ? src.length : e + 1; add('var', start, i); continue; }
    if (/\d/.test(c) || c === '.' && /\d/.test(src[i + 1] ?? '') && !(tokens.length && tokens.at(-1)!.end === i)) {
      const m = /^(?:0x[\da-f]+|0b[01]+|\d*\.?\d+(?:\.(?!\w))?(?:e[+-]?\d+)?)/i.exec(src.slice(i, i + 400)); let e = i + (m?.[0].length ?? 1), kind: Kind = 'number';
      if (e < src.length && LETTER.test(src[e])) { kind = 'name'; while (e < src.length && WORD.test(src[e])) e++; }
      i = e; add(kind, start, i); continue;
    }
    if (c === ':' && LETTER.test(src[i + 1] ?? '') && src[i - 1] !== ':' || c === '%' && /^%s(?!\w)/.test(src.slice(i, i + 3))) { i++; while (i < src.length && WORD.test(src[i])) i++; add('param', start, i); continue; }
    if (c === '?') { add('param', i, ++i); continue; }
    if (LETTER.test(c)) {
      while (i < src.length && WORD.test(src[i])) i++;
      const value = src.slice(start, i).toUpperCase(), before = tokens.at(-1), last = before?.kind === 'op' && /^[;:]$/.test(before.raw) || before?.kind === 'word' && /^(BEGIN|THEN|ELSE|DO|LOOP)$/.test(before.value);
      if (!(before?.raw === '.' || before?.raw === '@') && delimiter === ';' && program()) {
        if (value === 'BEGIN' || value === 'CASE' && before?.value !== 'END' || STARTS_BLOCK.has(value) && (depth > 0 ? last : before?.raw === ')' || before?.value === 'ROW' || before?.value === 'DETERMINISTIC')) depth++;
        else if (value === 'END' && depth) depth--;
      }
      add('word', start, i, value); continue;
    }
    const op = /^(?:<=>|->>|->|<=|>=|<>|!=|<<|>>|:=|\|\||&&|::|==)/.exec(src.slice(i, i + 3))?.[0] ?? c;
    i += op.length; add('op', start, i);
  }
  if (total >= MAX_TOKENS) problem('info', 'The text is too long. CMDUS explains only the first part.', i, Math.min(src.length, i + 1));
  finish();
  return { statements, comments, problems, delimiter: own };
}

/* ---- Names ---- */

/** One part of a statement: its tokens, without comments. */
const ALIAS_STOP = new Set(['ON', 'USING', 'WHERE', 'GROUP', 'ORDER', 'HAVING', 'LIMIT', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'CROSS', 'NATURAL', 'STRAIGHT_JOIN', 'SET', 'UNION', 'EXCEPT', 'INTERSECT', 'WINDOW', 'FOR', 'LOCK', 'INTO', 'USE', 'FORCE', 'IGNORE', 'PARTITION', 'VALUES', 'VALUE', 'SELECT', 'QUALIFY', 'TABLESAMPLE', 'AS', 'FROM', 'WITH', 'LIKE', 'READ', 'WRITE', 'OFFSET', 'FULL', 'WHEN', 'THEN', 'END', 'ELSE', 'AND', 'OR', 'NOT']);
const AGGREGATES = new Set(['COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'GROUP_CONCAT', 'JSON_ARRAYAGG', 'JSON_OBJECTAGG', 'BIT_AND', 'BIT_OR', 'BIT_XOR', 'STD', 'STDDEV', 'STDDEV_POP', 'STDDEV_SAMP', 'VARIANCE', 'VAR_POP', 'VAR_SAMP', 'ANY_VALUE']);
const OPERATORS: Record<string, string> = {
  '=': 'Equal.', '<=>': 'Equal. `NULL` equals `NULL` here.', '<>': 'Not equal.', '!=': 'Not equal.', '<': 'Less than.', '>': 'Greater than.', '<=': 'Less than or equal.', '>=': 'Greater than or equal.', '+': 'Plus.', '-': 'Minus.', '/': 'Divided by. The result can have decimal places.', '%': 'Rest of a division.',
  '->': 'Value from JSON, by its path.', '->>': 'Value from JSON as text without quotes, by its path.', ':=': 'Gives a value to the variable.', '||': '`OR`. Joins no texts, unless `PIPES_AS_CONCAT` is on.', '&&': '`AND`. Deprecated: write `AND`.', '!': 'Not. Deprecated: write `NOT`.', '&': 'Bits that both have.', '|': 'Bits that one of them has.', '^': 'Bits that only one has.', '~': 'Turns all bits around.', '<<': 'Moves bits to the left.', '>>': 'Moves bits to the right.', ',': 'Separates.', '(': 'Start of a group.', ')': 'End of a group.', '.': 'Separates the names.', ';': 'End of the statement.', ':': 'After a label.', '@': 'Before the computer from which the account connects.', '*': 'Times.',
};
/** Types of other databases, and what MySQL has instead. */
const foreign: Record<string, string> = { STRING: 'VARCHAR(255)', UUID: 'BINARY(16)', BYTEA: 'BLOB', JSONB: 'JSON', NUMBER: 'DECIMAL', CLOB: 'LONGTEXT', DATETIME2: 'DATETIME', TIMESTAMPTZ: 'TIMESTAMP', BIGSERIAL: 'SERIAL', MONEY: 'DECIMAL(10,2)', VARCHAR2: 'VARCHAR', INTERVAL: 'TIME' };
const OTHER: Record<string, string> = {
  ILIKE: 'MySQL has no `ILIKE`. `LIKE` ignores upper and lower case already with the usual collations.', AUTOINCREMENT: 'In MySQL, it is `AUTO_INCREMENT`.', TOP: 'MySQL has no `TOP`. Write `LIMIT` at the end.', NVL: 'MySQL has no `NVL()`. Use `IFNULL()`.', GETDATE: 'MySQL has no `GETDATE()`. Use `NOW()`.', LEN: 'MySQL has no `LEN()`. Use `CHAR_LENGTH()`.', STRING_AGG: 'MySQL has no `STRING_AGG()`. Use `GROUP_CONCAT()`.', TO_CHAR: 'MySQL has no `TO_CHAR()`. Use `DATE_FORMAT()`.', TO_DATE: 'MySQL has no `TO_DATE()`. Use `STR_TO_DATE()`.', DATEADD: 'MySQL has no `DATEADD()`. Use `DATE_ADD(date, INTERVAL 1 DAY)`.', CHARINDEX: 'MySQL has no `CHARINDEX()`. Use `LOCATE()`.', ISNUMERIC: 'MySQL has no `ISNUMERIC()`. Use `REGEXP`.', PASSWORD: 'MySQL 8.0 removed `PASSWORD()`. Use `ALTER USER ... IDENTIFIED BY`.', ENCRYPT: 'MySQL 8.0 removed `ENCRYPT()`.', OLD_PASSWORD: 'MySQL removed `OLD_PASSWORD()`.', DATE_TRUNC: 'MySQL has no `DATE_TRUNC()`. Use `DATE_FORMAT()`.', GEN_RANDOM_UUID: 'MySQL has no `GEN_RANDOM_UUID()`. Use `UUID()`.',
};
const FORMATS: Record<string, string> = { Y: 'year', y: 'year, 2 digits', m: 'month', c: 'month without zero', d: 'day', e: 'day without zero', H: 'hour', k: 'hour without zero', h: 'hour up to 12', I: 'hour up to 12', l: 'hour up to 12 without zero', i: 'minute', s: 'second', S: 'second', f: 'microseconds', p: 'AM or PM', M: 'name of the month', b: 'short name of the month', W: 'name of the weekday', a: 'short name of the weekday', w: 'number of the weekday', j: 'day of the year', T: 'time', r: 'time up to 12', u: 'week', U: 'week', v: 'week', V: 'week', x: 'year of the week', X: 'year of the week', D: 'day with ending', '%': 'percent sign' };

const COMMITS = /^(CREATE (?!TEMPORARY)|ALTER |DROP (?!TEMPORARY|PREPARE)|TRUNCATE|RENAME |GRANT|REVOKE|LOCK TABLES|SET PASSWORD|ANALYZE TABLE|OPTIMIZE TABLE|REPAIR TABLE|CHECK TABLE|FLUSH|INSTALL|UNINSTALL)/;
const CHARSETS: Record<string, string> = { UTF8MB4: 'UTF-8 with all characters, also emoji.', UTF8MB3: 'Old UTF-8 without emoji. Deprecated: use `utf8mb4`.', UTF8: 'Old UTF-8 without emoji, the same as `utf8mb3`. Use `utf8mb4`.', LATIN1: 'Western European characters.', ASCII: 'Only English letters, digits and signs.', BINARY: 'Bytes without a character set.' };
function collation(name: string): string {
  const n = name.toLowerCase(), set = /^[a-z\d]+/.exec(n)?.[0].toUpperCase() ?? '';
  const how = [/_ai/.test(n) && 'accents do not count', /_as/.test(n) && 'accents count', /_ci$/.test(n) && 'upper and lower case are equal', /_cs$/.test(n) && 'upper and lower case differ', /_bin$/.test(n) && 'every difference counts'].filter(Boolean).join(', ');
  return `Collation for ${CHARSETS[set] ? code(set.toLowerCase()) : 'texts'}${how ? `: ${how}` : ''}.`;
}

function riskOf(head: string, words: string[]): RiskTag[] {
  if (/^(DROP (DATABASE|SCHEMA|TABLE|TABLESPACE)|TRUNCATE|DELETE|RESET BINARY|RESET MASTER|PURGE|CLONE INSTANCE)/.test(head) || /^ALTER TABLE/.test(head) && /\bDROP (COLUMN |PARTITION |(?!INDEX|KEY|PRIMARY|FOREIGN|CONSTRAINT|CHECK)\w)/.test(words.join(' '))) return ['data-loss', 'file-modification'];
  if (/^(SELECT|TABLE|VALUES|SHOW|DESC|EXPLAIN|HELP|USE|CHECKSUM|WITH)/.test(head)) return words.includes('OUTFILE') || words.includes('DUMPFILE') || head === 'WITH' && words.some(w => /^(UPDATE|DELETE)$/.test(w)) ? ['file-modification'] : ['read-only'];
  if (/^(GRANT|REVOKE|(CREATE|ALTER|DROP|RENAME) (USER|ROLE)|SET PASSWORD|SHUTDOWN|RESTART|KILL|INSTALL|UNINSTALL|FLUSH|ALTER INSTANCE|CHANGE|START REPLICA|STOP REPLICA|RESET|SET (GLOBAL|PERSIST))/.test(head)) return ['system-modification'];
  if (/^(SET|START|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|LOCK|UNLOCK|PREPARE|DEALLOCATE|DROP PREPARE|DECLARE|IF|CASE|LOOP|WHILE|REPEAT|RETURN|OPEN|FETCH|CLOSE|DO|LEAVE|ITERATE)/.test(head)) return [];
  return ['file-modification'];
}

/* ---- Explaining ---- */

export function mysql(src: string): Out {
  if (looksLikeCnf(src)) return optionFile(src);
  const b = new Builder(src), { statements, comments, problems, delimiter } = readMysql(src), seen = new Set<string>(), risks = new Set<RiskTag>(), flow: string[] = [];
  const say = (severity: Problem['severity'], message: string, at: { start: number; end: number }) => { const k = `${message}@${at.start}`; if (!seen.has(k) && b.diagnostics.length < 200) { seen.add(k); b.diagnostics.push({ severity, message, start: at.start, end: at.end }); } };
  for (const p of problems) say(p.severity, p.message, p);
  for (const c of comments) b.add('comment', c.start, c.end, c.value === 'prompt' ? 'Prompt of the program `mysql`. Do not type it.' : c.value === 'hint' ? 'Hint for the optimizer: how to run this query.' : 'Comment.');

  let open: SqlStatement | undefined, routine = false;
  for (const s of statements) {
    if (s.client) { client(s); continue; }
    const top = b.add('clause', s.start, s.end, 'Statement.')!;
    const inner = s.tokens.filter(t => t.kind !== 'mark');
    for (const t of s.tokens) if (t.kind === 'mark') b.add('operator', t.start, t.end, t.value === 'end' ? 'End of this part.' : t.value === 'run' ? 'MySQL runs this part. Other databases take it for a comment.' : `MySQL from version ${+t.value.slice(0, -4)}.${+t.value.slice(-4, -2)} runs this part. Others take it for a comment.`, top);
    const head = statement(inner, top, 0, new Set());
    if (s.ending) b.add('operator', s.ending.start, s.ending.end, s.ending.end - s.ending.start === 2 && src[s.ending.start] === '\\' ? src[s.ending.start + 1] === 'G' ? 'Sends the statement and shows each row vertically.' : 'Sends the statement.' : 'End of the statement.', top);
    const words = inner.filter(t => t.kind === 'word').map(t => t.value);
    for (const r of riskOf(head, words)) risks.add(r);
    if (/^(START TRANSACTION|BEGIN)/.test(head)) open = s; else if (/^(COMMIT|ROLLBACK)$/.test(head)) open = undefined;
    else if (open && COMMITS.test(`${head} `)) { say('warning', `${code(head)} saves the open transaction at once. ${code('ROLLBACK')} cannot undo what came before.`, inner[0]); open = undefined; }
    if (!delimiter && /^CREATE (?:\S+ )*(PROCEDURE|FUNCTION|TRIGGER|EVENT)/.test(words.slice(0, 8).join(' ')) && inner.some(t => t.raw === ';')) say('info', `In the program ${code('mysql')}, write ${code('DELIMITER //')} before and ${code('//')} after this. Otherwise it sends the statement at the first ${code(';')}. Other programs and libraries do not need it.`, inner[0]);
  }
  const list = [...risks], tags = list.length > 1 ? list.filter(r => r !== 'read-only') : list;
  sortTree(b.nodes);
  return { nodes: b.nodes, diagnostics: b.diagnostics, risks: tags, flow };

  function client(s: SqlStatement) {
    const text = src.slice(s.start, s.end), name = s.client!, long: Record<string, string> = { delimiter: 'd', source: '.', system: '!', tee: 'T', notee: 't', pager: 'P', nopager: 'n', prompt: 'R', rehash: '#', status: 's', quit: 'q', exit: 'q', warnings: 'W', nowarning: 'w' };
    const letter = name[0] === '\\' ? name[1] : long[name], at = s.start + name.length;
    const top = b.add('keyword', s.start, s.end, `${CLIENT.get(letter) ?? 'Command of the program `mysql`.'} Only the program ${code('mysql')} knows this.`, undefined, CLIENT.has(letter) ? 'verified' : 'unknown')!;
    b.add('keyword', s.start, at, 'Name of the command.', top, 'structural');
    if (text.length > name.length) b.add(letter === '.' || letter === 'T' ? 'path' : 'argument', at, s.end, letter === '.' ? 'File with statements.' : letter === 'T' ? 'File for the output.' : letter === '!' ? 'Command of the system. It runs only if `mysql` was started with `--system-command`.' : letter === 'd' ? 'New sign for the end of a statement.' : 'Value.', top);
    if (letter === '!') risks.add('unknown');
  }

  /** Explains one statement or subquery. Returns its beginning, for example `CREATE TABLE`. */
  function statement(all: SqlToken[], top: SyntaxNode, nesting: number, outer: Set<string>): string {
    let toks = all;
    // A label before a loop or block
    if (toks[1]?.raw === ':' && (toks[0].kind === 'word' || toks[0].kind === 'name')) { b.add('identifier', toks[0].start, toks[1].end, 'Label, for `LEAVE` and `ITERATE`.', top); toks = toks.slice(2); }
    if (!toks.length) return '';
    if (toks[0].raw === '(' ) { group(toks, 0, top, nesting, outer); const e = closing(toks, 0); if (e < toks.length - 1) statementBody(toks.slice(e + 1), top, nesting, outer, 'SELECT'); top.explanation = 'Reads rows.'; return 'SELECT'; }
    let [head, n] = longest(toks, 0, STATEMENTS, 6);
    const ddl = /^(CREATE|ALTER|DROP)\b/.exec(toks[0].value);
    if (ddl && (!head || head === ddl[0]) || /^(CREATE|ALTER|DROP)$/.test(head)) {
      // Words such as OR REPLACE or DEFINER = … stand between.
      let k = 1; while (k < Math.min(toks.length, 16) && !(toks[k].kind === 'word' && /^(TABLE|VIEW|PROCEDURE|FUNCTION|TRIGGER|EVENT|INDEX|DATABASE|USER|ROLE)$/.test(toks[k].value) && toks[k - 1].raw !== '@')) k++;
      if (toks[k]) head = `${ddl![0]} ${toks[k].value}`;
      n = 1;
    }
    const [old, m] = longest(toks, 0, OLD, 4);
    if (old && m >= n) { head = old; n = m; say('error', `MySQL 8.4 removed ${code(old)}. Write ${code(OLD.get(old)!)}.`, span(toks, 0, m)); top.explanation = STATEMENTS.get(OLD.get(old)!) ?? 'Old statement.'; }
    else if (head) top.explanation = STATEMENTS.get(head) ?? 'Statement.';
    else {
      const first = toks[0], hint = first.kind === 'word' && !LEXICON.has(first.value) ? near(first.value, new Set([...STATEMENTS.keys()].map(k => k.split(' ')[0]))) : '';
      const param = first.kind === 'param';
      if (OTHER[first.value]) say('error', OTHER[first.value], first);
      else if (first.kind === 'word' && !param) say(hint || !LEXICON.has(first.value) ? 'error' : 'warning', `${code(first.raw)} is no beginning of a statement in MySQL.${hint}`, first);
      top.explanation = 'CMDUS does not know this statement.'; top.confidence = 'unknown'; head = /`(\w+)`\?$/.exec(hint)?.[1] ?? first.value; n = hint ? 1 : 0;
      if (hint) b.add('unknown', first.start, first.end, `Probably ${code(head)}.`, top, 'unknown');
      if (hint) { statementBody(toks.slice(1), top, nesting, outer, head, toks); return head; }
    }
    if (n) b.add('keyword', toks[0].start, toks[n - 1].end, `${n === 1 && ddl && head !== toks[0].value ? `${{ CREATE: 'Creates', ALTER: 'Changes', DROP: 'Deletes' }[ddl[0]]} something.` : routine && head === 'BEGIN' ? 'Start of the block.' : STATEMENTS.get(head) ?? STATEMENTS.get(OLD.get(head) ?? '') ?? 'Beginning of the statement.'}`, top);
    if (/^EXPLAIN|^DESC/.test(head)) {
      const k = toks.findIndex((t, i) => i >= n && (t.kind === 'word' && /^(SELECT|WITH|INSERT|UPDATE|DELETE|REPLACE|TABLE)$/.test(t.value) || t.raw === '(' && t.kind === 'op'));
      if (k > 0) {
        for (const t of toks.slice(n, k)) b.add(t.kind === 'op' ? 'operator' : 'keyword', t.start, t.end, ({ FORMAT: 'Form of the output.', TREE: 'As a tree.', JSON: 'As JSON, with all details.', TRADITIONAL: 'As a table.', ANALYZE: 'Really runs the query and measures it.' } as Record<string, string>)[t.value] ?? OPERATORS[t.raw] ?? 'Setting.', top);
        const child = b.add('clause', toks[k].start, toks.at(-1)!.end, 'The query.', top)!, inner = statement(toks.slice(k), child, nesting + 1, outer);
        if (toks.slice(0, k).some(t => t.value === 'ANALYZE') || head === 'EXPLAIN ANALYZE') { top.explanation = STATEMENTS.get('EXPLAIN ANALYZE')!; if (inner !== 'SELECT' && inner !== 'WITH' && inner !== 'TABLE') say('error', `${code('EXPLAIN ANALYZE')} works only with queries that read.`, toks[0]); }
        else top.explanation = STATEMENTS.get('EXPLAIN')!;
        return 'EXPLAIN';
      }
      top.explanation = 'Shows the columns of a table.';
    }
    if (/^CREATE (PROCEDURE|FUNCTION|TRIGGER|EVENT)$|^ALTER EVENT$/.test(head)) {
      const at = bodyStart(toks, n, head);
      statementBody(toks.slice(n, at), top, nesting, outer, head, toks.slice(0, at));
      if (at < toks.length) { const before = routine; routine = true; block(toks.slice(at), top, nesting + 1); routine = before; }
      return head;
    }
    statementBody(toks.slice(n), top, nesting, outer, head, toks);
    return head;
  }

  /** Where the statements of a procedure, function, trigger or event begin. */
  function bodyStart(toks: SqlToken[], from: number, head: string): number {
    let depth = 0;
    for (let i = from; i < toks.length; i++) {
      const t = toks[i];
      if (t.kind === 'op') { if (t.raw === '(') depth++; else if (t.raw === ')') depth--; continue; }
      if (depth || t.kind !== 'word' || toks[i - 1]?.raw === '.' || toks[i - 1]?.raw === '@') continue;
      if (/EVENT$/.test(head)) { if (t.value === 'DO') return i + 1; continue; }
      if (/TRIGGER$/.test(head)) { if (t.value === 'ROW' && toks[i - 1].value === 'EACH') return /^(FOLLOWS|PRECEDES)$/.test(toks[i + 1]?.value ?? '') ? i + 3 : i + 1; continue; }
      if (i > from + 1 && /^(BEGIN|SELECT|INSERT|UPDATE|DELETE|REPLACE|SET|RETURN|CALL|IF|CASE|LOOP|WHILE|REPEAT|WITH|TRUNCATE|CREATE|DROP|ALTER|DO|SIGNAL|START|SHOW|PREPARE|EXECUTE|COMMIT|ROLLBACK|GRANT|REVOKE|LOAD|LOCK|KILL|OPTIMIZE|ANALYZE|FLUSH|DEALLOCATE|SAVEPOINT|RENAME|VALUES)$/.test(t.value) && toks[i - 1].value !== 'CHARACTER') return i;
    }
    return toks.length;
  }

  /** The statements of a program, one node for each. */
  function block(toks: SqlToken[], parent: SyntaxNode, nesting: number) {
    const PART: Record<string, string> = { ELSEIF: 'Otherwise, if this is true:', WHEN: 'In this case:', ELSE: 'Otherwise:', END: 'End.', UNTIL: 'Ends the loop when this is true.' };
    for (let i = 0; i < toks.length;) {
      if (toks[i].raw === ';') { b.add('operator', toks[i].start, toks[i].end, 'End of the statement.', parent); i++; continue; }
      const start = i; if (toks[i + 1]?.raw === ':') i += 2;
      const w = toks[i]?.kind === 'word' ? toks[i].value : '';
      const until = (word: string, include: boolean) => { let d = 0, c = 0; for (let k = i + 1; k < toks.length; k++) { const t = toks[k]; if (t.raw === ';' && t.kind === 'op') return k; if (t.kind === 'op') { if (t.raw === '(') d++; else if (t.raw === ')') d--; } if (t.kind !== 'word' || d) continue; if (!c && t.value === word) return include ? k + 1 : k; if (t.value === 'CASE') c++; else if (t.value === 'END') c--; } return toks.length; };
      let end = /^(BEGIN|ELSE|LOOP|REPEAT)$/.test(w) ? i + 1 : /^(IF|ELSEIF|WHEN)$/.test(w) ? until('THEN', true) : w === 'CASE' ? until('WHEN', false) : w === 'WHILE' ? until('DO', true) : w === 'UNTIL' ? until('END', false) : until(';', false);
      if (w === 'DECLARE' && toks[i + 2]?.value === 'HANDLER') { let k = i + 4; while (k < end && !(k > i + 4 && toks[k].kind === 'word' && !/^(FOUND|VALUE|SQLSTATE|NOT|SQLEXCEPTION|SQLWARNING)$/.test(toks[k].value) && toks[k - 1].raw !== ',')) k++; end = k; }
      const part = toks.slice(start, Math.max(end, i + 1)), node = b.add('clause', part[0].start, part.at(-1)!.end, 'Statement.', parent)!;
      if (PART[w]) {
        node.explanation = PART[w]; const [phrase, n] = longest(toks, i, WORDS, 2);
        b.add('keyword', toks[i].start, toks[i + Math.max(n, 1) - 1].end, WORDS.get(phrase) ?? PART[w], node);
        const rest = part.slice(Math.max(n, 1)); if (rest.length && w === 'END') { for (const t of rest) b.add('identifier', t.start, t.end, 'Label.', node, 'structural'); } else if (rest.length) statementBody(rest, node, nesting, new Set(), 'DO', part);
      } else if (nesting < MAX_NESTING) { const h = statement(part, node, nesting, new Set()); if (h === 'BEGIN') node.explanation = 'Start of the block.'; }
      i = Math.max(end, i + 1);
    }
  }

  function span(toks: SqlToken[], from: number, n: number) { return { start: toks[from].start, end: toks[Math.min(toks.length, from + n) - 1].end }; }
  function closing(toks: SqlToken[], at: number) { let d = 0; for (let i = at; i < toks.length; i++) { if (toks[i].raw === '(' && toks[i].kind === 'op') d++; else if (toks[i].raw === ')' && toks[i].kind === 'op' && !--d) return i; } return toks.length; }
  /** Content of brackets. */
  function group(toks: SqlToken[], at: number, parent: SyntaxNode, nesting: number, names: Set<string>): number {
    const e = closing(toks, at), inside = toks.slice(at + 1, e);
    b.add('operator', toks[at].start, toks[at].end, OPERATORS['('], parent);
    if (inside.length) {
      const sub = b.add('substitution', inside[0].start, inside.at(-1)!.end, 'Query inside: its result is used here.', parent)!;
      if (nesting < MAX_NESTING) { const text = sub.explanation; statement(inside, sub, nesting + 1, names); sub.explanation = text; }
      else say('info', 'The queries are nested too deeply. CMDUS does not explain this part.', inside[0]);
    }
    if (e < toks.length) b.add('operator', toks[e].start, toks[e].end, OPERATORS[')'], parent); else say('error', `The closing ${code(')')} is missing.`, toks[at]);
    return Math.min(e, toks.length - 1);
  }

  function statementBody(toks: SqlToken[], top: SyntaxNode, nesting: number, outer: Set<string>, head: string, whole: SqlToken[] = toks) {
    const add = (kind: SyntaxKind, t: { start: number; end: number }, text: string, confidence?: SyntaxNode['confidence']) => b.add(kind, t.start, t.end, text, top, confidence);
    const creates = /^CREATE (TEMPORARY )?TABLE/.test(head), alters = head === 'ALTER TABLE', defines = creates || alters, account = /(USER|ROLE)$|^GRANT|^REVOKE|^SHOW GRANTS|^SET PASSWORD|^SHOW CREATE USER/.test(head), declares = head === 'DECLARE';
    const reads = /^(SELECT|WITH|UPDATE|DELETE|INSERT|REPLACE|VALUES|TABLE|DO|CREATE VIEW|ALTER VIEW)/.test(head), program = /^CREATE (PROCEDURE|FUNCTION|TRIGGER|EVENT)|^ALTER EVENT/.test(head), sets = /^SET( GLOBAL| SESSION)?$/.test(head), shows = /^SHOW|^DESC/.test(head);
    const { alias, tables } = namesOf(whole), known = new Set([...outer, ...alias.keys(), ...tables]);
    type Want = 'table' | 'alias' | 'column' | 'name' | 'new column' | 'type' | 'index' | 'variable' | 'value' | 'charset' | 'collation' | 'engine' | 'account' | 'database' | 'thing' | 'savepoint' | 'cte' | 'privilege' | 'window' | 'constraint';
    let want = (/^(INSERT|REPLACE|DELETE|IMPORT TABLE)$/.test(head) ? 'column' : /^(UPDATE|TRUNCATE|DESC|DESCRIBE|TABLE|HANDLER)/.test(head) || / TABLE(S| STATUS)?$/.test(head) && !/^SHOW (FULL |OPEN )?TABLE/.test(head) ? 'table' : /(DATABASE|SCHEMA)$|^USE$/.test(head) ? 'database' : /INDEX$/.test(head) ? 'index' : account ? (/^(GRANT|REVOKE)/.test(head) ? 'privilege' : 'account') : /(VIEW|PROCEDURE|FUNCTION|TRIGGER|EVENT|ROLE|SERVER|PREPARE|TABLESPACE)$|^(CALL|EXECUTE|OPEN|CLOSE|FETCH|LEAVE|ITERATE)$/.test(head) ? 'thing' : /SAVEPOINT$|^ROLLBACK TO$/.test(head) ? 'savepoint' : sets ? 'variable' : head === 'WITH' ? 'cte' : declares ? 'new column' : 'column') as Want;
    if (/^SHOW CREATE TABLE/.test(head)) want = 'table';
    let clause = head === 'UPDATE' ? 'TABLES' : head, depth = 0, limit = 0;
    /** What stands before each open bracket. */
    const stack: string[] = [];
    const st: { tableBody: boolean; indexOpen: boolean; typed: boolean; skip?: SqlToken; changed?: SqlToken } = { tableBody: false, indexOpen: false, typed: false };

    for (let i = 0; i < toks.length; i++) {
      const t = toks[i], prev = toks[i - 1] as SqlToken | undefined, next = toks[i + 1] as SqlToken | undefined, called = next?.raw === '(' && next.kind === 'op', owner = stack.at(-1) ?? '';
      if (t.kind === 'op') {
        if (t.raw === '(') {
          const first = toks[i + 1];
          if (first?.kind === 'word' && /^(SELECT|WITH|TABLE)$/.test(first.value) || first?.raw === '(' && subquery(toks, i + 1)) { i = group(toks, i, top, nesting, known); if (clause === 'FROM' && !depth || owner === 'FROM') want = 'alias'; else if (clause === 'CTE') want = 'cte'; continue; }
          depth++;
          const before = prev?.kind === 'word' ? prev.value : '';
          stack.push(want === 'table' && (clause === 'FROM' || clause === 'TABLES') ? 'FROM' : before === 'IN' ? 'IN' : defines && depth === 1 && !/^(KEY|INDEX|UNIQUE|FULLTEXT|SPATIAL|CHECK|IN|THAN|REFERENCES|AS|ENUM|SET)$/.test(before) && (st.indexOpen ? false : creates && !stack.length && !st.tableBody || /^(ADD|COLUMN)$/.test(before)) ? 'COLUMNS' : st.indexOpen && depth <= 2 && stack.at(-1) !== 'INDEX' ? 'INDEX' : program && depth === 1 && /^CREATE (PROC|FUNC)/.test(head) && !st.tableBody ? 'PARAMS' : /^(INSERT|REPLACE)$/.test(head) && clause === 'INTO' ? 'INSERT COLUMNS' : before);
          if (/^(COLUMNS|PARAMS)$/.test(stack.at(-1)!)) { st.tableBody = true; want = 'new column'; }
          else if (/^(KEY|INDEX|REFERENCES|INSERT COLUMNS)$/.test(stack.at(-1)!)) { want = 'column'; }
          add('operator', t, before && FUNCTIONS.has(before) ? 'Start of the values.' : OPERATORS['(']); continue;
        }
        if (t.raw === ')') {
          if (!depth) { say('error', `This ${code(')')} is too much.`, t); add('operator', t, OPERATORS[')']); continue; }
          if (prev?.raw === ',') say('error', `The comma before ${code(')')} is too much.`, prev);
          depth--; const was = stack.pop(); if (was === 'COLUMNS' || was === 'PARAMS') want = 'value'; else if (stack.at(-1) === 'COLUMNS') want = 'value'; else if (was === 'FROM') want = 'alias'; if (was === 'INDEX') st.indexOpen = false; if (/^(CAST|CONVERT)$/.test(was ?? '')) st.typed = false;
          add('operator', t, OPERATORS[')']); continue;
        }
        if (t.raw === ',') {
          if (next && /^[,)]$/.test(next.raw) && next.kind === 'op' && next.raw === ',') say('error', 'Something is missing between the two commas.', { start: t.start, end: next.end });
          if (next?.kind === 'word' && /^(FROM|WHERE|GROUP|ORDER|HAVING|LIMIT)$/.test(next.value) && depth === 0 || !next) say('error', `The comma ${next ? `before ${code(next.value)}` : 'at the end'} is too much.`, t);
          if (/^(COLUMNS|PARAMS)$/.test(owner) || declares && !depth && next?.kind !== 'number') want = 'new column'; else if (!depth && alters) want = 'column'; else if ((clause === 'FROM' || clause === 'TABLES') && !depth || owner === 'FROM') want = 'table';
          else if (account && !depth && want !== 'privilege') want = 'account'; else if (sets && !depth) want = 'variable'; else if (clause === 'CTE' && !depth) want = 'cte'; else if (/^(DROP|TRUNCATE|LOCK|FLUSH|OPTIMIZE|ANALYZE|CHECK|REPAIR|RENAME)\b.*TABLES?$/.test(head) && !depth) want = 'table'; else if (clause === 'SELECT') want = 'column';
          add('operator', t, OPERATORS[',']); continue;
        }
        if (t.raw === '*') { const all = !prev || prev.kind === 'op' && /^[(,.]$/.test(prev.raw) || prev.kind === 'word' && /^(SELECT|DISTINCT|ALL|ON|TO|SQL_\w+)$/.test(prev.value); add('operator', t, !all ? OPERATORS['*'] : owner === 'COUNT' ? 'All rows.' : /^(GRANT|REVOKE)/.test(head) ? 'Everything.' : 'All columns.'); if (all && clause === 'SELECT' && next?.kind === 'word' && !depth && !LEXICON.has(next.value)) typo(next, ['FROM']); continue; }
        if (t.raw === '==') { say('error', `MySQL compares with one ${code('=')}.`, t); add('operator', t, 'Mistake: comparison is one `=`.', 'unknown'); continue; }
        if (t.raw === '::') { say('error', `MySQL does not know ${code('::')}. Write ${code('CAST(value AS type)')}.`, t); add('operator', t, 'Sign of PostgreSQL.', 'unknown'); continue; }
        if (t.raw === '[') say('error', 'MySQL knows no square brackets around names. Use backquotes.', t);
        if (/^(=|!=|<>)$/.test(t.raw) && next?.value === 'NULL' && next.kind === 'word' && !(sets || clause === 'SET' || clause === 'ON DUPLICATE KEY UPDATE' || head === 'UPDATE' && clause !== 'WHERE') && !(prev?.kind === 'var')) say('error', `Nothing is ever equal to ${code('NULL')}, so this is never true. Write ${code(t.raw === '=' ? 'IS NULL' : 'IS NOT NULL')}.`, { start: t.start, end: next.end });
        if (t.raw === '&&' || t.raw === '||' && prev?.kind === 'string' || t.raw === '||' && next?.kind === 'string') say('warning', t.raw === '&&' ? `${code('&&')} is deprecated. Write ${code('AND')}.` : `In MySQL, ${code('||')} means ${code('OR')} and joins no texts. Use ${code('CONCAT()')}.`, t);
        if (t.raw === '+' && next?.value !== 'INTERVAL' && (prev?.kind === 'string' && !/^[\d.]+$/.test(prev.value) || next?.kind === 'string' && !/^[\d.]+$/.test(next.value))) say('warning', `${code('+')} only adds numbers. To join texts, use ${code('CONCAT()')}.`, t);
        add('operator', t, t.raw === '=' && (clause === 'SET' || clause === 'ON DUPLICATE KEY UPDATE' || sets) && !depth ? 'Gets this value.' : t.raw === '=' && (want === 'charset' || want === 'collation' || want === 'engine' || defines) ? 'Before the value.' : OPERATORS[t.raw] ?? 'Sign that MySQL does not know here.', OPERATORS[t.raw] ? undefined : 'unknown');
        if (t.raw === ';' && program) return;
        continue;
      }
      if (t.kind === 'param') { add('placeholder', t, t.raw === '?' ? 'Place for a value, which the program gives later.' : 'Placeholder. Put your own value here.'); if (want === 'table') want = 'alias'; continue; }
      if (t.kind === 'number') {
        const type = owner && TYPES.has(owner) && (defines || program || st.typed);
        if (clause === 'LIMIT') limit++;
        add('number', t, clause === 'LIMIT' && !depth ? next?.raw === ',' ? 'Skips this many rows.' : `At most ${t.raw} ${t.raw === '1' ? 'row' : 'rows'}.` : clause === 'OFFSET' && !depth ? `Skips ${t.raw} ${t.raw === '1' ? 'row' : 'rows'}.` : type ? /DECIMAL|DEC|NUMERIC|FIXED/.test(owner) ? prev?.raw === ',' ? 'Digits after the decimal point.' : 'Digits in total.' : /CHAR/.test(owner) ? `Up to ${t.raw} characters.` : /BINARY/.test(owner) ? `Up to ${t.raw} bytes.` : /TIME|STAMP/.test(owner) ? 'Digits after the second.' : /INT/.test(owner) ? 'Width for the display. It does not limit the number.' : owner === 'VECTOR' ? 'How many numbers.' : 'Size.' : (clause === 'ORDER BY' || clause === 'GROUP BY') && !depth && (prev?.raw === ',' || prev?.value === 'BY') ? `Column ${t.raw} of the result.` : /^0x/i.test(t.raw) ? 'Hexadecimal value.' : 'Number.');
        if (type && /INT/.test(owner) && !(owner === 'TINYINT' && t.raw === '1')) say('info', `The number in ${code(`${owner}(${t.raw})`)} does not limit the size. It is deprecated: write only ${code(owner)}.`, t);
        if (prev && /^(string|number)$/.test(prev.kind)) missingComma(prev, t);
        continue;
      }
      if (t.kind === 'string') { stringValue(t, prev, next, i); continue; }
      if (t.kind === 'var') { variable(t); continue; }

      /* Words and names */
      const quotedName = t.kind === 'name', afterDot = prev?.raw === '.', path = next?.raw === '.' && next.kind === 'op' && toks[i + 2] && toks[i + 2].raw !== '(';
      if (!quotedName && !afterDot && !path) {
        const row = /^IGNORE$/.test(t.value) && next?.kind === 'number' && /^(LINES|ROWS)$/.test(toks[i + 2]?.value ?? '');
        if (row) { add('keyword', span(toks, i, 3), `Skips the first ${next!.raw === '1' ? 'line, usually the names of the columns' : `${next!.raw} lines`}.`); i += 2; continue; }
        if (!depth && /^(SELECT|WITH|UPDATE|DELETE|INSERT|TABLE|VALUES)$/.test(t.value) && (/^SELECT$|^WITH$/.test(t.value) && (defines || /VIEW$/.test(head) || /^(INSERT|REPLACE|DECLARE)$/.test(head)) || head === 'WITH' && prev?.raw === ')')) {
          const child = b.add('clause', t.start, toks.at(-1)!.end, 'Query.', top)!; statement(toks.slice(i), child, nesting + 1, known); return;
        }
        if (t.value === 'SELECT' && (clause === 'UNION' || !depth && head === 'SELECT')) { add('keyword', t, 'Reads rows.'); clause = 'SELECT'; want = 'column'; continue; }
        if (program && owner === 'PARAMS' && /^(IN|OUT|INOUT)$/.test(t.value)) { add('keyword', t, ({ IN: 'Value that goes in.', OUT: 'Value that comes out.', INOUT: 'Value that goes in and comes out.' } as Record<string, string>)[t.value]); want = 'new column'; continue; }
        if (declares && /^(CURSOR|CONDITION|HANDLER|CONTINUE|EXIT|UNDO)$/.test(t.value) && (next?.value === 'FOR' || next?.value === 'HANDLER')) { const [p, k] = longest(toks, i, WORDS, 3); if (p) { add('keyword', span(toks, i, k), WORDS.get(p)!); i += k - 1; want = p === 'CONDITION FOR' || p === 'CURSOR FOR' ? 'value' : 'value'; continue; } }
        const inType = want === 'type' || st.typed && prev?.value === 'AS' || prev?.value === 'RETURNS';
        if (inType) {
          const [type, n] = longest(toks, i, TYPES, 2);
          if (type) {
            add('type', span(toks, i, n), TYPES.get(type)!); if (/^(FLOAT|DOUBLE|REAL)/.test(type) && money(toks[i - 1])) say('warning', `${code(type)} is not exact. For money, use ${code('DECIMAL(10,2)')}.`, t);
            want = 'value'; i += n - 1; if (type === 'YEAR' && called && toks[i + 2]?.raw === '2') say('error', `MySQL knows only ${code('YEAR')} with four digits.`, t); continue;
          }
          if (t.value === 'SIGNED' || t.value === 'UNSIGNED') { add('type', t, t.value === 'SIGNED' ? 'Whole number.' : 'Whole number, not negative.'); continue; }
          if (!LEXICON.has(t.value) || OTHER[t.value] || foreign[t.value] && prev?.value !== 'RETURNS') { say('error', `MySQL has no type ${code(t.raw)}.${foreign[t.value] ? ` Use ${code(foreign[t.value])}.` : near(t.value, TYPES.keys())}`, t); add('type', t, 'Type that MySQL does not know.', 'unknown'); want = 'value'; continue; }
          want = 'value';
        }
        // In a definition, the name of a column comes first, also if it is a word such as `date`.
        const starts = want === 'new column' && !/^(PRIMARY|UNIQUE|KEY|INDEX|FULLTEXT|SPATIAL|CONSTRAINT|FOREIGN|CHECK|LIKE|SELECT|IF|COLUMN|FIRST|AFTER)$/.test(t.value);
        const named = starts || /^(table|alias|thing|database|index|account|savepoint|cte|constraint|name|window)$/.test(want) && !RESERVED.has(t.value) && !(want === 'alias' && ALIAS_STOP.has(t.value)) && !(want === 'thing' && /^(IF|STATUS|CODE)$/.test(t.value)) && !(want === 'account' && /^(IF|CURRENT_USER|FOR|USER)$/.test(t.value)) && !(want === 'database' && /^(IF|CHARACTER|CHARSET|COLLATE)$/.test(t.value)) && !(want === 'index' && /^(ON|IF|USING)$/.test(t.value)) && !(want === 'table' && /^(IF|TABLE|TEMPORARY|ONLY|LATERAL|JSON_TABLE|DUAL|LOCAL|FORMAT)$/.test(t.value));
        if (!named) {
          const fn = called && FUNCTIONS.has(t.value) && !(t.value === 'VALUES' && clause !== 'ON DUPLICATE KEY UPDATE') && !(t.value === 'INTERVAL') && !(t.value === 'SET' || t.value === 'KEY') && !(defines && want === 'value' && /^(DEFAULT)$/.test(t.value));
          if (fn) { functionCall(t, next!); if (/^(CAST|CONVERT)$/.test(t.value)) st.typed = true; continue; }
          if (/^(CURRENT_TIMESTAMP|CURRENT_DATE|CURRENT_TIME|CURRENT_USER|LOCALTIME|LOCALTIMESTAMP|UTC_DATE|UTC_TIME|UTC_TIMESTAMP)$/.test(t.value)) { add('identifier', t, FUNCTIONS.get(t.value)!.split('|')[1]); continue; }
          if (want === 'charset') { const c = CHARSETS[t.value]; add('identifier', t, c ?? 'Character set.', c ? undefined : 'structural'); if (/^UTF8(MB3)?$/.test(t.value)) say('warning', `${code(t.raw)} cannot save emoji and some other characters. Use ${code('utf8mb4')}.`, t); want = 'value'; continue; }
          if (want === 'collation') { add('identifier', t, collation(t.raw)); if (/^utf8(mb3)?_/i.test(t.raw)) say('warning', `${code(t.raw)} belongs to the old UTF-8 without emoji. Use ${code('utf8mb4_0900_ai_ci')}.`, t); want = 'value'; continue; }
          if (want === 'engine') { const e: Record<string, string> = { INNODB: 'InnoDB: the default, with transactions and foreign keys.', MYISAM: 'MyISAM: old, without transactions and foreign keys. A crash can damage tables.', MEMORY: 'Only in memory. The rows are gone after a restart.', CSV: 'A CSV file.', ARCHIVE: 'Compressed, only for adding and reading.', BLACKHOLE: 'Saves nothing.', FEDERATED: 'A table on another server.', MERGE: 'Several MyISAM tables as one.', NDB: 'NDB Cluster.', NDBCLUSTER: 'NDB Cluster.' }; add('identifier', t, e[t.value] ?? 'Storage engine.', e[t.value] ? undefined : 'unknown'); if (t.value === 'MYISAM') say('info', 'MyISAM knows no transactions and no foreign keys. InnoDB is the better choice.', t); want = 'value'; continue; }
          if (want === 'privilege' && !/^(ON|TO|FROM|ALL|OPTION|WITH|PROXY)$/.test(t.value)) { const start = i; while (toks[i + 1]?.kind === 'word' && !/^(ON|TO|FROM)$/.test(toks[i + 1].value)) i++; const right = toks.slice(start, i + 1).map(x => x.value).join(' '); add('keyword', span(toks, start, i - start + 1), PRIVILEGES[right] ?? 'Right, or name of a role.', PRIVILEGES[right] ? undefined : 'structural'); continue; }
          if (sets && want === 'variable' && !/^(GLOBAL|SESSION|LOCAL|PERSIST|PERSIST_ONLY)$/.test(t.value)) { variable(t); want = 'value'; continue; }
          const [phrase, n, text] = keyword(toks, i);
          // Words such as `date` or `status` are often names of columns.
          const column = n === 1 && !RESERVED.has(t.value) && !CLAUSES.has(phrase) && (want === 'column' || want === 'name') && !called && (reads || owner === 'INDEX') && (!prev || prev.kind === 'op' && !/^[)]$/.test(prev.raw) || /^(SELECT|BY|WHERE|AND|OR|NOT|ON|HAVING|DISTINCT|SET|WHEN|THEN|ELSE|BETWEEN|IN)$/.test(prev.value)) && !/^(ANY|SOME)$/.test(t.value) && !(clause === head && /^(QUICK|DELAYED)$/.test(t.value));
          if (phrase && !column) { word(phrase, n, text, i); i += n - 1; continue; }
          if (OTHER[t.value] && (called || t.value === 'ILIKE' || t.value === 'AUTOINCREMENT' || t.value === 'TOP' && prev === undefined)) { say('error', OTHER[t.value], t); add('unknown', t, OTHER[t.value], 'unknown'); if (called) { continue; } continue; }
          if (called && /^(ST_)?\w+FROM(TEXT|TXT|WKB)$/.test(t.value)) { add('identifier', t, `Shape from ${t.value.endsWith('WKB') ? 'the binary form WKB' : 'a text such as `POINT(1 2)`'}.`); continue; }
          if (called && owner === 'INDEX') { identifier(t, i); continue; }
          if (called && !(want === 'table')) {
            const hint = LEXICON.has(t.value) || t.value.length < 4 ? '' : near(t.value, FUNCTIONS.keys());
            add('identifier', t, LEXICON.has(t.value) ? 'Word of MySQL.' : 'Own function, or one that CMDUS does not know.', LEXICON.has(t.value) ? 'structural' : 'unknown'); if (hint) say('warning', `MySQL has no built-in function ${code(`${t.raw}()`)}.${hint}`, t); continue;
          }
        }
      }
      identifier(t, i);
      if (path) { while (toks[i + 1]?.raw === '.' && toks[i + 2] && (toks[i + 2].kind === 'word' || toks[i + 2].kind === 'name' || toks[i + 2].raw === '*')) i += 2; }
    }
    if (depth > 0) say('error', `The closing ${code(')')} is missing.`, whole[0]);
    if (reads || shows) review(whole, head, nesting > 0);
    return;

    function subquery(l: SqlToken[], at: number) { let k = at; while (l[k]?.raw === '(' && k < at + 50) k++; return l[k]?.kind === 'word' && /^(SELECT|WITH)$/.test(l[k].value); }
    function money(x?: SqlToken) { return !!x && /price|amount|total|cost|salary|balance|betrag|preis|money|fee/i.test(x.raw); }
    function missingComma(x: SqlToken, y: SqlToken) { if (depth || clause === 'SELECT') say('error', 'A comma is missing between these values.', { start: x.start, end: y.end }); }
    function typo(x: SqlToken, list: string[]) { const hint = x.value === 'FORM' && list.includes('FROM') ? ` Did you mean ${code('FROM')}?` : near(x.value, list), sure = x.value.length > 3 && /^[A-Z]+$/.test(x.value) && hint.includes(`\`${x.value[0]}`); if (sure) say('error', `${code(x.raw)} does not belong here.${hint}`, x); return sure; }

    function functionCall(t: SqlToken, bracket: SqlToken) {
      const [values, text] = split(FUNCTIONS.get(t.value)!);
      add('identifier', t, `${text}${values ? ` Values: ${values}.` : ''}`);
      if (bracket.start !== t.end && TIGHT.has(t.value)) say('error', `The ${code('(')} must follow ${code(t.raw)} directly, without a space.`, { start: t.start, end: bracket.end });
      if (t.value === 'FOUND_ROWS') say('warning', `${code('FOUND_ROWS()')} is deprecated. Use a second query with ${code('COUNT(*)')}.`, t);
      if (t.value === 'VALUES') say('info', `${code('VALUES()')} is deprecated here. Name the new row: ${code('VALUES (...) AS new ON DUPLICATE KEY UPDATE a = new.a')}.`, t);
    }

    function stringValue(t: SqlToken, prev: SqlToken | undefined, next: SqlToken | undefined, i: number) {
      const fn = stack.at(-1) ?? '';
      if (next?.raw === '@' || prev?.raw === '@' || want === 'account') { accountPart(t, prev, next); return; }
      if (prev?.kind === 'string' || prev?.kind === 'number' && depth) { if (depth && prev.kind === 'number') missingComma(prev, t); }
      let text = t.raw[0] === '"' ? 'Text. Single quotes are usual, because other databases take double quotes for names.' : 'Text.';
      const before = prev?.kind === 'word' ? prev.value : prev?.raw === '=' ? toks[i - 2]?.value ?? '' : '';
      if (before === 'LIKE') text = pattern(t);
      else if (/^(REGEXP|RLIKE)$/.test(before)) text = 'Regular expression.';
      else if (/^(DATE_FORMAT|STR_TO_DATE|TIME_FORMAT|FROM_UNIXTIME)$/.test(fn) && t.value.includes('%')) { const parts = [...t.value.matchAll(/%(.)/g)].slice(0, 12).map(m => `${code(`%${m[1]}`)} ${FORMATS[m[1]] ?? 'unknown'}`); text = `Format: ${[...new Set(parts)].join(', ')}.`; if (/%[HhkIl]:%M/.test(t.value)) say('warning', `In MySQL, ${code('%M')} is the name of the month. Minutes are ${code('%i')}.`, t); }
      else if (/^\$[.[]?/.test(t.value) && /^(JSON_\w+)$/.test(fn) || /^->>?$/.test(prev?.raw ?? '')) text = 'Path in the JSON. `$` is the whole value.';
      else if (/^(INFILE|OUTFILE|DUMPFILE|FROM)$/.test(before) && /^(LOAD|IMPORT|CLONE)|SELECT/.test(head)) text = 'Path of the file.';
      else if (head === 'PREPARE' && before === 'FROM') text = 'The statement. Values come in later for each `?`.';
      else if (before === 'BY' && account) { text = 'Password.'; risks.add('privacy'); }
      else if (before === 'WITH' && account) { text = `Method for the login: ${code(t.value)}.`; oldLogin(t); }
      else if (before === 'COMMENT') text = 'Comment.';
      else if (before === 'BY') text = ({ '\\n': 'A new line.', '\\r\\n': 'A new line as in Windows.', ',': 'A comma.', '\\t': 'A tab.', '"': 'A double quote.', '\\\\': 'A backslash.' } as Record<string, string>)[t.value] ?? 'This text.';
      else if (sets && want !== 'variable' && /SQL_MODE/i.test(toks.slice(0, i).map(x => x.raw).join(''))) text = 'Rules, separated by commas.';
      else if (/^\d{4}-\d{2}-\d{2}/.test(t.value)) { text = /^\d{4}-\d{2}-\d{2}$/.test(t.value) ? 'Date.' : 'Date and time.'; const [y, m, d] = t.value.split(/\D/).map(Number); if (y && (m > 12 || d > new Date(Date.UTC(y, m, 0)).getUTCDate())) say('error', `The date ${code(t.value.slice(0, 10))} does not exist.`, t); }
      else if (/^\d{1,2}[./]\d{1,2}[./]\d{4}$/.test(t.value)) say('warning', `MySQL wants dates like ${code('2026-01-31')}. Turn others around with ${code('STR_TO_DATE()')}.`, t);
      if ((want === 'table' || want === 'new column') && t.raw[0] === "'") say('error', 'This is a text, but a name is needed. Use backquotes or nothing.', t);
      add('string', t, text);
      if (want === 'table') want = 'alias'; else if (want === 'new column') want = 'type';
      if (creates && t.raw.length > 1 && before === 'DEFAULT' && /^0000-00-00/.test(t.value)) say('error', 'The strict mode refuses the date zero. Use `NULL` or `CURRENT_TIMESTAMP`.', t);
    }

    function pattern(t: SqlToken): string {
      const v = t.value; if (!/[%_]/.test(v)) { if (reads) say('info', `Without ${code('%')} or ${code('_')}, ${code('LIKE')} finds only exactly this text.`, t); return 'Pattern without wildcards: exactly this text.'; }
      const core = v.replace(/^%+|%+$/g, '');
      if (v.startsWith('%') && reads) say('info', `A ${code('%')} at the beginning makes an index useless. On large tables, use a ${code('FULLTEXT')} index.`, t);
      return /[%_]/.test(core) ? 'Pattern: `%` is any text, `_` one character.' : v.startsWith('%') && v.endsWith('%') ? `Contains ${code(core)}.` : v.startsWith('%') ? `Ends with ${code(core)}.` : v.endsWith('%') ? `Begins with ${code(core)}.` : 'Pattern: `_` is one character.';
    }

    function oldLogin(t: SqlToken) { if (/mysql_native_password/i.test(t.value)) say('error', `MySQL 9 has no ${code('mysql_native_password')} any more. Use ${code('caching_sha2_password')}.`, t); }

    function accountPart(t: SqlToken, prev: SqlToken | undefined, next: SqlToken | undefined) {
      const host = prev?.raw === '@', v = t.kind === 'word' ? t.raw : t.value;
      add(host ? 'string' : 'identifier', t, !host ? v ? `User name ${code(v)}.${next?.raw === '@' ? '' : ' Without a computer, it means `%`: from everywhere.'}` : 'Anonymous user.' : v === '%' ? 'From every computer.' : v === 'localhost' ? 'Only from the same computer.' : /[%_]/.test(v) ? 'From computers that fit this pattern.' : 'Only from this computer.');
      if (!host && /^'?[^']*@[^']*'?$/.test(v) && v.includes('@')) say('error', `The whole account is in one pair of quotes, so the name contains the ${code('@')}. Write ${code(`'${v.split('@')[0]}'@'${v.split('@')[1]}'`)}.`, t);
      if (host && v === '%' && /^(CREATE USER|GRANT)/.test(head) && /^root$/i.test(toks.find(x => x.kind === 'string')?.value ?? '')) say('warning', 'With this, everyone on the network can try to log in as `root`.', t);
      if (next?.raw !== '@') want = 'value';
    }

    function variable(t: SqlToken) {
      const system = t.raw.startsWith('@@') || t.kind === 'word', name = t.raw.replace(/^@@?/, '').replace(/^(global|session|local|persist|persist_only)\./i, '').toLowerCase();
      if (!system) { add('variable', t, 'Own variable of this connection.'); if (sets) want = 'value'; return; }
      const text = SETTINGS.get(name), inProgram = routine && !t.raw.startsWith('@'), own = SERVER_SETTINGS.has(name);
      add('variable', t, text ?? (own ? 'Setting of the server.' : inProgram ? 'Variable of this program.' : 'Setting that CMDUS does not know.'), text ? undefined : own || inProgram ? 'structural' : 'unknown');
      if (text?.includes('Removed')) say('error', `${code(name)}: ${text}`, t); else if (!text && !own && !inProgram) { const hint = near(name, SERVER_SETTINGS); if (hint) say('warning', `CMDUS does not know the setting ${code(name)}.${hint}`, t); }
    }

    function keyword(l: SqlToken[], i: number): [string, number, string] {
      const maps = [CLAUSES, WORDS, PHRASES];
      let best: [string, number, string] = ['', 0, ''];
      for (const m of maps) { const [p, n] = longest(l, i, m, 5); if (n > best[1]) best = [p, n, m.get(p)!]; }
      if (best[0] === 'SET' && defines) return ['', 0, ''];
      return best;
    }

    function word(phrase: string, n: number, text: string, i: number) {
      const at = span(toks, i, n), clauseWord = CLAUSES.has(phrase), next = toks[i + n];
      if (phrase === 'VALUES' && program) text = 'Values.';
      if (phrase === 'SET' && /^LOAD/.test(head)) text = 'Calculates columns.';
      if (phrase === 'ON' && !/^(FROM|TABLES|USING|SELECT)$/.test(clause) && !reads) text = /^(GRANT|REVOKE)/.test(head) ? 'Where the rights apply.' : 'On this table.';
      if (phrase === 'FROM' && /^(REVOKE)/.test(head)) text = 'Who loses them.'; else if (phrase === 'FROM' && shows) text = 'Where to look.'; else if (phrase === 'FROM' && fnFrom()) text = 'Before the text or date.';
      if (phrase === 'TO' && /^GRANT/.test(head)) text = 'Who gets them.';
      if (phrase === 'IF' && toks[i + n]?.raw !== '(' && !program) text = 'Condition.';
      if (phrase === 'USER' && /^FLUSH/.test(head)) text = 'Accounts.';
      add(clauseWord && !fnFrom() ? 'clause' : 'keyword', at, text);
      if (fnFrom() && phrase === 'FROM') return;
      if (/^((INNER |CROSS |LEFT |RIGHT |NATURAL |OUTER )*JOIN|NATURAL .*JOIN|STRAIGHT_JOIN)$/.test(phrase)) { clause = 'FROM'; want = 'table'; return; }
      if (depth === 0 || stack.at(-1) === 'FROM') {
        if (/^(FROM|WHERE|GROUP BY|HAVING|ORDER BY|LIMIT|OFFSET|SET|ON DUPLICATE KEY UPDATE|VALUES|VALUE|WINDOW|QUALIFY)$/.test(phrase)) {
          clause = phrase === 'VALUE' ? 'VALUES' : phrase; want = phrase === 'FROM' ? (head === 'PREPARE' ? 'value' : account ? 'account' : /^SHOW (DATABASES|TABLES|FULL TABLES|TABLE STATUS|EVENTS|TRIGGERS|OPEN TABLES)/.test(head) ? 'database' : 'table') : 'column';
          return;
        }
        if (/^(UNION|EXCEPT|INTERSECT)/.test(phrase)) { clause = 'UNION'; want = 'column'; return; }
        if (phrase === 'INTO TABLE' || phrase === 'INTO') { clause = 'INTO'; want = head === 'SELECT' ? 'name' : 'table'; if (head === 'SELECT' && next?.kind === 'word' && toks.some(x => x.value === 'FROM') && !routine) say('error', `MySQL cannot create a table with ${code('SELECT ... INTO')}. Write ${code('CREATE TABLE new AS SELECT ...')}.`, { start: at.start, end: next.end }); return; }
        if (phrase === 'ON' && clause === 'FROM') { want = 'column'; return; }
      }
      if (phrase === 'AS') { if (st.typed && stack.length) return; if (clause === 'CTE' || head === 'WITH' && want !== 'column') { clause = 'CTE'; return; } want = 'alias'; return; }
      if (phrase === 'RECURSIVE' && head === 'WITH') { want = 'cte'; return; }
      if (/^(CHARACTER SET|CHARSET|CONVERT TO CHARACTER SET)$/.test(phrase)) want = 'charset';
      else if (phrase === 'COLLATE') want = 'collation';
      else if (phrase === 'ENGINE') want = 'engine';
      else if (phrase === 'REFERENCES') want = 'table';
      else if (/^(CONSTRAINT|ADD CONSTRAINT|DROP CONSTRAINT|DROP FOREIGN KEY|DROP CHECK)$/.test(phrase)) want = 'constraint';
      else if (defines && /^((ADD )?(PRIMARY |FOREIGN )KEY|CHECK)$/.test(phrase)) { want = next?.raw === '(' ? 'column' : 'constraint'; st.indexOpen = next?.raw === '('; }
      else if (defines && /(^| )(KEY|INDEX|UNIQUE|FULLTEXT|SPATIAL)$/.test(phrase) && !/^(PRIMARY KEY)$/.test(phrase)) { if (want === 'new column' || alters) want = 'index'; st.indexOpen = next?.raw === '(' ; if (st.indexOpen) want = 'column'; }
      else if (alters && /^(ADD|ADD COLUMN|MODIFY|MODIFY COLUMN)$/.test(phrase)) want = 'new column';
      else if (alters && /^(CHANGE|CHANGE COLUMN)$/.test(phrase)) { want = 'column'; if (next && next.kind !== 'op') { identifier(next, i + n); st.changed = next; want = 'new column'; } }
      else if (alters && /^(DROP|DROP COLUMN|AFTER|RENAME COLUMN|ALTER COLUMN)$/.test(phrase)) want = 'column';
      else if (alters && /^(RENAME|RENAME TO)$/.test(phrase)) want = 'table';
      else if (phrase === 'TO' && /^RENAME TABLE/.test(head)) want = 'table';
      else if (phrase === 'TO' && account) want = 'account';
      else if (phrase === 'ON' && account) want = 'table';
      else if (phrase === 'ON' && /^(CREATE|DROP) |^SHOW/.test(head)) want = 'table';
      else if (phrase === 'IF NOT EXISTS' || phrase === 'IF EXISTS') { if (alters) say('error', `MySQL knows no ${code(phrase)} for columns and indexes. MariaDB does.`, at); }
      else if (phrase === 'IDENTIFIED BY' && /^GRANT/.test(head)) say('error', `Since MySQL 8.0, ${code('GRANT')} sets no password. Run ${code("CREATE USER ... IDENTIFIED BY '...'")} first.`, at);
      else if (phrase === 'IDENTIFIED WITH' && next?.kind === 'word') { add('identifier', next, `Method for the login: ${code(next.raw)}.`); oldLogin(next); st.skip = next; }
      else if (phrase === 'SQL_CALC_FOUND_ROWS') say('warning', `${code('SQL_CALC_FOUND_ROWS')} is deprecated. Use a second query with ${code('COUNT(*)')}.`, at);
      else if (phrase === 'ZEROFILL') say('info', `${code('ZEROFILL')} is deprecated. Use ${code('LPAD()')} when you show the number.`, at);
      else if (/^(GLOBAL|SESSION|LOCAL|PERSIST|PERSIST_ONLY)$/.test(phrase) && sets) want = 'variable';
      else if (/^(PROCEDURE|FUNCTION|TRIGGER|EVENT|VIEW)$/.test(phrase) && /^(CREATE|ALTER|DROP|SHOW)/.test(head)) want = 'thing';
      else if (phrase === 'TABLE' && /^(CREATE|ALTER|DROP|SHOW|TRUNCATE)/.test(head)) want = 'table';
      else if (phrase === 'OVER' || phrase === 'WINDOW') want = 'window';
      else if (/^(AND|OR|NOT|WHEN|THEN|ELSE|PARTITION BY|IN|BETWEEN|LIKE|DISTINCT|ALL)$/.test(phrase)) want = 'column';
      if (phrase === 'DEFINER' && next?.raw === '=') want = 'account';
      if (phrase === 'AT' || phrase === 'EVERY') want = 'column';
    }
    function fnFrom() { return /^(EXTRACT|TRIM|SUBSTRING|SUBSTR|MID)$/.test(stack.at(-1) ?? ''); }

    function identifier(t: SqlToken, i: number) {
      if (t === st.skip || t === st.changed) return;
      let e = i; while (toks[e + 1]?.raw === '.' && toks[e + 2] && toks[e + 2].kind !== 'op' || toks[e + 1]?.raw === '.' && toks[e + 2]?.raw === '*') e += 2;
      const parts = toks.slice(i, e + 1).filter((_, k) => k % 2 === 0), at = span(toks, i, e - i + 1), last = parts.at(-1)!, name = (x: SqlToken) => (x.kind === 'word' ? x.raw : x.value), n = code(name(last)), prev = toks[i - 1];
      const wanted = want, next = toks[e + 1];
      const reserved = t.kind === 'word' && parts.length === 1 && RESERVED.has(t.value);
      if (reserved && t.value !== 'PRIMARY' && /^(table|new column|index|thing|cte|database|alias)$/.test(wanted)) say('error', `${code(t.raw)} is a reserved word. As a name, it needs backquotes, or better choose another name.`, t);
      if (t.kind === 'name' && t.raw[0] !== '`') { /* Name that begins with a digit */ }
      switch (wanted) {
        case 'table': {
          const every = last.raw === '*';
          add('identifier', at, every ? parts.length > 1 && parts[0].raw !== '*' ? `All tables of the database ${code(name(parts[0]))}.` : 'Everything.' : `Table ${n}${parts.length > 1 ? ` of the database ${code(name(parts[0]))}` : ''}.`);
          want = clause === 'FROM' || clause === 'TABLES' || stack.at(-1) === 'FROM' || head === 'LOCK TABLES' || head === 'DELETE' ? 'alias' : 'column';
          if (head === 'INSERT' || head === 'REPLACE') want = 'column'; if (/^(TRUNCATE|DROP|DESC)/.test(head)) want = 'name'; return;
        }
        case 'alias': {
          if (clause === 'FROM' && !prev?.raw.match(/^as$/i) && t.kind === 'word' && typo(t, ['WHERE', 'GROUP', 'ORDER', 'LIMIT', 'HAVING', 'INNER', 'JOIN', 'LEFT', 'RIGHT']) && next && next.raw !== ',') { add('unknown', at, 'Probably a typing mistake.', 'unknown'); want = 'column'; return; }
          const own = clause === 'FROM' || clause === 'TABLES' || clause === 'INTO' || clause === 'VALUES'; add('identifier', at, own ? `Short name ${n} for the table before it.` : `Name of the result column: ${n}.`); want = 'value';
          if (own && t.value === 'FULL') return; return;
        }
        case 'new column': add('identifier', at, `${declares ? 'Variable' : program ? 'Parameter' : 'Column'} ${n}.`); if (declares && next?.raw === ',') { want = 'value'; return; } want = 'type'; if (!next || next.kind === 'op' && /^[,)]$/.test(next.raw)) { if (!(st.changed && !next)) say('error', `The column ${n} needs a type.`, at); want = 'value'; } return;
        case 'index': add('identifier', at, `Index ${n}.`); want = 'column'; st.indexOpen = next?.raw === '('; return;
        case 'constraint': add('identifier', at, `Name of the rule: ${n}.`); want = 'value'; if (owner() === 'COLUMNS') want = 'new column'; return;
        case 'database': add('identifier', at, `Database ${n}.`); want = 'value'; return;
        case 'savepoint': add('identifier', at, `Savepoint ${n}.`); return;
        case 'account': accountPart(t, prev, next); return;
        case 'cte': add('identifier', at, `Name of the query: ${n}. It works like a table.`); clause = 'CTE'; want = 'name'; return;
        case 'window': add('identifier', at, `Window ${n}.`); want = 'column'; return;
        case 'thing': { const what = ({ VIEW: 'View', PROCEDURE: 'Procedure', FUNCTION: 'Function', TRIGGER: 'Trigger', EVENT: 'Event', CALL: 'Procedure', PREPARE: 'Prepared statement', EXECUTE: 'Prepared statement', LEAVE: 'Loop or block', ITERATE: 'Loop', OPEN: 'Cursor', FETCH: 'Cursor', CLOSE: 'Cursor' } as Record<string, string>)[head.split(' ').at(-1)!] ?? 'Name'; add('identifier', at, `${what} ${n}.`); want = 'column'; return; }
        case 'privilege': add('identifier', at, `Role ${n}.`); return;
      }
      if (prev?.raw === '@') { accountPart(t, prev, next); return; }
      if (/^(ON|OFF)$/.test(t.value) && t.kind === 'word' && (sets || defines)) { add('keyword', at, t.value === 'ON' ? 'Turned on.' : 'Turned off.'); return; }
      if (parts.length > 1) {
        const from = name(parts.at(-2)!), real = alias.get(from.toLowerCase());
        if (/^(NEW|OLD)$/i.test(from) && parts.length === 2) { add('identifier', at, `Column ${n} of the row ${/new/i.test(from) ? 'after' : 'before'} the change.`); return; }
        add('identifier', at, last.raw === '*' ? `All columns of ${code(real || from)}.` : `Column ${n} of ${real && real.toLowerCase() !== from.toLowerCase() ? `${code(from)}, the table ${code(real)}` : `the table ${code(from)}`}.`);
        if (reads && !program && nesting < MAX_NESTING && parts.length === 2 && !/^CREATE|^ALTER/.test(head) && known.size && !known.has(from.toLowerCase())) {
          const table = [...alias].find(([, v]) => v.toLowerCase() === from.toLowerCase())?.[0];
          say('error', table ? `The table ${code(from)} has the short name ${code(table)} here, so only that works: ${code(`${table}.${name(last)}`)}.` : `No table and no short name ${code(from)} is in this query.`, at);
        }
        return;
      }
      if (t.kind === 'word' && LEXICON.has(t.value) && (reserved || !/^(column|name)$/.test(wanted))) { add('keyword', at, 'Word of MySQL. CMDUS has no description for it.', 'structural'); return; }
      const inIndex = /^(KEY|INDEX|REFERENCES)$/.test(owner());
      add('identifier', at, wanted === 'name' && /^(DROP|TRUNCATE)/.test(head) ? `Name ${n}.` : clause === 'SET' && next?.raw === '=' && !depth ? `Column ${n}, which gets a new value.` : clause === 'INTO' && depth ? `Column ${n}, which gets a value.` : clause === 'ORDER BY' ? `Sorts by ${n}.` : clause === 'GROUP BY' ? `Groups by ${n}.` : inIndex ? `Column ${n}.` : routine ? `${n}: column, variable or parameter.` : `Column ${n}.`, 'structural');
      if (prev && (prev.kind === 'word' && !LEXICON.has(prev.value) || prev.kind === 'number' || prev.kind === 'string') && clause !== 'SELECT' && !depth && t.kind === 'word') typo(t, ['WHERE', 'GROUP', 'ORDER', 'LIMIT', 'HAVING', 'FROM', 'AND', 'LIKE', 'BETWEEN', 'VALUES']);
      if (clause === 'SELECT' && !depth && t.kind === 'word' && next && next.raw !== ',' && next.kind === 'word' && prev && prev.raw !== ',' && prev.value !== 'SELECT') typo(t, ['FROM']);
      if (clause === 'SELECT' && !depth && want === 'column') want = 'alias';
    }
    function owner() { return stack.at(-1) ?? ''; }
  }

  /** Mistakes that need the whole statement. */
  function review(toks: SqlToken[], head: string, inside: boolean) {
    // Split at UNION and look at each part.
    const parts: SqlToken[][] = [[]]; let d = 0;
    for (const t of toks) { if (t.kind === 'op') { if (t.raw === '(') d++; else if (t.raw === ')') d--; } if (!d && t.kind === 'word' && /^(UNION|EXCEPT|INTERSECT)$/.test(t.value)) parts.push([]); else parts.at(-1)!.push(t); }
    for (const p of parts) part(p, head, inside);
  }

  function part(toks: SqlToken[], head: string, inside: boolean) {
    const flat: { t: SqlToken; i: number }[] = []; let d = 0;
    toks.forEach((t, i) => { if (t.kind === 'op' && t.raw === ')') d--; if (!d) flat.push({ t, i }); if (t.kind === 'op' && t.raw === '(') d++; });
    const at = (w: string, from = 0) => flat.findIndex((x, k) => k >= from && x.t.kind === 'word' && x.t.value === w && flat[k - 1]?.t.raw !== '.');
    const select = at('SELECT'), from = at('FROM', select + 1), where = at('WHERE'), group = flat.findIndex((x, k) => x.t.value === 'GROUP' && flat[k - 1]?.t.value !== 'FOR' && flat[k + 1]?.t.value === 'BY'), having = at('HAVING'), order = flat.findIndex((x, k) => x.t.value === 'ORDER' && flat[k - 1]?.t.value !== 'FOR' && flat[k + 1]?.t.value === 'BY'), limit = at('LIMIT');
    const order2 = ([['FROM', from], ['WHERE', where], ['GROUP BY', group], ['HAVING', having], ['ORDER BY', order], ['LIMIT', limit]] as [string, number][]).filter(x => x[1] >= 0);
    if (select >= 0) for (let k = 1; k < order2.length; k++) if (order2[k][1] < order2[k - 1][1]) { say('error', `${code(order2[k][0])} must come after ${code(order2[k - 1][0])}.`, flat[order2[k][1]].t); break; }
    if (at('WHERE', where + 1) > 0 && where >= 0) say('error', `There is a second ${code('WHERE')}. Join the conditions with ${code('AND')}.`, flat[at('WHERE', where + 1)].t);
    const upd = head === 'UPDATE' || head === 'DELETE' || head === 'WITH' && (at('UPDATE') >= 0 || at('DELETE') >= 0);
    if (upd && where < 0 && !toks.some(t => t.value === 'JOIN')) { if (limit < 0) say('warning', `Without ${code('WHERE')}, this ${head === 'DELETE' ? 'deletes' : 'changes'} all rows.`, toks[0]); }
    const full = flat.findIndex((x, k) => x.t.value === 'FULL' && /^(JOIN|OUTER)$/.test(flat[k + 1]?.t.value ?? ''));
    if (full >= 0) say('error', `MySQL has no ${code('FULL JOIN')}. Join a ${code('LEFT JOIN')} and a ${code('RIGHT JOIN')} with ${code('UNION')}.`, flat[full].t);
    const conflict = flat.findIndex((x, k) => x.t.value === 'ON' && flat[k + 1]?.t.value === 'CONFLICT');
    if (conflict >= 0) say('error', `MySQL has no ${code('ON CONFLICT')}. Write ${code('ON DUPLICATE KEY UPDATE')}.`, flat[conflict].t);
    const ret = at('RETURNING'); if (ret > 0 && /^(INSERT|UPDATE|DELETE|REPLACE)$/.test(head)) say('error', `MySQL has no ${code('RETURNING')}. After an ${code('INSERT')}, use ${code('LAST_INSERT_ID()')}.`, flat[ret].t);

    // Conditions
    const stop = [group, having, order, limit].filter(k => k > where).sort((a, b) => a - b)[0];
    if (where >= 0) {
      const cond = toks.slice(flat[where].i + 1, stop === undefined ? toks.length : flat[stop].i); let depth = 0; const skip: number[] = [];
      const names = new Set<string>();
      if (select >= 0) flat.forEach((x, k) => { if (k > select && (from < 0 || k < from) && x.t.value === 'AS' && flat[k + 1]) names.add((flat[k + 1].t.kind === 'word' ? flat[k + 1].t.raw : flat[k + 1].t.value).toLowerCase()); });
      const plain = new Set(select >= 0 ? flat.slice(select + 1, from < 0 ? undefined : from).filter((x, k, l) => x.t.kind !== 'op' && l[k - 1]?.t.value !== 'AS').map(x => x.t.raw.toLowerCase()) : []);
      cond.forEach((t, k) => {
        const n = cond[k + 1], p = cond[k - 1];
        if (t.kind === 'op' && t.raw === '(') { depth++; if (n?.value === 'SELECT' || n?.value === 'WITH') skip.push(depth); }
        const inSub = skip.length > 0;
        if (t.kind === 'op' && t.raw === ')') { if (skip.at(-1) === depth) skip.pop(); depth--; }
        if (inSub || t.kind !== 'word' && t.kind !== 'name') return;
        if (AGGREGATES.has(t.value) && t.kind === 'word' && n?.raw === '(' && t.value !== 'ANY_VALUE') say(inside ? 'warning' : 'error', `${code(`${t.value}()`)} is not allowed in ${code('WHERE')}. Write this condition in ${code('HAVING')}, after ${code('GROUP BY')}.`, t);
        else if (names.has(t.raw.toLowerCase().replace(/`/g, '')) && !plain.has(t.raw.toLowerCase()) && p?.raw !== '.' && n?.raw !== '.' && n?.raw !== '(') say('error', `${code(t.raw)} is a name from ${code('SELECT')}. ${code('WHERE')} does not know it yet. Repeat the expression, or use ${code('HAVING')}.`, t);
        else if (/^(YEAR|MONTH|DATE|DAY|LOWER|UPPER|DATE_FORMAT|LEFT|SUBSTRING)$/.test(t.value) && n?.raw === '(' && cond[k + 2] && /^(word|name)$/.test(cond[k + 2].kind) && !LEXICON.has(cond[k + 2].value) && (!p || p.kind === 'word')) say('info', t.value === 'YEAR' || t.value === 'MONTH' || t.value === 'DATE' ? 'A function around a column makes its index useless. A range is faster: `date >= \'2026-01-01\' AND date < \'2027-01-01\'`.' : 'A function around a column makes its index useless.', t);
        if (t.value === 'NOT' && n?.value === 'IN' && cond[k + 2]?.raw === '(') { const e = cond.findIndex((x, z) => z > k + 2 && x.raw === ')'); if (cond.slice(k + 3, e < 0 ? undefined : e).some(x => x.value === 'NULL' && x.kind === 'word') && cond[k + 3]?.value !== 'SELECT') say('error', `With ${code('NULL')} in the list, ${code('NOT IN')} finds nothing.`, { start: t.start, end: n.end }); }
      });
    }

    // Columns that are not in GROUP BY
    if (select >= 0 && from > 0) {
      const items: { t: SqlToken; i: number }[][] = [[]]; for (const x of flat.slice(select + 1, from)) { if (x.t.raw === ',' && x.t.kind === 'op') items.push([]); else items.at(-1)!.push(x); }
      const aggregate = items.some(l => l.some((x, k) => x.t.kind === 'word' && AGGREGATES.has(x.t.value) && x.t.value !== 'ANY_VALUE' && l[k + 1]?.t.raw === '(' ) && !l.some(x => x.t.value === 'OVER'));
      const key = (l: SqlToken[]) => l.map(x => (x.kind === 'word' ? x.raw : x.value).toLowerCase()).filter(x => x !== '.');
      const groups: string[][] = [[]];
      if (group >= 0) { const e = [having, order, limit].filter(k => k > group).sort((a, b) => a - b)[0]; for (const x of flat.slice(group + 2, e)) { if (x.t.raw === ',') groups.push([]); else if (/^(WITH|ROLLUP)$/.test(x.t.value) && x.t.kind === 'word') continue; else if (x.t.raw !== '.') groups.at(-1)!.push((x.t.kind === 'word' ? x.t.raw : x.t.value).toLowerCase()); } }
      const grouped = group >= 0, byNumber = groups.some(g => /^\d+$/.test(g[0] ?? ''));
      if ((grouped || aggregate) && !byNumber) for (const l of items) {
        const named = l.findIndex(x => x.t.value === 'AS'), body = (named > 0 ? l.slice(0, named) : l).map(x => x.t).filter(t => !(t.kind === 'word' && /^DISTINCT|^SQL_/.test(t.value))), names = key(body);
        const label = named > 0 && l[named + 1] ? l[named + 1].t.raw.replace(/`/g, '').toLowerCase() : '';
        if (!body.length || body.length > 3 || body.length === 2 || !body.every((t, k) => k % 2 ? t.raw === '.' : (t.kind === 'word' && !RESERVED.has(t.value) || t.kind === 'name'))) continue;
        if (groups.some(g => g.at(-1) === 'id' && (g.length === 1 || names.length === 1 || g[0] === names[0]))) continue;
        if (!groups.some(g => g.at(-1) === names.at(-1) || g[0] === label)) say(grouped ? 'warning' : 'error', grouped ? `${code(body.map(t => t.raw).join(''))} is not in ${code('GROUP BY')}. MySQL reports an error, unless the grouped columns decide its value, such as the main key.` : `${code(body.map(t => t.raw).join(''))} stands beside ${code('COUNT()')} or a similar function, but there is no ${code('GROUP BY')}.`, body[0]);
      }
    }
    if (limit >= 0 && order < 0 && select >= 0 && from > 0 && flat[limit + 1]?.t.raw !== '1') say('info', `Without ${code('ORDER BY')}, it is not certain which rows ${code('LIMIT')} takes.`, flat[limit].t);

    // INSERT: as many values as columns
    if (/^(INSERT|REPLACE)$/.test(head)) {
      const v = flat.findIndex(x => x.t.kind === 'word' && /^VALUES?$/.test(x.t.value));
      if (v > 0) {
        const open = flat.findIndex(x => x.t.raw === '(' && x.t.kind === 'op'), count = (i: number): [number, number] => { let depth = 0, n = 0, any = false; for (let k = i; k < toks.length; k++) { const t = toks[k]; if (t.kind === 'op' && t.raw === '(') { depth++; if (depth === 1) continue; } if (t.kind === 'op' && t.raw === ')' && !--depth) return [any ? n + 1 : 0, k]; any = true; if (t.raw === ',' && t.kind === 'op' && depth === 1) n++; } return [-1, toks.length]; };
        const columns = open >= 0 && open < v ? count(flat[open].i)[0] : -1; let want = columns, k = flat[v].i + 1, shown = 0;
        while (toks[k]?.raw === '(' && shown < 5) { const [n, e] = count(k); if (n < 0) break; if (want < 0) want = n; else if (n !== want && !(n === 0)) { shown++; say('error', columns >= 0 ? `There are ${columns} columns, but ${n} ${n === 1 ? 'value' : 'values'} in this row.` : `This row has ${n} ${n === 1 ? 'value' : 'values'}, but the first has ${want}.`, { start: toks[k].start, end: toks[e].end }); } k = e + 1; if (toks[k]?.raw === '(') { say('error', 'A comma is missing between the rows.', { start: toks[k - 1].start, end: toks[k].end }); break; } if (toks[k]?.raw !== ',') break; k++; }
        if (columns < 0 && head === 'INSERT') say('info', 'Without the names of the columns, the statement breaks when the table gets a new column.', toks[0]);
      }
    }
  }
}

const split = (s: string): [string, string] => { const i = s.indexOf('|'); return [s.slice(0, i), s.slice(i + 1)]; };
function longest(toks: SqlToken[], at: number, map: Map<string, string>, most: number): [string, number] {
  let phrase = '', best = '', n = 0;
  for (let k = 0; k < most && toks[at + k]?.kind === 'word'; k++) { phrase += (k ? ' ' : '') + toks[at + k].value; if (map.has(phrase)) { best = phrase; n = k + 1; } }
  return [best, n];
}
function sortTree(nodes: SyntaxNode[]) { nodes.sort((a, b) => a.start - b.start || b.end - a.end); for (const n of nodes) sortTree(n.children); }

/** Tables of a statement and their short names, in all its queries. */
function namesOf(toks: SqlToken[]): { alias: Map<string, string>; tables: Set<string> } {
  const alias = new Map<string, string>(), tables = new Set<string>(), text = (t: SqlToken) => (t.kind === 'word' ? t.raw : t.value), isName = (t?: SqlToken) => !!t && (t.kind === 'name' || t.kind === 'word' && !RESERVED.has(t.value));
  // For each open bracket: whether it stands in a list of tables, where a comma brings the next table.
  const from: boolean[] = [false];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i], p = toks[i - 1];
    if (t.kind === 'op' && t.raw === '(') from.push(from.at(-1)! && !!p && (p.raw === '(' || p.raw === ',' || /^(FROM|JOIN|STRAIGHT_JOIN|UPDATE)$/.test(p.value)));
    else if (t.kind === 'op' && t.raw === ')' && from.length > 1) from.pop();
    else if (t.kind === 'word' && /^(FROM|JOIN|STRAIGHT_JOIN|UPDATE)$/.test(t.value)) from[from.length - 1] = true;
    else if (t.kind === 'word' && /^(WHERE|GROUP|ORDER|HAVING|LIMIT|SET|SELECT|UNION)$/.test(t.value)) from[from.length - 1] = false;
    if (t.kind === 'op' && t.raw === ')') { const a = toks[i + 1]?.value === 'AS' ? toks[i + 2] : toks[i + 1]; if (isName(a) && !ALIAS_STOP.has(a!.value)) { if (!alias.has(text(a!).toLowerCase())) tables.add(text(a!).toLowerCase()); } continue; }
    const comma = t.raw === ',' && t.kind === 'op' && from.at(-1)!;
    if (t.kind !== 'word' && !comma) continue;
    if (t.value === 'AS' && toks[i + 1]?.raw === '(' && isName(toks[i - 1])) tables.add(text(toks[i - 1]).toLowerCase());
    if (!comma && !/^(FROM|JOIN|STRAIGHT_JOIN|UPDATE|INTO|TABLE|USING)$/.test(t.value) || t.value === 'USING' && toks[i + 1]?.raw === '(') continue;
    let k = i + 1; if (t.value === 'FROM' && toks[i - 1]?.kind !== 'op' && toks[k]?.kind === 'string') continue;
    for (let n = 0; n < 60; n++) {
      while (toks[k]?.raw === '(' || toks[k]?.kind === 'word' && /^(LOW_PRIORITY|IGNORE|LATERAL)$/.test(toks[k].value)) k++;
      if (!isName(toks[k]) && toks[k]?.kind !== 'param') break;
      let last = toks[k]; while (toks[k + 1]?.raw === '.' && isName(toks[k + 2])) { k += 2; last = toks[k]; }
      const a = toks[k + 1]?.value === 'AS' ? toks[k + 2] : toks[k + 1];
      if (isName(a) && a!.kind !== 'op' && !(a!.kind === 'word' && ALIAS_STOP.has(a!.value))) { alias.set(text(a!).toLowerCase(), text(last)); k += a === toks[k + 1] ? 1 : 2; } else tables.add(text(last).toLowerCase());
      if (comma || toks[k + 1]?.raw !== ',') break; k += 2;
    }
  }
  return { alias, tables };
}

const PRIVILEGES: Record<string, string> = { SELECT: 'Reading rows.', INSERT: 'Adding rows.', UPDATE: 'Changing rows.', DELETE: 'Deleting rows.', CREATE: 'Creating databases and tables.', ALTER: 'Changing tables.', DROP: 'Deleting databases, tables and views.', INDEX: 'Creating and deleting indexes.', REFERENCES: 'Creating foreign keys.', 'CREATE VIEW': 'Creating views.', 'SHOW VIEW': 'Seeing the code of views.', 'CREATE ROUTINE': 'Creating procedures and functions.', 'ALTER ROUTINE': 'Changing and deleting procedures and functions.', EXECUTE: 'Running procedures and functions.', TRIGGER: 'Creating and deleting triggers.', EVENT: 'Creating, changing and deleting events.', 'CREATE TEMPORARY TABLES': 'Creating temporary tables.', 'LOCK TABLES': 'Locking tables.', 'CREATE USER': 'Managing accounts.', 'CREATE ROLE': 'Creating roles.', 'DROP ROLE': 'Deleting roles.', PROCESS: 'Seeing what all connections do.', RELOAD: 'Using `FLUSH`.', FILE: 'Reading and writing files on the server.', SHOW_ROUTINE: 'Seeing the code of all procedures and functions.', 'SHOW DATABASES': 'Seeing all databases.', SHUTDOWN: 'Stopping the server.', SUPER: 'Old right for administrators. Deprecated.', 'REPLICATION SLAVE': 'Copying data as a replica.', 'REPLICATION CLIENT': 'Seeing the state of the replication.', 'CREATE TABLESPACE': 'Managing tablespaces.', USAGE: 'No rights, only the login.', 'BACKUP_ADMIN': 'Locking the server for a backup.', 'SYSTEM_VARIABLES_ADMIN': 'Changing global settings.', 'CONNECTION_ADMIN': 'Ending connections of others.', 'ALL PRIVILEGES': 'All rights at this level.' };

/* ---- my.cnf ---- */

const SIZES = /(_size|_packet|_capacity|_limit)$/;
export function looksLikeCnf(src: string): boolean {
  const lines = src.slice(0, 20000).split('\n', 300).map(l => l.trim()).filter(l => l && !/^[#;]/.test(l));
  return /^!include(dir)?\s/.test(lines[0] ?? '') && lines.some(l => /^\[/.test(l)) || /^\[(mysqld?|client|mysqld[-_\d.\w]*|mysqldump|mysqladmin|mysqld_safe|mysqlsh|server|mysql_\w+|mysqlimport|mysqlcheck|mysqlshow|mysqlbinlog)\]/i.test(lines[0] ?? '') && lines.slice(1).every(l => /^[[!]|^[\w-]+(\s*=|$|\s*#)/.test(l));
}

function optionFile(src: string): Out {
  const b = new Builder(src); let section: SyntaxNode | undefined, name = '', used = new Map<string, number>(), at = 0;
  const say = (severity: Problem['severity'], message: string, start: number, end: number) => { if (b.diagnostics.length < 200) b.diagnostics.push({ severity, message, start, end }); };
  src.split('\n').forEach((line, row) => {
    const start = at + (line.length - line.trimStart().length), text = line.trim(), end = start + text.length; at += line.length + 1;
    if (!text || row > 20000) return;
    if (/^[#;]/.test(text)) { b.add('comment', start, end, 'Comment.', section); return; }
    if (text[0] === '!') { b.add('keyword', start, end, /^!includedir/.test(text) ? 'Also reads all files in this folder that end with `.cnf`.' : 'Also reads this file.', section); return; }
    const head = /^\[([^\]]*)\]/.exec(text);
    if (head) { name = head[1].trim().toLowerCase(); const v = /^(.+?)-(\d+\.\d+)$/.exec(name), t = SECTIONS.get(v?.[1] ?? name); section = b.add('clause', start, end, t ? `${t}${v ? ` Only for version ${v[2]}.` : ''}` : 'Section for another program.', undefined, t ? undefined : 'structural'); used = new Map(); return; }
    if (text[0] === '[') { say('error', `The closing ${code(']')} is missing.`, start, end); b.add('unknown', start, end, 'Damaged section.', section, 'unknown'); return; }
    if (!section) say('error', `A section such as ${code('[mysqld]')} must stand before the settings.`, start, end);
    const eq = text.indexOf('='), key = (eq < 0 ? text.replace(/\s#.*$/, '') : text.slice(0, eq)).trim(), full = key.toLowerCase().replace(/-/g, '_'), bare = full.replace(/^(loose|maximum)_/, ''), plain = SETTINGS.has(bare) || SERVER_SETTINGS.has(bare) ? bare : bare.replace(/^(skip|disable|enable)_/, '');
    const known = SETTINGS.get(plain), server = /^(mysqld|server|mariadb)/.test(name), off = plain !== bare && /^(skip|disable)_/.test(bare), exists = known || SERVER_SETTINGS.has(plain);
    const node = b.add('assignment', start, end, `${off ? 'Turned off: ' : ''}${known ?? (exists ? 'Setting of the server.' : 'Setting that CMDUS does not know.')}`, section, known ? undefined : exists ? 'structural' : 'unknown')!;
    b.add('option', start, start + key.length, 'Name of the setting.', node, 'structural');
    if (known?.startsWith('Removed') || known?.includes('Removed in')) say('error', `${code(key)}: ${known}${server ? ' The server does not start with it.' : ''}`, start, end);
    else if (!exists && server && section) { const hint = near(plain, SERVER_SETTINGS); say(hint ? 'error' : 'info', hint ? `The server has no setting ${code(key)}, so it does not start.${hint}` : `CMDUS does not know ${code(key)}. If the server does not know it either, it does not start.`, start, start + key.length); }
    if (used.has(plain)) say('warning', `${code(key)} is already in line ${used.get(plain)! + 1}. The last one counts.`, start, end); used.set(plain, row);
    if (plain === 'skip_grant_tables' || bare === 'skip_grant_tables') say('warning', 'Everyone can now log in without a password and has all rights. Use this only for a moment, to set a lost password.', start, end);
    if (eq < 0) return;
    const raw = text.slice(eq + 1).replace(/\s+#.*$/, ''), value = raw.trim(), vs = start + eq + 1 + (raw.length - raw.trimStart().length), ve = vs + value.length;
    b.add('operator', start + eq, start + eq + 1, 'Before the value.', node);
    if (!value) return;
    const size = /^(\d+)([KMGTPE])$/i.exec(value), units: Record<string, string> = { K: 'KB', M: 'MB', G: 'GB', T: 'TB', P: 'PB', E: 'EB' };
    b.add(/^[\d.]+$/.test(value) || size ? 'number' : /^[/~]|^[A-Z]:/.test(value) ? 'path' : 'argument', vs, ve, size ? `${size[1]} ${units[size[2].toUpperCase()]}.` : /^\d+$/.test(value) && SIZES.test(plain) && +value > 1024 ? `${+(+value / (+value >= 1 << 30 ? 1 << 30 : +value >= 1 << 20 ? 1 << 20 : 1024)).toFixed(1)} ${+value >= 1 << 30 ? 'GB' : +value >= 1 << 20 ? 'MB' : 'KB'}.` : /^(on|1|true|yes)$/i.test(value) ? 'On, or the number 1.' : /^(off|0|false|no)$/i.test(value) ? 'Off, or the number 0.' : plain === 'password' ? 'Password.' : 'Value.', node);
    if (/^\d+\s?[KMG]B$/i.test(value)) say('error', `Write sizes with one letter: ${code(value.replace(/\s?B$/i, '').replace(/\s/g, ''))}.`, vs, ve);
    if (plain === 'password') say('warning', 'The password is readable here. Protect the file with `chmod 600`, or use `mysql_config_editor`.', start, end);
    if (/^(mysqlx_)?bind_address$/.test(plain) && /^(\*|0\.0\.0\.0|::)$/.test(value)) say('warning', 'The server then listens at every address of the computer. Protect the port with a firewall.', start, end);
    if (plain === 'innodb_flush_log_at_trx_commit' && /^[02]$/.test(value)) say('warning', 'A crash can lose the changes of the last second.', start, end);
    if (plain === 'secure_file_priv' && /^(""|'')$/.test(value)) say('warning', 'Accounts with the right `FILE` can then read and write files in any folder.', start, end);
    if (plain === 'sort_buffer_size' && size && /G/i.test(size[2])) say('warning', 'Each connection can use this much memory.', start, end);
    if (plain === 'character_set_server' && /^utf8(mb3)?$/i.test(value)) say('warning', '`utf8` cannot save emoji and some other characters. Use `utf8mb4`.', vs, ve);
  });
  return { nodes: b.nodes, diagnostics: b.diagnostics };
}

/** Text that only MySQL knows, or almost only. */
export function looksLikeMysql(src: string): boolean {
  if (looksLikeCnf(src)) return true;
  // Only a short piece goes through the patterns, so that no text can make them slow.
  const s = src.slice(0, 3000).split('\n', 80).filter(l => !/^\s*(--(\s|$)|#)/.test(l)).join('\n').trimStart().replace(/^mysql> /, ''), begin = s.slice(0, 200);
  if (/^DELIMITER\s+\S+\s*$/im.test(s) && /\b(CREATE|BEGIN)\b/i.test(s)) return true;
  if (/^\/\*!\d{5}\s+(SET|CREATE|ALTER|DROP)\b/i.test(begin)) return true;
  if (/^SHOW\s+(GLOBAL\s+|SESSION\s+|FULL\s+|OPEN\s+)?(DATABASES|SCHEMAS|TABLES|TABLE STATUS|COLUMNS|FIELDS|INDEX(ES)?|KEYS|CREATE (TABLE|VIEW|DATABASE|PROCEDURE|FUNCTION|TRIGGER|EVENT|USER)|PROCESSLIST|VARIABLES|STATUS|GRANTS|ENGINES?|WARNINGS|ERRORS|BINARY LOGS?|MASTER STATUS|REPLICA STATUS|SLAVE STATUS|TRIGGERS|EVENTS|PLUGINS|PRIVILEGES|CHARACTER SET|COLLATION|(PROCEDURE|FUNCTION) STATUS)\b/i.test(begin)) return true;
  if (/^(GRANT|REVOKE)\s+[\w ,()]+\s+ON\s+\S+\s+(TO|FROM)\s+['"`\w]/i.test(begin) || /^(CREATE|ALTER|DROP)\s+USER\s+(IF\s+(NOT\s+)?EXISTS\s+)?['"`]?[\w.-]+['"`]?\s*@/i.test(begin) || /^(FLUSH\s+(PRIVILEGES|TABLES|LOGS|STATUS|BINARY LOGS)|SET\s+(GLOBAL|PERSIST|SESSION)\s+\w+\s*=|SET\s+(NAMES|FOREIGN_KEY_CHECKS|@@?\w)|LOAD\s+DATA\s+(LOCAL\s+)?INFILE|(OPTIMIZE|REPAIR|ANALYZE|CHECK)\s+TABLES?\s+\w|LOCK\s+TABLES\s+\w|UNLOCK\s+TABLES|START\s+(REPLICA|TRANSACTION)|STOP\s+REPLICA|CHANGE\s+REPLICATION|REPLACE\s+INTO|INSERT\s+IGNORE|RENAME\s+TABLE|(EXPLAIN|DESC|DESCRIBE)\s+(SELECT|ANALYZE|FORMAT)|DESCRIBE\s+[`\w.]+\s*;|CREATE\s+(PROCEDURE|TRIGGER|EVENT|FULLTEXT\s+INDEX|DEFINER)\s*\S|CALL\s+\w+\s*\(|USE\s+`?\w+`?\s*;)/i.test(begin)) return true;
  if (!/^\(?\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH|TRUNCATE|REPLACE|SET|USE|START|BEGIN|EXPLAIN|TABLE)\b/i.test(begin)) return false;
  return /\bAUTO_INCREMENT\b|\bENGINE\s*=\s*\w|\bON\s+DUPLICATE\s+KEY\b|\\G\s*$|\butf8mb4\b|\b(IFNULL|CURDATE|UTC_TIMESTAMP|LAST_INSERT_ID|JSON_SET|JSON_ARRAYAGG|TIMESTAMPDIFF|AGAINST|FIND_IN_SET|STR_TO_DATE)\s*\(|<=>|\bFROM mysql\.|\bGROUP_CONCAT\s*\(|\bDATE_FORMAT\s*\(|\bLIMIT\s+\d+\s*,\s*\d+|\bMODIFY\s+(COLUMN\s+)?`?\w+`?\s+[A-Z]+|\bSQL_CALC_FOUND_ROWS\b|\bINTERVAL\s+-?\d+\s+(SECOND|MINUTE|HOUR|DAY|WEEK|MONTH|QUARTER|YEAR)\b|\bUNSIGNED\b|@@\w|\bSTRAIGHT_JOIN\b/i.test(s) || /^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|TRUNCATE)\b[^`]{0,400}`[\w ]+`/i.test(s) && !/`\w+\s+\$\(/.test(s);
}
