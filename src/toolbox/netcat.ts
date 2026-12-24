/** Writes the same network task for the versions of Netcat and for other programs. Nothing is run or sent. */
import type { Environment } from '../engine/types';

export const TASKS = { check: 'Test if a port is open', connect: 'Connect to a port', listen: 'Listen on a port', send: 'Send a file', receive: 'Receive a file' } as const;
export type Task = keyof typeof TASKS;
export interface NetcatInput { task: Task; host: string; port: string; file: string; udp: boolean }
export interface NetcatResult { name: string; env: Environment; code?: string; notes: string[] }

export function netcat({ task, host, port, file, udp }: NetcatInput): NetcatResult[] {
  const h = host.trim(), p = +port, f = file.trim(), needsHost = task === 'check' || task === 'connect' || task === 'send', needsFile = task === 'send' || task === 'receive';
  if (!/^\d{1,5}$/.test(port.trim()) || p < 1 || p > 65535) throw new Error('The port must be a number from 1 to 65535.');
  if (needsHost && !/^(?:[A-Za-z0-9_](?:[A-Za-z0-9._-]{0,252})|[0-9A-Fa-f:.]*:[0-9A-Fa-f:.]*(?:%[A-Za-z0-9]+)?)$/.test(h)) throw new Error('Write a host name or an IP address, without `http://` and without a port.');
  if (needsFile && (!f || /[\0-\x1f\x7f]/.test(f))) throw new Error('Write the name of a file.');
  const q = /^[\w./][\w./-]*$/.test(f) ? f : `'${f.replace(/'/g, `'\\''`)}'`, u = udp ? ' -u' : '', T = udp ? 'UDP' : 'TCP', sh = h.includes(':') ? `[${h}]` : h, dev = `/dev/${udp ? 'udp' : 'tcp'}/${h}/${p}`;
  const simple = /^[\w./][\w./-]*$/.test(f), udpTest = udp && task === 'check' ? ['UDP has no answer that confirms a connection. “Open” can be wrong.'] : [], loss = udp && needsFile ? ['With UDP, parts of the file can get lost, and nobody sees the end of the file. Use TCP for files.'] : [];
  const code: Record<Task, [bsd: string, trad: string, ncat: string, socat: string]> = {
    check: [`nc -zv${u} -w 3 ${h} ${p}`, `nc.traditional -zv${u} -w 3 ${h} ${p}`, `ncat -zv${u} -w 3 ${h} ${p}`, `socat -u OPEN:/dev/null TCP:${sh}:${p},connect-timeout=3`],
    connect: [`nc${u} ${h} ${p}`, `nc.traditional${u} ${h} ${p}`, `ncat${u} ${h} ${p}`, `socat - ${T}:${sh}:${p}`],
    listen: [`nc -l${u} ${p}`, `nc.traditional -l${u} -p ${p}`, `ncat -l${u} ${p}`, `socat ${T}-LISTEN:${p},reuseaddr -`],
    send: [`nc -N${u} ${h} ${p} < ${q}`, `nc.traditional -q 0${u} ${h} ${p} < ${q}`, `ncat --send-only${u} ${h} ${p} < ${q}`, `socat -u OPEN:${f} ${T}:${sh}:${p}`],
    receive: [`nc -l${u} ${p} > ${q}`, `nc.traditional -l${u} -p ${p} > ${q}`, `ncat -l --recv-only${u} ${p} > ${q}`, `socat -u ${T}-LISTEN:${p},reuseaddr CREATE:${f}`],
  };
  const [bsd, trad, ncat, socat] = code[task], notes = [...udpTest, ...loss];
  const noSocat = udp && task === 'check' ? 'socat cannot test a UDP port.' : needsFile && !simple ? 'Special characters in the file name have a meaning in the addresses of socat. Rename the file.' : '';
  const bash: NetcatResult = { name: 'Bash without other programs', env: 'bash', notes: [] };
  if (task === 'check' && !udp) { bash.code = `timeout 3 bash -c '</dev/tcp/${h}/${p}' && echo open`; bash.notes.push('Works only in Bash, not in `sh` or Zsh.'); }
  else if (task === 'send') { bash.code = `cat ${q} > ${dev}`; bash.notes.push('Works only in Bash, not in `sh` or Zsh.', ...loss); }
  else bash.notes.push(task === 'listen' || task === 'receive' ? 'Bash cannot listen on a port.' : udp ? 'Bash cannot test a UDP port.' : 'Bash can open a connection, but it needs a script to read and write at the same time.');
  return [
    { name: 'nc (OpenBSD version: Debian, Ubuntu, macOS)', env: 'bash', code: bsd, notes: [...notes, ...(task === 'send' ? ['The `nc` of macOS has no `-N`. Leave it out there.'] : [])] },
    { name: 'nc.traditional', env: 'bash', code: trad, notes },
    { name: 'ncat (Nmap)', env: 'bash', code: ncat, notes },
    { name: 'socat', env: 'bash', ...(noSocat ? { notes: [noSocat] } : { code: socat, notes: loss }) },
    { name: 'PowerShell', env: 'powershell', ...(task === 'check' && !udp ? { code: `Test-NetConnection -ComputerName ${h} -Port ${p}`, notes: ['Part of Windows.'] } : { notes: [task === 'check' ? '`Test-NetConnection` tests only TCP.' : 'Windows has no command for this. Ncat is a good choice there.'] }) },
    bash,
  ];
}
