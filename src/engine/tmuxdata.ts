/** Names of tmux 3.8a with their types and defaults. The texts are written for CMDUS. Facts: manual and source of tmux. In all tables, ~~ stands for a backquote. */

/** name | type | scope | choices or limits | default | unit | first version, if newer than 3.0 | text.
 * Types: F on/off, N number, S text, C choice, O color, T style, K key, M command; A = list. Scopes: s server, e session, w window, p pane. */
export const OPTIONS = String.raw`
backspace|K|s||||3.1c|Key that tmux sends for Backspace.
buffer-limit|N|s|1-|50|||Number of automatic paste buffers. After that, the oldest one is deleted.
clear-on-attach|F|s||on||3.8a|Clears the terminal on attaching. If it is off, older text above tmux stays reachable by scrolling.
command-alias|SA|s|||||Short names of your own for commands, as ~~name=command~~.
codepoint-widths|SA|s||||3.6a|Widths for single Unicode characters.
copy-command|S|s||||3.2a|Program that gets the copied text, for example ~~pbcopy~~, if ~~copy-pipe~~ has no program of its own.
cursor-colour|O|wp||||3.3a|Color of the cursor.
cursor-style|C|wp|default blinking-block block blinking-underline underline blinking-bar bar|||3.3a|Shape of the cursor.
default-client-command|M|s||new-session||3.6a|Command that ~~tmux~~ alone runs.
default-terminal|S|s|||||Value of ~~TERM~~ in new panes. It must be ~~screen~~, ~~tmux~~ or one that starts with these, such as ~~tmux-256color~~.
editor|S|s||||3.2a|Editor that tmux starts to edit files.
escape-time|N|s|0-|10|ms||How long tmux waits after Escape to see if it belongs to a longer key. A small number makes Escape fast in Vim.
exit-empty|F|s||on|||The server ends when there are no more sessions.
exit-unattached|F|s||off|||The server ends when no terminal is attached.
extended-keys|C|s|off on always|off||3.2a|Asks the terminal for more exact keys, such as Ctrl+Shift+A.
extended-keys-format|C|s|csi-u xterm|xterm||3.5a|How tmux sends such keys to programs.
focus-events|F|s||off|||Tells programs when their pane gets or loses the focus.
get-clipboard|C|s|off buffer request both|buffer||3.7c|What a program gets when it asks for the clipboard.
history-file|S|s|||||File in which the prompt keeps its history.
input-buffer-size|N|s|-|||3.6a|Bytes that tmux takes in one sequence before it drops it.
menu-style|T|w||||3.4|Style of menus.
menu-selected-style|T|w||bg=themeyellow,fg=themeblack||3.4|Style of the selected entry of a menu.
menu-border-style|T|w||||3.4|Style of the border of menus.
menu-border-lines|C|w|single double heavy simple rounded padded none|single||3.4|Lines of the border of menus.
message-limit|N|s|0-|1000|||Number of messages in the log of the server.
prefix-timeout|N|s|0-|0|ms|3.5a|How long tmux waits for a key after the prefix. 0 is without limit.
prompt-history-limit|N|s|0-|100||3.3a|Number of entries in the history of each prompt.
set-clipboard|C|s|off external on|external|||Puts copied text into the clipboard of the terminal. With ~~on~~, programs in panes may do so too.
terminal-overrides|SA|s|||||Changes what tmux knows about a terminal, as ~~terminal:capability~~.
terminal-features|SA|s||||3.2a|Features of a terminal, as ~~terminal:feature~~, for example ~~xterm-256color:RGB~~ for true color.
theme|C|s|detect terminal light dark|detect||3.8a|Dark or light colors, or those of the terminal.
dark-theme-black|O|s||||3.8a|Color that the name ~~themeblack~~ stands for in the dark theme.
dark-theme-white|O|s||||3.8a|Color that the name ~~themewhite~~ stands for in the dark theme.
dark-theme-light-grey|O|s||||3.8a|Color that the name ~~themelightgrey~~ stands for in the dark theme.
dark-theme-dark-grey|O|s||||3.8a|Color that the name ~~themedarkgrey~~ stands for in the dark theme.
dark-theme-green|O|s||||3.8a|Color that the name ~~themegreen~~ stands for in the dark theme.
dark-theme-yellow|O|s||||3.8a|Color that the name ~~themeyellow~~ stands for in the dark theme.
dark-theme-red|O|s||||3.8a|Color that the name ~~themered~~ stands for in the dark theme.
dark-theme-blue|O|s||||3.8a|Color that the name ~~themeblue~~ stands for in the dark theme.
dark-theme-cyan|O|s||||3.8a|Color that the name ~~themecyan~~ stands for in the dark theme.
dark-theme-magenta|O|s||||3.8a|Color that the name ~~thememagenta~~ stands for in the dark theme.
light-theme-black|O|s||||3.8a|Color that the name ~~themeblack~~ stands for in the light theme.
light-theme-white|O|s||||3.8a|Color that the name ~~themewhite~~ stands for in the light theme.
light-theme-light-grey|O|s||||3.8a|Color that the name ~~themelightgrey~~ stands for in the light theme.
light-theme-dark-grey|O|s||||3.8a|Color that the name ~~themedarkgrey~~ stands for in the light theme.
light-theme-green|O|s||||3.8a|Color that the name ~~themegreen~~ stands for in the light theme.
light-theme-yellow|O|s||||3.8a|Color that the name ~~themeyellow~~ stands for in the light theme.
light-theme-red|O|s||||3.8a|Color that the name ~~themered~~ stands for in the light theme.
light-theme-blue|O|s||||3.8a|Color that the name ~~themeblue~~ stands for in the light theme.
light-theme-cyan|O|s||||3.8a|Color that the name ~~themecyan~~ stands for in the light theme.
light-theme-magenta|O|s||||3.8a|Color that the name ~~thememagenta~~ stands for in the light theme.
user-keys|SA|s|||||Sequences that become the keys ~~User0~~, ~~User1~~ and so on.
variation-selector-always-wide|F|s||on||3.6a|Counts characters with the emoji sign VS16 as two columns wide.
activity-action|C|e|none any current other|other|||In which windows an activity shows an alert.
assume-paste-time|N|e|0-|1|ms||Keys that arrive faster than this count as pasted text and not as key bindings.
base-index|N|e|0-|0|||Number of the first window.
bell-action|C|e|none any current other|any|||In which windows a bell shows an alert.
default-command|S|e|||||Program in new panes. If it is empty, a login shell starts.
default-shell|S|e|||||Full path of the shell for new panes.
default-size|S|e||80x24|||Size of a session that no terminal shows, as ~~WIDTHxHEIGHT~~.
destroy-unattached|C|e|off on keep-last keep-group|off|||Closes a session when no terminal is attached to it any more.
detach-on-destroy|C|e|off on no-detached previous next|on|||What happens when the session you are in is closed: detach, or go to another session.
display-time|N|e|0-|750|ms||How long messages are shown. 0 waits for a key.
focus-follows-mouse|F|e||off||3.7c|Moving the mouse into a pane selects it.
history-limit|N|e|0-|2000|lines||Lines that each pane keeps for scrolling back. It counts only for new panes.
initial-repeat-time|N|e|0-2000000|0|ms|3.6a|Time for the first repeat of a key bound with ~~-r~~. 0 uses ~~repeat-time~~.
key-table|S|e||root|||Key table in which tmux looks first.
lock-after-time|N|e|0-|0|s||Locks the session after this time without a key. 0 never locks.
lock-command|S|e|||||Program that locks a terminal.
message-command-style|T|e|||||Style of the prompt in the command mode of vi keys.
message-format|S|e||||3.7c|Content of the line for messages and prompts.
message-line|C|e|0 1 2 3 4|0||3.4|Line of the status line that shows messages.
message-style|T|e|||||Style of messages and prompts.
mouse|F|e|||||Lets you select, resize and scroll panes with the mouse.
prefix|K|e||C-b|||Key that you press before the keys of tmux.
prefix2|K|e||None|||Second key with the same use as ~~prefix~~.
renumber-windows|F|e||off|||Closes the gap in the numbers when a window is closed.
repeat-time|N|e|0-2000000|500|ms||How long a key bound with ~~-r~~ works again without the prefix.
set-titles|F|e||off|||Sets the title of the terminal window.
set-titles-string|S|e|||||Text of that title.
silence-action|C|e|none any current other|other|||In which windows a silence shows an alert.
status|C|e|off on 2 3 4 5|on|||Shows the status line, or its number of lines.
status-bg|O|e||default|||Background color of the status line. Old: use ~~status-style~~.
status-fg|O|e||default|||Text color of the status line. Old: use ~~status-style~~.
status-format|SA|e|||||Whole content of each line of the status line.
status-interval|N|e|0-|15|s||How often the status line is drawn again.
status-justify|C|e|left centre right absolute-centre|left|||Where the window list stands in the status line.
status-keys|C|e|emacs vi||||Keys at the prompt of tmux.
status-left|S|e||[#{session_name}] |||Left part of the status line.
status-left-length|N|e|0-32767|10|||Greatest width of the left part.
status-left-style|T|e||default|||Style of the left part.
status-position|C|e|top bottom|bottom|||Status line at the top or bottom.
status-right|S|e|||||Right part of the status line.
status-right-length|N|e|0-32767|40|||Greatest width of the right part.
status-right-style|T|e||default|||Style of the right part.
status-style|T|e||bg=themegreen,fg=themeblack|||Style of the status line.
pane-status-current-style|T|w||underscore||3.6a|Style of the current pane in the status line.
pane-status-style|T|w||default||3.6a|Style of the other panes in the status line.
prompt-cursor-colour|O|e||||3.6a|Color of the cursor at the prompt.
prompt-command-cursor-colour|O|e||||3.8a|Color of the cursor at the prompt in the command mode of vi keys.
prompt-cursor-style|C|e|default blinking-block block blinking-underline underline blinking-bar bar|default||3.6a|Shape of the cursor at the prompt.
prompt-command-cursor-style|C|e|default blinking-block block blinking-underline underline blinking-bar bar|default||3.7c|Shape of the cursor at the prompt in the command mode of vi keys.
session-status-current-style|T|w||underscore||3.6a|Style of the current session in the status line.
session-status-style|T|w||default||3.6a|Style of the other sessions in the status line.
update-environment|SA|e|||||Environment variables that are taken anew from the terminal at each attach.
visual-activity|C|e|off on both|off|||Shows a message for an activity instead of a bell.
visual-bell|C|e|off on both|off|||Shows a message for a bell instead of a sound.
visual-silence|C|e|off on both|off|||Shows a message for a silence instead of a bell.
word-separators|S|e|||||Characters that separate words in copy mode.
aggressive-resize|F|w||off|||A window is made smaller only by terminals that show it now.
allow-passthrough|C|wp|off on all|off||3.3a|Programs may send sequences past tmux to the terminal, for example for images.
allow-rename|F|wp||off|||Programs may rename the window.
allow-set-title|F|wp||on||3.5a|Programs may set the title of the pane.
alternate-screen|F|wp||on|||Full-screen programs give back the old screen when they end.
automatic-rename|F|w||on|||Names windows after the running program. A name of your own turns it off for that window.
automatic-rename-format|S|w|||||Text of these names.
clock-mode-colour|O|w||themeblue|||Color of the clock.
clock-mode-style|C|w|12 24 12-with-seconds 24-with-seconds|24|||Clock with 12 or 24 hours.
display-panes-active-colour|O|w||themered|||Color of the number of the active pane.
display-panes-border-style|T|w||||3.8a|Style of the borders while pane numbers are shown.
display-panes-colour|O|w||themeblue|||Color of the numbers of the other panes.
display-panes-format|S|w||||3.8a|Text next to the pane numbers.
display-panes-time|N|w|1-|1000|ms||How long pane numbers are shown.
copy-mode-match-style|T|w||bg=themecyan,fg=themeblack||3.2a|Style of matches of a search.
copy-mode-current-match-style|T|w||bg=thememagenta,fg=themeblack||3.2a|Style of the current match.
copy-mode-mark-style|T|w||bg=themeyellow,fg=themeblack||3.2a|Style of the marked line.
copy-mode-position-format|S|wp||||3.6a|Text of the position in the corner of copy mode.
copy-mode-position-style|T|w||#{E:mode-style}||3.6a|Style of this position.
copy-mode-selection-style|T|w||#{E:mode-style}||3.6a|Style of the selection.
copy-mode-current-line-number-style|T|w||fg=themeyellow||3.7c|Style of the number of the current line.
copy-mode-current-line-style|T|w||default||3.8a|Style of the current line.
copy-mode-line-number-style|T|w||fg=themelightgrey,dim||3.7c|Style of line numbers.
copy-mode-line-numbers|C|w|off default absolute relative hybrid|off||3.7c|Line numbers in copy mode.
fill-character|S|w||||3.3a|Character for places outside of all panes.
main-pane-height|S|w||24|||Height of the large pane in the ~~main-horizontal~~ layouts.
main-pane-width|S|w||80|||Width of the large pane in the ~~main-vertical~~ layouts.
mode-keys|C|w|emacs vi||||Keys in copy mode. The default is ~~vi~~ if ~~VISUAL~~ or ~~EDITOR~~ contains ~~vi~~.
mode-style|T|w|||||Style of the marks in copy mode and lists.
monitor-activity|F|w||off|||Marks windows with new output in the status line.
monitor-bell|F|w||on|||Marks windows with a bell in the status line.
monitor-silence|N|w|0-|0|||Marks windows without output for this number of seconds. 0 is off.
other-pane-height|S|w||0|||Height of the small panes in the ~~main-horizontal~~ layouts. 0 uses the rest.
other-pane-width|S|w||0|||Width of the small panes in the ~~main-vertical~~ layouts. 0 uses the rest.
pane-active-border-style|T|wp|||||Style of the border of the active pane.
pane-base-index|N|w|0-65535|0|||Number of the first pane.
pane-border-format|S|wp|||||Text in the borders of panes.
pane-border-indicators|C|w|off colour arrows both|colour||3.3a|How the border shows the active pane.
pane-border-lines|C|wp|single double heavy simple number spaces none|single||3.2a|Lines of the borders between panes.
pane-border-status|C|wp|off top bottom top-floating bottom-floating|off|||Shows a line of text at the border of each pane.
pane-border-style|T|wp||fg=themelightgrey|||Style of the borders of panes.
pane-colours|OA|wp||||3.3a|Color palette of the pane, as ~~pane-colours[1] red~~.
pane-scrollbars|C|w|off modal on auto-hide|off||3.6a|Shows scrollbars next to panes.
pane-scrollbars-timeout|N|w|0-|500|ms|3.8a|Time after which scrollbars disappear.
pane-scrollbars-style|T|wp||||3.6a|Style of the scrollbars.
pane-scrollbars-position|C|w|right left|right||3.6a|Side of the scrollbars.
popup-style|T|w||||3.3a|Style of popups.
popup-border-style|T|w||||3.3a|Style of the border of popups.
popup-border-lines|C|w|single double heavy simple rounded padded none|single||3.3a|Lines of the border of popups.
remain-on-exit|C|wp|off on failed key failed-key|off|||Keeps the pane after its program ends.
remain-on-exit-format|S|wp||||3.3a|Text in such a pane.
scroll-on-clear|F|wp||on||3.3a|Clearing the screen first moves its text into the history.
switch-mode-match-style|T|wp||bg=cyan fg=black||3.8a|Style of the matching letters in the search for windows.
synchronize-panes|F|wp||off|||Types into all panes of the window at once.
tiled-layout-max-columns|N|w|0-65535|0||3.6a|Greatest number of columns in the ~~tiled~~ layout. 0 is without limit.
tree-mode-border-style|T|w||||3.8a|Style of borders in the tree of sessions.
tree-mode-preview-format|S|wp||||3.7c|Text at the preview in the tree of sessions.
tree-mode-preview-style|T|w||||3.7c|Style of this text.
tree-mode-selection-style|T|w||#{E:mode-style}||3.8a|Style of the selected line in the tree of sessions.
window-active-style|T|wp||default|||Style of the active pane.
window-pane-current-status-format|S|w||||3.7c|Text of the current pane in the status line.
window-pane-status-format|S|w||||3.7c|Text of the other panes in the status line.
window-size|C|w|largest smallest manual latest|latest|||Which terminal gives the size, if several show the window.
window-style|T|wp||default|||Style of panes that are not active.
window-status-activity-style|T|w||reverse|||Style of windows with an activity in the status line.
window-status-bell-style|T|w||reverse|||Style of windows with a bell in the status line.
window-status-current-format|S|w|||||Text of the current window in the status line.
window-status-current-style|T|w||underscore|||Style of the current window in the status line.
window-status-format|S|w|||||Text of the other windows in the status line.
window-status-last-style|T|w||default|||Style of the last window in the status line.
window-status-separator|S|w|| |||Text between windows in the status line.
window-status-style|T|w||default|||Style of the other windows in the status line.
wrap-search|F|w||on|||A search goes on at the other end.
xterm-keys|F|w||on|||Has no effect any more.
`;

