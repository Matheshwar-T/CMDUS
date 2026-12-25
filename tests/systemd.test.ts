import { describe, expect, it } from 'vitest';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import { SECTIONS } from '../src/engine/systemddata';
import { calendarText, calendarWords, nextTimes, readCalendar, readSpan, readWhen, spanText } from '../src/engine/systemdtime';
import type { SyntaxNode } from '../src/engine/types';
import { lookup } from '../src/knowledge/core';
import { checkUnit, cronToTimer, execLine, runs, writeUnits, type Plan } from '../src/toolbox/systemd';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const errors = (s: string) => explain(s).diagnostics.filter(d => d.severity === 'error').map(d => d.message);
const says = (s: string, raw: string) => flat(explain(s).nodes).filter(n => n.raw === raw).map(n => n.explanation).join(' ');
const unit = (body: string) => `[Unit]\nDescription=x\n${body}\n[Install]\nWantedBy=multi-user.target\n`;

describe('calendar expressions', () => {
  // Pairs from the tests of systemd 263 (test-calendarspec.c).
  it.each([
    ['Sat,Thu,Mon-Wed,Sat-Sun', 'Mon..Thu,Sat,Sun *-*-* 00:00:00'], ['Mon,Sun 12-*-* 2,1:23', 'Mon,Sun 2012-*-* 01,02:23:00'], ['Wed *-1', 'Wed *-*-01 00:00:00'], ['Wed, 17:48', 'Wed *-*-* 17:48:00'],
    ['Wed..Sat,Tue 12-10-15 1:2:3', 'Tue..Sat 2012-10-15 01:02:03'], ['10-15', '*-10-15 00:00:00'], ['monday *-12-* 17:00', 'Mon *-12-* 17:00:00'], ['12,14,13,12:20,10,30', '*-*-* 12,13,14:10,20,30:00'],
    ['mon,fri *-1/2-1,3 *:30:45', 'Mon,Fri *-01/2-01,03 *:30:45'], ['hourly', '*-*-* *:00:00'], ['weekly', 'Mon *-*-* 00:00:00'], ['quarterly', '*-01,04,07,10-01 00:00:00'], ['*:2/3', '*-*-* *:02/3:00'],
    ['weekly Pacific/Auckland', 'Mon *-*-* 00:00:00 Pacific/Auckland'], ['2016-03-27 03:17:00.4200005', '2016-03-27 03:17:00.420001'], ['2016-03-27 03:17:00/0.42', '2016-03-27 03:17:00/0.420000'], ['*-*~1 Utc', '*-*~01 00:00:00 UTC'],
    ['*-*~05,3 ', '*-*~03,05 00:00:00'], ['93..00-*-*', '1993..2000-*-* 00:00:00'], ['*:20..39/5', '*-*-* *:20..35/5:00'], ['*:05..10/6', '*-*-* *:05:00'], ['@1493187147', '2017-04-26 06:12:27 UTC'],
  ])('%s', (a, b) => expect(calendarText(readCalendar(a))).toBe(b));
  it.each(['test', ' utc', '', '7', '121212:1:2', '2000-03-05.23 00:00:00', '00:00:00/0.00000001', '2016~11-22', '*-*~5/5', 'Monday.. 12:00', '-00:+00/-5', '*~29', '12..1/2-*', '20/4:00', '00:00/60', '00:00:2300', '*:4,30:*,5'])('refuses %j', s => expect(() => readCalendar(s)).toThrow());
  it.each([['*/15 * * * *', 'cron'], ['@daily', 'cron'], ['*/5:00', '0/5'], ['Fri..Mon 9:00', 'Sat,Sun,Mon']])('helps with %s', (s, hint) => expect(() => readCalendar(s)).toThrow(hint));
  it.each([['Mon..Fri 09:00', 'Every Monday to Friday at 09:00.'], ['*:0/15', 'Every 15 minutes.'], ['hourly', 'Every hour, on the hour.'], ['*-*~01 23:59', 'On the last day of every month at 23:59.'], ['Mon *-05~07/1 12:00', 'On the last Monday of May at 12:00.'], ['*-01,07-01', 'On the 1st of January and July at 00:00.'], ['Mon *-*-01..07 10:00', 'On the 1st to 7th of every month, but only if it is Monday, at 10:00.']])('says %s', (a, b) => expect(calendarWords(readCalendar(a))).toBe(b));
  const at = (s: string, from: string, n = 2) => nextTimes(readCalendar(s), new Date(`${from}Z`), n).map(d => d.toISOString().slice(0, 16));
  it('finds the next times', () => {
    expect(at('Mon..Fri 09:00', '2026-12-25T12:00')).toEqual(['2026-12-28T09:00', '2026-12-29T09:00']);
    expect(at('*-02-29', '2026-12-25T12:00')).toEqual(['2028-02-29T00:00', '2032-02-29T00:00']);
    expect(at('*-*~01', '2027-01-31T00:00')).toEqual(['2027-02-28T00:00', '2027-03-31T00:00']);
    expect(at('*-04-31', '2026-12-25T12:00')).toEqual([]);
    expect(at('2020-01-01', '2026-12-25T12:00')).toEqual([]);
    expect(at('*:0/15', '2026-12-25T12:15')).toEqual(['2026-12-25T12:30', '2026-12-25T12:45']);
  });
});

