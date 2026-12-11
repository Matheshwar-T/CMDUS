import { lazy, Suspense, useEffect, useState } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useWorkspace } from './store';
import ExplainPage from './pages/ExplainPage';

const Commands = lazy(() => import('./pages/CommandsPage'));
const CommandDetail = lazy(() => import('./pages/CommandDetail'));
const Cheats = lazy(() => import('./pages/CheatsPage'));
const Manuals = lazy(() => import('./pages/ManualsPage'));
const Tips = lazy(() => import('./pages/TipsPage'));
const Toolbox = lazy(() => import('./pages/ToolboxPage'));
const WorkspacePage = lazy(() => import('./pages/WorkspacePage'));
const Settings = lazy(() => import('./pages/SettingsPage'));

const NAV = [
  ['/', 'Explain', '>_'], ['/commands', 'Commands', '≡'], ['/cheatsheets', 'Cheat Sheets', '#'], ['/manuals', 'Manuals', '§'],
  ['/tips', 'Tips', '?'], ['/toolbox', 'Toolbox', '⚙'],
] as const;

function useTheme() {
  const { theme } = useWorkspace();
  useEffect(() => {
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

export default function App() {
  useTheme();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); document.getElementById('main')?.focus({ preventScroll: true }); }, [loc.pathname]);
  const link = (to: string, label: string, ico: string) => (
    <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
      <span aria-hidden="true" className="mono" style={{ width: 18, textAlign: 'center' }}>{ico}</span>{label}
    </NavLink>
  );
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <div className="topbar">
        <span className="brand">CMDUS</span>
        <button aria-expanded={open} aria-controls="sidenav" onClick={() => setOpen(o => !o)}>{open ? 'Close' : 'Menu'}</button>
      </div>
      <div className="shell">
        <nav id="sidenav" className={`side ${open ? 'open' : ''}`} aria-label="Main">
          <div className="brand">CMDUS</div>
          <div className="brand-sub">Command Understanding System</div>
          <div className="nav">
            {NAV.map(([to, l, i]) => link(to, l, i))}
            <hr />
            {link('/workspace', 'Workspace', '★')}
            {link('/settings', 'Settings', '◐')}
          </div>
          <div className="side-foot">Understand before you execute.<br />Runs locally. Nothing you type leaves this device.</div>
        </nav>
        <main id="main" tabIndex={-1}>
          <Suspense fallback={<p className="muted">Loading…</p>}>
            <Routes>
              <Route path="/" element={<ExplainPage />} />
              <Route path="/explain" element={<ExplainPage />} />
              <Route path="/commands" element={<Commands />} />
              <Route path="/commands/:platform/:name" element={<CommandDetail />} />
              <Route path="/cheatsheets" element={<Cheats />} />
              <Route path="/cheatsheets/:id" element={<Cheats />} />
              <Route path="/manuals" element={<Manuals />} />
              <Route path="/manuals/:name" element={<Manuals />} />
              <Route path="/tips" element={<Tips />} />
              <Route path="/toolbox" element={<Toolbox />} />
              <Route path="/toolbox/:tool" element={<Toolbox />} />
              <Route path="/workspace" element={<WorkspacePage />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<><h1>Not found</h1><p className="muted">This page does not exist.</p></>} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </>
  );
}