/** name | first version, if newer than 3.0 | when it runs. */
export const HOOKS = String.raw`
alert-activity||a window has new output, if ~~monitor-activity~~ is on
alert-bell||a window has a bell
alert-silence||a window had no output for some time, if ~~monitor-silence~~ is set
client-active|3.3a|a terminal becomes the last used one of its session
client-attached||a terminal is attached
client-closed|3.8a|a client ends
client-created|3.8a|a client is created
client-detached||a terminal is detached
client-focus-in|3.3a|a terminal gets the focus
client-focus-out|3.3a|a terminal loses the focus
client-resized||a terminal changes its size
client-session-changed||a terminal shows another session
client-light-theme|3.6a|a terminal changes to light colors
client-dark-theme|3.6a|a terminal changes to dark colors
command-error|3.5a|a command of tmux fails
marked-pane-changed|3.8a|the mark of a pane is set or removed
pane-activity|3.8a|a pane has new output
pane-bell|3.8a|a pane has a bell
pane-command-finished|3.8a|a command in a shell ends, if the shell reports it
pane-command-started|3.8a|a command in a shell starts, if the shell reports it
pane-created|3.8a|a pane is created or started again
pane-died||the program of a pane ends and ~~remain-on-exit~~ keeps the pane
pane-exited||the program of a pane ends
pane-focus-in||a pane gets the focus, if ~~focus-events~~ is on
pane-focus-out||a pane loses the focus, if ~~focus-events~~ is on
pane-mode-changed||a pane enters or leaves a mode such as copy mode
pane-mode-entered|3.8a|a pane enters a mode such as copy mode
pane-mode-exited|3.8a|a pane leaves a mode such as copy mode
pane-moved|3.8a|a pane goes to another window
pane-prompt-closed|3.8a|a prompt in a pane is closed
pane-prompt-opened|3.8a|a prompt in a pane is opened
pane-resized|3.8a|a pane changes its size
pane-set-clipboard||a program sets the clipboard of the terminal
pane-shell-prompt|3.8a|a shell shows its prompt, if the shell reports it
pane-title-changed|3.2a|a pane gets another title
session-added-to-group|3.8a|a session is put into a group
session-closed||a session is closed
session-created||a session is created
session-removed-from-group|3.8a|a session is taken out of a group
session-renamed||a session gets another name
session-window-changed||another window becomes active in a session
window-closed|3.8a|a window is closed
window-created|3.8a|a window is created
window-layout-changed||the panes of a window are arranged anew
window-linked||a window is linked to a session
window-pane-changed||another pane becomes active in a window
window-renamed||a window gets another name
window-resized|3.3a|a window changes its size
window-unlinked||a window is removed from a session
window-unzoomed|3.8a|a window is not zoomed any more
window-zoomed|3.8a|a window is zoomed
`;

