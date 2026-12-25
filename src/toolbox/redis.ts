/** Redis: writes redis.conf and users, checks commands and settings, finds hash slots, turns CSV into commands and looks up errors. Nothing is run or sent. */
import { findError, globText, redis, sizeOf } from '../engine/redis';
import { ERRORS } from '../engine/redisdata';
import type { Diagnostic } from '../engine/types';
import { parseCsv } from './csv';

/** A word as redis-cli reads it. */
export const quoteRedis = (s: string) => /^[\w:.@/+,=-]+$/.test(s) ? s
  : `"${s.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/[\0-\x1f\x7f]/g, c => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`)}"`;

/* ---- redis.conf ---- */

export const PURPOSES = { cache: 'Cache: old keys can disappear', store: 'Database: nothing may get lost', sessions: 'Logins and sessions: keys have a lifetime' };
export interface ConfWish { purpose: keyof typeof PURPOSES; memory: string; port: string; address: string }
export function writeConf(w: ConfWish): string {
  const memory = w.memory.trim().toLowerCase(), port = Number(w.port), address = w.address.trim();
  if (!/^\d+(mb|gb)$/.test(memory) || sizeOf(memory) < 1024 ** 2) throw new Error('Memory: write a size such as 512mb or 2gb.');
  if (!/^\d+$/.test(w.port.trim()) || port < 1 || port > 65535) throw new Error('Port: a number from 1 to 65535 is needed.');
  if (address && !/^[\da-fA-F.:]+$/.test(address)) throw new Error('Address: write one address of this server, such as 10.0.0.5, or leave it empty.');
  if (/^(0\.0\.0\.0|::)$/.test(address)) throw new Error('Address: this would open Redis for every network. Write the address of the private network.');
  const out = [`port ${port}`, address ? `bind 127.0.0.1 ${address}` : 'bind 127.0.0.1 -::1', 'protected-mode yes', '# Make a password with: openssl rand -base64 32', 'requirepass <password>', '', `maxmemory ${memory}`];
  if (w.purpose === 'cache') out.push('# When the memory is full, the keys that were not used for the longest time go.', 'maxmemory-policy allkeys-lru', '', '# A cache needs no files.', 'save ""', 'appendonly no');
  else {
    out.push(w.purpose === 'store' ? '# When the memory is full, writes fail. Nothing is deleted.' : '# When the memory is full, the keys whose lifetime ends first go.', `maxmemory-policy ${w.purpose === 'store' ? 'noeviction' : 'volatile-ttl'}`, '',
      '# Every change goes into a file. After a crash, at most about one second is lost.', 'appendonly yes', 'appendfsync everysec', '', '# Snapshots, for backups.', 'save 3600 1 300 100 60 10000', 'dir /var/lib/redis');
  }
  return `${out.join('\n')}\n`;
}

/* ---- Users ---- */

