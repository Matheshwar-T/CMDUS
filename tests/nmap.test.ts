import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import { partText, readPorts, readScripts, readTarget, readTime, timeText } from '../src/engine/nmap';
import type { SyntaxNode } from '../src/engine/types';
import { buildNmap, careText, compareScans, readNmap, TASKS, type Wish } from '../src/toolbox/nmap';
import sheets from '../data/cheatsheets.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
type Env = 'bash' | 'cmd' | 'powershell';
const said = (s: string, env: Env = 'bash') => explain(s, env).diagnostics.map(d => d.message).join('\n');
const errors = (s: string, env: Env = 'bash') => explain(s, env).diagnostics.filter(d => d.severity !== 'info').map(d => d.message);
const nodes = (s: string, env: Env = 'bash') => flat(explain(s, env).nodes);
const text = (s: string, raw: string, env: Env = 'bash') => nodes(s, env).filter(n => n.raw === raw).pop()?.explanation ?? '';

describe('nmap values', () => {
  it('reads ports', () => {
    const say = (s: string, p = false) => { const r = readPorts(s, p); return r.error ?? r.parts.map(x => partText(x)).join(' '); };
    expect(say('22')).toBe('Port 22: SSH.');
    expect(say('-')).toBe('All ports, from 1 to 65535.');
    expect(say('0-')).toBe('All ports, from 0 to 65535.');
    expect(say('60000-')).toBe('Ports from 60000 to 65535.');
    expect(say('-100')).toBe('Ports from 1 to 100.');
    expect(say('U:53,T:80,S:9')).toBe('UDP port 53: DNS. TCP port 80: HTTP. SCTP port 9.');
    expect(say('http*,ssh')).toMatch(/name like `http\*`.*service `ssh`/);
    expect(say('[1-1024]')).toMatch(/1 to 1024.*Nmap has a name/);
    expect(say('1,6,17', true)).toMatch(/ICMP.*TCP.*UDP/);
    for (const [s, m, p] of [['70000', /65535/], ['100-20', /`20-100`/], ['X:1', /not a kind/], ['1;2', /not a port/], ['', /No port/], ['[1,[2]]', /inside/], ['1]', /never opened/], ['300', /255/, true], ['1-2-3', /not a port/]] as const) expect(say(s, p), s).toMatch(m);
  });

  it('reads targets', () => {
    for (const [s, n] of [['10.0.0.1', 1], ['10.0.0.0/24', 256], ['10.0.0.77/30', 4], ['10.0.0.1-20', 20], ['10.0.0-3.1-254', 1016], ['192.168.3-5,7.1', 4], ['10.0.0.*', 256], ['0-.0.0.1', 256], ['scanme.nmap.org', 1], ['example.com/16', 65536], ['::1', 1], ['2001:db8::/120', 256]] as const) expect(readTarget(s), s).toMatchObject({ count: n });
    expect(readTarget('10.0.0.1').error).toBeUndefined();
    expect(readTarget('10.0.0.77/30').text).toBe('Network with 4 addresses, from 10.0.0.76 to 10.0.0.79.');
    expect(readTarget('fe80::1%eth0').kind).toBe('ipv6');
    for (const [s, m] of [['https://example.com/a', /`example\.com`/], ['example.com:80', /-p 80/], ['10.0.0.256', /too large/], ['10.0.0', /four numbers/], ['10.0.0.0/33', /0 to 32/], ['10.0.0.0/255.255.255.0', /not as a mask/], ['example.com/path', /path/], ['a.com,b.com', /spaces/], ['10.0.0.9-1', /backwards/], ['10.0.0.1,', /not a number/]] as const) expect(readTarget(s).error, s).toMatch(m);
  });

  it('reads times and scripts', () => {
    expect([readTime('900'), readTime('900s'), readTime('15m'), readTime('900000ms')]).toEqual([900, 900, 900, 900]);
    expect(readTime('5x')).toBeUndefined();
    expect([timeText('1m'), timeText('100ms')]).toEqual(['1 minute', '100 milliseconds']);
    expect(readScripts('default,safe').risky).toEqual([]);
    expect(readScripts('vuln,ssh-brute,dos').risky).toEqual(['ssh-brute', 'dos']);
    expect(readScripts('default and not intrusive').risky).toEqual([]);
    expect(readScripts('all').risky).toEqual(['all']);
    expect(readScripts('own-script').unknown).toBe('own-script');
  });
});

