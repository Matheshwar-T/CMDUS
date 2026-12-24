/** The keys of Vim's Normal, Visual and Insert mode. Texts are written for CMDUS; the keys follow `:help index`. */

const table = (s: string): Record<string, string> => Object.fromEntries(s.trim().split('\n').map(l => { const k = l.indexOf(' ', 1); return [l.slice(0, k), l.slice(k + 1)]; }));

/** Movements. The text follows "Goes ..." or "from the cursor ...". After `;;` stands the text with a count N. */
export const MOVES = table(`
h one character to the left;;N characters to the left
l one character to the right;;N characters to the right
<Left> one character to the left;;N characters to the left
<Right> one character to the right;;N characters to the right
<Space> one character to the right;;N characters to the right
<BS> one character to the left;;N characters to the left
w to the start of the next word;;to the start of word N after this one
W to the start of the next word between spaces;;N words between spaces forward
e to the end of the word;;to the end of word N, counted from here
E to the end of the word between spaces;;N ends of words between spaces forward
b back to the start of the word;;N starts of words back
B back to the start of the word between spaces;;N starts of words between spaces back
ge back to the end of the previous word;;N ends of words back
gE back to the end of the previous word between spaces;;N ends of words between spaces back
0 to the first column of the line
^ to the first character of the line that is not a space
$ to the end of the line;;to the end of the line N - 1 lines down
<Home> to the first column of the line
<End> to the end of the line
g_ to the last character of the line that is not a space
g0 to the first column of the screen line
g^ to the first character of the screen line that is not a space
g$ to the end of the screen line
gj one screen line down;;N screen lines down
gk one screen line up;;N screen lines up
gm to the middle of the screen line
gM to the middle of the text of the line
| to the first column;;to column N
( one sentence back;;N sentences back
) to the next sentence;;N sentences forward
{ to the empty line above, the start of the paragraph;;N paragraphs back
} to the empty line below, the end of the paragraph;;N paragraphs forward
% to the matching bracket;;to N percent of the file
n to the next match of the search;;to match N after this place
N to the previous match of the search;;to match N before this place
* to the next place of the word under the cursor;;N matches of the word forward
# to the previous place of the word under the cursor;;N matches of the word back
g* to the next place of the text under the cursor, also inside of words
g# to the previous place of the text under the cursor, also inside of words
; to the next match of the last f, F, t or T;;N matches of the last f, F, t or T forward
, to the previous match of the last f, F, t or T;;N matches of the last f, F, t or T back
gd to the place in this function where the name is defined
gD to the place in this file where the name is defined
go to the first byte of the file;;to byte N of the file
[( to the open ( around this place
[{ to the open { around this place
]) to the closing ) around this place
[/ to the start of the C comment
]/ to the end of the C comment
[# to the open \`#if\` around this place
]# to the closing \`#endif\` or \`#else\` around this place
[' to the line of the previous mark with a small letter
]' to the line of the next mark with a small letter
[\` to the previous mark with a small letter
]\` to the next mark with a small letter
[] to the previous end of a section, a } in the first column
][ to the next end of a section, a } in the first column
<C-Left> back to the start of the word between spaces;;N starts of words between spaces back
<S-Left> back to the start of the word;;N starts of words back
<C-Right> to the start of the next word between spaces;;N words between spaces forward
<S-Right> to the start of the next word;;to the start of word N after this one
<C-Home> to the first line of the file
<C-End> to the end of the file
g<Home> to the first column of the screen line
g<End> to the end of the screen line
g<Down> one screen line down;;N screen lines down
g<Up> one screen line up;;N screen lines up
]} to the closing } around this place
[c to the start of the previous change (diff mode);;N changes back (diff mode)
]c to the start of the next change (diff mode);;N changes forward (diff mode)
[s to the previous word with a spelling mistake
]s to the next word with a spelling mistake
[m to the previous start of a method
]m to the next start of a method
[M to the previous end of a method
]M to the next end of a method
[z to the start of the open fold
]z to the end of the open fold
zj to the start of the next fold
zk to the end of the previous fold
[* to the start of the C comment
]* to the end of the C comment
gn to the end of the next match, and selects it
gN to the start of the previous match, and selects it
`);