export const USER_RIGHTS: Record<string, [string, string]> = {
  read: ['+@read +@connection', 'Only read'],
  write: ['+@read +@write +@connection +@transaction -@dangerous', 'Read and write'],
  app: ['+@all -@admin -@dangerous', 'Everything except managing the server'],
  all: ['+@all', 'Everything, also managing the server'],
};
export interface UserWish { name: string; keys: string; channels: string; rights: string }
export function writeUser(w: UserWish): { command: string; text: string } {
  const name = w.name.trim(), keys = w.keys.split(/\s+/).filter(Boolean), channels = w.channels.split(/\s+/).filter(Boolean), r = Object.hasOwn(USER_RIGHTS, w.rights) ? USER_RIGHTS[w.rights] : undefined;
  if (!name || /[\s"'\\\0]/.test(name)) throw new Error('User name: it is missing, or has a space or quote.');
  if (!keys.length) throw new Error('Keys: write at least one pattern, for example app:*');
  if (!r) throw new Error('Choose the rights.');
  for (const p of [...keys, ...channels]) if (/["'\\()]/.test(p)) throw new Error(`"${p}" has a sign that makes trouble in rules.`);
  if (keys.length + channels.length > 100) throw new Error('At most 100 patterns.');
  const command = `ACL SETUSER ${name} reset on ><password> ${keys.map(k => k === '*' ? 'allkeys' : `~${k}`).join(' ')} ${channels.length ? `${channels.map(k => k === '*' ? 'allchannels' : `&${k}`).join(' ')} ` : ''}${r[0]}`;
  const list = (patterns: string[], one: string) => patterns.map(k => globText(k) || `Only the ${one} \`${k}\`.`).join(' ');
  return { command, text: `**Keys:** ${list(keys, 'key')} **Channels:** ${channels.length ? list(channels, 'channel') : 'None.'}` };
}

/* ---- Check ---- */

export interface RedisHint { severity: Diagnostic['severity']; message: string; line: number }
export function checkRedis(text: string): RedisHint[] {
  if (!text.trim()) throw new Error('Paste commands or a redis.conf.');
  if (text.length > 200_000) throw new Error('The text is too long: at most 200,000 characters.');
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  const lineOf = (at: number) => { let a = 0, z = starts.length - 1; while (a < z) { const m = a + z + 1 >> 1; if (starts[m] <= at) a = m; else z = m - 1; } return a + 1; };
  return redis(text).diagnostics.map(d => ({ severity: d.severity, message: d.message, line: lineOf(d.start) })).sort((a, b) => a.line - b.line);
}

/* ---- Hash slots ---- */

/** Hash slot of a key: CRC16 (XMODEM) modulo 16384. Only the part in the first braces counts, if it is not empty. */
export function hashSlot(key: string): { slot: number; part: string } {
  const open = key.indexOf('{'), close = open < 0 ? -1 : key.indexOf('}', open + 1), part = close > open + 1 ? key.slice(open + 1, close) : key;
  let crc = 0;
  for (const byte of new TextEncoder().encode(part)) { crc ^= byte << 8; for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? crc << 1 ^ 0x1021 : crc << 1) & 0xffff; }
  return { slot: crc % 16384, part };
}
export function slotsOf(text: string): { rows: { key: string; slot: number; part: string }[]; same: boolean } {
  const keys = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (!keys.length) throw new Error('Write one key in each line.');
  if (keys.length > 500) throw new Error('At most 500 keys.');
  const rows = keys.map(key => ({ key, ...hashSlot(key) }));
  return { rows, same: rows.every(r => r.slot === rows[0].slot) };
}

/* ---- CSV ---- */

export interface CsvWish { text: string; separator: string; prefix: string; id: string; kind: 'hash' | 'json'; seconds: string }
export function csvToRedis(w: CsvWish): string {
  if (w.text.length > 200_000) throw new Error('The text is too long: at most 200,000 characters.');
  const [head, ...rows] = parseCsv(w.text.replace(/^\ufeff/, ''), w.separator).filter(r => r.length > 1 || r[0]?.trim()), names = head?.map(h => h.trim()) ?? [];
  if (!names.length || !rows.length) throw new Error('The first line needs the names of the fields. The rows come after it.');
  if (names.some(n => !n)) throw new Error('A name in the first line is empty.');
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) throw new Error(`The field ${twice} is there twice.`);
  const at = names.indexOf(w.id.trim() || names[0]);
  if (at < 0) throw new Error(`There is no field ${w.id.trim()}. Possible are ${names.join(', ')}.`);
  if (w.seconds.trim() && !/^[1-9]\d{0,9}$/.test(w.seconds.trim())) throw new Error('Lifetime: write whole seconds, or leave it empty.');
  const seen = new Set<string>(), out: string[] = [];
  rows.forEach((r, i) => {
    if (r.length !== names.length) throw new Error(`Row ${i + 2} has ${r.length} ${r.length === 1 ? 'cell' : 'cells'} instead of ${names.length}.`);
    const id = r[at].trim();
    if (!id) throw new Error(`Row ${i + 2}: the field ${names[at]} is empty.`);
    if (seen.has(id)) throw new Error(`The key ${w.prefix}${id} would come twice, in row ${i + 2} again.`);
    seen.add(id);
    const key = quoteRedis(`${w.prefix}${id}`), cells = names.map((n, k) => [n, r[k]] as const);
    // Empty cells are left out, because Redis has no empty value like NULL.
    const full = cells.filter(([, v]) => v !== '');
    out.push(w.kind === 'json' ? `JSON.SET ${key} $ ${quoteRedis(JSON.stringify(Object.fromEntries(full)))}` : `HSET ${key} ${full.map(([n, v]) => `${quoteRedis(n)} ${quoteRedis(v)}`).join(' ')}`);
    if (w.seconds.trim()) out.push(`EXPIRE ${key} ${w.seconds.trim()}`);
  });
  return out.join('\n');
}

/* ---- Errors ---- */

export function findErrors(query: string): typeof ERRORS {
  const q = query.trim().slice(0, 500);
  if (!q) return ERRORS;
  const hit = findError(q);
  if (hit) return [hit as (typeof ERRORS)[number]];
  const words = q.toLowerCase().split(/\s+/);
  return ERRORS.filter(e => words.every(x => `${e.key} ${e.title} ${e.help}`.toLowerCase().includes(x)));
}