describe('time spans and points', () => {
  it.each([['5s', 5e6], ['5s500ms', 5.5e6], [' 5s 500ms  ', 5.5e6], ['1h 30min', 5400e6], ['2.5m', 150e6], ['3.1 .2', 3.3e6], ['90', 90e6], ['1M', 2629800e6], ['infinity', Infinity]])('%s', (s, v) => expect(readSpan(s)).toBe(v));
  it.each(['xyz', '-5', '10 foo', '1..2', '', '.3 -', '12.34.56'])('refuses %j', s => expect(readSpan(s)).toBeUndefined());
  it('writes them out', () => { expect(spanText(5400e6)).toBe('1 hour 30 minutes'); expect(spanText(86400e6 * 8)).toBe('8 days'); });
  it('knows points in time', () => {
    for (const s of ['yesterday', '-1h', '2 days ago', '2026-12-25', '2026-12-25 09:00', '09:00', 'now', '@0']) expect(readWhen(s).error, s).toBeUndefined();
    for (const s of ['1h', 'last week', '2026-13-01', '25:00', '']) expect(readWhen(s).error, s).toBeTruthy();
  });
});

describe('unit files', () => {
  const APP = unit('After=network-online.target\nWants=network-online.target\n[Service]\n# note\nExecStart=/usr/bin/curl -s \\\n  # inside\n  http://example.com/%i\nExecStartPre=-/bin/sh -c \'date +%%F | tee /tmp/x\'\nExecReload=/bin/kill -HUP $MAINPID\nRestart=on-failure\nRestartSec=5\nMemoryMax=512M');
  it('is recognized', () => {
    expect(detect(APP)[0].env).toBe('systemd');
    expect(detect('; c\n[Timer]\nOnCalendar=daily')[0].env).toBe('systemd');
    for (const s of ['[core]\n\teditor = vim', '[package]\nname = "x"', '[Service] x', 'echo "[Unit]"']) expect(detect(s)[0].env, s).not.toBe('systemd');
  });
  it('explains each part and keeps the text', () => {
    const r = explain(APP);
    expect(r.diagnostics).toEqual([]);
    expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw).filter(x => !/date|tee/.test(x))).toEqual([]);
    for (const n of flat(r.nodes)) expect(n.raw).toBe(APP.slice(n.start, n.end));
    expect(says(APP, '/usr/bin/curl')).toMatch(/URL/);
    expect(says(APP, '%i')).toMatch(/instance/);
    expect(says(APP, '$MAINPID')).toMatch(/main process/);
    expect(says(APP, '-HUP')).toMatch(/settings/);
    expect(says(APP, '5')).toMatch(/5 seconds/);
    expect(says(APP, '512M')).toMatch(/512 MiB/);
  });
  it.each([
    ['[Service]\nExecStart=/bin/a | /bin/b', 'no shell'], ['[Service]\nExecStart=/bin/a > /tmp/x', 'append:'], ['[Service]\nExecStart=./a', 'full path'], ['[Service]\nExecStart=/bin/date +%F', '%%F'], ['[Service]\nExecStart=/bin/ls ~/x', '~'],
    ['[Service]\nType=simple\nExecStart=/bin/a\nExecStart=/bin/b', 'oneshot'], ['[Service]\nType=oneshot\nExecStart=/bin/a\nRestart=always', 'refuses'], ['[Service]\nUser=a', 'no `ExecStart='], ['[Service]\nType=dbus\nExecStart=/bin/a', 'BusName'],
    ['[Service]\nExecStart=/bin/a\nResart=always', 'Restart'], ['[Service]\nExecStart=/bin/a\nrestart=always', 'Restart='], ['[Service]\nExecStart=/bin/a\nOnCalendar=daily', '[Timer]'], ['[Service]\nExecStart=/bin/a\nMemoryMax=512MB', '512M'], ['[Service]\nExecStart=/bin/a\nRestart=yes', 'does not know'],
    ['[Service]\nExecStart=/bin/a\nRestartSec=5 # wait', 'comment'], ['[Service]\nExecStart=/bin/a\nStateDirectory=/var/lib/x', 'only a name'], ['[Service]\nExecStart=/bin/a\nWorkingDirectory=srv', 'full path'], ['[Service]\nExecStart=/bin/a\nEnvironment=A=b c', 'quotes'], ['[Service]\nExecStart=/bin/a\nNice=30', '-20 to 19'],
    ['After=network\n[Service]\nExecStart=/bin/a', 'network.target'], ['After=a.service, b.service\n[Service]\nExecStart=/bin/a', 'commas'], ['[Timer]\nPersistent=yes', 'no time'], ['[Timer]\nOnCalendar=0 9 * * *', 'cron'], ['[Socket]\nAccept=no', 'ListenStream'], ['[service]\nExecStart=/bin/a', '[Service]'], ['[Service]\nExecStart: /bin/a', '='],
  ])('finds the mistake in %j', (s, hint) => expect(errors(unit(s)).join(' ')).toContain(hint));
  it('warns about risky lines', () => {
    const all = (s: string) => explain(unit(s)).diagnostics.map(d => d.message).join(' ');
    expect(all('After=network-online.target\n[Service]\nExecStart=/bin/a')).toContain('Wants=network-online.target');
    expect(all('[Service]\nExecStart=/bin/a\nEnvironment=DB_PASSWORD=x')).toContain('LoadCredential');
    expect(all('[Service]\nExecStart=/bin/a\nMemoryLimit=1G')).toContain('MemoryMax');
    expect(all('[Timer]\nOnUnitActiveSec=1h')).toContain('OnBootSec');
    expect(all('[Service]\nExecStart=sudo /bin/a')).toContain('User=');
  });
  it.each([
    '[Service]\nExecStart=\nExecStart=/bin/a', '[Service]\nEnvironment=A=b "C=d e"', '[Service]\nType=oneshot\nExecStart=/bin/a\nExecStart=/bin/b', '[Service]\nExecStart=/bin/sh -c "a | b && c > /tmp/d"', '[Service]\nX-Own=1\n[X-Other]\nfoo=bar', '[Unit]\nConditionPathExists=|!/etc/x', '[Service]\nExecStart=/bin/a "x|y" http://h/?a=1&b=2', '[Service]\nWatchdogSec=3min\nLimitNOFILE=1024:65536\nSuccessExitStatus=143 SIGKILL', '[Mount]\nWhat=UUID=abc\nWhere=/mnt/x\nType=ext4',
    '[Service]\nExecStart=/usr/bin/a $OPTS ${X} %h/%i', '[Service]\nStandardOutput=append:/var/log/x\nUMask=0027\nKillSignal=SIGINT', '[Path]\nPathChanged=/srv/a b', '[Socket]\nListenStream=80\nListenStream=[::]:443\nListenDatagram=/run/x', '[Timer]\nOnCalendar=Mon..Fri 09:00 Europe/Berlin\nPersistent=true',
  ])('has no false alarm for %j', s => expect(explain(s, 'systemd').diagnostics.filter(d => d.severity !== 'info')).toEqual([]));
  it('has a text for every setting', () => {
    for (const [name, s] of Object.entries(SECTIONS)) for (const x of s.settings.values()) { expect(x.name, name).toMatch(/^[A-Z]\w+$/); expect(x.text, x.name).toMatch(/\.$/); }
    expect(SECTIONS.Service.settings.size).toBeGreaterThan(250);
  });
  it('stays fast and exact with strange input', () => {
    const start = Date.now();
    for (const s of ['[Service]\nExecStart='.padEnd(19000, 'a|b %% ${x} "'), '[Service]\nEnvironment='.padEnd(19000, 'A=b "c '), '[Timer]\nOnCalendar='.padEnd(19000, '1..2/3,'), '[Unit]\n'.padEnd(19000, 'a\\\n#\n'), '[Service]\n'.padEnd(19000, 'MemoryMax=1\r\n'), '[Unit]\n=x\n===\n[\n[]\n%']) { const r = explain(s, 'systemd'); for (const n of flat(r.nodes)) expect(n.raw).toBe(s.slice(n.start, n.end)); }
    expect(Date.now() - start).toBeLessThan(4000);
  });
});

