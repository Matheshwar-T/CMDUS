import { Fragment, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import sheets from '../../data/cheatsheets.json';
import { useWorkspace } from '../store';
import { InlineMarkdown, Markdown } from '../components/Markdown';
import { downloadText, sheetToMarkdown, type SheetBlock, type SheetLike } from '../markdown/export';

type Sheet = SheetLike & { id: string; category: string };
const SHEETS = sheets as Sheet[];
const explainLink = (c: string, env: string) => `/explain?c=${encodeURIComponent(c)}&env=${env}`;
const isShell = (env?: string) => ['bash', 'powershell', 'cmd', 'sql'].includes(env ?? '');

/** Sheets made before Markdown support were one command per line: show those as a shell block. */
const legacySheet = (body: string) => (/^(#|```|[-*] |\d+\. |>|\|)/m.test(body) ? body : '```sh\n' + body + '\n```');

function CodeBlock({ code, env, whole }: { code: string; env?: string; whole?: boolean }) {
  // Lines of YAML, CSS or a multi-line `if` make no sense alone, so those blocks are explained as one piece.
  const parts = whole || !isShell(env) ? [code] : code.split('\n');
  return (
    <div className="stack">
      {parts.map((part, k) => (
        <div key={k} className="ex-line">
          <pre className="code" style={parts.length > 1 ? { padding: '4px 10px' } : undefined}>{part}</pre>
          {env && part.trim() && !(parts.length > 1 && part.startsWith('#')) && <Link className="btn small" to={explainLink(part, env)} aria-label={`Explain ${part.split('\n')[0]}`}>Explain</Link>}
          <button className="small" onClick={() => navigator.clipboard?.writeText(part)} aria-label={`Copy ${part.split('\n')[0]}`}>Copy</button>
        </div>
      ))}
    </div>
  );
}

/** Rows that are code link to the explainer; the rest (keys, variables) open a written note. */
function TableBlock({ b }: { b: Extract<SheetBlock, { type: 'table' }> }) {
  const [open, setOpen] = useState<number[]>([]);
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{b.head.map(h => <th key={h} scope="col">{h}</th>)}<th><span className="sr-only">Explain</span></th></tr></thead>
        <tbody>{b.rows.map((r, i) => (
          <Fragment key={i}>
            <tr>
              {r.map((c, j) => <td key={j}>{j === 0 || j === b.col ? <code>{c}</code> : <InlineMarkdown source={c} />}</td>)}
              <td className="act">{b.env
                ? <Link className="btn small" to={explainLink(r[b.col ?? 0], b.env)} aria-label={`Explain ${r[b.col ?? 0]}`}>Explain</Link>
                : b.notes && <button className="small" aria-expanded={open.includes(i)} aria-label={`Explain ${r[0]}`} onClick={() => setOpen(o => (o.includes(i) ? o.filter(x => x !== i) : [...o, i]))}>Explain</button>}</td>
            </tr>
            {b.notes && open.includes(i) && <tr><td colSpan={r.length + 1} className="row-note"><InlineMarkdown source={b.notes[i]} /></td></tr>}
          </Fragment>
        ))}</tbody>
      </table>
    </div>
  );
}

function render(b: SheetBlock, env?: string, k?: number) {
  if (b.type === 'code') return <CodeBlock key={k} code={b.code} env={env} whole={b.whole} />;
  if (b.type === 'table') return <TableBlock key={k} b={b} />;
  return <p key={k} className={b.type === 'text' ? '' : `note ${b.type === 'warning' ? 'warn' : ''}`}>{b.type === 'tip' ? 'Tip: ' : b.type === 'warning' ? 'Warning: ' : ''}<InlineMarkdown source={b.text} /></p>;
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

  if (custom) return <><p><Link to="/cheatsheets">Cheat Sheets</Link></p><h1>{custom.title}</h1><div className="row"><span className="chip">custom</span><button onClick={() => navigator.clipboard?.writeText(`# ${custom.title}\n\n${custom.body}`)}>Copy as Markdown</button><button onClick={() => downloadText(`${custom.id}.md`, `# ${custom.title}\n\n${custom.body}\n`)}>Download .md</button></div><Markdown source={legacySheet(custom.body)} /></>;
  if (sheet) {
    return (
      <>
        <p className="muted"><Link to="/cheatsheets">Cheat Sheets</Link> / {sheet.category}</p>
        <h1>{sheet.title}</h1>
        <p className="lede"><InlineMarkdown source={sheet.intro} /></p>
        <div className="row" style={{ marginBottom: 12 }}><button onClick={() => navigator.clipboard?.writeText(sheetToMarkdown(sheet))}>Copy as Markdown</button><button onClick={() => downloadText(`${sheet.id}.md`, sheetToMarkdown(sheet))}>Download .md</button></div>
        <nav aria-label="Sections" className="row" style={{ marginBottom: 16 }}>{sheet.sections.map(s => <a key={s.title} className="chip" href={`#s-${s.title}`} onClick={e => { e.preventDefault(); document.getElementById(`s-${s.title}`)?.scrollIntoView(); }}>{s.title}</a>)}</nav>
        <div className="sheet">
          {sheet.sections.map(s => (
            <section key={s.title} id={`s-${s.title}`} className="card stack">
              <h2 style={{ margin: 0 }}>{s.title}</h2>
              {s.blocks.map((b, k) => render(b, s.env ?? sheet.env, k))}
            </section>
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      <h1>Cheat Sheets</h1>
      <p className="lede">{SHEETS.length} built-in references{ws.sheets.length ? ` and ${ws.sheets.length} of your own` : ''}. Every command, snippet and table row has an Explain button.</p>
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
