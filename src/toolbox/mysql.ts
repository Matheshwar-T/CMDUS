/** MySQL: writes tables, accounts, backups and INSERT statements, checks statements and looks up errors. Nothing is run or sent. */
import { mysql } from '../engine/mysql';
import { ERRORS, RESERVED } from '../engine/mysqldata';
import type { Diagnostic } from '../engine/types';
import { parseCsv } from './csv';

const name = (s: string, what: string) => {
  const v = s.trim();
  if (!v) throw new Error(`${what}: the name is missing.`);
  if (v.length > 64) throw new Error(`${what}: a name can have at most 64 characters.`);
  if (/[`\\\0-\x1f]/.test(v) || /[./]/.test(v)) throw new Error(`${what}: "${v}" has a sign that makes trouble in names.`);
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(v) && !RESERVED.has(v.toUpperCase()) ? v : `\`${v}\``;
};
/** Text in single quotes, safe for the default `sql_mode`. */
export const quoteSql = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/\0/g, '\\0').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\x1a/g, '\\Z')}'`;

/* ---- CREATE TABLE ---- */

export const COLUMN_KINDS: Record<string, [string, string]> = {
  text: ['VARCHAR(255)', 'short text'], long: ['TEXT', 'long text'], number: ['INT', 'whole number'], big: ['BIGINT', 'large whole number'], money: ['DECIMAL(10,2)', 'exact number with 2 decimal places'], decimal: ['DOUBLE', 'number that need not be exact'],
  yes: ['BOOLEAN', 'yes or no'], date: ['DATE', 'date'], time: ['TIME', 'time of day'], datetime: ['DATETIME', 'date and time'], json: ['JSON', 'JSON'], uuid: ['BINARY(16)', 'UUID, for `UUID_TO_BIN()`'], file: ['LONGBLOB', 'file'],
};

