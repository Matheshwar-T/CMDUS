import { keyName, tmux } from '../engine/tmux';
import type { Diagnostic, Explanation } from '../engine/types';
export { keysOf, keyName } from '../engine/tmux';

export interface Problem { line: number; severity: Diagnostic['severity']; message: string; text: string }
const ORDER = { error: 0, warning: 1, info: 2 };

/** Reads a `.tmux.conf` and lists what tmux would refuse or what may surprise. Nothing is run. */
export function checkConfig(text: string, shell?: (text: string, env: 'bash') => Explanation): Problem[] {
  if (text.length > 200_000) throw new Error('This file is too long. The limit is 200,000 characters.');
  const starts = [0];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  const line = (at: number) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= at) lo = mid; else hi = mid - 1; } return lo + 1; };
  return tmux(text, shell).diagnostics
    .map(d => { const n = line(d.start); return { line: n, severity: d.severity, message: d.message, text: text.slice(starts[n - 1], starts[n] ?? text.length).trim().slice(0, 120) }; })
    .sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || a.line - b.line);
}

export const LAYOUT_NAMES = ['tiled', 'even-horizontal', 'even-vertical', 'main-vertical', 'main-horizontal'];
const quote = (s: string) => (/^[\w./:@%+=-]+$/.test(s) && !s.startsWith('=') ? s : `'${s.replace(/'/g, `'\\''`)}'`);

/**
 * Writes a shell script that builds a session. In `plan`, a line at the start of the row is the name of a window,
 * and each indented line below it is the command of one pane. `-` is a pane with only a shell.
 */
export function sessionScript(name: string, folder: string, layout: string, plan: string): string {
  const good = (s: string, what: string) => { if (!/^[A-Za-z_][\w-]*$/.test(s)) throw new Error(`${what} must start with a letter and have only letters, digits, - and _: "${s}".`); return s; };
  const session = good(name.trim(), 'The name of the session'), windows: { name: string; panes: string[] }[] = [];
  if (!LAYOUT_NAMES.includes(layout)) throw new Error('This layout is not known.');
  for (const l of plan.split(/\r?\n/)) {
    if (!l.trim()) continue;
    if (/^\s/.test(l)) {
      if (!windows.length) throw new Error('The first line must be the name of a window, without a space before it.');
      windows[windows.length - 1].panes.push(l.trim().replace(/;+$/, '').trim());
    } else {
      const w = good(l.trim().replace(/:$/, ''), 'The name of a window');
      if (windows.some(x => x.name === w)) throw new Error(`There are two windows with the name "${w}".`);
      windows.push({ name: w, panes: [] });
    }
  }
  if (!windows.length) throw new Error('Write at least one window.');
  if (windows.length > 50 || windows.some(w => w.panes.length > 16)) throw new Error('The limits are 50 windows and 16 panes in each window.');
  const dir = folder.trim(), where = !dir ? '' : ` -c ${dir === '~' ? '"$HOME"' : dir.startsWith('~/') ? `"$HOME/${dir.slice(2).replace(/[\\"$`]/g, '\\$&')}"` : quote(dir)}`;
  const out = ['#!/bin/sh', `if ! tmux has-session -t '=${session}' 2>/dev/null; then`];
  windows.forEach((w, i) => {
    const target = `'=${session}:=${w.name}'`;
    out.push(`  tmux ${i ? `new-window -d -t '=${session}:'` : `new-session -d -s ${session}`} -n ${w.name}${where}`);
    (w.panes.length ? w.panes : ['-']).forEach((p, k) => {
      if (k) out.push(`  tmux split-window -t ${target}${where}`, `  tmux select-layout -t ${target} ${layout}`);
      if (!p || p === '-') return;
      // Words such as `End` are names of keys, and `-l` types them as text.
      if (keyName(p) || p.startsWith('-')) out.push(`  tmux send-keys -t ${target} -l -- ${quote(p)}`, `  tmux send-keys -t ${target} Enter`);
      else out.push(`  tmux send-keys -t ${target} ${quote(p)} Enter`);
    });
  });
  out.push(`  tmux select-window -t '=${session}:=${windows[0].name}'`, 'fi', 'if [ -n "$TMUX" ]; then', `  tmux switch-client -t '=${session}'`, 'else', `  tmux attach-session -t '=${session}'`, 'fi');
  return out.join('\n');
}
