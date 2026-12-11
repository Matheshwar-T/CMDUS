import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { uid, update, useWorkspace, validate, type SavedCommand } from '../store';
import { InlineMarkdown, Markdown } from '../components/Markdown';
import { downloadText, workspaceToMarkdown } from '../markdown/export';

export default function WorkspacePage() {
  const ws = useWorkspace();
  const [msg, setMsg] = useState('');
  const [custom, setCustom] = useState({ command: '', note: '', collection: '' });
  const [sheet, setSheet] = useState({ title: '', body: '' });
  const [filter, setFilter] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const collections = [...new Set([...ws.bookmarks, ...ws.custom].map(b => b.collection).filter(Boolean))] as string[];

  const exportData = () => {
    const blob = new Blob([JSON.stringify(ws, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cmdus-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importData = async (f: File) => {
    try {
      if (f.size > 5_000_000) throw new Error('File is larger than 5 MB.');
      const data = validate(JSON.parse(await f.text()));
      update(w => ({ ...w, ...data }));
      setMsg('Workspace imported.');
    } catch (e) { setMsg(`Import failed: ${(e as Error).message}`); }
  };
  const row = (b: SavedCommand, list: 'bookmarks' | 'custom') => (
    <tr key={b.id}>
      <td><Link className="mono" to={`/explain?c=${encodeURIComponent(b.command)}${b.env ? `&env=${b.env}` : ''}`}>{b.command}</Link>{b.note && <div className="muted"><InlineMarkdown source={b.note} /></div>}</td>
      <td><input aria-label="Collection" placeholder="collection" value={b.collection ?? ''} list="collections" onChange={e => update(w => ({ ...w, [list]: w[list].map(x => (x.id === b.id ? { ...x, collection: e.target.value } : x)) }))} style={{ width: 140 }} /></td>
      <td><button onClick={() => update(w => ({ ...w, [list]: w[list].filter(x => x.id !== b.id) }))} aria-label={`Remove ${b.command}`}>Remove</button></td>
    </tr>
  );
  const show = (b: SavedCommand) => !filter || b.collection === filter;

  return (
    <>
      <h1>Workspace</h1>
      <p className="lede">Your saved commands, notes and sheets. Stored only in this browser; no account.</p>
      <datalist id="collections">{collections.map(c => <option key={c} value={c} />)}</datalist>
      {collections.length > 0 && <div className="row"><label htmlFor="col">Collection</label><select id="col" value={filter} onChange={e => setFilter(e.target.value)}><option value="">All</option>{collections.map(c => <option key={c}>{c}</option>)}</select></div>}

      <h2>Bookmarks ({ws.bookmarks.length})</h2>
      {ws.bookmarks.length ? <table><tbody>{ws.bookmarks.filter(show).map(b => row(b, 'bookmarks'))}</tbody></table> : <p className="muted">Save commands from the explainer with ☆ Save.</p>}

      <h2>Custom commands, aliases and functions ({ws.custom.length})</h2>
      <form className="row" onSubmit={e => { e.preventDefault(); if (!custom.command.trim()) return; update(w => ({ ...w, custom: [{ id: uid(), created: Date.now(), ...custom }, ...w.custom] })); setCustom({ command: '', note: '', collection: '' }); }}>
        <input aria-label="Command" className="mono" placeholder="alias ll='ls -lah'" value={custom.command} onChange={e => setCustom(c => ({ ...c, command: e.target.value }))} style={{ flex: '2 1 240px' }} />
        <input aria-label="Description" placeholder="what it does (Markdown)" value={custom.note} onChange={e => setCustom(c => ({ ...c, note: e.target.value }))} style={{ flex: '1 1 160px' }} />
        <button type="submit">Add</button>
      </form>
      {ws.custom.length > 0 && <table><tbody>{ws.custom.filter(show).map(b => row(b, 'custom'))}</tbody></table>}

      <h2>Favorites ({ws.favorites.length})</h2>
      {ws.favorites.length ? <div className="row">{ws.favorites.map(f => <Link key={f} className="chip" to={`/commands/${f}`}>{f}</Link>)}</div> : <p className="muted">Mark commands as favorites from their library page.</p>}

      <h2>Notes ({Object.values(ws.notes).filter(Boolean).length})</h2>
      {Object.entries(ws.notes).filter(([, v]) => v).map(([k, v]) => <div key={k} className="card"><Link className="mono" to={`/commands/${k}`}>{k}</Link><Markdown source={v} /></div>)}

      <h2>Custom cheat sheets ({ws.sheets.length})</h2>
      <form className="stack" onSubmit={e => { e.preventDefault(); if (!sheet.title.trim()) return; update(w => ({ ...w, sheets: [{ id: `my-${uid()}`, created: Date.now(), ...sheet }, ...w.sheets] })); setSheet({ title: '', body: '' }); }}>
        <input aria-label="Sheet title" placeholder="Title" value={sheet.title} onChange={e => setSheet(s => ({ ...s, title: e.target.value }))} />
        <textarea aria-label="Sheet body in Markdown" rows={6} placeholder={"## Section\n\n```sh\nls -lah\n```\n\n- **Tip:** notes in Markdown"} value={sheet.body} onChange={e => setSheet(s => ({ ...s, body: e.target.value }))} />
        <div><button type="submit">Create sheet</button></div>
      </form>
      {ws.sheets.map(s => <p key={s.id}><Link to={`/cheatsheets/${s.id}`}>{s.title}</Link> <button onClick={() => update(w => ({ ...w, sheets: w.sheets.filter(x => x.id !== s.id) }))}>Delete</button></p>)}

      <h2>History {ws.historyEnabled ? `(${ws.history.length})` : '(off)'}</h2>
      <div className="row">
        <label style={{ color: 'var(--text)' }}><input type="checkbox" checked={ws.historyEnabled} onChange={e => update(w => ({ ...w, historyEnabled: e.target.checked }))} /> Keep history</label>
        <button onClick={() => update(w => ({ ...w, history: [] }))} disabled={!ws.history.length}>Clear history</button>
      </div>
      <ul>{ws.history.slice(0, 30).map(h => <li key={h.at}><Link className="mono" to={`/explain?c=${encodeURIComponent(h.command)}&env=${h.env}`}>{h.command}</Link> <span className="muted">{new Date(h.at).toLocaleString()}</span></li>)}</ul>

      <h2>Import and export</h2>
      <div className="row">
        <button onClick={exportData}>Export JSON</button>
        <button onClick={() => downloadText(`cmdus-workspace-${new Date().toISOString().slice(0, 10)}.md`, workspaceToMarkdown(ws))}>Export Markdown</button>
        <button onClick={() => file.current?.click()}>Import JSON</button>
        <input ref={file} type="file" accept="application/json" hidden onChange={e => e.target.files?.[0] && importData(e.target.files[0])} />
        {msg && <span role="status">{msg}</span>}
      </div>
    </>
  );
}