/** Movements that work on whole lines after an operator. */
export const LINE_MOVES = table(`
j one line down;;N lines down
k one line up;;N lines up
<Down> one line down;;N lines down
<Up> one line up;;N lines up
<CR> to the first character of the next line;;to the first character N lines down
+ to the first character of the next line;;to the first character N lines down
- to the first character of the line above;;to the first character N lines up
_ to the first character of this line;;to the first character N - 1 lines down
G to the last line of the file;;to line N
gg to the first line of the file;;to line N
H to the top line of the window;;to line N of the window from the top
M to the middle line of the window
L to the bottom line of the window;;to line N of the window from the bottom
[[ to the previous section or {
]] to the next section or {
[] to the previous end of a section or }
][ to the next end of a section or }
`);

/** Operators: they wait for a movement or a text object. */
export const OPERATORS: Record<string, [string, string]> = {
  d: ['Deletes', ''], c: ['Deletes', ' and starts Insert mode'], y: ['Copies', ''], '<': ['Moves', ' one step to the left'], '>': ['Moves', ' one step to the right'], '=': ['Indents', ' again'], '!': ['Sends', ' through a program of the shell'],
  'g~': ['Swaps capital and small letters in', ''], gu: ['Changes to small letters:', ''], gU: ['Changes to capital letters:', ''], 'g?': ['Encodes with Rot13:', ''], gq: ['Formats', ' to the text width'], gw: ['Formats', ' and keeps the cursor in place'],
  zf: ['Makes a fold from', ''], 'g@': ['Runs the function of `operatorfunc` on', ''], gc: ['Turns comments on or off for', ' (Neovim, or a plugin)'],
};

const pair = (name: string) => [`the text inside of the ${name}`, `the ${name} and the text inside`];
const OBJECT: Record<string, string[]> = {
  w: ['the word', 'the word and the space after it'], W: ['the word between spaces', 'the word between spaces and the space after it'], s: ['the sentence', 'the sentence and the space after it'], p: ['the paragraph', 'the paragraph and the empty lines after it'],
  '"': pair('double quotes'), "'": pair('single quotes'), '`': pair('backticks'), '(': pair('parentheses'), ')': pair('parentheses'), b: pair('parentheses'), '{': pair('braces'), '}': pair('braces'), B: pair('braces'),
  '[': pair('square brackets'), ']': pair('square brackets'), '<lt>': pair('angle brackets'), '<': pair('angle brackets'), '>': pair('angle brackets'), t: ['the text inside of the HTML tag', 'the HTML tag and the text inside'],
};
export const objectText = (kind: string, key: string): string | undefined => (Object.hasOwn(OBJECT, key) ? OBJECT[key][kind === 'i' ? 0 : 1] : undefined);