/** Commands with a hook `after-…`. */
export const AFTER = 'bind-key capture-pane copy-mode display-message display-panes kill-pane list-buffers list-clients list-keys list-panes list-sessions list-windows load-buffer lock-server new-session new-window paste-buffer pipe-pane refresh-client rename-session rename-window resize-pane resize-window save-buffer select-layout select-pane select-window send-keys set-buffer set-environment set-hook set-option show-environment show-messages show-options split-window swap-window unbind-key';

/** name | first version, if newer than 3.0 | text. A question mark: 1 if this is true. */
export const VARIABLES = String.raw`
active_window_index|3.2a|Number of the active window.
alternate_on||?a full-screen program uses the pane
alternate_saved_x||Saved column of the cursor of the normal screen.
alternate_saved_y||Saved line of the cursor of the normal screen.
bracket_paste_flag|3.7c|?the program wants to know what is pasted text
buffer_created||Time when the buffer was made.
buffer_full|3.6a|Whole text of the buffer.
buffer_name||Name of the buffer.
buffer_sample||Start of the text of the buffer.
buffer_size||Size of the buffer in bytes.
client_activity||Time of the last use of the terminal.
client_cell_height|3.1c|Height of a character in pixels.
client_cell_width|3.1c|Width of a character in pixels.
client_colours|3.8a|Number of colors of the terminal.
client_control_mode||?the client is in control mode
client_created||Time when the client started.
client_discarded||Bytes that were dropped because the client was too slow.
client_flags|3.2a|Flags of the client.
client_height||Height of the terminal.
client_key_table||Key table that is in use now.
client_last_session||Last session of the client.
client_name||Name of the client.
client_pid||Process number of the client.
client_prefix||?the prefix was pressed
client_readonly||?the client may only watch
client_session||Session that the client shows.
client_termfeatures|3.2a|Known features of the terminal.
client_termname||Value of ~~TERM~~ of the terminal.
client_termtype|3.2a|Type of the terminal, if it reports one.
client_theme|3.6a|Dark or light theme of the terminal.
client_tty||Terminal device of the client.
client_uid|3.3a|User number of the client.
client_user|3.3a|User of the client.
client_utf8||?the terminal can show UTF-8
client_width||Width of the terminal.
client_written||Bytes sent to the client.
command||Name of the running command of tmux.
command_list_alias||Short name, in a list of commands.
command_list_name||Name, in a list of commands.
command_list_usage||Options, in a list of commands.
config_files|3.2a|Configuration files that were read.
copy_cursor_hyperlink||Link under the cursor of copy mode.
copy_cursor_line||Line with the cursor of copy mode.
copy_cursor_word||Word under the cursor of copy mode.
copy_cursor_x||Column of the cursor of copy mode.
copy_cursor_y||Line number of the cursor of copy mode.
copy_line_numbers||?copy mode shows line numbers
copy_position||Position in copy mode.
copy_position_limit||Greatest position in copy mode.
current_file||Configuration file that is read now.
cursor_blinking|3.6a|?the cursor blinks
cursor_character||Character under the cursor.
cursor_colour|3.6a|Color of the cursor.
cursor_flag||?the cursor is visible
cursor_shape|3.6a|Shape of the cursor.
cursor_very_visible|3.6a|?the cursor is in its very visible mode
cursor_x||Column of the cursor.
cursor_y||Line of the cursor.
history_added|3.8a|Lines that went into the history.
history_bytes||Size of the history in bytes.
history_collected|3.8a|Oldest lines that were dropped at the limit.
history_generation|3.8a|Counts how often the history was cleared or wrapped anew.
history_limit||Greatest number of lines in the history.
history_size||Lines in the history.
hook||Name of the running hook.
hook_client||Client of the hook.
hook_fire_count||How often the hook ran.
hook_fire_time||Time of the last run of the hook.
hook_last||Old value of a watched format.
hook_monitor_format||Format that a hook watches.
hook_monitor_target||Target that a hook watches.
hook_pane||ID of the pane of the hook.
hook_session||ID of the session of the hook.
hook_session_name||Name of the session of the hook.
hook_value||New value of a watched format.
hook_window||ID of the window of the hook.
hook_window_index||Number of the window of the hook.
hook_window_name||Name of the window of the hook.
host||Name of this computer.
host_short||Name of this computer, without the domain.
insert_flag||?the pane is in insert mode
key_command||Command of the key, in a list of keys.
key_has_repeat||?the list has a key that repeats
key_note||Note of the key.
key_prefix||Prefix of the keys.
key_repeat||?the key repeats
key_string||Name of the key.
key_string_width||Greatest width of the names of keys.
key_table||Key table of the key.
key_table_width||Greatest width of the names of key tables.
keypad_cursor_flag||?the cursor keys are in application mode
keypad_flag||?the number pad is in application mode
last_window_index|3.2a|Highest number of a window.
line||Number of the line in the list.
loop_index||Number of the entry in a loop.
loop_last_flag||?this is the last entry of a loop
mouse_all_flag||?the program gets all moves of the mouse
mouse_any_flag||?the program uses the mouse
mouse_button_flag||?the program gets moves with a pressed button
mouse_hyperlink|3.4|Link under the mouse.
mouse_line||Line under the mouse.
mouse_sgr_flag||?the program uses the SGR form of mouse events
mouse_standard_flag||?the program gets clicks
mouse_status_line|3.4|Line of the status line with the mouse event.
mouse_status_range|3.4|Part of the status line with the mouse event.
mouse_utf8_flag||?the program uses the UTF-8 form of mouse events
mouse_word||Word under the mouse.
mouse_x||Column of the mouse.
mouse_y||Line of the mouse.
next_session_id|3.3a|ID that the next new session gets.
next_window_active||?the next window in the loop is the active one
next_window_index||Number of the next window in the loop.
option_array_key||Key of an entry in a list setting.
option_has_array_key||?the setting has such a key
option_has_value||?the setting has a value
option_is_array||?the setting is a list
option_is_hook||?the setting is a hook
option_is_parent||?the setting is inherited
option_is_string||?the setting is a text
option_is_user||?the setting is one of your own
option_name||Name of the setting.
option_value||Value of the setting.
option_value_only||?only values are shown
origin_flag||?the origin mode of the pane is on
pane_active||?this is the active pane
pane_at_bottom||?the pane is at the bottom of the window
pane_at_left||?the pane is at the left of the window
pane_at_right||?the pane is at the right of the window
pane_at_top||?the pane is at the top of the window
pane_bg|3.2a|Background color of the pane.
pane_bottom||Lowest line of the pane.
pane_command_duration|3.8a|Seconds that the last command in the shell took, if the shell reports it.
pane_command_end_time|3.8a|Time when that command ended.
pane_command_running|3.8a|?a command runs in the shell, if the shell reports it
pane_command_start_time|3.8a|Time when that command started.
pane_command_status|3.8a|Exit status of that command.
pane_current_command||Program that runs in the pane.
pane_current_path||Current folder of the pane.
pane_dead||?the program of the pane has ended
pane_dead_signal|3.3a|Signal that ended it.
pane_dead_status||Exit status of the ended program.
pane_dead_time|3.3a|Time when it ended.
pane_fg|3.2a|Text color of the pane.
pane_flags|3.7c|Flags of the pane.
pane_floating_flag|3.7c|?the pane is floating
pane_format||?the format is used for a pane
pane_height||Height of the pane.
pane_id||ID of the pane, such as ~~%3~~. It never changes.
pane_in_mode||Number of open modes, such as copy mode.
pane_index||Number of the pane.
pane_input_off||?typing in the pane is turned off
pane_key_mode|3.5a|How the pane reports extended keys.
pane_last|3.2a|?this is the last pane
pane_last_output_time|3.8a|Time of the last output.
pane_last_prompt_time|3.8a|Time of the last prompt, if the shell reports it.
pane_left||Leftmost column of the pane.
pane_marked||?this pane is marked
pane_marked_set||?any pane is marked
pane_modal_flag|3.8a|?the pane is modal
pane_mode||Name of the open mode, such as ~~copy-mode~~.
pane_output_generation|3.8a|Counts the output of the pane.
pane_path|3.1c|Folder that the program itself reports.
pane_pb_progress|3.7c|Progress in percent that the program reports.
pane_pb_state|3.7c|State of the progress bar that the program reports.
pane_pid||Process number of the first program in the pane.
pane_pipe||?the output of the pane goes to a program
pane_pipe_pid|3.7c|Process number of that program.
pane_private_modes|3.8a|Terminal modes that are on in the pane.
pane_right||Rightmost column of the pane.
pane_search_string||Last search in copy mode.
pane_start_command||Command with which the pane started.
pane_start_command_list|3.8a|The same command with quotes.
pane_start_path|3.3a|Folder in which the pane started.
pane_synchronized||?typing goes to all panes
pane_tabs||Places of the tab stops.
pane_title||Title of the pane. Programs can set it.
pane_top||Top line of the pane.
pane_tty||Terminal device of the pane.
pane_unseen_changes|3.4|?there is new output behind copy mode
pane_unzoomed_height|3.8a|Height of the pane without zoom.
pane_unzoomed_width|3.8a|Width of the pane without zoom.
pane_width||Width of the pane.
pane_x|3.7c|Column of the pane in the window.
pane_y|3.7c|Line of the pane in the window.
pane_z|3.7c|Layer of the pane.
pane_zoomed_flag|3.7c|?the pane is zoomed
pid||Process number of the server.
prev_window_active||?the window before in the loop is the active one
prev_window_index||Number of the window before in the loop.
rectangle_toggle||?the selection is a rectangle
refresh_active||?copy mode takes over new output
scroll_position||Lines from the end of the history, in copy mode.
scroll_region_lower||Last line of the scroll region.
scroll_region_upper||First line of the scroll region.
search_count||Number of matches.
search_count_partial||?this number is not complete
search_match||Text of the match.
search_present||?there is a search in copy mode
selection_active||?the selection moves with the cursor
selection_end_x||Last column of the selection.
selection_end_y||Last line of the selection.
selection_mode||Unit of the selection.
selection_present||?there is a selection
selection_start_x||First column of the selection.
selection_start_y||First line of the selection.
session_active|3.6a|?the session is the active one
session_activity||Time of the last activity in the session.
session_activity_flag|3.6a|?a window of the session has an activity
session_alerts||Numbers of windows with an alert.
session_attached||Number of terminals that show the session.
session_attached_list|3.1c|Terminals that show the session.
session_bell_flag|3.6a|?a window of the session has a bell
session_created||Time when the session was made.
session_format||?the format is used for a session
session_group||Name of the group of the session.
session_group_attached|3.1c|Number of terminals that show the group.
session_group_attached_list|3.1c|Terminals that show the group.
session_group_list||Sessions in the group.
session_group_many_attached|3.1c|?several terminals show the group
session_group_size||Number of sessions in the group.
session_grouped||?the session is in a group
session_id||ID of the session, such as ~~$1~~. It never changes.
session_last_attached||Time when the session was last attached.
session_many_attached||?several terminals show the session
session_marked|3.2a|?the marked pane is in this session
session_name||Name of the session.
session_path|3.2a|Folder of the session for new windows.
session_silence_flag|3.6a|?a window of the session has a silence alert
session_stack||Numbers of windows, the last used first.
session_windows||Number of windows in the session.
sixel_support|3.6a|?tmux was built with images (SIXEL)
socket_path||Path of the socket of the server.
start_time||Time when the server started.
synchronized_output_flag|3.7c|?the program holds back drawing until it is ready
tree_mode_format|3.2a|?the format is used in the tree of sessions
top_line_time||Time of the top line, in copy mode.
uid|3.3a|User number of the server.
user|3.3a|User of the server.
version||Version of tmux.
window_active||?this is the active window
window_active_clients|3.1c|Number of terminals that show this window.
window_active_clients_list|3.1c|Terminals that show this window.
window_active_sessions|3.1c|Number of sessions in which the window is active.
window_active_sessions_list|3.1c|Sessions in which the window is active.
window_activity||Time of the last activity in the window.
window_activity_flag||?the window has an activity
window_bell_flag||?the window has a bell
window_bigger||?the window is larger than the terminal
window_cell_height|3.1c|Height of a character in pixels.
window_cell_width|3.1c|Width of a character in pixels.
window_end_flag||?the window has the highest number
window_flags||Signs of the window: ~~*~~ current, ~~-~~ last, ~~#~~ activity, ~~!~~ bell, ~~~~~ silence, ~~M~~ marked pane, ~~Z~~ zoomed.
window_format||?the format is used for a window
window_height||Height of the window.
window_id||ID of the window, such as ~~@2~~. It never changes.
window_index||Number of the window.
window_last_flag||?this is the last window
window_layout||Text that describes the layout.
window_linked||?the window is in several sessions
window_linked_sessions|3.1c|Number of sessions with this window.
window_linked_sessions_list|3.1c|Sessions with this window.
window_manual_height|3.8a|Height that was set by hand.
window_manual_width|3.8a|Width that was set by hand.
window_marked_flag|3.1c|?the marked pane is in this window
window_modal_pane|3.8a|Modal pane of the window.
window_name||Name of the window.
window_offset_x||First visible column, if the window is larger than the terminal.
window_offset_y||First visible line, if the window is larger than the terminal.
window_panes||Number of panes in the window.
window_raw_flags|3.2a|Like ~~window_flags~~, with ~~#~~ as it is.
window_silence_flag||?the window has a silence alert
window_stack_index||Place of the window in the order of last use.
window_start_flag||?the window has the lowest number
window_visible_layout||Layout as it is now, also with a zoomed pane.
window_width||Width of the window.
window_zoomed_flag||?a pane of the window is zoomed
wrap_flag||?long lines wrap in the pane
`;

