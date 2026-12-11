/**
 * Lazy access to imported knowledge packs served from /packs. The index is
 * fetched once on demand; full records live in per-letter shards.
 */
import categories from '../../data/categories.json';

export interface Example { description: string; command: string }
export interface LibraryRecord {
  id: string; name: string; description: string; url?: string; examples: Example[]; related: string[];
  platform: string; category: string | null;
  source: { repo: string; path: string; commit: string; sha256: string; license: string };
}
export type IndexEntry = [id: string, description: string, category: string];
export interface Category { id: string; title: string; group: string; commands?: string[]; prefixes?: string[] }
export interface Manifest { id: string; title: string; version: string; license: string; attribution: string; counts: { commands: number; uniqueNames: number; examples: number; categorized: number; byPlatform: Record<string, number> } }

export const CATEGORIES = categories as Category[];
const BASE = `${import.meta.env.BASE_URL}packs/tldr/`;

let indexP: Promise<IndexEntry[]> | null = null;
const shards = new Map<string, Promise<LibraryRecord[]>>();

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} loading ${url}`);
  return r.json() as Promise<T>;
}

export function loadIndex(): Promise<IndexEntry[]> {
  indexP ??= getJson<IndexEntry[]>(`${BASE}index.json`).catch(e => { indexP = null; throw e; });
  return indexP;
}
export function loadManifest(): Promise<Manifest> { return getJson<Manifest>(`${BASE}manifest.json`); }

export function shardKey(name: string): string {
  const c = name[0]?.toLowerCase() ?? '_';
  return /[a-z0-9]/.test(c) ? c : '_';
}

export async function getRecord(id: string): Promise<LibraryRecord | undefined> {
  const name = id.split('/')[1] ?? id;
  const key = shardKey(name);
  if (!shards.has(key)) shards.set(key, getJson<LibraryRecord[]>(`${BASE}shard-${key}.json`).catch(e => { shards.delete(key); throw e; }));
  const list = await shards.get(key)!;
  return list.find(r => r.id === id);
}

const PLATFORM_PREF: Record<string, string[]> = {
  bash: ['common', 'linux', 'macos', 'bsd', 'android', 'sunos'],
  cmd: ['windows', 'common', 'dos'],
  powershell: ['windows', 'common'],
  sql: ['common'],
};

/** Find the best imported record for a program name in a shell environment. */
export async function findByName(name: string, env: string): Promise<LibraryRecord | undefined> {
  const idx = await loadIndex();
  const lower = name.toLowerCase();
  const hits = idx.filter(e => e[0].split('/')[1] === lower);
  for (const p of PLATFORM_PREF[env] ?? ['common']) {
    const h = hits.find(e => e[0].startsWith(`${p}/`));
    if (h) return getRecord(h[0]);
  }
  return hits[0] ? getRecord(hits[0][0]) : undefined;
}

/** tldr examples write placeholders as {{path/to/file}}; show them as <path/to/file>. */
export function displayExample(cmd: string): string {
  return cmd.replace(/\{\{\[([^\]|]+)\|[^\]]+\]\}\}/g, '$1').replace(/\{\{/g, '<').replace(/\}\}/g, '>');
}

/** Version sent to the explainer: alternatives collapsed, {{placeholders}} kept (the parsers understand them). */
export function explainableExample(cmd: string): string {
  return cmd.replace(/\{\{\[([^\]|]+)\|[^\]]+\]\}\}/g, '$1');
}
