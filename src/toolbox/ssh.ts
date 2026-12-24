import { readForward } from '../engine/ssh';
export { readConfig } from '../engine/ssh';

export const TUNNELS = { L: 'Use a service behind the server on my computer (-L)', R: 'Show a service of my computer on the server (-R)', D: 'Send my browser through the server, SOCKS proxy (-D)' };
export interface Tunnel { kind: 'L' | 'R' | 'D'; port: string; host: string; hostPort: string; server: string; sshPort: string; jump: string; all: boolean; background: boolean }

const NAME = /^[\w.-]+$/, code = (s: string) => `\`${s}\``;

/** Writes the ssh command for a tunnel and the same as a block for ~/.ssh/config. */
export function tunnel(t: Tunnel): { command: string; config: string; text: string; notes: string[] } {
  const port = (s: string, what: string) => { const n = s.trim(); if (!/^\d+$/.test(n) || +n < 1 || +n > 65535) throw new Error(`${what} must be a number from 1 to 65535.`); return String(+n); };
  const login = (s: string, what: string) => {
    const m = /^(?:([\w.-]+)@)?([\w.-]+|\[[\da-f:.]+\]|[\da-f:]*:[\da-f:]*:[\da-f:.]*)$/i.exec(s.trim());
    if (!m || /^-/.test(m[1] ?? m[2])) throw new Error(`${what} must be a name or an address, such as user@example.org.`);
    return { user: m[1], host: m[2].replace(/^\[|\]$/g, '') };
  };
  const open = port(t.port, 'The port to open'), server = login(t.server, 'The server'), ssh = t.sshPort.trim() ? port(t.sshPort, 'The port of SSH') : '';
  let host = t.host.trim();
  if (t.kind !== 'D') {
    if (/^\[?[\da-f]*:[\da-f:.]+\]?$/i.test(host)) host = `[${host.replace(/^\[|\]$/g, '')}]`;
    else if (!NAME.test(host)) throw new Error('The target must be a name or an address, without http:// and without a port.');
  }
  const jump = t.jump.trim();
  if (jump && !jump.split(',').every(j => /^(?:[\w.-]+@)?(?:[\w.]|\w[\w.-]*|\[[\da-f:.]+\])(?::\d+)?$/i.test(j))) throw new Error('The jump host must look like user@host or user@host:port.');
  const listen = `${t.all ? '*:' : ''}${open}`, target = t.kind === 'D' ? '' : `${host}:${port(t.hostPort, 'The target port')}`, spec = target ? `${listen}:${target}` : listen;
  const quoted = /[*[\]]/.test(spec) ? `'${spec}'` : spec;
  const command = ['ssh', t.background ? '-fN' : '-N', '-o ExitOnForwardFailure=yes', ...(ssh ? [`-p ${ssh}`] : []), ...(jump ? [`-J ${/[[\]]/.test(jump) ? `'${jump}'` : jump}`] : []), `-${t.kind} ${quoted}`, `${server.user ? `${server.user}@` : ''}${server.host}`].join(' ');
  const setting = { L: 'LocalForward', R: 'RemoteForward', D: 'DynamicForward' }[t.kind];
  const config = ['Host tunnel', `  HostName ${server.host}`, ...(server.user ? [`  User ${server.user}`] : []), ...(ssh ? [`  Port ${ssh}`] : []), ...(jump ? [`  ProxyJump ${jump}`] : []), `  ${setting} ${listen}${target ? ` ${target}` : ''}`, '  ExitOnForwardFailure yes', '  ServerAliveInterval 60', '  SessionType none'].join('\n');
  const notes = [t.kind === 'L' ? `While it runs, open ${code(`localhost:${open}`)} on your computer.` : t.kind === 'D' ? `Then set ${code(`localhost:${open}`)} as SOCKS5 proxy in the browser, with DNS over the proxy.` : `On the server, the service is at ${code(`localhost:${open}`)}.`,
    `With the block in the file, ${code('ssh tunnel')} does the same. ${code('SessionType')} needs OpenSSH 8.7 or newer.`];
  if (t.background) notes.push(`To end it, find it with ${code('pgrep -af "ssh -fN"')} and stop it with ${code('kill')}.`); else notes.push('Ctrl+C ends the tunnel.');
  if (t.all) notes.push(t.kind === 'R' ? `The server must allow this with ${code('GatewayPorts clientspecified')} or ${code('yes')}. Then everybody who reaches the server can use your service.` : 'Everybody who can reach your computer can use this port. Leave it off if you do not need it.');
  if (+open < 1024) notes.push(`Ports below 1024 normally need root on Linux${t.kind === 'R' ? ', here on the server' : ''}.`);
  return { command, config, text: readForward(spec, t.kind)!.text, notes };
}

