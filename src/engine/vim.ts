/**
 * Explainer for Vim: commands after `:`, keys of Normal mode, vimrc files, Vim script and Vim9 script.
 * The text is only read, never run. Names that are not in the tables stay unknown.
 */
import { Builder, code, type Out } from './builder';
import { lua } from './lua';
import { MAX_DEPTH } from './script';
import type { SyntaxNode } from './types';
import { COMMANDS, EVENTS, FUNCTIONS, OPTIONS } from './vimdata';
import { IN_COMMAND, IN_INSERT, INSERT, LINE_MOVES, MOVES, MOVE_CHAR, NOTATION, OPERATORS, SIMPLE, WINDOW, WITH_CHAR, keyName, normal, objectText } from './vimkeys';

type Node = SyntaxNode | undefined;
const rows = (s: string) => s.trim().split('\n').map(l => { const k = l.indexOf('|'); return [l.slice(0, k), l.slice(k + 1)] as const; });

interface Cmd { name: string; text: string }
const FULL = new Map<string, Cmd>(), SHORT = new Map<string, Cmd>();
for (const [k, text] of rows(COMMANDS)) {
  const min = k.indexOf('['), name = k.replace(/[[\]]/g, ''), cmd = { name, text };
  FULL.set(name, cmd);
  if (min > 0) for (let n = min; n < name.length; n++) if (!SHORT.has(name.slice(0, n))) SHORT.set(name.slice(0, n), cmd);
}
const command = (w: string) => FULL.get(w) ?? SHORT.get(w);

interface Opt { name: string; type: string; text: string }
const OPTS = new Map<string, Opt>();
for (const [k, text] of rows(OPTIONS)) { const [names, type] = k.split(':'), name = names.split('/')[0]; for (const n of names.split('/')) OPTS.set(n, { name, type, text }); }
const FUNCS = new Map(rows(FUNCTIONS));
const EVENT = new Map(rows(EVENTS).map(([k, t]) => [k.toLowerCase(), t]));

/** Common values of options. */
const VALUES: Record<string, Record<string, string>> = {
  mouse: { a: 'the mouse works in all modes', '': 'the mouse is off' }, background: { dark: 'colors for a dark background', light: 'colors for a light background' },
  clipboard: { unnamedplus: 'the clipboard of the system', unnamed: 'the selection of X11, or the clipboard on Windows and macOS' },
  foldmethod: { manual: 'by hand with `zf`', indent: 'by the indent', expr: 'by the expression in `foldexpr`', marker: 'by signs such as `{{{`', syntax: 'by syntax rules', diff: 'text without changes' },
  laststatus: { 0: 'never', 1: 'only with two or more windows', 2: 'always', 3: 'one line for all windows (Neovim)' }, showtabline: { 0: 'never', 1: 'only with two or more tab pages', 2: 'always' },
  signcolumn: { yes: 'always', no: 'never', auto: 'only if there are signs', number: 'in the column of the line numbers' }, backspace: { indent: 'the indent', eol: 'line breaks', start: 'text from before Insert mode', nostop: 'text from before Insert mode, also with Ctrl+W and Ctrl+U' },
  virtualedit: { all: 'everywhere', block: 'in a block selection', insert: 'in Insert mode', onemore: 'one character after the end of the line' }, fileformat: { unix: 'lines end with `\\n`', dos: 'lines end with `\\r\\n`', mac: 'lines end with `\\r`' },
  completeopt: { menu: 'shows a menu', menuone: 'shows the menu also for one match', noselect: 'selects nothing at first', noinsert: 'inserts nothing until you choose', preview: 'shows details in the preview window', popup: 'shows details in a popup window', longest: 'inserts only the part that all matches share', fuzzy: 'finds similar words too' },
  wildmode: { longest: 'completes the part that all matches share', full: 'completes the next full match', list: 'shows all matches', lastused: 'puts the last used buffer first' }, inccommand: { split: 'shows changes in a window too', nosplit: 'shows changes in the text' },
  bufhidden: { hide: 'keeps it', wipe: 'removes it fully', delete: 'removes it from the list', unload: 'removes it from memory' }, belloff: { all: 'all events' }, conceallevel: { 0: 'shows it normally', 1: 'shows one sign for it', 2: 'hides it, or shows its own sign', 3: 'hides it fully' },
};
const SIGNS: Record<string, string> = { tab: 'tabs', trail: 'spaces at the end of a line', eol: 'the end of the line', nbsp: 'spaces that do not break', space: 'spaces', extends: 'text that goes on at the right', precedes: 'text that goes on at the left', multispace: 'several spaces', lead: 'spaces at the start', vert: 'the line between windows', fold: 'the rest of a closed fold', diff: 'deleted lines in diff mode', eob: 'empty lines after the file' };

