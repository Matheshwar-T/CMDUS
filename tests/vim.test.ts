import { describe, expect, it } from 'vitest';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { looksLikeVim } from '../src/engine/vim';
import { vimrcToLua } from '../src/toolbox/vim';

const all = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...all(n.children)]);
const run = (src: string, env: Environment = 'vim') => {
  const e = explain(src, env), nodes = all(e.nodes);
  for (const n of nodes) expect(n.raw).toBe(src.slice(n.start, n.end));
  return { ...e, nodes, text: (raw: string) => nodes.filter(n => n.raw === raw).at(-1)?.explanation ?? '', messages: e.diagnostics.map(d => d.message).join('\n') };
};

describe('explains keys', () => {
  it.each([
    ['dd', 'Deletes the line'], ['3dd', 'Deletes 3 lines'], ['ciw', 'word and starts Insert mode'], ['ci"', 'inside of the double quotes'], ['da{', 'the braces and the text inside'], ['d$', 'to the end of the line'],
    ['"+yy', 'register `+`'], ['5@a', '5 times'], ['<C-w>v', 'side by side'], ['zR', 'Opens all folds'], ['gg', 'first line'], ['`a', 'mark `a`'], ['/text', 'next match of `text`'], ['r-', 'by `-`'], ['gUiw', 'capital letters'], ['qa', 'Records a macro'], ['50%', '50 percent'], ['"+y', 'Copies the text of the movement'],
  ])('%s', (src, words) => { const r = run(src); expect(r.nodes[0].explanation).toContain(words); expect(r.nodes.every(n => n.confidence === 'verified')).toBe(true); });
  it('follows the mode', () => {
    const r = run('<C-v>jjI// <Esc>x');
    expect(r.text('//')).toContain('Types this text');
    expect(r.text('x')).toBe('Deletes the character under the cursor.');
    expect(run('viwU').text('U')).toContain('selection to capital letters');
  });
  it('does not guess', () => { expect(run('dq').nodes[0].confidence).toBe('unknown'); expect(run('g').nodes[0].confidence).toBe('unknown'); });
});

describe('explains commands', () => {
  it.each([
    [':wq', 'wq', 'Saves the file and closes'], [':q!', 'q!', 'unsaved changes are lost'], [':%s/a/b/gc', 'gc', 'asks before each change'], [':%s/a/b/', '%', 'All lines'], [":'<,'>sort u", 'u', 'only one of equal lines'], [':g/^$/d', '^', 'Start of the line'],
    [':10,20m0', '20', 'Line 20'], [':42', '42', 'Goes to: line 42'], [':r !date', '!date', 'Program of the shell'], ['set nu', 'nu', 'Long name: `number`'], ['set nowrap', 'nowrap', 'Turns off'], ['set ts=4', '4', 'Value: 4'], [':s/\\v(a)/\\1/', '\\1', 'group 1'],
    ['nnoremap <leader>w :w<CR>', 'w', 'Saves the file'], ['inoremap jk <Esc>', '<Esc>', 'Ends Insert mode'], ['nnoremap <silent> x dd', '<silent>', 'Shows nothing'], ['autocmd FileType python setlocal sw=4', 'FileType', 'type of a file is set'],
    ['echo has("nvim")', 'has("nvim")', 'has a feature'], ['let g:x = 1', 'g:x', 'global'], ['let &tw = 80', '&tw', 'Option `textwidth`'], ['colorscheme desert', 'desert', 'Color scheme'], ['hi Normal guibg=NONE', 'guibg=NONE', 'Background'],
  ])('%s', (src, raw, words) => { const r = run(src); expect(r.text(raw)).toContain(words); expect(r.diagnostics).toEqual([]); });

  it.each([
    ['set number = 5', 'no spaces around `=`'], ['set expandtab=4', 'is a switch'], ['set notabstop', 'is not a switch'], ['set tabstop=abc', 'needs a number'], ['nnoremap x :w', 'Add `<CR>`'], ['nmap j gj', 'run forever'], ['nnoremap x dd " delete', 'becomes part of the mapping'],
    ['if x == 1\n  echo 1', 'has no `endif`'], ['echo 1\nendif', 'has no `if` before it'], ['if x = 1\nendif', 'Write `==`'], ['if x\nelse if y\nendif', '`elseif` in one word'], ['echo "a" + "b"', 'Join texts with `.`'], ['function! foo()\nendfunction', 'capital letter'], ['Foo()\nset nu', 'needs `call`'],
    ['x = 3\nset nu', 'needs `let`'], ['set nu\nautocmd BufRead * echo 1', 'run twice'], ['nmap <leader>a dd\nlet mapleader = ","', 'old leader key'], [':s/a/\\n/', '`\\r` for a line break'], ['call plug#begin()\nset nu', 'has no `call plug#end()`'], ['command! foo echo 1', 'capital letter'],
  ])('finds the mistake in %s', (src, words) => { expect(run(src).messages).toContain(words); });

  it('reads whole files', () => {
    const r = run('let mapleader = " "\naugroup a\n  autocmd!\n  autocmd BufWritePre *.py :%s/\\s\\+$//e\naugroup END\nfunction! s:F(x) abort\n  return a:x\nendfunction\nlet g:l = [1,\n  \\ 2]\nlua << EOF\nprint("a")\nEOF');
    expect(r.diagnostics).toEqual([]);
    expect(r.text('a:x')).toContain('Argument `x`');
    expect(r.text('print')).toContain('print');
  });
  it('knows Vim9 script', () => {
    const r = run('vim9script\ndef Add(a: number): number\n  return a + 1 # one more\nenddef\nvar l = [\n  1,\n]\nx = Add(2)');
    expect(r.diagnostics).toEqual([]);
    expect(r.text('# one more')).toContain('Comment');
  });
});

