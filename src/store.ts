/** Personal workspace: stored only in this browser (localStorage), never sent anywhere. */
import { useSyncExternalStore } from 'react';
import { ENV_LABELS, type Environment } from './engine/types';

export interface SavedCommand { id: string; command: string; env?: Environment; note?: string; collection?: string; created: number }
export interface CustomSheet { id: string; title: string; body: string; created: number }
export interface Workspace {
  version: 1;
  theme: 'system' | 'light' | 'dark';
  historyEnabled: boolean;
  history: { command: string; env: Environment; at: number }[];
  bookmarks: SavedCommand[];
  favorites: string[]; // library ids, e.g. linux/tar
  notes: Record<string, string>; // keyed by library id
  custom: SavedCommand[]; // user-defined commands/aliases/functions
  sheets: CustomSheet[];
  defaultEnv: Environment | 'auto';
}

const KEY = 'cmdus.workspace.v1';
const DEFAULTS: Workspace = { version: 1, theme: 'system', historyEnabled: true, history: [], bookmarks: [], favorites: [], notes: {}, custom: [], sheets: [], defaultEnv: 'auto' };

function load(): Workspace {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...validate(JSON.parse(raw)) } : DEFAULTS;
  } catch { return DEFAULTS; }
}

/** Accept only known keys with the right shapes (used for imports too). */
export function validate(x: unknown): Partial<Workspace> {
  if (!x || typeof x !== 'object') throw new Error('Not a CMDUS workspace file.');
  const o = x as Record<string, unknown>;
  const out: Partial<Workspace> = {};
  const arr = <T,>(v: unknown, ok: (e: unknown) => boolean): T[] | undefined => (Array.isArray(v) ? (v.filter(ok) as T[]).slice(0, 5000) : undefined);
  const isSaved = (e: unknown) => !!e && typeof (e as SavedCommand).command === 'string' && typeof (e as SavedCommand).id === 'string';
  if (o.theme === 'light' || o.theme === 'dark' || o.theme === 'system') out.theme = o.theme;
  if (typeof o.historyEnabled === 'boolean') out.historyEnabled = o.historyEnabled;
  out.history = arr(o.history, e => !!e && typeof (e as { command: unknown }).command === 'string');
  out.bookmarks = arr(o.bookmarks, isSaved);
  out.custom = arr(o.custom, isSaved);
  out.favorites = arr(o.favorites, e => typeof e === 'string');
  out.sheets = arr(o.sheets, e => !!e && typeof (e as CustomSheet).title === 'string' && typeof (e as CustomSheet).body === 'string');
  if (o.notes && typeof o.notes === 'object') out.notes = Object.fromEntries(Object.entries(o.notes as object).filter(([, v]) => typeof v === 'string'));
  if ((o.defaultEnv === 'auto' || Object.hasOwn(ENV_LABELS, String(o.defaultEnv)))) out.defaultEnv = o.defaultEnv as Workspace['defaultEnv'];
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

let state = load();
const subs = new Set<() => void>();

export function update(fn: (w: Workspace) => Workspace) {
  state = fn(state);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or disabled */ }
  subs.forEach(s => s());
}

export function useWorkspace(): Workspace {
  return useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => state);
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function addHistory(command: string, env: Environment) {
  if (!state.historyEnabled || !command.trim()) return;
  update(w => ({ ...w, history: [{ command, env, at: Date.now() }, ...w.history.filter(h => h.command !== command)].slice(0, 200) }));
}

export function resetWorkspace() { update(() => DEFAULTS); }
