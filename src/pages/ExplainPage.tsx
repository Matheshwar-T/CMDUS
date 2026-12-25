import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExplainView } from '../components/ExplainView';
import { explain } from '../engine/explain';
import { ENV_LABELS, type Environment } from '../engine/types';
import { useEnriched } from '../knowledge/useEnriched';
import { coreNames } from '../knowledge/core';
import { CATEGORIES, explainableExample, getRecord, loadManifest, pageEnv, type Manifest } from '../knowledge/library';
import { addHistory, uid, update, useWorkspace } from '../store';
import { CORE } from '../knowledge/core';
import { explanationToMarkdown } from '../markdown/export';

const EXAMPLES: [string, Environment | undefined][] = [
  ['ls -lah /home/user', undefined], ['grep -i "failed" auth.log | wc -l', undefined], ['tar -czf backup.tar.gz Documents/', undefined],
  ['docker run -it --rm ubuntu:24.04 bash', undefined], ['git log --oneline --graph', undefined], ['find . -type f -print0 | xargs -0 grep -l TODO', undefined],
  ['Get-Service | Where-Object {$_.Status -eq "Running"}', 'powershell'], ['ipconfig /all', 'cmd'], ['SELECT name FROM users WHERE active = 1;', 'sql'],
];
const ENVS = [['auto', 'Auto-detect'], ...Object.entries(ENV_LABELS)] as [Environment | 'auto', string][];

