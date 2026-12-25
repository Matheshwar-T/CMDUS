/** systemd helpers: writes unit files, checks them, and works with times. Nothing is run. */
import type { Diagnostic, Explanation } from '../engine/types';
import { systemd } from '../engine/systemd';
import { calendarText, calendarWords, nextTimes, readCalendar, readSpan } from '../engine/systemdtime';

export interface Plan { name: string; description: string; command: string; user: string; folder: string; env: string; when: 'boot' | 'calendar' | 'repeat' | 'manual'; calendar: string; every: string; restart: boolean; online: boolean; own: boolean; safe: boolean; memory: string }
export interface UnitFile { path: string; text: string }

/** A command as a value of `ExecStart=`. Signs of the shell need a shell, because systemd has none. */
export function execLine(command: string): string {
  const c = command.trim();
  let quote = '', signs = false;
  for (let i = 0; i < c.length; i++) {
    if (quote) { if (c[i] === '\\' && quote === '"') i++; else if (c[i] === quote) quote = ''; else if (quote === '"' && (c[i] === '`' || c[i] === '$' && c[i + 1] === '(')) signs = true; }
    else if (c[i] === '\\') i++;
    else if (/["']/.test(c[i])) quote = c[i];
    else if (/[|<>;*`]/.test(c[i]) || c[i] === '&' && /^(\s|&|$)/.test(c.slice(i + 1)) || c[i] === '$' && c[i + 1] === '(' || c[i] === '~' && /^(\s|$)/.test(c[i - 1] ?? ' ')) signs = true;
  }
  if (quote) throw new Error('A quote is still open in the command.');
  const text = c.replace(/%/g, '%%');
  if (!signs) return text;
  const inner = text.replace(/\$/g, '$$$$');
  return `/bin/sh -c ${inner.includes("'") ? `"${inner.replace(/[\\"]/g, '\\$&')}"` : inner.includes('\\') ? `'${inner.replace(/\\/g, '\\\\')}'` : `'${inner}'`}`;
}

export function writeUnits(p: Plan): { files: UnitFile[]; commands: string[]; notes: string[] } {
  for (const [k, v] of Object.entries(p)) if (typeof v === 'string' && k !== 'env' && /[\r\n]/.test(v)) throw new Error('Only the variables can have several lines.');
  const name = p.name.trim().replace(/\.(service|timer)$/, ''), notes: string[] = [];
  if (!/^[\w:.-]+$/.test(name)) throw new Error('The name can have letters, digits, `-`, `_`, `.` and `:`.');
  if (!p.command.trim()) throw new Error('Write the command that should run.');
  const user = p.user.trim(), folder = p.folder.trim(), memory = p.memory.trim();
  if (user && !p.own && !/^[a-z_][\w.-]*\$?$|^\d+$/i.test(user)) throw new Error(`\`${user}\` is no name of a user.`);
  if (folder && !/^(\/|~$|%h)/.test(folder)) throw new Error('The folder needs its full path, for example `/srv/app`.');
  if (memory && !/^\d+(\.\d+)?[KMGT%]?$/.test(memory)) throw new Error('Write the memory as `512M` or `2G`.');
  const timed = p.when === 'calendar' || p.when === 'repeat', L: string[] = ['[Unit]', `Description=${(p.description.trim() || name).replace(/%/g, '%%')}`];
  if (p.online && !p.own) L.push('Wants=network-online.target', 'After=network-online.target');
  L.push('', '[Service]', `Type=${timed ? 'oneshot' : 'exec'}`, `ExecStart=${execLine(p.command)}`);
  if (folder) L.push(`WorkingDirectory=${folder.replace(/%(?!h)/g, '%%')}`);
  if (user && !p.own) L.push(`User=${user}`);
  for (const line of p.env.split('\n').map(x => x.trim()).filter(Boolean)) {
    const m = /^(?:export\s+)?([A-Za-z_]\w*)=(.*)$/.exec(line);
    if (!m) throw new Error(`Write variables as \`NAME=value\`, and not as \`${line.slice(0, 40)}\`.`);
    const v = m[2].replace(/^(["'])(.*)\1$/, '$2').replace(/%/g, '%%');
    L.push(`Environment=${/[\s"'\\]/.test(v) ? `"${m[1]}=${v.replace(/[\\"]/g, '\\$&')}"` : `${m[1]}=${v}`}`);
  }
  if (p.restart && !timed) L.push('Restart=on-failure', 'RestartSec=5');
  if (memory) L.push(`MemoryMax=${memory}`);
  if (p.safe) {
    L.push('', '# Protection. If the program does not start, remove these lines one by one.', 'NoNewPrivileges=yes', 'PrivateTmp=yes');
    if (!p.own) L.push('ProtectSystem=strict', 'ProtectHome=read-only', `StateDirectory=${name.replace(/:/g, '-')}`, 'PrivateDevices=yes', 'ProtectKernelTunables=yes', 'ProtectKernelModules=yes', 'ProtectControlGroups=yes');
    if (!p.own) notes.push(`With this protection, the program can write only to \`/var/lib/${name.replace(/:/g, '-')}\` and to its own \`/tmp\`. For other folders, add \`ReadWritePaths=/folder\`.`);
  }
  if (!timed && p.when === 'boot') L.push('', '[Install]', `WantedBy=${p.own ? 'default' : 'multi-user'}.target`);
  const base = p.own ? '~/.config/systemd/user/' : '/etc/systemd/system/', files: UnitFile[] = [{ path: `${base}${name}.service`, text: `${L.join('\n')}\n` }];
  if (timed) {
    const T = ['[Unit]', `Description=Timer for ${name}`, '', '[Timer]'];
    if (p.when === 'calendar') { const v = p.calendar.trim(); readCalendar(v); T.push(`OnCalendar=${v}`, 'Persistent=yes'); notes.push('`Persistent=yes` makes up for a run that was missed while the computer was off.'); }
    else { const v = p.every.trim(), t = readSpan(v); if (!t || t === Infinity) throw new Error('Write the pause as `15min` or `1h 30min`.'); T.push(`OnActiveSec=${v}`, `OnUnitActiveSec=${v}`); if (t < 60e6) T.push('AccuracySec=1s'); }
    T.push('', '[Install]', 'WantedBy=timers.target');
    files.push({ path: `${base}${name}.timer`, text: `${T.join('\n')}\n` });
  }
  const ctl = p.own ? 'systemctl --user' : 'sudo systemctl', unit = `${name}.${timed ? 'timer' : 'service'}`;
  const commands = [`systemd-analyze ${p.own ? '--user ' : ''}verify ${files.map(f => f.path).join(' ')}`, `${ctl} daemon-reload`, `${ctl} ${p.when === 'manual' ? 'start' : 'enable --now'} ${unit}`, timed ? `systemctl ${p.own ? '--user ' : ''}list-timers ${unit}` : `systemctl ${p.own ? '--user ' : ''}status ${unit}`, `journalctl ${p.own ? '--user ' : ''}-u ${name} -f`];
  if (p.own) { notes.push('A service of the user runs only while you are logged in. This changes it: `loginctl enable-linger`.'); }
  else if (!user) notes.push('Without a user, the program runs as `root`. A user of its own is safer.');
  return { files, commands, notes };
}

export interface Problem { line: number; text: string; severity: Diagnostic['severity']; message: string }
export function checkUnit(src: string, shell: (s: string, env: 'bash') => Explanation): Problem[] {
  if (src.length > 200000) throw new Error('The text is too long.');
  const rank = { error: 0, warning: 1, info: 2 };
  return systemd(src, shell).diagnostics.map(d => ({ line: src.slice(0, d.start).split('\n').length, text: src.slice(d.start, d.end).replace(/\s+/g, ' ').slice(0, 120), severity: d.severity, message: d.message })).sort((a, b) => rank[a.severity] - rank[b.severity] || a.line - b.line);
}

export interface Runs { full: string; words: string; times: Date[]; zone: string }
/** The clock of this browser as a date whose UTC fields show the local time. */
export const localClock = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000);
/** Complete form, meaning and next times. `now` and the times are clock times in their UTC fields. */
export function runs(text: string, now: Date, count = 8): Runs {
  const c = readCalendar(text.trim());
  return { full: calendarText(c), words: calendarWords(c), times: nextTimes(c, now, count), zone: c.zone };
}
export const clockText = (d: Date) => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${d.toISOString().slice(0, 19).replace('T', ' ')}`;

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], MONTH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Five fields of cron as lines for `[Timer]`. */
export function cronToTimer(cron: string): string[] {
  const t = cron.trim().replace(/\s+/g, ' '), short: Record<string, string> = { '@reboot': 'OnBootSec=1min', '@hourly': 'OnCalendar=hourly', '@daily': 'OnCalendar=daily', '@midnight': 'OnCalendar=daily', '@weekly': 'OnCalendar=Sun *-*-* 00:00:00', '@monthly': 'OnCalendar=monthly', '@yearly': 'OnCalendar=yearly', '@annually': 'OnCalendar=yearly' };
  if (Object.hasOwn(short, t.toLowerCase())) return [short[t.toLowerCase()]];
  const f = t.split(' ');
  if (f.length < 5) throw new Error('A time of cron has five fields: minute, hour, day, month and weekday.');
  if (f.length > 5) throw new Error('Only the five fields of the time, please, without the command.');
  const names = (s: string, list: string[], from: number) => s.toLowerCase().replace(/[a-z]+/g, w => { const i = list.indexOf(w); if (i < 0) throw new Error(`Cron does not know \`${w}\`.`); return String(i + from); });
  const read = (s: string, lo: number, hi: number, what: string) => s.split(',').map(x => {
    const m = /^(\*|(\d{1,2})(?:-(\d{1,2}))?)(?:\/(\d{1,2}))?$/.exec(x);
    if (!m) throw new Error(`\`${x}\` is no value for the ${what}.`);
    const a = m[2] === undefined ? lo : +m[2], b = m[3] !== undefined ? +m[3] : m[2] === undefined || m[4] ? hi : a, step = m[4] ? +m[4] : 1;
    if (a < lo || b > hi || a > b || !step) throw new Error(`\`${x}\` is no value for the ${what}. It goes from ${lo} to ${hi}.`);
    return { a, b, step, all: m[1] === '*' && step === 1 };
  });
  const p2 = (n: number) => String(n).padStart(2, '0');
  const say = (s: string, lo: number, hi: number, what: string) => { const r = read(s, lo, hi, what); return r.some(x => x.all) ? '*' : r.map(x => (x.a === x.b || x.a + x.step > x.b ? p2(x.a) : x.step > 1 && x.b === hi ? `${p2(x.a)}/${x.step}` : `${p2(x.a)}..${p2(x.b)}${x.step > 1 ? `/${x.step}` : ''}`)).join(','); };
  const minute = say(f[0], 0, 59, 'minute'), hour = say(f[1], 0, 23, 'hour'), day = say(f[2], 1, 31, 'day'), month = say(names(f[3], MONTH, 1), 1, 12, 'month');
  const on = new Set<number>();
  const week = read(names(f[4], DAY.slice(0, 7).map(d => d.toLowerCase()), 0), 0, 7, 'weekday');
  for (const x of week) for (let d = x.a; d <= x.b; d += x.step) on.add(d % 7 || 7);
  const days: string[] = [];
  if (on.size < 7) for (let d = 1; d < 8; d++) if (on.has(d)) { let e = d; while (on.has(e + 1) && e < 7) e++; days.push(e > d + 1 ? `${DAY[d]}..${DAY[e]}` : e > d ? `${DAY[d]},${DAY[e]}` : DAY[d]); d = e; }
  const time = `${hour}:${minute}:00`, w = days.join(',');
  // If a day of the month and a weekday are given, cron runs on both kinds of days.
  const lines = w && day !== '*' && !f[2].startsWith('*') && !f[4].startsWith('*') ? [`*-${month}-${day} ${time}`, `${w} *-${month}-* ${time}`] : [`${w ? `${w} ` : ''}*-${month}-${day} ${time}`];
  lines.forEach(l => readCalendar(l));
  return lines.map(l => `OnCalendar=${l}`);
}
