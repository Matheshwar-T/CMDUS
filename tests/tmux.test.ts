import { describe, expect, it } from 'vitest';
import cheats from '../data/cheatsheets.json';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import { COMMANDS, SETTINGS, colorText, defaultKeys, findCommand, keyName, looksLikeTmux, sameKey, targetText, tmux } from '../src/engine/tmux';
import type { SyntaxNode } from '../src/engine/types';
import { checkConfig, keysOf, sessionScript } from '../src/toolbox/tmux';

const flat = (n: SyntaxNode[]): SyntaxNode[] => n.flatMap(x => [x, ...flat(x.children)]);
const conf = (s: string) => explain(s, 'tmux'), sh = (s: string) => explain(s, 'bash');
const text = (r: { nodes: SyntaxNode[] }, raw: string) => flat(r.nodes).filter(n => n.raw === raw).map(n => n.explanation).join(' | ');
const errors = (r: { diagnostics: { severity: string; message: string }[] }) => r.diagnostics.filter(d => d.severity !== 'info').map(d => d.message);
const whole = (s: string, r: { nodes: SyntaxNode[] }) => { for (const n of flat(r.nodes)) expect(n.raw).toBe(s.slice(n.start, n.end)); };

describe('commands of tmux in a shell', () => {
  it('knows names, aliases and short starts', () => {
    expect(Object.keys(COMMANDS)).toHaveLength(92);
    expect(findCommand('neww').name).toBe('new-window');
    expect(findCommand('splitp').name).toBe('split-window');
    expect(findCommand('kill-ser').name).toBe('kill-server');
    expect(findCommand('kill').ambiguous).toContain('kill-pane');
    expect(errors(sh('tmux killsession'))[0]).toContain('Did you mean `kill-session`');
  });
  it('explains options, joined options and targets', () => {
    const s = 'tmux capture-pane -pS -3000 -t work:2.1', r = sh(s);
    whole(s, r);
    expect(errors(r)).toEqual([]);
    expect(text(r, 'p')).toContain('Prints the text');
    expect(text(r, 'work:2.1')).toBe('Target: pane 1 of window 2 of the session `work`.');
    expect(r.risks).toEqual(['read-only']);
    expect(sh('tmux kill-server').risks).toEqual(['data-loss']);
  });
  it('splits commands at an escaped semicolon and warns about a bare one', () => {
    const s = "tmux new -d -s w \\; split-window -h ';' send-keys 'npm test' Enter", r = sh(s);
    whole(s, r);
    expect(errors(r)).toEqual([]);
    expect(flat(r.nodes).filter(n => n.kind === 'subcommand' && /^(new|split-window|send-keys)$/.test(n.raw)).map(n => n.raw)).toEqual(['new', 'split-window', 'send-keys']);
    expect(text(r, 'npm')).toContain('Installs packages');
    expect(errors(sh('tmux new-window ; split-window -h')).join()).toContain('write `\\;`');
    expect(errors(sh('tmux ls ; ls'))).toEqual([]);
  });
  it('finds frequent mistakes', () => {
    expect(errors(sh('tmux attach work'))[0]).toContain('attach -t work');
    expect(errors(sh('tmux new -s'))[0]).toContain('needs a value');
    expect(errors(sh('tmux ls -x'))[0]).toContain('no option `-x`');
    expect(errors(sh('tmux bind -t vi-copy y copy-selection')).join()).toContain('copy-mode-vi');
    expect(errors(sh('tmux rename-window my window'))[0]).toContain('needs quotes');
    expect(errors(sh('tmux select-layout titled'))[0]).toContain('`tiled`');
    expect(text(sh("tmux send-keys 'npm test'"), "'npm test'")).toContain('Enter is not pressed');
  });
  it('explains programs that tmux starts', () => {
    const s = "tmux split-window -h -c ~/src 'grep -r x .'", r = sh(s);
    whole(s, r);
    expect(text(r, 'grep')).toContain('lines');
    expect(text(sh('tmux neww grep -r x .'), 'grep')).toContain('lines');
    // The programs are listed, so that pages from tldr can explain the ones without a spec.
    expect(sh('tmux neww htop').commands.map(c => c.program)).toEqual(['tmux', 'htop']);
    expect(conf('set -g mouse on\nbind g display-popup -E lazygit\nbind e new-window "vim x"').commands).toMatchObject([{ program: 'lazygit', start: 40, end: 47, known: false }]);
  });
});

