import { useEffect, useState } from 'react';
import { loadManifest, type Manifest } from '../knowledge/library';
import { resetWorkspace, update, useWorkspace, type Workspace } from '../store';
import { ENV_LABELS } from '../engine/types';

async function cacheInfo() {
  if (!('caches' in window)) return null;
  const names = await caches.keys();
  let entries = 0;
  for (const n of names) entries += (await (await caches.open(n)).keys()).length;
  const est = navigator.storage?.estimate ? await navigator.storage.estimate() : undefined;
  return { names, entries, usage: est?.usage ?? 0 };
}

export default function SettingsPage() {
  const ws = useWorkspace();
  const [m, setM] = useState<Manifest | null>(null);
  const [cache, setCache] = useState<Awaited<ReturnType<typeof cacheInfo>>>(null);
  const [status, setStatus] = useState('');
  const refresh = () => cacheInfo().then(setCache);
  useEffect(() => { loadManifest().then(setM).catch(() => setM(null)); refresh(); }, []);

  const downloadPack = async () => {
    setStatus('Downloading…');
    try {
      const keys = 'abcdefghijklmnopqrstuvwxyz0123456789_'.split('');
      const c = await caches.open('cmdus-packs');
      const base = `${import.meta.env.BASE_URL}packs/tldr/`;
      let ok = 0;
      for (const k of keys) { const r = await fetch(`${base}shard-${k}.json`); if (r.ok) { await c.put(r.url, r); ok++; } }
      await c.add(`${base}index.json`); await c.add(`${base}manifest.json`);
      setStatus(`Saved ${ok} shards for offline use.`);
    } catch (e) { setStatus(`Failed: ${(e as Error).message}`); }
    refresh();
  };
  const removePack = async () => { await caches.delete('cmdus-packs'); setStatus('Offline copy of the imported pack removed. It is fetched again when needed.'); refresh(); };

  return (
    <>
      <h1>Settings</h1>
      <h2>Appearance</h2>
      <div className="row" role="radiogroup" aria-label="Theme">
        {(['system', 'light', 'dark'] as Workspace['theme'][]).map(t => <button key={t} role="radio" aria-checked={ws.theme === t} aria-pressed={ws.theme === t} onClick={() => update(w => ({ ...w, theme: t }))}>{t}</button>)}
      </div>
      <h2>Explainer</h2>
      <div className="row"><label htmlFor="denv">Default environment</label>
        <select id="denv" value={ws.defaultEnv} onChange={e => update(w => ({ ...w, defaultEnv: e.target.value as Workspace['defaultEnv'] }))}>{['auto', ...Object.keys(ENV_LABELS)].map(v => <option key={v}>{v}</option>)}</select></div>
      <h2>Privacy</h2>
      <ul>
        <li>Commands are parsed in this browser and never executed or uploaded.</li>
        <li>No telemetry, analytics or third-party requests. Fonts and data are served from this site.</li>
        <li>No AI service is used. Unknown commands are marked as unknown instead of guessed.</li>
      </ul>
      <label style={{ color: 'var(--text)' }}><input type="checkbox" checked={ws.historyEnabled} onChange={e => update(w => ({ ...w, historyEnabled: e.target.checked }))} /> Keep command history</label>
      <h2>Knowledge packs</h2>
      <table><tbody>
        <tr><td>Curated core (bundled)</td><td>Option-level explanations; always offline.</td></tr>
        <tr><td>tldr-pages {m ? `@ ${m.version}` : ''}</td><td>{m ? `${m.counts.commands.toLocaleString()} pages, ${m.counts.examples.toLocaleString()} examples · ${m.license}` : 'not loaded'}</td></tr>
      </tbody></table>
      <div className="row" style={{ marginTop: 10 }}>
        <button onClick={downloadPack}>Download imported pack for offline use</button>
        <button onClick={removePack}>Remove offline copy</button>
        {status && <span role="status">{status}</span>}
      </div>
      {cache && <p className="muted">Caches: {cache.names.join(', ') || 'none'} · {cache.entries} entries · ~{(cache.usage / 1048576).toFixed(1)} MB used by this site.</p>}
      <h2>Reset</h2>
      <button onClick={() => { if (confirm('Delete all bookmarks, notes, history and settings stored by CMDUS in this browser? This cannot be undone.')) resetWorkspace(); }}>Delete all local data</button>
    </>
  );
}
