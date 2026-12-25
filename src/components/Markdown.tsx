import { Fragment, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { parseInline, parseMarkdown, type Block, type Inline } from '../markdown/parse';

const SHELL_LANGS: Record<string, string> = { sh: 'bash', bash: 'bash', shell: 'bash', zsh: 'bash', console: 'bash', powershell: 'powershell', ps1: 'powershell', pwsh: 'powershell', cmd: 'cmd', bat: 'cmd', batch: 'cmd', sql: 'sql' };

function renderInline(ns: Inline[]): ReactNode {
  return ns.map((n, k) => {
    switch (n.t) {
      case 'text': return <Fragment key={k}>{n.v}</Fragment>;
      case 'code': return <code key={k}>{n.v}</code>;
      case 'strong': return <strong key={k}>{renderInline(n.c)}</strong>;
      case 'em': return <em key={k}>{renderInline(n.c)}</em>;
      case 'del': return <del key={k}>{renderInline(n.c)}</del>;
      case 'br': return <br key={k} />;
      case 'link':
        return n.href.startsWith('/') ? <Link key={k} to={n.href}>{renderInline(n.c)}</Link>
          : <a key={k} href={n.href} target={n.href.startsWith('#') ? undefined : '_blank'} rel="noreferrer noopener">{renderInline(n.c)}</a>;
    }
  });
}

const BLOCK_LANGS: Record<string, string> = { dockerfile: 'dockerfile', docker: 'dockerfile', json: 'json', yaml: 'yaml', yml: 'yaml', toml: 'toml', html: 'html', css: 'css', js: 'javascript', javascript: 'javascript', mjs: 'javascript', jsx: 'javascript', ts: 'javascript', typescript: 'javascript', tsx: 'javascript', mts: 'javascript', cts: 'javascript', vue: 'vue', nix: 'nix', lua: 'lua', vim: 'vim', viml: 'vim', vimscript: 'vim', arduino: 'arduino', ino: 'arduino', gitignore: 'git', gitconfig: 'git', gitattributes: 'git', tmux: 'tmux', systemd: 'systemd', nginx: 'nginx', nginxconf: 'nginx', mysql: 'mysql', redis: 'redis', service: 'systemd' };

function CodeFence({ lang, code }: { lang: string; code: string }) {
  const block = BLOCK_LANGS[lang.toLowerCase()];
  if (block) return <div className="ex-line md-code"><pre className="code" data-lang={lang}><code>{code}</code></pre><Link className="btn small" to={`/explain?c=${encodeURIComponent(code)}&env=${block}`} aria-label={`Explain ${lang} block`}>Explain</Link></div>;
  const env = SHELL_LANGS[lang];
  if (!env) return <pre className="code md-code" data-lang={lang || undefined}><code>{code}</code></pre>;
  // Shell fences: one row per line, each with Explain and Copy (comments and prompts are skipped).
  return (
    <div className="stack md-code" style={{ gap: 4 }}>
      {code.split('\n').map((raw, k) => {
        const line = raw.replace(/^(\$|PS [^>]*>|>) /, '');
        const runnable = line.trim() && !/^\s*(#|rem\b|::|--)/i.test(line);
        return (
          <div key={k} className="ex-line">
            <pre className="code" style={{ padding: '4px 10px' }}>{raw || ' '}</pre>
            {runnable && <Link className="btn" style={{ padding: '2px 8px', fontSize: 12 }} to={`/explain?c=${encodeURIComponent(line)}&env=${env}`} aria-label={`Explain ${line}`}>Explain</Link>}
            {runnable && <button style={{ padding: '2px 8px', fontSize: 12 }} onClick={() => navigator.clipboard?.writeText(line)} aria-label={`Copy ${line}`}>Copy</button>}
          </div>
        );
      })}
    </div>
  );
}

function renderBlocks(bs: Block[], tight = false): ReactNode {
  return bs.map((b, k) => {
    switch (b.t) {
      case 'heading': { const H = `h${Math.min(6, b.level + 1)}` as 'h2'; return <H key={k}>{renderInline(b.c)}</H>; }
      case 'para': return tight ? <Fragment key={k}>{renderInline(b.c)}</Fragment> : <p key={k}>{renderInline(b.c)}</p>;
      case 'code': return <CodeFence key={k} lang={b.lang} code={b.v} />;
      case 'quote': return <blockquote key={k}>{renderBlocks(b.c)}</blockquote>;
      case 'hr': return <hr key={k} />;
      case 'table':
        return (
          <div key={k} className="md-table">
            <table>
              <thead><tr>{b.head.map((h, j) => <th key={j} scope="col" style={{ textAlign: b.align[j] ?? undefined }}>{renderInline(h)}</th>)}</tr></thead>
              <tbody>{b.rows.map((r, i) => <tr key={i}>{b.head.map((_, j) => <td key={j} style={{ textAlign: b.align[j] ?? undefined }}>{renderInline(r[j] ?? [])}</td>)}</tr>)}</tbody>
            </table>
          </div>
        );
      case 'list': {
        const items = b.items.map((it, j) => {
          const single = it.c.length === 1 && it.c[0].t === 'para';
          return <li key={j} className={it.task ? 'task' : undefined}>{it.task && <input type="checkbox" checked={it.done} readOnly disabled aria-label={it.done ? 'done' : 'not done'} />}{renderBlocks(it.c, single)}</li>;
        });
        return b.ordered ? <ol key={k} start={b.start === 1 ? undefined : b.start}>{items}</ol> : <ul key={k}>{items}</ul>;
      }
    }
  });
}

/** Renders Markdown as React elements. Raw HTML is shown as text, never injected. */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  return <div className={`md ${className ?? ''}`}>{renderBlocks(blocks)}</div>;
}

/** Inline-only Markdown (backticks, bold, italic, links) for short descriptions. */
export function InlineMarkdown({ source }: { source: string }) {
  const ns = useMemo(() => parseInline(source), [source]);
  return <>{renderInline(ns)}</>;
}