/** Commands that are complete with these keys. */
export const SIMPLE = table(`
x Deletes the character under the cursor.
X Deletes the character before the cursor.
<Del> Deletes the character under the cursor.
D Deletes the rest of the line.
Y Copies the line. In Neovim, copies the rest of the line.
J Joins this line and the next one with a space.
gJ Joins this line and the next one without a space.
p Puts the copied or deleted text after the cursor, or whole lines below.
P Puts the copied or deleted text before the cursor, or whole lines above.
gp Like \`p\`, but the cursor goes behind the new text.
gP Like \`P\`, but the cursor goes behind the new text.
[p Like \`p\`, but fits the indent to this line, and puts the text above.
]p Like \`p\`, but fits the indent to this line.
u Undoes the last change.
U Undoes all latest changes on one line.
<C-r> Does the last undone change again.
. Repeats the last change.
~ Swaps capital and small letters of the character.
& Repeats the last \`:s\` on this line, without its flags.
g& Repeats the last \`:s\` on all lines.
ZZ Saves the file if it has changes, and closes the window.
ZQ Closes the window without saving. Unsaved changes are lost.
K Opens the help for the word under the cursor.
Q Runs the last recorded macro again in Neovim. In Vim, goes to Ex mode.
gf Opens the file whose name is under the cursor.
gF Opens the file under the cursor at the line number after its name.
gx Opens the address or file under the cursor with a program of the system.
gv Selects the last selection again.
ga Shows the code of the character under the cursor.
g8 Shows the bytes of the character in UTF-8.
g; Goes to the place of the previous change.
g, Goes to the place of the next change.
gt Goes to the next tab page.
gT Goes to the previous tab page.
gs Waits for a second.
gQ Goes to Ex mode.
gh Starts Select mode.
gO Shows a table of contents, for example in the help (Neovim).
g- Goes to the state of the text before the last change, also over branches.
g+ Goes to the next newer state of the text.
g< Shows the last output again.
g<C-g> Shows line, column, words and bytes.
g<C-a> Makes a sequence of rising numbers in a selection.
g<C-x> Makes a sequence of falling numbers in a selection.
grn Renames the name under the cursor with the language server (Neovim).
grr Shows all uses of the name with the language server (Neovim).
gra Shows code actions of the language server (Neovim).
gri Shows implementations with the language server (Neovim).
do Takes the difference from the other file (diff mode).
dp Puts the difference into the other file (diff mode).
zz Scrolls so that the cursor line is in the middle.
zt Scrolls so that the cursor line is at the top.
zb Scrolls so that the cursor line is at the bottom.
z. Scrolls so that the cursor line is in the middle, and goes to its first character.
z- Scrolls so that the cursor line is at the bottom, and goes to its first character.
z<CR> Scrolls so that the cursor line is at the top, and goes to its first character.
zh Scrolls one character to the left.
zl Scrolls one character to the right.
zH Scrolls half a screen to the left.
zL Scrolls half a screen to the right.
zs Scrolls so that the cursor is at the left side.
ze Scrolls so that the cursor is at the right side.
zo Opens the fold.
zO Opens the fold and all folds inside.
zc Closes the fold.
zC Closes the fold and all folds around it.
za Opens or closes the fold.
zA Opens or closes the fold and all folds inside.
zv Opens folds until the cursor line is visible.
zx Resets the folds, then opens folds until the cursor line is visible.
zX Resets the folds.
zm Closes one more level of folds.
zM Closes all folds.
zr Opens one more level of folds.
zR Opens all folds.
zn Turns folds off: all are open.
zN Turns folds on again.
zi Turns folds on or off.
zF Makes a fold from lines.
zd Removes the fold.
zD Removes the fold and all folds inside.
zE Removes all folds of the window.
zg Adds the word to the good words of the spelling check.
zG Marks the word as good until Vim ends.
zw Marks the word as wrong for the spelling check.
zW Marks the word as wrong until Vim ends.
zug Undoes \`zg\`.
zuW Undoes \`zW\`.
zuG Undoes \`zG\`.
zp Puts a copied block after the cursor, without spaces at the ends of lines.
zP Puts a copied block before the cursor, without spaces at the ends of lines.
z+ Scrolls so that the line below the window is at the top.
z^ Scrolls so that the line above the window is at the bottom.
z<Left> Scrolls one character to the left.
z<Right> Scrolls one character to the right.
zuw Undoes \`zw\`.
z= Suggests words with the right spelling.
[d Goes to the previous message of the language server (Neovim). In Vim, shows a macro definition.
]d Goes to the next message of the language server (Neovim). In Vim, shows a macro definition.
[q Goes to the previous entry of the quickfix list (Neovim).
]q Goes to the next entry of the quickfix list (Neovim).
[b Goes to the previous buffer (Neovim).
]b Goes to the next buffer (Neovim).
[f Opens the file whose name is under the cursor.
]f Opens the file whose name is under the cursor.
[i Shows the first line with the word under the cursor.
[I Shows all lines with the word under the cursor.
]I Shows all lines after the cursor with the word under it.
]i Shows the first line after the cursor with the word under it.
[<C-i> Goes to the first line with the word under the cursor.
]<C-i> Goes to the next line with the word under the cursor.
[D Shows all definitions of the macro under the cursor.
]D Shows the definitions of the macro after the cursor.
[<C-d> Goes to the first definition of the macro under the cursor.
]<C-d> Goes to the next definition of the macro under the cursor.
[P Like \`p\`, but fits the indent to this line, and puts the text above.
]P Like \`p\`, but fits the indent to this line, and puts the text above.
g<Tab> Goes to the tab page that was used before.
<C-Tab> Goes to the tab page that was used before.
g] Shows a list of the definitions of the word under the cursor, with tags.
g<C-]> Goes to the definition of the word, or shows a list if there are more.
gH Starts Select mode with whole lines.
gV Does not select the last selection again. For mappings of Select mode.
g<C-h> Starts Select mode with a block.
<S-Down> Scrolls one page down.
<S-Up> Scrolls one page up.
<Undo> Undoes the last change.
<Help> Opens the help.
<LeftMouse> Moves the cursor to the click.
<ScrollWheelDown> Scrolls three lines down.
<ScrollWheelUp> Scrolls three lines up.
<C-a> Adds 1 to the number under or after the cursor.
<C-x> Subtracts 1 from the number under or after the cursor.
<C-b> Scrolls one page up.
<C-f> Scrolls one page down.
<C-d> Scrolls half a page down.
<C-u> Scrolls half a page up.
<C-e> Scrolls one line down.
<C-y> Scrolls one line up.
<C-o> Goes back to the place before the last jump.
<C-i> Goes forward to the place after \`<C-o>\`.
<Tab> Goes forward to the place after \`<C-o>\`.
<C-]> Goes to the definition of the word under the cursor, with tags.
<C-t> Goes back after \`<C-]>\`.
<C-^> Goes to the file that was open before.
<C-6> Goes to the file that was open before.
<C-g> Shows the name of the file and the place in it.
<C-l> Draws the screen again. Neovim also hides the marks of the last search.
<C-c> Stops the running command.
<C-z> Pauses Vim. The shell command \`fg\` continues it.
<PageUp> Scrolls one page up.
<PageDown> Scrolls one page down.
<Esc> Goes to Normal mode, or stops an unfinished command.
<C-[> Goes to Normal mode, or stops an unfinished command.
<C-n> Goes one line down.
<C-p> Goes one line up.
<C-j> Goes one line down.
<C-h> Goes one character to the left.
<C-m> Goes to the first character of the next line.
<F1> Opens the help.
`);

