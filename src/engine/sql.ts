/**
 * SQL lexer + clause segmenter for common statements (ANSI core shared by
 * SQLite, PostgreSQL and MySQL). It explains structure, not query plans.
 */
import type { Diagnostic, RiskTag, SyntaxKind, SyntaxNode } from './types';

const CLAUSES: Record<string, string> = {
  SELECT: 'SELECT: chooses which columns or expressions to return.',
  FROM: 'FROM: the table(s) to read rows from.',
  WHERE: 'WHERE: keeps only rows for which the condition is true.',
  'GROUP BY': 'GROUP BY: groups rows with equal values so aggregates apply per group.',
  HAVING: 'HAVING: filters groups after aggregation.',
  'ORDER BY': 'ORDER BY: sorts the result rows.',
  LIMIT: 'LIMIT: caps the number of rows returned.',
  OFFSET: 'OFFSET: skips this many rows first.',
  JOIN: 'JOIN: combines rows from another table that match the ON condition.',
  'LEFT JOIN': 'LEFT JOIN: keeps all rows from the left table, matching right rows where possible.',
  'INNER JOIN': 'INNER JOIN: keeps only rows that match in both tables.',
  ON: 'ON: the join condition.',
  'INSERT INTO': 'INSERT INTO: adds new rows to a table.',
  VALUES: 'VALUES: the literal rows to insert.',
  UPDATE: 'UPDATE: changes existing rows in a table.',
  SET: 'SET: the columns to change and their new values.',
  'DELETE FROM': 'DELETE FROM: removes rows from a table.',
  'CREATE TABLE': 'CREATE TABLE: defines a new table.',
  'DROP TABLE': 'DROP TABLE: deletes a table and all its data.',
  'ALTER TABLE': 'ALTER TABLE: changes a table\'s structure.',
  'TRUNCATE TABLE': 'TRUNCATE TABLE: removes all rows from a table.',
  WITH: 'WITH: defines a named subquery (common table expression).',
  AS: 'AS: gives an alias name.',
  DISTINCT: 'DISTINCT: removes duplicate result rows.',
  UNION: 'UNION: combines results of two queries, removing duplicates.',
  AND: 'AND: both conditions must be true.', OR: 'OR: either condition may be true.', NOT: 'NOT: negates a condition.',
  IN: 'IN: value matches any item in a list.', LIKE: 'LIKE: pattern match (% any text, _ one character).', BETWEEN: 'BETWEEN: inclusive range test.',
  IS: 'IS: tests for NULL (IS NULL / IS NOT NULL).', NULL: 'NULL: the absence of a value.', ASC: 'ASC: ascending order.', DESC: 'DESC: descending order.',
};
const OPS: Record<string, string> = { '=': 'Equals.', '<>': 'Not equal.', '!=': 'Not equal.', '<': 'Less than.', '>': 'Greater than.', '<=': 'Less than or equal.', '>=': 'Greater than or equal.', '*': 'All columns (in SELECT) or multiplication.', ',': 'Separates list items.', ';': 'Ends the statement.', '(': 'Opens a group.', ')': 'Closes a group.', '.': 'Qualifies a column with its table.' };
const FUNCS = new Set(['COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COALESCE', 'LOWER', 'UPPER', 'LENGTH', 'NOW', 'DATE', 'CAST', 'ROUND', 'ABS', 'SUBSTR', 'SUBSTRING', 'CONCAT']);
const MULTI = ['GROUP BY', 'ORDER BY', 'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'FULL JOIN', 'CROSS JOIN', 'INSERT INTO', 'DELETE FROM', 'CREATE TABLE', 'DROP TABLE', 'ALTER TABLE', 'TRUNCATE TABLE', 'IS NOT', 'NOT NULL', 'PRIMARY KEY'];

export function explainSql(src: string): { nodes: SyntaxNode[]; diagnostics: Diagnostic[]; risks: RiskTag[]; flow: string[] } {
  const nodes: SyntaxNode[] = [];
  const diagnostics: Diagnostic[] = [];
  let n = 0;
  let clause = '';
  const push = (kind: SyntaxKind, s: number, e: number, explanation: string, confidence: SyntaxNode['confidence'] = 'verified') =>
    nodes.push({ id: `q${n++}`, kind, start: s, end: e, raw: src.slice(s, e), explanation, confidence, children: [], command: 'sql' });
  let i = 0;
  let depth = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith('--', i)) { const e = src.indexOf('\n', i); const end = e < 0 ? src.length : e; push('comment', i, end, 'SQL comment.'); i = end; continue; }
    if (c === "'" || c === '"' || c === '`') {
      let k = i + 1;
      while (k < src.length && !(src[k] === c && src[k + 1] !== c)) k += src[k] === c ? 2 : 1;
      if (k >= src.length) { diagnostics.push({ severity: 'error', message: 'Unclosed quote.', start: i, end: src.length }); k = src.length - 1; }
      push(c === "'" ? 'string' : 'identifier', i, k + 1, c === "'" ? 'String literal.' : 'Quoted identifier (table or column name).');
      i = k + 1;
      continue;
    }
    if (/\d/.test(c)) { const m = /^\d+(\.\d+)?/.exec(src.slice(i))!; push('number', i, i + m[0].length, 'Numeric literal.'); i += m[0].length; continue; }
    if (/[A-Za-z_]/.test(c)) {
      const multi = MULTI.find(k => new RegExp(`^${k.replace(' ', '\\s+')}\\b`, 'i').test(src.slice(i)));
      const m = multi ? new RegExp(`^${multi.replace(' ', '\\s+')}`, 'i').exec(src.slice(i))! : /^[A-Za-z_][\w$]*/.exec(src.slice(i))!;
      const word = m[0].toUpperCase().replace(/\s+/g, ' ');
      const end = i + m[0].length;
      if (CLAUSES[word]) {
        push(word.includes(' ') || ['SELECT', 'FROM', 'WHERE', 'UPDATE', 'SET', 'VALUES', 'WITH', 'HAVING', 'LIMIT', 'OFFSET', 'JOIN', 'ON', 'UNION'].includes(word) ? 'clause' : 'keyword', i, end, CLAUSES[word]);
        if (/^(SELECT|FROM|WHERE|SET|VALUES|ORDER BY|GROUP BY|UPDATE|INSERT INTO|DELETE FROM|ON|HAVING)$/.test(word)) clause = word;
      } else if (FUNCS.has(word) && src.slice(end).trimStart().startsWith('(')) push('identifier', i, end, `${word}(): built-in function.`);
      else {
        const role = clause === 'SELECT' ? 'Column (or expression) to return.' : clause === 'FROM' || clause === 'UPDATE' || clause === 'INSERT INTO' || clause === 'DELETE FROM' ? 'Table name.' : clause === 'WHERE' || clause === 'ON' || clause === 'HAVING' ? 'Column used in the condition.' : clause === 'SET' ? 'Column being changed.' : 'Identifier.';
        push('identifier', i, end, `'${m[0]}': ${role}`, 'structural');
      }
      i = end;
      continue;
    }
    const op = ['<>', '!=', '<=', '>=', '=', '<', '>', '*', ',', ';', '(', ')', '.', '+', '-', '/', '%'].find(o => src.startsWith(o, i))!;
    if (op) {
      if (op === '(') depth++; if (op === ')') depth--;
      push('operator', i, i + op.length, OPS[op] ?? `Operator ${op}.`);
      i += op.length;
      continue;
    }
    push('unknown', i, i + 1, 'Unrecognized character.', 'unknown');
    diagnostics.push({ severity: 'warning', message: `Unexpected character '${c}'.`, start: i, end: i + 1 });
    i++;
  }
  if (depth !== 0) diagnostics.push({ severity: 'error', message: 'Unbalanced parentheses.', start: 0, end: src.length });
  const head = src.trim().toUpperCase();
  const risks: RiskTag[] = /^(SELECT|WITH)/.test(head) ? ['read-only'] : /^(DROP|TRUNCATE)/.test(head) ? ['data-loss', 'file-modification'] : /^DELETE/.test(head) ? ['data-loss', 'file-modification'] : ['file-modification'];
  if (/^(UPDATE|DELETE)/.test(head) && !/\bWHERE\b/.test(head)) diagnostics.push({ severity: 'warning', message: 'No WHERE clause: every row in the table is affected.', start: 0, end: src.length });
  const flow = /^SELECT/.test(head) ? ['Logical order: FROM picks the table, WHERE filters rows, then SELECT returns the chosen columns.'] : [];
  diagnostics.push({ severity: 'info', message: 'SQL is explained structurally (dialect-neutral). Identifiers are not checked against a schema.', start: 0, end: 0 });
  return { nodes, diagnostics, risks, flow };
}