/** Commands of copy mode: name | endings (c: -and-cancel, n: -no-clear) | first version, if newer | text. */
export const COPY = String.raw`
append-selection|||Adds the selection to the newest buffer.
append-selection-and-cancel|||Adds the selection to the newest buffer and leaves copy mode.
back-to-indentation|||Goes to the first character of the line that is not a space.
begin-selection|||Starts the selection.
bottom-line|||Goes to the last visible line.
cancel|||Leaves copy mode.
clear-selection|||Removes the selection.
copy-end-of-line|c||Copies up to the end of the line.
copy-line|c||Copies the whole line.
copy-pipe-end-of-line|c||Copies up to the end of the line, also into a program.
copy-pipe-line|c||Copies the whole line, also into a program.
copy-pipe|c n||Copies the selection, also into a program.
copy-selection|c n||Copies the selection into a paste buffer.
cursor-centre-horizontal||3.6a|Goes to the middle column.
cursor-centre-vertical||3.6a|Goes to the middle line.
cursor-down|c||Goes one line down.
cursor-left|||Goes one character left.
cursor-right|||Goes one character right.
cursor-up|||Goes one line up.
end-of-line|||Goes to the end of the line.
goto-line|||Goes to this line.
halfpage-down|c||Scrolls half a page down.
halfpage-up|||Scrolls half a page up.
history-bottom|||Goes to the end of the history.
history-top|||Goes to the start of the history.
jump-again|||Repeats the last jump to a character.
jump-backward|||Jumps back to this character.
jump-forward|||Jumps forward to this character.
jump-reverse|||Repeats the last jump in the other direction.
jump-to-backward|||Jumps back, just after this character.
jump-to-forward|||Jumps forward, just before this character.
jump-to-mark|||Jumps to the mark.
line-numbers-off||3.8a|Hides line numbers.
line-numbers-on||3.8a|Shows line numbers.
line-numbers-toggle||3.8a|Shows or hides line numbers.
middle-line|||Goes to the middle visible line.
next-matching-bracket|||Goes to the next bracket that belongs to this one.
next-paragraph|||Goes to the next paragraph.
next-prompt||3.4|Goes to the next prompt of the shell, if the shell reports it.
next-space|||Goes to the next word. Only spaces separate words.
next-space-end|||Goes to the end of the next word. Only spaces separate words.
next-word|||Goes to the next word.
next-word-end|||Goes to the end of the next word.
other-end|||Goes to the other end of the selection.
page-down|c||Scrolls one page down.
page-up|||Scrolls one page up.
pipe|c n||Gives the selection to a program, without a paste buffer.
previous-matching-bracket|||Goes to the bracket before that belongs to this one.
previous-paragraph|||Goes to the paragraph before.
previous-prompt||3.4|Goes to the prompt of the shell before, if the shell reports it.
previous-space|||Goes to the word before. Only spaces separate words.
previous-word|||Goes to the word before.
recentre-top-bottom||3.7c|Puts the line of the cursor in the middle, at the top or at the bottom, in turn.
rectangle-off|||Selects whole lines of text again.
rectangle-on|||Selects a rectangle.
rectangle-toggle|||Changes between a rectangle and normal text.
refresh-now||3.8a|Takes over new output of the pane now.
refresh-off||3.8a|Stops taking over new output.
refresh-on||3.8a|Goes on taking over new output.
refresh-toggle||3.8a|Turns taking over new output on or off.
scroll-bottom||3.4|Scrolls so that the line of the cursor is at the bottom.
scroll-down|c||Scrolls one line down.
scroll-exit-off||3.7c|Stays in copy mode at the end of the history.
scroll-exit-on||3.7c|Leaves copy mode at the end of the history.
scroll-exit-toggle||3.7c|Changes whether scrolling to the end leaves copy mode.
scroll-middle||3.4|Scrolls so that the line of the cursor is in the middle.
scroll-to-mouse||3.7c|Scrolls to the place of the mouse on the scrollbar.
scroll-top||3.4|Scrolls so that the line of the cursor is at the top.
scroll-up|||Scrolls one line up.
search-again|||Repeats the last search.
search-backward|||Searches back for a regular expression.
search-backward-incremental|||Searches back while you type.
search-backward-text|||Searches back for plain text.
search-forward|||Searches forward for a regular expression.
search-forward-incremental|||Searches forward while you type.
search-forward-text|||Searches forward for plain text.
search-reverse|||Repeats the last search in the other direction.
select-line|||Selects the line.
select-word|||Selects the word.
selection-mode||3.6a|Selects by ~~char~~, ~~word~~ or ~~line~~.
set-mark|||Sets the mark on this line.
start-of-line|||Goes to the start of the line.
stop-selection|||Keeps the selection while the cursor moves on.
toggle-position|||Shows or hides the position in the corner.
top-line|||Goes to the first visible line.
`;