export interface TableWish { table: string; columns: string; id: boolean; times: boolean }
/** Each line: name, kind, then `optional`, `unique`, `index` or `= value`. `name -> table` is a foreign key. */
export function writeTable(w: TableWish): string {
  const table = name(w.table, 'Table'), cols: string[] = [], keys: string[] = [], links: string[] = [], seen = new Set<string>();
  const base = w.table.trim();
  const once = (n: string) => { if (seen.has(n.toLowerCase())) throw new Error(`The column ${n} is there twice.`); seen.add(n.toLowerCase()); };
  if (w.id) { once('id'); cols.push('id INT UNSIGNED NOT NULL AUTO_INCREMENT'); }
  const lines = w.columns.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length > 500) throw new Error('At most 500 columns.');
  for (const line of lines) {
    const link = /^(\S+)\s*->\s*([^\s.]+)(?:\.(\S+))?(\s+optional)?$/.exec(line);
    if (link) {
      const raw = link[1].replace(/`/g, ''), col = name(raw, 'Column'); once(raw);
      cols.push(`${col} INT UNSIGNED ${link[4] ? 'NULL' : 'NOT NULL'}`); keys.push(`KEY ${name(`idx_${raw}`.slice(0, 64), 'Index')} (${col})`);
      links.push(`CONSTRAINT ${name(`fk_${base}_${raw}`.slice(0, 64), 'Rule')} FOREIGN KEY (${col}) REFERENCES ${name(link[2], 'Table')} (${name(link[3] ?? 'id', 'Column')}) ON DELETE ${link[4] ? 'SET NULL' : 'RESTRICT'}`); continue;
    }
    const eq = line.indexOf('='), before = (eq < 0 ? line : line.slice(0, eq)).trim(), value = eq < 0 ? undefined : line.slice(eq + 1).trim();
    const choice = /^(\S+)\s+\(([^()]*)\)\s*(.*)$/.exec(before), parts = choice ? [choice[1], 'choice', ...choice[3].split(/\s+/).filter(Boolean)] : before.split(/\s+/);
    const raw = parts[0].replace(/`/g, ''), col = name(raw, 'Column'), kind = (parts[1] ?? '').toLowerCase(), size = /^(text|number|money)\((\d+)(?:,(\d+))?\)$/.exec(kind); once(raw);
    if (!kind) throw new Error(`Column ${raw}: the kind is missing, for example "${raw} text".`);
    let type = choice ? `ENUM(${choice[2].split(',').map(x => quoteSql(x.trim())).join(', ')})` : Object.hasOwn(COLUMN_KINDS, kind) ? COLUMN_KINDS[kind][0] : '';
    if (choice && !choice[2].trim()) throw new Error(`Column ${raw}: the choices are missing.`);
    if (size) {
      const n = +size[2], d = +(size[3] ?? 2);
      if (size[1] === 'text') { if (n < 1 || n > 16383) throw new Error(`Column ${raw}: a text can have 1 to 16383 characters. For more, use "long".`); type = `VARCHAR(${n})`; }
      else if (size[1] === 'money') { if (n < 1 || n > 65 || d > 30 || d > n) throw new Error(`Column ${raw}: money can have 1 to 65 digits, at most 30 of them after the point.`); type = `DECIMAL(${n},${d})`; }
      else throw new Error(`Column ${raw}: a number needs no size. For large numbers, use "big".`);
    }
    if (!type) throw new Error(`Column ${raw}: the kind "${parts[1]}" is unknown. Possible are ${Object.keys(COLUMN_KINDS).join(', ')} and (a, b, c).`);
    let nullable = false, unique = false, index = false;
    for (const p of parts.slice(2)) { const q = p.toLowerCase(); if (q === 'optional') nullable = true; else if (q === 'unique') unique = true; else if (q === 'index') index = true; else throw new Error(`Column ${raw}: "${p}" is unknown. Possible are optional, unique, index and = value.`); }
    if ((unique || index) && /^(TEXT|JSON|LONGBLOB)$/.test(type)) throw new Error(`Column ${raw}: MySQL cannot index the whole of a ${type} column.`);
    let preset = '';
    if (value !== undefined && value !== '') {
      if (/^(TEXT|JSON|LONGBLOB)$/.test(type)) throw new Error(`Column ${raw}: a ${type} column cannot have a simple default value.`);
      if (/^now$/i.test(value) && type === 'DATETIME') preset = ' DEFAULT CURRENT_TIMESTAMP';
      else if (type === 'BOOLEAN') { if (!/^(yes|no|true|false|0|1)$/i.test(value)) throw new Error(`Column ${raw}: the default must be yes or no.`); preset = ` DEFAULT ${/^(yes|true|1)$/i.test(value) ? 'TRUE' : 'FALSE'}`; }
      else if (/^(INT|BIGINT|DOUBLE|DECIMAL)/.test(type)) { if (!/^-?\d+(\.\d+)?$/.test(value) || /INT/.test(type) && value.includes('.')) throw new Error(`Column ${raw}: "${value}" is no fitting number.`); preset = ` DEFAULT ${value}`; }
      else if (choice && !choice[2].split(',').some(x => x.trim() === value)) throw new Error(`Column ${raw}: "${value}" is not one of the choices.`);
      else preset = ` DEFAULT ${quoteSql(value)}`;
    }
    cols.push(`${col} ${type} ${nullable ? 'NULL' : 'NOT NULL'}${preset}`);
    if (unique) keys.push(`UNIQUE KEY ${name(`uq_${raw}`.slice(0, 64), 'Index')} (${col})`); else if (index) keys.push(`KEY ${name(`idx_${raw}`.slice(0, 64), 'Index')} (${col})`);
  }
  if (w.times) { once('created_at'); once('updated_at'); cols.push('created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP', 'updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'); }
  if (!cols.length) throw new Error('Write at least one column.');
  return `CREATE TABLE ${table} (\n  ${[...cols, ...(w.id ? ['PRIMARY KEY (id)'] : []), ...keys, ...links].join(',\n  ')}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;`;
}

/* ---- Accounts ---- */

