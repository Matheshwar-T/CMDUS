import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CATEGORIES, loadIndex, type IndexEntry } from '../knowledge/library';
import { useWorkspace } from '../store';
import { InlineMarkdown } from '../components/Markdown';

const ROW = 40;
const PLATFORMS = ['all', 'common', 'linux', 'macos', 'windows', 'android', 'bsd', 'cisco-ios', 'dos', 'sunos'];

function VirtualList({ items }: { items: IndexEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const height = 560;
  const first = Math.max(0, Math.floor(top / ROW) - 5);
  const last = Math.min(items.length, first + Math.ceil(height / ROW) + 10);
  useEffect(() => { ref.current?.scrollTo(0, 0); setTop(0); }, [items]);
  return (
    <div className="list" ref={ref} style={{ height: Math.min(height, items.length * ROW + 2) }} onScroll={e => setTop(e.currentTarget.scrollTop)} role="list" aria-label={`${items.length} commands`}>
      <div style={{ height: items.length * ROW }}>
        {items.slice(first, last).map((e, k) => {
          const [platform, name] = e[0].split('/');
          return (
            <div role="listitem" key={e[0]} className="list-row" style={{ top: (first + k) * ROW, height: ROW }}>
              <Link to={`/commands/${e[0]}`} className="list-main">
                <span className="mono" style={{ color: 'var(--accent)' }}>{name}</span>
                <span className="chip">{platform}</span>
                <span className="desc"><InlineMarkdown source={e[1]} /></span>
              </Link>
              <Link className="btn small" to={`/explain?page=${encodeURIComponent(e[0])}`} aria-label={`Explain ${name}`}>Explain</Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CommandsPage() {
  const [params, setParams] = useSearchParams();
  const ws = useWorkspace();
  const [index, setIndex] = useState<IndexEntry[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState(params.get('q') ?? '');
  const cat = params.get('cat') ?? '';
  const platform = params.get('platform') ?? 'all';
  const letter = params.get('letter') ?? '';
  const [debounced, setDebounced] = useState(q);
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 150); return () => clearTimeout(t); }, [q]);
  useEffect(() => { loadIndex().then(ix => setIndex([...ix].sort((a, b) => { const n = (e: IndexEntry) => e[0].split('/').pop()!; return n(a).localeCompare(n(b)) || (a[0].startsWith('common/') ? -1 : b[0].startsWith('common/') ? 1 : a[0].localeCompare(b[0])); }))).catch(e => setError(String(e))); }, []);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    index?.forEach(e => { if (e[2]) m[e[2]] = (m[e[2]] ?? 0) + 1; });
    return m;
  }, [index]);

  const filtered = useMemo(() => {
    if (!index) return [];
    const term = debounced.trim().toLowerCase();
    let list = index.filter(e => (!cat || e[2] === cat) && (platform === 'all' || e[0].startsWith(`${platform}/`)) && (!letter || e[0].split('/')[1].startsWith(letter)));
    if (term) {
      const scored = list.map(e => {
        const name = e[0].split('/')[1];
        const s = name === term ? 0 : name.startsWith(term) ? 1 : name.includes(term) ? 2 : e[1].toLowerCase().includes(term) ? 3 : 9;
        return [s, e] as const;
      }).filter(([s]) => s < 9);
      scored.sort((a, b) => a[0] - b[0] || a[1][0].localeCompare(b[1][0]));
      list = scored.map(([, e]) => e);
    }
    return list;
  }, [index, debounced, cat, platform, letter]);

  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };
  const groups = [...new Set(CATEGORIES.map(c => c.group))];

  return (
    <>
      <h1>Commands</h1>
      <p className="lede">Browse {index ? index.length.toLocaleString() : '…'} command pages imported from tldr-pages (CC BY 4.0), plus curated option-level knowledge used by the explainer.</p>
      {error && <p className="note warn">Could not load the command index: {error}</p>}
      <div className="row">
        <label htmlFor="q" className="sr-only">Search commands</label>
        <input id="q" type="search" placeholder="Search name or description" value={q} onChange={e => { setQ(e.target.value); set('q', e.target.value); }} style={{ flex: '1 1 260px' }} />
        <label htmlFor="plat">Platform</label>
        <select id="plat" value={platform} onChange={e => set('platform', e.target.value === 'all' ? '' : e.target.value)}>{PLATFORMS.map(p => <option key={p}>{p}</option>)}</select>
        <span className="muted">{filtered.length.toLocaleString()} shown</span>
      </div>
      <div className="row" style={{ marginTop: 10, gap: 4 }} aria-label="Alphabetical">
        {'abcdefghijklmnopqrstuvwxyz'.split('').map(l => <button key={l} className="ghost mono" style={{ padding: '2px 6px' }} aria-pressed={letter === l} onClick={() => set('letter', letter === l ? '' : l)}>{l}</button>)}
      </div>
      {(cat || letter || platform !== 'all') && <p><button onClick={() => setParams({}, { replace: true })}>Clear filters</button> {cat && <span className="chip">category: {CATEGORIES.find(c => c.id === cat)?.title}</span>}</p>}
      <div style={{ marginTop: 12 }}>{index ? <VirtualList items={filtered} /> : !error && <p className="muted">Loading index…</p>}</div>
      {ws.favorites.length > 0 && <><h2>Favorites</h2><div className="row">{ws.favorites.map(f => <Link key={f} className="chip" to={`/commands/${f}`}>{f}</Link>)}</div></>}
      <h2>Categories</h2>
      <p className="muted" style={{ marginTop: -4 }}>Category membership comes from the curated list in data/categories.json; {Object.values(counts).reduce((a, b) => a + b, 0).toLocaleString()} imported pages are categorized so far.</p>
      {groups.map(g => (
        <section key={g}>
          <h3>{g}</h3>
          <div className="grid">
            {CATEGORIES.filter(c => c.group === g).map(c => (
              <button key={c.id} className={`card cat ${cat === c.id ? 'active' : ''}`} aria-pressed={cat === c.id} onClick={() => { set('cat', cat === c.id ? '' : c.id); window.scrollTo({ top: 0 }); }}>
                <span className="ico" aria-hidden="true">{c.title.replace(/[^A-Za-z]/g, '').slice(0, 2)}</span>
                <span style={{ textAlign: 'left' }}>{c.title}<small>{counts[c.id] ?? 0} pages</small></span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
