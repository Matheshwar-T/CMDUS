import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SpecReference } from '../components/SpecReference';
import { CORE } from '../knowledge/core';

export default function ManualsPage() {
  const { name } = useParams();
  const [q, setQ] = useState('');
  const matches = CORE.filter(c => c.name === name || c.aliases?.includes(name ?? ''));
  const list = useMemo(() => {
    const t = q.toLowerCase();
    return CORE.filter(c => !t || c.name.toLowerCase().includes(t) || c.description.toLowerCase().includes(t) || (c.options ?? []).some(o => o.flags.some(f => f.toLowerCase() === t) || o.description.toLowerCase().includes(t)));
  }, [q]);

  if (name) {
    return (
      <>
        <p className="muted"><Link to="/manuals">Manuals</Link></p>
        <h1 className="mono">{name}</h1>
        {matches.length ? matches.map(s => <SpecReference key={s.name + s.envs.join()} spec={s} />) : <p>No curated manual for <code>{name}</code>. Try the <Link to={`/commands?q=${encodeURIComponent(name)}`}>command library</Link>, which has imported examples for many more commands.</p>}
      </>
    );
  }
  return (
    <>
      <h1>Manuals</h1>
      <p className="lede">{CORE.length} curated manual records, written for CMDUS from each tool's official documentation (linked on every page). Multiple implementations are kept separate, such as <code>cd</code> in Bash and in CMD.</p>
      <label htmlFor="m-q" className="sr-only">Search manuals, including option names</label>
      <input id="m-q" type="search" placeholder="Search name, description or option (e.g. --recursive)" value={q} onChange={e => setQ(e.target.value)} style={{ width: '100%', maxWidth: 460 }} />
      <table style={{ marginTop: 16 }}>
        <thead><tr><th scope="col">Name</th><th scope="col">Implementation</th><th scope="col">Description</th></tr></thead>
        <tbody>{list.map(c => <tr key={c.name + c.envs.join()}><td><Link className="mono" to={`/manuals/${encodeURIComponent(c.name)}`}>{c.name}</Link></td><td className="muted">{c.implementation}</td><td>{c.title}</td></tr>)}</tbody>
      </table>
    </>
  );
}