/** Keys after Ctrl+W. */
export const WINDOW = table(`
s Splits the window into two, one above the other.
S Splits the window into two, one above the other.
v Splits the window into two, side by side.
n Opens an empty file in a new window.
q Closes the window. The last window ends Vim.
c Closes the window. The last window stays open.
o Closes all other windows.
w Goes to the next window.
W Goes to the previous window.
h Goes to the window on the left.
j Goes to the window below.
k Goes to the window above.
l Goes to the window on the right.
<Left> Goes to the window on the left.
<Down> Goes to the window below.
<Up> Goes to the window above.
<Right> Goes to the window on the right.
H Moves the window to the far left.
J Moves the window to the bottom.
K Moves the window to the top.
L Moves the window to the far right.
T Moves the window to a new tab page.
p Goes to the window that was used before.
t Goes to the window at the top left.
b Goes to the window at the bottom right.
r Moves all windows of the row or column by one place.
R Moves all windows of the row or column back by one place.
x Swaps the window with the next one.
= Makes all windows the same size.
_ Makes the window as high as possible.
| Makes the window as wide as possible.
+ Makes the window one line higher.
- Makes the window one line lower.
> Makes the window one column wider.
<lt> Makes the window one column narrower.
f Opens the file whose name is under the cursor in a new window.
F Opens the file under the cursor in a new window, at the line number after its name.
gf Opens the file whose name is under the cursor in a new tab page.
gt Goes to the next tab page.
gT Goes to the previous tab page.
] Goes to the definition of the word in a new window.
<C-]> Goes to the definition of the word in a new window.
<C-^> Opens the file that was open before in a new window.
<C-_> Makes the window as high as possible.
g] Shows a list of the definitions of the word in a new window.
g} Shows the definition of the word in the preview window, or a list if there are more.
gF Opens the file under the cursor in a new tab page, at the line number after its name.
g<Tab> Goes to the tab page that was used before.
} Shows the definition of the word in the preview window.
z Closes the preview window.
P Goes to the preview window.
^ Opens the file that was open before in a new window.
d Shows the message of the language server (Neovim). In Vim, goes to a macro definition in a new window.
i Goes to the first line with the word in a new window.
`);