export default function ExplainPage() {
  const [params, setParams] = useSearchParams();
  const ws = useWorkspace();
  const [text, setText] = useState(params.get('c') ?? '');
  const [env, setEnv] = useState<Environment | 'auto'>((params.get('env') as Environment) || ws.defaultEnv);
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const deferred = useDeferredValue(text);
  const parsed = useMemo(() => explain(deferred, env === 'auto' ? undefined : env), [deferred, env]);
  const result = useEnriched(parsed, params.get('page'));

  useEffect(() => { const c = params.get('c'); if (c !== null) setText(c); const e = params.get('env'); if (e) setEnv(e as Environment); }, [params]);
  // A page without a command (from the Commands list) opens on the page's first example.
  useEffect(() => {
    const page = params.get('page');
    if (!page || params.get('c') !== null) return;
    let live = true;
    getRecord(page).then(r => { if (live && r?.examples[0]) { setText(explainableExample(r.examples[0].command)); setEnv(pageEnv(r.platform, r.name)); } }).catch(() => undefined);
    return () => { live = false; };
  }, [params]);
  useEffect(() => { loadManifest().then(setManifest).catch(() => setManifest(null)); }, []);
  // Record history after the user pauses typing.
  useEffect(() => {
    if (!deferred.trim()) return;
    const t = setTimeout(() => addHistory(deferred, result.env), 1500);
    return () => clearTimeout(t);
  }, [deferred, result.env]);

  const submit = () => setParams(text ? { c: text, ...(env !== 'auto' ? { env } : {}) } : {}, { replace: true });
  const bookmarked = ws.bookmarks.some(b => b.command === text);
  const multiline = text.includes('\n');
  const optionCount = CORE.reduce((n, c) => n + (c.options?.length ?? 0) + Object.values(c.subcommands ?? {}).reduce((m, s) => m + (s.options?.length ?? 0), 0), 0);

  return (
    <>
      <h1>Explain a command</h1>
      <p className="lede">Every command. Every argument. Explained. Paste a command, a script, or JSON, YAML, TOML, HTML, CSS, JavaScript, TypeScript, a Vue component, Nix, Lua, a vimrc, keys of Vim, an Arduino sketch, a .gitignore, .gitconfig or .tmux.conf, a unit file of systemd, a configuration of nginx, statements or a my.cnf of MySQL, commands or a redis.conf of Redis, Markdown or a regular expression; CMDUS breaks it into parts and explains each one. Nothing is executed.</p>
      <form onSubmit={e => { e.preventDefault(); submit(); }} className="stack">
        <label htmlFor="cmd" className="sr-only">Command</label>
        <textarea id="cmd" className="cmd-input" rows={multiline ? Math.min(12, text.split('\n').length + 1) : Math.min(4, Math.ceil(text.length / 60) || 1)} value={text} spellCheck={false} autoCapitalize="off" autoComplete="off"
          placeholder="e.g. tar -czf backup.tar.gz Documents/" onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !multiline) { e.preventDefault(); submit(); } }} aria-describedby="cmd-help" />
        <div className="row spread">
          <div className="row">
            <label htmlFor="env">Environment</label>
            <select id="env" value={env} onChange={e => setEnv(e.target.value as Environment | 'auto')}>
              {ENVS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            {env === 'auto' && text.trim() && <span className="chip" title={result.candidates.map(c => `${c.env}: ${c.reason}`).join('\n')}>Detected: {result.env}{result.candidates.length > 1 ? ` (also possible: ${result.candidates.slice(1).map(c => c.env).join(', ')})` : ''}</span>}
          </div>
          <div className="row">
            <button type="submit" className="primary">Explain</button>
            {text.trim() && <button type="button" aria-pressed={bookmarked} onClick={() => update(w => ({ ...w, bookmarks: bookmarked ? w.bookmarks.filter(b => b.command !== text) : [{ id: uid(), command: text, env: result.env, created: Date.now() }, ...w.bookmarks] }))}>{bookmarked ? '★ Saved' : '☆ Save'}</button>}
            {text && <button type="button" onClick={() => navigator.clipboard?.writeText(text)}>Copy</button>}
            {text.trim() && <button type="button" onClick={() => navigator.clipboard?.writeText(explanationToMarkdown(result))}>Copy as Markdown</button>}
          </div>
        </div>
        <p id="cmd-help" className="muted" style={{ fontSize: 13, margin: 0 }}>Enter explains a single line · Shift+Enter adds a line · Tab moves through components</p>
      </form>

      {result.secrets.length > 0 && <p className="note warn">This input appears to contain a secret ({result.secrets.map(s => s.kind).join(', ')}). It stays on this device, but consider rotating it if you pasted it anywhere else.</p>}

      {text.trim() ? <ExplainView key={`${result.env}:${deferred}`} result={result} enriched /> : (
        <>
          <h2>Try an example</h2>
          <div className="row">{EXAMPLES.map(([c, e]) => <button key={c} className="example" onClick={() => { setText(c); setEnv(e ?? 'auto'); }}>{c}</button>)}</div>
          {ws.bookmarks.length > 0 && <><h2>Saved commands</h2><div className="row">{ws.bookmarks.slice(0, 8).map(b => <button key={b.id} className="example" onClick={() => setText(b.command)}>{b.command}</button>)}</div></>}
          {ws.historyEnabled && ws.history.length > 0 && <><h2>Recent</h2><div className="row">{ws.history.slice(0, 8).map(h => <button key={h.at} className="example" onClick={() => setText(h.command)}>{h.command}</button>)}</div></>}
          <h2>Browse by category</h2>
          <div className="grid">
            {CATEGORIES.slice(0, 12).map(c => <Link key={c.id} className="card cat" to={`/commands?cat=${c.id}`}><span className="ico">{c.title.slice(0, 2)}</span>{c.title}</Link>)}
            <Link className="card cat" to="/commands"><span className="ico">+{CATEGORIES.length - 12}</span>All categories</Link>
          </div>
          <h2>What is installed</h2>
          <div className="grid">
            <div className="card stat"><b>{coreNames().length}</b>commands with option-level explanations</div>
            <div className="card stat"><b>{optionCount}</b>documented options and flags</div>
            <div className="card stat"><b>{manifest ? manifest.counts.uniqueNames.toLocaleString() : '…'}</b>command pages imported from tldr-pages</div>
            <div className="card stat"><b>{manifest ? manifest.counts.examples.toLocaleString() : '…'}</b>imported usage examples</div>
          </div>
          <p className="muted" style={{ fontSize: 13 }}>Counts are computed from the installed knowledge packs at load time.</p>
        </>
      )}
    </>
  );
}
