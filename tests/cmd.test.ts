import { describe, expect, it } from 'vitest';
import sheets from '../data/cheatsheets.json';
import { cmdVariable } from '../src/engine/cmd';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { CORE } from '../src/knowledge/core';
import { escapeBatch, textToBatch } from '../src/toolbox/batch';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const unknown = (s: string, env: 'cmd' | 'powershell' = 'cmd') => flat(explain(s, env).nodes).filter(n => n.confidence === 'unknown').map(n => n.raw);
const messages = (s: string) => explain(s, 'cmd').diagnostics.map(d => d.message);
const text = (s: string, raw: string) => flat(explain(s, 'cmd').nodes).find(n => n.raw === raw)?.explanation ?? '';
const exact = (s: string) => { for (const n of flat(explain(s, 'cmd').nodes)) if (n.raw !== s.slice(n.start, n.end)) throw new Error(`${n.raw} is not the source`); };

const COMMANDS = [
  'dir /a:h /o-d /t:w', 'copy /b a+b c', 'xcopy a b /s/e /d:1-2-2024 /exclude:x.txt', 'robocopy a b /mir /xf *.tmp *.log /xd .git /r:2 /mt', 'del /f /q /a:h x.tmp', 'rd /s /q old', 'mklink /j a b',
  'attrib +h -r a.txt /s', 'more +5 a.txt', 'fc /lb20 a b', 'sort /+3 /r a.txt', 'findstr /s /i /c:"hello world" *.txt', 'type a.txt | find /i /c "x"', 'icacls C:\\d /grant Ann:(OI)(CI)M /t', 'cipher /w:C:\\', 'expand a.cab -f:* C:\\x',
  'tasklist /fi "imagename eq x.exe" /fo csv /nh', 'taskkill /f /im x.exe', 'schtasks /create /tn "Backup" /tr C:\\b.bat /sc daily /st 09:00', 'schtasks /delete /tn Backup /f', 'sc create MySvc binPath= "C:\\s.exe" start= auto', 'sc \\\\srv query state= all',
  'reg add HKCU\\Software\\App /v Name /t REG_SZ /d "x" /f', 'reg query HKLM\\Software /s /f x', 'net user ann * /add', 'net use * \\\\s\\x /persistent:yes', 'net localgroup Administrators ann /add', 'net stop spooler',
  'netstat -ano', 'netstat /ano', 'nslookup -type=mx x.com 1.1.1.1', 'route add 10.0.0.0 mask 255.0.0.0 10.1.1.1', 'arp -a', 'tracert -d x.com', 'ping -n 4 -l 100 x.com', 'ipconfig /flushdns',
  'netsh advfirewall firewall add rule name="Web 80" dir=in action=allow protocol=TCP localport=80', 'netsh wlan show profile name="Home" key=clear', 'netsh interface ip set address "Ethernet" static 192.168.1.5 255.255.255.0 192.168.1.1',
  'powercfg /h off', 'powercfg -batteryreport /output x.html', 'wevtutil qe System /c:5 /rd:true /f:text', 'certutil -hashfile a.iso SHA256', 'bcdedit /set {current} safeboot minimal', 'dism /online /cleanup-image /restorehealth', 'sfc /scannow', 'w32tm /query /status',
  'forfiles /p C:\\l /s /m *.log /d -30 /c "cmd /c del @path"', 'runas /user:Administrator "cmd /k dir"', 'shutdown /r /t 0 /c "Update"', 'choice /c yn /m "Go on?"', 'timeout /t 5 /nobreak >nul', 'for /?', 'if /?',
];

describe('Windows commands', () => {
  it.each(COMMANDS)('explains %s', s => {
    expect(unknown(s)).toEqual([]);
    expect(messages(s)).toEqual([]);
    exact(s);
  });

  it('reads the switches of Windows programs in PowerShell too', () => {
    for (const s of ['robocopy a b /mir /r:2', 'taskkill /im x.exe /f', 'ipconfig /all', 'netstat -ano']) expect(unknown(s, 'powershell'), s).toEqual([]);
  });

  it('does not hide the aliases of PowerShell', () => {
    for (const n of ['sort', 'where', 'sc', 'fc', 'start', 'type', 'copy', 'move', 'del']) expect(CORE.filter(c => c.name === n && c.category === 'windows-cmd' && c.envs.includes('powershell')), n).toEqual([]);
  });

  it('warns about commands that delete or show secrets', () => {
    for (const s of ['robocopy a b /mir', 'rd /s /q x', 'format e: /q', 'cipher /w:C:\\', 'reg delete HKCU\\X /f', 'diskpart']) expect(explain(s, 'cmd').risks, s).toContain('data-loss');
    expect(explain('netsh wlan show profile name=x key=clear', 'cmd').risks).toContain('privacy');
    expect(explain('robocopy /?', 'cmd').risks).toEqual(['read-only']);
  });

  it('marks unknown switches', () => {
    expect(unknown('robocopy a b /nope')).toEqual(['/nope']);
    expect(unknown('ipconfig /nope')).toEqual(['/nope']);
  });

  it('explains what start opens', () => {
    expect(messages('start "C:\\a b\\x.exe"')).toEqual([expect.stringContaining('takes the quoted text as the title')]);
    expect(messages('start "" "C:\\a b\\x.exe"')).toEqual([]);
    expect(text('start https://x.com', 'https://x.com')).toContain('usual program');
    expect(unknown('start /wait "" ping /n 1 x.com')).toEqual([]);
  });

  it('explains the command line inside cmd /c', () => {
    for (const s of ['cmd /c dir /s', 'cmd /c "dir /s & cls"']) { expect(text(s, '/s')).toContain('subdirectories'); exact(s); }
    expect(unknown('cmd /c "dir /s"', 'powershell')).toEqual([]);
    exact('cmd /c "'.repeat(9) + 'dir' + '"'.repeat(9));
  });
});

