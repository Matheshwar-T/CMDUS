import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CORE } from '../knowledge/core';
import { CATEGORIES, displayExample, explainableExample, getRecord, pageEnv, type LibraryRecord } from '../knowledge/library';
import { update, useWorkspace } from '../store';
import { SpecReference } from '../components/SpecReference';
import { InlineMarkdown, Markdown } from '../components/Markdown';
import { downloadText, recordToMarkdown } from '../markdown/export';

export default function CommandDetail() {
  const { platform = '', name = '' } = useParams();
  const id = `${platform}/${name}`;
  const ws = useWorkspace();
  const [rec, setRec] = useState<LibraryRecord | null | undefined>(undefined);
  useEffect(() => { setRec(undefined); getRecord(id).then(r => setRec(r ?? null)).catch(() => setRec(null)); }, [id]);
  const specs = CORE.filter(c => c.name === name || c.aliases?.includes(name));
  const fav = ws.favorites.includes(id);
  const env = pageEnv(platform, rec?.name ?? name);

  if (rec === undefined) return <p className="muted">Loading…</p>;
  if (rec === null && !specs.length) return <><h1>{name}</h1><p>No page for <code>{id}</code> in the installed knowledge packs. <Link to={`/explain?c=${encodeURIComponent(name)}`}>Explain it structurally</Link>.</p></>;

  return (
    <>
      <p className="muted"><Link to="/commands">Commands</Link> / {platform}</p>
      <div className="row spread">
        <h1 className="mono">{rec?.name ?? name}</h1>
        <div className="row">
          <button aria-pressed={fav} onClick={() => update(w => ({ ...w, favorites: fav ? w.favorites.filter(f => f !== id) : [id, ...w.favorites] }))}>{fav ? '★ Favorite' : '☆ Favorite'}</button>
          <button onClick={() => navigator.clipboard?.writeText(recordToMarkdown(rec ?? null, specs, displayExample, ws.notes[id]))}>Copy as Markdown</button>
          <button onClick={() => downloadText(`${name}.md`, recordToMarkdown(rec ?? null, specs, displayExample, ws.notes[id]))}>Download .md</button>
          <Link className="btn primary" to={rec ? `/explain?page=${encodeURIComponent(id)}` : `/explain?c=${encodeURIComponent(name)}&env=${env}`}>Explain</Link>
        </div>
      </div>
      {rec && <p className="summary"><InlineMarkdown source={rec.description} /></p>}
      <div className="row">
        {rec && <span className="chip">platform: {rec.platform}</span>}
        {rec?.category && <Link className="chip" to={`/commands?cat=${rec.category}`}>{CATEGORIES.find(c => c.id === rec.category)?.title}</Link>}
        {specs.length > 0 && <span className="chip ok">curated options available</span>}
      </div>

      {rec && (
        <>
          <h2>Examples</h2>
          <div className="stack">
            {rec.examples.map((e, k) => (
              <div key={k}>
                <div className="muted" style={{ fontSize: 14 }}><InlineMarkdown source={e.description} /></div>
                <div className="ex-line">
                  <pre className="code">{displayExample(e.command)}</pre>
                  <Link className="btn" to={`/explain?c=${encodeURIComponent(explainableExample(e.command))}&env=${env}&page=${encodeURIComponent(id)}`} aria-label={`Explain: ${displayExample(e.command)}`}>Explain</Link>
                  <button onClick={() => navigator.clipboard?.writeText(displayExample(e.command))} aria-label="Copy example">Copy</button>
                </div>
              </div>
            ))}
          </div>
          {rec.related.length > 0 && <p>See also: {rec.related.map(r => <Link key={r} style={{ marginRight: 8 }} to={`/commands?q=${r}`} className="mono">{r}</Link>)}</p>}
        </>
      )}

      {specs.map(s => <SpecReference key={s.name + s.envs.join()} spec={s} />)}

      <h2>Notes</h2>
      <label htmlFor="note" className="sr-only">Personal note</label>
      <textarea id="note" rows={3} placeholder="Private note in Markdown, stored in this browser only" value={ws.notes[id] ?? ''} onChange={e => update(w => ({ ...w, notes: { ...w.notes, [id]: e.target.value } }))} />
      {ws.notes[id]?.trim() && <div className="card" aria-label="Note preview"><Markdown source={ws.notes[id]} /></div>}

      {rec && (
        <p className="muted" style={{ fontSize: 13, marginTop: 24 }}>
          Source: <a href={`https://github.com/${rec.source.repo}/blob/${rec.source.commit}/${rec.source.path}`} target="_blank" rel="noreferrer noopener">{rec.source.repo}/{rec.source.path}</a> at {rec.source.commit.slice(0, 10)}, licensed {rec.source.license} (tldr-pages contributors).
          {rec.url && <> Official documentation: <a href={rec.url} target="_blank" rel="noreferrer noopener">{rec.url}</a></>}
        </p>
      )}
    </>
  );
}
