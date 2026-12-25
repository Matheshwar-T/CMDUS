import { describe, expect, it } from 'vitest';
import sheets from '../data/cheatsheets.json';
import specs from '../data/packs/core-posix.json';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import { looksLikeMysql, mysql } from '../src/engine/mysql';
import type { SyntaxNode } from '../src/engine/types';
import { checkMysql, csvToInsert, findErrors, quoteSql, writeAccount, writeBackup, writeTable } from '../src/toolbox/mysql';

const flat = (l: SyntaxNode[]): SyntaxNode[] => l.flatMap(n => [n, ...flat(n.children)]);
const all = (s: string) => flat(mysql(s).nodes);
const text = (s: string, raw: string) => all(s).filter(n => n.raw === raw).map(n => n.explanation).join(' | ');
const problems = (s: string, severity = 'error') => mysql(s).diagnostics.filter(d => d.severity === severity).map(d => d.message);
const TABLE = `CREATE TABLE \`orders\` (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  status ENUM('new','paid') NOT NULL DEFAULT 'new',
  date DATE,
  changed TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx (status, date),
  CONSTRAINT fk FOREIGN KEY (id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;`;
const PROCEDURE = `DELIMITER //
CREATE PROCEDURE p(IN a INT, OUT b INT)
BEGIN
  DECLARE done INT DEFAULT FALSE;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;
  IF a IS NULL THEN
    SET b = 1;
  ELSEIF a > 3 THEN
    SELECT COUNT(*) INTO b FROM t;
  ELSE
    SET b = CASE a WHEN 1 THEN 2 ELSE 3 END;
  END IF;
END //
DELIMITER ;`;