/** Default keys: table (p prefix, n without prefix, c copy mode, v copy mode with vi keys; + repeats), key, command. */
export const KEYS = String.raw`
p C-b send-prefix
p C-o rotate-window
p C-z suspend-client
p Space next-layout
p ! break-pane
p " split-window
p # list-buffers
p $ command-prompt -I'#S' { rename-session -- '%%' }
p % split-window -h
p & confirm-before -p"kill-window #W? (y/n)" kill-window
p ' command-prompt -pindex { select-window -t ':%%' }
p * new-pane
p @ if -F '#{pane_floating_flag}' { join-pane } { break-pane -W }
p ( switch-client -p
p ) switch-client -n
p , command-prompt -I'#W' { rename-window -- '%%' }
p - delete-buffer
p . command-prompt { move-window -t '%%' }
p / command-prompt -kpkey  { list-keys -1N '%%' }
p 0 select-window -t:=0
p 1 select-window -t:=1
p 2 select-window -t:=2
p 3 select-window -t:=3
p 4 select-window -t:=4
p 5 select-window -t:=5
p 6 select-window -t:=6
p 7 select-window -t:=7
p 8 select-window -t:=8
p 9 select-window -t:=9
p : command-prompt
p ; last-pane
p = choose-buffer -Z
p ? list-keys -N
p D choose-client -Z
p E select-layout -E
p L switch-client -l
p M select-pane -M
p T command-prompt -I'#T' { select-pane -T '%%' }
p [ copy-mode
p ] paste-buffer -p
p c new-window
p d detach-client
p f command-prompt { find-window -Z -- '%%' }
p i display-message
p l last-window
p m select-pane -m
p n next-window
p o select-pane -t:.+
p C customize-mode -Z
p p previous-window
p q display-panes
p r refresh-client
p s choose-tree -Zs
p t clock-mode
p Tab new-pane -E -x75% -y30% -X0 -Y0; move-pane -P bottom-centre; switch-mode -wk
p BTab new-pane -E -x75% -y30% -X0 -Y0; move-pane -P bottom-centre; switch-mode -sk
p w choose-tree -Zw
p x confirm-before -p"kill-pane #P? (y/n)" kill-pane
p z resize-pane -Z
p { swap-pane -U
p } swap-pane -D
p ~ show-messages
p PPage copy-mode -u
p+ Up select-pane -U
p+ Down select-pane -D
p+ Left select-pane -L
p+ Right select-pane -R
p M-1 select-layout even-horizontal
p M-2 select-layout even-vertical
p M-3 select-layout main-horizontal
p M-4 select-layout main-vertical
p M-5 select-layout tiled
p M-6 select-layout main-horizontal-mirrored
p M-7 select-layout main-vertical-mirrored
p M-n next-window -a
p M-o rotate-window -D
p M-p previous-window -a
p+ S-Up refresh-client -U 10
p+ S-Down refresh-client -D 10
p+ S-Left refresh-client -L 10
p+ S-Right refresh-client -R 10
p+ DC refresh-client -c
p+ M-Up if -F '#{?floating_pane_flag}' { resizep -D-5 } { resize-pane -U 5 }
p+ M-Down resize-pane -D 5
p+ M-Left if -F '#{?floating_pane_flag}' { resizep -R-5 } { resize-pane -L 5 }
p+ M-Right resize-pane -R 5
p+ C-Up if -F '#{?floating_pane_flag}' { resizep -D-1 } { resize-pane -U }
p+ C-Down resize-pane -D
p+ C-Left if -F '#{?floating_pane_flag}' { resizep -R-1 } { resize-pane -L }
p+ C-Right resize-pane -R
n MouseDown1Pane select-pane -t=; send -M
n MouseDrag1Pane if -F '#{||:#{pane_in_mode},#{mouse_any_flag}}' { send -M } { copy-mode -M }
n C-MouseDrag1Pane new-pane -M
n C-MouseDrag1Empty new-pane -M
n M-MouseDrag1Pane move-pane -M
n WheelUpPane if -F '#{||:#{alternate_on},#{pane_in_mode},#{mouse_any_flag}}' { send -M } { copy-mode -e }
n MouseDown2Pane select-pane -t=; if -F '#{||:#{pane_in_mode},#{mouse_any_flag}}' { send -M } { paste -p }
n DoubleClick1Pane select-pane -t=; if -F '#{||:#{pane_in_mode},#{mouse_any_flag}}' { send -M } { copy-mode -H; send -X select-word; run -d0.3; send -X copy-pipe-and-cancel }
n TripleClick1Pane select-pane -t=; if -F '#{||:#{pane_in_mode},#{mouse_any_flag}}' { send -M } { copy-mode -H; send -X select-line; run -d0.3; send -X copy-pipe-and-cancel }
n MouseDown1Border select-pane -t=
n MouseDrag1Border resize-pane -M
n M-MouseDrag1Border move-pane -M
n MouseDown1Status switch-client -t=
n C-MouseDown1Status swap-window -t@
n MouseDown1Control9 display-menu -t= -xM -yM -O -T 'Kill pane #{pane_index}?' 'Yes' 'y' { kill-pane -t= } 'No' 'n' {}
n MouseDown1Control8 resize-pane -Z
n MouseDown1Control7 if -Ft= '#{pane_floating_flag}' { join-pane } { break-pane -W }
n WheelDownStatus next-window
n WheelUpStatus previous-window
n MouseDown1ScrollbarUp if -Ft= '#{pane_in_mode}' { send -X page-up } {copy-mode -u }
n MouseDown1ScrollbarDown if -Ft= '#{pane_in_mode}' { send -X page-down } {copy-mode -d }
n MouseDrag1ScrollbarSlider if -Ft= '#{pane_in_mode}' { send -X scroll-to-mouse } { copy-mode -S }
c C-Space send -X begin-selection
c C-a send -X start-of-line
c C-c send -X cancel
c C-e send -X end-of-line
c C-f send -X cursor-right
c C-b send -X cursor-left
c C-g send -X clear-selection
c C-k send -X copy-pipe-end-of-line-and-cancel
c C-l send -X recentre-top-bottom
c M-l send -X cursor-centre-horizontal
c C-n send -X cursor-down
c C-p send -X cursor-up
c C-r command-prompt -P -T search -ip'(search up)' -I'#{pane_search_string}' { send -X search-backward-incremental -- '%%' }
c C-s command-prompt -P -T search -ip'(search down)' -I'#{pane_search_string}' { send -X search-forward-incremental -- '%%' }
c C-v send -X page-down
c C-w send -X copy-pipe-and-cancel
c Escape send -X cancel
c C-[ send -X cancel
c Space send -X page-down
c , send -X jump-reverse
c ; send -X jump-again
c F command-prompt -P -1p'(jump backward)' { send -X jump-backward -- '%%' }
c L send -X line-numbers-toggle
c N send -X search-reverse
c P send -X toggle-position
c R send -X rectangle-toggle
c T command-prompt -P -1p'(jump to backward)' { send -X jump-to-backward -- '%%' }
c X send -X set-mark
c f command-prompt -P -1p'(jump forward)' { send -X jump-forward -- '%%' }
c g command-prompt -P -p'(goto line)' { send -X goto-line -- '%%' }
c n send -X search-again
c q send -X cancel
c r send -X refresh-now
c t command-prompt -P -1p'(jump to forward)' { send -X jump-to-forward -- '%%' }
c Home send -X start-of-line
c End send -X end-of-line
c MouseDown1Pane select-pane
c MouseDrag1Pane select-pane; send -X begin-selection
c MouseDragEnd1Pane send -X copy-pipe-and-cancel
c WheelUpPane select-pane; send -N5 -X scroll-up
c WheelDownPane select-pane; send -N5 -X scroll-down
c DoubleClick1Pane select-pane; send -X select-word; run -d0.3; send -X copy-pipe-and-cancel
c TripleClick1Pane select-pane; send -X select-line; run -d0.3; send -X copy-pipe-and-cancel
c NPage send -X page-down
c PPage send -X page-up
c Up send -X cursor-up
c Down send -X cursor-down
c Left send -X cursor-left
c Right send -X cursor-right
c M-1 command-prompt -P -Np'(repeat)' -I1 { send }
c M-2 command-prompt -P -Np'(repeat)' -I2 { send }
c M-3 command-prompt -P -Np'(repeat)' -I3 { send }
c M-4 command-prompt -P -Np'(repeat)' -I4 { send }
c M-5 command-prompt -P -Np'(repeat)' -I5 { send }
c M-6 command-prompt -P -Np'(repeat)' -I6 { send }
c M-7 command-prompt -P -Np'(repeat)' -I7 { send }
c M-8 command-prompt -P -Np'(repeat)' -I8 { send }
c M-9 command-prompt -P -Np'(repeat)' -I9 { send }
c M-< send -X history-top
c M-> send -X history-bottom
c M-R send -X top-line
c M-b send -X previous-word
c C-M-b send -X previous-matching-bracket
c M-f send -X next-word-end
c C-M-f send -X next-matching-bracket
c M-m send -X back-to-indentation
c M-r send -X middle-line
c M-v send -X page-up
c M-w send -X copy-pipe-and-cancel
c M-x send -X jump-to-mark
c M-{ send -X previous-paragraph
c M-} send -X next-paragraph
c M-Up send -X halfpage-up
c M-Down send -X halfpage-down
c C-Up send -X scroll-up
c C-Down send -X scroll-down
c M-C-Up send -X previous-prompt
c M-C-Down send -X next-prompt
v # send -FX search-backward -- '#{copy_cursor_word}'
v * send -FX search-forward -- '#{copy_cursor_word}'
v C-c send -X cancel
v C-d send -X halfpage-down
v C-e send -X scroll-down
v C-b send -X page-up
v C-f send -X page-down
v C-h send -X cursor-left
v C-j send -X copy-pipe-and-cancel
v Enter send -X copy-pipe-and-cancel
v C-u send -X halfpage-up
v C-v send -X rectangle-toggle
v C-y send -X scroll-up
v Escape send -X clear-selection
v C-[ send -X clear-selection
v Space send -X begin-selection
v $ send -X end-of-line
v , send -X jump-reverse
v / command-prompt -P -T search -p'(search down)' { send -X search-forward -- '%%' }
v 0 send -X start-of-line
v 1 command-prompt -P -Np'(repeat)' -I1 { send }
v 2 command-prompt -P -Np'(repeat)' -I2 { send }
v 3 command-prompt -P -Np'(repeat)' -I3 { send }
v 4 command-prompt -P -Np'(repeat)' -I4 { send }
v 5 command-prompt -P -Np'(repeat)' -I5 { send }
v 6 command-prompt -P -Np'(repeat)' -I6 { send }
v 7 command-prompt -P -Np'(repeat)' -I7 { send }
v 8 command-prompt -P -Np'(repeat)' -I8 { send }
v 9 command-prompt -P -Np'(repeat)' -I9 { send }
v : command-prompt -P -p'(goto line)' { send -X goto-line -- '%%' }
v ; send -X jump-again
v ? command-prompt -P -T search -p'(search up)' { send -X search-backward -- '%%' }
v A send -X append-selection-and-cancel
v B send -X previous-space
v D send -X copy-pipe-end-of-line-and-cancel
v E send -X next-space-end
v F command-prompt -P -1p'(jump backward)' { send -X jump-backward -- '%%' }
v G send -X history-bottom
v H send -X top-line
v J send -X scroll-down
v K send -X scroll-up
v L send -X bottom-line
v M send -X middle-line
v N send -X search-reverse
v P send -X toggle-position
v T command-prompt -P -1p'(jump to backward)' { send -X jump-to-backward -- '%%' }
v V send -X select-line
v W send -X next-space
v X send -X set-mark
v ^ send -X back-to-indentation
v b send -X previous-word
v e send -X next-word-end
v f command-prompt -P -1p'(jump forward)' { send -X jump-forward -- '%%' }
v g send -X history-top
v h send -X cursor-left
v j send -X cursor-down
v k send -X cursor-up
v z send -X scroll-middle
v l send -X cursor-right
v n send -X search-again
v o send -X other-end
v q send -X cancel
v r send -X refresh-now
v t command-prompt -P -1p'(jump to forward)' { send -X jump-to-forward -- '%%' }
v v send -X rectangle-toggle
v w send -X next-word
v { send -X previous-paragraph
v } send -X next-paragraph
v % send -X next-matching-bracket
v Home send -X start-of-line
v End send -X end-of-line
v MouseDown1Pane select-pane
v MouseDrag1Pane select-pane; send -X begin-selection
v MouseDragEnd1Pane send -X copy-pipe-and-cancel
v WheelUpPane select-pane; send -N5 -X scroll-up
v WheelDownPane select-pane; send -N5 -X scroll-down
v DoubleClick1Pane select-pane; send -X select-word; run -d0.3; send -X copy-pipe-and-cancel
v TripleClick1Pane select-pane; send -X select-line; run -d0.3; send -X copy-pipe-and-cancel
v BSpace send -X cursor-left
v NPage send -X page-down
v PPage send -X page-up
v Up send -X cursor-up
v Down send -X cursor-down
v Left send -X cursor-left
v Right send -X cursor-right
v M-x send -X jump-to-mark
v C-Up send -X scroll-up
v C-Down send -X scroll-down
`;