const SCRIPT = `@echo off
setlocal EnableDelayedExpansion
set "count=0"
if "%~1"=="" (
  echo Usage: %~nx0 folder
  exit /b 1
) else (
  echo OK
)
for /r "%~1" %%f in (*.log) do (
  set /a count+=1
  call :show "%%~nxf" !count!
)
for /f "usebackq tokens=1,2 delims=," %%a in ("list.csv") do echo %%a %%b
for /f "delims=" %%d in ('dir /b ^| find "x"') do echo %%d
for /l %%n in (1,1,5) do echo %%n
if not defined count goto :eof
if %count% geq 3 echo Many
exit /b 0

:show
echo %2: %~1
exit /b
`;

describe('batch files', () => {
  it('reads a whole script without a false alarm', () => {
    expect(messages(SCRIPT)).toEqual([]);
    expect(unknown(SCRIPT)).toEqual([]);
    exact(SCRIPT);
    expect(explain(SCRIPT).env).toBe('cmd');
  });

  it('describes variables', () => {
    expect(cmdVariable('%name:~0,3%')).toContain('3');
    expect(cmdVariable('%~dp0')).toMatch(/folder|drive/i);
    expect(cmdVariable('%a:b=c%')).toContain('Replaces');
    expect(cmdVariable('%%~nxf')).toMatch(/name/i);
  });

  it.each([
    ['cd C:\\x', '/d'],
    ['set x = 5', 'space'],
    ['if a=b echo c', '=='],
    ['if exist a del a else echo b', 'parentheses'],
    ['if exist a (del a)\nelse echo b', 'same line'],
    ['(\nset q=1\necho %q%\n)', 'q'],
    ['for %f in (*.txt) do echo %f\necho done', '%%'],
    ['goto nowhere\necho x', 'no label'],
    ['call :a\n:a\necho x', 'exit /b'],
    ['if exist a (\necho x', 'closing parenthesis'],
    ['del "x', 'quote'],
    ['set /a n=08', 'octal'],
    ['if errorlevel 0 echo x', 'errorlevel'],
    ['find hello a.txt', 'double quotes'],
    ['(\n:: note\necho x\n)', 'rem'],
    ['@echo off\necho !x!', 'EnableDelayedExpansion'],
  ])('finds the mistake in %j', (s, part) => {
    expect(messages(s).join(' ').toLowerCase()).toContain(part.toLowerCase());
    exact(s);
  });

  it('is detected', () => {
    for (const s of ['@echo off\npause', 'for %%f in (*.txt) do echo %%f', 'if exist a.txt del a.txt', 'netstat -ano', 'start "" x.pdf', 'net user', 'sc query wuauserv', 'powercfg -batteryreport']) expect(explain(s).env, s).toBe('cmd');
    for (const s of ['if [ -f x ]; then echo a; fi', 'for f in *.txt; do echo "$f"; done', 'netstat -tulpn', 'ping -c 4 x.com']) expect(explain(s).env, s).toBe('bash');
  });

  it.each(['(', '%', '!', '^', '"', '%%~', 'if ', 'for /f ', 'set /a (', ':a\n', 'cmd /c "', '&|', 'call :a\n:a\n', 'a/b/c '])('stays exact and fast with many %j', s => {
    const t = performance.now();
    exact(s.repeat(1500));
    expect(performance.now() - t).toBeLessThan(3000);
  });

  it('has a cheat sheet without mistakes', () => {
    const sheet = sheets.find(s => s.id === 'cmd')!;
    for (const s of sheet.sections) for (const b of s.blocks as { type: string; code?: string; whole?: boolean; rows?: string[][] }[]) {
      for (const c of b.rows?.map(r => r[0]) ?? (b.whole ? [b.code!] : b.code?.split('\n') ?? [])) {
        expect(unknown(c).filter(x => !/^(git|build\.bat|notepad)$/.test(x)), c).toEqual([]);
        expect(explain(c, 'cmd').diagnostics.filter(d => d.severity !== 'info'), c).toEqual([]);
      }
    }
  });
});

describe('text to batch file', () => {
  it('escapes signs with a meaning', () => {
    expect(escapeBatch('a & b > 20% "x" ^ (y)')).toBe('a ^& b ^> 20%% ^"x^" ^^ ^(y^)');
    expect(textToBatch('one\n\ntwo!\n', 'a b.txt')).toBe('@echo off\nsetlocal DisableDelayedExpansion\n> "a b.txt" (\n  echo(one\n  echo(\n  echo(two!\n)\n'.replaceAll('\n', '\r\n'));
    expect(textToBatch('é', 'a.txt')).toContain('chcp 65001');
  });
  it('rejects what it cannot write', () => {
    for (const f of ['', 'a"b', 'a>b', 'a\nb']) expect(() => textToBatch('x', f), f).toThrow();
    expect(() => textToBatch('a\u0007', 'x')).toThrow();
    expect(() => textToBatch('x'.repeat(9000), 'x')).toThrow('too long');
  });
});
