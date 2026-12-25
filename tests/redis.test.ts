import { describe, expect, it } from 'vitest';
import sheets from '../data/cheatsheets.json';
import specs from '../data/packs/core-posix.json';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import { globFits, looksLikeRedis, redis } from '../src/engine/redis';
import { COMMANDS, SETTINGS } from '../src/engine/redisdata';
import type { SyntaxNode } from '../src/engine/types';
import { checkRedis, csvToRedis, findErrors, hashSlot, PURPOSES, quoteRedis, slotsOf, USER_RIGHTS, writeConf, writeUser } from '../src/toolbox/redis';

const flat = (l: SyntaxNode[]): SyntaxNode[] => l.flatMap(n => [n, ...flat(n.children)]);
const all = (s: string) => flat(redis(s).nodes);
const text = (s: string, raw: string) => all(s).filter(n => n.raw === raw).map(n => n.explanation).join(' | ');
const problems = (s: string, severity = 'error') => redis(s).diagnostics.filter(d => d.severity === severity).map(d => d.message);
const shell = (s: string) => { const r = explain(s, 'bash'); return { nodes: flat(r.nodes), messages: r.diagnostics.map(d => d.message).join(' | '), risks: r.risks }; };

describe('Redis: reading', () => {
  it('keeps the text of every node', () => {
    for (const s of ['SET a "x y" EX 60 NX', "EVAL \"return redis.call('GET', KEYS[1])\" 1 a", '127.0.0.1:6379> GET a\n"1"\n', 'port 6379 # x\nsave 900 1', 'SET a "open', 'ACL SETUSER a on >b ~c* +@read', 'FT.SEARCH i "@a:[1 2]" LIMIT 0 5'])
      for (const n of all(s)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });
  it('is recognized', () => {
    for (const s of ['SET user:1 "Ada" EX 60', 'HGETALL user:1', 'ZADD board 10 ada', 'XADD s * a 1', '127.0.0.1:6379> GET a', 'maxmemory 100mb\nmaxmemory-policy allkeys-lru', 'JSON.GET a $.b']) expect(detect(s)[0].env, s).toBe('redis');
    for (const s of ['set -e', 'mget *.txt', 'wait 1', 'SET a = 1;', 'type ls', 'redis-cli GET a', 'sort file', 'echo hi']) expect(looksLikeRedis(s), s).toBe(false);
  });
  it('names keys, values and times', () => {
    const s = 'SET session:1 "x" EX 3600 NX';
    expect(text(s, 'session:1')).toBe('Key of the value.');
    expect(text(s, '3600')).toBe('Time in seconds. 1 hour.');
    expect(redis(s).diagnostics).toEqual([]);
    expect(text('LRANGE l 0 -1', '-1')).toContain('the last');
  });
  it('reads settings', () => {
    expect(text('maxmemory 256mb\nport 6379', '256mb')).toBe('256 MB.');
    expect(problems('port 6379\nmaxmemory-policy allkeys-lur')[0]).toContain('Did you mean `allkeys-lru`?');
    expect(problems('port 6379\nmaxmemroy 1gb').join()).toContain('maxmemroy');
  });
  it('does not invent', () => {
    expect(all('FOOBAR a b').every(n => n.confidence === 'unknown')).toBe(true);
    expect(COMMANDS.size).toBe(618);
    expect(SETTINGS.size).toBe(227);
  });
});

describe('Redis: hints', () => {
  it('finds errors', () => {
    expect(problems('SETT a b')[0]).toContain('Did you mean `SET`?');
    expect(problems('GET')[0]).toContain('Form: `GET key`');
    expect(problems('ZRANGE b 0 9 LIMIT 0 5')[0]).toContain('`BYSCORE` or `BYLEX`');
    expect(problems('LPUSH a 1\nSADD a 2')[0]).toContain('WRONGTYPE');
  });
  it('warns about surprises', () => {
    expect(problems('FLUSHALL', 'warning')[0]).toContain('all keys of all databases');
    expect(problems('KEYS *', 'warning')[0]).toContain('SCAN');
    expect(problems('SETNX a 1\nEXPIRE a 30', 'warning')[0]).toContain('NX EX 30');
    expect(redis('FLUSHALL').risks).toContain('data-loss');
  });
  it('is fast with strange input', () => {
    const t = performance.now();
    for (const s of ['SET a b\n', '"', "'a ", 'user a (\n', 'maxmemory 1\n', 'EVAL "a\n', '[a ']) { const long = s.repeat(20000 / s.length); redis(long); looksLikeRedis(long); }
    expect(globFits('*a'.repeat(2000), 'b'.repeat(2000))).toBe(false);
    expect(performance.now() - t).toBeLessThan(6000);
  });
});

describe('Redis: in the shell', () => {
  it('explains the command behind redis-cli', () => {
    const r = shell('redis-cli -n 2 SET user:1 "Ada" EX 60');
    expect(r.nodes.find(n => n.raw === 'EX')?.explanation).toContain('Lifetime');
    expect(r.nodes.find(n => n.raw === '2')?.explanation).toContain('-n');
    expect(r.risks).toContain('file-modification');
    expect(r.messages).toBe('');
    expect(shell('redis-cli SETT a').messages).toContain('Did you mean `SET`?');
    expect(shell('redis-cli "SET a b"').messages).toContain('one command');
    expect(shell('redis-cli --scan | xargs redis-cli DEL').messages).toBe('');
  });
  it('warns about passwords and the shell', () => {
    expect(shell('redis-cli -a x PING').messages).toContain('REDISCLI_AUTH');
    expect(shell('redis-cli -u redis://a:b@host PING').risks).toContain('privacy');
    expect(shell('redis-cli KEYS a*').messages).toContain("`'a*'`");
    expect(shell('redis-cli --askpass < a.txt').messages).toContain('standard input');
  });
  it('knows clusters and scripts', () => {
    expect(shell('redis-cli --cluster create a:1 b:1 c:1 --cluster-replicas 1').messages).toContain('6 servers');
    expect(shell('redis-cli --cluster chek a:1').messages).toContain('Did you mean `check`?');
    expect(shell('redis-cli --eval a.lua k , v').nodes.at(-1)?.explanation).toContain('ARGV[1]');
    expect(shell('redis-cli --eval a.lua k, v').messages).toContain('space on both sides');
  });
  it('explains settings of redis-server', () => {
    const r = shell('redis-server --port 6380 --save "" --appendonly no');
    expect(r.nodes.find(n => n.raw === '--port')?.explanation).toContain('Port');
    expect(r.messages).toBe('');
    expect(shell('redis-server --prot 1').messages).toContain('no setting `prot`');
    expect(shell('redis-server --protected-mode no').messages).toContain('Without a password');
  });
  it('has specs whose examples are clean', () => {
    const mine = (specs as { name: string; examples: { command: string }[] }[]).filter(s => s.name.startsWith('redis-'));
    expect(mine).toHaveLength(6);
    for (const s of mine) for (const e of s.examples) { const r = explain(e.command, 'bash'); expect(r.diagnostics.filter(d => d.severity === 'error'), e.command).toEqual([]); expect(flat(r.nodes).filter(n => n.confidence === 'unknown'), e.command).toEqual([]); }
  });
});

describe('Redis: toolbox', () => {
  it('writes settings and users without errors', () => {
    for (const purpose of Object.keys(PURPOSES) as (keyof typeof PURPOSES)[]) { const c = writeConf({ purpose, memory: '1gb', port: '6379', address: '10.0.0.5' }); expect(checkRedis(c).filter(p => p.severity !== 'info')).toEqual([]); expect(detect(c)[0].env).toBe('redis'); }
    for (const rights of Object.keys(USER_RIGHTS)) expect(checkRedis(writeUser({ name: 'a', keys: 'a:* b', channels: 'n:*', rights }).command).filter(p => p.severity === 'error')).toEqual([]);
    expect(() => writeConf({ purpose: 'cache', memory: '1gb', port: '6379', address: '0.0.0.0' })).toThrow('every network');
    expect(() => writeConf({ purpose: 'cache', memory: '1gb\nx', port: '6379', address: '' })).toThrow('Memory');
    expect(() => writeUser({ name: 'a b', keys: '*', channels: '', rights: 'all' })).toThrow('User name');
  });
  it('computes hash slots', () => {
    // 0x31C3 is the known check value of this CRC16 for 123456789.
    expect(hashSlot('123456789').slot).toBe(0x31c3);
    expect(hashSlot('foo').slot).toBe(12182);
    expect(hashSlot('foo{}{bar}').part).toBe('foo{}{bar}');
    expect(hashSlot('foo{{bar}}zap').part).toBe('{bar');
    expect(slotsOf('{a}:1\n{a}:2').same).toBe(true);
    expect(slotsOf('a:1\na:2').same).toBe(false);
  });
  it('turns CSV into commands', () => {
    const w = { text: 'id,name\n1,"A ""b"" \\\nc"\n2,\n', separator: ',', prefix: 'u:', id: '', kind: 'hash' as const, seconds: '60' };
    expect(csvToRedis(w)).toBe('HSET u:1 id 1 name "A \\"b\\" \\\\\\nc"\nEXPIRE u:1 60\nHSET u:2 id 2\nEXPIRE u:2 60');
    expect(checkRedis(csvToRedis({ ...w, kind: 'json' }))).toEqual([]);
    expect(() => csvToRedis({ ...w, text: 'id,name\n1,a\n1,b' })).toThrow('twice');
    expect(quoteRedis('a\0"')).toBe('"a\\x00\\""');
  });
  it('looks up errors', () => {
    expect(findErrors('(error) MOVED 3999 127.0.0.1:6381').map(e => e.key)).toEqual(['MOVED']);
    expect(findErrors('zzz')).toEqual([]);
  });
});

it('Redis: the cheat sheet has no errors', () => {
  const sheet = (sheets as unknown as { id: string; sections: { env?: string; blocks: { type: string; code?: string; whole?: boolean }[] }[] }[]).find(s => s.id === 'redis')!;
  for (const s of sheet.sections) for (const b of s.blocks) if (b.type === 'code') for (const c of b.whole ? [b.code!] : b.code!.split('\n')) expect(explain(c, (s.env ?? 'redis') as 'redis').diagnostics.filter(d => d.severity === 'error').map(d => d.message), c).toEqual([]);
});