describe('nmap commands', () => {
  it('explains correct commands without complaints', () => {
    for (const s of ['nmap host', 'sudo nmap -sS -sV -O -p- 10.0.0.1', 'sudo nmap -sSUV -p T:22,U:53 10.0.0.1', 'nmap -sn 10.0.0.0/24', 'nmap -sCV -T4 --open -oA scan host', 'nmap -p80,443 -Pn host', 'nmap -6 ::1', 'nmap -iL hosts.txt', 'nmap --script vuln host', 'nmap --script=http-title -p http* host', 'nmap -v -vv -v3 -d2 host', 'nmap --resume a.nmap', 'nmap --iflist', 'nmap -V', 'nmap -T aggressive host', 'nmap -Taggressive host', 'nmap --timing 4 host', 'nmap -script safe -top-ports 10 host', 'nmap --oN a.txt host', 'nmap -n -sL 10.0.0.1-9', 'sudo nmap -PS22,80 -PE -PU53 -sn 10.0.0.1', 'nmap -p "$P" "$H"']) {
      expect(nodes(s).filter(n => n.confidence === 'unknown').map(n => n.raw), s).toEqual([]);
      expect(errors(s), s).toEqual([]);
    }
    for (const env of ['cmd', 'powershell'] as const) for (const s of ['nmap -p 22,80 host', 'nmap -sSV -T4 host', 'nmap -A host']) { expect(nodes(s, env).filter(n => n.confidence === 'unknown'), s).toEqual([]); expect(said(s, env), s).toBe(''); }
  });

  it('explains the parts of a value', () => {
    expect(text('nmap -sSV host', 'V')).toMatch(/version/);
    expect(text('nmap -p22,443 host', '443')).toMatch(/HTTPS/);
    expect(text("nmap '-PS22,80' host", '80', 'powershell')).toMatch(/HTTP/);
    expect(text('nmap -T4 host', '4')).toMatch(/aggressive/);
    expect(text('nmap 10.0.0.0/24', '10.0.0.0/24')).toMatch(/256 addresses/);
    expect(text('nmap --host-timeout 5m host', '5m')).toBe('Time: 5 minutes.');
    for (const s of ["nmap -p '22,80' --script 'default and safe' -sUV host", 'nmap -p22,80-90 -oNx a 10.0.0.1', 'nmap -sB host', "nmap '-PS22' x"]) for (const n of nodes(s)) expect(n.raw, s).toBe(s.slice(n.start, n.end));
  });

  it('finds what Nmap refuses', () => {
    for (const [s, m] of [
      ['nmap -sS -sT host', /Only one kind/], ['nmap -sSX host', /Only one kind/], ['nmap -sn -p 80 host', /scans no ports/], ['nmap -sn -sU host', /does not work together/], ['nmap -sn -O host', /needs a scan of ports/], ['nmap -sO -sU host', /-sO/],
      ['nmap -F -p 80 host', /do not go together/], ['nmap -p 80 -p 90 host', /only once/], ['nmap -p 80, 443 host', /space after the comma/], ['nmap -p 70000 host', /65535/], ['nmap -PST:80 host', /not allowed here/], ['nmap -T6 host', /0 to 5/],
      ['nmap ::1', /need `-6`/], ['nmap -6 10.0.0.1', /no IPv4/], ['nmap -4 -6 ::1', /do not go together/], ['nmap -oA x -oN y host', /already saves/], ['nmap -oN -sV host', /file name/], ['nmap -oNx host', /space after/], ['nmap -sB host', /not a scan/],
      ['nmap --max-rtt-timeout 100 host', /100ms/], ['nmap --host-timeout 5x host', /A time is/], ['nmap --mtu 9 host', /multiple of 8/], ['nmap --top-ports 0 host', /1 to 65535/], ['nmap --min-rate 9 --max-rate 5 host', /larger/], ['nmap --resume a.nmap host', /nothing else/],
      ['nmap https://example.com', /web address/], ['nmap \u2013sV host', /long dash/], ['nmap --defeat-icmp-ratelimit host', /-sU/], ['nmap -sV', /target is missing/],
    ] as const) expect(errors(s).join('\n'), s).toMatch(m);
    expect(errors('nmap -p22,80 host', 'powershell').join()).toMatch(/PowerShell stops at the comma/);
    expect(errors('nmap -PS22,80 host', 'powershell').join()).toMatch(/'-PS22,80'/);
  });

  it('finds what does something else than expected', () => {
    for (const [s, m] of [
      ['nmap -p U:53 host', /needs `-sU`/], ['nmap -sU -p T:80 host', /needs a TCP scan/], ['nmap -sU -p- host', /many hours/], ['nmap -sC --script vuln host', /no effect/], ['nmap --script vuln safe', /read as a computer/], ['nmap --script dos host', /crash a service/],
      ['nmap --script http-* host', /quotes/], ['nmap -iR 10', /other people/], ['nmap 10.0.0.0/8', /16,777,216/], ['nmap -Pn 10.0.0.0/16', /65,536/], ['nmap -T5 host', /miss open ports/], ['nmap -O host', /root rights/], ['nmap -A host', /leaves out/], ['nmap --proxies http://p:1 host', /show your address/], ['nmap -sT -g 53 host', /does not work with/],
    ] as const) expect(said(s), s).toMatch(m);
    expect(said('sudo nmap -A host')).toBe('');
    expect(said('cd /tmp && sudo nmap -O host')).toBe('');
    expect(said('sudo true; nmap -O host')).toMatch(/root rights/);
  });

  it('knows nping and ndiff', () => {
    for (const s of ['nping --tcp -p 80 --flags syn -c 3 host', 'nping --icmp --delay 500ms -v4 host', 'ndiff -v a.xml b.xml']) expect(nodes(s).filter(n => n.confidence === 'unknown').map(n => n.raw), s).toEqual([]);
  });

  it('stays fast on long input', () => {
    const t = performance.now();
    for (const s of [`nmap -p ${'1,'.repeat(20000)}`, `nmap ${'1-'.repeat(20000)}`, `nmap --script "${'(not '.repeat(10000)}"`, `nmap ${'a '.repeat(5000)}`, `nmap -s${'S'.repeat(5000)} x`]) explain(s, 'bash');
    expect(performance.now() - t).toBeLessThan(4000);
  });
});

