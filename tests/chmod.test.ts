import { describe, expect, it } from 'vitest';
import cheats from '../data/cheatsheets.json';
import { explain } from '../src/engine/explain';
import { READERS, applyMode, fromLetters, letters, octal, parseMode, readListing, symbolic } from '../src/engine/mode';
import type { SyntaxNode } from '../src/engine/types';
import { anyMode, modeCommands, modeNotes, readList, simulate, umaskResult } from '../src/toolbox/chmod';

const flat = (n: SyntaxNode[]): SyntaxNode[] => n.flatMap(x => [x, ...flat(x.children)]);
const sh = (s: string) => { const r = explain(s, 'bash'); for (const n of flat(r.nodes)) expect(n.raw).toBe(s.slice(n.start, n.end)); return r; };
const text = (s: string, raw: string) => flat(sh(s).nodes).filter(n => n.raw === raw).map(n => n.explanation).join(' | ');
const said = (s: string, level = /error|warning/) => sh(s).diagnostics.filter(d => level.test(d.severity)).map(d => d.message).join(' | ');

describe('modes like GNU chmod', () => {
  // Results of chmod 8.32 from GNU, printed by `chmod -v`: umask, folder, mode, before, after.
  const REAL: [string, boolean, string, string, string][] = [
    ['022', false, 'u=rw,g=r,o=,+x', '644', '751'], ['022', false, '+w', '444', '644'], ['077', false, '+x', '644', '744'], ['022', true, '755', '2755', '2755'], ['022', true, '00755', '2755', '755'],
    ['022', false, 'a+X', '644', '644'], ['022', true, 'a+X', '644', '755'], ['022', false, 'u=rwx,g=sx,o=w,g=u', '644', '772'], ['022', false, 'u=rwx,go=,o=t', '644', '1700'], ['022', false, '=755', '4644', '755'], ['022', false, '-022', '666', '644'], ['022', false, 'u+t', '644', '644'], ['022', false, 'o+s', '644', '644'],
  ];
  it.each(REAL)('umask %s, folder %s: %s on %s', (mask, dir, mode, before, after) => { expect(octal(applyMode(parseMode(mode)!, parseInt(before, 8), dir, parseInt(mask, 8)))).toBe(after); });
  it('refuses what chmod refuses', () => {
    for (const s of ['888', '77777', 'u+rwz', 'a', 'u+rw,g', '=6755,755', 'u=7', '', ',u+x', 'u+ug', 'rwxr-xr-x', '+x ']) expect([s, parseMode(s)]).toEqual([s, undefined]);
    for (const s of ['0', '7', '07777', 'u=', '+', 'ug=o', 'u+x-w=r', '-644', 'a=rwxXst']) expect([s, !!parseMode(s)]).toEqual([s, true]);
  });
  it('changes between digits and letters without loss', () => {
    for (let m = 0; m <= 0o7777; m++) if (fromLetters(letters(m)) !== m || applyMode(parseMode(symbolic(m))!, 0) !== m || applyMode(parseMode(octal(m))!, 0) !== m) throw new Error(octal(m));
    expect([letters(0o755), letters(0o4644), letters(0o2775), letters(0o1777), symbolic(0o755), symbolic(0o777)]).toEqual(['rwxr-xr-x', 'rwSr--r--', 'rwxrwsr-x', 'rwxrwxrwt', 'u=rwx,go=rx', 'a=rwx']);
  });
});

