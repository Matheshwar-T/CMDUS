import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import { redact } from '../src/engine/secrets';
import { readConfig, readForward, readTarget, splitLine } from '../src/engine/ssh';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { TUNNELS, fingerprint, readKeys, tunnel, type Tunnel } from '../src/toolbox/ssh';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const said = (s: string, env: Environment = 'bash') => explain(s, env).diagnostics.map(d => d.message).join('\n');
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).filter(n => n.raw === raw).map(n => n.explanation).join(' | ');
const hints = (s: string, side: 'client' | 'server' = 'client') => readConfig(s, side).lines.flatMap(l => l.hints.map(h => `${l.line} ${h.severity} ${h.text}`)).join('\n');

describe('ssh commands', () => {
  it('explains forwardings from the right point of view', () => {
    expect(text('ssh -NL 8080:localhost:80 u@h', '8080:localhost:80')).toBe('Port `8080` on your computer leads to `localhost:80`, as seen from the server. `localhost` is the server itself here.');
    expect(text('ssh -R 9000:localhost:3000 h', '9000:localhost:3000')).toMatch(/^Port `9000` on the server leads to `localhost:3000`, as seen from your computer/);
    expect(text('ssh -D 1080 h', '1080')).toMatch(/SOCKS proxy/);
    expect(text('ssh -R 1080 h', '1080')).toMatch(/SOCKS proxy.*go out from your computer/);
  });

  it('explains settings, servers and the remote command', () => {
    expect(text('ssh -o ServerAliveInterval=60 h', 'ServerAliveInterval')).toMatch(/sign of life/);
    expect(text('ssh -o ProxyCommand="ssh -W %h:%p j" h', '-W')).toMatch(/Connect input and output/);
    expect(text('ssh u@h', 'u')).toMatch(/User name on the server/);
    expect(text("ssh h 'ls -l | wc -l'", '-l')).toMatch(/Long format.*newline/);
    expect(text('ssh h -p 22 ls -l', '-l')).toMatch(/Long format/);
    expect(text('scp h:/var/log .', '/var/log')).toMatch(/Path on the server/);
    expect(text('sshfs h: m -o reconnect,ServerAliveInterval=5', 'reconnect')).toMatch(/Connects again/);
    expect(flat(explain('ssh h "ls -l"', 'cmd').nodes).find(n => n.raw === '-l')?.explanation).toMatch(/Long format/);
  });

  it('finds mistakes', () => {
    for (const [c, m] of [
      ['ssh -L 8080:h h', /port:host:hostport/], ['ssh -D x h', /needs a port/], ['ssh -L 0.0.0.0:8080:h:80 h', /Every computer/], ['ssh -p 70000 h', /65535/], ['ssh -P 22 h', /small `-p`/], ['ssh u@h:22', /-p 22/], ['ssh u@h:/tmp', /scp/], ['ssh -f h', /needs a command/],
      ['ssh h cd /tmp && ls', /on your computer/], ['ssh h sudo reboot', /`-t`/], ['ssh h "echo $HOME"', /single quotes/], ['ssh -O foo h', /`check`/], ['ssh -c 3des-cbc h', /weak/], ['ssh -o Foo=1 h', /not a setting/], ['ssh -o BatchMode=maybe h', /`yes` or `no`/], ['ssh -o StrictHostKeyChecking=no h', /accept-new/],
      ['while read h; do ssh $h uptime; done < f', /ssh -n/], ['scp -p 22 a h:', /capital `-P`/], ['scp a h', /own computer/], ['scp a h:22/x', /-P 22/], ['sshfs h m', /colon/], ['autossh h', /-M 0/], ['ssh-agent', /eval/], ['ssh-keyscan h >> ~/.ssh/known_hosts', /fingerprint/],
      ['ssh-keygen -t dsa', /DSA/], ['ssh-keygen -t rsa -b 1024', /short/], ['ssh-keygen -t ecdsa -b 300', /256, 384 or 521/], ['ssh-keygen -N secret1', /history/], ['ssh-keygen -N ""', /Without a passphrase/], ['sshpass -p hunter2 ssh h', /list of processes/],
    ] as const) expect(said(c), c).toMatch(m);
    expect(said('ssh-agent', 'powershell')).toMatch(/Start-Service/);
    expect(said('scp C:\\a D:\\b', 'cmd')).toMatch(/own computer/);
  });

  it('says nothing about correct commands', () => {
    for (const c of ['ssh h', 'ssh -V', 'ssh -Q cipher', 'ssh ssh://u@h:22', 'ssh fe80::1', 'ssh -J a@b:2,c h', "ssh h 'cd /tmp && ls'", 'ssh -t h sudo reboot', 'ssh -fN -L 8080:h:80 h', 'ssh -L "$P:h:1" h', 'while read h; do ssh -n $h uptime; done < f', 'scp a h:', 'scp -P 22 h:a .', 'scp "$A" "$B"', 'eval "$(ssh-agent -s)"', 'autossh -M 0 h', 'ssh-keygen -t ed25519', 'sshpass -e ssh h'])
      expect(said(c), c).toBe('');
    expect(said('scp C:\\a.txt u@h:', 'cmd')).toBe('');
  });

  it('detects passwords', () => {
    expect(redact('sshpass -p hunter2 ssh h')).not.toContain('hunter2');
    expect(redact('sshpass -phunter2 ssh h')).not.toContain('hunter2');
    expect(redact('ssh-keygen -t ed25519 -N geheim1 -f k')).not.toContain('geheim1');
    expect(redact('ssh-keygen -N "" -f k')).toBe('ssh-keygen -N "" -f k');
  });
});