const wish = (x: Partial<Wish>): Wish => ({ task: 'common', targets: '10.0.0.1', ports: '', exclude: '', skip: false, noNames: false, open: false, fast: false, save: '', ...x });
const NORMAL = `Starting Nmap 7.95 ( https://nmap.org ) at 2026-12-25 10:00 CET
Nmap scan report for nas.home (192.168.1.20)
Host is up, received arp-response (0.0021s latency).
Not shown: 996 closed tcp ports (reset), 1 filtered tcp port (no-response)
PORT     STATE SERVICE  REASON         VERSION
22/tcp   open  ssh      syn-ack ttl 64 OpenSSH 9.6 (protocol 2.0)
| ssh-hostkey:
|_  256 aa:bb (ED25519)
443/tcp  open  ssl/http syn-ack ttl 64 nginx 1.26.1
3306/tcp open  mysql    syn-ack ttl 64 MySQL 8.4.2
MAC Address: 00:11:32:AA:BB:CC (Synology Incorporated)

Nmap scan report for 192.168.1.30
Host is up (0.01s latency).
All 1000 scanned ports on 192.168.1.30 are in ignored states.
Not shown: 1000 filtered tcp ports (no-response)

Nmap done: 256 IP addresses (2 hosts up) scanned in 9.01 seconds`;

