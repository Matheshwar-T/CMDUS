/** Times of systemd: spans such as `1h 30min` and calendar expressions such as `Mon *-*-* 09:00`. */
const SEC = 1e6, UNITS: [RegExp, number, string][] = [
  [/^(seconds|second|sec|s)$/, SEC, 'second'], [/^(minutes|minute|min|m)$/, 60 * SEC, 'minute'], [/^(months|month|M)$/, 2629800 * SEC, 'month'], [/^(msec|ms)$/, 1000, 'millisecond'], [/^(hours|hour|hr|h)$/, 3600 * SEC, 'hour'],
  [/^(days|day|d)$/, 86400 * SEC, 'day'], [/^(weeks|week|w)$/, 604800 * SEC, 'week'], [/^(years|year|y)$/, 31557600 * SEC, 'year'], [/^(usec|us|μs|µs)$/, 1, 'microsecond'],
];
const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** A length of time in microseconds as text. */
export function spanText(us: number): string {
  if (us === Infinity) return 'no limit';
  if (!us) return '0 seconds';
  const out: string[] = [];
  for (const [n, name] of [[31557600 * SEC, 'year'], [604800 * SEC, 'week'], [86400 * SEC, 'day'], [3600 * SEC, 'hour'], [60 * SEC, 'minute'], [SEC, 'second'], [1000, 'millisecond'], [1, 'microsecond']] as [number, string][]) {
    const k = Math.floor(us / n);
    if (k && !(name === 'week' && us % n)) { out.push(count(k, name)); us -= k * n; }
  }
  return out.join(' ');
}

/** Reads a time span. A number without a unit means seconds. */
export function readSpan(text: string, unit = SEC): number | undefined {
  const t = text.trim();
  if (t === 'infinity') return Infinity;
  if (!t || t.length > 200) return undefined;
  let sum = 0, i = 0;
  while (i < t.length) {
    const m = /^\s*\+?(\d+(?:\.\d+)?|\.\d+)\s*([a-zA-Zμµ]*)/.exec(t.slice(i));
    if (!m) return undefined;
    // `12.34.56` is no number, but `3.1s.2` is two.
    if (!m[2] && !/\s$/.test(m[0]) && t[i + m[0].length] === '.') return undefined;
    const u = m[2] ? UNITS.find(x => x[0].test(m[2])) : undefined;
    if (m[2] && !u) return undefined;
    sum += Math.round(+m[1] * (u?.[1] ?? unit));
    i += m[0].length;
    while (/\s/.test(t[i] ?? '')) i++;
  }
  return sum < 1.8e19 ? sum : undefined;
}

