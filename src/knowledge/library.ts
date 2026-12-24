/**
 * Lazy access to imported knowledge packs served from /packs. The index is
 * fetched once on demand; full records live in per-letter shards.
 */
import categories from '../../data/categories.json';
import { collapse, wanted } from '../engine/enrich';
import type { Environment, Explanation } from '../engine/types';

export interface Example { description: string; command: string }
export interface LibraryRecord {
  id: string; name: string; description: string; url?: string; examples: Example[]; related: string[];
  platform: string; category: string | null;
  source: { repo: string; path: string; commit: string; sha256: string; license: string };
}
export type IndexEntry = [id: string, description: string, category: string];
export interface Category { id: string; title: string; group: string; commands?: string[]; prefixes?: string[]; platforms?: string[] }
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

let namesP: Promise<Map<string, string[]>> | null = null;
/** Page ids by command name. */
function pageNames(): Promise<Map<string, string[]>> {
  namesP ??= loadIndex().then(idx => {
    const m = new Map<string, string[]>();
    for (const [id] of idx) { const n = id.split('/')[1]; m.set(n, [...(m.get(n) ?? []), id]); }
    return m;
  }).catch(e => { namesP = null; throw e; });
  return namesP;
}

/** Imported pages that fill the gaps in an explanation. Local files only. */
export async function pagesFor(r: Explanation): Promise<LibraryRecord[]> {
  const want = wanted(r);
  if (!want.length) return [];
  const names = await pageNames();
  const pref = PLATFORM_PREF[r.env] ?? ['common'];
  const ids = want.flatMap(n => {
    const rank = (id: string) => { const k = pref.indexOf(id.split('/')[0]); return k < 0 ? pref.length : k; };
    return [...(names.get(n) ?? [])].sort((a, b) => rank(a) - rank(b)).slice(0, 1);
  });
  return (await Promise.all(ids.map(getRecord))).filter(x => x !== undefined);
}

/** tldr examples write placeholders as {{path/to/file}}; show them as <path/to/file>. */
export function displayExample(cmd: string): string {
  return cmd.replace(/\{\{\[([^\]|]+)\|[^\]]+\]\}\}/g, '$1').replace(/\{\{/g, '<').replace(/\}\}/g, '>');
}

/** Version sent to the explainer: alternatives collapsed, {{placeholders}} kept (the parsers understand them). */
export const explainableExample = collapse;

/** Shell to read a page's examples with. */
export const pageEnv = (platform: string, name: string): Environment => (platform !== 'windows' ? 'bash' : /^[A-Z][A-Za-z]+-/.test(name) ? 'powershell' : 'cmd');