describe('nmap toolbox', () => {
  it('writes commands that CMDUS itself accepts', () => {
    for (const task of Object.keys(TASKS) as Wish['task'][]) for (const shell of ['bash', 'cmd', 'powershell'] as const) for (const x of [{}, { targets: '10.0.0.0/24 10.0.1.*', exclude: '10.0.0.1, 10.0.0.2', ports: '53,80-90', skip: true, noNames: true, open: true, fast: true, save: 'my scan' }]) {
      const { command } = buildNmap(wish({ task, ports: '80', ...x }), shell);
      expect(errors(command, shell), command).toEqual([]);
      expect(nodes(command, shell).filter(n => n.confidence === 'unknown'), command).toEqual([]);
    }
    expect(buildNmap(wish({ task: 'udp' }), 'bash').command).toBe('sudo nmap -sU --top-ports 20 10.0.0.1');
    expect(buildNmap(wish({ targets: '10.0.0.*', save: "it's" }), 'bash').command).toBe(`nmap -oA 'it'\\''s' '10.0.0.*'`);
  });

  it('refuses input that is no target, port or file name', () => {
    for (const x of [{ targets: '' }, { targets: 'a;rm' }, { targets: '$(id)' }, { targets: '-oN' }, { targets: 'https://a.b' }, { ports: '80;id' }, { ports: '`id`' }, { ports: 'a$(id)' }, { save: '-x' }, { save: 'a"b' }, { exclude: '|x' }, { targets: '::1 10.0.0.1' }]) expect(() => buildNmap(wish(x), 'bash'), JSON.stringify(x)).toThrow();
  });

  it('reads normal output', () => {
    const r = readNmap(NORMAL);
    expect(r.format).toBe('normal');
    expect(r.hosts).toHaveLength(2);
    expect(r.hosts[0]).toMatchObject({ address: '192.168.1.20', name: 'nas.home', up: true, mac: '00:11:32:AA:BB:CC (Synology Incorporated)' });
    expect(r.hosts[0].ports[0]).toEqual({ proto: 'tcp', port: '22', state: 'open', service: 'ssh', reason: 'syn-ack', version: 'OpenSSH 9.6 (protocol 2.0)' });
    expect(r.hosts[0].hidden).toHaveLength(2);
    expect(careText(r.hosts[0].ports[2])).toMatch(/database/);
    expect(r.notes.join()).toMatch(/firewall/);
  });

  it('reads grepable output and XML', () => {
    const g = readNmap('# Nmap 7.95 scan\nHost: 10.0.0.1 (a.b)\tStatus: Up\nHost: 10.0.0.1 (a.b)\tPorts: 22/open/tcp//ssh//OpenSSH 9.6 (protocol 2.0)/, 80/closed/tcp//http///\tIgnored State: filtered (998)\tOS: Linux 5.X');
    expect(g.hosts).toHaveLength(1);
    expect(g.hosts[0]).toMatchObject({ os: 'Linux 5.X', hidden: ['998 filtered'], ports: [{ port: '22', version: 'OpenSSH 9.6 (protocol 2.0)' }, { port: '80', state: 'closed' }] });
    const x = readNmap('<?xml version="1.0"?><nmaprun scanner="nmap"><host starttime="1"><status state="up" reason="arp"/><address addr="10.0.0.1" addrtype="ipv4"/><address addr="AA:BB" addrtype="mac" vendor="A &amp; B"/><hostnames><hostname name="a.b" type="PTR"/></hostnames><ports><extraports state="closed" count="998"/><port protocol="tcp" portid="443"><state state="open" reason="syn-ack"/><service name="http" product="nginx" version="1.26" tunnel="ssl"/><script id="t" output="&lt;b&gt;"/></port></ports><os><osmatch name="Linux" accuracy="95"/></os></host><runstats></runstats></nmaprun>');
    expect(x.hosts[0]).toMatchObject({ address: '10.0.0.1', name: 'a.b', mac: 'AA:BB (A & B)', os: 'Linux (95%)', hidden: ['998 closed'], ports: [{ port: '443', state: 'open', service: 'ssl/http', version: 'nginx 1.26', reason: 'syn-ack' }] });
    for (const s of ['', 'hello', 'Nmap done: 1 IP address (0 hosts up) scanned in 3 seconds']) expect(() => readNmap(s)).toThrow();
  });

  it('compares two scans', () => {
    const a = readNmap('Nmap scan report for 10.0.0.1\n22/tcp open ssh\n80/tcp open http\nNmap scan report for 10.0.0.2\n22/tcp open ssh'), b = readNmap('Nmap scan report for 10.0.0.1\n22/tcp open ssh\n8080/tcp open http-proxy\n443/tcp closed https');
    expect(compareScans(a, a)).toEqual([]);
    expect(compareScans(a, b).map(c => `${c.kind} ${c.host} ${c.port}`).sort()).toEqual(['gone 10.0.0.1 80/tcp', 'gone 10.0.0.2 ', 'gone 10.0.0.2 22/tcp', 'new 10.0.0.1 8080/tcp']);
  });

  it('reads hostile text quickly', () => {
    const t = performance.now();
    for (const s of ['<host' + ' a="b"'.repeat(50000), '<host '.repeat(50000), 'Nmap scan report for ' + '('.repeat(200000), 'Host: a (' + 'b'.repeat(200000), `Nmap scan report for a\nNot shown: ${'1 port, '.repeat(20000)}`]) { try { readNmap(s); } catch { /* only the time counts */ } }
    expect(performance.now() - t).toBeLessThan(3000);
  });
});

it('has a cheat sheet without mistakes', () => {
  const s = sheets.find(x => x.id === 'nmap')!;
  for (const sec of s.sections) for (const b of sec.blocks) if (b.type === 'code' && 'code' in b) for (const l of (b.code as string).split('\n')) expect(errors(l, (('env' in sec && sec.env) || 'bash') as Env), l).toEqual([]);
});
