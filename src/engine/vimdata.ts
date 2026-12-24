/** Names and descriptions for Vim. Names are checked against the documentation of Vim 9.2; the texts are written for CMDUS. */

/** Ex commands. `w[rite]` means that `:w` is the shortest form. */
export const COMMANDS = `
a[ppend]|Adds the lines that follow, up to a line with only \`.\`, below this line.
i[nsert]|Adds the lines that follow, up to a line with only \`.\`, above this line.
c[hange]|Replaces lines by the lines that follow, up to a line with only \`.\`.
ab[breviate]|Makes a short form: Vim replaces it by the long text while you type.
ia[bbrev]|Makes a short form for Insert mode.
ca[bbrev]|Makes a short form for the command line.
norea[bbrev]|Makes a short form. Mappings do not change the long text.
inorea[bbrev]|Makes a short form for Insert mode. Mappings do not change the long text.
cnorea[bbrev]|Makes a short form for the command line. Mappings do not change the long text.
una[bbreviate]|Removes a short form.
abc[lear]|Removes all short forms.
al[l]|Opens a window for each file of the argument list.
ar[gs]|Shows the argument list, or sets it to these files.
arga[dd]|Adds files to the argument list.
argd[elete]|Removes files from the argument list.
argdo|Runs a command in each file of the argument list.
argu[ment]|Goes to a file of the argument list by its number.
as[cii]|Shows the code of the character under the cursor.
au[tocmd]|Runs a command automatically when something happens.
aug[roup]|Puts the automatic commands that follow into a group.
do[autocmd]|Runs the automatic commands of an event now.
b[uffer]|Goes to a buffer by its number or a part of its name.
sb[uffer]|Splits the window and goes to a buffer.
bn[ext]|Goes to the next buffer.
bp[revious]|Goes to the previous buffer.
bN[ext]|Goes to the previous buffer.
bf[irst]|Goes to the first buffer.
bl[ast]|Goes to the last buffer.
bm[odified]|Goes to the next buffer with unsaved changes.
ba[ll]|Opens a window for each buffer.
bad[d]|Adds a file to the buffer list without showing it.
bd[elete]|Closes a buffer: removes it from memory and from the list.
bw[ipeout]|Closes a buffer and forgets everything about it, such as marks.
bun[load]|Removes a buffer from memory. It stays in the list.
bufd[o]|Runs a command in each buffer.
buffers|Shows all buffers.
files|Shows all buffers.
ls|Shows all buffers.
brea[k]|Ends the loop.
breaka[dd]|Sets a breakpoint for debugging a script.
cal[l]|Runs a function.
cat[ch]|Runs if an error with this pattern happens after \`:try\`.
cc|Goes to an error of the quickfix list by its number.
cd|Changes the current folder.
chd[ir]|Changes the current folder.
lc[d]|Changes the current folder only for this window.
lch[dir]|Changes the current folder only for this window.
tc[d]|Changes the current folder only for this tab page.
cdo|Runs a command at each entry of the quickfix list.
cfd[o]|Runs a command in each file of the quickfix list.
ld[o]|Runs a command at each entry of the location list.
lfd[o]|Runs a command in each file of the location list.
ce[nter]|Centers lines.
ri[ght]|Aligns lines at the right.
le[ft]|Aligns lines at the left.
cex[pr]|Fills the quickfix list with the lines of an expression and goes to the first error.
cgete[xpr]|Fills the quickfix list with the lines of an expression.
cf[ile]|Reads an error file and goes to the first error.
cg[etfile]|Reads an error file.
cl[ist]|Shows the quickfix list.
ccl[ose]|Closes the quickfix window.
cope[n]|Opens the quickfix window.
cw[indow]|Opens the quickfix window if there are errors, and closes it if not.
cn[ext]|Goes to the next error of the quickfix list.
cp[revious]|Goes to the previous error of the quickfix list.
cN[ext]|Goes to the previous error of the quickfix list.
cfir[st]|Goes to the first error of the quickfix list.
cr[ewind]|Goes to the first error of the quickfix list.
cla[st]|Goes to the last error of the quickfix list.
cnf[ile]|Goes to the first error in the next file.
cpf[ile]|Goes to the last error in the previous file.
col[der]|Goes to the older quickfix list.
cnew[er]|Goes to the newer quickfix list.
cq[uit]|Quits with an error code, so that programs like Git stop.
changes|Shows the places of the last changes.
ju[mps]|Shows the places that the cursor jumped from.
cle[arjumps]|Forgets the places that the cursor jumped from.
checkt[ime]|Checks if files were changed outside of Vim.
clo[se]|Closes the window. The last window stays open.
colo[rscheme]|Loads a color scheme.
com[mand]|Makes a command of your own. Its name starts with a capital letter.
delc[ommand]|Removes a command of your own.
comc[lear]|Removes all commands of your own.
comp[iler]|Sets options for a compiler.
conf[irm]|Asks what to do if the command would fail, for example because of unsaved changes.
cons[t]|Sets a variable that cannot change.
final|Sets a variable that keeps its value, but its content can change (Vim9 script).
con[tinue]|Goes to the next round of the loop.
co[py]|Copies lines below the given line.
t|Copies lines below the given line. Same as \`:copy\`.
deb[ug]|Runs a command in debug mode.
def|Defines a function of Vim9 script.
enddef|Ends a function of Vim9 script.
defe[r]|Runs a function when the current function ends.
defc[ompile]|Compiles the functions of Vim9 script now, to find errors.
d[elete]|Deletes lines. They go into a register, so \`p\` can put them back.
dl|Deletes lines and shows the result with \`$\` at the end.
delf[unction]|Removes a function.
delm[arks]|Removes marks.
dif[fupdate]|Compares the files again.
diffg[et]|Takes the difference from the other file.
diffpu[t]|Puts the difference into the other file.
difft[his]|Compares this window with the others in diff mode.
diffo[ff]|Turns diff mode off.
diffs[plit]|Splits the window and compares with a file.
diffp[atch]|Applies a patch file and shows the differences.
dig[raphs]|Shows or adds digraphs: pairs of keys for special characters.
di[splay]|Shows the content of the registers.
reg[isters]|Shows the content of the registers.
dr[op]|Goes to the window with this file, or opens it.
ea[rlier]|Goes back in time: undoes changes by number, time or file write.
lat[er]|Goes forward in time after \`:earlier\`.
ec[ho]|Shows values.
echon|Shows values without starting a new line.
echom[sg]|Shows values and keeps them in the message history.
echoe[rr]|Shows values as an error and keeps them in the message history.
echoh[l]|Sets the color for the messages that follow.
echoc[onsole]|Writes values to the standard output.
e[dit]|Opens a file.
ex|Opens a file. Same as \`:edit\`.
ene[w]|Opens an empty buffer.
el[se]|Runs if the condition was false.
elsei[f]|Checks one more condition.
en[dif]|Ends \`:if\`.
endfo[r]|Ends \`:for\`.
endw[hile]|Ends \`:while\`.
endt[ry]|Ends \`:try\`.
endf[unction]|Ends the function.
ev[al]|Evaluates an expression and ignores the result.
exe[cute]|Runs a text as a command.
exi[t]|Saves the file if it has changes, and closes the window.
x[it]|Saves the file if it has changes, and closes the window.
f[ile]|Shows the name of the file, or sets it.
filet[ype]|Turns the detection of file types on or off, with plugins and indent.
filt[er]|Shows only lines of the output that match a pattern.
fin[d]|Finds a file in the folders of the option \`path\` and opens it.
sf[ind]|Splits the window and finds a file in \`path\`.
fina[lly]|Runs at the end of \`:try\` in every case.
fini[sh]|Stops reading this script.
fir[st]|Goes to the first file of the argument list.
la[st]|Goes to the last file of the argument list.
n[ext]|Goes to the next file of the argument list.
N[ext]|Goes to the previous file of the argument list.
prev[ious]|Goes to the previous file of the argument list.
rew[ind]|Goes to the first file of the argument list.
wn[ext]|Saves the file and goes to the next one.
fix[del]|Fixes the code of the Delete key.
fo[ld]|Makes a fold from the lines.
foldc[lose]|Closes folds.
foldo[pen]|Opens folds.
foldd[oopen]|Runs a command on all lines that are not in a closed fold.
folddoc[losed]|Runs a command on all lines in closed folds.
for|Repeats the commands for each item of a list.
fu[nction]|Defines a function.
g[lobal]|Runs a command on each line that matches the pattern.
v[global]|Runs a command on each line that does not match the pattern.
go[to]|Goes to a byte of the file.
gr[ep]|Searches files with an external program and fills the quickfix list.
grepa[dd]|Like \`:grep\`, but adds to the quickfix list.
lgr[ep]|Like \`:grep\`, but fills the location list of the window.
vim[grep]|Searches files with a pattern of Vim and fills the quickfix list.
vimgrepa[dd]|Like \`:vimgrep\`, but adds to the quickfix list.
lv[imgrep]|Like \`:vimgrep\`, but fills the location list of the window.
gu[i]|Starts the graphical window.
ha[rdcopy]|Prints the text.
h[elp]|Opens the help.
helpc[lose]|Closes the help window.
helpg[rep]|Searches in all help files.
helpt[ags]|Makes the index for help files.
hi[ghlight]|Sets the colors of a highlight group, or shows them.
hid[e]|Closes the window and keeps the buffer.
his[tory]|Shows the history of commands or searches.
hor[izontal]|Splits the window for the command horizontally.
if|Runs the commands that follow if the condition is true.
im[ap]|Maps keys in Insert mode.
ino[remap]|Maps keys in Insert mode. Other mappings do not change the result.
iu[nmap]|Removes a mapping of Insert mode.
nm[ap]|Maps keys in Normal mode.
nn[oremap]|Maps keys in Normal mode. Other mappings do not change the result.
nun[map]|Removes a mapping of Normal mode.
vm[ap]|Maps keys in Visual and Select mode.
vn[oremap]|Maps keys in Visual and Select mode. Other mappings do not change the result.
vu[nmap]|Removes a mapping of Visual and Select mode.
xm[ap]|Maps keys in Visual mode.
xn[oremap]|Maps keys in Visual mode. Other mappings do not change the result.
xu[nmap]|Removes a mapping of Visual mode.
smap|Maps keys in Select mode.
snor[emap]|Maps keys in Select mode. Other mappings do not change the result.
om[ap]|Maps keys after an operator such as \`d\`.
ono[remap]|Maps keys after an operator such as \`d\`. Other mappings do not change the result.
cm[ap]|Maps keys on the command line.
cno[remap]|Maps keys on the command line. Other mappings do not change the result.
cu[nmap]|Removes a mapping of the command line.
tma[p]|Maps keys in terminal windows.
tno[remap]|Maps keys in terminal windows. Other mappings do not change the result.
map|Maps keys in Normal, Visual, Select and Operator-pending mode.
no[remap]|Maps keys in Normal, Visual, Select and Operator-pending mode. Other mappings do not change the result.
unm[ap]|Removes a mapping.
mapc[lear]|Removes all mappings.
import|Uses items of another script (Vim9 script).
export|Makes an item usable in other scripts (Vim9 script).
j[oin]|Joins lines into one.
k|Sets a mark.
ma[rk]|Sets a mark.
marks|Shows all marks.
kee[pmarks]|Runs a command without changing marks.
keepj[umps]|Runs a command without changing the list of jumps.
keepp[atterns]|Runs a command without changing the last search pattern.
keepa[lt]|Runs a command without changing the alternate file.
lockv[ar]|Protects a variable from changes.
unlo[ckvar]|Allows changes of a variable again.
let|Sets a variable, an option or a register.
unl[et]|Removes a variable.
l[ist]|Shows lines with signs for tabs and line ends.
lne[xt]|Goes to the next entry of the location list.
lp[revious]|Goes to the previous entry of the location list.
lop[en]|Opens the location window.
lcl[ose]|Closes the location window.
lli[st]|Shows the location list.
lw[indow]|Opens the location window if there are entries.
lua|Runs Lua code.
luaf[ile]|Runs a Lua file.
luad[o]|Runs Lua code for each line.
py[thon]|Runs Python 2 code.
py3|Runs Python 3 code.
python3|Runs Python 3 code.
pyx|Runs Python code.
py3f[ile]|Runs a Python 3 file.
pe[rl]|Runs Perl code.
rub[y]|Runs Ruby code.
mak[e]|Runs the build program of the option \`makeprg\` and fills the quickfix list with the errors.
lmak[e]|Like \`:make\`, but fills the location list of the window.
mat[ch]|Marks text that matches a pattern with a color.
me[nu]|Adds an item to the menu.
mes[sages]|Shows the message history.
mk[exrc]|Writes mappings and options to a file.
mkv[imrc]|Writes mappings and options to a file as a new vimrc.
mks[ession]|Saves windows, tabs and buffers to a session file.
mkvie[w]|Saves folds and settings of the window.
lo[adview]|Loads folds and settings that \`:mkview\` saved.
mksp[ell]|Makes a spell file.
m[ove]|Moves lines below the given line.
new|Opens an empty file in a new window.
vne[w]|Opens an empty file in a new window at the side.
noa[utocmd]|Runs a command without automatic commands.
noh[lsearch]|Hides the marks of the last search until the next search.
norm[al]|Runs keys as in Normal mode.
nos[wapfile]|Runs a command without making a swap file.
nu[mber]|Shows lines with their numbers.
ol[dfiles]|Shows the files that were edited before.
on[ly]|Closes all other windows.
opt[ions]|Opens a window with all options.
pa[ckadd]|Loads an optional package from \`pack/*/opt\`.
packl[oadall]|Loads all packages now.
pc[lose]|Closes the preview window.
ped[it]|Opens a file in the preview window.
p[rint]|Shows lines.
P[rint]|Shows lines.
prof[ile]|Measures how long functions and scripts take.
pt[ag]|Shows a tag in the preview window.
pu[t]|Puts the text of a register below the line.
pw[d]|Shows the current folder.
q[uit]|Closes the window. The last window ends Vim. It refuses if there are unsaved changes.
quita[ll]|Closes all windows and ends Vim. It refuses if there are unsaved changes.
qa[ll]|Closes all windows and ends Vim. It refuses if there are unsaved changes.
r[ead]|Puts a file or the output of a program below the line.
rec[over]|Restores a file from its swap file.
red[o]|Does the last undone change again.
redi[r]|Writes messages to a file, register or variable.
redr[aw]|Draws the screen again.
redraws[tatus]|Draws the status lines again.
res[ize]|Changes the height of the window.
ret[ab]|Changes tabs to the current tab settings.
retu[rn]|Ends the function and returns a value.
ru[ntime]|Reads a script from the folders of \`runtimepath\`.
sa[rgument]|Splits the window and goes to a file of the argument list.
san[dbox]|Runs a command with limits, so that it cannot do harm.
sav[eas]|Saves the file with a new name and goes on with that file.
sba[ll]|Opens a window for each buffer.
scr[iptnames]|Shows all scripts that Vim has read.
scripte[ncoding]|Names the text encoding of this script.
se[t]|Sets options.
setl[ocal]|Sets options only for this window or buffer.
setg[lobal]|Sets the global value of options.
setf[iletype]|Sets the file type if it is not set yet.
sh[ell]|Starts a shell.
sil[ent]|Runs a command without messages.
sig[n]|Works with signs at the side of lines.
sl[eep]|Waits.
sn[ext]|Splits the window and goes to the next file.
sor[t]|Sorts lines.
uni[q]|Removes lines that are the same as the line before.
so[urce]|Runs the commands of a script file.
sp[lit]|Splits the window into two, one above the other.
vs[plit]|Splits the window into two, side by side.
spe[llgood]|Adds a word to the good words.
spellw[rong]|Adds a word to the wrong words.
star[tinsert]|Starts Insert mode.
stopi[nsert]|Ends Insert mode.
startr[eplace]|Starts Replace mode.
st[op]|Pauses Vim. The shell command \`fg\` continues it.
sus[pend]|Pauses Vim. The shell command \`fg\` continues it.
s[ubstitute]|Replaces text that matches a pattern.
&|Repeats the last \`:s\`, without its flags.
&&|Repeats the last \`:s\` with its flags.
sv[iew]|Splits the window and opens a file only for reading.
vie[w]|Opens a file only for reading.
vi[sual]|Goes from Ex mode to Normal mode, or opens a file.
sy[ntax]|Turns colors for code on or off, or sets their rules.
sync[bind]|Scrolls all windows with \`scrollbind\` to the same line.
ta[g]|Goes to a tag, e.g. the definition of a function.
ts[elect]|Shows all matches of a tag to choose from.
tj[ump]|Goes to a tag, and asks if there are several.
tn[ext]|Goes to the next match of the tag.
tp[revious]|Goes to the previous match of the tag.
po[p]|Goes back to the place before the tag jump.
tags|Shows the tags that were jumped to.
tab|Opens the window of the command in a new tab page.
tabe[dit]|Opens a file in a new tab page.
tabnew|Opens a new tab page.
tabf[ind]|Finds a file in \`path\` and opens it in a new tab page.
tabc[lose]|Closes the tab page.
tabo[nly]|Closes all other tab pages.
tabn[ext]|Goes to the next tab page.
tabp[revious]|Goes to the previous tab page.
tabN[ext]|Goes to the previous tab page.
tabfir[st]|Goes to the first tab page.
tabr[ewind]|Goes to the first tab page.
tabl[ast]|Goes to the last tab page.
tabm[ove]|Moves the tab page.
tabd[o]|Runs a command in each tab page.
tabs|Shows all tab pages.
ter[minal]|Opens a terminal window.
th[row]|Raises an error.
try|Runs commands and catches their errors.
u[ndo]|Undoes the last change.
undoj[oin]|Joins the next change with the last one for undo.
undol[ist]|Shows the branches of the undo history.
up[date]|Saves the file only if it has changes.
var|Makes a variable (Vim9 script).
verb[ose]|Runs a command with more messages. With \`:map\` or \`:set\` it shows where the setting was made.
vert[ical]|Splits the window for the command side by side.
abo[veleft]|Puts the new window above or at the left.
lefta[bove]|Puts the new window above or at the left.
bel[owright]|Puts the new window below or at the right.
rightb[elow]|Puts the new window below or at the right.
to[pleft]|Puts the new window at the very top or left, over the full size.
bo[tright]|Puts the new window at the very bottom or right, over the full size.
bro[wse]|Opens a dialog to choose a file.
ve[rsion]|Shows the version and the features of Vim.
vim9s[cript]|Says that this file uses Vim9 script.
vim9[cmd]|Runs a command as Vim9 script.
leg[acy]|Runs a command as old Vim script.
class|Defines a class (Vim9 script).
endclass|Ends the class.
enum|Defines a list of names (Vim9 script).
endenum|Ends the list of names.
wh[ile]|Repeats the commands while the condition is true.
winc[md]|Runs a window command, like the key after Ctrl+W.
wind[o]|Runs a command in each window.
wi[nsize]|Sets the size of the window (old).
w[rite]|Saves the file.
wa[ll]|Saves all changed files.
wq|Saves the file and closes the window.
wqa[ll]|Saves all changed files and ends Vim.
xa[ll]|Saves all changed files and ends Vim.
wv[iminfo]|Writes the history, marks and registers to the viminfo file.
rv[iminfo]|Reads the viminfo file.
wu[ndo]|Writes the undo history to a file.
rund[o]|Reads the undo history from a file.
y[ank]|Copies lines into a register.
z|Shows lines around this line.
=|Shows the number of the last line, or of the given line.
#|Shows lines with their numbers.
!|Runs a program of the shell.
!!|Runs the last shell command again.
<|Moves lines to the left by \`shiftwidth\`.
>|Moves lines to the right by \`shiftwidth\`.
@|Runs a register as commands.
@@|Runs the last register again.
~|Repeats the last \`:s\`, with the last search pattern.
sunm[ap]|Removes a mapping of Select mode.
ou[nmap]|Removes a mapping of Operator-pending mode.
lm[ap]|Maps characters for the keyboard layout set by \`keymap\`.
ln[oremap]|Maps characters for the keyboard layout. Other mappings do not change the result.
lu[nmap]|Removes a mapping of the keyboard layout.
loadk[eymap]|Reads the lines that follow as a keyboard layout.
menut[ranslate]|Translates a word in the menus.
me[nu]|Adds an item to the menus.
am[enu]|Adds an item to the menus for all modes.
an[oremenu]|Adds an item to the menus for all modes. Mappings do not change the result.
nme[nu]|Adds an item to the menus for Normal mode.
nnoreme[nu]|Adds an item to the menus for Normal mode. Mappings do not change the result.
vme[nu]|Adds an item to the menus for Visual mode.
vnoreme[nu]|Adds an item to the menus for Visual mode. Mappings do not change the result.
ime[nu]|Adds an item to the menus for Insert mode.
inoreme[nu]|Adds an item to the menus for Insert mode. Mappings do not change the result.
noreme[nu]|Adds an item to the menus. Mappings do not change the result.
aun[menu]|Removes an item from the menus for all modes.
unme[nu]|Removes an item from the menus.
tm[enu]|Sets the help text of an item in the menus.
em[enu]|Runs an item of the menus.
popu[p]|Shows a menu at the cursor.
doautoa[ll]|Runs the automatic commands of an event for all loaded buffers.
lan[guage]|Shows or sets the language.
prom[ptfind]|Opens a window to search for text (GUI).
promptr[epl]|Opens a window to replace text (GUI).
che[ckhealth]|Checks the installation and shows problems (Neovim).
`;