describe('commands of systemd', () => {
  it('has them in the knowledge', () => { for (const c of ['systemctl', 'journalctl', 'systemd-analyze', 'systemd-run', 'run0', 'loginctl', 'timedatectl', 'hostnamectl', 'resolvectl', 'networkctl', 'coredumpctl', 'systemd-tmpfiles']) expect(lookup(c, 'bash'), c).toBeTruthy(); });
  it('reads names, times and settings', () => {
    expect(says('systemctl enable --now backup@home.timer', 'backup@home.timer')).toMatch(/template/);
    expect(says('journalctl -fu nginx', 'nginx')).toBe('Service `nginx`.');
    expect(says('journalctl -b -1 -p err', '-1')).toMatch(/Value for -b/);
    expect(says('journalctl -b -p err', 'err')).toMatch(/everything worse/);
    expect(says('systemd-analyze calendar "Mon 09:00"', '"Mon 09:00"')).toMatch(/Every Monday at 09:00/);
    expect(says('systemd-run -p MemoryMax=1G make', 'MemoryMax=1G')).toMatch(/1 GiB/);
    expect(explain('sudo journalctl --vacuum-time=2d').risks).toContain('data-loss');
    expect(explain('systemctl status nginx').risks).toEqual(['read-only']);
  });
  it.each([['journalctl nginx', '-u nginx'], ['systemctl nginx restart', 'systemctl restart nginx'], ['systemctl start app@', 'template'], ['sudo systemctl --user start app', 'root'], ['journalctl --since 1h', '-1h'], ['journalctl -p bad', 'level'], ['systemctl set-property a CPUQuota=50', '50%'], ['systemd-run --on-calendar="0 9 * * *" ls', 'cron']])('finds the mistake in %s', (s, hint) => expect(errors(s).join(' ')).toContain(hint));
  it('has no false alarm', () => { for (const s of ['journalctl _PID=1 + _UID=0', 'journalctl /usr/bin/bash', 'journalctl -u "$S" --since "$T"', 'systemctl start app@one', 'systemctl list-units "ng*"', 'systemctl', 'systemctl --user start app', 'systemctl status 123', 'systemd-run --on-active=5 ls']) expect(explain(s).diagnostics.filter(d => d.severity !== 'info'), s).toEqual([]); });
});