const SCOPES: Record<string, string> = { g: 'global', b: 'of the buffer', w: 'of the window', t: 'of the tab page', s: 'of this script', l: 'of this function', a: 'argument of the function', v: 'set by Vim' };
const KNOWN_VARS: Record<string, string> = {
  mapleader: 'The key that `<leader>` stands for.', 'g:mapleader': 'The key that `<leader>` stands for.', maplocalleader: 'The key that `<localleader>` stands for.', 'g:maplocalleader': 'The key that `<localleader>` stands for.', 'g:colors_name': 'Name of the color scheme.', 'g:loaded_netrw': 'Any value here stops the file explorer netrw from loading.', 'g:loaded_netrwPlugin': 'Any value here stops the file explorer netrw from loading.',
  'g:netrw_banner': 'Whether the file explorer netrw shows its header.', 'g:netrw_liststyle': 'How the file explorer netrw shows files. 3 is a tree.', 'g:netrw_winsize': 'Size of a new window of the file explorer netrw, in percent.', 'v:true': 'True.', 'v:false': 'False.', 'v:null': 'No value.', 'v:val': 'The current item.', 'v:key': 'The key or number of the current item.', 'v:count': 'The number typed before the command.', 'v:count1': 'The number typed before the command, or 1.', 'v:lnum': 'The line for which an expression runs.',
  'v:exception': 'The caught error.', 'v:errmsg': 'The last error message.', 'v:shell_error': 'Result of the last shell command. 0 is success.', 'v:version': 'Version of Vim, e.g. 901 for 9.1.', 'v:register': 'The register of the current command.', 'v:servername': 'Name of this Vim server.', 'v:progname': 'Name of the program.', 'v:event': 'Data about the event.', 'v:searchforward': 'Direction of the search: 1 is forward.', 'v:oldfiles': 'Files that were edited before.', 'v:insertmode': 'Kind of Insert mode.', 'v:foldstart': 'First line of the fold.', 'v:foldend': 'Last line of the fold.', 'v:foldlevel': 'Level of the fold.', 'v:throwpoint': 'Place of the caught error.', 'v:argv': 'Arguments that Vim was started with.', 'v:lua': 'Way to call Lua functions (Neovim).',
  'a:000': 'List of the extra arguments.', 'a:0': 'Number of extra arguments.', 'a:1': 'First extra argument.', 'a:firstline': 'First line of the range.', 'a:lastline': 'Last line of the range.', true: 'True.', false: 'False.', null: 'No value.', this: 'This object.',
};
const OPS: Record<string, string> = {
  '==': 'Equal. For texts, `ignorecase` decides about capital letters.', '==#': 'Equal, with the same capital letters.', '==?': 'Equal, without looking at capital letters.', '!=': 'Not equal.', '!=#': 'Not equal. Capital letters matter.', '!=?': 'Not equal, without looking at capital letters.', '=~': 'Matches the pattern.', '=~#': 'Matches the pattern. Capital letters matter.', '=~?': 'Matches the pattern, without looking at capital letters.', '!~': 'Does not match the pattern.', '!~#': 'Does not match the pattern. Capital letters matter.', '!~?': 'Does not match the pattern, without looking at capital letters.',
  '<': 'Less than.', '>': 'Greater than.', '<=': 'Less than or equal.', '>=': 'Greater than or equal.', '&&': 'And: both must be true.', '||': 'Or: one must be true.', '!': 'Not.', '+': 'Adds.', '-': 'Subtracts, or a negative number.', '*': 'Multiplies.', '/': 'Divides. Whole numbers give a whole number.', '%': 'Rest of a division.', '.': 'Joins texts.', '..': 'Joins texts.', '?': 'If true, the first value.', ':': 'Otherwise this value. In a dictionary, the value of the key. In `[a:b]`, up to this item.', '??': 'The first value if it is not empty, otherwise the second.', ',': 'Separates values.', '->': 'Gives the value to the function, or starts the result of a lambda.', '=>': 'Starts the result of a lambda.', '=': 'Sets the value.', '+=': 'Adds to the value.', '-=': 'Subtracts from the value.', '.=': 'Adds text at the end.', '..=': 'Adds text at the end.', '*=': 'Multiplies the value.', '/=': 'Divides the value.', '%=': 'Sets the rest of the division.', '...': 'Any number of further arguments.', '<<': 'Moves bits to the left.', '>>': 'Moves bits to the right.', ';': 'The rest of the list goes into the next name.',
};
const BANG: Record<string, string> = {
  quit: ' With `!` unsaved changes are lost.', quitall: ' With `!` unsaved changes are lost.', qall: ' With `!` unsaved changes are lost.', edit: ' With `!` unsaved changes are dropped and the file is read again.', enew: ' With `!` unsaved changes are lost.', bdelete: ' With `!` unsaved changes are lost.', bwipeout: ' With `!` unsaved changes are lost.', bunload: ' With `!` unsaved changes are lost.', write: ' With `!` it also writes files that are read-only or exist already.', wq: ' With `!` it also writes read-only files.', wall: ' With `!` it also writes read-only files.', wqall: ' With `!` it also writes read-only files.', xall: ' With `!` it also writes read-only files.', saveas: ' With `!` it replaces an existing file.',
  autocmd: ' With `!` it first removes older ones.', function: ' With `!` it replaces an older function with this name.', command: ' With `!` it replaces an older command with this name.', normal: ' With `!` it ignores mappings.', silent: ' With `!` it also hides errors.', global: ' With `!` it takes the lines that do not match.', sort: ' With `!` in reverse order.', make: ' With `!` it does not jump to the first error.', grep: ' With `!` it does not jump to the first match.', vimgrep: ' With `!` it does not jump to the first match.', map: ' With `!` for Insert mode and the command line.', noremap: ' With `!` for Insert mode and the command line.', unmap: ' With `!` for Insert mode and the command line.', mksession: ' With `!` it replaces an existing file.', join: ' With `!` it adds and removes no spaces.', only: ' With `!` it also hides buffers with unsaved changes.', close: ' With `!` it also hides a buffer with unsaved changes.', source: ' With `!` it reads keys of Normal mode.', runtime: ' With `!` it reads all matching files and not only the first.', packadd: ' With `!` it only adds the folder and loads no plugin files.', put: ' With `!` above the line.', undo: ' With `!` the change cannot be redone.', redraw: ' With `!` it clears the screen first.', unlet: ' With `!` there is no error if it does not exist.', startinsert: ' With `!` at the end of the line.', delfunction: ' With `!` there is no error if it does not exist.', changes: '', retab: ' With `!` it changes spaces to tabs too.', setfiletype: '', terminal: '', let: '',
};
/** Names in `< >` that Vim fills in. */
const FILLED: Record<string, string> = { args: 'The arguments of the command, as they are.', 'q-args': 'The arguments of the command as one text.', 'f-args': 'The arguments of the command, each as its own text.', line1: 'First line of the range.', line2: 'Last line of the range.', range: 'Number of values in the range.', count: 'The number given to the command.', bang: '`!` if the command was used with it, otherwise nothing.', reg: 'The register given to the command.', register: 'The register given to the command.', mods: 'Modifiers such as `:vertical` that stood before the command.', 'q-mods': 'Modifiers that stood before the command, as one text.', lt: 'The sign `<`.', afile: 'File of the event.', amatch: 'Text that matched the event.', abuf: 'Buffer number of the event.', sfile: 'Path of this script.', cword: 'The word under the cursor.', cfile: 'The file name under the cursor.' };
/** Commands that run another command after them. */
const MODIFIERS = new Set('silent verbose vertical horizontal tab aboveleft leftabove belowright rightbelow topleft botright browse confirm hide keepalt keepjumps keepmarks keeppatterns noautocmd noswapfile sandbox debug filter argdo bufdo windo tabdo cdo cfdo ldo lfdo folddoopen folddoclosed vim9cmd legacy export static public'.split(' '));
const EXPR = new Set('echo echon echomsg echoerr echoconsole execute eval call throw return if elseif while cexpr cgetexpr unlet lockvar unlockvar defer'.split(' '));
const FILES = new Set('edit ex write saveas split vsplit new vnew tabedit tabnew view sview source read update wq xit exit luafile py3file mksession mkview mkvimrc mkexrc file find sfind tabfind args argadd next drop pedit cfile cgetfile wundo rundo wviminfo rviminfo enew badd diffsplit diffpatch helptags cd chdir lcd lchdir tcd recover'.split(' '));
const MAP_MODES: Record<string, string> = { n: 'normal', v: 'visual', x: 'visual', s: 'visual', o: 'normal', i: 'insert', c: 'command', t: 'terminal' };
const MAP_FLAGS: Record<string, string> = { '<silent>': 'Shows nothing on the command line.', '<buffer>': 'Only for this buffer.', '<expr>': 'The result of an expression gives the keys.', '<nowait>': 'Does not wait for longer mappings.', '<unique>': 'Fails if the keys have a mapping already.', '<script>': 'Uses only mappings of this script for the result.', '<special>': 'Names such as `<CR>` have their meaning.' };
const EX_WORDS: Record<string, string> = { '%': 'The current file.', '#': 'The file that was open before.', '%:p': 'Full path of the current file.', '%:h': 'Folder of the current file.', '%:t': 'Name of the current file without its folder.', '%:r': 'Current file without its ending.', '%:e': 'Ending of the current file.', '%:p:h': 'Full path of the folder of the current file.', $MYVIMRC: 'Your vimrc file.', '$MYVIMRC|': 'Your vimrc file.' };
const CLOSERS: Record<string, string[]> = { endif: ['if'], endfor: ['for'], endwhile: ['while'], endtry: ['try'], endfunction: ['function'], enddef: ['def'], endclass: ['class'], endenum: ['enum'], else: ['if'], elseif: ['if'], catch: ['try'], finally: ['try'] };
const OPENERS: Record<string, string> = { if: 'endif', for: 'endfor', while: 'endwhile', try: 'endtry', function: 'endfunction', def: 'enddef', class: 'endclass', enum: 'endenum' };
const NAME = /^(?:[bwtglsav]:|<SID>)?[A-Za-z_][\w#]*/;

class Vim {
  readonly b: Builder;
  /** The source with line continuations as spaces, so that a long line is one piece. */
  readonly t: string;
  vim9 = false;
  depth = 0;
  blocks: { name: string; start: number; end: number; vim9: boolean }[] = [];
  /** Inside of a mapping, `<Bar>` separates commands. */
  inMap = false;
  leaderUsed = false;
  group = '';
  cleared = false;
  warned = false;
  plug: { start: number; end: number } | undefined;
  constructor(src: string) {
    this.b = new Builder(src);
    this.t = src.replace(/\r?\n[ \t]*(?:\\|"\\ [^\n]*)/g, m => ' '.repeat(m.length)).replace(/\r/g, ' ');
  }

  skip(i: number, end: number) { while (i < end && /\s/.test(this.t[i])) i++; return i; }
  /** End of the word at i. A backslash keeps the next character in the word. */
  word(i: number, end: number) { while (i < end && !/\s/.test(this.t[i]) && !this.bar(i)) i += this.t[i] === '\\' && i + 1 < end ? 2 : 1; return Math.min(i, end); }
  /** Length of a separator of commands at i. */
  bar(i: number) { return this.t[i] === '|' ? 1 : this.inMap && this.t[i] === '<' && /^<bar>/i.test(this.t.slice(i, i + 5)) ? 5 : 0; }
  findBar(i: number, end: number) { while (i < end && !this.bar(i)) i += this.t[i] === '\\' ? 2 : 1; return Math.min(i, end); }

  // ---------------------------------------------------------------- commands

  /** Commands in a row, with `|` between them. */
  statements(i: number, end: number, parent?: Node) {
    if (this.depth >= MAX_DEPTH) { this.b.add('unknown', i, end, 'Nested too deep to explain.', parent, 'unknown'); return; }
    this.depth++;
    for (let n = 0; n < 5000; n++) {
      i = this.skip(i, end);
      if (i >= end) break;
      this.chain = 0;
      const next = this.statement(i, end, parent);
      i = this.skip(Math.max(next, i + 1), end);
      const bar = i < end ? this.bar(i) : 0;
      if (bar) { this.b.add('operator', i, i + bar, 'Next command.', parent); i += bar; }
    }
    this.depth--;
  }

  range(i: number, end: number, parent?: Node): number {
    const from = i;
    for (let n = 0; n < 200 && i < end; n++) {
      const at = this.skip(i, end), s = this.t.slice(at, Math.min(end, at + 200));
      let m: RegExpExecArray | null;
      const put = (len: number, text: string) => { this.b.add('number', at, at + len, text, parent); i = at + len; };
      if ((m = /^'<,'>/.exec(s))) put(5, 'The selected lines.');
      else if (s[0] === '%') put(1, 'All lines of the file.');
      else if (s[0] === '*' && at === from && /^\*[a-z]/i.test(s)) put(1, 'The selected lines.');
      else if ((m = /^\d+/.exec(s))) put(m[0].length, `Line ${m[0]}.`);
      else if (s[0] === '.' ) put(1, 'The current line.');
      else if (s[0] === '$' && !/^\$[A-Z]{2}/.test(s)) put(1, 'The last line.');
      else if ((m = /^'(\S)/.exec(s))) put(2, m[1] === '<' ? 'First line of the last selection.' : m[1] === '>' ? 'Last line of the last selection.' : `Line of the mark ${code(m[1])}.`);
      else if ((m = /^[+-]\d*/.exec(s))) put(m[0].length, `${m[0].slice(1) || 1} line${+(m[0].slice(1) || 1) === 1 ? '' : 's'} ${m[0][0] === '+' ? 'below' : 'above'}.`);
      else if (s[0] === ',' || s[0] === ';') { this.b.add('operator', at, at + 1, s[0] === ',' ? 'Up to.' : 'Up to, counted from the first line.', parent); i = at + 1; }
      else if (s[0] === '/' || s[0] === '?') {
        const e = this.delim(at + 1, end, s[0]), node = this.b.add('string', at, Math.min(end, e + 1), s[0] === '/' ? 'The next line that matches.' : 'The line before that matches.', parent);
        this.pattern(at + 1, e, node); i = Math.min(end, e + 1);
      } else break;
    }
    return i;
  }

  /** Place of the next delimiter that has no backslash before it. */
  delim(i: number, end: number, d: string) { while (i < end && this.t[i] !== d) i += this.t[i] === '\\' ? 2 : 1; return Math.min(i, end); }

  /** Steps such as `silent silent ...` without a new row of commands. */
  chain = 0;
  statement(i: number, end: number, up?: Node): number {
    const { b, t } = this;
    if (++this.chain > 50) { b.add('unknown', i, end, 'Nested too deep to explain.', up, 'unknown'); return end; }
    const c = t[i];
    if (c === '"' && !this.vim9 || c === '#' && this.vim9 && t[i + 1] !== '{') { b.add('comment', i, end, 'Comment: ignored.', up); return end; }
    if (/^#!/.test(t.slice(i, i + 2)) && i === 0) { b.add('comment', i, end, 'Program that runs this file.', up); return end; }
    if (c === ':') { b.add('operator', i, i + 1, 'Opens the command line.', up); return i + 1 < end ? this.statement(this.skip(i + 1, end), end, up) : end; }
    if (this.inMap) {
      const k = /^(?:<C-u>|<C-r><C-[wafl]>|<Home>|<C-b>|<Space>)/i.exec(t.slice(i, Math.min(end, i + 12)));
      if (k) { const n = k[0].match(/<[^>]*>/g)!.map(normal).join(''); b.add('keyword', i, i + k[0].length, IN_COMMAND[n] ?? `Presses ${keyName(k[0])}.`, up); return k[0].length + i < end ? this.statement(this.skip(i + k[0].length, end), end, up) : end; }
    }
    if (this.vim9) { const v = this.vim9Line(i, end, up); if (v) return v; }
    const start = i;
    i = this.skip(this.range(i, end, up), end);
    if (i >= end || this.bar(i)) {
      if (i === start) return i;
      const only = (up ? up.children : b.nodes).filter(n => n.start >= start);
      if (only.length === 1) only[0].explanation = `Goes to: ${only[0].explanation![0].toLowerCase()}${only[0].explanation!.slice(1)}`;
      return i;
    }
    const rest = t.slice(i, Math.min(end, i + 80));
    // `:s/a/b/`, `:g/a/d`, `:ka` and `:norm` can stand next to their argument.
    let w = /^(?:py3|python3|pythonx|vim9script|vim9cmd|vim9s|vim9|[23]mat(?:ch?)?)(?![\w#])|^[A-Z][A-Za-z0-9_]*|^(?:&&|!!|@@|[&!@=#~]|<+|>+)|^[a-z]+/.exec(rest)?.[0] ?? '';
    const glued = /^(s|g|v)(?=[^\w\s"|(.:]|_)/.exec(rest) ?? /^k(?=[a-zA-Z](?:\s|$))/.exec(rest);
    if (glued) w = glued[0][0];
    else if (/^[a-z]/.test(w) && !command(w) && /^(?:py|r|w)\b/.test(w)) w = w[0];
    if (!w) { b.add('unknown', i, end, 'Not a command of Vim.', up, 'unknown'); b.error('This is not a command of Vim.', i, end); return end; }
    const we = i + w.length, bang = t[we] === '!' && w !== '!' && w !== '!!';
    let j = bang ? we + 1 : we;
    const cmd = /^[<>]+$/.test(w) ? { name: w[0], text: FULL.get(w[0])!.text } : /^[23]mat/.test(w) ? command('match') : command(w);

    if (!cmd) {
      const call = /^(?:[bwtglsav]:|<SID>)?[\w#.]*\(/.exec(rest);
      if (call) {
        const name = rest.slice(0, call[0].length - 1);
        if (!this.vim9) b.error(`Old Vim script needs \`call\` here: ${code(`call ${name}()`)}.`, i, i + name.length);
        return this.expr(i, end, up);
      }
      if (/^else\s+if\b/.test(rest)) return end;
      return this.userCommand(i, we, j, end, w, up);
    }
    if (cmd.name === 'else' && /^\s+if\b/.test(t.slice(we, Math.min(end, we + 8)))) b.error('Vim writes `elseif` in one word.', i, this.skip(we, end) + 2);
    if (/^[a-z]/.test(w) && !bang && /^ ?[-+.]?=\s/.test(t.slice(we, Math.min(end, we + 5))) && !/^(?:put|read|lua)$|map$|abbrev|menu/.test(cmd.name) && !this.inMap) {
      b.add('variable', i, we, `Variable ${code(w)}.`, up, 'inferred');
      b.error(`A variable needs \`let\`: ${code(`let ${w} = …`)}. Without it, Vim takes ${code(w)} for the command ${code(`:${cmd.name}`)}.`, i, we);
      return this.expr(we, end, up);
    }
    const text = cmd.text + (bang ? BANG[cmd.name] ?? ' With `!` it goes on where it would refuse without it.' : '') + (w !== cmd.name && /^[a-z]/i.test(w) && cmd.name !== '=' ? ` Long form: ${code(`:${/^[23]/.test(w) ? w[0] : ''}${cmd.name}`)}.` : '');
    const word = b.add('program', i, j, text, up);
    this.block(cmd.name, i, we);
    j = this.skip(j, end);
    if (cmd.name === '!' && i > start && word) word.explanation = 'Sends the lines through a program of the shell. Its output replaces them.';
    return this.args(cmd.name, w, j, end, up, word, bang);
  }

  /** Checks that `if`, `for`, `function` and others have their end. */
  block(name: string, start: number, end: number) {
    if (this.inMap) return;
    if (Object.hasOwn(OPENERS, name)) { this.blocks.push({ name, start, end, vim9: this.vim9 }); if (name === 'def') this.vim9 = true; else if (name === 'function') this.vim9 = false; return; }
    if (!Object.hasOwn(CLOSERS, name)) return;
    const need = CLOSERS[name], last = this.blocks[this.blocks.length - 1];
    if (last && need.includes(last.name)) { if (name.startsWith('end')) { this.blocks.pop(); if (/f/.test(name)) this.vim9 = last.vim9; } return; }
    const at = this.blocks.map(x => need.includes(x.name)).lastIndexOf(true);
    if (at >= 0 && name.startsWith('end')) {
      for (const x of this.blocks.slice(at + 1)) this.b.error(`This ${code(x.name)} has no ${code(OPENERS[x.name])}.`, x.start, x.end);
      this.vim9 = this.blocks[at].vim9;
      this.blocks.length = at;
    } else if (at < 0) this.b.error(`${code(name)} has no ${code(need[0])} before it.`, start, end);
  }

  unblock() { const x = this.blocks.pop(); if (x) this.vim9 = x.vim9; }

  /** Assignments and calls without a command word (Vim9 script). */
  vim9Line(i: number, end: number, up?: Node): number {
    const rest = this.t.slice(i, Math.min(end, i + 400));
    if (/^[{}]\s*(?:#.*)?$/.test(rest) && rest[0] === '{') { this.b.add('operator', i, i + 1, 'Starts a block.', up); return end; }
    if (/^}[\s)\],}]*(?:$|#|\w|')/.test(rest)) { this.b.add('operator', i, end, 'Ends the block.', up); return end; }
    const assign = /^(?:\[[^\]\n]*\]|(?:&(?:[gl]:)?|@|\$)?[\w:.#]+(?:\[[^\]\n]*\])*(?:\.\w+)*)\s*(?:[-+*/%]|\.\.)?=(?![=~])\s/.exec(rest);
    const call = /^(?:[bwtgv]:)?[\w#.]+\(|^[\w.:#'"[\]]+\s*->/.exec(rest);
    if (assign && !/^(?:var|const|final|let|set|setlocal)\s/.test(rest) || call) return this.expr(i, end, up);
    return 0;
  }

  userCommand(i: number, we: number, j: number, end: number, w: string, up?: Node): number {
    const { b, t } = this, upper = /^[A-Z]/.test(w);
    const PLUG: Record<string, string> = { Plug: 'Names a plugin for vim-plug.', PlugInstall: 'Installs the plugins (vim-plug).', PlugUpdate: 'Installs and updates the plugins (vim-plug).', PlugClean: 'Removes plugins that are no longer in the list (vim-plug).', PlugUpgrade: 'Updates vim-plug itself.', PlugStatus: 'Shows the state of the plugins (vim-plug).', Plugin: 'Names a plugin for Vundle.', PluginInstall: 'Installs the plugins (Vundle).', Man: 'Shows a manual page.', Explore: 'Opens the file explorer netrw.', Ex: 'Opens the file explorer netrw.', Sexplore: 'Opens the file explorer netrw in a new window.', Vexplore: 'Opens the file explorer netrw at the side.', Vex: 'Opens the file explorer netrw at the side.', Lexplore: 'Opens the file explorer netrw at the left, or closes it.', Lex: 'Opens the file explorer netrw at the left, or closes it.', Texplore: 'Opens the file explorer netrw in a new tab page.', TOhtml: 'Makes an HTML page of the text with its colors.', DiffOrig: 'Compares the text with the saved file, if the defaults of Vim define it.', Lazy: 'Opens the plugin manager lazy.nvim.', Mason: 'Opens the tool installer mason.nvim.', Inspect: 'Shows the highlight groups under the cursor (Neovim).', InspectTree: 'Shows the syntax tree (Neovim).', Tutor: 'Opens the tutorial (Neovim).' };
    if (Object.hasOwn(PLUG, w)) b.add('program', i, j, PLUG[w], up);
    else if (upper) b.add('program', i, j, 'Command of a plugin or of your own: Vim itself has no command with a capital letter here.', up, 'inferred');
    else {
      b.add('unknown', i, j, `${code(w)} is not a known command of Vim.`, up, 'unknown');
      if (/^[a-z]+$/.test(w) && /^\s*[-+.]?=/.test(t.slice(we, we + 6)) && !this.vim9) b.error(`A variable needs \`let\`: ${code(`let ${w} = …`)}.`, i, we);
    }
    j = this.skip(j, end);
    if (w === 'Plug' || w === 'Plugin') {
      if (/['"]/.test(t[j] ?? '')) { const e = Math.min(end, this.delim(j + 1, end, t[j]) + 1); b.add('string', j, e, `Plugin ${code(t.slice(j + 1, e - 1))}${/^[\w.-]+\/[\w.-]+$/.test(t.slice(j + 1, e - 1)) ? ' from GitHub' : ''}.`, up); j = e; }
      return this.expr(j, end, up);
    }
    const e = this.findBar(j, end);
    b.add('argument', j, e, upper ? 'Argument for this command.' : 'Argument.', up, 'structural');
    return e;
  }

  args(name: string, w: string, i: number, end: number, up: Node, word: Node, bang: boolean): number {
    const { b, t } = this;
    if (MODIFIERS.has(name)) {
      if (name === 'filter') { i = this.skip(this.delimited(i, end, up), end); }
      const n = /^\d+/.exec(t.slice(i, i + 8));
      if (n && name === 'verbose') { b.add('number', i, i + n[0].length, `Level ${n[0]}: higher shows more.`, up); i = this.skip(i + n[0].length, end); }
      if (i >= end || this.bar(i)) return i;
      if (/do(open|closed)?$/.test(name)) { this.statements(i, end, up); return end; }
      return this.statement(i, end, up);
    }
    if (/^(?:set|setlocal|setglobal)$/.test(name)) return this.set(i, end, up);
    if (/(?:^|[nvxsoict])(?:nore)?map$/.test(name) || /unmap$/.test(name) || /(?:abbrev|abbreviate)$/.test(name)) return this.map(name, i, end, up);
    if (/^(?:let|const|var|final)$/.test(name)) return this.let(name, i, end, up);
    if (EXPR.has(name)) {
      if (name === 'if' || name === 'elseif' || name === 'while') this.single(i, end);
      return i < end ? this.expr(i, end, up, name.startsWith('echo') || name === 'execute' || name === 'unlet') : i;
    }
    switch (name) {
      case 'substitute': case '&': case '&&': return this.substitute(i, end, up);
      case 'global': case 'vglobal': {
        if (i >= end) return i;
        const d = t[i], e = this.delim(i + 1, end, d), p = b.add('string', i, Math.min(end, e + 1), `Pattern between ${code(d)}.`, up);
        this.pattern(i + 1, e, p);
        if (e >= end) { if (e > i + 1) return end; b.error('The pattern is missing.', i, end); return end; }
        if (this.skip(e + 1, end) < end) this.statements(e + 1, end, up); else if (word) word.explanation += ' Without a command, it shows the lines.';
        return end;
      }
      case 'normal': { const k = b.add('string', i, end, 'Keys to press.', up); if (k) this.keys(i, end, k, 'normal'); return end; }
      case 'autocmd': return this.autocmd(i, end, up, bang);
      case 'augroup': {
        const e = this.word(i, end), g = t.slice(i, e);
        if (/^end$/i.test(g)) { b.add('keyword', i, e, 'Ends the group.', up); this.group = ''; }
        else { b.add('identifier', i, e, `Name of the group: ${code(g)}.`, up); this.group = g; this.cleared = false; }
        return e;
      }
      case 'command': return this.define(i, end, up);
      case 'function': case 'def': return this.func(name, i, end, up);
      case 'for': {
        const m = /^(\[[^\]\n]*\]|[\w:]+(?:\s*:\s*[\w<>]+)?)(\s+)in\b/.exec(t.slice(i, end));
        if (!m) { b.error('`for` needs `in`: `for item in list`.', i, end); return this.expr(i, end, up); }
        b.add('variable', i, i + m[1].length, 'Name for the current item.', up);
        const k = i + m[0].length;
        b.add('keyword', k - 2, k, 'Of these items:', up);
        return this.expr(k, end, up);
      }
      case 'catch': if (/^[/#]/.test(t[i] ?? '')) { const e = this.delim(i + 1, end, t[i]), p = b.add('string', i, Math.min(end, e + 1), 'Only errors that match this pattern.', up); this.pattern(i + 1, e, p); return Math.min(end, e + 1); } return i;
      case 'syntax': case 'filetype': return this.switches(name, i, end, up);
      case 'highlight': return this.highlight(i, end, up);
      case 'match': case 'vimgrep': case 'vimgrepadd': case 'lvimgrep': {
        if (name === 'match') { const e = this.word(i, end); b.add('identifier', i, e, 'Highlight group for the color.', up); i = this.skip(e, end); if (i >= end) return i; }
        i = this.delimited(i, end, up);
        const f = /^[gjf]+(?=\s|$)/.exec(t.slice(i, i + 5));
        if (f) { b.add('option', i, i + f[0].length, 'Flags: `g` all matches of a line, `j` do not jump, `f` find similar text.', up); i += f[0].length; }
        return this.files(i, end, up);
      }
      case '!': case '!!': case 'terminal': { b.add('string', i, end, name === 'terminal' ? 'Program to run in the terminal window.' : 'Command for the shell. `%` stands for the current file.', up); return end; }
      case 'lua': case 'luado': {
        const m = name === 'lua' && /^=\s*/.exec(t.slice(i, end));
        if (m) { b.add('operator', i, i + 1, 'Shows the value.', up); i += m[0].length; }
        this.embedLua(i, end, up); return end;
      }
      case 'python': case 'python3': case 'py3': case 'pyx': case 'perl': case 'ruby': b.add('string', i, end, `${name === 'perl' ? 'Perl' : name === 'ruby' ? 'Ruby' : 'Python'} code to run.`, up); return end;
      case 'mark': case 'k': { const e = this.word(i, end); b.add('identifier', i, e, `Mark ${code(t.slice(i, e))}.${/[A-Z]/.test(t[i] ?? '') ? ' A capital letter works in all files.' : ''}`, up); return e; }
      case 'delmarks': case 'marks': { const e = this.findBar(i, end); b.add('identifier', i, e, 'These marks.', up); return e; }
      case 'copy': case 'move': case 't': { const n = this.range(i, end, up); if (n === i && w !== 't') b.warn(`${code(name)} needs a line to go to, e.g. ${code(`:${name} 0`)}.`, i, i); return n; }
      case 'delete': case 'yank': case 'put': case 'print': case 'join': case '<': case '>': case 'list': case 'number': case 'dl': {
        if (name === 'put' && t[i] === '=') { b.add('operator', i, i + 1, 'The result of an expression.', up); return this.expr(i + 1, end, up); }
        for (let k = 0; k < 3; k++) {
          const m = /^(?:(\d+)|([a-zA-Z"_*+/%#:.-])(?=\s|\||$))/.exec(t.slice(i, Math.min(end, i + 12)));
          if (!m || this.bar(i)) break;
          b.add(m[1] ? 'number' : 'variable', i, i + m[0].length, m[1] ? `Number of lines: ${m[1]}.` : register(m[2]), up);
          i = this.skip(i + m[0].length, end);
        }
        return this.tail(i, end, up);
      }
      case 'sort': case 'uniq': return this.sort(i, end, up);
      case 'colorscheme': { const e = this.word(i, end); b.add('identifier', i, e, `Color scheme ${code(t.slice(i, e))}.`, up); return this.tail(e, end, up); }
      case 'help': case 'helpgrep': b.add('string', i, end, name === 'help' ? 'Subject. Options stand in quotes, functions end with `()`, and `i_` means Insert mode.' : 'Pattern to search for.', up); return end;
      case 'setfiletype': { const e = this.word(i, end); b.add('identifier', i, e, `File type ${code(t.slice(i, e))}.`, up); return this.tail(e, end, up); }
      case 'buffer': case 'sbuffer': case 'bdelete': case 'bwipeout': case 'bunload': case 'argument': case 'cc': case 'tabmove': case 'tabnext': case 'resize': case 'sleep': case 'undo': case 'redo': case 'earlier': case 'later': case 'cnext': case 'cprevious': case 'copen': case 'lopen': case 'bnext': case 'bprevious': case 'retab': case 'goto': case 'center': case 'right': case 'left': {
        while (i < end && !this.bar(i) && t[i] !== '"') { const e = Math.max(this.word(i, end), i + 1), v = t.slice(i, e); b.add(/^[-+]?\d/.test(v) ? 'number' : 'argument', i, e, amount(name, v), up); i = this.skip(e, end); }
        return this.tail(i, end, up);
      }
      case 'wincmd': { const e = Math.min(end, i + (t[i] === 'g' ? 2 : 1)), k = t.slice(i, e); b.add('keyword', i, e, WINDOW[k === '<' ? '<lt>' : k] ?? 'Key after Ctrl+W.', up, WINDOW[k === '<' ? '<lt>' : k] ? 'verified' : 'structural'); return e; }
      case 'packadd': case 'runtime': case 'compiler': { const e = this.word(i, end); b.add('path', i, e, { packadd: 'Folder name of the package.', runtime: 'File to look for in the folders of `runtimepath`.', compiler: 'Name of the compiler.' }[name]!, up); return this.tail(e, end, up); }
      case 'echohl': { const e = this.word(i, end); b.add('identifier', i, e, /^none$/i.test(t.slice(i, e)) ? 'Back to normal colors.' : `Colors of the highlight group ${code(t.slice(i, e))}.`, up); return this.tail(e, end, up); }
      case 'grep': case 'grepadd': case 'lgrep': case 'make': case 'lmake': { const e = this.findBar(i, end); b.add('string', i, e, name.endsWith('make') ? 'Arguments for the build program.' : 'Arguments for the search program: pattern and files.', up); return e; }
      case 'menutranslate': { const e = this.word(i, end); b.add('string', i, e, t.slice(i, e) === 'clear' ? 'Removes all translations.' : 'Text in English.', up); i = this.skip(e, end); b.add('string', i, end, 'Translation.', up); return end; }
      case 'loadkeymap': return this.tail(i, end, up);
      case 'menu': case 'amenu': case 'anoremenu': case 'nmenu': case 'nnoremenu': case 'vmenu': case 'vnoremenu': case 'imenu': case 'inoremenu': case 'noremenu': case 'aunmenu': case 'unmenu': case 'tmenu': case 'emenu': case 'popup': {
        for (let m; (m = /^(?:<(?:silent|script|special)>|icon=\S+|enable|disable|[\d.]+)(?=\s)/i.exec(t.slice(i, Math.min(end, i + 200))));) { b.add('option', i, i + m[0].length, /^[\d.]/.test(m[0]) ? 'Place in the menu.' : m[0][0] === 'i' ? 'Picture for the tool bar.' : /able$/.test(m[0]) ? 'Turns the item on or off.' : 'Setting of the item.', up); i = this.skip(i + m[0].length, end); }
        const e = this.word(i, end); b.add('identifier', i, e, 'Item of the menu. A dot separates the levels, `&` marks the key, and `<Tab>` text stands at the right.', up); i = this.skip(e, end);
        const z = this.findBar(i, end); b.add('string', i, z, name === 'tmenu' ? 'Help text.' : 'What Vim does then.', up); return z;
      }
      case 'vim9script': this.vim9 = true; return this.tail(i, end, up, 'Option of the script.');
      case 'import': { const m = /^autoload\s+/.exec(t.slice(i, end)); if (m) { b.add('keyword', i, i + 8, 'Loads the file only when it is used.', up); i += m[0].length; } return this.expr(i, end, up); }
      case 'doautocmd': { for (let n = 0; n < 3 && i < end && !this.bar(i); n++) { const e = Math.max(this.word(i, end), i + 1), v = t.slice(i, e), ev = EVENT.get(v.toLowerCase()); b.add(ev ? 'keyword' : 'identifier', i, e, ev ? `Event: ${ev}.` : 'Group, or name for the event.', up); i = this.skip(e, end); } return i; }
      case 'behave': case 'language': case 'menu': case 'tag': case 'tselect': case 'tjump': case 'ptag': default:
    }
    if (FILES.has(name)) return this.files(i, end, up, name);
    return this.tail(i, end, up);
  }

  /** What is left of a command: a comment, or an argument without its own explanation. */
  tail(i: number, end: number, up: Node, text = 'Argument for this command.'): number {
    i = this.skip(i, end);
    if (i >= end || this.bar(i)) return i;
    if (this.t[i] === '"' && !this.vim9 || this.vim9 && this.t[i] === '#') { this.b.add('comment', i, end, 'Comment: ignored.', up); return end; }
    let e = this.findBar(i, end);
    const c = /\s"\s/.exec(this.t.slice(i, e));
    if (c) e = i + c.index;
    this.b.add('argument', i, e, text, up, 'structural');
    return c ? this.tail(e, end, up) : e;
  }

  delimited(i: number, end: number, up: Node): number {
    if (i >= end) return i;
    const d = this.t[i];
    if (/[\w\s\\|]/.test(d)) { const e = this.word(i, end), p = this.b.add('string', i, e, 'Pattern to search for.', up); this.pattern(i, e, p); return e; }
    const e = this.delim(i + 1, end, d), p = this.b.add('string', i, Math.min(end, e + 1), `Pattern between ${code(d)}.`, up);
    this.pattern(i + 1, e, p);
    return Math.min(end, e + 1);
  }

  files(i: number, end: number, up: Node, name = ''): number {
    const { b, t } = this;
    if ((name === 'read' || name === 'write') && t[i] === '!') { b.add('string', i, end, name === 'read' ? 'Program of the shell. Its output goes into the text.' : 'Program of the shell. It gets the text as its input. `%` stands for the current file.', up); return end; }
    while (i < end && !this.bar(i)) {
      if (name === 'write' && t.startsWith('>>', i)) { b.add('operator', i, i + 2, 'Adds to the end of the file.', up); i = this.skip(i + 2, end); continue; }
      if (t[i] === '"' && !this.vim9) return this.tail(i, end, up);
      // `=expr` between backticks is a computed name.
      const tick = t[i] === '`' ? t.indexOf('`', i + 1) : -1;
      const e = tick > 0 && tick < end ? tick + 1 : Math.max(this.word(i, end), i + 1), v = t.slice(i, e);
      if (/^\+\+\w/.test(v)) b.add('option', i, e, v.startsWith('++enc') ? 'Text encoding for this file.' : v.startsWith('++ff') || v.startsWith('++fileformat') ? 'Kind of line ends for this file.' : v === '++p' ? 'Makes missing folders.' : 'Setting for this command.', up);
      else if (/^\+/.test(v)) b.add('option', i, e, v === '+' ? 'Goes to the last line.' : /^\+\d+$/.test(v) ? `Goes to line ${v.slice(1)}.` : 'Command to run after the file is open.', up);
      else b.add('path', i, e, Object.hasOwn(EX_WORDS, v) ? EX_WORDS[v] : v === '-' && /cd$/.test(name) ? 'The folder that was used before.' : tick > 0 ? 'Name that a command or expression gives.' : /cd$|chdir$/.test(name) ? 'Folder.' : /[*?]/.test(v) ? 'Files that match this form. `**` also means folders inside.' : 'File.', up);
      i = this.skip(e, end);
    }
    return i;
  }

  // ---------------------------------------------------------------- options

  set(i: number, end: number, up: Node): number {
    const { b, t } = this;
    while (i < end && !this.bar(i)) {
      if (t[i] === '"' && !this.vim9 || this.vim9 && t[i] === '#') { b.add('comment', i, end, 'Comment: ignored.', up); return end; }
      const e = Math.max(this.word(i, end), i + 1), raw = t.slice(i, e);
      const m = /^(no|inv)?([a-zA-Z_]+)(?:([!?&<]|&vim|&vi)$|([-+^]?=|:)([\s\S]*))?/.exec(raw);
      if (/^all&?$|^termcap$/.test(raw)) { b.add('keyword', i, e, raw === 'all&' ? 'All options back to their defaults.' : 'All options.', up); i = this.skip(e, end); continue; }
      if (/^t_|^<t_/.test(raw)) { b.add('option', i, e, 'Code that Vim sends to the terminal.', up); i = this.skip(e, end); continue; }
      if (!m) {
        b.add('unknown', i, e, 'Not the name of an option.', up, 'unknown');
        if (/^[-+^]?=/.test(raw)) b.error('`set` allows no spaces around `=`. Write `set name=value`.', i, e);
        i = this.skip(e, end); continue;
      }
      let prefix = m[1] ?? '', o = OPTS.get(prefix + m[2]);
      if (o) prefix = ''; else o = OPTS.get(m[2]);
      const name = o?.name ?? prefix + m[2], short = o && (prefix ? m[2] : (m[1] ?? '') + m[2]) !== o.name ? ` Long name: ${code(o.name)}.` : '';
      if (!o) { b.add('option', i, e, `${code(m[2])} is not in the list of options. A plugin or another version may know it.`, up, 'unknown'); i = this.skip(e, end); continue; }
      const state = m[3] === '!' || prefix === 'inv' ? 'Switches to the opposite: ' : m[3] === '?' ? 'Shows the value: ' : m[3]?.startsWith('&') ? 'Back to the default: ' : m[3] === '<' ? 'Uses the global value: ' : prefix === 'no' ? 'Turns off: ' : o.type === 'b' ? 'Turns on: ' : m[4] ? '' : 'Shows the value: ';
      const node = b.add('option', i, e, `${state}${state ? o.text[0].toLowerCase() + o.text.slice(1) : o.text}.${short}`, up)!;
      if (prefix && o.type !== 'b') b.error(`${code(name)} is not a switch, so it has no form with \`${prefix}\`.`, i, e);
      if (m[4]) {
        const vs = e - m[5].length, v = m[5];
        if (o.type === 'b') b.error(`${code(name)} is a switch. Write ${code(`set ${name}`)} or ${code(`set no${name}`)}.`, i, e);
        else if (o.type === 'n' && v && !/^(?:-?\d+|0x[\da-f]+|<.*>|\^.|.)$/i.test(v)) b.error(`${code(name)} needs a number.`, vs, e);
        if (m[4].length > 1) b.add('operator', vs - 2, vs, { '+': o.type === 'n' ? 'Adds the number.' : 'Adds at the end.', '-': o.type === 'n' ? 'Subtracts the number.' : 'Removes this part.', '^': o.type === 'n' ? 'Multiplies by the number.' : 'Adds at the start.' }[m[4][0]]!, node);
        if (!v && t[e] && /\s/.test(t[e]) && this.skip(e, end) < end && !/^(?:"|\w+[=!?]?)/.test(t.slice(this.skip(e, end), end))) b.error('`set` allows no spaces after `=`.', i, e);
        this.value(o, vs, e, node);
      } else if (this.t[this.skip(e, end)] === '=') b.error(`\`set\` allows no spaces around \`=\`. Write ${code(`set ${name}=…`)}.`, i, Math.min(end, this.skip(e, end) + 1));
      i = this.skip(e, end);
    }
    return i;
  }

  value(o: Opt, i: number, end: number, up: Node) {
    const { b, t } = this;
    if (i >= end) return;
    if (o.type === 'n') { const v = t.slice(i, end); b.add('number', i, end, VALUES[o.name]?.[v] ? `${v}: ${VALUES[o.name][v]}.` : /^\d+$/.test(v) ? `Value: ${v}.` : 'Value.', up); return; }
    if (/^(?:formatoptions|cpoptions|shortmess|guioptions|whichwrap|mouse)$/.test(o.name) && !VALUES[o.name]?.[t.slice(i, end)]) { b.add('string', i, end, 'Each letter is a setting of its own.', up); return; }
    if (/^(?:statusline|tabline|winbar|statuscolumn|titlestring|rulerformat)$/.test(o.name)) { this.status(i, end, up); return; }
    for (let p = i; p < end;) {
      let e = p; while (e < end && t[e] !== ',') e += t[e] === '\\' ? 2 : 1;
      e = Math.min(e, end);
      const v = t.slice(p, e), known = VALUES[o.name]?.[v], sign = /^(\w+):(.*)$/s.exec(v);
      if (v) b.add('option-value', p, e, known ? `${code(v)}: ${known}.` : sign && Object.hasOwn(SIGNS, sign[1]) && /chars$/.test(o.name) ? `Signs for ${SIGNS[sign[1]]}.` : /dir$|path$|file$|directory|tags/.test(o.name) ? 'File or folder.' : /encoding/.test(o.name) ? `Text encoding ${code(v)}.` : `Value ${code(v)}.`, up);
      p = e + 1;
    }
  }

  /** `%f %l/%L` in a status line. */
  status(i: number, end: number, up: Node) {
    const PART: Record<string, string> = { f: 'File name.', F: 'Full path of the file.', t: 'File name without its folder.', m: '`[+]` if the file has unsaved changes.', M: '`+` if the file has unsaved changes.', r: '`[RO]` if the file is read-only.', R: '`RO` if the file is read-only.', h: '`[help]` in a help window.', w: '`[Preview]` in a preview window.', y: 'File type in brackets.', Y: 'File type.', q: 'Name of the quickfix list.', n: 'Number of the buffer.', l: 'Line of the cursor.', L: 'Number of lines.', c: 'Column of the cursor.', v: 'Column on the screen.', V: 'Column on the screen, if it differs.', p: 'Place in the file, in percent.', P: 'Place of the window in the file.', '=': 'What follows goes to the right side.', '<': 'Cuts the text here if it is too long.', '%': 'A percent sign.', b: 'Code of the character.', B: 'Code of the character, hexadecimal.', '*': 'Back to the normal colors.', '(': 'Starts a group.', ')': 'Ends the group.', s: 'Signs.', C: 'Signs, folds or numbers.' };
    const re = /%(?:#\w+#|\{%?[^}]*\}|[-0-9.]*([a-zA-Z=<%*()]))|(?:\\ |[^%\\]|\\)+/g;
    const s = this.t.slice(i, end);
    for (let m; (m = re.exec(s));) {
      const p = i + m.index, x = m[0];
      this.b.add(x[0] === '%' ? 'variable' : 'string', p, p + x.length, x[0] !== '%' ? 'Text.' : x[1] === '#' ? `Colors of the highlight group ${code(x.slice(2, -1))}.` : x[1] === '{' ? 'Result of an expression.' : PART[m[1]] ?? 'Part of the line.', up);
    }
  }

  // ---------------------------------------------------------------- mappings

  map(name: string, i: number, end: number, up: Node): number {
    const { b, t } = this, abbrev = /abbrev/.test(name), un = /^un|unmap$|^una/.test(name);
    let expr = false;
    for (let m; (m = /^<(?:silent|buffer|expr|nowait|unique|script|special)>/i.exec(t.slice(i, i + 12)));) {
      const f = m[0].toLowerCase();
      b.add('option', i, i + f.length, MAP_FLAGS[f], up);
      if (f === '<expr>') expr = true;
      i = this.skip(i + f.length, end);
    }
    if (i >= end || t[i] === '|') return i;
    let e = i; while (e < end && !/\s/.test(t[e]) && t[e] !== '|') e += t[e] === '\\' && t[e + 1] === '|' ? 2 : 1;
    const lhs = t.slice(i, e), mode = name === 'map' || name === 'noremap' || name === 'unmap' ? 'normal' : MAP_MODES[name[0]] ?? 'normal';
    this.keyList(i, e, up, abbrev ? 'The short form.' : un ? 'These keys lose their mapping:' : 'Keys that you press:');
    if (/<(?:local)?leader>/i.test(lhs)) this.leaderUsed = true;
    const rs = this.skip(e, end);
    if (rs >= end || t[rs] === '|') return rs;
    // A mapping ends at `|`. `<Bar>` and `\|` stand for the sign.
    let re = rs; while (re < end && t[re] !== '|') re += t[re] === '\\' && t[re + 1] === '|' || t[re] === '\x16' ? 2 : 1;
    re = Math.min(re, end);
    const rhs = t.slice(rs, re).trimEnd();
    if (abbrev) { b.add('string', rs, re, expr ? 'Expression that gives the text.' : 'The text that replaces it.', up); return re; }
    const node = b.add(expr ? 'clause' : 'string', rs, re, expr ? 'Expression that gives the keys.' : /^<nop>$/i.test(rhs) ? 'Does nothing: turns the keys off.' : 'What Vim does then:', up);
    if (!node) return re;
    if (expr) { const old = this.inMap; this.inMap = true; this.expr(rs, re, node); this.inMap = old; }
    else if (/^<nop>$/i.test(rhs)) return re;
    else this.keys(rs, re, node, mode);
    const cmt = /\s"\s.*$/.exec(rhs);
    if (cmt && !/"[^"]*"/.test(rhs) && !expr) b.warn('A comment after a mapping becomes part of the mapping. Put it on its own line.', rs + cmt.index + 1, rs + rhs.length);
    if (!expr && /^:/.test(rhs) && !/<(?:CR|Enter|Return|Left|Space)>/i.test(rhs) && !/\s$/.test(t.slice(rs, re)) && !/[/ ]$/.test(rhs)) b.warn('This mapping opens the command line but does not run the command. Add `<CR>` at the end.', rs, rs + rhs.length);
    if (!expr && /map$/.test(name) && !/nore/.test(name) && !/<Plug>/i.test(rhs) && rhs.includes(lhs) && !rhs.startsWith(lhs)) b.warn(`This mapping contains its own keys and can run forever. Use ${code(name.length === 3 ? 'noremap' : `${name[0]}noremap`)}.`, i, rs + rhs.length);
    return re;
  }

  /** Keys as a list, without looking at what they do. */
  keyList(i: number, end: number, up: Node, text: string) {
    const names: string[] = [];
    for (let p = i; p < end && names.length < 12;) {
      const m = NOTATION.exec(this.t.slice(p, Math.min(end, p + 40))) ?? /^<(?:Plug|SID)>/i.exec(this.t.slice(p, p + 6));
      const k = m ? m[0] : String.fromCodePoint(this.t.codePointAt(p)!), low = k.toLowerCase();
      names.push(low === '<leader>' ? 'the leader key (`mapleader`)' : low === '<localleader>' ? 'the local leader key (`maplocalleader`)' : low === '<plug>' ? `the name ${code(this.t.slice(p, end))} of a plugin` : low === '<sid>' ? 'a name of this script' : m ? keyName(k) ?? code(k) : code(k));
      p += low === '<plug>' ? end - p : k.length;
    }
    this.b.add('keyword', i, end, /:$/.test(text) ? `${text} ${names.join(', then ')}.` : text, up);
  }

  // ---------------------------------------------------------------- other commands

  substitute(i: number, end: number, up: Node): number {
    const { b, t } = this, d = t[i];
    if (i >= end || this.bar(i)) return i;
    const flags = (p: number) => {
      const m = /^[&cegiInp#lr]+/.exec(t.slice(p, Math.min(end, p + 20)));
      if (m) {
        const F: Record<string, string> = { g: 'all matches in a line and not only the first', c: 'asks before each change', i: 'ignores capital and small letters', I: 'capital and small letters matter', e: 'no error if nothing matches', n: 'only counts, changes nothing', '&': 'keeps the flags of the last `:s`', p: 'shows the last changed line', '#': 'shows the last changed line with its number', l: 'shows the last changed line like `:list`', r: 'uses the last search pattern' };
        b.add('option', p, p + m[0].length, `Flags: ${[...new Set(m[0])].map(f => `${code(f)} ${F[f]}`).join(', ')}.`, up);
        p += m[0].length;
      }
      const q = this.skip(p, end), n = /^\d+/.exec(t.slice(q, q + 9));
      if (n) { b.add('number', q, q + n[0].length, `Number of lines: ${n[0]}.`, up); p = q + n[0].length; }
      return this.tail(p, end, up);
    };
    if (/[\w\s"&]/.test(d)) return flags(i);
    const e1 = this.delim(i + 1, end, d);
    if (e1 > i + 1) { const p = b.add('string', i + 1, e1, 'Pattern to look for.', up); this.pattern(i + 1, e1, p); }
    else b.add('operator', i, Math.min(end, i + 1), 'No pattern: uses the last search pattern.', up);
    if (e1 >= end) return end;
    // In the new text, `|` ends the command.
    let e2 = e1 + 1;
    const calc = t.startsWith('\\=', e2);
    while (e2 < end && t[e2] !== d && (calc || !this.bar(e2)) && !(this.inMap && /^<(?:cr|enter)>/i.test(t.slice(e2, e2 + 7)))) e2 += t[e2] === '\\' ? 2 : 1;
    e2 = Math.min(e2, end);
    if (e2 > e1 + 1) {
      const n = b.add('string', e1 + 1, e2, calc ? 'The result of an expression.' : 'New text.', up);
      if (calc) this.expr(e1 + 3, e2, n);
      else if (n) for (const m of t.slice(e1 + 1, e2).matchAll(/\\([\s\S])|&|~/g)) {
        const p = e1 + 1 + m.index, x = m[1];
        const text = m[0] === '&' || x === '0' ? 'The whole match.' : m[0] === '~' ? 'The new text of the last `:s`.' : /[1-9]/.test(x) ? `The text of group ${x}.` : { r: 'A line break.', n: 'A zero byte, and not a line break.', t: 'A tab.', u: 'The next character becomes a capital letter.', l: 'The next character becomes a small letter.', U: 'What follows becomes capital letters.', L: 'What follows becomes small letters.', E: 'Ends `\\U` or `\\L`.', e: 'Ends `\\U` or `\\L`.' }[x] ?? `The character ${code(x)}.`;
        b.add('variable', p, p + m[0].length, text, n);
        if (x === 'n') b.warn('In the new text, `\\n` is a zero byte. Write `\\r` for a line break.', p, p + 2);
      }
    } else if (t[e2] === d || e2 >= end) b.add('operator', e1, Math.min(end, e2 + 1), 'No new text: removes the match.', up);
    return t[e2] === d && e2 < end ? flags(e2 + 1) : e2;
  }

  autocmd(i: number, end: number, up: Node, bang: boolean): number {
    const { b, t } = this;
    if (bang && this.group) this.cleared = true;
    if (i >= end || this.bar(i)) return i;
    let e = this.word(i, end), first = t.slice(i, e);
    if (!first.split(',').every(x => EVENT.has(x.toLowerCase())) && !/[,*]/.test(first)) {
      const n = this.skip(e, end), next = t.slice(n, this.word(n, end));
      if (n >= end || next.split(',').some(x => EVENT.has(x.toLowerCase())) || next === '*') { b.add('identifier', i, e, `Group ${code(first)}.`, up); i = n; e = this.word(i, end); first = t.slice(i, e); if (i >= end) return i; }
    }
    for (let p = i; p < e;) {
      const q = Math.min(e, (t.indexOf(',', p) + 1 || e + 1) - 1), ev = t.slice(p, q), text = EVENT.get(ev.toLowerCase());
      b.add(text || ev === '*' ? 'keyword' : 'unknown', p, q, ev === '*' ? 'All events.' : text ? `When ${text}.` : `${code(ev)} is not in the list of events.`, up, text || ev === '*' ? 'verified' : 'unknown');
      p = q + 1;
    }
    i = this.skip(e, end);
    if (i >= end || this.bar(i)) return i;
    e = this.word(i, end);
    const pat = t.slice(i, e), byType = /^(?:filetype|syntax)$/i.test(first);
    b.add('glob', i, e, pat === '*' ? (byType ? 'For all file types.' : 'For all files.') : pat === '<buffer>' ? 'Only for this buffer.' : byType ? `For the file type${pat.includes(',') ? 's' : ''} ${code(pat)}.` : /^user$/i.test(first) ? `Name of the event: ${code(pat)}.` : `For files that match ${code(pat)}.`, up);
    i = this.skip(e, end);
    for (let m; (m = /^(\+\+once|\+\+nested|nested)(?=\s)/.exec(t.slice(i, i + 12)));) { b.add('option', i, i + m[0].length, m[0] === '++once' ? 'Runs only once.' : 'Its command can start other automatic commands.', up); i = this.skip(i + m[0].length, end); }
    if (i >= end) return end;
    if (/^\{\s*(?:#.*)?$/.test(t.slice(i, end))) { b.add('operator', i, i + 1, 'Starts a block of commands.', up); return end; }
    if (!bang && !this.warned && (!this.group || !this.cleared) && this.script && !/<buffer>/.test(pat)) {
      this.warned = true;
      b.warn(this.group ? 'Put `autocmd!` at the start of the group. Without it, the commands run twice after the file is read again.' : 'Put automatic commands into an `augroup` with `autocmd!`. Without it, they run twice after the file is read again.', up?.start ?? i, end);
    }
    this.statements(i, end, up);
    return end;
  }
  /** True for a whole file, false for a single command. */
  script = false;

  define(i: number, end: number, up: Node): number {
    const { b, t } = this;
    const A: Record<string, string> = { nargs: 'Number of arguments: `0`, `1`, `?` none or one, `*` any number, `+` one or more.', complete: 'How the arguments are completed.', range: 'Accepts a range of lines.', count: 'Accepts a number.', bang: 'Accepts `!`.', bar: 'Another command can follow after a vertical bar.', register: 'The first argument can be a register.', buffer: 'Only for this buffer.', addr: 'What the range counts, e.g. lines or buffers.', keepscript: 'Messages name the place where the command is used.' };
    for (let m; (m = /^-(\w+)(?:=\S+)?/.exec(t.slice(i, Math.min(end, i + 200))));) { b.add('option', i, i + m[0].length, Object.hasOwn(A, m[1]) ? A[m[1]] : 'Unknown attribute.', up, Object.hasOwn(A, m[1]) ? 'verified' : 'unknown'); i = this.skip(i + m[0].length, end); }
    if (i >= end || this.bar(i)) return i;
    const e = this.word(i, end), n = t.slice(i, e);
    b.add('identifier', i, e, `Name of the new command: ${code(n)}.`, up);
    if (/^[a-z]/.test(n)) b.error('The name of your own command must start with a capital letter.', i, e);
    i = this.skip(e, end);
    if (i >= end) return end;
    const s = b.add('clause', i, end, 'What the command runs.', up);
    this.statements(i, end, s);
    return end;
  }

  func(name: string, i: number, end: number, up: Node): number {
    const { b, t } = this, m = /^(?:[gsbwt]:|<SID>)?[A-Za-z_][\w#.]*/.exec(t.slice(i, end));
    if (!m) { this.unblock(); return this.tail(i, end, up); }
    const open = i + m[0].length, p = this.skip(open, end);
    if (t[p] !== '(') { this.unblock(); b.add('identifier', i, open, `Shows the function ${code(m[0])}.`, up); return this.tail(open, end, up); }
    b.add('identifier', i, open, `Name of the function: ${code(m[0])}.${m[0].startsWith('s:') ? ' `s:` means only this script can use it.' : ''}`, up);
    if (name === 'function' && /^[a-z][\w]*$/.test(m[0]) && !this.vim9) b.error('The name of a function must start with a capital letter or `s:`.', i, open);
    const e = this.close(p, end);
    if (e < 0) { b.error('This `(` is never closed.', p, p + 1); return end; }
    if (e > p + 1) { const a = b.add('clause', p + 1, e, name === 'def' ? 'Arguments with their types.' : 'Arguments. Inside of the function they start with `a:`.', up); this.params(p + 1, e, a); }
    let k = this.skip(e + 1, end);
    if (name === 'def' && t[k] === ':') { const q = this.word(this.skip(k + 1, end), end); b.add('type', k, q, 'Type of the result.', up); k = q; }
    const F: Record<string, string> = { abort: 'Stops at the first error.', range: 'Runs once for a range of lines.', dict: 'Belongs to a dictionary: `self` is the dictionary.', closure: 'Can use variables of the function around it.' };
    for (let w; (w = /^\w+/.exec(t.slice(this.skip(k, end), end))) && Object.hasOwn(F, w[0]);) { k = this.skip(k, end); b.add('keyword', k, k + w[0].length, F[w[0]], up); k += w[0].length; }
    return this.tail(k, end, up);
  }
  params(i: number, end: number, up: Node) {
    for (let p = i; p < end;) {
      let e = p, d = 0; while (e < end && (d || this.t[e] !== ',')) { if (/[([{<]/.test(this.t[e])) d++; else if (/[)\]}>]/.test(this.t[e])) d--; e++; }
      const v = this.t.slice(p, e).trim();
      this.b.add('variable', p, e, v === '...' ? 'Any number of further arguments.' : /=/.test(v) ? 'Argument with a default value.' : 'Argument.', up);
      p = e + 1;
    }
  }

  let(name: string, i: number, end: number, up: Node): number {
    const { b, t } = this;
    if (i >= end || this.bar(i)) return i;
    if (this.vim9 && name === 'let') b.error('Vim9 script has no `let`. Write `var` for a new variable, and only the name for an old one.', i, this.word(i, end));
    const h = /^([\w:.#]+)\s*=<<\s*(?:trim\s+)?(?:eval\s+)?(\S+)\s*$/.exec(t.slice(i, end));
    if (h) { b.add('variable', i, i + h[1].length, 'Name of the variable. It gets a list with the lines that follow.', up); const p = i + t.slice(i, end).indexOf('=<<'); b.add('operator', p, end, `All lines up to ${code(h[2])}. \`trim\` removes the indent.`, up); return end; }
    const type = (name !== 'let' || this.vim9) && /^(\w+)\s*:\s*([\w<>, ]+?)(?=\s*=|\s*$)/.exec(t.slice(i, end));
    if (type) { b.add('variable', i, i + type[1].length, 'Name of the variable.', up); b.add('type', i + type[0].length - type[2].length, i + type[0].length, `Type ${code(type[2])}.`, up); return this.expr(i + type[0].length, end, up); }
    const ld = /^(?:g:)?map(?:local)?leader\s*=\s*(["'])(.*?)\1/.exec(t.slice(i, Math.min(end, i + 80)));
    if (ld && this.leaderUsed) b.warn('Mappings above this line still use the old leader key. Put this line before them.', i, i + ld[0].length);
    if (/^\S+\s*$/.test(t.slice(i, end)) && name === 'let') { this.b.add('variable', i, end, 'Shows the value of this variable.', up); return end; }
    return this.expr(i, end, up);
  }

  switches(name: string, i: number, end: number, up: Node): number {
    const S: Record<string, string> = name === 'syntax'
      ? { on: 'Turns colors on, with the default colors.', enable: 'Turns colors on and keeps your own colors.', off: 'Turns colors off.', clear: 'Removes the rules.', reset: 'Sets the default colors again.', sync: 'How far back Vim looks to find the right colors.', match: 'Rule: text that matches a pattern.', keyword: 'Rule: these words.', region: 'Rule: text between a start and an end.', cluster: 'Group of rules.', include: 'Uses the rules of another file.', case: 'Whether capital and small letters matter.', manual: 'Colors only for buffers where `syntax` is set.' }
      : { on: 'Turns it on.', off: 'Turns it off.', plugin: 'Settings for each file type.', indent: 'Indent rules for each file type.', detect: 'Finds the file type again.' };
    const e = Math.max(this.word(i, end), Math.min(i + 1, end)), w = this.t.slice(i, e);
    if (i >= end || this.bar(i)) return i;
    if (!Object.hasOwn(S, w)) return this.tail(i, end, up);
    this.b.add('keyword', i, e, S[w], up);
    i = this.skip(e, end);
    if (name === 'filetype') return this.switches(name, i, end, up);
    if (!/^(?:match|keyword|region|cluster|include)$/.test(w)) return this.tail(i, end, up);
    const g = this.word(i, end);
    this.b.add('identifier', i, g, `Name of the group: ${code(this.t.slice(i, g))}.`, up);
    i = this.skip(g, end);
    while (i < end && !this.bar(i)) {
      const k = /^(start|end|skip|contained|contains|containedin|nextgroup|skipwhite|oneline|keepend|matchgroup|transparent|display|conceal|cchar)\b=?/.exec(this.t.slice(i, i + 16));
      if (k) {
        const D: Record<string, string> = { start: 'Pattern for the start.', end: 'Pattern for the end.', skip: 'Pattern that does not count as end.', contained: 'Only inside of other groups.', contains: 'Groups that are allowed inside.', containedin: 'Groups in which this one is allowed.', nextgroup: 'Groups that can follow.', skipwhite: 'Spaces are allowed before the next group.', oneline: 'Only in a single line.', keepend: 'Inner groups end here too.', matchgroup: 'Group for the start and end.', transparent: 'Has no color of its own.', display: 'Faster: only for visible text.', conceal: 'Can be hidden.', cchar: 'Sign that is shown instead.' };
        this.b.add('option', i, i + k[0].length, D[k[1]], up); i += k[0].length;
        if (k[0].endsWith('=') && /^(?:start|end|skip)$/.test(k[1])) i = this.delimited(i, end, up);
        else if (k[0].endsWith('=')) { const v = this.word(i, end); this.b.add('identifier', i, v, 'Name or list of names.', up); i = v; }
      } else if (w !== 'keyword' && !/\w/.test(this.t[i])) i = this.delimited(i, end, up);
      else { const v = Math.max(this.word(i, end), i + 1); this.b.add('string', i, v, w === 'keyword' ? 'Word that gets the color.' : 'Setting.', up); i = v; }
      i = this.skip(i, end);
    }
    return i;
  }

  highlight(i: number, end: number, up: Node): number {
    const { b, t } = this;
    const K: Record<string, string> = { ctermfg: 'Text color in the terminal', ctermbg: 'Background color in the terminal', cterm: 'Style in the terminal', guifg: 'Text color with 24-bit colors', guibg: 'Background color with 24-bit colors', gui: 'Style with 24-bit colors', guisp: 'Color of the line below the text', term: 'Style in a terminal without colors', font: 'Font' };
    let link = false, n = 0;
    while (i < end && !this.bar(i)) {
      if (t[i] === '"') return this.tail(i, end, up);
      const e = Math.max(this.word(i, end), i + 1), v = t.slice(i, e), m = /^(\w+)=(.*)$/s.exec(v);
      if (m && Object.hasOwn(K, m[1])) b.add('option', i, e, `${K[m[1]]}: ${code(m[2])}.`, up);
      else if (/^(?:clear|default|def|link)$/.test(v) && n < 2) { if (v === 'link') link = true; b.add('keyword', i, e, v === 'clear' ? 'Back to the default colors.' : v === 'link' ? 'The first group gets the colors of the second.' : 'Only if the group has no colors yet.', up); }
      else { n++; b.add('identifier', i, e, link && n === 2 ? `Takes the colors of ${code(v)}.` : `Highlight group ${code(v)}.`, up); }
      i = this.skip(e, end);
    }
    return i;
  }

  sort(i: number, end: number, up: Node): number {
    const F: Record<string, string> = { u: 'keeps only one of equal lines', i: 'ignores capital and small letters', n: 'by the first number in the line', f: 'by the first decimal number', x: 'by the first hexadecimal number', o: 'by the first octal number', b: 'by the first binary number', r: 'by the match of the pattern', l: 'by the rules of the language' };
    while (i < end && !this.bar(i)) {
      const m = /^[uinfxobrl]+(?=\s|$|\||\/)/.exec(this.t.slice(i, Math.min(end, i + 12)));
      if (m) { this.b.add('option', i, i + m[0].length, `Sorts ${[...m[0]].map(f => F[f]).join(', ')}.`.replace(/^Sorts (keeps|ignores)/, (_, x) => x[0].toUpperCase() + x.slice(1)), up); i = this.skip(i + m[0].length, end); }
      else if (/[/#+]/.test(this.t[i])) i = this.skip(this.delimited(i, end, up), end);
      else return this.tail(i, end, up);
    }
    return i;
  }

  embedLua(i: number, end: number, up: Node) {
    const n = this.b.add('string', i, end, 'Lua code.', up);
    if (!n) return;
    const r = lua(this.b.src.slice(n.start, n.end)), at = n.start;
    const move = (x: SyntaxNode, p: SyntaxNode) => { const m = this.b.add(x.kind, x.start + at, x.end + at, x.explanation ?? '', p, x.confidence); if (m) x.children.forEach(c => move(c, m)); };
    r.nodes.forEach(x => move(x, n));
    this.b.diagnostics.push(...r.diagnostics.map(d => ({ ...d, start: d.start + at, end: d.end + at })));
  }

  // ---------------------------------------------------------------- expressions

  /** Place of the bracket that closes the one at i, or -1. */
  close(i: number, end: number): number {
    const { t } = this, stack: string[] = [], pair: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
    for (; i < end; i++) {
      const c = t[i];
      if (c === '"' || c === "'") { const e = this.text(i, end); if (e < 0) { if (c === '"') continue; return -1; } i = e - 1; }
      else if (pair[c]) stack.push(pair[c]);
      else if (c === ')' || c === ']' || c === '}') { if (stack.pop() !== c) return -1; if (!stack.length) return i; }
    }
    return -1;
  }
  /** The same, but `(x) => {` at the end of a line opens a block that goes on in the next lines. */
  closeOr(i: number, end: number): number { const e = this.close(i, end); return e < 0 && this.vim9 && /=>\s*\{\s*$/.test(this.t.slice(i, end)) ? end : e; }
  /** End of the text in quotes at i, or -1. */
  text(i: number, end: number): number {
    const q = this.t[i], fill = this.t[i - 1] === '$';
    for (let k = i + 1; k < end; k++) {
      if (fill && this.t[k] === '{') { if (this.t[k + 1] === '{') { k++; continue; } const e = this.close(k, end); if (e > 0) { k = e; continue; } }
      if (q === '"' && this.t[k] === '\\') { k++; continue; }
      if (this.t[k] === '\n') return -1;
      if (this.t[k] === q) { if (q === "'" && this.t[k + 1] === q) { k++; continue; } return k + 1; }
    }
    return -1;
  }

  /** Finds `=` where `==` is meant. */
  single(i: number, end: number) {
    const m = /^[\w:&@.#]+\s*=(?![=~#?])/.exec(this.t.slice(i, Math.min(end, i + 200)));
    if (m) this.b.error('`=` sets a value. Write `==` to compare.', i + m[0].length - 1, i + m[0].length);
  }

  expr(i: number, end: number, up?: Node, several = false): number {
    const { b, t } = this;
    if (this.depth >= MAX_DEPTH) { b.add('unknown', i, end, 'Nested too deep to explain.', up, 'unknown'); return end; }
    this.depth++;
    /** True after a value, when an operator can follow. */
    let after = false, last = '', plus = -1;
    const join = (at: number) => { if (last === 'text' || t[at] === '"' || t[at] === "'") b.warn(`\`+\` adds numbers. Join texts with ${this.vim9 ? '`..`' : '`.`'}.`, plus, plus + 1); };
    const done = (p: number) => { this.depth--; return p; };
    while ((i = this.skip(i, end)) < end) {
      const c = t[i], rest = t.slice(i, Math.min(end, i + 120));
      let m: RegExpExecArray | null;
      if (this.bar(i) && !(c === '|' && t[i + 1] === '|')) return done(i);
      const value = (kind: 'string' | 'number' | 'variable' | 'keyword', len: number, text: string, conf: 'verified' | 'inferred' | 'unknown' = 'verified') => {
        if (after && !several && !this.gap) this.gap = i;
        b.add(kind, i, i + len, text, up, conf);
        if (plus >= 0) join(i);
        plus = -1; last = kind === 'string' ? 'text' : kind; after = true; i += len;
      };
      if ((c === '"' || c === "'") || (m = /^\$["']/.exec(rest))) {
        const p = c === '$' ? i + 1 : i;
        if (c === '"' && after && !several) { b.add('comment', i, end, 'Comment: ignored.', up); return done(end); }
        const e = this.text(p, end);
        if (e < 0) {
          if (c === '"' && (after || !rest.trim())) { b.add('comment', i, end, 'Comment: ignored.', up); return done(end); }
          b.add('string', i, end, 'Text that never ends.', up); b.error(`This text has no closing ${code(t[p])}.`, i, i + 1); return done(end);
        }
        value('string', e - i, c === '$' ? 'Text. Expressions in `{ }` are filled in.' : c === "'" ? 'Text. Signs such as `\\` have no special meaning in it.' : /\\/.test(t.slice(i, e)) ? 'Text with special signs, such as `\\n` for a line break or `\\<CR>` for a key.' : 'Text.');
        continue;
      }
      if (c === '#' && this.vim9 && /\s/.test(t[i - 1] ?? ' ')) { b.add('comment', i, end, 'Comment: ignored.', up); return done(end); }
      if (!after || several) {
        if ((m = /^(?:0x[\da-f]+|0b[01]+|0o?[0-7]+|\d+(?:\.\d+(?:e[-+]?\d+)?)?)/i.exec(rest))) { value('number', m[0].length, 'Number.'); continue; }
        if ((m = /^&(?:([gl]):)?([a-z_]+)/.exec(rest))) { const o = OPTS.get(m[2]); value('variable', m[0].length, o ? `Option ${code(o.name)}${m[1] === 'l' ? ' of this window or buffer' : m[1] === 'g' ? ', the global value' : ''}: ${o.text[0].toLowerCase()}${o.text.slice(1)}.` : `Option ${code(m[2])}.`, o ? 'verified' : 'inferred'); continue; }
        if ((m = /^\$\w+/.exec(rest))) { value('variable', m[0].length, m[0] === '$MYVIMRC' ? 'Path of your vimrc file.' : `Environment variable ${code(m[0].slice(1))}.`); continue; }
        if ((m = /^@[a-zA-Z0-9"*+_/%#:.=-]?/.exec(rest))) { value('variable', m[0].length, register(m[0][1] ?? '"')); continue; }
      }
      if (!after && (m = /^<([a-z][-a-z]*\d?)>/i.exec(rest)) && Object.hasOwn(FILLED, m[1].toLowerCase())) { value('variable', m[0].length, FILLED[m[1].toLowerCase()]); continue; }
      if (c === '(' || c === '[' || c === '{') {
        if (c === '{' && this.vim9 && !this.t.slice(i + 1, end).trim() && /=>\s*$/.test(t.slice(Math.max(0, i - 5), i))) { b.add('operator', i, i + 1, 'Starts a block of commands.', up); return done(end); }
        const e = this.closeOr(i, end);
        if (e < 0) { b.add('unknown', i, end, 'Never closed.', up, 'structural'); b.error(`This ${code(c)} is never closed.`, i, i + 1); return done(end); }
        const lambda = c === '{' && /^\{\s*(?:[\w, ]|\.\.\.)*->/.test(rest) || c === '(' && this.vim9 && /^\)(?::\s*\w+)?\s*=>/.test(t.slice(e, e + 30));
        const touch = after && !/\s/.test(t[i - 1] ?? ' ');
        const n = b.add('clause', i, e + 1, lambda ? (c === '{' ? 'Small function (lambda): arguments, `->`, result.' : 'Arguments of a small function (lambda).') : c === '(' ? (touch ? 'Calls it with these values.' : 'Group.') : c === '[' ? (touch ? 'Item, or part of a text or list. The first has the number 0.' : e === i + 1 ? 'Empty list.' : 'List.') : e === i + 1 ? 'Empty dictionary.' : 'Dictionary: names with values.', up);
        // The inner part has its own bars: `[a, b]` never ends a command.
        this.expr(i + 1, e, n, true);
        i = e + 1; after = true; last = 'group'; plus = -1;
        continue;
      }
      if (c === ')' || c === ']' || c === '}') { b.error(`This ${code(c)} closes nothing.`, i, i + 1); b.add('unknown', i, i + 1, 'Nothing is open here.', up, 'unknown'); i++; after = true; continue; }
      if (after && (m = /^\.(\w+)/.exec(rest)) && !/\s/.test(t[i - 1] ?? ' ') && !/^\.\d/.test(rest) && last !== 'text' && !/^\.[bwtglsav]:/.test(rest)) { b.add('variable', i, i + m[0].length, `Entry ${code(m[1])}.`, up); i += m[0].length; if (t[i] === '(') last = 'group'; continue; }
      if ((m = NAME.exec(rest)) || (m = /^(?:a:\d+|[bwtglsav]:(?!\w))/.exec(rest))) {
        const w = m[0];
        if (/^(?:is|isnot|in)$/.test(w) && after || /^is(?:not)?[#?]/.test(rest) && after) { const k = /^is(?:not)?[#?]?|^in/.exec(rest)![0]; b.add('operator', i, i + k.length, k.startsWith('isnot') ? 'Not the same item.' : k === 'in' ? 'Of these items.' : 'The same item.', up); i += k.length; after = false; continue; }
        const autoload = w.includes('#');
        if (t[i + w.length] === '(' || last === 'arrow' && t[i + w.length] === '(') { i = this.call(i, i + w.length, end, up); after = true; last = 'group'; plus = -1; continue; }
        const scope = /^([bwtglsav]):/.exec(w)?.[1];
        const text = Object.hasOwn(KNOWN_VARS, w) ? KNOWN_VARS[w] : w.length === 2 && scope ? `All variables: ${SCOPES[scope]}.` : scope === 'a' ? `Argument ${code(w.slice(2))} of the function.` : scope ? `Variable ${code(w)}, ${SCOPES[scope]}.` : autoload ? `Variable ${code(w)} of an autoload script.` : `Variable ${code(w)}.`;
        value(/^(?:true|false|null|v:true|v:false|v:null)$/.test(w) ? 'keyword' : 'variable', w.length, text);
        continue;
      }
      m = /^(?:[=!]=[#?]?|[=!]~[#?]?|=>|->|<=|>=|&&|\|\||\?\?|\.\.\.|\.\.=|<<|>>|\.\.|[-+*/%.]=|[<>][#?]?|[-+*/%.!?:,;=])/.exec(rest);
      if (m) {
        const k = m[0].replace(/^([<>])[#?]$/, '$1');
        b.add('operator', i, i + m[0].length, OPS[k] ?? 'Operator.', up);
        plus = k === '+' && after ? i : -1;
        after = false;
        last = k === '->' ? 'arrow' : last === 'text' && k === '+' ? 'text' : '';
        i += m[0].length;
        continue;
      }
      b.add('unknown', i, i + 1, 'Not part of an expression.', up, 'unknown'); i++;
    }
    return done(i);
  }
  private gap = 0;

  call(i: number, open: number, end: number, up: Node): number {
    const { b, t } = this, name = t.slice(i, open), e = this.closeOr(open, end);
    const text = FUNCS.get(name);
    const PL: Record<string, string> = { 'plug#begin': 'Starts the list of plugins (vim-plug).', 'plug#end': 'Ends the list of plugins and loads them (vim-plug).', 'vundle#begin': 'Starts the list of plugins (Vundle).', 'vundle#end': 'Ends the list of plugins (Vundle).', 'pathogen#infect': 'Loads all plugins in the folder `bundle` (Pathogen).' };
    const own = Object.hasOwn(PL, name) ? PL[name] : /^s:|<SID>/.test(name) ? `Calls the function ${code(name)} of this script.` : name.includes('#') ? `Calls the function ${code(name.split('#').pop()!)} of the autoload script ${code(name.split('#').slice(0, -1).join('/') + '.vim')}.` : /^nvim_/.test(name) ? 'Function of the API of Neovim.' : /^[A-Z]|:/.test(name) ? `Calls the function ${code(name)}.` : undefined;
    if (e < 0) { b.add('unknown', i, end, 'The call is never closed.', up, 'structural'); b.error(`The \`(\` after ${code(name)} is never closed.`, open, open + 1); return end; }
    if (name === 'plug#begin') this.plug = { start: i, end: e + 1 };
    if (name === 'plug#end') this.plug = undefined;
    const n = b.add('clause', i, Math.min(end, e + 1), text ? `${text}.` : own ?? (this.vim9 ? `Calls the function ${code(name)}.` : `${code(name)} is not in the list of functions.`), up, text || own ? 'verified' : this.vim9 ? 'inferred' : 'unknown');
    this.expr(open + 1, e, n, true);
    return e + 1;
  }

  // ---------------------------------------------------------------- patterns

  /** A pattern of Vim, as a flat list. Plain text needs no parts. */
  pattern(i: number, end: number, up: Node) {
    const { b, t } = this;
    if (!up || i >= end || /^[\w ,;:-]*$/.test(t.slice(i, end))) return;
    let very = false, from = i;
    const flush = (p: number) => { if (p > from) b.add('string', from, p, p - from === 1 ? `The character ${code(t.slice(from, p))}.` : `The text ${code(t.slice(from, p))}.`, up); };
    const put = (len: number, text: string, kind: 'keyword' | 'operator' | 'glob' | 'string' = 'keyword') => { flush(i); b.add(kind, i, i + len, text, up); i += len; from = i; };
    const E: Record<string, string> = { '<': 'Start of a word.', '>': 'End of a word.', s: 'A space or tab.', S: 'No space or tab.', d: 'A digit.', D: 'No digit.', w: 'A letter, digit or `_`.', W: 'No letter, digit or `_`.', a: 'A letter.', A: 'No letter.', l: 'A small letter.', L: 'No small letter.', u: 'A capital letter.', U: 'No capital letter.', x: 'A hexadecimal digit.', h: 'A letter or `_`.', i: 'A character of a name (`isident`).', k: 'A character of a word (`iskeyword`).', f: 'A character of a file name (`isfname`).', p: 'A visible character.', n: 'A line break.', t: 'A tab.', r: 'A carriage return.', e: 'The Esc character.', c: 'Ignores capital and small letters.', C: 'Capital and small letters matter.', v: 'From here most signs have a meaning without a backslash.', V: 'From here signs have no meaning: only the backslash does.', m: 'From here the normal rules hold.', M: 'From here only `^` and `$` have a meaning.', zs: 'The match starts here.', ze: 'The match ends here.', '%^': 'Start of the file.', '%$': 'End of the file.', '%V': 'Inside of the selection.', '%#': 'At the cursor.', '_s': 'A space, tab or line break.', '_.': 'Any character, also a line break.', '_^': 'Start of a line.', '_$': 'End of a line.' };
    const Q: Record<string, string> = { '+': 'Once or more.', '=': 'Once or not at all.', '?': 'Once or not at all.', '|': 'Or.', '&': 'And: both parts must match here.', '(': 'Starts a group that remembers its text.', '%(': 'Starts a group that remembers nothing.', ')': 'Ends the group.', '<': E['<'], '>': E['>'], '@=': 'The part before must match here, but does not count.', '@!': 'The part before must not match here.', '@<=': 'The part before must stand before this place.', '@<!': 'The part before must not stand before this place.', '@>': 'The part before matches as a whole.' };
    const times = (s: string) => { const m = /^\\?\{(-?)(\d*)(,?)(\d*)\\?\}$/.exec(s); if (!m) return 'Number of times.'; const few = m[1] ? ', as few as possible' : ''; return `${!m[2] && !m[4] ? 'Any number of times or not at all' : !m[3] ? `Exactly ${m[2]} times` : !m[4] ? `${m[2]} times or more` : `${m[2] || 0} to ${m[4]} times`}${few}.`; };
    while (i < end) {
      const rest = t.slice(i, Math.min(end, i + 60)), c = rest[0];
      let m: RegExpExecArray | null;
      if (c === '\\') {
        const s = rest.slice(1);
        if ((m = /^(?:z[se]|%[\^$V#]|_[s.^$])/.exec(s))) put(m[0].length + 1, E[m[0]]);
        else if (!very && (m = /^(?:%\(|@<?[=!]|@>|[+=?|&()])/.exec(s))) put(m[0].length + 1, Q[m[0]], 'operator');
        else if (!very && (m = /^\{-?\d*,?\d*\\?\}/.exec(s))) put(m[0].length + 1, times(m[0]), 'operator');
        else if (/^[1-9]/.test(s)) put(2, `The same text as group ${s[0]}.`);
        else if (/^%[dxuU]/.test(s)) { m = /^%[dxuU][\da-f]+/i.exec(s); put((m?.[0].length ?? 2) + 1, 'Character by its code.'); }
        else if ((m = /^%[<>]?\d+[lcv]/.exec(s))) put(m[0].length + 1, `Place in the file: ${m[0].includes('<') ? 'before ' : m[0].includes('>') ? 'after ' : ''}${m[0].endsWith('l') ? 'line' : 'column'} ${/\d+/.exec(m[0])![0]}.`);
        else if (s[0] === 'v') { very = true; put(2, E.v); }
        else if (s && Object.hasOwn(E, s[0]) && !(very && /[<>]/.test(s[0]))) { if (/[mMV]/.test(s[0])) very = false; put(2, E[s[0]]); if (s[0] === 'V') { i = end; } }
        else i += Math.min(2, end - i);
      } else if (c === '[') {
        let e = i + 1; if (t[e] === '^') e++; if (t[e] === ']') e++;
        while (e < end && t[e] !== ']') { if (t.startsWith('[:', e) && t.indexOf(':]', e) > 0) e = t.indexOf(':]', e) + 2; else e += t[e] === '\\' ? 2 : 1; }
        if (e >= end) { i++; continue; }
        const inner = t.slice(i + 1, e);
        put(e + 1 - i, inner[0] === '^' ? `One character that is not one of ${code(inner.slice(1))}.` : `One of these characters: ${code(inner)}.`, 'glob');
      } else if (c === '.') put(1, 'Any character except a line break.');
      else if (c === '*' && i > from - 1) put(1, 'The part before, any number of times or not at all.', 'operator');
      else if (c === '^' && (from === i && (i === up.start || i === up.start + 1 || /[|(&]/.test(t[i - 1])))) put(1, 'Start of the line.');
      else if (c === '$' && (i + 1 >= end || /^\$(?:\\[|)&]|[|)])/.test(rest))) put(1, 'End of the line.');
      else if (c === '~' && !very) put(1, 'The new text of the last `:s`.');
      else if (very && (m = /^(?:%\(|@<?[=!]|@>|[+=?|&()<>])/.exec(rest))) put(m[0].length, Q[m[0]], 'operator');
      else if (very && (m = /^\{-?\d*,?\d*\}/.exec(rest))) put(m[0].length, times(m[0]), 'operator');
      else i++;
    }
    flush(end);
  }

  // ---------------------------------------------------------------- keys

  /** Splits keys: one character, or a name in `< >`. */
  key(i: number, end: number): string {
    if (i >= end) return '';
    const m = this.t[i] === '<' && NOTATION.exec(this.t.slice(i, Math.min(end, i + 24)));
    return m ? m[0] : String.fromCodePoint(this.t.codePointAt(i)!);
  }

  keys(i: number, end: number, up: Node, mode: string) {
    const { b, t } = this;
    let recording = false, back = mode;
    for (let n = 0; n < 20000; n++) {
      if (mode !== 'insert') i = this.skip(i, end);
      if (i >= end) return;
      const at = i, k = this.key(i, end), key = normal(k), low = key.toLowerCase();
      const add = (e: number, text: string, kind: 'keyword' | 'clause' = 'keyword') => { const x = b.add(kind, at, e, text, up); i = Math.max(e, at + 1); return x; };
      const unknown = (e: number, text: string) => { b.add('unknown', at, e, text, up, 'unknown'); i = Math.max(e, at + 1); };

      if (/^<(?:cmd|scriptcmd)>$/.test(low)) {
        const e = this.enter(i + k.length, end), x = add(Math.min(end, e + this.key(e, end).length), 'Runs a command without leaving the mode.', 'clause');
        this.nested(at + k.length, e, x); continue;
      }
      if (low === '<leader>' || low === '<localleader>') { add(i + k.length, `Presses the ${low === '<leader>' ? '' : 'local '}leader key.`); continue; }
      const plug = /^<(?:Plug|SID)>\S*/i.exec(t.slice(i, Math.min(end, i + 100)));
      if (plug) { add(i + plug[0].length, /^<plug>/i.test(plug[0]) ? `Runs the action ${code(plug[0])} of a plugin.` : `Runs ${code(plug[0])} of this script.`); continue; }
      if (low === '<nop>') { add(i + k.length, 'Does nothing.'); continue; }

      if (mode === 'insert' || mode === 'terminal' || mode === 'command') {
        if (mode === 'insert') {
          const two = low === '<c-x>' ? normal(this.key(i + k.length, end)) : '';
          if (two && Object.hasOwn(IN_INSERT, key + two)) { add(i + k.length + this.key(i + k.length, end).length, IN_INSERT[key + two]); continue; }
          if (low === '<c-r>') { let r = this.key(i + k.length, end), e = i + k.length + r.length; if (/^<c-[rop]>$/i.test(r)) { r = this.key(e, end); e += r.length; } if (r === '=') { const x = this.enter(e, end); const node = add(Math.min(end, x + this.key(x, end).length), 'Inserts the result of an expression.', 'clause'); this.expr(e, x, node); } else add(e, `Inserts: ${register(r)[0].toLowerCase()}${register(r).slice(1)}`); continue; }
          if (low === '<c-v>' || low === '<c-q>' || low === '<c-k>') { let e = i + k.length; const c = low === '<c-k>' ? 2 : 1; for (let q = 0; q < c; q++) e += this.key(e, end).length; add(e, low === '<c-k>' ? 'Inserts a special character by two keys.' : 'Inserts the next key as it is, or a character by its code.'); continue; }
          if (Object.hasOwn(IN_INSERT, key)) { add(i + k.length, IN_INSERT[key]); if (/^<(?:esc|c-\[|c-c)>$/.test(low)) { mode = 'normal'; back = 'normal'; } else if (low === '<c-o>') { mode = 'once'; } continue; }
        } else if (mode === 'command' && Object.hasOwn(IN_COMMAND, key)) { add(i + k.length, IN_COMMAND[key]); continue; }
        else if (mode === 'terminal' && /^<C-\\><C-[no]>/i.test(t.slice(i, i + 11))) { add(i + 10, 'Goes from the terminal to Normal mode.'); mode = 'normal'; continue; }
        if (k.length > 1 && k[0] === '<') { const name = keyName(k); if (name) add(i + k.length, `Presses ${name}.`); else unknown(i + k.length, 'Not a key of Vim.'); continue; }
        // Text up to the next special key.
        let e = i; while (e < end && !(t[e] === '<' && this.key(e, end).length > 1)) e++;
        const w = b.add('string', i, e, mode === 'insert' ? 'Types this text.' : mode === 'command' ? 'Text on the command line.' : 'Types this text in the terminal.', up);
        if (!w) { i = e; continue; }
        i = e; continue;
      }

      // Normal and Visual mode: ["x] [count] command.
      let p = i, count = '', reg = '';
      const parts: [number, number, string, 'number' | 'variable' | 'keyword'][] = [];
      for (let q = 0; q < 3; q++) {
        const d = /^[1-9]\d*/.exec(t.slice(p, Math.min(end, p + 9)));
        if (d) { count = d[0]; parts.push([p, p + count.length, `Number: ${count}.`, 'number']); p += count.length; }
        else if (t[p] === '"' && p + 1 < end) { reg = t[p + 1]; parts.push([p, p + 2, register(reg), 'variable']); p += 2; }
        else break;
        p = this.skip(p, end);
      }
      if (p >= end) { unknown(end, count ? 'A number: the command after it is missing.' : 'The command is missing.'); return; }
      const k1 = this.key(p, end), key1 = normal(k1);
      const N = +count;
      const finish = (e: number, text: string) => {
        const x = add(e, text + (reg ? ` Uses register ${code(reg)}.` : ''), parts.length > 1 ? 'clause' : 'keyword');
        if (x && parts.length > 1) for (const [s, z, txt, kind] of parts) b.add(kind, s, z, txt, x);
        if (mode === 'once') mode = 'insert';
      };

      if (key1 === ':' ) {
        const e = this.enter(p + 1, end), x = b.add('clause', at, Math.min(end, e + this.key(e, end).length), `Runs a command${count ? ` for ${count} lines` : mode === 'visual' ? ' for the selected lines' : ''}.`, up);
        b.add('operator', p, p + 1, 'Opens the command line.', x);
        this.nested(p + 1, e, x);
        if (e < end) b.add('keyword', e, e + this.key(e, end).length, 'Enter: runs the command.', x);
        i = Math.min(end, e + this.key(e, end).length); mode = back === 'insert' ? 'insert' : 'normal';
        continue;
      }
      const move = (q: number, op: boolean): { e: number; text: string; line: boolean } | undefined => {
        const m1 = this.key(q, end), n1 = normal(m1);
        if (n1 === '/' || n1 === '?') { const e = this.enter(q + 1, end), z = Math.min(end, e + this.key(e, end).length), s = t.slice(q + 1, e); return { e: z, text: `to the ${n1 === '/' ? 'next' : 'previous'} match of ${code(s) === '``' ? 'the last search' : code(s)}`, line: false }; }
        const two = m1 + this.key(q + m1.length, end), n2 = n1 + normal(this.key(q + m1.length, end));
        for (const [name, len] of [[n2, two.length], [n1, m1.length]] as const) {
          if (Object.hasOwn(MOVE_CHAR, name)) { const c = this.key(q + len, end); if (!c) return undefined; return { e: q + len + c.length, text: MOVE_CHAR[name].replace('@', MARKS[c] && /['`]$/.test(name) ? `${code(c)} (${MARKS[c]})` : keyName(c) ?? code(c)) + (N > 1 && !/['`]$/.test(name) ? `, number ${N}` : ''), line: /'$/.test(name) }; }
          for (const [tab, line] of [[LINE_MOVES, true], [MOVES, false]] as const) if (Object.hasOwn(tab, name)) {
            if (op && name === '|') return undefined;
            const [one, many] = tab[name].split(';;');
            return { e: q + len, text: N > 0 && many ? many.replace(/N - 1/, String(N - 1)).replace(/\bN\b/g, String(N)) : one, line };
          }
        }
        return undefined;
      };

      // Operators.
      const k2 = k1 + this.key(p + k1.length, end), op = Object.hasOwn(OPERATORS, k2) ? k2 : Object.hasOwn(OPERATORS, key1) && !(key1 === 'd' && /^d[op]$/.test(k2)) ? k1 : '';
      if (op) {
        const [verb, tail] = OPERATORS[op];
        if (mode === 'visual') { parts.push([p, p + op.length, `${verb} the selection${tail}.`, 'keyword']); finish(p + op.length, `${verb} the selection${tail}.`); mode = op === 'c' ? 'insert' : 'normal'; continue; }
        parts.push([p, p + op.length, 'Operator: waits for a movement or a text object.', 'keyword']);
        let q = this.skip(p + op.length, end), c2 = '';
        const d = /^[1-9]\d*/.exec(t.slice(q, Math.min(end, q + 9)));
        if (d) { c2 = d[0]; parts.push([q, q + c2.length, `Number: ${c2}.`, 'number']); q += c2.length; count = String((+count || 1) * +c2); }
        const f = /^(?:v|V|<C-v>)/i.exec(t.slice(q, q + 5));
        if (f && !/^[vV]$/.test(op)) { parts.push([q, q + f[0].length, f[0] === 'v' ? 'Takes characters and not whole lines, or the other way round.' : f[0] === 'V' ? 'Takes whole lines.' : 'Takes a block.', 'keyword']); q += f[0].length; }
        const total = +count;
        // The same operator again means the whole line.
        const again = [op, op.length === 2 ? op[1] : ''].find(x => x && t.startsWith(x, q) && q + x.length <= end);
        const after = op === 'c' ? 'insert' : 'normal';
        if (again) { parts.push([q, q + again.length, 'The same key again: the whole line.', 'keyword']); finish(q + again.length, `${verb} ${total > 1 ? `${total} lines` : op === 'c' ? 'the text of the line' : 'the line'}${tail}.`); if (mode !== 'insert') mode = after; continue; }
        const o1 = t[q];
        if ((o1 === 'i' || o1 === 'a') && q + 1 < end) {
          const c = this.key(q + 1, end), txt = objectText(o1, c);
          if (txt) { parts.push([q, q + 1 + c.length, `Text object: ${txt}.`, 'keyword']); finish(q + 1 + c.length, `${verb} ${total > 1 && /[wWsp]/.test(c) ? `${total} times ` : ''}${txt}${tail}.`); if (mode !== 'insert') mode = after; continue; }
          unknown(q + 1 + c.length, `${code(o1 + c)} is not a text object of Vim. A plugin may define it.`); continue;
        }
        const save = count; count = total ? String(total) : '';
        const mv = q < end ? this.moveWith(move, q, total) : undefined;
        count = save;
        if (mv) { parts.push([q, mv.e, `Movement: ${mv.text}.`, 'keyword']); finish(mv.e, op === 'c' && /^w$/i.test(t.slice(q, mv.e)) ? `Deletes ${total > 1 ? `${total} words` : 'to the end of the word'} and starts Insert mode.` : mv.line ? `${verb} whole lines, from this line ${mv.text}${tail}.` : `${verb} the text from the cursor ${mv.text}${tail}.`); if (mode !== 'insert') mode = after; continue; }
        const r = this.key(q, end);
        if (!r && up && this.inMap) { finish(p + op.length, `${verb}: waits for a movement.`); return; }
        if (!r) { finish(p + op.length, `${verb} the text of the movement that follows${tail}. In Visual mode, the selection.`); return; }
        unknown(Math.max(p + op.length, q + r.length), r ? `${code(op)} needs a movement or a text object, and ${code(r)} is none.` : '');
        continue;
      }

      if (mode === 'visual') {
        const V: Record<string, string> = { o: 'Goes to the other end of the selection.', O: 'Goes to the other corner of the block.', x: 'Deletes the selection.', X: 'Deletes the selected lines.', s: 'Deletes the selection and starts Insert mode.', S: 'Deletes the selected lines and starts Insert mode.', C: 'Deletes the selected lines and starts Insert mode.', R: 'Deletes the selected lines and starts Insert mode.', D: 'Deletes the selected lines. In a block, up to the end of the lines.', Y: 'Copies the selected lines.', u: 'Changes the selection to small letters.', U: 'Changes the selection to capital letters.', '~': 'Swaps capital and small letters in the selection.', J: 'Joins the selected lines.', p: 'Replaces the selection by the copied text.', P: 'Replaces the selection by the copied text, and keeps the register.', I: 'Inserts text before each line of the block.', A: 'Adds text after each line of the block.', v: 'Selects characters, or ends the selection.', V: 'Selects whole lines, or ends the selection.', '<C-v>': 'Selects a block, or ends the selection.', '<Esc>': 'Ends the selection.', gv: 'Goes to the selection before this one.', '<C-g>': 'Changes between Visual and Select mode.', K: 'Opens the help for the selected word.' };
        const o1 = t[p], c = this.key(p + 1, end), txt = (o1 === 'i' || o1 === 'a') && c ? objectText(o1, c) : undefined;
        if (txt) { parts.push([p, p + 1 + c.length, `Text object: ${txt}.`, 'keyword']); finish(p + 1 + c.length, `Selects ${txt}.`); continue; }
        const vk = Object.hasOwn(V, k2) ? k2 : Object.hasOwn(V, key1) ? key1 : '';
        if (vk) { const len = vk === k2 ? k2.length : k1.length; parts.push([p, p + len, V[vk], 'keyword']); finish(p + len, V[vk]); if (/^[sSCRIA]$/.test(vk)) mode = 'insert'; else if (/^[xXDYuU~JpPK]$|Esc/.test(vk)) mode = 'normal'; continue; }
        if (o1 === 'r' && c) { finish(p + 1 + c.length, `Replaces each selected character by ${keyName(c) ?? code(c)}.`); mode = 'normal'; continue; }
        const mv = move(p, false);
        if (mv) { parts.push([p, mv.e, `Movement: ${mv.text}.`, 'keyword']); finish(mv.e, `Extends the selection ${mv.text}.`); continue; }
      } else if (/^(?:v|V|<C-v>|<C-q>)$/.test(key1)) {
        const txt = key1 === 'v' ? 'Selects characters (Visual mode).' : key1 === 'V' ? 'Selects whole lines (Visual mode).' : 'Selects a block (Visual mode).';
        parts.push([p, p + k1.length, txt, 'keyword']); finish(p + k1.length, txt); mode = 'visual'; continue;
      }
      if (key1 === '<C-w>') {
        let q = p + k1.length; const d = /^[1-9]\d*/.exec(t.slice(q, q + 5)); if (d) { count = d[0]; q += d[0].length; }
        const a = this.key(q, end), g = a + this.key(q + a.length, end), na = normal(a), plain = /^<C-([a-z])>$/.exec(na)?.[1] ?? (na === '<' ? '<lt>' : na);
        const w = Object.hasOwn(WINDOW, g) ? g : Object.hasOwn(WINDOW, plain) ? plain : '';
        if (!w) { unknown(q + a.length, a ? `Ctrl+W and then ${code(a)}: not in the list of window commands.` : 'Ctrl+W needs one more key, e.g. `v` or `q`.'); continue; }
        const e = q + (w === g ? g.length : a.length);
        parts.push([p, p + k1.length, 'Ctrl+W: starts a command for windows.', 'keyword'], [q, e, WINDOW[w], 'keyword']);
        finish(e, WINDOW[w] + (count ? ` Number: ${count}.` : ''));
        continue;
      }
      if (key1 === 'q') {
        if (recording) { recording = false; finish(p + 1, 'Ends the recording.'); continue; }
        const r = this.key(p + 1, end);
        if (/^[:/?]$/.test(r)) { finish(p + 2, 'Opens a window with the history, to change and run old lines.'); continue; }
        if (/^[\w"]$/.test(r)) { recording = true; parts.push([p, p + 1, 'Records keys.', 'keyword'], [p + 1, p + 2, `Register ${code(r)}.`, 'variable']); finish(p + 2, `Records a macro in register ${code(r)}, until \`q\`.${/[A-Z]/.test(r) ? ' A capital letter adds to it.' : ''}`); continue; }
        unknown(p + 1 + r.length, '`q` needs a register, e.g. `qa`.'); continue;
      }
      if (/^(?:r|m|@)$/.test(key1) || k2 === 'gr' && !/^gr[nari]$/.test(t.slice(p, p + 3))) {
        const c1 = k2 === 'gr' ? 'gr' : key1, c = this.key(p + c1.length, end);
        if (!c) { unknown(p + c1.length, `${code(c1)} needs one more key.`); continue; }
        const txt = key1 === '@' && c === '@' ? 'Runs the last macro again.' : key1 === '@' && c === ':' ? 'Runs the last command again.' : WITH_CHAR[c1].replace('@', keyName(c) ?? code(c));
        parts.push([p, p + c1.length + c.length, txt, 'keyword']);
        finish(p + c1.length + c.length, N > 1 ? txt.replace(/\.$/, `, ${N} times.`) : txt); continue;
      }
      const k3 = k2 + this.key(p + k2.length, end);
      const pick = (tab: Record<string, string>) => [k3, k2, key1 + normal(k2.slice(k1.length)), key1].find(x => Object.hasOwn(tab, x));
      const lenOf = (x: string) => (x === k3 ? k3.length : x === k2 || x === key1 + normal(k2.slice(k1.length)) && x !== key1 ? k2.length : k1.length);
      const ins = pick(INSERT), sim = pick(SIMPLE), mv = move(p, false);
      const simLen = sim ? lenOf(sim) : 0, insLen = ins ? lenOf(ins) : 0, mvLen = mv ? mv.e - p : 0;
      if (ins && insLen >= simLen && insLen >= mvLen) { parts.push([p, p + insLen, INSERT[ins], 'keyword']); finish(p + insLen, INSERT[ins] + (N > 1 ? ` The text comes ${N} times.` : '')); mode = 'insert'; back = 'normal'; continue; }
      if (sim && simLen >= mvLen) {
        let txt = SIMPLE[sim];
        if (N > 1) txt = sim === '<C-a>' || sim === '<C-x>' ? txt.replace('1', String(N)) : sim === 'x' || sim === 'X' ? `Deletes ${N} characters.` : sim === 'gt' ? `Goes to tab page ${N}.` : sim === 'J' ? `Joins ${N} lines.` : sim === 'Y' ? `Copies ${N} lines.` : `${txt} Number: ${N}.`;
        parts.push([p, p + simLen, SIMPLE[sim], 'keyword']); finish(p + simLen, txt); continue;
      }
      if (mv) { parts.push([p, mv.e, `Movement: ${mv.text}.`, 'keyword']); finish(mv.e, `Goes ${mv.text}.`); continue; }
      const name = keyName(k1);
      if (name && this.inMap) { finish(p + k1.length, `Presses ${name}.`); continue; }
      unknown(/^[gz[\]]$/.test(k1) ? p + k2.length : p + k1.length, name ? `${name} is not in the list of keys of Normal mode. A plugin may define it.` : /^[gz[\]]$/.test(k1) && k2.length === 1 ? `${code(k1)} needs one more key.` : 'Not in the list of keys of Normal mode. A plugin may define it.');
    }
  }
  private moveWith<T>(f: (q: number, op: boolean) => T, q: number, _n: number): T { return f(q, true); }
  /** Place of `<CR>`, or the end. */
  enter(i: number, end: number) { const m = /<(?:cr|enter|return|c-m|esc)>/i.exec(this.t.slice(i, end)); return m ? i + m.index : end; }
  /** Commands inside of keys. */
  nested(i: number, end: number, up: Node) { const old = this.inMap; this.inMap = true; this.statements(i, end, up); this.inMap = old; }

  // ---------------------------------------------------------------- whole text

  /** Lines of commands: a vimrc, a plugin or lines after `:`. */
  lines(i: number, end: number, script: boolean) {
    const { b, t } = this;
    this.script = script;
    const single = !t.slice(i, end).trim().includes('\n');
    for (let p = i; p < end;) {
      let e = t.indexOf('\n', p); if (e < 0 || e > end) e = end;
      const s = this.skip(p, e);
      if (s >= e) { p = e + 1; continue; }
      // Vim9 script goes on in the next line while a bracket is open.
      if (this.vim9 && t[s] !== '#') for (let n = 0; n < 300 && e < end; n++) {
        const q = t.indexOf('\n', e + 1), z = q < 0 || q > end ? end : q, now = t.slice(s, e), next = t.slice(e + 1, z);
        if (!/^\s*(?:\|\||&&|\.\.|->|[?:*/%+-]\s|\.\w|[=!][=~]|is(?:not)?\s)/.test(next) && !/(?:[=!]~#?|[=+*,]|\s-|\|\||&&|\.\.|\s[?:])\s*$/.test(/^(?:sil|set|au|sy|hi|do|[nvxsoict]?(?:nore)?map|[A-Z])/.test(now) ? '' : now.replace(/\s#[^\n]*$/, '')) && !open(now)) break;
        e = z;
      }
      if (/^loadk(?:eymap|eyma|eym|ey|e)?\s*$/.test(t.slice(s, e)) && e < end) { this.statement(s, e, undefined); b.add('string', e, end, 'The keyboard layout: in each line the keys, the character and a comment.'); break; }
      const line = t.slice(s, e), here = /(?:^|\s)(?:lua|py3|python3|python|pyx|ruby|perl)\s*<<\s*(?:trim\s+)?(\S+)?\s*$/.exec(line) ?? /^(?:let|var|const|final)\s+[\w:.#]+\s*=<<\s*(?:trim\s+)?(?:eval\s+)?(\S+)\s*$/.exec(line);
      if (here) {
        const mark = here[1] ?? '.', re = new RegExp(`^\\s*${mark.replace(/[^\w]/g, '\\$&')}\\s*$`);
        let q = e + 1, stop = -1, body = q;
        while (q < end) { let z = t.indexOf('\n', q); if (z < 0 || z > end) z = end; if (re.test(t.slice(q, z))) { stop = z; body = q; break; } q = z + 1; }
        const whole = stop < 0 ? end : stop, n = b.add('clause', s, whole, /^let|^var|^const/.test(line) ? 'Sets a variable to a list of lines.' : 'Runs code of another language.', undefined);
        const lang = /(lua|py\w*|ruby|perl)\s*<</.exec(line);
        if (lang) { const at = s + here.index + here[0].search(/\S/); b.add('program', at, at + lang[1].length, command(lang[1])?.text ?? 'Runs code.', n); const a = t.indexOf('<<', at); b.add('operator', a, e, `The code goes up to the line ${code(mark)}.`, n); }
        else this.statement(s, e, n);
        if (stop < 0) b.error(`The line ${code(mark)} that ends the text is missing.`, s, e);
        const to = stop < 0 ? end : body;
        if (lang?.[1] === 'lua') this.embedLua(e, to, n); else b.add('string', e, to, lang ? 'The code.' : 'The lines.', n);
        if (stop >= 0) b.add('operator', body, stop, 'End of the text.', n);
        p = whole + 1; continue;
      }
      if (single) this.statements(s, e, undefined);
      else {
        const before = b.nodes.length, cmt = /^:?\s*"/.test(line) && !this.vim9 || this.vim9 && /^#/.test(line);
        if (cmt) this.statement(s, e, undefined);
        else {
          const n = b.add('clause', s, e, '', undefined);
          this.statements(s, e, n);
          if (n) {
            const kids = n.children.filter(x => x.kind !== 'operator');
            if (n.children.length === 1 && !kids[0]?.children.length && n.children[0].end === n.end) { b.nodes.length = before; const only = n.children[0]; only.parent = undefined; b.nodes.push(only); }
            else { const first = kids.find(x => x.kind === 'program') ?? kids[0]; n.explanation = first?.explanation?.replace(/ Long form: `[^`]*`\./, '') || 'A line of Vim script.'; if (first && first.confidence !== 'verified') n.confidence = first.confidence; }
          }
        }
      }
      p = e + 1;
    }
    for (const x of this.blocks) b.error(`This ${code(x.name)} has no ${code(OPENERS[x.name])}.`, x.start, x.end);
    if (this.group && script) b.warn(`The group ${code(this.group)} has no \`augroup END\`.`, i, Math.min(end, i + 1));
    if (this.plug) b.error('`plug#begin()` has no `call plug#end()` after it.', this.plug.start, this.plug.end);
  }
}

const open = (s: string) => { let d = 0; for (const c of s.replace(/"(?:\\.|[^"\\\n])*"|'[^'\n]*'|\s#(?!\{[^{])[^\n]*/g, '')) if (/[([{]/.test(c)) d++; else if (/[)\]}]/.test(c)) d--; return d > 0 && !/=>\s*\{\s*$/.test(s); };

const MARKS: Record<string, string> = { '.': 'the last change', '^': 'the end of the last insert', '<': 'the start of the selection', '>': 'the end of the selection', '[': 'the start of the last change or copy', ']': 'the end of the last change or copy', '"': 'the place when the file was closed', "'": 'the place before the last jump', '`': 'the place before the last jump' };
const REGISTERS: Record<string, string> = { '"': 'The register that delete and copy use by default.', '+': 'The clipboard of the system.', '*': 'The selection of X11, or the clipboard on Windows and macOS.', _: 'The black hole: the text goes nowhere.', '/': 'The last search pattern.', '%': 'The name of the current file.', '#': 'The name of the file that was open before.', ':': 'The last command.', '.': 'The last inserted text.', '-': 'The last small delete.', '=': 'The result of an expression.', 0: 'Register 0: the last copied text.', '<C-w>': 'The word under the cursor.' };
function register(r: string): string { return Object.hasOwn(REGISTERS, r) ? REGISTERS[r] : /^[1-9]$/.test(r) ? `Register ${r}: ${r === '1' ? 'the last deleted lines' : 'older deleted lines'}.` : /^[A-Z]$/.test(r) ? `Register ${code(r.toLowerCase())}. The capital letter adds to it.` : `Register ${code(r)}.`; }

function amount(name: string, v: string): string {
  const n = /^[-+]?\d+/.exec(v)?.[0];
  if (/^(?:earlier|later)$/.test(name)) { const u = { s: 'seconds', m: 'minutes', h: 'hours', d: 'days', f: 'file writes' }[v.slice(-1)]; return n ? `${n} ${u ?? 'changes'}.` : 'How far.'; }
  if (/buffer|^b(?:delete|wipeout|unload)/.test(name)) return n ? `Buffer number ${n}.` : v === '#' ? 'The buffer that was open before.' : 'Name of the buffer, or a part of it.';
  if (name === 'resize') return n ? (/^[-+]/.test(v) ? `${v[0] === '+' ? 'Higher' : 'Lower'} by ${n.slice(1)} lines.` : `${n} lines.`) : 'Size.';
  if (name === 'sleep') return v.endsWith('m') ? `${n} milliseconds.` : `${n} seconds.`;
  if (name === 'tabmove') return v === '0' ? 'To the first place.' : v === '$' ? 'To the last place.' : `Place ${code(v)}.`;
  if (name === 'tabnext') return `Tab page ${code(v)}.`;
  if (/^(?:center|right)$/.test(name)) return `Width of ${v} columns.`;
  if (name === 'left') return `Indent of ${v} columns.`;
  if (/open$/.test(name)) return `Height of ${v} lines.`;
  return n ? `Number: ${n}.` : 'Value.';
}

/** Lines that only a vimrc or a Vim script has. */
const SURE = new RegExp([
  String.raw`(?:set|setl|setlocal|setglobal)\s+(?:[a-z]{2,4}[-+^]?=\S*(?=\s*$)|\w+[-+^]=)`,
  String.raw`(?:if|elseif)\s+!?(?:has|exists)\((['"])[^'"]*\1\)\s*$`,
  String.raw`(?:set|setl|setlocal|setglobal)\s+(?:no|inv)?([a-z]{5,})(?:[!?&]?(?=\s|$)|[-+^]?=)`,
  String.raw`(?:[nvxsoict]?nore)?(?:[nvxsoict])?map\s+(?:<\w+>\s*)*(?!-\w|--|\{\{|[\w-]+(?:\.[\w-]+)+(?:\/\d+)?\s)\S+\s+(?!-)\S`,
  String.raw`let\s+(?:g:|s:|b:|w:|&|@|mapleader\b|maplocalleader\b)\S*\s*(?:[.+-]?=|$)`,
  String.raw`(?:au|autocmd)!?\s+(?:\w+\s+)?(?:Buf|File|Vim|Insert|Cursor|Text|Color|Term|Win|Tab|Focus|Cmd|Lsp)\w+`,
  String.raw`(?:augroup|aug)\s+\S+\s*$`, String.raw`(?:syntax|syn)\s+(?:on|enable|off|match|keyword|region)\b`, String.raw`filetype\s+(?:plugin|indent|on|off)\b`, String.raw`(?:colorscheme|colo)\s+[\w-]+\s*$`,
  String.raw`(?:hi|highlight)!?\s+(?:clear|link|def|\w+\s+(?:cterm|gui|term)\w*=)`, String.raw`call\s+(?:\w+#)+\w+\(`, String.raw`(?:fu|func|function)!\s+\S+\(`, String.raw`(?:endfunction|endfunc|endfun|vim9script|enddef)\s*$`, String.raw`command!?\s+(?:-\w+\S*\s+)*[A-Z]\w*\s+\S`, String.raw`Plug\s+'[\w.-]+/`, String.raw`lua\s*<<`, String.raw`packadd!?\s+\S`,
].map(x => `^[ \\t]*:?(?:${x})`).join('|'), 'm');

/** Reads keys without keeping the result, to see if all of them are known. */
function known(src: string): boolean {
  const v = new Vim(src);
  v.keys(0, src.length, undefined, 'normal');
  const ok = (ns: SyntaxNode[]): boolean => ns.every(n => n.confidence !== 'unknown' && ok(n.children));
  return v.b.nodes.length > 0 && ok(v.b.nodes) && !v.b.diagnostics.some(d => d.severity === 'error');
}

/** Commands of Vim, for example after `vim -c`. */
export function ex(src: string): Out { const v = new Vim(src); v.lines(0, src.length, false); return v.b; }

export function vim(src: string): Out {
  const v = new Vim(src), { b, t } = v;
  const lines = src.split('\n').filter(l => l.trim());
  const file = lines.length > 1 && lines.some(l => /^\s*(?:"\s|let\s|if\s|endif\b|finish\s*$|call\s|func?(?:tion)?!?\s|set(?:local)?\s|echo\s|exe(?:cute)?\s|menut|runtime!?\s|vim9)/.test(l)) && !lines.some(l => /^\s*:/.test(l) && /<CR>/i.test(l));
  if ((file || SURE.test(src)) && !(lines.length === 1 && /^\s*[:/?]/.test(src))) { v.lines(0, src.length, lines.length > 1); return b; }
  for (let p = 0; p < t.length;) {
    let e = t.indexOf('\n', p); if (e < 0) e = t.length;
    const line = t.slice(p, e), s = v.skip(p, e), text = line.trim();
    if (text) {
      const word = /^[a-z]+/.exec(text)?.[0] ?? '', full = word.length > 2 && FULL.has(word) && /^!?(?:\s|$)/.test(text.slice(word.length));
      const isEx = /^:/.test(text) || full || /^"\s/.test(text) || !known(text) && (/^[A-Z][a-zA-Z]{3,}/.test(text) || (word.length > 1 || /^\w!$|^\w!?\s+\S|^[sgv]([^\w\s]).*\1/.test(text)) && !!word && !!command(word) && /^!?(?:\s|$|[^\w])/.test(text.slice(word.length)));
      if (isEx && /<(?:CR|Enter|Return)>/i.test(text)) v.nested(s, v.enter(s, e), undefined);
      else if (isEx) v.lines(s, e, false);
      if (isEx && /<(?:CR|Enter|Return)>/i.test(text)) { const q = v.enter(s, e), k = v.key(q, e); b.add('keyword', q, q + k.length, 'Enter: runs the command.'); v.keys(q + k.length, e, undefined, 'normal'); }
      if (!isEx) v.keys(s, e, undefined, 'normal');
    }
    p = e + 1;
  }
  return b;
}

/** True for a vimrc, a command after `:` or typical keys such as `ci"` and `<C-w>v`. */
export function looksLikeVim(src: string): boolean {
  const text = src.trim();
  if (!text || text.includes('{{') && !/^\s*["n]/.test(text)) return false;
  const m = SURE.exec(src);
  if (m) {
    // `set name` exists in other shells too: the name must be an option.
    const name = /^\s*:?set\w*\s+(?:no|inv)?([a-z]+)/.exec(m[0])?.[1];
    if (name) return OPTS.has(name) || OPTS.has(name.replace(/^(?:no|inv)/, '')) || /^\s*:?(?:no|inv)/.test(m[0]);
    return !/^\s*map\s/.test(m[0]) || /\bmap\s+<|^\s*"\s/m.test(src);
  }
  const lines = text.split('\n').filter(l => l.trim());
  if (lines.every(l => /^\s*:/.test(l))) return lines.every(l => { if (/^\s*:[A-Z][A-Za-z]+!?$/.test(l)) return true; const x = /^\s*:(?:%|[\d.$+-]+|'<,'>|,|'[a-z])*\s*([a-zA-Z]+|!|$)(.*)$/.exec(l); return !!x && (x[1] === '!' || !x[1] && /\d|\$/.test(l) || !!command(x[1]) || /^[sgvk]$/.test(x[1])) && (lines.length === 1 || !/^\s*:\w+\s*$/.test(l) || lines.length < 6); });
  if (lines.length > 1 || text.length > 200) return false;
  if (/^\s*vim9script\b/.test(src)) return true;
  if (/^(?:<(?:C|M|A|S|D)-[^\s<>]+>|<leader>)\S*$/i.test(text)) return known(text) || /^<(?:C|M|A|S|D)-/i.test(text);
  return /^\d*(?:"[a-z+*_])?\d*(?:[dcyv]|g[uU~?q])[ia][wWspbBt"'`()[\]{}<>]$|^(?:gg(?:VG|=G|dG|yG|"\+yG)|g[gdDfxtTv]|\d+(?:gg|dd|yy|G)|yyp|ddp|dG|dgg|yG|z[zRMoacbt]|ZZ|ZQ|[dc]\$|[dcy][tfTF][^a-z\s]|\d+[dcy][wbeWBEjk]|[dcy]\d+[wbeWBEjk]|\d+@[a-z]|q[a-z]\S{3,}q|q[a-z]|@[a-z@]|"[a-z+*]y{1,2}|"[a-z+*]p)[ydcpP]?$/.test(text) && known(text);
}
