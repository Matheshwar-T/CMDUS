import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import sheets from '../../data/cheatsheets.json';
import { useWorkspace } from '../store';

type Block =
  | { type: 'code'; code: string }
  | { type: 'text' | 'tip' | 'warning'; text: string }
  | { type: 'table'; head: string[]; rows: string[][] };
interface Sheet { id: string; title: string; category: string; env?: string; intro: string; sections: { title: string; blocks: Block[] }[] }
const SHEETS = sheets as Sheet[];

function CodeBlock({ code, env }: { code: string; env?: string }) {
  return (
    <div className="stack">
      {code.split('\n').map((line, k) => (
        <div key={k} className="ex-line">
          <pre className="code" style={{ padding: '4px 10px' }}>{line}</pre>
          {env && !line.startsWith('#') && line.trim() && <Link className="btn" style={{ padding: '2px 8px', fontSize: 12 }} to={`/explain?c=${encodeURIComponent(line)}&env=${env}`} aria-label={`Explain ${line}`}>Explain</Link>}
          <button style={{ padding: '2px 8px', fontSize: 12 }} onClick={() => navigator.clipboard?.writeText(line)} aria-label={`Copy ${line}`}>Copy</button>
        </div>
      ))}
    </div>
  );
}

function render(b: Block, env?: string, k?: number) {
  if (b.type === 'code') return <CodeBlock key={k} code={b.code} env={env} />;
  if (b.type === 'table') return <table key={k}><thead><tr>{b.head.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{j === 0 ? <code>{c}</code> : c}</td>)}</tr>)}</tbody></table>;
  return <p key={k} className={b.type === 'text' ? '' : `note ${b.type === 'warning' ? 'warn' : ''}`}>{b.type === 'tip' ? 'Tip: ' : b.type === 'warning' ? 'Warning: ' : ''}{b.text}</p>;
}

export default function CheatsPage() {
  const { id } = useParams();
  const ws = useWorkspace();
  const [q, setQ] = useState('');
  const sheet = SHEETS.find(s => s.id === id);
  const custom = ws.sheets.find(s => s.id === id);
  const list = useMemo(() => {
    const t = q.toLowerCase();
    return SHEETS.filter(s => !t || s.title.toLowerCase().includes(t) || JSON.stringify(s.sections).toLowerCase().includes(t));
  }, [q]);

  if (custom) return <><p><Link to="/cheatsheets">Cheat Sheets</Link></p><h1>{custom.title}</h1><p className="chip">custom</p><CodeBlock code={custom.body} env="bash" /></>;
  if (sheet) {
    return (
      <>
        <p className="muted"><Link to="/cheatsheets">Cheat Sheets</Link> / {sheet.category}</p>
        <h1>{sheet.title}</h1>
        <p className="lede">{sheet.intro}</p>
        <nav aria-label="Sections" className="row" style={{ marginBottom: 16 }}>{sheet.sections.map(s => <a key={s.title} className="chip" href={`#s-${s.title}`} onClick={e => { e.preventDefault(); document.getElementById(`s-${s.title}`)?.scrollIntoView(); }}>{s.title}</a>)}</nav>
        <div className="sheet">
          {sheet.sections.map(s => (
            <section key={s.title} id={`s-${s.title}`} className="card stack">
              <h2 style={{ margin: 0 }}>{s.title}</h2>
              {s.blocks.map((b, k) => render(b, sheet.env, k))}
            </section>
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      <h1>Cheat Sheets</h1>
      <p className="lede">{SHEETS.length} built-in references{ws.sheets.length ? ` and ${ws.sheets.length} of your own` : ''}. Command lines link straight to the explainer.</p>
      <label htmlFor="cs-q" className="sr-only">Search cheat sheets</label>
      <input id="cs-q" type="search" placeholder="Search cheat sheets" value={q} onChange={e => setQ(e.target.value)} style={{ width: '100%', maxWidth: 420 }} />
      <div className="grid" style={{ marginTop: 16 }}>
        {list.map(s => <Link key={s.id} className="card" to={`/cheatsheets/${s.id}`}><strong>{s.title}</strong><div className="muted" style={{ fontSize: 13 }}>{s.category} · {s.sections.length} sections</div></Link>)}
        {ws.sheets.map(s => <Link key={s.id} className="card" to={`/cheatsheets/${s.id}`}><strong>{s.title}</strong><div className="muted" style={{ fontSize: 13 }}>custom</div></Link>)}
      </div>
      <p className="muted" style={{ marginTop: 16 }}>Create your own sheets in the <Link to="/workspace">Workspace</Link>.</p>
    </>
  );
}

export const SHEET_COUNT = SHEETS.length;