describe('explaining permissions', () => {
  it('explains digits and letters', () => {
    expect(text('chmod 1750 d', '1750')).toContain('owner read, write and execute; group read and execute; others nothing. Also: sticky bit');
    expect(text('chmod 640 f', '4')).toBe('Group: read.');
    expect(text('chmod u+x,go-w f', 'go-w')).toBe('Takes write away from the group and others.');
    expect(text('chmod g=u f', 'g=u')).toContain('the same rights as the owner');
    expect(text('chmod -R -x+X d', '-x')).toContain('Takes execute away');
    expect(text('chmod -x f', 'f')).toContain('File or folder');
  });
  it('knows words that take the place of the mode', () => {
    expect(text('chmod --reference=a b', 'b')).toContain('File or folder');
    expect(text('chmod +a "group:dev allow read,delete" f', '"group:dev allow read,delete"')).toContain('Allows the group `dev`: read, delete it.');
    expect(text('chmod -N f', 'f')).toContain('File or folder');
    expect(said('chmod --reference=a b; chmod -N f; chmod $M f; chmod {{mode}} f; chmod "$1" f')).toBe('');
  });
  it('finds mistakes', () => {
    const cases: [string, RegExp][] = [
      ['chmod 888 f', /0 to 7/], ['chmod rwxr-xr-x f', /`755` or `u=rwx,go=rx`/], ['chmod run.sh +x', /^The mode comes before the file: `chmod \+x run.sh`\.$/], ['chmod ux f', /`u\+x`/], ['chmod -r 755 d', /`-R`/], ['chmod 75 f', /`075`/], ['chmod u+x, f', /comma/],
      ['chmod 777 f', /Everybody/], ['chmod o+w f', /Everybody/], ['chmod -R 644 d', /`u=rwX,go=rX`/], ['chmod -R 700 /etc', /no undo/], ['chmod 644 ~/.ssh/id_rsa', /`600`/], ['chmod 4755 a.sh', /ignores setuid/],
      ['chown a.b f', /`a:b`/], ['chown -R me /usr', /no undo/], ['umask 755', /from you too/], ['umask 000', /everybody/], ['umask 099', /0 to 7/], ['find . -perm +222', /`-perm \/222`/], ['setfacl -m u:a f', /rights at the end/], ['setfacl -x u:a:rw f', /`u:a`/], ['setfacl -m u:a:rq f', /not an entry/],
      ['chattr +E f', /lsattr/], ['chattr +q f', /not an attribute/], ['setcap cap_foo=+ep f', /not a capability/], ['mkdir -m 999 d', /0 to 7/], ["stat -c '%q' f", /not a value/],
    ];
    for (const [s, m] of cases) expect([s, said(s)]).toEqual([s, expect.stringMatching(m)]);
    expect(said('chmod -R 755 d', /info/)).toContain('`chmod -R u=rwX,go=rX`');
    expect(sh('chmod -R 777 /').risks).toContain('data-loss');
  });
  it('is silent about good commands', () => {
    for (const s of ['chmod 644 f', 'chmod -R u=rwX,go=rX d', 'chmod -R g+w d', 'chmod 1777 d', 'chmod 600 ~/.ssh/id_rsa', 'chmod 644 ~/.ssh/id_rsa.pub', 'chmod 400 a.pem', 'chown -R a:b /var/www/x', 'umask 022', 'umask', 'umask -S', 'umask u=rwx,g=rx,o=', 'find . -perm -u=x', 'setfacl -m u::rwx,g:a:r-x,m::rx,o:- d', 'setfacl -d -m d:u:a:7 d', 'setfacl -x g:a,m f', 'chattr -i f', 'setcap cap_net_raw,cap_net_admin=eip f', 'setcap -r f', 'install -Dm755 a b', "stat -c '%a %n' f", 'stat -f %Lp f', 'stat -f -c %T /']) expect([s, said(s)]).toEqual([s, '']);
  });
  it('explains owners, attributes and the values of stat', () => {
    expect(text('chown www:www f', 'www:www')).toContain('New group: the group `www`');
    expect(text('chown me: f', 'me:')).toContain('login group');
    expect(text('chattr +i f', '+i')).toContain('nobody can change');
    expect(text("stat -c '%a' f", '%a')).toBe('Permissions in digits.');
    expect(text('stat -f -c %T /', '%T')).toContain('Type of the file system');
    expect(text('umask 027', '027')).toContain('`rw-r-----` (640), new folders `rwxr-x---` (750)');
    expect(sh('umask').risks).toEqual(['read-only']);
  });
  it('points to icacls on Windows', () => { expect(explain('chmod +x a.sh', 'powershell').diagnostics.map(d => d.message).join()).toContain('icacls'); });
  it('stays fast with odd input', () => {
    const t = performance.now(), long = [',u+x'.repeat(4000), '+'.repeat(15000), 'u'.repeat(15000), 'u+rwxXst'.repeat(1800), ' : '.repeat(5000), 'a '.repeat(7000), 'u:a:'.repeat(4000), '%'.repeat(15000), '%-'.repeat(7000), 'cap_a,'.repeat(2500), '7'.repeat(15000)];
    for (const s of long) { for (const read of Object.values(READERS)) read(s); readListing(s); explain(`chmod ${s} f`, 'bash'); }
    expect(performance.now() - t).toBeLessThan(5000);
  });
});