/** Commands that take one more character. \`@\` in the text stands for it. */
export const WITH_CHAR = table(`
r Replaces the character under the cursor by @.
gr Replaces the character on the screen by @, and keeps tabs in place.
m Sets the mark @.
@ Runs the macro of register @.
`);
/** Movements that take one more character. */
export const MOVE_CHAR = table(`
f to the next @ in the line
F back to the previous @ in the line
t to just before the next @ in the line
T back to just after the previous @ in the line
\` to the mark @
' to the line of the mark @
g\` to the mark @, without remembering this place
g' to the line of the mark @, without remembering this place
`);

/** Keys that start Insert mode. */
export const INSERT = table(`
i Starts Insert mode before the cursor.
I Starts Insert mode at the first character of the line.
gI Starts Insert mode in the first column.
gi Starts Insert mode where it ended the last time.
a Starts Insert mode after the cursor.
A Starts Insert mode at the end of the line.
o Opens a new line below and starts Insert mode.
O Opens a new line above and starts Insert mode.
s Deletes the character and starts Insert mode.
S Deletes the text of the line and starts Insert mode.
C Deletes the rest of the line and starts Insert mode.
R Starts Replace mode: new text goes over the old text.
gR Starts Replace mode and keeps the columns in place.
`);

/** Keys in Insert mode that do more than write a character. */
export const IN_INSERT = table(`
<Esc> Ends Insert mode.
<C-[> Ends Insert mode.
<C-c> Ends Insert mode. Short forms are not replaced.
<C-w> Deletes the word before the cursor.
<C-u> Deletes the text before the cursor in this line.
<C-h> Deletes the character before the cursor.
<BS> Deletes the character before the cursor.
<Del> Deletes the character under the cursor.
<C-o> Runs one command of Normal mode, then goes on with Insert mode.
<C-n> Shows the next word for completion.
<C-p> Shows the previous word for completion.
<C-t> Adds one indent step to the line.
<C-d> Removes one indent step from the line.
<C-e> Inserts the character from the line below. Closes the completion menu.
<C-y> Inserts the character from the line above. Accepts the choice in the completion menu.
<C-a> Inserts the last inserted text again.
<C-l> Has a meaning only in the completion menu, or in the option \`insertmode\`.
<C-]> Replaces a short form without writing a character.
<CR> Starts a new line.
<NL> Starts a new line.
<C-j> Starts a new line.
<C-m> Starts a new line.
<Tab> Inserts a tab or spaces.
<C-i> Inserts a tab or spaces.
<Space> Inserts a space.
<Up> Goes one line up.
<Down> Goes one line down.
<Left> Goes one character to the left.
<Right> Goes one character to the right.
<Home> Goes to the start of the line.
<End> Goes to the end of the line.
<C-x><C-o> Completes with the function of \`omnifunc\`, e.g. for code.
<C-x><C-f> Completes a file name.
<C-x><C-l> Completes a whole line.
<C-x><C-n> Completes a word from this file, forward.
<C-x><C-p> Completes a word from this file, back.
<C-x><C-k> Completes from the dictionary.
<C-x><C-t> Completes from the thesaurus.
<C-x><C-]> Completes a tag.
<C-x><C-u> Completes with the function of \`completefunc\`.
<C-x><C-v> Completes a command of Vim.
<C-x>s Suggests words with the right spelling.
<C-x><C-e> Scrolls one line up.
<C-x><C-y> Scrolls one line down.
`);