describe('.tmux.conf', () => {
  it('is recognised', () => {
    for (const s of ['set -g mouse on', 'setw -g mode-keys vi\n', 'bind | split-window -h', 'unbind C-b', '# my file\nset-option -g prefix C-a', 'split-window -h', "set -g @plugin 'tmux-plugins/tpm'\nrun '~/.tmux/plugins/tpm/tpm'"]) expect(detect(s)[0].env).toBe('tmux');
    for (const s of ['set -e\nset -o pipefail', 'set -x', 'bind -x \'"\\C-l": clear\'', 'set number', 'tmux ls', 'apt-get update', 'docker-compose up', 'if true; then echo hi; fi', 'ssh-keygen -t ed25519', 'set PATH=%PATH%;C:\\x', 'display: flex;']) expect(looksLikeTmux(s)).toBe(false);
  });
  it('explains settings, keys, styles and formats', () => {
    const s = `set -g prefix C-a\nbind C-a send-prefix\nset -g status-right "#{?client_prefix,P ,}#[fg=green]#H %H:%M" # clock\nset -g status-style 'bg=colour235,fg=#ffffff,bold'\nbind -r H resize-pane -L 5\nbind X confirm-before -p "Close? (y/n)" { kill-session }`, r = conf(s);
    whole(s, r);
    expect(r.diagnostics).toEqual([]);
    expect(text(r, 'C-a')).toContain('Key: Ctrl+a.');
    expect(text(r, '#H')).toContain('Name of this computer');
    expect(text(r, '%H')).toContain('hour');
    expect(text(r, "'bg=colour235,fg=#ffffff,bold'")).toBe('Style: background in color 235 of the 256 colors, text in the color `#ffffff`, bold text.');
    expect(text(r, 'kill-session')).toContain('Closes a session');
    expect(text(r, '-L')).toContain('Moves the border left');
  });
  it('finds wrong values and old names', () => {
    const one = (s: string) => errors(conf(`set -g mouse on\n${s}`)).join(' ');
    expect(one('set -g mouse yess')).toContain('`on` or `off`');
    expect(one('set -g mode-mouse on')).toContain('set -g mouse on');
    expect(one('set -g pane-border-fg blue')).toContain('pane-border-style fg=');
    expect(one('set -g status-justify center')).toContain('`centre`');
    expect(one('set -g status-interval fast')).toContain('whole number');
    expect(one('set -g status-bg blu')).toContain('not a color');
    expect(one('set -g status-style blue')).toContain('`fg=blue`');
    expect(one('set -g histroy-limit 5')).toContain('`history-limit`');
    expect(one('set mode-keys vi')).toContain('`set -g`');
    expect(one('bind Ctrl-x new-window')).toContain('`C-x`');
    expect(one('bind { swap-pane -U')).toContain('need quotes');
    expect(one('set -g status-left "abc')).toContain('not closed');
    expect(one('set -g status-left "#{session_name"')).toContain('not closed');
    expect(one('%if 1\nset -g base-index 1')).toContain('%endif');
    expect(one('set -g default-terminal xterm-256color')).toContain('tmux-256color');
    expect(one('bind v begin-selection')).toContain('send-keys -X begin-selection');
    expect(one('set-hook -g after-new-windw "x"')).toContain('after-new-window');
  });
  it('gives notes only where they help', () => {
    const notes = (s: string) => conf(s).diagnostics.filter(d => d.severity === 'info').map(d => d.message).join(' ');
    expect(notes('set -g prefix C-a\nunbind C-b')).toContain('bind C-a send-prefix');
    expect(notes('set -g prefix C-a\nbind a send-prefix')).toBe('');
    expect(notes('bind x new-window\nbind x kill-pane')).toContain('twice');
    expect(notes('bind x new-window\nbind -n x kill-pane')).toBe('');
  });
  it('reads blocks, line ends and directives', () => {
    const s = `%if "#{==:#{host},pc}"\nbind x {\n  split-window -h \\\n    -l 30%\n  display "a ; b"\n}\n%else\nFOO=bar\n%endif\nif-shell 'test -f ~/x' { source ~/x } { display no }`, r = conf(s);
    whole(s, r);
    expect(r.diagnostics).toEqual([]);
    expect(text(r, 'test')).not.toBe('');
    expect(text(r, 'FOO=bar')).toContain('variable `FOO`');
  });
  it('knows aliases that the file defines', () => {
    const r = conf("set -s command-alias[100] 'zoom=resize-pane -Z'\nbind z zoom");
    expect(errors(r)).toEqual([]);
    expect(text(r, 'zoom')).toContain('resize-pane -Z');
  });
  it('explains all of the default keys without a complaint', () => {
    for (const k of defaultKeys()) {
      const r = tmux(k.command);
      expect([k.command, r.diagnostics.filter(d => d.severity !== 'info' && !(k.command.includes('#{?floating_pane_flag}') && d.message.includes('Without a comma')))]).toEqual([k.command, []]);
      expect([k.key, keyName(k.key)]).not.toEqual([k.key, undefined]);
      expect([k.command, k.text]).not.toEqual([k.command, '']);
    }
  });
});