export interface PublicKey { line: number; kind: string; bits?: number; comment: string; notes: string[]; cert: boolean; blob: Uint8Array }

const KINDS: [RegExp, string][] = [[/^ssh-ed25519/, 'Ed25519'], [/^ssh-rsa/, 'RSA'], [/^ssh-dss/, 'DSA'], [/^ecdsa-sha2-nistp(\d+)/, 'ECDSA'], [/^sk-ssh-ed25519/, 'Ed25519 on a security key'], [/^sk-ecdsa/, 'ECDSA on a security key'], [/^ssh-mldsa44-ed25519/, 'ML-DSA with Ed25519']];
const TYPE = /^(?:ssh|ecdsa|sk)-[\w@.-]+$/;

/** Reads lines of .pub files, authorized_keys and known_hosts. */
export function readKeys(src: string): PublicKey[] {
  if (/-----BEGIN [A-Z ]*PRIVATE KEY/.test(src)) throw new Error('This is a private key. Do not paste it anywhere. If it was shown to others, make a new one.');
  if (src.length > 500_000) throw new Error('The text is too long.');
  const out: PublicKey[] = [];
  src.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#') || out.length >= 200) return;
    // Options in front may contain spaces in quotes.
    const words = [...line.matchAll(/(?:"(?:\\.|[^"\\])*"|[^\s"])+/g)].map(m => m[0]), at = words.findIndex(w => TYPE.test(w) && !w.includes('='));
    if (at < 0 || !words[at + 1]) throw new Error(`Line ${i + 1} has no public key.`);
    let blob: Uint8Array;
    try { blob = Uint8Array.from(atob(words[at + 1]), c => c.charCodeAt(0)); } catch { throw new Error(`Line ${i + 1}: the key is damaged or cut off.`); }
    const parts: Uint8Array[] = [];
    for (let p = 0; p < blob.length;) {
      const n = p + 4 <= blob.length ? new DataView(blob.buffer).getUint32(p) : Infinity;
      if (p + 4 + n > blob.length) throw new Error(`Line ${i + 1}: the key is damaged or cut off.`);
      parts.push(blob.subarray(p + 4, p + 4 + n)); p += 4 + n;
      // A certificate also has fields without a length.
      if (parts.length > 30 || /-cert-/.test(words[at])) break;
    }
    const type = String.fromCharCode(...(parts[0] ?? []).slice(0, 100)), notes: string[] = [];
    if (type !== words[at]) throw new Error(`Line ${i + 1}: the name ${words[at].slice(0, 40)} does not fit the key.`);
    const cert = /-cert-v\d\d@/.test(type), kind = KINDS.find(([r]) => r.test(type))?.[1] ?? type;
    let bits: number | undefined;
    if (!cert && type === 'ssh-rsa' && parts[2]) { const n = parts[2], from = n.findIndex(b => b !== 0); bits = from < 0 ? 0 : (n.length - from - 1) * 8 + (32 - Math.clz32(n[from])); }
    else if (/^ecdsa/.test(type)) bits = +/nistp(\d+)/.exec(type)![1];
    else if (type === 'ssh-ed25519') bits = 256;
    if (cert) notes.push(`Certificate. ${code('ssh-keygen -L -f file')} shows what is in it.`);
    if (kind === 'DSA') notes.push('Too old: current versions of OpenSSH refuse it. Make a new key with `ssh-keygen -t ed25519`.');
    if (type === 'ssh-rsa' && bits !== undefined) { if (bits < 2048) notes.push('Too short. Make a new key with `ssh-keygen -t ed25519`.'); else if (bits < 3072) notes.push('Still accepted, but new RSA keys should have 3072 bits or more.'); }
    const front = words.slice(0, at).join(' ');
    if (front.startsWith('@')) notes.push(front.startsWith('@revoked') ? 'Marked as revoked: ssh refuses it.' : 'Key of a certificate authority for these servers.');
    else if (/^\|1\|/.test(front)) notes.push('Line of `known_hosts` with a hidden name.');
    else if (front) notes.push(/=|^(?:restrict|no-|cert-authority|agent-|port-|pty|x11-|user-rc)/i.test(front) ? `Limits or options: ${code(front.replace(/`/g, "'").slice(0, 300))}.` : `For the server ${code(front.replace(/`/g, "'").slice(0, 200))}.`);
    out.push({ line: i + 1, kind, bits, comment: words.slice(at + 2).join(' ').slice(0, 200), notes, cert, blob });
  });
  return out;
}

/** The same text as `ssh-keygen -l` shows. */
export async function fingerprint(blob: Uint8Array): Promise<string> {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', blob.slice().buffer));
  return `SHA256:${btoa(String.fromCharCode(...sum)).replace(/=+$/, '')}`;
}