describe('permissions in the toolbox', () => {
  it('reads every form of a mode', () => {
    for (const s of ['755', '0755', 'rwxr-xr-x', '-rwxr-xr-x', 'u=rwx,go=rx', ' 755 ']) expect(anyMode(s)).toBe(0o755);
    expect(() => anyMode('999')).toThrow('0 to 7');
  });
  it('writes commands', () => {
    expect(modeCommands(0o750, "my dir's", true).map(x => x.code)).toEqual(["chmod 750 'my dir'\\''s'", "chmod u=rwx,g=rx,o= 'my dir'\\''s'", "find 'my dir'\\''s' -type d -exec chmod 750 {} +", "find 'my dir'\\''s' -type f -exec chmod 640 {} +"]);
    for (const x of modeCommands(0o644, '-x', false)) expect(x.code).toContain("./'-x'");
    expect(modeNotes(0o644, false)).toEqual([]);
    expect(modeNotes(0o644, true)).toHaveLength(3);
  });
  it('tries a change step by step', () => {
    const r = simulate('644', 'u+x,g=u,o-r', false, '022');
    expect(r.steps.map(x => octal(x.mode))).toEqual(['744', '774', '770']);
    expect(simulate('444', '+w', false, '022').to).toBe(0o644);
    expect(() => simulate('644', 'u*x', false, '022')).toThrow();
    expect(() => simulate('644', 'u+x', false, '9')).toThrow('umask');
  });
  it('calculates the umask', () => { expect(umaskResult('027')).toMatchObject({ file: 0o640, dir: 0o750 }); expect(() => umaskResult('u=rwx')).toThrow(); });
  it('reads ls -l of Linux and macOS', () => {
    const r = readList('total 8\ndrwxrwxrwt 12 root root 4096 Dec 24 10:00 tmp\n-rw-r--r--@ 1 anna staff 12 Feb  6  2024 a b.txt\ncrw-rw-rw- 1 root root 1, 3 Dec 24 10:00 null\n-rw-r--r--. 1 a b 5 2026-12-24 10:00 x\nlrwxrwxrwx 1 a b 5 Dec 24 10:00 l -> x\n-rwxr-x---');
    expect(r.map(x => [x.line, x.item.type, octal(x.item.mode), x.item.owner, x.item.name])).toEqual([[2, 'folder', '1777', 'root', 'tmp'], [3, 'file', '644', 'anna', 'a b.txt'], [4, 'character device', '666', 'root', 'null'], [5, 'file', '644', 'a', 'x'], [6, 'symbolic link', '777', 'a', 'l -> x'], [7, 'file', '750', undefined, undefined]]);
    expect(r[0].notes).toEqual([]);
    expect(r[1].notes.join()).toContain('extended attributes');
  });
  it('has a cheat sheet without mistakes', () => {
    for (const x of cheats.find(c => c.id === 'chmod')!.sections as { env?: string; title: string; blocks: { type: string; code?: string }[] }[]) for (const b of x.blocks) if (b.code && !x.env) for (const l of b.code.split('\n')) expect([l, said(l)]).toEqual([l, '']);
  });
});