describe('names of tmux', () => {
  it('reads keys', () => {
    expect(keyName('C-M-x')).toBe('Ctrl+Alt+x');
    expect(keyName('^b')).toBe('Ctrl+b');
    expect(keyName('MouseDown1Status')).toBe('Pressing the left mouse button on a window in the status line');
    expect(keyName('WheelUpPane')).toBe('Mouse wheel up in a pane');
    expect(keyName('Ctrl-b')).toBeUndefined();
    expect(sameKey('PPage')).toBe(sameKey('PageUp'));
    expect(sameKey('M-C-a')).toBe(sameKey('C-M-a'));
    expect(sameKey('a')).not.toBe(sameKey('A'));
  });
  it('reads targets and colors', () => {
    expect(targetText(':.+', 'pane')).toBe('the next pane of the current session');
    expect(targetText('=work:=logs', 'window')).toContain('with exactly this name');
    expect(targetText('%5', 'pane')).toBe('the pane with the ID `%5`');
    expect(targetText('#{pane_id}', 'pane')).toBeUndefined();
    for (const c of ['red', 'brightblue', 'colour0', 'color255', '#3a7bd5', 'DodgerBlue2', 'light sea green', 'gray50', 'themered', 'default']) expect(colorText(c)).toBeTruthy();
    for (const c of ['colour256', '#fff', 'gray101', 'blurple', 'dodgerblue7', '']) expect(colorText(c)).toBeUndefined();
  });
  it('has a text for every setting', () => { expect(SETTINGS.size).toBe(183); for (const o of SETTINGS.values()) expect(o.text.length).toBeGreaterThan(10); });
});

describe('tmux in the toolbox', () => {
  it('lists problems with their line', () => {
    const p = checkConfig('set -g mouse on\n\nset -g moose on\n');
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ line: 3, severity: 'error', text: 'set -g moose on' });
  });
  it('applies the keys of a file', () => {
    const { keys, prefix } = keysOf('set -g prefix C-a\nunbind %\nbind | split-window -h \\; select-layout tiled\nbind -Tcopy-mode-vi v send -X begin-selection\nbind -n F12 { resize-pane -Z }');
    expect(prefix).toBe('C-a');
    expect(keys.some(k => k.table === 'prefix' && k.key === '%')).toBe(false);
    expect(keys.find(k => k.key === '|')).toMatchObject({ command: 'split-window -h ; select-layout tiled', own: true });
    expect(keys.filter(k => k.table === 'copy-mode-vi' && k.key === 'v')).toHaveLength(1);
    expect(keys.find(k => k.key === 'F12')).toMatchObject({ table: 'root', command: 'resize-pane -Z' });
  });
  it('writes a script that the explainer understands', () => {
    const s = sessionScript('work', "~/my $dir", 'tiled', "editor\n  vim 'a b.txt';\n  -\nlogs:\n  End\n  tail -f x | grep y"), r = sh(s);
    expect(s).toContain('-c "$HOME/my \\$dir"');
    expect(s).toContain("'vim '\\''a b.txt'\\''' Enter");
    expect(s).toContain("send-keys -t '=work:=logs' -l -- End");
    expect(errors(r)).toEqual([]);
    expect(() => sessionScript('a b', '', 'tiled', 'x')).toThrow('name of the session');
    expect(() => sessionScript('a', '', 'tiled', '  x')).toThrow('first line');
    expect(() => sessionScript('a', '', 'tiled', 'x\nx')).toThrow('two windows');
    expect(() => sessionScript('a', '', 'x; rm', 'x')).toThrow();
  });
});

describe('safety', () => {
  it('stays fast and exact with odd input', () => {
    const t = performance.now();
    for (const s of ['{'.repeat(9000), 'bind x {'.repeat(2000), '#{?'.repeat(6000), '#('.repeat(9000), '"'.repeat(9999), 'set -g status-left "' + '#{E:'.repeat(4000) + '"', '\\'.repeat(9999), 'a'.repeat(19000), 'set -g ' + '#['.repeat(8000), '%if '.repeat(4000), 'bind a ' + '\\; '.repeat(4000), 'set -g status-left ' + '#{s/a/b/;'.repeat(2000)]) {
      const r = conf(s); whole(s, r); looksLikeTmux(s); detect(s);
    }
    expect(performance.now() - t).toBeLessThan(5000);
  });
  it('explains the cheat sheet without errors', () => {
    const sheet = cheats.find(c => c.id === 'tmux')!;
    for (const x of sheet.sections as { env?: string; title: string; blocks: { type: string; code?: string }[] }[]) for (const b of x.blocks) if (b.code) {
      const r = explain(b.code, x.env === 'tmux' ? 'tmux' : 'bash');
      expect([x.title, errors(r)]).toEqual([x.title, []]);
      if (x.env === 'tmux') expect([x.title, detect(b.code)[0].env]).toEqual([x.title, 'tmux']);
    }
  });
});