describe('forwardings and servers', () => {
  // Checked against `ssh -G` of OpenSSH 10.5.
  it('accepts and refuses the same as ssh', () => {
    for (const [k, v] of [['L', '80:h:80'], ['L', '[::1]:80:h:1'], ['L', '/a/b:/c/d'], ['L', '80:/a'], ['L', '/a:h:80'], ['L', '80:h:https'], ['L', ':80:h:80'], ['R', '0:h:1'], ['R', '80'], ['R', '*:80'], ['D', '1080'], ['D', '[::1]:1080'], ['D', '/a/b']] as const) expect(readForward(v, k), `${k} ${v}`).toBeDefined();
    for (const [k, v] of [['L', '80'], ['L', '80:h'], ['L', '0:h:1'], ['L', '80:h:0'], ['L', '80::80'], ['L', '1:2:3:4:5'], ['L', '65536:h:1'], ['L', ''], ['D', 'a:b:1'], ['D', '0'], ['D', '']] as const) expect(readForward(v, k), `${k} ${v}`).toBeUndefined();
  });

  it('splits servers and paths', () => {
    expect(readTarget('u@h:a b', true)).toMatchObject({ user: { raw: 'u' }, host: { raw: 'h' }, path: { raw: 'a b' } });
    expect(readTarget('scp://u@[::1]:22/x', true)).toMatchObject({ user: { raw: 'u' }, host: { raw: '[::1]' }, port: { raw: '22' }, path: { raw: '/x' } });
    expect(readTarget('./a:b', true)).toBeUndefined();
    expect(readTarget('a.txt', true)).toBeUndefined();
  });
});