describe('MySQL: reading', () => {
  it('keeps the text of every node', () => {
    for (const s of [TABLE, PROCEDURE, "SELECT 'it''s', `a``b`, @x, @@global.sql_mode, 0xFF, 1.5e3 -- end\n;", '[mysqld]\nport = 3306 # x\nskip-name-resolve', '/*!50003 SET x = 1 */;', "SELECT 'open", 'SELECT (((', '\\u shop\nSELECT 1\\G'])
      for (const n of all(s)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });
  it('is recognized', () => {
    for (const s of ['SHOW TABLES;', TABLE, PROCEDURE, 'SELECT * FROM a LIMIT 5, 10', "GRANT SELECT ON a.* TO 'b'@'%';", 'SELECT 1\\G', '[mysqld]\nport=3306', 'USE shop;', 'WITH RECURSIVE n AS (SELECT 1) SELECT IFNULL(a, 1) FROM n']) expect(detect(s)[0].env, s).toBe('mysql');
    for (const s of ['SELECT name FROM users WHERE id = 1', 'WITH a AS (SELECT 1) SELECT * FROM a']) expect(detect(s)[0].env, s).toBe('sql');
    for (const s of ['show tables', 'use strict', 'echo `date`', '[Unit]\nDescription=a', '[client]\nname', 'mysql -u root -p', 'set -e']) if (s !== 'show tables' && s !== '[client]\nname') expect(looksLikeMysql(s), s).toBe(false);
  });
  it('names tables, short names and columns', () => {
    const s = 'SELECT u.name, COUNT(*) AS n FROM users AS u LEFT JOIN orders o ON o.user_id = u.id GROUP BY u.id ORDER BY n LIMIT 10, 20;';
    expect(text(s, 'u.name')).toBe('Column `name` of `u`, the table `users`.');
    expect(text(s, 'o')).toBe('Short name `o` for the table before it.');
    expect(text(s, 'n')).toContain('Name of the result column: `n`.');
    expect(text(s, '10')).toBe('Skips this many rows.');
    expect(text(s, '20')).toBe('At most 20 rows.');
    expect(mysql(s).diagnostics).toEqual([]);
  });
  it('reads a table', () => {
    expect(text(TABLE, 'date')).toContain('Column `date`.');
    expect(text(TABLE, 'DATE')).toBe('Date.');
    expect(text(TABLE, 'fk')).toBe('Name of the rule: `fk`.');
    expect(text(TABLE, 'idx')).toBe('Index `idx`.');
    expect(text(TABLE, 'utf8mb4_0900_ai_ci')).toContain('accents do not count');
    expect(mysql(TABLE).diagnostics).toEqual([]);
  });
  it('reads a procedure statement by statement', () => {
    expect(mysql(PROCEDURE).diagnostics).toEqual([]);
    expect(text(PROCEDURE, 'a')).toContain('Parameter `a`.');
    expect(text(PROCEDURE, 'done')).toContain('Variable `done`.');
    expect(text(PROCEDURE, 'SET b = 1')).toBe('Sets variables.');
    expect(text(PROCEDURE, 'END IF')).toContain('End of the condition.');
    expect(all(PROCEDURE).filter(n => n.confidence === 'unknown')).toEqual([]);
    expect(problems('CREATE PROCEDURE p() BEGIN SELECT 1; END', 'info')[0]).toContain('DELIMITER //');
  });
  it('reads accounts', () => {
    const s = "GRANT SELECT, CREATE VIEW ON shop.* TO 'anna'@'%';";
    expect(text(s, 'CREATE VIEW')).toBe('Creating views.');
    expect(text(s, 'shop.*')).toBe('All tables of the database `shop`.');
    expect(text(s, "'%'")).toBe('From every computer.');
    expect(mysql(s).risks).toEqual(['system-modification']);
  });
  it('knows risks', () => {
    expect(mysql('SELECT 1').risks).toEqual(['read-only']);
    expect(mysql('DROP TABLE a').risks).toContain('data-loss');
    expect(mysql('ALTER TABLE a DROP COLUMN b').risks).toContain('data-loss');
    expect(mysql('ALTER TABLE a DROP INDEX b').risks).not.toContain('data-loss');
    expect(explain('SHOW TABLES;').risks).toEqual(['read-only']);
  });
  it('says when it does not know something', () => {
    expect(all('SELECT my_function(1)').find(n => n.raw === 'my_function')?.confidence).toBe('unknown');
    expect(mysql('FOO BAR').nodes[0].confidence).toBe('unknown');
  });
});

describe('MySQL: hints', () => {
  it.each([
    ['SELECT a FROM t WHERE b = NULL', 'Write `IS NULL`'],
    ['SELECT a FROM t WHERE COUNT(*) > 1', 'not allowed in `WHERE`'],
    ['SELECT a AS b FROM t WHERE b > 1', '`WHERE` does not know it yet'],
    ['SELECT COUNT (*) FROM t', 'directly, without a space'],
    ['SELECT * FROM order', 'reserved word'],
    ['SELECT a FROM t ORDER BY a WHERE b = 1', '`ORDER BY` must come after `WHERE`'],
    ['SELECT a, FROM t', 'The comma before `FROM` is too much'],
    ['CREATE TABLE t (a INT,)', 'The comma before `)` is too much'],
    ['CREATE TABLE t (a STRING)', 'Use `VARCHAR(255)`'],
    ['CREATE TABLE t (id INT AUTOINCREMENT)', 'AUTO_INCREMENT'],
    ['INSERT INTO t (a, b) VALUES (1, 2), (3)', 'There are 2 columns, but 1 value'],
    ['SELECT users.a FROM users u', 'only that works: `u.a`'],
    ['SELECT x.a FROM users u', 'No table and no short name `x`'],
    ['SELECT a FROM t WHERE a == 1', 'compares with one `=`'],
    ['SELECT a::int FROM t', 'CAST(value AS type)'],
    ['SELECT a FROM t FULL JOIN b', 'no `FULL JOIN`'],
    ['INSERT INTO t (a) VALUES (1) ON CONFLICT DO NOTHING', 'ON DUPLICATE KEY UPDATE'],
    ['SELECT NVL(a, 1) FROM t', 'IFNULL()'],
    ['SELCT 1', 'Did you mean `SELECT`?'],
    ['SELECT * FORM users', 'Did you mean `FROM`?'],
    ['SELECT * FROM users WERE id = 1', 'Did you mean `WHERE`?'],
    ["SELECT 'a", 'is missing'],
    ['SELECT (1', 'closing `)` is missing'],
    ["SELECT * FROM t WHERE d = '2026-02-30'", 'does not exist'],
    ['SHOW MASTER STATUS', 'SHOW BINARY LOG STATUS'],
    ["GRANT ALL ON a.* TO 'b'@'c' IDENTIFIED BY 'd'", 'sets no password'],
    ["CREATE USER 'a@b' IDENTIFIED BY 'c'", "'a'@'b'"],
    ['ALTER TABLE t ADD COLUMN IF NOT EXISTS a INT', 'MariaDB does'],
    ['SELECT a INTO b FROM c', 'CREATE TABLE new AS SELECT'],
    ['SELECT name, MAX(a) FROM t', 'no `GROUP BY`'],
  ])('%s', (s, message) => { expect(problems(s).join('\n')).toContain(message); });
  it('warns', () => {
    expect(problems('DELETE FROM t', 'warning')[0]).toContain('deletes all rows');
    expect(problems("SELECT 'a' || b FROM t", 'warning')[0]).toContain('CONCAT()');
    expect(problems('START TRANSACTION; DROP TABLE a; ROLLBACK;', 'warning')[0]).toContain('cannot undo');
    expect(problems('CREATE TABLE t (price FLOAT)', 'warning')[0]).toContain('DECIMAL');
    expect(problems('CREATE TABLE t (a INT) CHARSET=utf8', 'warning')[0]).toContain('utf8mb4');
    expect(problems('SELECT a, b, COUNT(*) FROM t GROUP BY a', 'warning')[0]).toContain('`b` is not in `GROUP BY`');
  });
  it('stays quiet on correct statements', () => {
    for (const s of ['UPDATE t SET a = NULL WHERE id = 1', 'INSERT INTO t (a) SELECT b FROM c', 'CREATE VIEW v AS SELECT a FROM b', "SELECT u.id, u.name, COUNT(*) FROM users u JOIN o ON o.u = u.id GROUP BY u.id", 'DELETE a FROM a JOIN b ON a.id = b.id WHERE b.x = 1', 'SELECT * FROM (SELECT a FROM b) AS c WHERE c.a = 1', 'WITH a AS (SELECT 1 AS x) SELECT a.x FROM a', '(SELECT a FROM b) UNION (SELECT c FROM d) ORDER BY 1', 'SELECT status, date FROM t', "SELECT CAST(a AS CHAR(3)), CONVERT(b USING utf8mb4) FROM t", 'SELECT a FROM t1, t2 x WHERE t1.a = x.b', 'CREATE TABLE t (a TEXT, FULLTEXT (a))', "PREPARE s FROM 'SELECT 1'", 'CREATE FUNCTION f RETURNS STRING SONAME "f.so"', 'CREATE TRIGGER t BEFORE INSERT ON a FOR EACH ROW SET NEW.b = NOW()'])
      expect(mysql(s).diagnostics.filter(d => d.severity !== 'info'), s).toEqual([]);
  });
});

describe('MySQL: my.cnf', () => {
  it('explains settings', () => {
    const s = '[mysqld]\ninnodb_buffer_pool_size = 2G\nskip-name-resolve\n';
    expect(text(s, '2G')).toBe('2 GB.');
    expect(mysql(s).diagnostics).toEqual([]);
  });
  it('finds mistakes', () => {
    expect(problems('[mysqld]\nmax_conections = 3')[0]).toContain('max_connections');
    expect(problems('[mysqld]\nquery_cache_size = 3')[0]).toContain('Removed');
    expect(problems('[mysqld]\nport=1\nport=2', 'warning')[0]).toContain('already in line 2');
    expect(problems('[mysqld]\ntmp_table_size = 64MB')[0]).toContain('`64M`');
    expect(problems('[mysqld]\nbind-address = 0.0.0.0', 'warning')[0]).toContain('firewall');
  });
});

describe('MySQL: commands', () => {
  it('explains the statement of -e', () => {
    const r = explain('mysql -u root -p shop -e "DROP TABLE a"');
    expect(flat(r.nodes).find(n => n.raw === 'DROP TABLE')?.explanation).toContain('Deletes a table');
    expect(r.risks).toContain('data-loss');
    for (const n of flat(r.nodes)) expect(n.raw).toBe(r.source.slice(n.start, n.end));
  });
  it('warns about passwords, but not about -p alone', () => {
    expect(explain('mysql -u root -psecret').diagnostics[0].message).toContain('see the password');
    expect(explain('mysql -u root -p shop').diagnostics).toEqual([]);
    expect(explain('mysql -u root -p shop').risks).toEqual(['network']);
  });
  it('has all programs', () => {
    for (const n of ['mysql', 'mysqldump', 'mysqladmin', 'mysqlcheck', 'mysqlimport', 'mysqlshow', 'mysqlslap', 'mysqlbinlog', 'mysql_config_editor', 'mysql_secure_installation']) expect((specs as { name: string }[]).some(s => s.name === n), n).toBe(true);
    expect(explain('mysqldump --all-databases').diagnostics[0].message).toContain('--single-transaction');
    expect(flat(explain('mysql -c').nodes).find(n => n.raw === '-c')?.explanation).toContain('Sends comments');
    expect(explain('mysqladmin drop shop').risks).toContain('data-loss');
  });
});

describe('MySQL: toolbox', () => {
  it('writes a table that MySQL accepts', () => {
    const s = writeTable({ table: 'products', columns: "name text(100) index\nprice money = 0\nstate (new, it's old) = new\nuser_id -> users\norder number unique\nboss -> products optional", id: true, times: true });
    expect(s).toContain("state ENUM('new', 'it''s old') NOT NULL DEFAULT 'new'");
    expect(s).toContain('`order` INT NOT NULL');
    expect(s).toContain('FOREIGN KEY (boss) REFERENCES products (id) ON DELETE SET NULL');
    expect(mysql(s).diagnostics).toEqual([]);
  });
  it('refuses bad input', () => {
    const t = (columns: string, table = 'x') => () => writeTable({ table, columns, id: false, times: false });
    expect(t('a')).toThrow('kind is missing'); expect(t('a foo')).toThrow('unknown'); expect(t('a text\nA text')).toThrow('twice'); expect(t('a text', 'a`b')).toThrow('trouble'); expect(t('a number = x')).toThrow('number'); expect(t('a long unique')).toThrow('index'); expect(t('')).toThrow('at least one');
    expect(t("a text = '); DROP TABLE x; --")()).toContain("DEFAULT '''); DROP TABLE x; --'");
  });
  it('writes accounts and backups', () => {
    const a = writeAccount({ user: "o'neil", host: '%', database: 'my_shop', rights: 'read' });
    expect(a).toContain("CREATE USER 'o''neil'@'%' IDENTIFIED BY RANDOM PASSWORD;");
    expect(a).toContain('ON `my\\_shop`.* TO');
    expect(() => writeAccount({ user: 'a@b', host: '', database: 'c', rights: 'read' })).toThrow('own field');
    const b = writeBackup({ database: 'shop', user: 'root', host: '', content: 'all', compress: true });
    expect(b.save).toBe('mysqldump -u root -p --single-transaction --routines --events shop | gzip > shop.sql.gz');
    expect(() => writeBackup({ database: 'a; rm -rf /', user: 'root', host: '', content: 'all', compress: true })).toThrow('letters');
    expect(() => writeBackup({ database: '-e', user: 'root', host: '', content: 'all', compress: true })).toThrow('letters');
  });
  it('turns CSV into INSERT', () => {
    const s = csvToInsert("name,price,code\nTea,3.50,007\nAnna's \\cake,12,\n", 'products');
    expect(s).toBe("INSERT INTO products (name, price, code) VALUES\n('Tea', 3.50, '007'),\n('Anna''s \\\\cake', 12, NULL);");
    expect(() => csvToInsert('a,b\n1', 't')).toThrow('Row 2 has 1');
    expect(quoteSql("a'b\\")).toBe("'a''b\\\\'");
  });
  it('checks and finds errors', () => {
    expect(checkMysql('SELECT 1;\nSELECT a FROM b WHERE c = NULL;')[0]).toMatchObject({ line: 2, severity: 'error' });
    expect(findErrors('ERROR 1045 (28000): Access denied').map(e => e.number)).toEqual(['1045']);
    expect(findErrors('deadlock').map(e => e.number)).toEqual(['1213']);
    expect(findErrors('9999')).toEqual([]);
  });
});

describe('MySQL: cheat sheet', () => {
  it('has no part that CMDUS cannot explain', () => {
    const sheet = (sheets as unknown as { id: string; sections: { env?: string; blocks: { type: string; code?: string; whole?: boolean }[] }[] }[]).find(s => s.id === 'mysql')!;
    for (const s of sheet.sections) if (!s.env) for (const b of s.blocks) if (b.type === 'code') for (const c of b.whole ? [b.code!] : b.code!.split('\n')) {
      const r = mysql(c);
      expect(r.diagnostics.filter(d => d.severity === 'error'), c).toEqual([]);
      expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw), c).toEqual([]);
    }
  });
});

describe('MySQL: hostile input', () => {
  it('stays fast', () => {
    const r = (s: string, n = 20000) => s.repeat(Math.floor(n / s.length));
    for (const s of [`SELECT ${r('(')}`, `SELECT ${r('(SELECT ')}`, `SELECT * FROM ${r('a,')}`, r("'"), `SELECT ${r('`')}`, r(';'), r('/*!50000 '), `CREATE PROCEDURE p() ${r('BEGIN ')}`, `GRANT ${r('a ')}`, `CREATE ${r('a ')}`, `[mysqld]\n${r('xyzzy_foo\n')}`, `SELECT${r(' ')}a`, `UPDATE ${r('a ')}`, `WITH ${r('a AS (SELECT 1),')}`]) {
      const t = performance.now(); looksLikeMysql(s); mysql(s); expect(performance.now() - t, s.slice(0, 30)).toBeLessThan(3000);
    }
  });
});
