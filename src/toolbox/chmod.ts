import { applyMode, describe, fromLetters, octal, parseMode, readListing, readMode, readUmask, symbolic, withUmask, type Listing } from '../engine/mode';
export { describe, letters, octal, symbolic, withUmask } from '../engine/mode';

/** Reads `755`, `rwxr-xr-x`, `-rwxr-xr-x` or `u=rwx,go=rx`. */
export function anyMode(text: string): number {
  const t = text.trim(), plain = fromLetters(t) ?? readListing(t)?.mode;
  if (plain !== undefined) return plain;
  const c = t.length <= 200 ? parseMode(t) : undefined;
  if (!c) throw new Error((t.length <= 200 && readMode(t).error?.replace(/`/g, '"')) || 'Write a mode such as 755, rwxr-xr-x or u=rwx,go=rx.');
  return applyMode(c, 0, false, 0);
}

export interface Line { code: string; text: string }
const word = (s: string) => (/^[\w./:@%+=~-]+$/.test(s) && !s.startsWith('-') ? s : `${s.startsWith('-') ? './' : ''}'${s.replace(/'/g, `'\\''`)}'`);
/** Commands that set this mode. */
export function modeCommands(mode: number, target: string, folder: boolean): Line[] {
  const f = word(target.trim() || (folder ? 'folder' : 'file')), out: Line[] = [
    { code: `chmod ${octal(mode)} ${f}`, text: 'In digits.' }, { code: `chmod ${symbolic(mode)} ${f}`, text: 'In letters.' },
  ];
  if (folder) {
    const files = mode & 0o666;
    out.push({ code: `find ${f} -type d -exec chmod ${octal(mode)} {} +`, text: 'All folders inside.' }, { code: `find ${f} -type f -exec chmod ${octal(files)} {} +`, text: 'All files inside, without the right to execute.' });
  }
  return out;
}

/** Notes about a mode for one file or folder. */
export function modeNotes(mode: number, folder: boolean): string[] {
  const out: string[] = [];
  if (mode & 2 && !(folder && mode & 0o1000)) out.push(folder ? 'Everybody on this computer can add and delete files in this folder.' : 'Everybody on this computer can change this file.');
  if (folder) [['The owner', 6], ['The group', 3], ['Others', 0]].forEach(([who, k]) => { const n = mode >> (k as number) & 7; if (n & 6 && !(n & 1)) out.push(`${who} cannot enter this folder or use files in it: \`x\` is missing.`); });
  else if (mode & 0o4000) out.push('With setuid, the program runs with the rights of its owner. Linux ignores this for scripts.');
  if (!(mode & 0o400)) out.push(`The owner cannot read ${folder ? 'the names in this folder' : 'this file'}. The owner can change the mode again at any time.`);
  if ((mode >> 6 & 7) < (mode & 7) || (mode >> 3 & 7) < (mode & 7)) out.push('Others have more rights than the owner or the group. The first class that fits counts, also if a later one allows more.');
  return out;
}

export interface Step { text: string; mode: number }
/** What a change such as `u+x,go-w` makes of a mode, step by step. */
export function simulate(start: string, change: string, folder: boolean, mask: string): { from: number; to: number; steps: Step[] } {
  const c = change.length <= 200 ? parseMode(change.trim()) : undefined, um = parseMode(mask.trim());
  if (!c) throw new Error((change.length <= 200 && readMode(change.trim()).error?.replace(/`/g, '"')) || 'This change is too long.');
  if (!um || !/^[0-7]{1,4}$/.test(mask.trim())) throw new Error('The umask has three digits from 0 to 7, for example 022.');
  const from = anyMode(start), steps: Step[] = [];
  let mode = from;
  for (const x of c) { mode = applyMode([x], mode, folder, um[0].value); steps.push({ text: change.trim().slice(x.start, x.end), mode }); }
  return { from, to: mode, steps };
}

/** What new files and folders get. */
export function umaskResult(mask: string): { file: number; dir: number; text: string } {
  const t = mask.trim(), r = t.length <= 200 ? readUmask(t) : { text: '', error: 'This is too long.' };
  if (r.error || !/^[0-7]{1,4}$/.test(t)) throw new Error(r.error?.replace(/`/g, '"') ?? 'Write the umask in digits, for example 022.');
  return { ...withUmask(parseInt(t, 8)), text: r.text };
}

/** Lines of `ls -l`, each with its meaning. Other lines are left out. */
export function readList(text: string): { line: number; item: Listing; text: string; notes: string[] }[] {
  if (text.length > 200_000) throw new Error('This text is too long. The limit is 200,000 characters.');
  return text.split(/\r?\n/).flatMap((l, i) => {
    const item = readListing(l);
    if (!item) return [];
    const notes = item.type === 'file' || item.type === 'folder' ? modeNotes(item.mode, item.type === 'folder') : item.type === 'symbolic link' ? ['The permissions of the target count, not those of the link.'] : [];
    return [{ line: i + 1, item, text: describe(item.mode), notes: item.extra ? [...notes, item.extra] : notes }];
  });
}
