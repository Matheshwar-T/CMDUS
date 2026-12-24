import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { readNetstat } from '../src/toolbox/netstat';
import sheets from '../data/cheatsheets.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
type Env = 'bash' | 'cmd' | 'powershell';
const said = (s: string, env: Env = 'bash') => explain(s, env).diagnostics.map(d => d.message).join('\n');
const unknown = (s: string, env: Env = 'bash') => flat(explain(s, env).nodes).filter(n => n.confidence === 'unknown').map(n => n.raw);

describe('netstat', () => {
  it('knows the options of each system', () => {
    for (const s of ['netstat -tulpn', 'sudo netstat --tcp --listening --numeric', 'netstat -rn', 'netstat -A inet,unix', 'netstat -ib', 'ss -tulpn']) { expect(unknown(s), s).toEqual([]); expect(said(s), s).toBe(''); }
    for (const env of ['cmd', 'powershell'] as const) for (const s of ['netstat -ano', 'netstat /ano', 'netstat -ANO', 'netstat -anop tcp', 'netstat -p ip -s', 'netstat -ano 5', 'netstat -abn']) { expect(unknown(s, env), s).toEqual([]); expect(said(s, env), s).toBe(''); }
    const o = (env: Env) => flat(explain('netstat -o', env).nodes).find(n => n.raw === '-o')!.explanation;
    expect(o('bash')).toMatch(/timers/);
    expect(o('cmd')).toMatch(/process number/);
  });

  it('finds options of another system', () => {
    for (const [s, env, m] of [
      ['netstat -tulpn', 'cmd', /for Linux/], ['netstat --all', 'powershell', /for Linux/], ['netstat -anp foo', 'cmd', /protocol must follow/], ['netstat -p ip', 'cmd', /protocol must follow/], ['netstat -ano', 'bash', /shows timers/], ['netstat -anp tcp', 'bash', /macOS and BSD/], ['netstat -r -i', 'bash', /only one of/],
    ] as const) expect(said(s, env), s).toMatch(m);
  });

  it('finds searches that also match other ports', () => {
    for (const [s, env] of [['netstat -ano | findstr :80', 'cmd'], ['netstat -ano | findstr ":80 "', 'cmd'], ['netstat -tulpn | grep :80', 'bash'], ["ss -tan | grep '443' | wc -l", 'bash']] as const) expect(said(s, env), s).toMatch(/longer numbers/);
    for (const [s, env] of [['netstat -ano | findstr /c:":80 "', 'cmd'], ["netstat -tulpn | grep ':80 '", 'bash'], ['netstat -ano | findstr LISTENING', 'cmd'], ['netstat -tulpn | grep :50051', 'bash']] as const) expect(said(s, env), s).toBe('');
  });

  it('reads the text of findstr from /c:', () => {
    const r = explain('findstr /c:"a b" log.txt', 'cmd');
    expect(r.diagnostics).toEqual([]);
    expect(r.nodes.find(n => n.raw === 'log.txt')!.role).toBe('files');
    expect(said('findstr', 'cmd')).toMatch(/missing/);
  });

  it('explains lsof', () => {
    for (const s of ['sudo lsof -nP -iTCP -sTCP:LISTEN', 'lsof -i', 'lsof -i :80', 'lsof -ti :3000', 'lsof +D /var/log', 'lsof -i -P -n', 'kill $(lsof -t -i:80)']) { expect(unknown(s), s).toEqual([]); expect(said(s), s).toBe(''); }
    expect(flat(explain('lsof -i -P', 'bash').nodes).find(n => n.raw === '-P')!.kind).toBe('option');
    expect(flat(explain('lsof +D /var/log', 'bash').nodes).find(n => n.raw === '+D')!.kind).toBe('option');
  });
});