/** Options: name, short name and type (b yes or no, n number, s text). */
export const OPTIONS = `
aleph/al:n|Code of the first Hebrew letter
ambiwidth/ambw:s|Width of characters that can be narrow or wide
arabic/arab:b|Sets everything for Arabic text
autochdir/acd:b|Changes the current folder to the folder of the open file
autocomplete/ac:b|Shows completion while you type
autoindent/ai:b|A new line starts with the same indent as the line before
autoread/ar:b|Reads a file again if another program changed it
autowrite/aw:b|Saves the file before commands such as \`:next\` and \`:make\`
autowriteall/awa:b|Like \`autowrite\`, for more commands
background/bg:s|Whether the background is \`dark\` or \`light\`
backspace/bs:s|What Backspace can delete in Insert mode
backup/bk:b|Keeps a copy of the old file after saving
backupcopy/bkc:s|How Vim makes the copy: copy the file or rename it
backupdir/bdir:s|Folders for backup files
backupext/bex:s|Ending of backup files
backupskip/bsk:s|Files that get no backup
belloff/bo:s|Events that make no sound
binary/bin:b|Edits the file as binary data
bomb:b|Writes a byte order mark at the start of the file
breakindent/bri:b|Wrapped lines keep their indent
breakindentopt/briopt:s|Details for \`breakindent\`
bufhidden/bh:s|What happens to a buffer that no window shows
buflisted/bl:b|Shows the buffer in the buffer list
buftype/bt:s|Kind of the buffer, e.g. \`nofile\` or \`terminal\`
cdpath/cd:s|Folders that \`:cd\` searches
cindent/cin:b|Indents by the rules of C
cinoptions/cino:s|Details for the indent of C
cinwords/cinw:s|Words that start an extra indent
clipboard/cb:s|Connects yank and paste with the clipboard of the system
cmdheight/ch:n|Number of lines for the command line
cmdwinheight/cwh:n|Height of the command-line window
colorcolumn/cc:s|Columns that get a color, e.g. to see a line limit
columns/co:n|Width of the screen
comments/com:s|Signs that start comments
commentstring/cms:s|Form of a comment. \`%s\` is the text
compatible/cp:b|Behaves like the old Vi
complete/cpt:s|Where Ctrl+N looks for words
completefunc/cfu:s|Function for completion with Ctrl+X Ctrl+U
completeopt/cot:s|How the completion menu works
concealcursor/cocu:s|Modes in which hidden text stays hidden on the cursor line
conceallevel/cole:n|How text is shown that syntax rules hide
confirm/cf:b|Asks to save changes instead of failing
copyindent/ci:b|Copies the form of the indent from other lines
cpoptions/cpo:s|Letters for behavior like Vi
cursorbind/crb:b|Moves the cursor in several windows together
cursorcolumn/cuc:b|Marks the column of the cursor
cursorline/cul:b|Marks the line of the cursor
cursorlineopt/culopt:s|What \`cursorline\` marks
define/def:s|Pattern for lines that define a macro
dictionary/dict:s|Files with words for completion
diff:b|Compares this window with others
diffexpr/dex:s|Expression that makes the differences
diffopt/dip:s|Details of diff mode
directory/dir:s|Folders for swap files
display/dy:s|How long last lines are shown
encoding/enc:s|Text encoding inside of Vim
endofline/eol:b|The last line ends with a line break
equalalways/ea:b|Makes all windows the same size after a split
equalprg/ep:s|Program for the operator \`=\`
errorbells/eb:b|Makes a sound for errors
errorfile/ef:s|Name of the error file
errorformat/efm:s|Form of error messages for the quickfix list
eventignore/ei:s|Events that run no automatic commands
expandtab/et:b|Tab inserts spaces
exrc/ex:b|Reads a vimrc in the current folder
fileencoding/fenc:s|Text encoding of the file
fileencodings/fencs:s|Text encodings to try when a file is opened
fileformat/ff:s|Line ends of the file: \`unix\`, \`dos\` or \`mac\`
fileformats/ffs:s|Kinds of line ends to try
fileignorecase/fic:b|Ignores capital and small letters in file names
filetype/ft:s|Type of the file, e.g. \`python\`
fillchars/fcs:s|Signs for empty parts of the screen
fixendofline/fixeol:b|Adds a missing line break at the end of the file
foldclose/fcl:s|Closes folds when the cursor leaves them
foldcolumn/fdc:n|Width of the column that shows folds
foldenable/fen:b|Shows folds. Off means all are open
foldexpr/fde:s|Expression that gives the fold level of a line
foldlevel/fdl:n|Folds deeper than this are closed
foldlevelstart/fdls:n|Value of \`foldlevel\` when a file is opened
foldmarker/fmr:s|Signs for the start and end of folds
foldmethod/fdm:s|How folds are made
foldminlines/fml:n|Smallest number of lines for a closed fold
foldnestmax/fdn:n|Deepest level of folds
foldopen/fdo:s|Commands that open a closed fold
foldtext/fdt:s|Expression for the text of a closed fold
formatexpr/fex:s|Expression for the operator \`gq\`
formatoptions/fo:s|Letters that say how text is formatted
formatprg/fp:s|Program for the operator \`gq\`
gdefault/gd:b|\`:s\` replaces all matches in a line without \`g\`
grepformat/gfm:s|Form of the output of \`grepprg\`
grepprg/gp:s|Program for \`:grep\`
guicursor/gcr:s|Form of the cursor
guifont/gfn:s|Font of the graphical window
guioptions/go:s|Letters for the parts of the graphical window
helpheight/hh:n|Smallest height of a new help window
hidden/hid:b|Buffers with unsaved changes can be hidden
history/hi:n|Number of commands and searches to remember
hlsearch/hls:b|Marks all matches of the last search
icon:b|Shows the name in the icon of the window
ignorecase/ic:b|Ignores capital and small letters in patterns
inccommand/icm:s|Shows the effect of \`:s\` while you type (Neovim)
include/inc:s|Pattern for lines that include another file
includeexpr/inex:s|Expression that changes an included name into a file name
incsearch/is:b|Shows the match while you type the pattern
indentexpr/inde:s|Expression that gives the indent of a line
indentkeys/indk:s|Keys that indent the line again
infercase/inf:b|Adapts capital letters in completion
isfname/isf:s|Characters that belong to a file name
isident/isi:s|Characters that belong to a name
iskeyword/isk:s|Characters that belong to a word
joinspaces/js:b|Two spaces after \`.\` when lines are joined
keymap/kmp:s|Name of a keyboard map
keywordprg/kp:s|Program for the key \`K\`
langmap/lmap:s|Keys of another keyboard for Normal mode
laststatus/ls:n|When the last window has a status line
lazyredraw/lz:b|Does not draw the screen while macros run
linebreak/lbr:b|Wraps long lines at words
lines:n|Height of the screen
linespace/lsp:n|Extra space between lines in the graphical window
lisp:b|Indents by the rules of Lisp
list:b|Shows tabs and line ends as signs
listchars/lcs:s|Signs for \`list\`
loadplugins/lpl:b|Loads plugins at the start
magic:b|Signs such as \`.\` and \`*\` have a meaning in patterns
makeprg/mp:s|Program for \`:make\`
matchpairs/mps:s|Pairs for the key \`%\`
matchtime/mat:n|How long \`showmatch\` marks the bracket, in tenths of a second
maxmempattern/mmp:n|Largest memory for a pattern, in KB
modeline/ml:b|Reads settings from the first and last lines of a file
modelines/mls:n|Number of lines to check for settings
modifiable/ma:b|The text can be changed
modified/mod:b|The file has unsaved changes
more:b|Stops long output at each page
mouse:s|Modes in which the mouse works
mousehide/mh:b|Hides the mouse pointer while you type
mousemodel/mousem:s|What the mouse buttons do
nrformats/nf:s|Kinds of numbers for Ctrl+A and Ctrl+X
number/nu:b|Shows line numbers
numberwidth/nuw:n|Smallest width of the line numbers
omnifunc/ofu:s|Function for completion with Ctrl+X Ctrl+O
packpath/pp:s|Folders with packages
paste:b|Inserts pasted text without changes. Mappings do not work then
pastetoggle/pt:s|Key that turns \`paste\` on and off
path/pa:s|Folders for \`gf\` and \`:find\`
previewheight/pvh:n|Height of the preview window
pumblend/pb:n|How transparent the popup menu is (Neovim)
pumheight/ph:n|Largest number of items in the popup menu
quoteescape/qe:s|Sign that escapes a quote in a text
readonly/ro:b|Warns before the file is saved
redrawtime/rdt:n|Longest time for coloring matches, in milliseconds
regexpengine/re:n|Engine for patterns: 0 chooses by itself
relativenumber/rnu:b|Shows how far each line is from the cursor
report:n|Smallest number of changed lines for a message
rightleft/rl:b|Shows the window from right to left
ruler/ru:b|Shows line and column of the cursor
rulerformat/ruf:s|Form of the ruler
runtimepath/rtp:s|Folders with scripts of Vim
scroll/scr:n|Lines for Ctrl+U and Ctrl+D
scrollbind/scb:b|Scrolls several windows together
scrolloff/so:n|Lines that stay visible above and below the cursor
secure:b|Does not allow dangerous commands in a vimrc of the current folder
selection/sel:s|Whether a selection contains its last character
sessionoptions/ssop:s|What \`:mksession\` saves
shada/sd:s|What Neovim remembers between sessions
shell/sh:s|Shell for \`!\`
shellcmdflag/shcf:s|Option of the shell for a command
shiftround/sr:b|Rounds the indent to a multiple of \`shiftwidth\`
shiftwidth/sw:n|Number of spaces for one indent step. 0 uses \`tabstop\`
shortmess/shm:s|Letters that make messages shorter
showbreak/sbr:s|Text at the start of wrapped lines
showcmd/sc:b|Shows the keys of an unfinished command
showmatch/sm:b|Jumps to the matching bracket for a moment
showmode/smd:b|Shows the mode in the last line
showtabline/stal:n|When the line with tab pages is shown
sidescroll/ss:n|Columns to scroll at the side
sidescrolloff/siso:n|Columns that stay visible at the left and right of the cursor
signcolumn/scl:s|When the column for signs is shown
smartcase/scs:b|With \`ignorecase\`: a capital letter in the pattern makes case matter
smartindent/si:b|Indents new lines by simple rules for code
smarttab/sta:b|Tab at the start of a line uses \`shiftwidth\`
smoothscroll/sms:b|Scrolls by screen lines
softtabstop/sts:n|Number of spaces that Tab inserts and Backspace removes
spell:b|Checks the spelling
spellfile/spf:s|File for your own words
spelllang/spl:s|Languages for the spelling check
splitbelow/sb:b|New windows open below
splitright/spr:b|New windows open at the right
startofline/sol:b|Some commands move to the first character of the line
statuscolumn/stc:s|Form of the columns at the left (Neovim)
statusline/stl:s|Form of the status line
suffixes/su:s|File endings that come last in completion
suffixesadd/sua:s|File endings to try for \`gf\`
swapfile/swf:b|Uses a swap file, so that text can be restored after a crash
switchbuf/swb:s|Which window shows an error or buffer
synmaxcol/smc:n|Last column that gets syntax colors
syntax/syn:s|Name of the syntax rules
tabline/tal:s|Form of the line with tab pages
tabpagemax/tpm:n|Largest number of tab pages at the start
tabstop/ts:n|Width of a tab, in spaces
tags/tag:s|Files with tags
term:s|Name of the terminal
termencoding/tenc:s|Text encoding of the terminal
termguicolors/tgc:b|Uses 24-bit colors in the terminal
textwidth/tw:n|Longest line while you type. 0 has no limit
thesaurus/tsr:s|Files with similar words
tildeop/top:b|\`~\` works as an operator
timeout/to:b|Waits only for some time for the rest of a mapping
timeoutlen/tm:n|Time to wait for the rest of a mapping, in milliseconds
title:b|Shows the file name in the title of the window
titlestring:s|Text for the title of the window
ttimeout:b|Waits only for some time for the rest of a key code
ttimeoutlen/ttm:n|Time to wait for the rest of a key code, in milliseconds
ttyfast/tf:b|Says that the terminal is fast
undodir/udir:s|Folders for undo files
undofile/udf:b|Keeps the undo history in a file, also after you close Vim
undolevels/ul:n|Number of changes that can be undone
updatetime/ut:n|Time without a key until the swap file is written and \`CursorHold\` runs, in milliseconds
varsofttabstop/vsts:s|Different steps for Tab
vartabstop/vts:s|Different widths for tabs
verbose/vbs:n|How many messages Vim shows
viewoptions/vop:s|What \`:mkview\` saves
viminfo/vi:s|What Vim remembers between sessions
virtualedit/ve:s|When the cursor can go to places without text
visualbell/vb:b|Flashes instead of making a sound
warn:b|Warns before a shell command if there are unsaved changes
whichwrap/ww:s|Keys that go to the next or previous line at the end
wildchar/wc:n|Key for completion on the command line
wildignore/wig:s|Files that completion skips
wildignorecase/wic:b|Ignores capital and small letters in file completion
wildmenu/wmnu:b|Shows the choices for completion on the command line
wildmode/wim:s|How completion on the command line works
wildoptions/wop:s|Details of completion on the command line
winaltkeys/wak:s|Whether Alt opens the menus
winbar/wbr:s|Form of the line at the top of a window (Neovim)
winblend/winbl:n|How transparent a floating window is (Neovim)
winfixheight/wfh:b|Keeps the height of the window
winfixwidth/wfw:b|Keeps the width of the window
winheight/wh:n|Smallest height of the current window
winminheight/wmh:n|Smallest height of other windows
winminwidth/wmw:n|Smallest width of other windows
winwidth/wiw:n|Smallest width of the current window
wrap:b|Shows long lines over several screen lines
wrapmargin/wm:n|Distance from the right side where lines break
wrapscan/ws:b|A search goes on at the other end of the file
write:b|Allows to save files
writebackup/wb:b|Makes a backup while the file is saved
lispwords/lw:s|Words that change the indent of Lisp
cinkeys/cink:s|Keys that start a new indent when \`cindent\` is on
operatorfunc/opfunc:s|Function that the operator \`g@\` calls
formatlistpat/flp:s|Pattern that finds the start of a list item
spellcapcheck/spc:s|Pattern that finds the end of a sentence for the spell check
`;