describe('configuration', () => {
  it('reads lines like OpenSSH', () => {
    const args = (s: string) => splitLine(s).args.map(a => a.value);
    expect(args('Port = 22 # x')).toEqual(['22']);
    expect(args('SetEnv A="b c" D=e')).toEqual(['A=b c', 'D=e']);
    expect(splitLine('User "a').open).toBe(true);
    expect(splitLine('  # x').name).toBeUndefined();
  });

  it('finds errors that stop ssh', () => {
    for (const [c, m] of [
      ['Prot 22', /Bad configuration option.*`Port`/], ['Port 22 23', /only one value/], ['Port', /needs a value/], ['BatchMode maybe', /`yes` or `no`/], ['ConnectTimeout 1x', /time/], ['LogLevel LOUD', /log level/], ['LocalForward 80', /target/], ['RequestTTY always', /Possible/], ['User "a', /not closed/],
      ['PermitRootLogin no', /server/], ['Match foo x', /not a condition/], ['Match host', /needs a value/], ['Match all host a', /alone/], ['UseKeychain yes', /IgnoreUnknown/], ['=5', /name of a setting/], ['RekeyLimit 5', /1G/], ['SendEnv A=1', /SetEnv/],
    ] as const) expect(hints(c), c).toMatch(m);
    for (const c of ['Host web *.org !x\n  HostName 10.0.0.1\n  User=me\n  Port "2222"', 'Match host a user b\nUser x', 'Match canonical all', 'IgnoreUnknown Use*\nUseKeychain yes', 'LocalForward 8080 localhost:80', 'ConnectTimeout none', 'ServerAliveInterval 1h30m', 'KexAlgorithms +curve25519-sha256', 'AddKeysToAgent confirm 5m', 'IdentityFile ~/.ssh/a\nIdentityFile ~/.ssh/b'])
      expect(hints(c), c).toBe('');
  });

  it('knows that the first value wins', () => {
    expect(hints('Host *\n User a\nHost web\n User b')).toMatch(/^4 warning No effect: line 2.*end of the file/);
    expect(hints('Host web\n User b\nHost *\n User a')).toBe('');
    expect(hints('Host a\n User b\nHost c\n User a')).toBe('');
    expect(hints('Host a\n User b\n User c')).toMatch(/^3 warning No effect/);
    expect(hints('Port 22\nPort 23\nMaxSessions 1\nMatch User a\nMaxSessions 2', 'server')).toBe('');
  });

  it('warns about unsafe servers', () => {
    expect(hints('PermitRootLogin yes', 'server')).toMatch(/guess/);
    expect(hints('PermitEmptyPasswords yes', 'server')).toMatch(/open to everybody/);
    expect(hints('Match User a\nPort 23', 'server')).toMatch(/2 error.*not allowed after `Match`/);
    expect(hints('Port true', 'server')).toMatch(/65535/);
    expect(hints('PrintMotd true', 'server')).toMatch(/`yes` or `no`/);
    const notes = (s: string) => readConfig(s, 'server').notes.map(n => n.text).join('\n');
    expect(notes('PasswordAuthentication no\nUsePAM yes')).toMatch(/KbdInteractiveAuthentication no/);
    expect(notes('PasswordAuthentication no\nUsePAM yes\nKbdInteractiveAuthentication no')).not.toMatch(/still work/);
  });

  it('refuses private keys and stays fast', () => {
    const key = `-----BEGIN OPENSSH ${'PRIVATE'} KEY-----\nabc`;
    expect(() => readConfig(key, 'client')).toThrow(/private key/);
    expect(() => readKeys(key)).toThrow(/private key/);
    const from = performance.now();
    readConfig(`IgnoreUnknown ${'*a'.repeat(200)}b\n${'a'.repeat(5000)} 1\nCiphers ${'*a'.repeat(300)}\nHost ${'a '.repeat(20000)}`, 'client');
    for (const s of ['a:'.repeat(5000), '\\'.repeat(20000), '['.repeat(20000), '@'.repeat(20000)]) { readForward(s, 'L'); readTarget(s, true); explain(`ssh -L ${s} -o ${s} ${s}`, 'bash'); explain(`scp ${s} ${s}`, 'bash'); }
    readConfig(`RekeyLimit ${'1'.repeat(30000)}x\nPermitRemoteOpen ${'a:1 '.repeat(10000)}/\nConnectTimeout ${'1s'.repeat(20000)}x\nRekeyLimit 1G ${'1'.repeat(3000)}x`, 'client');
    expect(performance.now() - from).toBeLessThan(4000);
  });
});

describe('toolbox', () => {
  const base: Tunnel = { kind: 'L', port: '8080', host: 'localhost', hostPort: '80', server: 'u@h.org', sshPort: '', jump: '', all: false, background: false };
  it('writes tunnels that CMDUS accepts', () => {
    expect(tunnel(base).command).toBe('ssh -N -o ExitOnForwardFailure=yes -L 8080:localhost:80 u@h.org');
    for (const kind of Object.keys(TUNNELS) as Tunnel['kind'][]) for (const more of [{}, { host: '::1', jump: 'a@b:22,c', sshPort: '2222', background: true }]) {
      const r = tunnel({ ...base, kind, ...more });
      expect(said(r.command), r.command).toBe('');
      expect(hints(r.config), r.config).toBe('');
    }
    expect(tunnel({ ...base, all: true }).command).toContain("'*:8080:localhost:80'");
  });

  it('refuses anything that could change the command', () => {
    for (const bad of [{ server: 'h; rm -rf /' }, { server: '-oProxyCommand=x' }, { server: '$(x)' }, { host: 'a b' }, { host: 'http://x' }, { port: '0' }, { port: '1;2' }, { hostPort: '99999' }, { jump: "a' b" }, { jump: '-x' }, { sshPort: 'x' }, { server: 'a\nb' }]) expect(() => tunnel({ ...base, ...bad }), JSON.stringify(bad)).toThrow();
  });

  it('reads public keys', async () => {
    const pub = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAABAgMEBQYHCAkKCwwNDg8QERITFBUWFxgZGhscHR4f';
    const [a, b, c] = readKeys(`${pub} my key\n# x\nfrom="10.0.0.1",command="echo \\"ssh-rsa a\\"" ${pub}\nexample.org,10.0.0.1 ${pub}`);
    expect(a).toMatchObject({ line: 1, kind: 'Ed25519', bits: 256, comment: 'my key', notes: [] });
    expect(b.notes[0]).toMatch(/Limits/);
    expect(c.notes[0]).toMatch(/For the server/);
    expect(await fingerprint(a.blob)).toMatch(/^SHA256:[\w+/]{43}$/);
    expect(() => readKeys(pub.slice(0, 50))).toThrow(/damaged/);
    expect(() => readKeys(pub.replace('ssh-ed25519 ', 'ssh-rsa '))).toThrow(/does not fit/);
    expect(() => readKeys('hello')).toThrow(/no public key/);
  });
});