describe('reader', () => {
  it('reads Windows, also in other languages and with -b', () => {
    const r = readNetstat('Aktive Verbindungen\r\n\r\n  Proto  Lokale Adresse  Remoteadresse  Status  PID\r\n  TCP    0.0.0.0:3306   0.0.0.0:0   ABHÖREN   5120\r\n [mysqld.exe]\r\n  TCP    [::1]:42050    [::]:0      ABHÖREN   77\r\n  TCP    10.0.0.5:5000  1.2.3.4:443 HERGESTELLT 9\r\n  UDP    0.0.0.0:5353   *:*                    2208\r\n');
    expect(r.listening.map(s => [s.proto, s.port, s.reach, s.program, s.pid])).toEqual([['TCP', '3306', 'network', 'mysqld.exe', '5120'], ['UDP', '5353', 'network', '', '2208'], ['TCP', '42050', 'computer', '', '77']]);
    expect(r.open).toMatchObject([{ remote: '1.2.3.4', remotePort: '443', pid: '9' }]);
    expect(r.notes.join()).toMatch(/port 3306 \(MySQL/);
  });
  it('reads Linux', () => {
    const r = readNetstat('Proto Recv-Q Send-Q Local Address Foreign Address State PID/Program name\ntcp   0  0 0.0.0.0:22   0.0.0.0:*  LISTEN  812/sshd: /usr/sbin\ntcp6  0  0 :::80  :::*  LISTEN  0  1234  9/nginx\nudp   0  0 127.0.0.53:53  0.0.0.0:*   601/systemd-resolve\ntcp   0  0 10.0.0.2:22  10.0.0.9:50111  ESTABLISHED 900/sshd  keepalive (71.02/0/0)\ntcp   1  0 10.0.0.2:4000  10.0.0.9:80  CLOSE_WAIT  -');
    expect(r.listening.map(s => [s.port, s.reach, s.program, s.pid])).toEqual([['22', 'network', 'sshd: /usr/sbin', '812'], ['53', 'computer', 'systemd-resolve', '601'], ['80', 'network', 'nginx', '9']]);
    expect(r.open.map(s => [s.state, s.program])).toEqual([['ESTABLISHED', 'sshd'], ['CLOSE_WAIT', '']]);
  });
  it('reads macOS and ss', () => {
    const m = readNetstat('tcp4  0  0  127.0.0.1.631   *.*   LISTEN\ntcp6  0  0  fe80::1%lo0.88  *.*  LISTEN\ntcp4  0  0  10.0.0.2.50000  1.1.1.1.443  FIN_WAIT_2\nudp4  0  0  *.5353  *.*');
    expect(m.listening.map(s => [s.address, s.port, s.reach])).toEqual([['fe80::1%lo0', '88', 'address'], ['127.0.0.1', '631', 'computer'], ['*', '5353', 'network']]);
    expect(m.open[0]).toMatchObject({ remote: '1.1.1.1', remotePort: '443', state: 'FIN_WAIT_2' });
    const s = readNetstat('Netid State Recv-Q Send-Q Local Address:Port Peer Address:Port Process\ntcp LISTEN 0 128 [::]:22 [::]:* users:(("sshd",pid=812,fd=3))\nudp UNCONN 0 0 0.0.0.0:68 0.0.0.0:*\ntcp TIME-WAIT 0 0 10.0.0.2:22 10.0.0.9:1');
    expect(s.listening.map(x => [x.port, x.program, x.pid])).toEqual([['22', 'sshd', '812'], ['68', '', '']]);
    expect(s.states).toMatchObject([{ name: 'TIME_WAIT', count: 1 }]);
    expect(readNetstat('LISTEN 0 128 *:80 *:*').listening[0]).toMatchObject({ proto: 'TCP', port: '80' });
  });
  it('gives notes, refuses other text, and stays fast', () => {
    expect(readNetstat('tcp 0 0 1.1.1.1:5 2.2.2.2:80 CLOSE_WAIT 1/a\n'.repeat(30)).notes.join()).toMatch(/forgets to close/);
    expect(readNetstat('TCP pc:http web:https ESTABLISHED 1').notes.join()).toMatch(/names/);
    for (const t of ['', 'hello world', 'tcp']) expect(() => readNetstat(t), t).toThrow();
    const t = performance.now();
    for (const x of ['tcp 0 0 ' + ':'.repeat(900000), 'tcp 0 0 1:1 2:2 A users:(("'.repeat(30000), 'tcp ' + ' '.repeat(900000), 'tcp 0 0 1:1 2:2 LISTEN 1/a off (0\n'.repeat(25000), '['.repeat(900000)]) try { readNetstat(x); } catch { /* Not readable is fine. */ }
    expect(performance.now() - t).toBeLessThan(4000);
  }, 20000);
});

it('has a cheat sheet without warnings', () => {
  let n = 0;
  for (const s of sheets.find(x => x.id === 'netstat')!.sections as { env?: Env; blocks: { code?: string }[] }[]) for (const b of s.blocks) for (const c of b.code?.split('\n') ?? []) { expect(said(c, s.env).replace(/This is the form of macOS.*/, ''), c).toBe(''); n++; }
  expect(n).toBeGreaterThan(35);
});
