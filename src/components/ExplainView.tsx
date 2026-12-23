import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Explanation, RiskTag, SyntaxNode } from '../engine/types';
import { useEnriched } from '../knowledge/useEnriched';
import { InlineMarkdown } from './Markdown';

const KIND_LABEL: Partial<Record<SyntaxNode['kind'], string>> = {
  program: 'program', subcommand: 'subcommand', option: 'option', 'option-value': 'value', argument: 'argument', path: 'path', url: 'URL',
  operator: 'operator', pipe: 'pipe', redirect: 'redirection', variable: 'variable', assignment: 'assignment', substitution: 'substitution',
  string: 'string', keyword: 'keyword', comment: 'comment', glob: 'pattern', number: 'number', placeholder: 'placeholder', scriptblock: 'script block',
  clause: 'clause', identifier: 'identifier', unknown: 'unknown', 'path-part': 'path part',
};
export const RISK_TEXT: Record<RiskTag, { label: string; tone: string; text: string }> = {
  'read-only': { label: 'Read-only', tone: 'ok', text: 'Reads information without changing files or settings (based on documented behavior).' },
  network: { label: 'Network', tone: '', text: 'Connects to other machines or the internet.' },
  'file-modification': { label: 'Modifies files', tone: 'warn', text: 'Creates, overwrites or changes files.' },
  'system-modification': { label: 'Modifies system', tone: 'warn', text: 'Changes system state, services, containers or devices.' },
  elevated: { label: 'Elevated privileges', tone: 'danger', text: 'Runs with administrator/root rights.' },
  'data-loss': { label: 'Possible data loss', tone: 'danger', text: 'Can delete or overwrite data permanently.' },
  privacy: { label: 'Privacy-sensitive', tone: 'danger', text: 'Contains or exposes credentials or private data.' },
  unknown: { label: 'Unknown effects', tone: 'warn', text: 'Part of this command is not in the knowledge packs, so its effects are not known.' },
};
const CONF_TEXT: Record<SyntaxNode['confidence'], string> = { verified: 'from documentation', tldr: 'from tldr-pages', structural: 'syntax only', inferred: 'inferred', unknown: 'not documented' };

