import { Link } from 'react-router-dom';
import tips from '../../data/tips.json';
import { InlineMarkdown } from '../components/Markdown';

export default function TipsPage() {
  return (
    <>
      <h1>Tips &amp; Fundamentals</h1>
      <p className="lede">Short, practical explanations of how command lines work. Each example opens in the explainer.</p>
      <nav aria-label="Topics" className="row" style={{ marginBottom: 12 }}>{tips.map(t => <a key={t.id} className="chip" href={`#${t.id}`}>{t.title}</a>)}</nav>
      <div className="stack">
        {tips.map(t => (
          <section key={t.id} id={t.id} className="card">
            <h2 style={{ marginTop: 0 }}>{t.title}</h2>
            <p><InlineMarkdown source={t.body} /></p>
            <div className="ex-line"><pre className="code">{t.example}</pre><Link className="btn" to={`/explain?c=${encodeURIComponent(t.example)}`}>Explain</Link></div>
          </section>
        ))}
      </div>
    </>
  );
}