/** Keys on the command line. */
export const IN_COMMAND = table(`
<C-u> Removes all text before the cursor, such as the range \`'<,'>\` of a selection.
<C-w> Deletes the word before the cursor.
<C-b> Goes to the start of the command line.
<C-e> Goes to the end of the command line.
<Left> Goes one character to the left.
<Right> Goes one character to the right.
<C-r><C-w> Inserts the word under the cursor.
<C-r><C-a> Inserts the word between spaces under the cursor.
<C-r><C-f> Inserts the file name under the cursor.
<C-d> Shows all choices for completion.
<C-f> Opens the command-line window.
<Tab> Completes the word.
<Space> A space.
<BS> Deletes the character before the cursor.
<Home> Goes to the start of the command line.
<End> Goes to the end of the command line.
<Up> Older command of the history.
<Down> Newer command of the history.
<C-p> Older command of the history.
<C-n> Newer command of the history.
`);

const NAMES: Record<string, string> = {
  cr: 'Enter', enter: 'Enter', return: 'Enter', esc: 'Esc', tab: 'Tab', space: 'the space bar', bs: 'Backspace', backspace: 'Backspace', del: 'Delete', delete: 'Delete', up: 'the arrow up', down: 'the arrow down', left: 'the left arrow', right: 'the right arrow', home: 'Home', end: 'End',
  pageup: 'Page Up', pagedown: 'Page Down', insert: 'Insert', help: 'Help', lt: '`<`', bar: 'the vertical bar', bslash: 'the backslash', nl: 'Ctrl+J', nul: 'Ctrl+Space', leftmouse: 'the left mouse button', rightmouse: 'the right mouse button', middlemouse: 'the middle mouse button', scrollwheelup: 'the mouse wheel up', scrollwheeldown: 'the mouse wheel down',
};
const MODS: Record<string, string> = { c: 'Ctrl', s: 'Shift', a: 'Alt', m: 'Alt', t: 'Alt', d: 'Cmd' };
export const NOTATION = /^<(?:(?:[CSAMTD]-)+(?:[^\s<>]|<|>|[A-Za-z]\w*)|[A-Za-z]\w*)>/i;

/** `<C-W>` and `<c-w>` are the same key: gives one spelling. */
export function normal(key: string): string {
  const m = /^<((?:[CSAMTD]-)*)([\s\S]+)>$/i.exec(key);
  if (!m) return key;
  const mods = m[1].toUpperCase(), low = m[2].toLowerCase();
  if (mods.includes('C-') && m[2].length === 1) return `<${mods}${low}>`;
  if (m[2].length === 1) return `<${mods}${m[2]}>`;
  const known: Record<string, string> = { enter: 'CR', return: 'CR', cr: 'CR', esc: 'Esc', bs: 'BS', backspace: 'BS', del: 'Del', delete: 'Del', lt: 'lt', nl: 'NL', pageup: 'PageUp', pagedown: 'PageDown' };
  return `<${mods}${known[low] ?? low[0].toUpperCase() + low.slice(1)}>`;
}

/** Name of a key for people: `<C-w>` is Ctrl+W. Undefined if Vim has no such key. */
export function keyName(key: string): string | undefined {
  const m = /^<((?:[CSAMTD]-)*)([\s\S]+)>$/i.exec(key);
  if (!m) return undefined;
  const low = m[2].toLowerCase();
  const base = m[2].length === 1 ? (m[1] ? m[2].toUpperCase() : undefined) : Object.hasOwn(NAMES, low) ? NAMES[low] : /^f\d{1,2}$/.test(low) ? m[2].toUpperCase() : undefined;
  return base && [...(m[1].match(/[a-z]/gi) ?? []).map(c => MODS[c.toLowerCase()]), base].join('+');
}