/** Color names of X11 that also exist with the numbers 1 to 4. An underscore stands for a space. */
export const X11_NUMBERED = 'antiquewhite cadetblue darkgoldenrod darkolivegreen darkorange darkorchid darkseagreen darkslategray deeppink deepskyblue dodgerblue hotpink indianred lavenderblush lemonchiffon lightblue lightcyan lightgoldenrod lightpink lightsalmon lightskyblue lightsteelblue lightyellow mediumorchid mediumpurple mistyrose navajowhite olivedrab orangered palegreen paleturquoise palevioletred peachpuff rosybrown royalblue seagreen skyblue slateblue slategray springgreen steelblue violetred aquamarine azure bisque blue brown burlywood chartreuse chocolate coral cornsilk cyan firebrick gold goldenrod green honeydew ivory khaki magenta maroon orange orchid pink plum purple red salmon seashell sienna snow tan thistle tomato turquoise wheat yellow';
/** Other color names of X11. `gray` and `grey` with 0 to 100 exist too. */
export const X11 = 'aliceblue blanchedalmond blueviolet cornflowerblue darkblue darkcyan darkgray darkgreen darkgrey darkkhaki darkmagenta darkred darksalmon darkslateblue darkslategrey darkturquoise darkviolet dimgray dimgrey floralwhite forestgreen ghostwhite greenyellow lawngreen lightcoral lightgoldenrodyellow lightgray lightgreen lightgrey lightseagreen lightslateblue lightslategray lightslategrey limegreen mediumaquamarine mediumblue mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream navyblue oldlace palegoldenrod papayawhip powderblue rebeccapurple saddlebrown sandybrown slategrey webgray webgreen webgrey webmaroon webpurple whitesmoke x11gray x11green x11grey x11maroon x11purple yellowgreen alice_blue antique_white aqua beige black blanched_almond blue_violet cadet_blue cornflower_blue crimson dark_blue dark_cyan dark_goldenrod dark_gray dark_green dark_grey dark_khaki dark_magenta dark_olive_green dark_orange dark_orchid dark_red dark_salmon dark_sea_green dark_slate_blue dark_slate_gray dark_slate_grey dark_turquoise dark_violet deep_pink deep_sky_blue dim_gray dim_grey dodger_blue floral_white forest_green fuchsia gainsboro ghost_white green_yellow hot_pink indian_red indigo lavender_blush lavender lawn_green lemon_chiffon light_blue light_coral light_cyan light_goldenrod_yellow light_goldenrod light_gray light_green light_grey light_pink light_salmon light_sea_green light_sky_blue light_slate_blue light_slate_gray light_slate_grey light_steel_blue light_yellow lime_green lime linen medium_aquamarine medium_blue medium_orchid medium_purple medium_sea_green medium_slate_blue medium_spring_green medium_turquoise medium_violet_red midnight_blue mint_cream misty_rose moccasin navajo_white navy_blue navy old_lace olive_drab olive orange_red pale_goldenrod pale_green pale_turquoise pale_violet_red papaya_whip peach_puff peru powder_blue rebecca_purple rosy_brown royal_blue saddle_brown sandy_brown sea_green silver sky_blue slate_blue slate_gray slate_grey spring_green steel_blue teal violet_red violet web_gray web_green web_grey web_maroon web_purple white_smoke white x11_gray x11_green x11_grey x11_maroon x11_purple yellow_green';