function Token({ n, active, dimmed, onPick }: { n: SyntaxNode; active: boolean; dimmed: boolean; onPick: (id: string) => void }) {
  return (
    <button
      type="button"
      className={`tok k-${n.kind} ${n.confidence === 'unknown' ? 'unk' : ''} ${active ? 'active' : ''} ${dimmed ? 'dim' : ''}`}
      data-node={n.id}
      aria-pressed={active}
      aria-label={`${KIND_LABEL[n.kind] ?? n.kind} ${n.raw}`}
      onClick={() => { onPick(n.id); document.querySelector<HTMLElement>(`.ex-card[data-node="${n.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }}
      onFocus={() => onPick(n.id)}
      onMouseEnter={() => onPick(n.id)}
    >{n.raw}</button>
  );
}

function Children({ nodes, onPick, active }: { nodes: SyntaxNode[]; onPick: (id: string) => void; active: string | null }) {
  if (!nodes.length) return null;
  return (
    <div className="children">
      {nodes.map(c => (
        <div key={c.id} className={`child k-${c.kind}`} onMouseEnter={() => onPick(c.id)}>
          <code>{c.raw}</code> <span className="muted" style={{ fontSize: 12 }}>{KIND_LABEL[c.kind]}{c.confidence !== 'verified' ? ` · ${CONF_TEXT[c.confidence]}` : ''}</span>
          <span style={{ color: 'var(--text)', fontWeight: active === c.id ? 600 : 400 }}> <InlineMarkdown source={c.explanation ?? ''} /></span>
          <Children nodes={c.children} onPick={onPick} active={active} />
        </div>
      ))}
    </div>
  );
}

export function ExplainView({ result: input, enriched }: { result: Explanation; enriched?: boolean }) {
  const filled = useEnriched(enriched ? null : input);
  const result = filled ?? input;
  const [active, setActive] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<{ id: string; d: string; kind: string }[]>([]);

  // Top-level nodes become tokens; the source text between them is kept verbatim.
  const top = result.nodes;
  const segments = useMemo(() => {
    const out: (SyntaxNode | string)[] = [];
    let pos = 0;
    for (const n of [...top].sort((a, b) => a.start - b.start)) {
      if (n.start < pos) continue;
      if (n.start > pos) out.push(result.source.slice(pos, n.start));
      out.push(n);
      pos = n.end;
    }
    if (pos < result.source.length) out.push(result.source.slice(pos));
    return out;
  }, [top, result.source]);

  // Owner of a nested id, so selecting a child highlights its top-level token.
  const ownerOf = useMemo(() => {
    const m = new Map<string, string>();
    const walk = (n: SyntaxNode, root: string) => { m.set(n.id, root); n.children.forEach(c => walk(c, root)); };
    top.forEach(n => walk(n, n.id));
    return m;
  }, [top]);
  const activeTop = active ? ownerOf.get(active) ?? null : null;

  // Draw connectors from tokens to their explanation cards.
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    // With several lines of tokens the connectors would run through the text.
    if (result.source.includes('\n')) { setPaths([]); return; }
    const draw = () => {
      const box = el.getBoundingClientRect();
      const next: typeof paths = [];
      for (const n of top) {
        const t = el.querySelector<HTMLElement>(`.tok[data-node="${n.id}"]`);
        const c = el.querySelector<HTMLElement>(`.ex-card[data-node="${n.id}"]`);
        if (!t || !c) continue;
        const a = t.getBoundingClientRect();
        const b = c.getBoundingClientRect();
        const x1 = a.left + a.width / 2 - box.left, y1 = a.bottom - box.top;
        const x2 = b.left - box.left + 1, y2 = b.top + 18 - box.top;
        const elbow = x2 - 10;
        next.push({ id: n.id, kind: n.kind, d: `M${x1},${y1} V${y1 + 8 + (next.length % 6) * 2} H${Math.min(x1, elbow)} V${y2} H${x2}` });
      }
      setPaths(next);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [top, result.source]);

  const pick = (id: string) => setActive(id);
  const risks = result.risks;

  return (
    <div>
      {result.meaning && <p className="note meaning"><strong>What this does:</strong> <InlineMarkdown source={result.meaning.text} /> <Link to={`/commands/${result.meaning.page}`}>tldr-pages: {result.meaning.page}</Link></p>}
      {result.commands.length > 0 && (
        <div className="stack">
          {result.commands.map((c, k) => (
            <p key={k} className="summary" style={{ margin: 0 }}>
              <strong className="mono k-program">{c.program}</strong>{' '}
              {c.known ? <>— {c.title}. <span className="muted"><InlineMarkdown source={c.description ?? ''} /></span></> :
                c.page ? <>— <InlineMarkdown source={c.description ?? ''} /> <Link to={`/commands/${c.page}`}>Examples</Link></> :
                <span className="muted">— not in the installed knowledge packs. Structure is shown; meanings of its options are not guessed.</span>}
            </p>
          ))}
        </div>
      )}
      {result.flow.length > 0 && <p className="muted" style={{ margin: '8px 0 0' }}>Flow: {result.flow.join(' ')}</p>}

      <div className="row" style={{ marginTop: 12 }} aria-label="Risk classification" hidden={!risks.length && !result.secrets.length}>
        {risks.map(r => <span key={r} className={`chip ${RISK_TEXT[r].tone}`} title={RISK_TEXT[r].text}>{RISK_TEXT[r].label}</span>)}
        {result.secrets.length > 0 && <span className="chip danger">Credential detected: {result.secrets.map(s => s.kind).join(', ')}</span>}
      </div>

      <div className="viz" ref={wrap} onMouseLeave={() => setActive(null)}>
        <div className="source" role="group" aria-label="Command components. Select one to highlight its explanation.">
          {segments.map((s, k) => typeof s === 'string'
            ? <span key={k}>{s}</span>
            : <Token key={s.id} n={s} active={activeTop === s.id} dimmed={!!activeTop && activeTop !== s.id} onPick={pick} />)}
        </div>
        <svg className="connectors" aria-hidden="true">
          {paths.map(p => <path key={p.id} d={p.d} className={`k-${p.kind} ${activeTop === p.id ? 'active' : ''}`} stroke="currentColor" />)}
        </svg>
        <div className="legend" aria-hidden="true">
          <span className="k-program">program</span><span className="k-subcommand">subcommand</span><span className="k-option">option</span>
          <span className="k-argument">value</span><span className="k-path">path/URL</span><span className="k-operator">operator</span><span className="k-variable">variable</span><span className="k-unknown">unknown</span>
        </div>
        <div className="cards" style={{ marginLeft: 'clamp(0px, 3vw, 28px)' }}>
          {top.map(n => (
            <div role="button" tabIndex={0} key={n.id} data-node={n.id} className={`ex-card k-${n.kind} ${activeTop === n.id ? 'active' : ''}`}
              aria-pressed={activeTop === n.id}
              onClick={() => { setActive(n.id); wrap.current?.querySelector<HTMLElement>(`.tok[data-node="${n.id}"]`)?.scrollIntoView({ block: 'nearest' }); }}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wrap.current?.querySelector<HTMLElement>(`.tok[data-node="${n.id}"]`)?.focus(); } }}
              onFocus={() => setActive(n.id)}>
              <div className="head">
                <code>{n.raw}</code>
                <span className="kind">{KIND_LABEL[n.kind] ?? n.kind}{n.role && n.kind !== 'program' && <span className="role"> · {n.role}</span>}</span>
                {n.confidence !== 'verified' && <span className={`chip ${n.confidence === 'unknown' ? 'warn' : ''}`}>{CONF_TEXT[n.confidence]}</span>}
              </div>
              <div className="body"><InlineMarkdown source={n.explanation ?? ''} /></div>
              <Children nodes={n.children} onPick={pick} active={active} />
            </div>
          ))}
        </div>
      </div>

      {result.diagnostics.length > 0 && (
        <section aria-label="Diagnostics" className="stack" style={{ marginTop: 18 }}>
          {result.diagnostics.map((d, k) => (
            <div key={k} className={`diag ${d.severity}`}><strong>{d.severity === 'error' ? 'Error' : d.severity === 'warning' ? 'Warning' : 'Note'}:</strong> {d.message}
              {d.end > d.start && d.end - d.start < 80 && <> <code>{result.source.slice(d.start, d.end)}</code></>}</div>
          ))}
        </section>
      )}

      {result.commands.some(c => c.related.length || c.docUrl) && (
        <details>
          <summary>Documentation and related commands</summary>
          {result.commands.map((c, k) => (
            <p key={k}><code>{c.program}</code>{c.docUrl && <> · <a href={c.docUrl} target="_blank" rel="noreferrer noopener">Official documentation ↗</a></>}
              {c.related.length > 0 && <> · Related: {c.related.map(r => <Link key={r} style={{ marginRight: 8 }} to={`/explain?c=${encodeURIComponent(r)}&env=${result.env}`}>{r}</Link>)}</>}</p>
          ))}
        </details>
      )}
    </div>
  );
}
