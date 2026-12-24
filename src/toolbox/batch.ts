/** Text → batch file that writes this text to a file. */

/** Escapes a line for `echo` in a batch file, so that Windows prints exactly this text. */
export const escapeBatch = (line: string): string => line.replace(/%/g, '%%').replace(/[\^&|<>()"]/g, '^$&');

/** The lines end in CRLF: with LF alone, cmd.exe misreads files that have letters such as é. */
export function textToBatch(text: string, file: string): string {
  const name = file.trim();
  // eslint-disable-next-line no-control-regex
  if (!name || /["<>|?*\u0000-\u001f]/.test(name)) throw new Error('Enter a file name without the signs " < > | ? *');
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map((line, i) => {
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u0008\u000b-\u001f]/.test(line)) throw new Error(`Line ${i + 1} has a control character, which a batch file cannot print.`);
    const out = `  echo(${escapeBatch(line)}`;
    if (out.length > 8000) throw new Error(`Line ${i + 1} is too long. Windows allows about 8,000 characters.`);
    return out;
  });
  const unicode = /[^\u0000-\u007f]/.test(text + name);
  return ['@echo off', 'setlocal DisableDelayedExpansion', ...(unicode ? ['chcp 65001 > nul'] : []), `> "${name.replace(/%/g, '%%')}" (`, ...lines, ')', ''].join('\r\n');
}
