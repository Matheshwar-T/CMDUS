/** Writes commands that edit text: for GNU sed, the sed of macOS, Perl and PowerShell. It only makes text; nothing runs. */
export interface EditLine { name: string; env: 'bash' | 'powershell'; code: string; notes: string[] }
export const TASKS = {
  replace: 'Replace text', drop: 'Delete lines with a text', keep: 'Show only some lines', cut: 'Delete some lines', before: 'Add a line before a line', after: 'Add a line after lines with a text',
  comment: 'Put # before lines with a text', trim: 'Remove spaces at the end of lines', blank: 'Remove empty lines',
} as const;
export type Task = keyof typeof TASKS;
export interface Edit { task: Task; find: string; text: string; from: string; to: string; file: string; save: boolean }

/** The fields that a task uses. */
export const FIELDS: Record<Task, ('find' | 'text' | 'from' | 'to')[]> = { replace: ['find', 'text'], drop: ['find'], keep: ['from', 'to'], cut: ['from', 'to'], before: ['from', 'text'], after: ['find', 'text'], comment: ['find'], trim: [], blank: [] };

const sh = (s: string) => (/^[\w./:=@%+,-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`);
/** PowerShell reads curly quotes like straight ones, so each is doubled. */
const ps = (s: string) => `'${s.replace(/['‘’‚‛]/g, '$&$&')}'`;
/** `[|]` is the same as `|` in basic syntax, but nobody takes it for "or". */
const basic = (s: string, sign: string) => s.replace(/[\\.*[^$]/g, '\\$&').replace(/\|/g, '[|]').split(sign).join(`\\${sign}`);
const perl = (s: string) => s.replace(/[^\w\s\u0080-\uffff]/g, '\\$&');
const net = (s: string) => s.replace(/[\\^$.|?*+()[\]{}#]/g, '\\$&');

export function sedCommands(v: Edit): EditLine[] {
  const { task, find, text, save } = v, uses = FIELDS[task];
  let file = v.file.trim();
  if (!file) throw new Error('Enter a file name.');
  if ([find, text, file].some(x => /[\r\n\0]/.test(x))) throw new Error('Line breaks are not possible here.');
  if ([find, text, file].some(x => x.length > 2000)) throw new Error('This text is too long.');
  if (uses.includes('find') && !find) throw new Error('Enter the text to look for.');
  if ((task === 'before' || task === 'after') && !text) throw new Error('Enter the text of the new line.');
  if (file.startsWith('-')) file = `./${file}`;
  const from = v.from.trim(), to = v.to.trim() || from;
  if (uses.includes('from') && !/^[1-9]\d{0,8}$/.test(from)) throw new Error('The first line must be a number from 1.');
  if (uses.includes('to') && to !== '$') {
    if (!/^[1-9]\d{0,8}$/.test(to)) throw new Error('The last line must be a number or `$`.');
    if (Number(to) < Number(from)) throw new Error('The last line is before the first line.');
  }
  // A sign that is in neither text needs no backslashes.
  const sign = ['/', '|', '#', ','].find(s => !find.includes(s) && !text.includes(s)) ?? '/';
  const range = from === to ? from : `${from},${to}`, at = `/${basic(find, '/')}/`, line = text.replace(/\\/g, '\\\\');
  const script: Record<Task, string> = {
    replace: `s${sign}${basic(find, sign)}${sign}${text.replace(/[\\&]/g, '\\$&').split(sign).join(`\\${sign}`)}${sign}g`,
    drop: `${at}d`, keep: `${range}p`, cut: `${range}d`, before: `${from}i\\\n${line}`, after: `${at}a\\\n${line}`, comment: `${at}s/^/# /`, trim: 's/[[:space:]]*$//', blank: '/^[[:space:]]*$/d',
  };
  const quiet = task === 'keep' ? '-n ' : '', gnu = script[task].replace(/^([^\n]*[ia]\\)\n/, '$1'), name = sh(file);
  const mark = perl(find), said = text.replace(/[\\"$@]/g, '\\$&'), end = to === '$' ? 'eof' : to, span = from === to ? `$. == ${from}` : to === '$' ? `$. >= ${from}` : `${from}..${end}`;
  const own: Record<Task, [string, string]> = {
    replace: ['-pe', `s/${mark}/${text.replace(/[\\$@/]/g, '\\$&')}/g`], drop: ['-ne', `print unless /${mark}/`], keep: ['-ne', `print if ${span}`], cut: ['-ne', `print unless ${span}`],
    before: ['-pe', `print "${said}\\n" if $. == ${from}`], after: ['-pe', `$_ .= "${said}\\n" if /${mark}/`], comment: ['-pe', `s/^/# / if /${mark}/`], trim: ['-pe', 's/[ \\t\\r]+$//'], blank: ['-ne', 'print if /\\S/'],
  };
  const read = `Get-Content ${/[[\]*?`]/.test(file) ? '-LiteralPath ' : ''}${ps(file)}`, all = `@(${read})`, each = `(${read}) | ForEach-Object`, n = '$_.ReadCount', hit = net(find);
  const inside = from === to ? `${n} -eq ${from}` : to === '$' ? `${n} -ge ${from}` : `${n} -ge ${from} -and ${n} -le ${to}`, outside = from === to ? `${n} -ne ${from}` : to === '$' ? `${n} -lt ${from}` : `${n} -lt ${from} -or ${n} -gt ${to}`;
  const shell: Record<Task, string> = {
    replace: `${all} -creplace ${ps(hit)}, ${ps(text.replace(/\$/g, '$$$$'))}`, drop: `${all} -cnotmatch ${ps(hit)}`, keep: `(${read}) | Where-Object { ${inside} }`, cut: `(${read}) | Where-Object { ${outside} }`,
    before: `${each} { if (${n} -eq ${from}) { ${ps(text)} }; $_ }`, after: `${each} { $_; if ($_ -cmatch ${ps(hit)}) { ${ps(text)} } }`, comment: `${all} -creplace ${ps(`^(?=.*${hit})`)}, '# '`, trim: `${all} -replace '\\s+$', ''`, blank: `${all} -match '\\S'`,
  };
  return [
    { name: 'GNU sed (Linux, Git Bash)', env: 'bash', code: `sed ${save ? '-i ' : ''}${quiet}'${gnu.replace(/'/g, "'\\''")}' ${name}`, notes: [] },
    { name: 'sed of macOS and BSD', env: 'bash', code: `sed ${save ? "-i '' " : ''}${quiet}'${script[task].replace(/'/g, "'\\''")}' ${name}`, notes: task === 'before' || task === 'after' ? ['Here, the new line must stand in a line of its own.'] : [] },
    { name: 'Perl', env: 'bash', code: `perl ${save ? '-i ' : ''}${own[task][0]} '${own[task][1].replace(/'/g, "'\\''")}' ${name}`, notes: ['Works the same on Linux and macOS.'] },
    { name: 'PowerShell', env: 'powershell', code: shell[task] + (save ? ` | Set-Content ${/[[\]*?`]/.test(file) ? '-LiteralPath ' : ''}${ps(file)}` : ''), notes: save ? ['Windows PowerShell 5.1 can change the encoding of the file. With letters such as `ä`, add `-Encoding utf8` to both commands.'] : [] },
  ];
}