describe('toolbox', () => {
  const plan: Plan = { name: 'app', description: 'App 100%', command: '/usr/bin/node a.js', user: 'app', folder: '/srv/app', env: 'A=b\nexport B="c d"', when: 'boot', calendar: 'daily', every: '15min', restart: true, online: true, own: false, safe: true, memory: '1G' };
  const bad = (p: Plan) => writeUnits(p).files.flatMap(f => checkUnit(f.text, s => explain(s, 'bash'))).filter(x => x.severity !== 'info');
  it('writes files without mistakes', () => {
    const r = writeUnits(plan);
    expect(r.files.map(f => f.path)).toEqual(['/etc/systemd/system/app.service']);
    for (const l of ['Description=App 100%%', 'Environment="B=c d"', 'Restart=on-failure', 'WantedBy=multi-user.target']) expect(r.files[0].text).toContain(l);
    for (const p of [plan, { ...plan, when: 'calendar' as const }, { ...plan, when: 'repeat' as const, own: true }, { ...plan, when: 'manual' as const, command: `echo 'a' | wc > "$(date +%F)"` }]) expect(bad(p)).toEqual([]);
    expect(writeUnits({ ...plan, when: 'calendar' }).files[1].text).toContain('OnCalendar=daily\nPersistent=yes');
  });
  it('uses a shell only if needed', () => {
    expect(execLine('/bin/a "x|y" 5%')).toBe('/bin/a "x|y" 5%%');
    expect(execLine('a | b $X')).toBe("/bin/sh -c 'a | b $$X'");
    expect(execLine("a 'b' > c")).toBe(`/bin/sh -c "a 'b' > c"`);
  });
  it.each([{ name: '../x' }, { command: ' ' }, { command: 'a "b' }, { user: 'a b' }, { folder: 'srv' }, { env: 'x' }, { memory: '1GB' }, { name: 'a\nb' }, { description: 'a\n[Service]' }, { when: 'calendar' as const, calendar: '@daily' }, { when: 'repeat' as const, every: 'x' }])('refuses %j', x => expect(() => writeUnits({ ...plan, ...x })).toThrow());
  it.each([['*/15 9-17 * * 1-5', ['Mon..Fri *-*-* 09..17:00/15:00']], ['0 0 1 * 1', ['*-*-01 00:00:00', 'Mon *-*-* 00:00:00']], ['30 2 * * 0', ['Sun *-*-* 02:30:00']], ['0 9 1,15 jan-mar *', ['*-01..03-01,15 09:00:00']], ['@weekly', ['Sun *-*-* 00:00:00']]])('changes %s', (a, b) => expect(cronToTimer(a)).toEqual(b.map(x => `OnCalendar=${x}`)));
  it('refuses wrong times of cron', () => { for (const s of ['61 * * * *', '* * * *', '* * * * foo', '* * * * * ls', '*/0 * * * *']) expect(() => cronToTimer(s), s).toThrow(); });
  it('shows runs', () => expect(runs('daily', new Date('2026-12-25T10:00Z'), 1)).toMatchObject({ full: '*-*-* 00:00:00', times: [new Date('2026-12-26T00:00Z')] }));
});