/** Functions of Vim script. */
export const FUNCTIONS = `
abs|Number without its sign
add|Adds an item to a list
append|Adds lines below a line
argc|Number of files in the argument list
argv|Files of the argument list
bufexists|Whether a buffer exists
buflisted|Whether a buffer is in the list
bufload|Loads a buffer
bufloaded|Whether a buffer is loaded
bufname|Name of a buffer
bufnr|Number of a buffer
bufwinid|ID of the window with a buffer
bufwinnr|Number of the window with a buffer
byte2line|Line of a byte
call|Calls a function with a list of arguments
ceil|Rounds up
char2nr|Code of a character
chdir|Changes the current folder
cindent|Indent of a line by the rules of C
clearmatches|Removes all marks of \`matchadd()\`
col|Column of the cursor or a mark
complete|Shows a completion menu
complete_info|Data about the completion menu
confirm|Asks a question with buttons
copy|Copy of a value
count|How often a value occurs
cursor|Moves the cursor
deepcopy|Copy of a value with everything in it
delete|Deletes a file
deletebufline|Deletes lines of a buffer
empty|Whether a value is empty
environ|All environment variables
escape|Adds backslashes before characters
eval|Evaluates a text as an expression
executable|Whether a program exists
execute|Runs a command and returns its output
exepath|Path of a program
exists|Whether a variable, option, function or command exists
expand|Replaces signs like \`%\` and \`~\` by names
extend|Adds one list or dictionary to another
feedkeys|Acts as if keys were typed
filereadable|Whether a file can be read
filewritable|Whether a file can be written
filter|Keeps only some items
finddir|Finds a folder
findfile|Finds a file
flatten|Removes lists inside of a list
float2nr|Turns a decimal number into a whole number
floor|Rounds down
fnameescape|Makes a file name safe for a command
fnamemodify|Changes a file name, e.g. takes only the folder
foldclosed|First line of a closed fold
foldlevel|Fold level of a line
funcref|Reference to a function
function|Reference to a function by name
get|Item of a list or dictionary, with a value for missing ones
getbufinfo|Data about buffers
getbufline|Lines of a buffer
getbufvar|Variable or option of a buffer
getchar|Waits for a key
getcmdline|Text of the command line
getcmdtype|Kind of the command line, e.g. \`:\` or \`/\`
getcurpos|Place of the cursor
getcwd|Current folder
getenv|Environment variable
getfsize|Size of a file
getftime|Time of the last change of a file
getline|Text of a line
getloclist|Location list
getpid|Process ID of Vim
getpos|Place of the cursor or a mark
getqflist|Quickfix list
getreg|Text of a register
getregtype|Kind of a register
gettabvar|Variable of a tab page
getwininfo|Data about windows
getwinvar|Variable or option of a window
glob|Files that match a form
globpath|Files in several folders that match a form
has|Whether Vim has a feature
has_key|Whether a dictionary has a key
histadd|Adds to the history
hlexists|Whether a highlight group exists
hlID|Number of a highlight group
hostname|Name of the computer
indent|Indent of a line
index|Place of a value in a list
input|Asks for a text
inputlist|Asks to choose from a list
inputsecret|Asks for a text without showing it
insert|Adds an item to the start of a list
isdirectory|Whether a folder exists
items|Pairs of key and value
job_start|Starts a program in the background
job_status|State of a program in the background
job_stop|Stops a program in the background
join|Joins a list into a text
json_decode|Reads JSON
json_encode|Writes JSON
keys|Keys of a dictionary
len|Length
line|Number of a line
line2byte|First byte of a line
localtime|Current time in seconds
log|Natural logarithm
luaeval|Evaluates Lua code
map|Changes each item
maparg|What a key is mapped to
mapnew|New list with each item changed
match|Place of a match in a text
matchadd|Marks matches with a color
matchdelete|Removes a mark of \`matchadd()\`
matchend|End of a match in a text
matchfuzzy|Items that are similar to a text
matchlist|Match and its groups
matchstr|Text of a match
max|Largest number
min|Smallest number
mkdir|Makes a folder
mode|Current mode
nr2char|Character of a code
popup_create|Shows a popup window
popup_menu|Shows a menu to choose from
popup_notification|Shows a message in a popup window
popup_close|Closes a popup window
pow|Power
printf|Text with values put in
prop_add|Adds a property to a text
prop_type_add|Defines a kind of text property
pumvisible|Whether the popup menu is open
rand|Random number
range|List of numbers
readdir|Files of a folder
readfile|Lines of a file
reduce|Joins all items into one value
reg_executing|Register that runs as a macro
reg_recording|Register that records a macro
reltime|Time for measuring
reltimestr|Measured time as text
remove|Removes an item
rename|Renames a file
repeat|Repeats a text or list
resolve|Real path behind a link
reverse|Turns the order around
round|Rounds
screencol|Column of the cursor on the screen
search|Searches a pattern and moves the cursor
searchcount|Numbers about the last search
searchpair|Searches the other part of a pair
searchpos|Searches a pattern and returns the place
setbufvar|Sets a variable or option of a buffer
setcursorcharpos|Moves the cursor, counted in characters
setenv|Sets an environment variable
setline|Changes a line
setloclist|Sets the location list
setpos|Sets the cursor or a mark
setqflist|Sets the quickfix list
setreg|Sets a register
settabvar|Sets a variable of a tab page
setwinvar|Sets a variable or option of a window
sha256|Checksum of a text
shellescape|Makes a text safe for the shell
shiftwidth|Current width of an indent step
sign_define|Defines a sign
sign_place|Places a sign
slice|Part of a text or list
sort|Sorts a list
split|Splits a text into a list
sqrt|Square root
str2float|Text to decimal number
str2nr|Text to whole number
strcharlen|Number of characters
strcharpart|Part of a text, counted in characters
strchars|Number of characters
strdisplaywidth|Width of a text on the screen
strftime|Time as text
stridx|Place of a text in another text
string|Value as text
strlen|Length of a text in bytes
strpart|Part of a text, counted in bytes
strridx|Last place of a text in another text
strwidth|Width of a text
submatch|Group of the match in \`:s\`
substitute|Replaces text that matches a pattern
synIDattr|Property of a syntax group
synID|Syntax group at a place
system|Runs a program and returns its output
systemlist|Runs a program and returns the lines of its output
tabpagebuflist|Buffers of a tab page
tabpagenr|Number of the tab page
tabpagewinnr|Number of the window in a tab page
taglist|Tags that match a pattern
tempname|Name for a temporary file
term_getline|Line of a terminal window
term_sendkeys|Sends keys to a terminal window
term_start|Runs a program in a terminal window
timer_start|Runs a function after some time
timer_stop|Stops a timer
tolower|Small letters
toupper|Capital letters
tr|Replaces characters by others
trim|Removes spaces at both ends
type|Kind of a value as number
typename|Kind of a value as text
undofile|Name of the undo file
undotree|State of the undo history
uniq|Removes repeated items
values|Values of a dictionary
virtcol|Column on the screen
visualmode|Last kind of selection
wildmenumode|Whether the completion menu of the command line is open
win_execute|Runs a command in a window
win_findbuf|Windows with a buffer
win_getid|ID of a window
win_gotoid|Goes to a window by its ID
winbufnr|Number of the buffer in a window
wincol|Column of the cursor in the window
winheight|Height of a window
winline|Line of the cursor in the window
winnr|Number of a window
winrestview|Restores the view of a window
winsaveview|Saves the view of a window
winwidth|Width of a window
wordcount|Number of words and characters
writefile|Writes lines to a file
prevnonblank|Line number of the first line that is not blank, at or above a line
nextnonblank|Line number of the first line that is not blank, at or below a line
synstack|Syntax groups at a place
searchpairpos|Searches the other part of a pair and gives its line and column
hasmapto|Whether a mapping to these keys exists
mapcheck|Checks if a mapping would clash with others
indexof|Number of the first item for which an expression is true
foldtext|Text that Vim shows for a closed fold
haslocaldir|Whether the window has its own folder
remote_expr|Runs an expression in another Vim
`;