export interface Part { start: number; stop: number; repeat: number }
export interface Calendar { days: number; year: Part[] | null; month: Part[] | null; day: Part[] | null; fromEnd: boolean; hour: Part[] | null; minute: Part[] | null; micro: Part[]; zone: string }
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const one = (n: number): Part => ({ start: n, stop: -1, repeat: 0 });
const SHORT: Record<string, string> = { minutely: '*-*-* *:*:00', hourly: '*-*-* *:00:00', daily: '*-*-* 00:00:00', monthly: '*-*-01 00:00:00', weekly: 'Mon *-*-* 00:00:00', yearly: '*-01-01 00:00:00', annually: '*-01-01 00:00:00', anually: '*-01-01 00:00:00', quarterly: '*-01,04,07,10-01 00:00:00', semiannually: '*-01,07-01 00:00:00', 'semi-annually': '*-01,07-01 00:00:00', biannually: '*-01,07-01 00:00:00', 'bi-annually': '*-01,07-01 00:00:00' };
const ZONE = /^(?:UTC|[A-Z][A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+|[A-Z]{3,5}(?:\d[A-Z]{3})?|Zulu)$/i;

function weekdays(text: string): number {
  let bits = 0;
  for (const item of text.replace(/,$/, '').split(',')) {
    const ends = item.split(/\.\.|-/).map(d => DAYS.findIndex(x => x.toLowerCase() === d.toLowerCase() || x.slice(0, 3).toLowerCase() === d.toLowerCase()));
    if (ends.length > 2 || ends.includes(-1)) throw new Error(`${item || 'This'} is no weekday. Write for example \`Mon..Fri\`.`);
    if (ends.length === 2 && ends[0] > ends[1]) throw new Error('A range of weekdays goes from Monday to Sunday. Write `Sat,Sun,Mon` instead of `Sat..Mon`.');
    for (let d = ends[0]; d <= ends[ends.length - 1]; d++) bits |= 1 << d;
  }
  return bits === 127 ? 0 : bits;
}

/** Parses one field, for example `1..5/2,9`. `null` means any value. */
function field(text: string, from: number, to: number, name: string, micro = false): Part[] | null {
  if (text === '*') return micro ? [{ start: 0, stop: -1, repeat: SEC }] : null;
  const num = (s: string) => { if (!(micro ? /^\d{1,9}(\.\d+)?$/ : /^\d{1,9}$/).test(s)) throw new Error(`\`${text}\` is no value for the ${name}.`); return micro ? Math.round(+s * SEC) : +s; };
  const parts = text.split(',').map(item => {
    const m = /^([\d.]*?)(?:\.\.([\d.]+))?(?:\/([\d.]+))?$/.exec(item);
    if (!m || !m[1]) throw new Error(item.includes('*') ? `\`*\` stands alone for the ${name}. Write \`0/5\` for every fifth.` : `\`${text}\` is no value for the ${name}.`);
    const start = num(m[1]), stop = m[2] === undefined ? -1 : num(m[2]), repeat = m[3] !== undefined ? num(m[3]) : stop < 0 ? 0 : micro ? SEC : 1;
    if (m[3] !== undefined && !repeat) throw new Error('A step of 0 is not possible.');
    if (micro && stop >= 0 && m[3] === undefined && start + repeat > stop) throw new Error(`\`${text}\` is no value for the ${name}.`);
    return { start, stop, repeat };
  });
  if (name === 'year') for (const p of parts) { for (const k of ['start', 'stop'] as const) if (p[k] >= 0 && p[k] < 100) p[k] += p[k] < 70 ? 2000 : 1900; }
  for (const p of parts) {
    if (p.stop > p.start && p.repeat > 0) p.stop -= (p.stop - p.start) % p.repeat;
    if (p.stop > p.start && p.repeat > 0 && p.start + p.repeat > p.stop || p.start === p.stop) { p.stop = -1; p.repeat = 0; }
  }
  parts.sort((a, b) => a.start - b.start || a.stop - b.stop || a.repeat - b.repeat);
  const list = parts.filter((p, i) => !i || p.start !== parts[i - 1].start || p.stop !== parts[i - 1].stop || p.repeat !== parts[i - 1].repeat);
  for (const p of list) {
    const show = (n: number) => (micro ? n / SEC : n);
    if (p.start < from || p.start > to || p.stop > to) throw new Error(`The ${name} goes from ${show(from)} to ${micro ? 59 : show(to)}.`);
    if (p.stop >= 0 && p.start + p.repeat > p.stop) throw new Error(`The range \`${text}\` goes backwards.`);
    if (p.repeat > to - from || p.stop < 0 && p.start + p.repeat > to) throw new Error(`The step \`/${show(p.repeat)}\` is too large for the ${name}.`);
  }
  return list;
}

/** Reads a calendar expression, as after `OnCalendar=`. Throws an error with a clear text. */
export function readCalendar(text: string): Calendar {
  let t = text;
  if (!t.trim() || /^\s/.test(t) || t.length > 1000 || /[\n\t]/.test(t)) throw new Error('A calendar expression is missing.');
  const last = t.lastIndexOf(' ');
  let zone = '';
  if (last > 0 && !/^\d|\*/.test(t.slice(last + 1)) && ZONE.test(t.slice(last + 1)) && !/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*$/i.test(t.slice(last + 1))) { zone = t.slice(last + 1); t = t.slice(0, last); if (/^utc$/i.test(zone)) zone = 'UTC'; }
  t = Object.hasOwn(SHORT, t.toLowerCase()) ? SHORT[t.toLowerCase()] : t;
  if (/^@(reboot|daily|hourly|weekly|monthly|yearly|annually|midnight)$/i.test(t)) throw new Error(t.toLowerCase() === '@reboot' ? 'That is from cron. Use `OnBootSec=` instead.' : `Write \`${t.slice(1).toLowerCase().replace('midnight', 'daily')}\` without \`@\`. That is from cron.`);
  if (/^\S+( +\S+){4}$/.test(t) && !/[:]/.test(t) && !/^[a-z]/i.test(t)) throw new Error('This is a time of cron. systemd writes it in another way, for example `*-*-* 09:00`.');
  const at = /^@(\d{1,11})$/.exec(t);
  if (at) {
    const d = new Date(+at[1] * 1000);
    return { days: 0, year: [one(d.getUTCFullYear())], month: [one(d.getUTCMonth() + 1)], day: [one(d.getUTCDate())], fromEnd: false, hour: [one(d.getUTCHours())], minute: [one(d.getUTCMinutes())], micro: [one(d.getUTCSeconds() * SEC)], zone: 'UTC' };
  }
  const words = t.split(/ +/).filter(Boolean), out: Calendar = { days: 0, year: null, month: null, day: null, fromEnd: false, hour: [one(0)], minute: [one(0)], micro: [one(0)], zone };
  if (/^[a-z]/i.test(words[0] ?? '')) out.days = weekdays(words.shift()!);
  if (words[0] && !words[0].includes(':')) {
    const m = /^(?:([^-~]+)-)?([^-~]+)([-~])([^-~]+)$/.exec(words.shift()!);
    if (!m) throw new Error(`\`${text}\` is no calendar expression. Write a date as \`2026-12-25\` or \`*-*-01\`, and a time as \`09:30\`.`);
    out.year = field(m[1] ?? '*', 1970, 2199, 'year');
    out.month = field(m[2], 1, 12, 'month');
    out.fromEnd = m[3] === '~';
    out.day = field(m[4], 1, out.fromEnd ? 28 : 31, 'day');
    if (out.fromEnd && out.day?.some(p => p.stop < 0 && p.repeat && p.start - p.repeat < 1)) throw new Error('The step is too large: with `~`, days count from the end of the month.');
    if (!out.day) out.fromEnd = false;
  }
  if (words[0]) {
    const p = words.shift()!.split(':');
    if (p.length < 2 || p.length > 3 || words.length) throw new Error(`\`${text}\` is no calendar expression. A time looks like \`09:30\` or \`*:0/15\`.`);
    out.hour = field(p[0], 0, 23, 'hour');
    out.minute = field(p[1], 0, 59, 'minute');
    out.micro = field(p[2] ?? '0', 0, 60 * SEC - 1, 'second', true)!;
  }
  return out;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
/** The complete form, as `systemd-analyze calendar` shows it. */
export function calendarText(c: Calendar): string {
  const chain = (list: Part[] | null, w: number) => (!list ? '*' : list.map(p => pad(p.start, w) + (p.stop > 0 ? `..${pad(p.stop, w)}` : '') + (p.repeat > 0 && !(p.stop > 0 && p.repeat === 1) ? `/${p.repeat}` : '')).join(','));
  const sec = (us: number, w: number) => pad(Math.floor(us / SEC), w) + (us % SEC ? `.${pad(us % SEC, 6)}` : '');
  const fine = c.micro.some(p => p.start === 0 && p.stop < 0 && p.repeat === SEC) ? '*' : c.micro.map(p => sec(p.start, 2) + (p.stop > 0 ? `..${sec(p.stop, 2)}` : '') + (p.repeat > 0 && !(p.stop > 0 && p.repeat === SEC) ? `/${sec(p.repeat, 1)}` : '')).join(',');
  const days: string[] = [];
  for (let d = 0; d < 7; d++) if (c.days >> d & 1) { let e = d; while (e < 6 && c.days >> e + 1 & 1) e++; days.push(e > d ? `${DAYS[d].slice(0, 3)}${e > d + 1 ? '..' : ','}${DAYS[e].slice(0, 3)}` : DAYS[d].slice(0, 3)); d = e; }
  return `${days.length ? `${days.join(',')} ` : ''}${chain(c.year, 4)}-${chain(c.month, 2)}${c.fromEnd ? '~' : '-'}${chain(c.day, 2)} ${chain(c.hour, 2)}:${chain(c.minute, 2)}:${fine}${c.zone ? ` ${c.zone}` : ''}`;
}

const list = (a: string[], and = 'and') => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${and} ${a[a.length - 1]}`);
/** The expression in plain words. */
export function calendarWords(c: Calendar): string {
  const single = (p: Part[] | null): p is Part[] => !!p && p.every(x => !x.repeat && x.stop < 0);
  const say = (p: Part, unit: string, f: (n: number) => string) => (p.stop >= 0 ? `${f(p.start)} to ${f(p.stop)}${p.repeat > 1 ? ` in steps of ${p.repeat}` : ''}` : p.repeat ? `every ${count(p.repeat, unit)} from ${f(p.start)} on` : f(p.start));
  const plain = String, sec = c.micro.length === 1 && !c.micro[0].start && !c.micro[0].repeat;
  let time: string;
  const every = (p: Part[] | null, unit: string, scale = 1) => (!p ? `every ${unit}` : p.length === 1 && p[0].repeat && p[0].stop < 0 && !p[0].start ? (p[0].repeat === scale ? `every ${unit}` : `every ${count(p[0].repeat / scale, unit)}`) : undefined);
  const hours = c.hour ? `hours ${list(c.hour.map(p => say(p, 'hour', plain)))}`.replace(/^hours (\d+)$/, 'hour $1').replace(/^hours every/, 'every') : '';
  if (single(c.hour) && single(c.minute) && c.hour.length * c.minute.length <= 12 && c.micro.every(p => !p.repeat && p.stop < 0) && c.micro.length === 1) {
    const s = c.micro[0].start;
    time = `at ${list(c.hour.flatMap(h => c.minute!.map(m => `${pad(h.start)}:${pad(m.start)}${s ? `:${s < 10 * SEC ? '0' : ''}${s / SEC}` : ''}`)))}`;
  } else if (sec && single(c.minute) && c.minute.length === 1 && !c.minute[0].start) time = !c.hour ? 'every hour, on the hour' : every(c.hour, 'hour') ? `${every(c.hour, 'hour')}, on the hour` : `on the hour, in ${hours}`;
  else {
    const m = every(c.minute, 'minute') ?? `in minute ${list(c.minute!.map(p => say(p, 'minute', plain)))}`.replace(/^in minute (every .*?) from (\d+) on$/, '$1, from minute $2 on'), s = every(c.micro, 'second', SEC) ?? `in second ${list(c.micro.map(p => (p.repeat || p.stop >= 0 ? `${p.start / SEC}${p.stop >= 0 ? ` to ${p.stop / SEC}` : ''}${p.repeat === SEC ? '' : `, every ${p.repeat / SEC} s`}` : String(p.start / SEC))))}`;
    time = `${sec ? m : !c.minute && /^every/.test(s) ? s : `${s}, ${m}`}${c.hour ? `, ${every(c.hour, 'hour') ?? `in ${hours}`}`.replace('in every', 'every') : m.startsWith('in') ? ' of every hour' : ''}`;
  }
  const names = DAYS.filter((_, d) => c.days >> d & 1), runs = DAYS.flatMap((name, d) => { const on = (k: number) => k >= 0 && k < 7 && c.days >> k & 1; if (!on(d) || on(d - 1)) return []; let e = d; while (on(e + 1)) e++; return e > d + 1 ? [`${name} to ${DAYS[e]}`] : DAYS.slice(d, e + 1); }), ord = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
  const week = list(runs);
  const last = (n: number) => (n === 1 ? 'last day' : `${ord(n)} last day`), day = c.day ? `the ${list(c.day.map(p => say(p, 'day', c.fromEnd ? last : ord)))}`.replace('the every', 'every') : '';
  const month = c.month ? list(c.month.map(p => say(p, 'month', n => MONTHS[n - 1]))) : '', year = c.year ? list(c.year.map(p => say(p, 'year', plain))) : '';
  const lastWeek = c.fromEnd && names.length === 1 && c.day?.length === 1 && c.day[0].start === 7 && c.day[0].repeat === 1 && c.day[0].stop < 0;
  let date = lastWeek ? `on the last ${week} of ${month || 'every month'}` : day ? `on ${day} of ${month || 'every month'}` : month ? `every day in ${month}` : year ? 'every day' : '';
  const yearly = year ? (c.month && c.day ? ` ${year}` : ` in ${year}`) : '';
  if (week && !lastWeek) date = date.startsWith('on') ? `${date}${yearly}, but only if it is ${list(runs, 'or')}` : `every ${week}${month ? ` in ${month}` : ''}`;
  if (!date.includes('only if')) date += yearly;
  if (!date && /^at/.test(time)) date = 'every day';
  const s = [date, time].filter(Boolean).join(date.includes('only if') ? ', ' : ' ');
  return `${s[0].toUpperCase()}${s.slice(1)}${c.zone ? ` (time zone ${c.zone})` : ''}.`;
}

/** Smallest matching value from `v` on, or -1. */
function next(p: Part[] | null, v: number, max: number): number {
  if (!p) return v <= max ? v : -1;
  let best = -1;
  for (const x of p) {
    const k = v <= x.start ? x.start : x.repeat ? x.start + Math.ceil((v - x.start) / x.repeat) * x.repeat : -1;
    if (k >= 0 && k <= max && k <= (x.stop >= 0 ? x.stop : x.repeat ? max : x.start) && (best < 0 || k < best)) best = k;
  }
  return best;
}
/** With `~`, days count from the end of the month. */
const turned = (p: Part[], length: number): Part[] => p.map(x => (x.stop >= 0 ? { start: length + 1 - x.stop, stop: length + 1 - x.start, repeat: x.repeat } : { ...x, start: length + 1 - x.start }));

/** Next times after `from`. Both are clock times: only the UTC fields of the dates count, so no time zone gets in the way. */
export function nextTimes(c: Calendar, from: Date, wanted = 5): Date[] {
  const out: Date[] = [], s = new Date(Math.floor(from.getTime()) + 1), start = [s.getUTCFullYear(), s.getUTCMonth() + 1, s.getUTCDate()];
  for (let y = next(c.year, Math.max(start[0], 1970), 2199); y >= 0; y = next(c.year, y + 1, 2199)) {
    for (let mo = next(c.month, y === start[0] ? start[1] : 1, 12); mo >= 0; mo = next(c.month, mo + 1, 12)) {
      const length = new Date(Date.UTC(y, mo, 0)).getUTCDate(), same = y === start[0] && mo === start[1], days = c.fromEnd && c.day ? turned(c.day, length) : c.day;
      for (let d = next(days, same ? start[2] : 1, length); d > 0; d = next(days, d + 1, length)) {
        if (c.days && !(c.days >> (new Date(Date.UTC(y, mo - 1, d)).getUTCDay() + 6) % 7 & 1)) continue;
        const today = same && d === start[2];
        for (let h = next(c.hour, today ? s.getUTCHours() : 0, 23); h >= 0; h = next(c.hour, h + 1, 23)) {
          const hour = today && h === s.getUTCHours();
          for (let m = next(c.minute, hour ? s.getUTCMinutes() : 0, 59); m >= 0; m = next(c.minute, m + 1, 59)) {
            const minute = hour && m === s.getUTCMinutes();
            for (let u = next(c.micro, minute ? s.getUTCSeconds() * SEC + s.getUTCMilliseconds() * 1000 : 0, 60 * SEC - 1); u >= 0; u = next(c.micro, u + 1, 60 * SEC - 1)) {
              out.push(new Date(Date.UTC(y, mo - 1, d, h, m, 0, u / 1000)));
              if (out.length >= wanted) return out;
            }
          }
        }
      }
    }
  }
  return out;
}

/** A point in time, as after `journalctl --since`. */
export function readWhen(text: string): { text?: string; error?: string } {
  const v = text.trim(), day: Record<string, string> = { now: 'Now.', today: 'Today at 00:00.', yesterday: 'Yesterday at 00:00.', tomorrow: 'Tomorrow at 00:00.' };
  if (Object.hasOwn(day, v)) return { text: day[v] };
  if (/^@\d{1,11}$/.test(v)) return { text: `${new Date(+v.slice(1) * 1000).toISOString().replace('T', ' ').slice(0, 19)} UTC.` };
  const m = /^([-+])?\s*(.*?)(\s+ago|\s+left)?$/.exec(v)!, span = readSpan(m[2]);
  if (span !== undefined && span !== Infinity && (m[1] || m[3])) return { text: `${spanText(span)} ${m[1] === '-' || m[3]?.trim() === 'ago' ? 'ago' : 'from now'}.` };
  if (span !== undefined) return { error: `\`${v}\` is a length of time. For a point in the past, write \`-${v}\` or \`${v} ago\`.` };
  const d = /^(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?,?\s+)?(?:(\d{4}|\d\d)-(\d\d?)-(\d\d?))?(?:(?:^|[ T])(\d\d?):(\d\d)(?::(\d\d)(?:\.\d+)?)?)?(?:Z|[+-]\d\d:?\d\d| +[A-Za-z][\w/+-]*)?$/i.exec(v);
  if (d && (d[1] || d[4]) && +(d[2] ?? 1) >= 1 && +(d[2] ?? 1) <= 12 && +(d[3] ?? 1) >= 1 && +(d[3] ?? 1) <= 31 && +(d[4] ?? 0) < 24 && +(d[5] ?? 0) < 60 && +(d[6] ?? 0) < 60) return { text: d[1] ? (d[4] ? undefined : 'That day at 00:00.') : 'Today at this time.' };
  return { error: `\`${v}\` is no time. Examples: \`2026-12-25 09:00\`, \`yesterday\`, \`-1h\`, \`"2 days ago"\`.` };
}