export const RIGHTS: Record<string, [string, string]> = {
  read: ['SELECT, SHOW VIEW', 'Only read'], write: ['SELECT, INSERT, UPDATE, DELETE, EXECUTE', 'Read and write, for a program'],
  owner: ['SELECT, INSERT, UPDATE, DELETE, EXECUTE, CREATE, ALTER, DROP, INDEX, REFERENCES, CREATE VIEW, SHOW VIEW, TRIGGER, CREATE ROUTINE, ALTER ROUTINE, EVENT, CREATE TEMPORARY TABLES, LOCK TABLES', 'Also change tables'],
  backup: ['SELECT, SHOW VIEW, TRIGGER, EVENT, LOCK TABLES', 'Backup with mysqldump'],
};
export function writeAccount(w: { user: string; host: string; database: string; rights: string }): string {
  const user = w.user.trim(), host = w.host.trim() || 'localhost';
  if (!user) throw new Error('The user name is missing.');
  if (user.length > 32) throw new Error('A user name can have at most 32 characters.');
  if (user.includes('@')) throw new Error('Write only the name here. The computer has its own field.');
  if (/[\s'"\\]/.test(host) || host.length > 255) throw new Error('This is no computer. Examples: localhost, 192.168.1.%, %.');
  if (!Object.hasOwn(RIGHTS, w.rights)) throw new Error('Unknown rights.');
  const account = `${quoteSql(user)}@${quoteSql(host)}`, raw = w.database.trim(); name(raw, 'Database');
  // In GRANT, `_` and `%` in the name of a database stand for any character.
  const db = `\`${raw.replace(/[_%]/g, '\\$&')}\``;
  return `CREATE USER ${account} IDENTIFIED BY RANDOM PASSWORD;\nGRANT ${RIGHTS[w.rights][0]} ON ${db}.* TO ${account};${w.rights === 'backup' ? `\nGRANT PROCESS, SHOW_ROUTINE ON *.* TO ${account};` : ''}\nSHOW GRANTS FOR ${account};`;
}

/* ---- Backup ---- */

export interface BackupWish { database: string; user: string; host: string; content: 'all' | 'structure' | 'rows'; compress: boolean }
/** Commands for bash. */
export function writeBackup(w: BackupWish): { save: string; restore: string } {
  const plain = (v: string, what: string) => { const s = v.trim(); if (!/^[\w][\w.$-]*$/.test(s)) throw new Error(`${what}: use only letters, digits, and the signs _ . $ -`); return s.includes('$') ? `'${s}'` : s; };
  const db = plain(w.database, 'Database'), user = plain(w.user, 'User'), at = w.host.trim() ? ` -h ${plain(w.host, 'Computer')}` : '', file = `${db.replace(/'/g, '').replace(/\$/g, '_')}.sql`;
  const what = w.content === 'structure' ? ' --no-data --routines --events' : w.content === 'rows' ? ' --single-transaction --no-create-info --skip-triggers' : ' --single-transaction --routines --events';
  const login = `${at} -u ${user} -p`;
  return w.compress
    ? { save: `mysqldump${login}${what} ${db} | gzip > ${file}.gz`, restore: `mysql${login} -e 'CREATE DATABASE IF NOT EXISTS \`${db.replace(/'/g, '')}\`'\ngzip -dc ${file}.gz | mysql${login} ${db}` }
    : { save: `mysqldump${login}${what} --result-file=${file} ${db}`, restore: `mysql${login} -e 'CREATE DATABASE IF NOT EXISTS \`${db.replace(/'/g, '')}\`'\nmysql${login} ${db} < ${file}` };
}

/* ---- CSV to INSERT ---- */

export function csvToInsert(text: string, table: string, separator = ','): string {
  const rows = parseCsv(text, separator);
  if (rows.length < 2) throw new Error('Needs a line with the names of the columns, and at least one more line.');
  if (rows.length > 20001) throw new Error('At most 20,000 rows. For more, use LOAD DATA or mysqlimport.');
  const head = rows[0].map(h => name(h, 'Column')), into = name(table, 'Table');
  rows.slice(1).forEach((r, i) => { if (r.length !== head.length) throw new Error(`Row ${i + 2} has ${r.length} values, but there are ${head.length} columns.`); });
  // Only a column with nothing but clean numbers stays without quotes, so that 007 keeps its zeros.
  const numeric = head.map((_, c) => rows.slice(1).every(r => r[c] === '' || /^-?(0|[1-9]\d{0,17})(\.\d{1,20})?$/.test(r[c])));
  const lines = rows.slice(1).map(r => `(${r.map((v, c) => (v === '' ? 'NULL' : numeric[c] ? v : quoteSql(v))).join(', ')})`), out: string[] = [];
  for (let i = 0; i < lines.length; i += 500) out.push(`INSERT INTO ${into} (${head.join(', ')}) VALUES\n${lines.slice(i, i + 500).join(',\n')};`);
  return out.join('\n');
}

/* ---- Check and errors ---- */

export interface MysqlProblem { line: number; severity: Diagnostic['severity']; message: string }
export function checkMysql(text: string): MysqlProblem[] {
  if (text.length > 100000) throw new Error('At most 100,000 characters.');
  if (!text.trim()) throw new Error('Paste a statement or a my.cnf first.');
  const order = { error: 0, warning: 1, info: 2 };
  return mysql(text).diagnostics.map(d => ({ line: text.slice(0, d.start).split('\n').length, severity: d.severity, message: d.message })).sort((a, b) => order[a.severity] - order[b.severity] || a.line - b.line);
}

export interface MysqlError { number: string; title: string; help: string }
/** Finds errors by number, by a whole message, or by words. */
export function findErrors(query: string): MysqlError[] {
  const q = query.slice(0, 2000).trim(), all = [...ERRORS].map(([number, v]) => { const i = v.indexOf('|'); return { number, title: v.slice(0, i), help: v.slice(i + 1) }; });
  if (!q) return all;
  const number = /(?:ERROR|errno|code)?[\s:#(]*\b([12]\d{3})\b/i.exec(q)?.[1];
  if (number) return all.filter(e => e.number === number);
  const words = q.toLowerCase().split(/\s+/).slice(0, 12);
  return all.filter(e => words.every(w => `${e.title} ${e.help}`.toLowerCase().includes(w)));
}