describe('Vim in a shell', () => {
  it.each<[string, Environment, string, string]>([
    ["vim -c 'set nu' a.txt", 'bash', 'nu', 'shows line numbers'], ['vim -c "%s/a/b/g" a.txt', 'powershell', '%', 'All lines'], ['vim +42 a.txt', 'bash', '+42', 'line 42'], ['nvim +/foo a.txt', 'bash', '+/foo', 'match of `foo`'],
    ["vim +'syntax on' a.txt", 'bash', 'on', 'colors on'], ['vim -p3 a b', 'bash', '3', 'number'], ['xxd -r -p a.hex', 'bash', '-r', 'Go back'],
  ])('%s', (src, env, raw, words) => { expect(run(src, env).text(raw)).toContain(words); });
  it('leaves commands alone that the shell changes', () => { expect(run('vim -c "%s/$x/y/" f', 'bash').nodes.some(n => n.raw === '$x/y/')).toBe(false); });
});

describe('detection', () => {
  it.each([':wq', ':%s/a/b/g', 'set number', 'nnoremap <leader>w :w<CR>', 'ci"', 'ggVG', '<C-w>v', '" settings\nset nu\nsyntax on', 'let g:x = 1', 'autocmd BufRead *.md setlocal spell'])('%s', src => { expect(detect(src)[0].env).toBe('vim'); });
  it.each(['ls -la', 'set -e', 'nmap -sV 10.0.0.1', 'nmap 10.0.0.1 -p 80', 'let x = 1;', 'git status', 'dd if=a of=b', 'w', 'function f() { echo 1; }', 'if [ -f a ]; then\n  echo 1\nfi', 'map', 'set PATH=C:\\x', 'const a = 1', ': comment'])('not %s', src => { expect(looksLikeVim(src)).toBe(false); });
});

describe('vimrc to init.lua', () => {
  const lua = (s: string) => vimrcToLua(s).code.trim();
  it.each([
    ['set nu', 'vim.opt.number = true'], ['set nowrap ts=4', 'vim.opt.wrap = false\nvim.opt.tabstop = 4'], ['set wildignore+=*.o', 'vim.opt.wildignore:append("*.o")'], ['set statusline=%f\\ %m', 'vim.opt.statusline = "%f %m"'], ['set nu " lines', 'vim.opt.number = true -- lines'],
    ['let mapleader = " "', 'vim.g.mapleader = " "'], ['let g:a#b = \'it\'\'s\'', 'vim.g["a#b"] = "it\'s"'], ['nnoremap <silent> x :w<CR>', 'vim.keymap.set("n", "x", ":w<CR>", { silent = true })'], ['nmap x y', 'vim.keymap.set("n", "x", "y", { remap = true })'], ['nnoremap b :b ', 'vim.keymap.set("n", "b", ":b ")'],
    ['colorscheme desert', 'vim.cmd.colorscheme("desert")'], ['" hi', '-- hi'], ['echo "a"', 'vim.cmd([[echo "a"]])'], ['let g:x = "\\<Tab>"', 'vim.cmd([[let g:x = "\\<Tab>"]])'], ['echo a[b[0]]', 'vim.cmd([=[echo a[b[0]]]=])'], ['lua << EOF\nprint(1)\nEOF', 'print(1)'], ['set nocompatible', '-- Neovim has no option `compatible`: set nocompatible'],
    ['autocmd BufRead *.a,*.{b,c} set nu', 'vim.api.nvim_create_autocmd("BufRead", { pattern = { "*.a", "*.{b,c}" }, command = "set nu" })'], ["call plug#begin()\nPlug 'a/b'\ncall plug#end()", 'local Plug = vim.fn["plug#"]\nvim.call("plug#begin")\nPlug("a/b")\nvim.call("plug#end")'],
  ])('%s', (src, out) => { expect(lua(src)).toBe(out); });
  it('keeps groups and blocks', () => {
    expect(lua('augroup g\n  autocmd!\n  autocmd FileType c set nu\naugroup END')).toBe('local group = vim.api.nvim_create_augroup("g", { clear = true })\nvim.api.nvim_create_autocmd("FileType", { group = group, pattern = "c", command = "set nu" })');
    expect(lua('if has("gui")\n  if 1\n    set nu\n  endif\nendif\nset nu')).toBe('vim.cmd([[\nif has("gui")\n  if 1\n    set nu\n  endif\nendif\n]])\nvim.opt.number = true');
  });
  it('gives Lua without mistakes', () => {
    const r = explain(vimrcToLua('set nu\nlet g:x = 1\nnnoremap <leader>q :q<CR>\nfunction! F()\n  echo "]]"\nendfunction').code, 'lua');
    expect(r.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
  });
  it('refuses Vim9 script', () => { expect(() => vimrcToLua('vim9script')).toThrow('Vim9'); });
});
