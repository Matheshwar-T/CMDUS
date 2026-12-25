import { Link } from 'react-router-dom';
import type { CommandSpec, OptionSpec, SubSpec } from '../knowledge/schema';
import { InlineMarkdown } from './Markdown';

function Options({ options }: { options?: OptionSpec[] }) {
  if (!options?.length) return null;
  return (
    <table className="options">
      <thead><tr><th scope="col">Option</th><th scope="col">Meaning</th></tr></thead>
      <tbody>{options.map(o => <tr key={o.flags.join()}><td><code>{o.flags.join(', ')}{o.arg ? (o.attached === 'only' ? `<${o.arg}>` : ` <${o.arg}>`) : ''}</code></td><td><InlineMarkdown source={o.description} />{o.risks?.includes('data-loss') && <span className="chip danger" style={{ marginLeft: 6 }}>data loss</span>}</td></tr>)}</tbody>
    </table>
  );
}

function Sub({ name, sub, prefix, env }: { name: string; sub: SubSpec; prefix: string; env: string }) {
  return (
    <details>
      <summary className="mono">{prefix} {name}{sub.aliases ? <span className="muted"> (also {sub.aliases.join(', ')})</span> : null}</summary>
      <p><InlineMarkdown source={sub.description ?? ''} /> {sub.docs && <a href={sub.docs} target="_blank" rel="noreferrer noopener">Docs ↗</a>} <Link to={`/explain?c=${encodeURIComponent(`${prefix} ${name}`)}&env=${env}`}>Explain</Link></p>
      {sub.args?.length ? <p>Arguments: {sub.args.map(a => <code key={a.name} style={{ marginRight: 8 }}>{a.optional ? `[${a.name}]` : `<${a.name}>`}{a.variadic ? '…' : ''}</code>)}</p> : null}
      <Options options={sub.options} />
      {sub.subcommands && Object.entries(sub.subcommands).map(([n, s]) => <Sub key={n} name={n} sub={s} prefix={`${prefix} ${name}`} env={env} />)}
    </details>
  );
}

/** Manual-style reference generated from a curated command record. */
export function SpecReference({ spec }: { spec: CommandSpec }) {
  const env = spec.envs[0];
  return (
    <section>
      <h2>Reference <span className="muted" style={{ fontSize: 14 }}>({spec.implementation ?? spec.envs.join(', ')})</span></h2>
      <p><InlineMarkdown source={spec.description} /></p>
      {spec.synopsis && <><h3>Synopsis</h3><pre className="code">{spec.synopsis.join('\n')}</pre></>}
      {spec.args?.length ? <><h3>Arguments</h3><table><tbody>{spec.args.map(a => <tr key={a.name}><td><code>{a.name}</code>{a.variadic ? '…' : ''}{a.optional ? <span className="muted"> optional</span> : ''}</td><td><InlineMarkdown source={a.description ?? ''} /></td></tr>)}</tbody></table>{spec.args.filter(a => a.values).map(a => <details key={a.name}><summary>Common {a.name}</summary><table><tbody>{Object.entries(a.values!).map(([k, v]) => <tr key={k}><td><code>{k}</code></td><td><InlineMarkdown source={typeof v === 'string' ? v : v.description} /></td></tr>)}</tbody></table></details>)}</> : null}
      {spec.options?.length ? <><h3>Options</h3><Options options={spec.options} /></> : null}
      {spec.subcommands && <><h3>Subcommands</h3>{Object.entries(spec.subcommands).map(([n, s]) => <Sub key={n} name={n} sub={s} prefix={spec.name} env={env} />)}</>}
      {spec.modules && <><h3>Modules</h3>{Object.entries(spec.modules).map(([n, s]) => <Sub key={n} name={n} sub={s} prefix={`${spec.name} -m`} env={env} />)}</>}
      {spec.examples?.length ? <><h3>Examples</h3>{spec.examples.map(e => <div key={e.command} className="stack"><div className="muted"><InlineMarkdown source={e.description} /></div><div className="ex-line"><pre className="code">{e.command}{e.output ? `\n\n# illustrative output\n${e.output}` : ''}</pre><Link className="btn" to={`/explain?c=${encodeURIComponent(e.command)}&env=${env}`}>Explain</Link></div></div>)}</> : null}
      {spec.privileges && <p className="note warn">Privileges: {spec.privileges}</p>}
      {spec.mistakes?.map(m => <p key={m} className="note">Common mistake: {m}</p>)}
      {spec.related?.length ? <p>Related: {spec.related.map(r => <Link key={r} className="mono" style={{ marginRight: 8 }} to={`/manuals/${r}`}>{r}</Link>)}</p> : null}
      <p className="muted" style={{ fontSize: 13 }}>Platforms: {spec.platforms.join(', ')} · Shells: {spec.envs.join(', ')} · Source: {spec.verification.source} · Verified {spec.verification.lastVerified}{spec.docs && <> · <a href={spec.docs} target="_blank" rel="noreferrer noopener">Official documentation ↗</a></>}</p>
    </section>
  );
}