/** Events for `:autocmd`. The text follows "when". */
export const EVENTS = `
BufAdd|a buffer is added to the list
BufDelete|a buffer is removed from the list
BufEnter|you go into a buffer
BufLeave|you leave a buffer
BufHidden|a buffer is no longer shown
BufNew|a new buffer is made
BufNewFile|you open a file that does not exist yet
BufRead|a file has been read
BufReadPost|a file has been read
BufReadPre|a file is about to be read
BufUnload|a buffer is about to leave memory
BufWinEnter|a buffer is shown in a window
BufWinLeave|a buffer leaves its last window
BufWipeout|a buffer is about to be removed fully
BufWrite|a file is about to be saved
BufWritePre|a file is about to be saved
BufWritePost|a file has been saved
BufWriteCmd|a file is to be saved. The command must do it
CmdlineEnter|the command line opens
CmdlineLeave|the command line closes
CmdlineChanged|the command line changes
CmdwinEnter|the command-line window opens
ColorScheme|a color scheme has been loaded
ColorSchemePre|a color scheme is about to load
CompleteDone|a completion has ended
CompleteChanged|the completion menu changes
CursorHold|no key was pressed for \`updatetime\`
CursorHoldI|no key was pressed for \`updatetime\` in Insert mode
CursorMoved|the cursor moved
CursorMovedI|the cursor moved in Insert mode
DiffUpdated|the differences have been updated
DirChanged|the current folder changed
ExitPre|Vim is about to quit
FileChangedShell|another program changed the file
FileChangedShellPost|a file changed by another program was handled
FileReadPost|\`:read\` has read a file
FileType|the type of a file is set
FocusGained|Vim gets the focus
FocusLost|Vim loses the focus
GUIEnter|the graphical window has started
InsertCharPre|a character is typed in Insert mode
InsertEnter|Insert mode starts
InsertLeave|Insert mode ends
InsertLeavePre|Insert mode is about to end
ModeChanged|the mode changes
OptionSet|an option is set
QuickFixCmdPost|a quickfix command such as \`:make\` has ended
QuickFixCmdPre|a quickfix command such as \`:make\` is about to run
QuitPre|a window is about to close with \`:quit\`
SessionLoadPost|a session has been loaded
SourcePost|a script has been read
StdinReadPost|the standard input has been read
StdinReadPre|the standard input is about to be read
SwapExists|a swap file exists for the file
Syntax|the syntax rules are set
TabEnter|you go into a tab page
TabLeave|you leave a tab page
TabNew|a tab page is made
TabClosed|a tab page has been closed
TerminalOpen|a terminal window opens
TermOpen|a terminal opens (Neovim)
TermClose|a terminal ends (Neovim)
TextChanged|the text changed in Normal mode
TextChangedI|the text changed in Insert mode
TextYankPost|text has been copied or deleted
User|\`:doautocmd User\` calls it by name
VimEnter|Vim has started
VimLeave|Vim ends
VimLeavePre|Vim is about to end
VimResized|the size of Vim changed
WinEnter|you go into a window
WinLeave|you leave a window
WinNew|a window is made
WinClosed|a window has been closed
WinScrolled|a window was scrolled or resized
LspAttach|a language server connects to a buffer (Neovim)
LspDetach|a language server leaves a buffer (Neovim)
BufReadCmd|a file is about to be read. The command must read it
FileReadCmd|\`:read\` is about to read a file. The command must read it
SourceCmd|a Vim script is about to be read. The command must read it
FileWritePost|a part of a buffer has been saved
FileAppendPre|text is about to be added to a file
FileAppendPost|text has been added to a file
SpellFileMissing|a spell file cannot be found
TermResponseAll|the terminal has answered a request
`;
