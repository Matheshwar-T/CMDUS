import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ExplainView } from '../components/ExplainView';
import { explain } from '../engine/explain';
import { CORE } from '../knowledge/core';
import { dockerRunToCompose } from '../toolbox/compose';
import { InlineMarkdown } from '../components/Markdown';
import { jsonToPhp, jsonToPhpCode, phpToJson } from '../toolbox/php';
import { jsonToProperties, propertiesToJson, propertiesToYaml } from '../toolbox/properties';
import { escapeAscii, escapeHtml, unescapeHtml } from '../toolbox/html';
import { htmlToJsx } from '../toolbox/jsx';
import { LANGS, code, locators, type Lang } from '../toolbox/locators';
import { csvToJson, jsonProblems, jsonToCsv } from '../toolbox/csv';
import { cppToText, textToCpp, textToRaw } from '../toolbox/cppstring';
import { jsonToC } from '../toolbox/cstruct';
import { jsonToSwift } from '../toolbox/swift';
import { jsonToDjango } from '../toolbox/django';
import { jsonToFlask } from '../toolbox/flask';
import { jsonToVue } from '../toolbox/vue';
import { textToBatch } from '../toolbox/batch';
import { check, readRules } from '../engine/gitignore';
import { translate } from '../toolbox/grep';
import { TASKS, netcat, type Task } from '../toolbox/netcat';
import { type Side } from '../engine/ssh';
import { TUNNELS, fingerprint as keyPrint, readConfig, readKeys, tunnel, type Tunnel } from '../toolbox/ssh';
import { anyMode, describe, letters, modeCommands, modeNotes, octal, readList, simulate, umaskResult } from '../toolbox/chmod';
import { TARGETS, build as buildCurl, convert as convertCurl, findExit, type Shell as CurlShell, type Target, type Wish } from '../toolbox/curl';
import { LAYOUT_NAMES, checkConfig, keyName, keysOf, sessionScript } from '../toolbox/tmux';
import { PURPOSES, USER_RIGHTS, checkRedis, csvToRedis, findErrors as findRedisErrors, slotsOf, writeConf, writeUser, type ConfWish, type CsvWish } from '../toolbox/redis';
import { COLUMN_KINDS, RIGHTS, checkMysql, csvToInsert, findErrors, writeAccount, writeBackup, writeTable, type BackupWish } from '../toolbox/mysql';
import { SITE_KINDS, checkNginx, writeSite, type Found as NginxFound, type Site, type SiteKind } from '../toolbox/nginx';
import { checkUnit, clockText, cronToTimer, localClock, runs, writeUnits, type Plan, type Problem } from '../toolbox/systemd';
import { buildNmap, careText, compareScans, readNmap, serviceName, TASKS as NMAP_TASKS, type Shell as NmapShell, type Wish as NmapWish } from '../toolbox/nmap';
import { REACH, portName, readNetstat, type Socket } from '../toolbox/netstat';
import { FIELDS, TASKS as SED_TASKS, sedCommands, type Edit } from '../toolbox/sed';
import { fingerprint, readPem, type PemItem } from '../toolbox/pem';
import { analogVoltage, ledResistor, timer1 } from '../toolbox/arduino';
import { jsonToTypeScript } from '../toolbox/typescript';
import { jsonToPerl } from '../toolbox/perl';
import { jsonToRuby } from '../toolbox/ruby';
import { CODE_LANGS, EXAMPLES, regexCode, type CodeLang } from '../toolbox/regex';
import { jsonToLua } from '../toolbox/lua';
import { urlToGh } from '../toolbox/gh';
import { SYSTEMS, commandsToWorkflow } from '../toolbox/workflow';
import { vimrcToLua } from '../toolbox/vim';
import { jsonToNix } from '../toolbox/nix';
import { jsonToKotlin } from '../toolbox/kotlin';
import { jsonToRust } from '../toolbox/rust';
import { jsonToCsharp } from '../toolbox/csharp';
import { jsonToDart } from '../toolbox/dart';
import { b64decode, b64encode, convertToml, convertYaml, explainCron, formatCss, minifyCss, explainRegex, fromTimestamp, subnet } from '../toolbox/tools';

const TOOLS = [
  ['builder', 'Command builder'], ['compare', 'Compare commands'], ['validate', 'Syntax validator'], ['regex', 'RegEx tester & explainer'],
  ['cron', 'Cron explainer'], ['chmod', 'Chmod & permissions'], ['subnet', 'Subnet calculator'], ['curl', 'Curl: translate, build, errors'], ['url', 'URL encode / decode'],
  ['base64', 'Base64 encode / decode'], ['netcat', 'Netcat commands'], ['sed', 'Sed commands'], ['netstat', 'Netstat reader'], ['nginx', 'Nginx: write, check, locations'], ['mysql', 'MySQL: tables, accounts, backups, errors'], ['redis', 'Redis: settings, users, hash slots, errors'], ['nmap', 'Nmap: commands, results'], ['ssh', 'SSH tunnels, config, keys'], ['tmux', 'Tmux keys, config, sessions'], ['systemd', 'Systemd services, timers'], ['pem', 'Certificate reader'], ['json', 'JSON formatter'], ['csv', 'JSON ⇄ CSV'], ['html', 'HTML escape / unescape'], ['jsx', 'HTML → JSX'], ['selenium', 'Selenium locators'], ['css', 'CSS formatter'], ['yaml', 'YAML ⇄ JSON'], ['toml', 'TOML ⇄ JSON'], ['typescript', 'JSON → TypeScript'], ['arduino', 'Arduino calculator'], ['compose', 'docker run → Compose'], ['php', 'PHP serialize ⇄ JSON'], ['properties', 'Java properties ⇄ JSON'], ['cpp', 'C++ string literal'], ['batch', 'Text → batch file'], ['dart', 'JSON → Dart class'], ['csharp', 'JSON → C# class'], ['rust', 'JSON → Rust struct'], ['kotlin', 'JSON → Kotlin class'], ['swift', 'JSON → Swift struct'], ['ruby', 'JSON → Ruby class'], ['perl', 'JSON → Perl class'], ['django', 'JSON → Django model'], ['flask', 'JSON → Flask model'], ['vue', 'JSON → Vue component'], ['nix', 'JSON → Nix'], ['lua', 'JSON → Lua'], ['vimrc', 'vimrc → init.lua'], ['github', 'GitHub URL → gh'], ['actions', 'Commands → GitHub workflow'], ['gitignore', '.gitignore tester'], ['grep', 'grep translator'], ['c', 'JSON → C struct'], ['time', 'Unix timestamp'],
] as const;

function attempt<T>(fn: () => T): [T | null, string] { try { return [fn(), '']; } catch (e) { return [null, (e as Error).message]; } }
const Err = ({ msg }: { msg: string }) => (msg ? <p className="diag error" role="alert">{msg}</p> : null);

function Builder() {
  const [name, setName] = useState('tar');
  const spec = CORE.find(c => c.name === name)!;
  const [sub, setSub] = useState('');
  const [on, setOn] = useState<Record<string, string | boolean>>({});
  const [args, setArgs] = useState('');
  useEffect(() => { setSub(''); setOn({}); setArgs(''); }, [name]);
  const level = sub && spec.subcommands ? spec.subcommands[sub] : spec;
  const quote = (v: string) => (/[\s"'$`\\|&;<>()]/.test(v) ? `'${v.replace(/'/g, `'\\''`)}'` : v);
  const cmd = [spec.name, sub, ...Object.entries(on).filter(([, v]) => v !== false && v !== '').map(([f, v]) => (v === true ? f : `${f}${level.options?.find(o => o.flags[0] === f)?.attached ? '' : ' '}${quote(String(v))}`)), args].filter(Boolean).join(' ');
  return (
    <div className="stack">
      <div className="row">
        <label htmlFor="b-cmd">Command</label>
        <select id="b-cmd" value={name} onChange={e => setName(e.target.value)}>{[...new Set(CORE.filter(c => c.envs.includes('bash')).map(c => c.name))].sort().map(n => <option key={n}>{n}</option>)}</select>
        {spec.subcommands && <><label htmlFor="b-sub">Subcommand</label><select id="b-sub" value={sub} onChange={e => { setSub(e.target.value); setOn({}); }}><option value="">(none)</option>{Object.keys(spec.subcommands).map(s => <option key={s}>{s}</option>)}</select></>}
      </div>
      <fieldset className="card"><legend>Options</legend>
        {(level.options ?? []).map(o => {
          const f = o.flags[0];
          return (
            <div key={f} className="row" style={{ marginBottom: 4 }}>
              <label style={{ color: 'var(--text)' }}><input type="checkbox" checked={on[f] !== undefined && on[f] !== false} onChange={e => setOn(s => ({ ...s, [f]: e.target.checked ? (o.arg ? '' : true) : false }))} /> <code>{o.flags.join(', ')}</code> <span className="muted">{o.description}</span></label>
              {o.arg && typeof on[f] === 'string' && <input aria-label={`Value for ${f}`} placeholder={o.arg} value={on[f] as string} onChange={e => setOn(s => ({ ...s, [f]: e.target.value }))} />}
            </div>
          );
        })}
        {!(level.options ?? []).length && <p className="muted">No documented options at this level.</p>}
      </fieldset>
      <div className="field"><label htmlFor="b-args">Arguments ({(level.args ?? []).map(a => a.name).join(', ') || 'none documented'})</label><input id="b-args" value={args} onChange={e => setArgs(e.target.value)} /></div>
      <div className="ex-line"><pre className="code">{cmd}</pre><Link className="btn primary" to={`/explain?c=${encodeURIComponent(cmd)}&env=bash`}>Explain</Link><button onClick={() => navigator.clipboard?.writeText(cmd)}>Copy</button></div>
    </div>
  );
}

function Compare() {
  const [a, setA] = useState('grep -rn "TODO" src');
  const [b, setB] = useState('rg -n "TODO" src');
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', alignItems: 'start' }}>
      {[[a, setA], [b, setB]].map(([v, set], k) => (
        <div key={k} className="stack"><label htmlFor={`cmp${k}`}>Command {k + 1}</label><textarea id={`cmp${k}`} rows={2} value={v as string} onChange={e => (set as (s: string) => void)(e.target.value)} /><ExplainView result={explain(v as string)} /></div>
      ))}
    </div>
  );
}

function Validate() {
  const [t, setT] = useState('for f in *.txt; do\n  echo "$f\ndone');
  const r = explain(t);
  const errors = r.diagnostics.filter(d => d.severity !== 'info');
  return (
    <div className="stack">
      <textarea rows={6} value={t} onChange={e => setT(e.target.value)} aria-label="Script to validate" />
      <p>Parsed as <b>{r.env}</b>. {errors.length ? `${errors.length} problem(s):` : 'No structural problems found by the parser.'}</p>
      {errors.map((d, k) => <div key={k} className={`diag ${d.severity}`}>{d.message} <span className="muted">(characters {d.start}–{d.end})</span></div>)}
      <p className="muted" style={{ fontSize: 13 }}>Checks quoting, substitutions, operators, redirections and block keywords. It does not run the script or check that programs exist.</p>
    </div>
  );
}

type RegexResult = { ok: boolean; error?: string; matches?: { index: number; text: string; groups: (string | undefined)[] }[]; names?: string[]; replaced?: string };
function Regex() {
  const [pattern, setPattern] = useState(EXAMPLES[0].pattern);
  const [flags, setFlags] = useState(EXAMPLES[0].flags);
  const [text, setText] = useState(EXAMPLES[0].text);
  const [replace, setReplace] = useState(EXAMPLES[0].replace);
  const [lang, setLang] = useState<CodeLang>('JavaScript');
  const [res, setRes] = useState<RegexResult | null>(null);
  const worker = useRef<Worker | null>(null);
  const used = flags.replace(/[^dgimsuvy]/g, '');
  useEffect(() => {
    if (pattern.length > 2000 || text.length > 200000 || replace.length > 2000) { setRes({ ok: false, error: 'Input too large for the tester.' }); return; }
    worker.current?.terminate();
    const w = new Worker(new URL('../toolbox/regex.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    const timer = setTimeout(() => { w.terminate(); setRes({ ok: false, error: 'Stopped after 1 second: the pattern is too slow on this text (possible catastrophic backtracking).' }); }, 1000);
    w.onmessage = e => { clearTimeout(timer); setRes(e.data); w.terminate(); };
    w.postMessage({ pattern, flags: used, text, replace });
    return () => { clearTimeout(timer); w.terminate(); };
  }, [pattern, used, text, replace]);
  const highlighted = useMemo(() => {
    if (!res?.ok || !res.matches) return text;
    const parts: (string | ReactNode)[] = [];
    let pos = 0;
    res.matches.forEach((m, k) => { if (m.index < pos) return; parts.push(text.slice(pos, m.index)); parts.push(<mark key={k}>{m.text}</mark>); pos = m.index + m.text.length; });
    parts.push(text.slice(pos));
    return parts;
  }, [res, text]);
  const parts = useMemo(() => explainRegex(pattern.slice(0, 2000), used), [pattern, used]);
  const snippet = regexCode(pattern, used, lang);
  const groupCount = res?.matches?.[0]?.groups.length ?? 0;
  const load = (name: string) => { const e = EXAMPLES.find(x => x.name === name); if (e) { setPattern(e.pattern); setFlags(e.flags); setText(e.text); setReplace(e.replace); } };
  return (
    <div className="stack">
      <div className="row"><label htmlFor="re-x">Example</label><select id="re-x" value={EXAMPLES.find(e => e.pattern === pattern)?.name ?? ''} onChange={e => load(e.target.value)}><option value="">Own pattern</option>{EXAMPLES.map(e => <option key={e.name}>{e.name}</option>)}</select></div>
      <div className="row"><label htmlFor="re-p">Pattern</label><input id="re-p" className="mono" style={{ flex: 1 }} value={pattern} spellCheck={false} onChange={e => setPattern(e.target.value)} /><label htmlFor="re-f">Flags</label><input id="re-f" className="mono" style={{ width: 70 }} value={flags} spellCheck={false} onChange={e => setFlags(e.target.value)} /></div>
      <p className="muted" style={{ fontSize: 13 }}>Flags: <code>g</code> all matches, <code>i</code> ignore case, <code>m</code> <code>^</code> and <code>$</code> at each line, <code>s</code> <code>.</code> also matches line breaks, <code>u</code> Unicode.</p>
      <textarea rows={4} aria-label="Test text" value={text} onChange={e => setText(e.target.value)} />
      {res && !res.ok && <Err msg={res.error ?? ''} />}
      {parts.problems.map((d, k) => <p key={k} className={d.severity === 'error' ? 'err' : 'muted'}>{d.severity === 'error' ? 'Error' : 'Warning'}: <InlineMarkdown source={d.message} /></p>)}
      {res?.ok && <><p>{res.matches!.length === 1 ? '1 match' : `${res.matches!.length}${res.matches!.length >= 1000 ? ' or more' : ''} matches`} (JavaScript regex engine):</p><pre className="code out">{highlighted}</pre>
        {groupCount > 0 && <table><thead><tr><th>Match</th>{res.matches![0].groups.map((_, k) => <th key={k}>Group {k + 1}</th>)}</tr></thead><tbody>{res.matches!.slice(0, 50).map((m, k) => <tr key={k}><td><code>{m.text}</code></td>{m.groups.map((g, j) => <td key={j}><code>{g ?? '—'}</code></td>)}</tr>)}</tbody></table>}
        {!!res.names?.length && <p className="muted">Named groups: {res.names.map((n, k) => <span key={n}>{k ? ', ' : ''}<code>{n}</code></span>)}</p>}</>}
      <h3>Replace</h3>
      <div className="row"><label htmlFor="re-r">Replace with</label><input id="re-r" className="mono" style={{ flex: 1 }} value={replace} spellCheck={false} onChange={e => setReplace(e.target.value)} /></div>
      <p className="muted" style={{ fontSize: 13 }}><code>$1</code> is the first group, <code>$&amp;</code> the whole match, <code>{'$<name>'}</code> a named group.</p>
      {res?.ok && <pre className="code out" aria-label="Text after replacing">{res.replaced}</pre>}
      <h3>Pattern breakdown</h3>
      <div className="row"><Link className="btn" to={`/explain?c=${encodeURIComponent(pattern)}&env=regex`}>Open in Explain</Link></div>
      <table><tbody>{parts.rows.map((t, k) => <tr key={k}><td style={{ paddingLeft: 8 + Math.min(t.depth, 8) * 16 }}><code>{t.token}</code></td><td><InlineMarkdown source={t.text} /></td></tr>)}</tbody></table>
      <h3>Use it in code</h3>
      <div className="row"><label htmlFor="re-l">Language</label><select id="re-l" value={lang} onChange={e => setLang(e.target.value as CodeLang)}>{CODE_LANGS.map(l => <option key={l}>{l}</option>)}</select><button onClick={() => navigator.clipboard?.writeText(snippet.code)}>Copy</button></div>
      <pre className="code out">{snippet.code}</pre>
      {snippet.notes.map(n => <p key={n} className="muted"><InlineMarkdown source={n} /></p>)}
    </div>
  );
}

function Cron() {
  const [e, setE] = useState('*/15 9-17 * * mon-fri');
  const [r, err] = attempt(() => explainCron(e));
  return (
    <div className="stack">
      <input className="mono" aria-label="Cron expression" value={e} onChange={x => setE(x.target.value)} style={{ width: '100%' }} />
      <Err msg={err} />
      {r && <><p className="summary">{r.summary}</p><table><tbody>{r.fields.map(f => <tr key={f.name}><td><code>{f.raw}</code></td><td>{f.name}</td><td>{f.text}</td></tr>)}</tbody></table><h3>Next runs (local time)</h3><ul>{r.next.map(d => <li key={d.getTime()}>{d.toLocaleString()}</li>)}</ul></>}
    </div>
  );
}

const LISTING = `drwxrwxrwt 12 root root   4096 Dec 24 10:00 tmp
-rwxr-xr-x  1 anna dev    8192 Dec 24 10:00 run.sh
-rw-r-----  1 root shadow 1234 Dec 24 10:00 shadow
-rwsr-xr-x  1 root root  59976 Feb  6  2024 passwd`;
function Chmod() {
  const [part, setPart] = useState('calc');
  return (
    <div className="stack">
      <label className="field">What do you need?<select value={part} onChange={e => setPart(e.target.value)}><option value="calc">Calculate a mode</option><option value="change">Try a change such as u+x</option><option value="umask">Permissions of new files (umask)</option><option value="list">Read the output of ls -l</option></select></label>
      {part === 'calc' ? <ChmodCalc /> : part === 'change' ? <ChmodChange /> : part === 'umask' ? <UmaskCalc /> : <ChmodList />}
      <p className="muted">CMDUS changes no files. The rules are those of GNU chmod. <Link to="/cheatsheets/chmod">Chmod cheat sheet</Link></p>
    </div>
  );
}
const CodeLine = ({ c, text }: { c: string; text?: string }) => <div>{text && <p className="muted">{text}</p>}<div className="ex-line"><pre className="code">{c}</pre><Link className="btn small" to={`/explain?c=${encodeURIComponent(c)}&env=bash`}>Explain</Link><button onClick={() => navigator.clipboard?.writeText(c)}>Copy</button></div></div>;
function ChmodCalc() {
  const [mode, setMode] = useState(0o644);
  const [txt, setTxt] = useState('');
  const [target, setTarget] = useState('');
  const [folder, setFolder] = useState(false);
  const [, bad] = attempt(() => (txt.trim() ? anyMode(txt) : 0));
  const apply = (v: string) => { setTxt(v); const [m] = attempt(() => anyMode(v)); if (v.trim() && m !== null) setMode(m); };
  const box = (bit: number, label: string) => <input type="checkbox" aria-label={label} checked={!!(mode & bit)} onChange={() => { setMode(mode ^ bit); setTxt(''); }} />;
  return (
    <>
      <label className="field">Mode in any form<input className="mono" placeholder="755, rwxr-xr-x or u=rwx,go=rx" value={txt} spellCheck={false} onChange={e => apply(e.target.value)} /></label>
      <Err msg={bad} />
      <table><thead><tr><th></th><th>Read</th><th>Write</th><th>Execute</th></tr></thead>
        <tbody>{['Owner', 'Group', 'Others'].map((w, i) => <tr key={w}><th scope="row">{w}</th>{[4, 2, 1].map((n, j) => <td key={n}>{box(n << (6 - 3 * i), `${w} ${['read', 'write', 'execute'][j]}`)}</td>)}</tr>)}</tbody></table>
      <div className="row"><label>{box(0o4000, 'Setuid')} Setuid</label><label>{box(0o2000, 'Setgid')} Setgid</label><label>{box(0o1000, 'Sticky bit')} Sticky bit</label></div>
      <p className="summary" role="status">Digits <code>{octal(mode)}</code> · Letters <code>{letters(mode)}</code></p>
      <p><InlineMarkdown source={describe(mode)} /></p>
      <div className="row"><label><input type="radio" name="ch-kind" checked={!folder} onChange={() => setFolder(false)} /> File</label><label><input type="radio" name="ch-kind" checked={folder} onChange={() => setFolder(true)} /> Folder</label></div>
      {modeNotes(mode, folder).map(n => <p key={n}><InlineMarkdown source={n} /></p>)}
      <label className="field">Name (can stay empty)<input value={target} spellCheck={false} onChange={e => setTarget(e.target.value)} /></label>
      {modeCommands(mode, target, folder).map(l => <CodeLine key={l.text} c={l.code} text={l.text} />)}
    </>
  );
}
function ChmodChange() {
  const [v, setV] = useState({ start: '644', change: 'u+x,g=u,o-r', mask: '022', folder: false });
  const [r, bad] = attempt(() => simulate(v.start, v.change, v.folder, v.mask));
  const field = (label: string, k: 'start' | 'change' | 'mask') => <label className="field">{label}<input className="mono" value={v[k]} spellCheck={false} onChange={e => setV({ ...v, [k]: e.target.value })} /></label>;
  return (
    <>
      {field('Mode now', 'start')}
      {field('Change', 'change')}
      {field('Umask (counts only for changes without u, g, o or a)', 'mask')}
      <label><input type="checkbox" checked={v.folder} onChange={e => setV({ ...v, folder: e.target.checked })} /> It is a folder</label>
      <Err msg={bad} />
      {r && <>
        <div className="table-wrap"><table><thead><tr><th>Step</th><th>Letters</th><th>Digits</th></tr></thead><tbody>
          <tr><td>Now</td><td><code>{letters(r.from)}</code></td><td><code>{octal(r.from)}</code></td></tr>
          {r.steps.map((x, i) => <tr key={i}><td><code>{x.text}</code></td><td><code>{letters(x.mode)}</code></td><td><code>{octal(x.mode)}</code></td></tr>)}
        </tbody></table></div>
        <p role="status"><InlineMarkdown source={describe(r.to)} /></p>
        <CodeLine c={`chmod ${v.change.trim()} ${v.folder ? 'folder' : 'file'}`} />
      </>}
    </>
  );
}
function UmaskCalc() {
  const [t, setT] = useState('022');
  const [r, bad] = attempt(() => umaskResult(t));
  return (
    <>
      <label className="field">Umask<input className="mono" value={t} inputMode="numeric" onChange={e => setT(e.target.value)} /></label>
      <Err msg={bad} />
      {r && <>
        <p role="status"><InlineMarkdown source={r.text} /></p>
        <p className="muted">Programs can ask for fewer rights. For new files, they never ask for the right to execute, except for compilers and similar tools.</p>
        <CodeLine c={`umask ${t.trim()}`} />
      </>}
      <p>Common values: {['022', '027', '077', '002'].map(m => <button key={m} onClick={() => setT(m)}>{m}</button>)}</p>
    </>
  );
}
function ChmodList() {
  const [t, setT] = useState(LISTING);
  const [r, bad] = useMemo(() => attempt(() => readList(t)), [t]);
  return (
    <>
      <label className="field">Output of <code>ls -l</code><textarea rows={6} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <Err msg={bad} />
      {r && <p role="status">{r.length} {r.length === 1 ? 'entry' : 'entries'} found.</p>}
      {r && r.length > 0 && <div className="table-wrap"><table><thead><tr><th>Name</th><th>Mode</th><th>Meaning</th></tr></thead><tbody>
        {r.slice(0, 500).map(x => <tr key={x.line}><td>{x.item.name ?? `Line ${x.line}`}<div className="muted">{x.item.type}{x.item.owner && `, ${x.item.owner}:${x.item.group}`}</div></td><td><code>{octal(x.item.mode)}</code></td><td><InlineMarkdown source={x.text} />{x.notes.map(n => <div key={n} className="muted"><InlineMarkdown source={n} /></div>)}</td></tr>)}
      </tbody></table></div>}
      {r && r.length > 500 && <p className="muted">Only the first 500 entries are shown.</p>}
    </>
  );
}

const CURL = `curl -X POST https://api.example.com/users \\
  -H 'Authorization: Bearer abc' \\
  --json '{"name":"Anna"}'`;
function Curl() {
  const [part, setPart] = useState('translate');
  return (
    <div className="stack">
      <label className="field">What do you need?<select value={part} onChange={e => setPart(e.target.value)}><option value="translate">Translate a curl command</option><option value="build">Build a curl command</option><option value="exit">Look up an error number</option></select></label>
      {part === 'translate' ? <CurlTranslate /> : part === 'build' ? <CurlBuild /> : <CurlExit />}
      <p className="muted">CMDUS sends no request and stores nothing you type here. <Link to="/cheatsheets/curl">Curl cheat sheet</Link></p>
    </div>
  );
}
function CurlTranslate() {
  const [t, setT] = useState(CURL);
  const [to, setTo] = useState<Target>('http');
  const [r, bad] = useMemo(() => attempt(() => convertCurl(t, to)), [t, to]);
  return (
    <>
      <label className="field">Curl command<textarea className="mono" rows={5} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <p className="muted">Browsers can copy a request in this form: in the developer tools, right-click it under Network and choose Copy as cURL.</p>
      <label className="field">Translate to<select value={to} onChange={e => setTo(e.target.value as Target)}>{Object.entries(TARGETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <Err msg={bad} />
      {r && <><pre className="code" role="status">{r.code}</pre><div className="row"><button onClick={() => navigator.clipboard?.writeText(r.code)}>Copy</button><Link className="btn" to={`/explain?c=${encodeURIComponent(t)}&env=bash`}>Explain the command</Link></div>{r.notes.map(n => <p key={n}><InlineMarkdown source={n} /></p>)}</>}
    </>
  );
}
function CurlBuild() {
  const [w, setW] = useState<Wish>({ method: '', url: 'https://api.example.com/users', headers: '', kind: 'json', body: '{"name":"Anna"}', follow: true, fail: true, save: '', timeout: '' });
  const [shell, setShell] = useState<CurlShell>('bash');
  const [r, bad] = attempt(() => buildCurl(w, shell));
  const set = (x: Partial<Wish>) => setW({ ...w, ...x });
  return (
    <>
      <label className="field">URL<input className="mono" value={w.url} spellCheck={false} onChange={e => set({ url: e.target.value })} /></label>
      <label className="field">Method<select value={w.method} onChange={e => set({ method: e.target.value })}><option value="">Automatic</option>{['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map(m => <option key={m}>{m}</option>)}</select></label>
      <label className="field">Data<select value={w.kind} onChange={e => set({ kind: e.target.value as Wish['kind'], body: { none: '', json: '{"name":"Anna"}', form: 'name=Anna\ncity=New York', upload: 'title=My photo\nfile=@photo.jpg', text: 'Hello' }[e.target.value as Wish['kind']] })}><option value="none">None</option><option value="json">JSON</option><option value="form">Form, one name=value per line</option><option value="upload">Upload, one name=value or name=@file per line</option><option value="text">Text</option></select></label>
      {w.kind !== 'none' && <label className="field">Content<textarea className="mono" rows={4} value={w.body} spellCheck={false} onChange={e => set({ body: e.target.value })} /></label>}
      <label className="field">Headers, one per line<textarea className="mono" rows={2} placeholder="Accept-Language: en" value={w.headers} spellCheck={false} onChange={e => set({ headers: e.target.value })} /></label>
      <label className="field">Save as (can stay empty)<input value={w.save} spellCheck={false} onChange={e => set({ save: e.target.value })} /></label>
      <label className="field">Longest time in seconds (can stay empty)<input value={w.timeout} inputMode="decimal" onChange={e => set({ timeout: e.target.value })} /></label>
      <div className="row"><label><input type="checkbox" checked={w.follow} onChange={e => set({ follow: e.target.checked })} /> Follow redirects</label><label><input type="checkbox" checked={w.fail} onChange={e => set({ fail: e.target.checked })} /> Treat 404 and similar as errors</label></div>
      <label className="field">Shell<select value={shell} onChange={e => setShell(e.target.value as CurlShell)}><option value="bash">Bash, Zsh</option><option value="cmd">Command Prompt</option><option value="powershell">PowerShell</option></select></label>
      <Err msg={bad} />
      {r && <><pre className="code" role="status">{r.command}</pre><div className="row"><button onClick={() => navigator.clipboard?.writeText(r.command)}>Copy</button><Link className="btn" to={`/explain?c=${encodeURIComponent(r.command)}&env=${shell}`}>Explain</Link></div>{r.notes.map(n => <p key={n}><InlineMarkdown source={n} /></p>)}</>}
    </>
  );
}
function CurlExit() {
  const [q, setQ] = useState('60');
  const rows = findExit(q);
  return (
    <>
      <label className="field">Number, message or word<input value={q} placeholder="curl: (60) …" onChange={e => setQ(e.target.value)} /></label>
      <p role="status">{rows.length} {rows.length === 1 ? 'error' : 'errors'} found.</p>
      {rows.length > 0 && <div className="table-wrap"><table><thead><tr><th>Number</th><th>Meaning</th></tr></thead><tbody>{rows.map(r => <tr key={r.code}><td>{r.code}</td><td><InlineMarkdown source={r.text} />{r.help && <div className="muted"><InlineMarkdown source={r.help} /></div>}</td></tr>)}</tbody></table></div>}
      <p className="muted">In Bash, <code>echo $?</code> shows the number after a command. In Command Prompt, <code>echo %errorlevel%</code> does.</p>
    </>
  );
}

function Subnet() {
  const [c, setC] = useState('192.168.1.10/24');
  const [r, err] = attempt(() => subnet(c));
  return (
    <div className="stack">
      <input className="mono" aria-label="IPv4 address with CIDR prefix" value={c} onChange={e => setC(e.target.value)} />
      <Err msg={err} />
      {r && <table><tbody>{([['Network', r.network], ['Broadcast', r.broadcast], ['Netmask', r.mask], ['Wildcard', r.wildcard], ['First host', r.first], ['Last host', r.last], ['Usable hosts', r.hosts.toLocaleString()], ['Total addresses', r.total.toLocaleString()]] as const).map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td><code>{v}</code></td></tr>)}</tbody></table>}
    </div>
  );
}

function TwoWay({ label, enc, dec }: { label: string; enc: (s: string) => string; dec: (s: string) => string }) {
  const [t, setT] = useState('');
  const [out, setOut] = useState('');
  const [err, setErr] = useState('');
  const run = (f: (s: string) => string) => { const [r, e] = attempt(() => f(t)); setOut(r ?? ''); setErr(e); };
  return (
    <div className="stack">
      <textarea rows={4} aria-label={`${label} input`} value={t} onChange={e => setT(e.target.value)} />
      <div className="row"><button onClick={() => run(enc)}>Encode</button><button onClick={() => run(dec)}>Decode</button><button onClick={() => navigator.clipboard?.writeText(out)} disabled={!out}>Copy result</button></div>
      <Err msg={err} />
      <pre className="code out" aria-live="polite">{out}</pre>
    </div>
  );
}

function Json() {
  const [t, setT] = useState('{"name":"cmdus","tags":["cli","docs"]}');
  const [indent, setIndent] = useState(2);
  const problems = useMemo(() => jsonProblems(t), [t]);
  const [r, bad] = attempt(() => JSON.stringify(JSON.parse(t), null, indent));
  const err = bad && (problems.error ?? bad);
  return (
    <div className="stack">
      <textarea rows={6} aria-label="JSON input" value={t} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="ind">Indent</label><select id="ind" value={indent} onChange={e => setIndent(+e.target.value)}><option value={0}>minify</option><option value={2}>2 spaces</option><option value={4}>4 spaces</option></select>{r && <span className="chip ok">valid JSON</span>}</div>
      <Err msg={err} />
      {r && problems.warnings.slice(0, 5).map(w => <p key={w} className="note"><InlineMarkdown source={w} /></p>)}
      {r && <pre className="code out">{r}</pre>}
    </div>
  );
}

function Csv() {
  const [t, setT] = useState('[\n  {"name": "Ann", "zip": "01234", "tags": ["a", "b"]},\n  {"name": "Smith, Bob", "zip": "99999"}\n]');
  const [to, setTo] = useState<'csv' | 'json'>('csv');
  const [sep, setSep] = useState(',');
  const [r, err] = attempt(() => (to === 'csv' ? jsonToCsv(t, sep) : csvToJson(t, sep)));
  return (
    <div className="stack">
      <textarea rows={6} aria-label={to === 'csv' ? 'JSON input' : 'CSV input'} value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="csv-dir">Convert</label><select id="csv-dir" value={to} onChange={e => setTo(e.target.value as 'csv' | 'json')}><option value="csv">JSON → CSV</option><option value="json">CSV → JSON</option></select><label htmlFor="csv-sep">Separator</label><select id="csv-sep" value={sep} onChange={e => setSep(e.target.value)}><option value=",">comma</option><option value=";">semicolon</option><option value={'\t'}>tab</option></select>{r !== null && <button onClick={() => navigator.clipboard?.writeText(r)}>Copy</button>}</div>
      <p className="muted">CSV has no types: every cell becomes text in JSON, and nested values become JSON text in a cell. A spreadsheet may run a cell that starts with <code>=</code>, <code>+</code>, <code>-</code> or <code>@</code> as a formula; check data from others first.</p>
      <Err msg={err} />
      {r !== null && <pre className="code out">{r}</pre>}
    </div>
  );
}

const HTML_MODES = {
  escape: ['Text → HTML', (s: string) => ({ text: escapeHtml(s), unknown: [] as string[] })],
  ascii: ['Text → HTML, ASCII only', (s: string) => ({ text: escapeAscii(s), unknown: [] as string[] })],
  text: ['HTML → text', unescapeHtml],
} as const;

function Html() {
  const [t, setT] = useState('<a href="/?a=1&b=2">Zoë & Tom</a>');
  const [mode, setMode] = useState<keyof typeof HTML_MODES>('escape');
  const [r, err] = attempt(() => HTML_MODES[mode][1](t));
  return (
    <div className="stack">
      <textarea rows={6} aria-label={mode === 'text' ? 'HTML' : 'Text'} value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="h-dir">Convert</label><select id="h-dir" value={mode} onChange={e => setMode(e.target.value as keyof typeof HTML_MODES)}>{Object.entries(HTML_MODES).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select>{r && <button onClick={() => navigator.clipboard?.writeText(r.text)}>Copy</button>}</div>
      <p className="muted">The result is safe as text and inside quoted attribute values. It is not safe inside <code>&lt;script&gt;</code>, <code>&lt;style&gt;</code> or a link address. HTML → text decodes entities; it keeps tags.</p>
      <Err msg={err} />
      {r && r.unknown.length > 0 && <p className="note">Not decoded: {r.unknown.slice(0, 20).join(' ')}</p>}
      {r && <pre className="code out">{r.text}</pre>}
    </div>
  );
}

function Css() {
  const [t, setT] = useState('.card{padding:1rem;color:#333}\n.card:hover{outline:2px solid var(--accent)}\n@media (width >= 48rem){.grid{display:grid;gap:1rem}}');
  const [mode, setMode] = useState<'format' | 'minify'>('format');
  const [r, err] = attempt(() => (mode === 'format' ? formatCss(t) : minifyCss(t)));
  return (
    <div className="stack">
      <textarea rows={6} aria-label="CSS input" value={t} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="css-mode">Mode</label><select id="css-mode" value={mode} onChange={e => setMode(e.target.value as 'format' | 'minify')}><option value="format">Format</option><option value="minify">Minify</option></select>{r !== null && <span className="muted">{t.length.toLocaleString()} → {r.length.toLocaleString()} characters</span>}{r !== null && <button onClick={() => navigator.clipboard?.writeText(r)}>Copy</button>}</div>
      <p className="muted">Whitespace and comments only: values, selectors and strings are kept as written. License comments (<code>/*! … */</code>) survive minifying.</p>
      <Err msg={err} />
      {r !== null && <pre className="code out">{r}</pre>}
    </div>
  );
}

function Yaml() {
  const [t, setT] = useState('service: web\nreplicas: 3\nports:\n  - 80\n  - 443\nenv:\n  country: NO\n  version: 1.10');
  const [to, setTo] = useState<'json' | 'yaml'>('json');
  const [res, setRes] = useState<{ text: string; documents: number } | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    convertYaml(t, to).then(r => { if (live) { setRes(r); setErr(''); } }, (e: Error) => { if (live) { setRes(null); setErr(e.message); } });
    return () => { live = false; };
  }, [t, to]);
  return (
    <div className="stack">
      <textarea rows={8} aria-label={to === 'json' ? 'YAML input' : 'JSON input'} value={t} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="y-dir">Convert</label><select id="y-dir" value={to} onChange={e => setTo(e.target.value as 'json' | 'yaml')}><option value="json">YAML → JSON (validate)</option><option value="yaml">JSON → YAML</option></select>{res && <span className="chip ok">{to === 'json' ? `valid YAML · ${res.documents} document${res.documents === 1 ? '' : 's'}` : 'valid JSON'}</span>}{res && <button onClick={() => navigator.clipboard?.writeText(res.text)}>Copy</button>}</div>
      <p className="muted">Parsed as YAML 1.2, so <code>NO</code> stays a string; older YAML 1.1 tools may read it as <code>false</code>. Duplicate keys are errors.</p>
      <p className="diag error" role="alert" hidden={!err}>{err}</p>
      {res && <pre className="code out">{res.text}</pre>}
    </div>
  );
}

function Toml() {
  const [t, setT] = useState('title = "cmdus"\nreleased = 2026-12-23\n\n[server]\nport = 8080\n\n[[users]]\nname = "Ada"\n\n[[users]]\nname = "Lin"');
  const [to, setTo] = useState<'json' | 'toml'>('json');
  const [res, setRes] = useState<string | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    convertToml(t, to).then(r => { if (live) { setRes(r); setErr(''); } }, (e: Error) => { if (live) { setRes(null); setErr(e.message); } });
    return () => { live = false; };
  }, [t, to]);
  return (
    <div className="stack">
      <textarea rows={8} aria-label={to === 'json' ? 'TOML input' : 'JSON input'} value={t} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="t-dir">Convert</label><select id="t-dir" value={to} onChange={e => setTo(e.target.value as 'json' | 'toml')}><option value="json">TOML → JSON (validate)</option><option value="toml">JSON → TOML</option></select>{res !== null && <span className="chip ok">{to === 'json' ? 'valid TOML' : 'valid JSON'}</span>}{res !== null && <button onClick={() => navigator.clipboard?.writeText(res)}>Copy</button>}</div>
      <p className="muted">JSON has no dates, <code>inf</code> or <code>nan</code>, so they become strings. Comments are not kept.</p>
      {err && <pre className="diag error" role="alert">{err}</pre>}
      {res !== null && <pre className="code out">{res}</pre>}
    </div>
  );
}

function Compose() {
  const [t, setT] = useState('docker run -d --name db -p 127.0.0.1:5432:5432 \\\n  -e POSTGRES_PASSWORD_FILE=/run/pw -v pgdata:/var/lib/postgresql/data \\\n  --restart unless-stopped postgres:17');
  const [res, setRes] = useState<{ yaml: string; notes: string[] } | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    dockerRunToCompose(t).then(r => { if (live) { setRes(r); setErr(''); } }, (e: Error) => { if (live) { setRes(null); setErr(e.message); } });
    return () => { live = false; };
  }, [t]);
  return (
    <div className="stack">
      <textarea rows={5} aria-label="docker run command" value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      {err && <pre className="diag error" role="alert">{err}</pre>}
      {res && <><div className="row"><button onClick={() => navigator.clipboard?.writeText(res.yaml)}>Copy</button><Link className="btn" to={`/explain?c=${encodeURIComponent(res.yaml)}&env=yaml`}>Explain</Link></div><pre className="code out">{res.yaml}</pre></>}
      {res?.notes.map(n => <p key={n} className="note"><InlineMarkdown source={n} /></p>)}
    </div>
  );
}

const PHP_MODES = { json: ['PHP serialized → JSON', phpToJson], php: ['JSON → PHP serialized', jsonToPhp], code: ['JSON → PHP array code', jsonToPhpCode] } as const;

function Php() {
  const [t, setT] = useState('a:2:{s:4:"name";s:3:"Ada";s:5:"roles";a:2:{i:0;s:5:"admin";i:1;s:6:"editor";}}');
  const [mode, setMode] = useState<keyof typeof PHP_MODES>('json');
  const [res, err] = attempt(() => PHP_MODES[mode][1](t));
  return (
    <div className="stack">
      <textarea rows={6} aria-label={mode === 'json' ? 'Serialized PHP input' : 'JSON input'} value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="p-dir">Convert</label><select id="p-dir" value={mode} onChange={e => setMode(e.target.value as keyof typeof PHP_MODES)}>{Object.entries(PHP_MODES).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select>{res !== null && <button onClick={() => navigator.clipboard?.writeText(res)}>Copy</button>}</div>
      <p className="muted">Reads data only and creates no objects. In your own code, never call <code>unserialize()</code> on data from users: use <code>json_decode()</code>.</p>
      <Err msg={err} />
      {res !== null && <pre className="code out">{res}</pre>}
    </div>
  );
}

const PROPERTIES_MODES = { json: ['.properties → JSON', propertiesToJson], yaml: ['.properties → YAML', propertiesToYaml], properties: ['JSON → .properties', jsonToProperties] } as const;

function Properties() {
  const [t, setT] = useState('# application.properties\nserver.port=8080\nspring.application.name = demo\napp.hosts[0]=a.example.com\napp.hosts[1]=b.example.com');
  const [mode, setMode] = useState<keyof typeof PROPERTIES_MODES>('json');
  const [res, setRes] = useState<string | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    (async () => PROPERTIES_MODES[mode][1](t))().then(r => { if (live) { setRes(r); setErr(''); } }, (e: Error) => { if (live) { setRes(null); setErr(e.message); } });
    return () => { live = false; };
  }, [t, mode]);
  return (
    <div className="stack">
      <textarea rows={7} aria-label={mode === 'properties' ? 'JSON input' : 'Properties input'} value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="pr-dir">Convert</label><select id="pr-dir" value={mode} onChange={e => setMode(e.target.value as keyof typeof PROPERTIES_MODES)}>{Object.entries(PROPERTIES_MODES).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select>{res !== null && <button onClick={() => navigator.clipboard?.writeText(res)}>Copy</button>}</div>
      <p className="muted">Comments are not kept. A repeated key keeps its last value, as in Java.</p>
      <Err msg={err} />
      {res !== null && <pre className="code out">{res}</pre>}
    </div>
  );
}

const CPP_MODES = { cpp: ['Text → C++ string', textToCpp], raw: ['Text → C++ raw string', textToRaw], text: ['C++ string → text', cppToText] } as const;

function Cpp() {
  const [t, setT] = useState('{"path": "C:\\\\temp"}\n<a href="x">Zoë</a>');
  const [mode, setMode] = useState<keyof typeof CPP_MODES>('cpp');
  const [res, err] = attempt(() => CPP_MODES[mode][1](t));
  return (
    <div className="stack">
      <textarea rows={6} aria-label={mode === 'text' ? 'C++ string literal' : 'Text'} value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="c-dir">Convert</label><select id="c-dir" value={mode} onChange={e => setMode(e.target.value as keyof typeof CPP_MODES)}>{Object.entries(CPP_MODES).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select>{res !== null && <button onClick={() => navigator.clipboard?.writeText(res)}>Copy</button>}</div>
      <p className="muted">Save the source file as UTF-8. Raw strings (<code>R"(...)"</code>) need C++11 and keep line breaks and backslashes as they are.</p>
      <Err msg={err} />
      {res !== null && <pre className="code out">{res}</pre>}
    </div>
  );
}

const SAMPLE = '{\n  "id": 7,\n  "first_name": "Ann",\n  "score": 4.5,\n  "address": {"city": "Oslo", "zip": null},\n  "tags": [{"name": "admin"}, {"name": "editor", "level": 2}]\n}';

function JsonClass({ convert, children }: { convert: (json: string, name: string) => string; children: ReactNode }) {
  const [t, setT] = useState(SAMPLE);
  const [name, setName] = useState('User');
  const problems = useMemo(() => jsonProblems(t), [t]);
  const [r, bad] = attempt(() => convert(t, name));
  return (
    <div className="stack">
      <textarea rows={8} aria-label="JSON input" value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="d-name">Class name</label><input id="d-name" className="mono" value={name} onChange={e => setName(e.target.value)} />{r !== null && <button onClick={() => navigator.clipboard?.writeText(r)}>Copy</button>}</div>
      <p className="muted">Types come from this example only. A value that is <code>null</code> or missing in some items becomes optional. {children}</p>
      <Err msg={bad && (problems.error ?? bad)} />
      {r !== null && <pre className="code out">{r}</pre>}
    </div>
  );
}

const HTML_SAMPLE = '<label class="big" for="mail" style="color: green">Email</label>\n<input id="mail" type="email" autofocus>';
function Jsx() {
  const [t, setT] = useState(HTML_SAMPLE);
  const [name, setName] = useState('');
  const [r, bad] = attempt(() => htmlToJsx(t, name.trim()));
  return (
    <div className="stack">
      <textarea rows={8} aria-label="HTML input" value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="x-name">Component name (optional)</label><input id="x-name" className="mono" value={name} onChange={e => setName(e.target.value)} />{r && <button onClick={() => navigator.clipboard?.writeText(r.jsx)}>Copy</button>}</div>
      <p className="muted">Renames attributes for React, closes all tags and turns <code>style</code> into an object. Values of form fields become start values. Nothing is run.</p>
      <Err msg={bad} />
      {r?.notes.map(n => <p key={n} className="diag warning"><InlineMarkdown source={n} /></p>)}
      {r && <pre className="code out">{r.jsx}</pre>}
    </div>
  );
}

function Locators() {
  const [t, setT] = useState('<button id="save" class="btn primary" data-testid="save-user">Save</button>');
  const [lang, setLang] = useState<Lang>('python');
  const [r, bad] = attempt(() => locators(t));
  return (
    <div className="stack">
      <textarea rows={4} aria-label="HTML element" value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="s-lang">Language</label><select id="s-lang" value={lang} onChange={e => setLang(e.target.value as Lang)}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <p className="muted">Copy one element from the developer tools of your browser. The best choice comes first. This tool sees only this element, so check that the locator fits just one element in the page.</p>
      {bad && <p className="diag error" role="alert"><InlineMarkdown source={bad} /></p>}
      {r?.map(l => <div key={l.by + l.value}><pre className="code out">{code(lang, l)}</pre><p className="muted">{l.note} <button onClick={() => navigator.clipboard?.writeText(code(lang, l))}>Copy</button></p></div>)}
    </div>
  );
}

function Batch() {
  const [t, setT] = useState('{\n  "user": "Ann & Bob",\n  "discount": "20%"\n}');
  const [file, setFile] = useState('config.json');
  const [res, err] = attempt(() => textToBatch(t, file));
  return (
    <div className="stack">
      <textarea rows={6} aria-label="Text" value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      <div className="row"><label htmlFor="bat-file">File name</label><input id="bat-file" className="mono" value={file} spellCheck={false} onChange={e => setFile(e.target.value)} />{res !== null && <button onClick={() => navigator.clipboard?.writeText(res)}>Copy</button>}</div>
      <p className="muted">The batch file creates a text file with this content and replaces a file of the same name. Signs with a special meaning, such as <code>%</code>, <code>&amp;</code> and <code>&gt;</code>, are escaped. Save the batch file as UTF-8 with Windows line ends (CRLF), as Notepad does.</p>
      <Err msg={err} />
      {res !== null && <pre className="code out">{res.replace(/\r/g, '')}</pre>}
    </div>
  );
}

const Dart = () => <JsonClass convert={jsonToDart}>JSON does not tell <code>1.0</code> from <code>1</code>: change <code>int</code> to <code>double</code> where fractions are possible. Dates stay <code>String</code>.</JsonClass>;
const C = () => <JsonClass convert={jsonToC}>C cannot read JSON by itself, so the result has the types and also the data as constants. It needs C99 or later. JSON does not tell <code>1.0</code> from <code>1</code>: change <code>int</code> to <code>double</code> where fractions are possible. Whole numbers above 2<sup>53</sup> are rounded.</JsonClass>;
const Django = () => <JsonClass convert={jsonToDjango}>For <code>models.py</code>. Items of a list point to their parent with a <code>ForeignKey</code>. Use a <code>ManyToManyField</code> instead if several parents share them. Check <code>on_delete</code> and the lengths before you run <code>makemigrations</code>.</JsonClass>;
const Vue = () => <JsonClass convert={jsonToVue}>The component gets the data as a prop and shows every value. Save it as a <code>.vue</code> file. A list without <code>id</code> uses the position as <code>:key</code>: change that if its items can move.</JsonClass>;
const Flask = () => <JsonClass convert={jsonToFlask}>For the extension <code>Flask-SQLAlchemy</code> 3.1 or newer. Items of a list point to their parent with a <code>ForeignKey</code>. If your app has a <code>db</code> object already, delete the lines that create it and import yours. Check the lengths before you run <code>flask db migrate</code>.</JsonClass>;
const TypeScript = () => <JsonClass convert={jsonToTypeScript}>Use with <code>const user: User = JSON.parse(text)</code>. TypeScript does not check the data when the code runs, so check data from others yourself. A key that is missing in some of the objects gets a <code>?</code>. Dates stay text, because JSON has no dates.</JsonClass>;
const Perl = () => <JsonClass convert={jsonToPerl}>Needs Perl 5.36 or later and no other modules. Read with <code>User-&gt;from_hash(decode_json($text))</code> and write with <code>JSON::PP-&gt;new-&gt;utf8-&gt;convert_blessed-&gt;encode($user)</code>. Perl does not check the types; they are only comments.</JsonClass>;
const Ruby = () => <JsonClass convert={jsonToRuby}>Needs Ruby 3.2 or later. Read with <code>User.from_h(JSON.parse(text))</code> and write with <code>JSON.generate(user)</code>. Ruby does not check the types; they are only comments.</JsonClass>;
const Swift = () => <JsonClass convert={jsonToSwift}>The structs work with <code>JSONDecoder</code> and <code>JSONEncoder</code> from Foundation. JSON does not tell <code>1.0</code> from <code>1</code>: change <code>Int</code> to <code>Double</code> where fractions are possible. Dates stay <code>String</code>.</JsonClass>;
const Kotlin = () => <JsonClass convert={jsonToKotlin}>The classes need the library <code>kotlinx-serialization-json</code> and the Kotlin serialization plugin. JSON does not tell <code>1.0</code> from <code>1</code>: change <code>Int</code> to <code>Double</code> where fractions are possible. Dates stay <code>String</code>.</JsonClass>;
const Rust = () => <JsonClass convert={jsonToRust}>The structs need <code>serde</code> with the feature <code>derive</code>, and <code>serde_json</code>. JSON does not tell <code>1.0</code> from <code>1</code>: change <code>i64</code> to <code>f64</code> where fractions are possible. Dates stay <code>String</code>.</JsonClass>;
const Csharp = () => <JsonClass convert={jsonToCsharp}>The classes work with <code>System.Text.Json</code> and need C# 11 (.NET 7) or later. JSON does not tell <code>1.0</code> from <code>1</code>: change <code>int</code> to <code>double</code> or <code>decimal</code> where fractions are possible. Dates stay <code>string</code>.</JsonClass>;

function Nix() {
  const [t, setT] = useState(SAMPLE);
  const problems = useMemo(() => jsonProblems(t), [t]);
  const [r, bad] = attempt(() => jsonToNix(t));
  return (
    <div className="stack">
      <textarea rows={8} aria-label="JSON input" value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      {r !== null && <div className="row"><button onClick={() => navigator.clipboard?.writeText(r)}>Copy</button><Link className="btn" to={`/explain?c=${encodeURIComponent(r)}&env=nix`}>Explain</Link></div>}
      <p className="muted">The result has the same data as the JSON. Nix can also read the file itself: <code>builtins.fromJSON (builtins.readFile ./data.json)</code>. Whole numbers above 2<sup>53</sup> are rounded.</p>
      <Err msg={bad && (problems.error ?? bad)} />
      {r !== null && <pre className="code out">{r}</pre>}
    </div>
  );
}

const VIMRC = `" Settings
set number relativenumber
set tabstop=4 shiftwidth=4 expandtab
set clipboard+=unnamedplus

let mapleader = " "
nnoremap <silent> <leader>w :w<CR>
inoremap jk <Esc>

augroup python
  autocmd!
  autocmd FileType python setlocal colorcolumn=88
augroup END

command! -nargs=1 Hello echo "Hello " . <q-args>
colorscheme habamax`;
function Vimrc() {
  const [t, setT] = useState(VIMRC);
  const [r, bad] = attempt(() => vimrcToLua(t));
  return (
    <div className="stack">
      <textarea rows={12} aria-label="vimrc input" value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      {r && <div className="row"><button onClick={() => navigator.clipboard?.writeText(r.code)}>Copy</button><Link className="btn" to={`/explain?c=${encodeURIComponent(r.code)}&env=lua`}>Explain</Link></div>}
      <p className="muted">For Neovim. Save the result as <code>~/.config/nvim/init.lua</code>. Options, variables, mappings, automatic commands and color schemes become Lua. {r && r.kept > 0 && <>{r.kept} {r.kept === 1 ? 'line stays' : 'lines stay'} Vim script inside of <code>vim.cmd</code>, which works the same.</>}</p>
      <Err msg={bad} />
      {r?.notes.map(n => <p key={n} className="diag warning">{n}</p>)}
      {r && <pre className="code out">{r.code}</pre>}
    </div>
  );
}

function Workflow() {
  const [o, setO] = useState({ commands: 'npm ci\nnpm test\nnpm run build', name: 'CI', push: true, pull: true, manual: false, cron: '', branch: 'main', os: ['ubuntu-latest'], versions: '' });
  const set = (p: Partial<typeof o>) => setO(s => ({ ...s, ...p }));
  const [r, bad] = attempt(() => commandsToWorkflow(o));
  return (
    <div className="stack">
      <label className="field">Commands, one per line
        <textarea rows={6} value={o.commands} spellCheck={false} onChange={e => set({ commands: e.target.value })} />
      </label>
      <fieldset className="card"><legend>Start the workflow</legend>
        <div className="row">
          {([['push', 'On a push'], ['pull', 'On a pull request'], ['manual', 'By hand']] as const).map(([k, l]) => <label key={k} style={{ color: 'var(--text)' }}><input type="checkbox" checked={o[k]} onChange={e => set({ [k]: e.target.checked })} /> {l}</label>)}
        </div>
        <label className="field">Branch for pushes<input value={o.branch} spellCheck={false} onChange={e => set({ branch: e.target.value })} /></label>
        <label className="field">Schedule in UTC (cron, optional)<input value={o.cron} placeholder="0 6 * * 1" spellCheck={false} onChange={e => set({ cron: e.target.value })} /></label>
      </fieldset>
      <fieldset className="card"><legend>Machines</legend>
        <div className="row">{SYSTEMS.map(x => <label key={x} style={{ color: 'var(--text)' }}><input type="checkbox" checked={o.os.includes(x)} onChange={e => set({ os: SYSTEMS.filter(y => (y === x ? e.target.checked : o.os.includes(y))) })} /> <code>{x}</code></label>)}</div>
        <label className="field">Versions of the language (optional)<input value={o.versions} placeholder="22, 24" spellCheck={false} onChange={e => set({ versions: e.target.value })} /></label>
      </fieldset>
      <label className="field">Name<input value={o.name} onChange={e => set({ name: e.target.value })} /></label>
      <Err msg={bad} />
      {r && <div className="row"><button onClick={() => navigator.clipboard?.writeText(r.code)}>Copy</button><Link className="btn" to={`/explain?c=${encodeURIComponent(r.code)}&env=yaml`}>Explain</Link></div>}
      <p className="muted">Save the result as <code>.github/workflows/ci.yml</code>. Setup steps for Node.js, Python, Go, Java, .NET, Rust, Ruby, PHP, uv, Bun and Deno are added when a command needs them.</p>
      {r?.notes.map(n => <p key={n} className="diag info"><InlineMarkdown source={n} /></p>)}
      {r && <pre className="code out">{r.code}</pre>}
    </div>
  );
}

function Gitignore() {
  const [rules, setRules] = useState('# Files of the build\n/dist/\nnode_modules/\n*.log\n!keep.log\n**/.env*\n!.env.example\n');
  const [paths, setPaths] = useState('src/app.ts\ndist/app.js\nsrc/dist/app.js\nerror.log\nlogs/keep.log\nnode_modules/react/index.js\n.env\napi/.env.example\n');
  const list = [...new Set(paths.split('\n').map(p => p.trim().replace(/\\/g, '/').replace(/^(\.?\/)+/, '')).filter(Boolean))].slice(0, 500);
  const [r, bad] = attempt(() => { if (rules.length + paths.length > 60000) throw new Error('The input is too long.'); const all = readRules(rules); return list.map(p => ({ p, ...check(all, p) })); });
  return (
    <div className="stack">
      <label className="field">Content of <code>.gitignore</code><textarea rows={8} value={rules} spellCheck={false} onChange={e => setRules(e.target.value)} /></label>
      <label className="field">Paths, one per line. A slash at the end marks a directory.<textarea rows={8} value={paths} spellCheck={false} onChange={e => setPaths(e.target.value)} /></label>
      <div className="row"><Link className="btn" to={`/explain?c=${encodeURIComponent(rules)}&env=git`}>Explain the patterns</Link></div>
      <Err msg={bad} />
      {r && r.length > 0 && <div style={{ overflowX: 'auto' }}><table>
        <thead><tr><th>Path</th><th>Result</th><th>Because of</th></tr></thead>
        <tbody>{r.map(x => <tr key={x.p}><td><code>{x.p}</code></td><td>{x.ignored ? 'Ignored' : 'Not ignored'}</td><td>{x.rule ? <>line {x.rule.line}: <code>{x.rule.raw}</code>{x.parent && <> ignores the directory <code>{x.parent}/</code></>}</> : 'no pattern matches'}</td></tr>)}</tbody>
      </table></div>}
      <p className="muted">Files that are already in the repository stay there, even if a pattern matches. <code>git rm --cached file</code> takes a file out and keeps it on the disk.</p>
    </div>
  );
}

const GREPS = ["grep -rn --include='*.ts' --exclude-dir=node_modules 'TODO' .", "grep -oE '[0-9]+' log.txt", "grep -i 'one\\|two' a.txt b.txt", "grep -C 2 -w 'main' src/app.c"];
function GrepTranslator() {
  const [t, setT] = useState(GREPS[0]);
  const [r, bad] = attempt(() => translate(t));
  return (
    <div className="stack">
      <label className="field">A <code>grep</code> command<input value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <div className="row">{GREPS.map(x => <button key={x} className="btn small" style={{ maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere', textAlign: 'left' }} onClick={() => setT(x)}><code>{x}</code></button>)}</div>
      <div className="row"><Link className="btn" to={`/explain?c=${encodeURIComponent(t)}&env=bash`}>Explain this command</Link></div>
      <Err msg={bad} />
      {r?.map(x => (
        <div key={x.name} className="card stack"><b>{x.name}</b>
          {x.code && <div className="ex-line"><pre className="code">{x.code}</pre><Link className="btn small" to={`/explain?c=${encodeURIComponent(x.code)}&env=${x.env}`}>Explain</Link><button onClick={() => navigator.clipboard?.writeText(x.code!)}>Copy</button></div>}
          {!x.code && <p className="muted">No equivalent.</p>}
          {x.notes.map(n => <p key={n} className="muted"><InlineMarkdown source={n} /></p>)}
        </div>
      ))}
      <p className="muted">Nothing is executed. Try the result on a copy or on a small folder first: the programs differ in details such as encodings and hidden files.</p>
    </div>
  );
}

const NETSTAT = `  Proto  Local Address          Foreign Address        State           PID
  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       1284
  TCP    0.0.0.0:3306           0.0.0.0:0              LISTENING       5120
  TCP    127.0.0.1:5173         0.0.0.0:0              LISTENING       9044
  TCP    192.168.1.20:52114     93.184.215.14:443      ESTABLISHED     7712
  TCP    192.168.1.20:52120     93.184.215.14:443      TIME_WAIT       0
  UDP    0.0.0.0:5353           *:*                                    2208`;
const owner = (s: Socket) => [s.program, s.pid && `PID ${s.pid}`].filter(Boolean).join(', ') || '–';
function Netstat() {
  const [t, setT] = useState(NETSTAT);
  const [r, bad] = useMemo(() => attempt(() => readNetstat(t)), [t]);
  return (
    <div className="stack">
      <label className="field">Output of <code>netstat</code> or <code>ss</code><textarea rows={8} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <p className="muted">Read in this browser, never sent. CMDUS does not look at your computer: run the command yourself and paste its output.</p>
      <div className="row"><Link className="btn small" to={`/explain?c=${encodeURIComponent('netstat -ano')}&env=cmd`}>Windows: netstat -ano</Link><Link className="btn small" to={`/explain?c=${encodeURIComponent('sudo netstat -tulpn')}&env=bash`}>Linux: sudo netstat -tulpn</Link><Link className="btn small" to={`/explain?c=${encodeURIComponent('netstat -an -p tcp')}&env=bash`}>macOS: netstat -an -p tcp</Link></div>
      <Err msg={bad} />
      {r && <>
        {r.notes.map(n => <p key={n} className="muted"><InlineMarkdown source={n} /></p>)}
        {r.listening.length > 0 && <><h3>Open ports ({r.listening.length})</h3>
          <div className="table-wrap"><table><thead><tr><th>Port</th><th>Often used for</th><th>Reachable from</th><th>Program</th></tr></thead><tbody>
            {r.listening.slice(0, 300).map((s, i) => <tr key={i}><td><code>{s.proto} {s.port}</code></td><td>{portName(s.port) || '–'}</td><td>{REACH[s.reach!]}{s.reach === 'address' && <> <code>{s.address}</code></>}</td><td>{owner(s)}</td></tr>)}
          </tbody></table></div>
          <p className="muted">A firewall can still block a port. The use is only a guess from the number.</p></>}
        {r.states.length > 0 && <><h3>States</h3>
          <div className="table-wrap"><table><thead><tr><th>State</th><th>Count</th><th>Meaning</th></tr></thead><tbody>{r.states.slice(0, 30).map(s => <tr key={s.name}><td><code>{s.name}</code></td><td>{s.count}</td><td>{s.text}</td></tr>)}</tbody></table></div></>}
        {r.open.length > 0 && <><h3>Connections ({r.open.length})</h3>
          <div className="table-wrap"><table><thead><tr><th>Other side</th><th>Own port</th><th>State</th><th>Program</th></tr></thead><tbody>
            {r.open.slice(0, 300).map((s, i) => <tr key={i}><td><code>{s.remote}:{s.remotePort}</code>{portName(s.remotePort) && ` ${portName(s.remotePort)}`}</td><td><code>{s.proto} {s.port}</code></td><td>{s.state || '–'}</td><td>{owner(s)}</td></tr>)}
          </tbody></table></div></>}
        {Math.max(r.listening.length, r.open.length) > 300 && <p className="muted">Each table shows only the first 300 lines.</p>}
      </>}
      <div className="row"><Link className="btn" to="/cheatsheets/netstat">Netstat cheat sheet</Link></div>
    </div>
  );
}

const NMAP_OLD = `Nmap scan report for nas.home (192.168.1.20)
Host is up (0.0021s latency).
Not shown: 997 closed tcp ports (conn-refused)
PORT    STATE SERVICE
22/tcp  open  ssh
80/tcp  open  http
443/tcp open  https
Nmap done: 1 IP address (1 host up) scanned in 0.41 seconds`;
const NMAP_NEW = `Nmap scan report for nas.home (192.168.1.20)
Host is up (0.0019s latency).
Not shown: 996 closed tcp ports (conn-refused)
PORT     STATE    SERVICE VERSION
22/tcp   open     ssh     OpenSSH 9.6 (protocol 2.0)
443/tcp  open     ssl/http nginx 1.26.1
3306/tcp open     mysql   MySQL 8.4.2
8080/tcp filtered http-proxy
Nmap done: 1 IP address (1 host up) scanned in 7.90 seconds`;
function Nmap() {
  const [part, setPart] = useState('build');
  return (
    <div className="stack">
      <label className="field">What do you need?<select value={part} onChange={e => setPart(e.target.value)}><option value="build">Write a command</option><option value="read">Read a result</option><option value="compare">Compare two results</option></select></label>
      {part === 'build' ? <NmapBuild /> : part === 'read' ? <NmapRead /> : <NmapCompare />}
      <p className="muted">CMDUS scans nothing and sends nothing. You run the commands yourself. <Link to="/cheatsheets/nmap">Nmap cheat sheet</Link></p>
    </div>
  );
}
function NmapBuild() {
  const [w, setW] = useState<NmapWish>({ task: 'find', targets: '192.168.1.0/24', ports: '', exclude: '', skip: false, noNames: false, open: false, fast: false, save: '' });
  const [shell, setShell] = useState<NmapShell>('bash');
  const [r, bad] = attempt(() => buildNmap(w, shell));
  const set = (x: Partial<NmapWish>) => setW({ ...w, ...x }), scans = w.task !== 'find' && w.task !== 'list';
  return (
    <>
      <label className="field">Task<select value={w.task} onChange={e => set({ task: e.target.value as NmapWish['task'], ports: e.target.value === 'ports' && !w.ports ? '22,80,443' : w.ports })}>{Object.entries(NMAP_TASKS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <label className="field">Targets, separated by spaces<input className="mono" value={w.targets} spellCheck={false} onChange={e => set({ targets: e.target.value })} /></label>
      {scans && w.task !== 'all' && <label className="field">Ports{w.task === 'ports' ? '' : ' (can stay empty)'}<input className="mono" value={w.ports} placeholder="22,80,8000-8100" spellCheck={false} onChange={e => set({ ports: e.target.value })} /></label>}
      <label className="field">Leave out (can stay empty)<input className="mono" value={w.exclude} placeholder="192.168.1.1" spellCheck={false} onChange={e => set({ exclude: e.target.value })} /></label>
      <label className="field">Save as (can stay empty)<input value={w.save} spellCheck={false} onChange={e => set({ save: e.target.value })} /></label>
      <div className="row">
        {scans && <label><input type="checkbox" checked={w.skip} onChange={e => set({ skip: e.target.checked })} /> Do not check first if it is on</label>}
        <label><input type="checkbox" checked={w.noNames} onChange={e => set({ noNames: e.target.checked })} /> Do not look up names</label>
        {scans && <label><input type="checkbox" checked={w.open} onChange={e => set({ open: e.target.checked })} /> Show only open ports</label>}
        {w.task !== 'list' && <label><input type="checkbox" checked={w.fast} onChange={e => set({ fast: e.target.checked })} /> Faster, for a good network</label>}
      </div>
      <label className="field">Shell<select value={shell} onChange={e => setShell(e.target.value as NmapShell)}><option value="bash">Bash, Zsh</option><option value="cmd">Command Prompt</option><option value="powershell">PowerShell</option></select></label>
      <Err msg={bad} />
      {r && <><pre className="code" role="status">{r.command}</pre><div className="row"><button onClick={() => navigator.clipboard?.writeText(r.command)}>Copy</button><Link className="btn" to={`/explain?c=${encodeURIComponent(r.command)}&env=${shell}`}>Explain</Link></div>{r.notes.map(n => <p key={n}><InlineMarkdown source={n} /></p>)}</>}
    </>
  );
}
function NmapRead() {
  const [t, setT] = useState(NMAP_NEW);
  const [r, bad] = useMemo(() => attempt(() => readNmap(t)), [t]);
  return (
    <>
      <label className="field">Result of Nmap: text, <code>-oG</code> or <code>-oX</code><textarea className="mono" rows={8} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <Err msg={bad} />
      {r && <>
        {r.notes.map(n => <p key={n} className="muted"><InlineMarkdown source={n} /></p>)}
        {r.hosts.filter(h => h.up).slice(0, 100).map((h, i) => <section key={i} className="stack">
          <h3>{h.address}{h.name && ` (${h.name})`}</h3>
          {(h.mac || h.os) && <p className="muted">{[h.mac && `MAC address: ${h.mac}`, h.os && `System: ${h.os}`].filter(Boolean).join('. ')}</p>}
          {h.ports.length > 0 && <div className="table-wrap"><table><thead><tr><th>Port</th><th>State</th><th>Service</th><th>Program</th><th>Note</th></tr></thead><tbody>{h.ports.slice(0, 300).map((p, k) => <tr key={k}><td><code>{p.port}/{p.proto}</code></td><td>{p.state}</td><td>{serviceName(p) || '–'}</td><td>{p.version || '–'}</td><td>{careText(p) || '–'}</td></tr>)}</tbody></table></div>}
          {h.ports.length > 300 && <p className="muted">Only the first 300 ports are shown.</p>}
          {h.hidden.length > 0 && <p className="muted">Not shown by Nmap: {h.hidden.join(', ')}.</p>}
        </section>)}
        {r.hosts.filter(h => h.up).length > 100 && <p className="muted">Only the first 100 computers are shown.</p>}
        {r.hosts.some(h => !h.up) && <p className="muted">Off or without an answer: {r.hosts.filter(h => !h.up).length}.</p>}
        {r.states.length > 0 && <><h3>States</h3><div className="table-wrap"><table><thead><tr><th>State</th><th>Meaning</th></tr></thead><tbody>{r.states.map(s => <tr key={s.name}><td><code>{s.name}</code></td><td>{s.text}</td></tr>)}</tbody></table></div></>}
      </>}
    </>
  );
}
function NmapCompare() {
  const [a, setA] = useState(NMAP_OLD), [b, setB] = useState(NMAP_NEW);
  const [r, bad] = useMemo(() => attempt(() => compareScans(readNmap(a), readNmap(b))), [a, b]);
  return (
    <>
      <label className="field">Old result<textarea className="mono" rows={6} value={a} spellCheck={false} onChange={e => setA(e.target.value)} /></label>
      <label className="field">New result<textarea className="mono" rows={6} value={b} spellCheck={false} onChange={e => setB(e.target.value)} /></label>
      <Err msg={bad} />
      {r && (r.length ? <div className="table-wrap"><table><thead><tr><th>Change</th><th>Computer</th><th>Port</th><th>Before</th><th>Now</th></tr></thead><tbody>{r.slice(0, 500).map((c, i) => <tr key={i}><td>{{ new: 'New', gone: 'Gone', changed: 'Changed' }[c.kind]}</td><td><code>{c.host}</code></td><td>{c.port ? <code>{c.port}</code> : 'Whole computer'}</td><td>{c.was}</td><td>{c.now}</td></tr>)}</tbody></table></div> : <p role="status">No computer and no open port has changed.</p>)}
      <p className="muted">Compares computers that are on, and their open ports. Use the same options for both scans. A port can also be missing because the second scan did not test it.</p>
    </>
  );
}

const SED_LABELS = { find: 'Text to look for', text: 'New text', from: 'First line', to: 'Last line ($ is the end of the file)' } as const;
function Sed() {
  const [v, setV] = useState<Edit>({ task: 'replace', find: 'old.example.com/a', text: 'new.example.com/b', from: '5', to: '10', file: 'config.txt', save: false });
  const [r, bad] = attempt(() => sedCommands(v));
  return (
    <div className="stack">
      <label className="field">Task<select value={v.task} onChange={e => setV({ ...v, task: e.target.value as Edit['task'] })}>{Object.entries(SED_TASKS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      {FIELDS[v.task].map(f => <label key={f} className="field">{f === 'from' && v.task === 'before' ? 'Line number' : SED_LABELS[f]}<input value={v[f]} spellCheck={false} onChange={e => setV({ ...v, [f]: e.target.value })} /></label>)}
      <label className="field">File<input value={v.file} spellCheck={false} onChange={e => setV({ ...v, file: e.target.value })} /></label>
      <label><input type="checkbox" checked={v.save} onChange={e => setV({ ...v, save: e.target.checked })} /> Change the file itself</label>
      <Err msg={bad} />
      {r?.map(x => (
        <div key={x.name} className="card stack"><b>{x.name}</b>
          <div className="ex-line"><pre className="code">{x.code}</pre><Link className="btn small" to={`/explain?c=${encodeURIComponent(x.code)}&env=${x.env}`}>Explain</Link><button onClick={() => navigator.clipboard?.writeText(x.code)}>Copy</button></div>
          {x.notes.map(n => <p key={n} className="muted"><InlineMarkdown source={n} /></p>)}
        </div>
      ))}
      <p className="muted">Your text is taken literally: signs such as <code>.</code> and <code>*</code> get a backslash. CMDUS only writes the command and changes no file. Look at the output first, then tick the box. <Link to="/cheatsheets/sed">Sed cheat sheet</Link></p>
    </div>
  );
}

const SSH_CLIENT = `Host web
  HostName 203.0.113.10
  User deploy
  IdentityFile ~/.ssh/id_ed25519
  IdentitiesOnly yes

Host db
  HostName 10.0.0.5
  ProxyJump web
  LocalForward 5432 localhost:5432

Host *
  ServerAliveInterval 60`;
const SSH_SERVER = `Port 22
PermitRootLogin yes
PasswordAuthentication no
UsePAM yes
Subsystem sftp internal-sftp

Match Group sftponly
  ChrootDirectory /srv/sftp/%u
  ForceCommand internal-sftp
  AllowTcpForwarding no`;
function Ssh() {
  const [part, setPart] = useState('tunnel');
  return (
    <div className="stack">
      <label className="field">What do you need?<select value={part} onChange={e => setPart(e.target.value)}><option value="tunnel">Write a tunnel</option><option value="client">Check ~/.ssh/config</option><option value="server">Check sshd_config</option><option value="key">Read public keys</option></select></label>
      {part === 'tunnel' ? <SshTunnel /> : part === 'key' ? <SshKeys /> : <SshConfig key={part} side={part as Side} />}
      <p className="muted">Everything stays in this browser. CMDUS does not connect to any server. <Link to="/cheatsheets/ssh">SSH cheat sheet</Link></p>
    </div>
  );
}
function SshTunnel() {
  const [v, setV] = useState<Tunnel>({ kind: 'L', port: '8080', host: 'localhost', hostPort: '80', server: 'user@example.org', sshPort: '', jump: '', all: false, background: false });
  const [r, bad] = attempt(() => tunnel(v));
  const field = (label: string, k: 'port' | 'host' | 'hostPort' | 'server' | 'sshPort' | 'jump', numeric = false) => <label className="field">{label}<input value={v[k]} spellCheck={false} inputMode={numeric ? 'numeric' : undefined} onChange={e => setV({ ...v, [k]: e.target.value })} /></label>;
  return (
    <>
      <label className="field">Goal<select value={v.kind} onChange={e => setV({ ...v, kind: e.target.value as Tunnel['kind'] })}>{Object.entries(TUNNELS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      {field('SSH server', 'server')}
      {field(v.kind === 'R' ? 'Port to open on the server' : 'Port to open on your computer', 'port', true)}
      {v.kind !== 'D' && field(v.kind === 'R' ? 'Target host, as seen from your computer' : 'Target host, as seen from the server', 'host')}
      {v.kind !== 'D' && field('Target port', 'hostPort', true)}
      {field('Port of SSH (empty: 22)', 'sshPort', true)}
      {field('Jump host (can stay empty)', 'jump')}
      <label><input type="checkbox" checked={v.all} onChange={e => setV({ ...v, all: e.target.checked })} /> Other computers may use the port</label>
      <label><input type="checkbox" checked={v.background} onChange={e => setV({ ...v, background: e.target.checked })} /> Run in the background</label>
      <Err msg={bad} />
      {r && <>
        <p><InlineMarkdown source={r.text} /></p>
        <div className="ex-line"><pre className="code">{r.command}</pre><Link className="btn small" to={`/explain?c=${encodeURIComponent(r.command)}&env=bash`}>Explain</Link><button onClick={() => navigator.clipboard?.writeText(r.command)}>Copy</button></div>
        <h3>For ~/.ssh/config</h3>
        <div className="ex-line"><pre className="code">{r.config}</pre><button onClick={() => navigator.clipboard?.writeText(r.config)}>Copy</button></div>
        {r.notes.map(n => <p key={n} className="muted"><InlineMarkdown source={n} /></p>)}
      </>}
    </>
  );
}
const SSH_MARK = { error: 'Error', warning: 'Warning', info: 'Note' };
function SshConfig({ side }: { side: Side }) {
  const [t, setT] = useState(side === 'client' ? SSH_CLIENT : SSH_SERVER);
  const [r, bad] = useMemo(() => attempt(() => readConfig(t, side)), [t, side]);
  const wrong = r?.lines.filter(l => l.hints.some(h => h.severity === 'error')).length ?? 0;
  return (
    <>
      <label className="field">Text of <code>{side === 'client' ? '~/.ssh/config' : '/etc/ssh/sshd_config'}</code><textarea rows={12} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <Err msg={bad} />
      {r && r.lines.length > 0 && <>
        <p role="status">{wrong ? `${wrong} ${wrong === 1 ? 'line has' : 'lines have'} an error.` : 'No errors found.'}</p>
        {r.notes.map(n => <p key={n.text} className={n.severity === 'info' ? 'muted' : ''}>{n.severity !== 'info' && <b>{SSH_MARK[n.severity]}: </b>}<InlineMarkdown source={n.text} /></p>)}
        <div className="table-wrap"><table><thead><tr><th>Line</th><th>Setting</th><th>Meaning</th></tr></thead><tbody>
          {r.lines.slice(0, 500).map(l => <tr key={l.line}><td>{l.line}</td><td><code>{l.name} {l.value}</code>{l.block && <div className="muted">in <code>{l.block}</code></div>}</td><td><InlineMarkdown source={l.text} />{l.hints.map(h => <div key={h.text}><b>{SSH_MARK[h.severity]}:</b> <InlineMarkdown source={h.text} /></div>)}</td></tr>)}
        </tbody></table></div>
        {r.lines.length > 500 && <p className="muted">Only the first 500 settings are shown.</p>}
      </>}
    </>
  );
}
function SshKeys() {
  const [t, setT] = useState('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAABAgMEBQYHCAkKCwwNDg8QERITFBUWFxgZGhscHR4f example');
  const [r, bad] = useMemo(() => attempt(() => readKeys(t)), [t]);
  const [prints, setPrints] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    setPrints([]);
    Promise.all((r ?? []).map(k => keyPrint(k.blob))).then(p => { if (live) setPrints(p); }, () => { if (live) setPrints([]); });
    return () => { live = false; };
  }, [r]);
  return (
    <>
      <label className="field">Public keys: a <code>.pub</code> file, <code>authorized_keys</code> or <code>known_hosts</code><textarea rows={5} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <p className="muted">Never paste a private key. The first key here is only an example.</p>
      <Err msg={bad} />
      {r && r.length > 0 && <div className="table-wrap"><table><thead><tr><th>Line</th><th>Kind</th><th>Fingerprint</th><th>Notes</th></tr></thead><tbody>
        {r.map((k, i) => <tr key={i}><td>{k.line}</td><td>{k.kind}{k.bits ? `, ${k.bits} bits` : ''}{k.comment && <div className="muted">{k.comment}</div>}</td><td>{k.cert ? '–' : <code>{prints[i] ?? '…'}</code>}</td><td>{k.notes.map(n => <div key={n}><InlineMarkdown source={n} /></div>)}</td></tr>)}
      </tbody></table></div>}
    </>
  );
}

const TMUX_CONF = `# Example. Paste your own ~/.tmux.conf here.
set -g prefix C-a
unbind C-b
bind C-a send-prefix
set mouse on
set -g pane-border-fg blue
bind | split-window -h -c "#{pane_current_path}"
bind r source-file ~/.tmux.conf \\; display "Reloaded"
`;
function Tmux() {
  const [part, setPart] = useState('keys');
  return (
    <div className="stack">
      <label className="field">What do you need?<select value={part} onChange={e => setPart(e.target.value)}><option value="keys">Find a key</option><option value="config">Check ~/.tmux.conf</option><option value="session">Write a script for a session</option></select></label>
      {part === 'keys' ? <TmuxKeys /> : part === 'config' ? <TmuxConfig /> : <TmuxSession />}
      <p className="muted">Everything stays in this browser. CMDUS does not start tmux. Keys and settings are those of tmux 3.8. <Link to="/cheatsheets/tmux">Tmux cheat sheet</Link></p>
    </div>
  );
}
const TMUX_TABLES = { prefix: 'After the prefix', root: 'Without the prefix', 'copy-mode-vi': 'Copy mode, vi keys', 'copy-mode': 'Copy mode, Emacs keys' };
function TmuxKeys() {
  const [q, setQ] = useState(''), [table, setTable] = useState('prefix'), [conf, setConf] = useState('');
  const { keys, prefix } = useMemo(() => keysOf(conf), [conf]);
  const own = [...new Set(keys.map(k => k.table))].filter(t => !Object.hasOwn(TMUX_TABLES, t) && t !== 'move');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = keys.filter(k => k.table === table && words.every(w => `${k.key} ${k.name} ${k.command} ${k.text}`.toLowerCase().includes(w)));
  return (
    <>
      <label className="field">Where<select value={table} onChange={e => setTable(e.target.value)}>{Object.entries(TMUX_TABLES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}{own.map(t => <option key={t} value={t}>Table {t}</option>)}</select></label>
      <label className="field">Search a key or an action<input type="search" value={q} placeholder="split" spellCheck={false} onChange={e => setQ(e.target.value)} /></label>
      <details><summary>Use the keys of my ~/.tmux.conf</summary><label className="field">Text of <code>~/.tmux.conf</code><textarea rows={6} value={conf} spellCheck={false} onChange={e => setConf(e.target.value)} /></label></details>
      <p role="status">{found.length} {found.length === 1 ? 'key' : 'keys'}. {table === 'prefix' && <>Press {keyName(prefix) ?? prefix}, let go, then press the key.</>}</p>
      {found.length > 0 && <div className="table-wrap"><table><thead><tr><th>Key</th><th>Action</th><th>Command</th></tr></thead><tbody>
        {found.map((k, i) => <tr key={i}><td><kbd>{k.name}</kbd>{k.own && <div className="muted">from your file</div>}{k.repeat && <div className="muted">repeats</div>}</td><td><InlineMarkdown source={k.text || 'No explanation.'} /></td><td><code style={{ overflowWrap: 'anywhere' }}>{k.command}</code></td></tr>)}
      </tbody></table></div>}
    </>
  );
}
function TmuxConfig() {
  const [t, setT] = useState(TMUX_CONF);
  const [r, bad] = useMemo(() => attempt(() => checkConfig(t, (s, env) => explain(s, env))), [t]);
  const wrong = r?.filter(p => p.severity === 'error').length ?? 0;
  return (
    <>
      <label className="field">Text of <code>~/.tmux.conf</code><textarea rows={12} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <Err msg={bad} />
      {r && t.trim() && <>
        <p role="status">{wrong ? `${wrong} ${wrong === 1 ? 'error' : 'errors'} found.` : 'No errors found.'}</p>
        {r.length > 0 && <div className="table-wrap"><table><thead><tr><th>Line</th><th>Text</th><th>Hint</th></tr></thead><tbody>
          {r.slice(0, 200).map((p, i) => <tr key={i}><td>{p.line}</td><td><code style={{ overflowWrap: 'anywhere' }}>{p.text}</code></td><td><b>{SSH_MARK[p.severity]}:</b> <InlineMarkdown source={p.message} /></td></tr>)}
        </tbody></table></div>}
        {r.length > 200 && <p className="muted">Only the first 200 hints are shown.</p>}
        {t.length <= 20000 && <div className="row"><Link className="btn" to={`/explain?c=${encodeURIComponent(t)}&env=tmux`}>Explain each line</Link></div>}
      </>}
    </>
  );
}
function TmuxSession() {
  const [v, setV] = useState({ name: 'work', folder: '~/project', layout: 'main-vertical', plan: 'editor\n  vim .\nserver\n  npm run dev\n  npm test -- --watch\n  -' });
  const [r, bad] = attempt(() => sessionScript(v.name, v.folder, v.layout, v.plan));
  return (
    <>
      <label className="field">Name of the session<input value={v.name} spellCheck={false} onChange={e => setV({ ...v, name: e.target.value })} /></label>
      <label className="field">Folder (can stay empty)<input value={v.folder} spellCheck={false} onChange={e => setV({ ...v, folder: e.target.value })} /></label>
      <label className="field">Layout of the panes<select value={v.layout} onChange={e => setV({ ...v, layout: e.target.value })}>{LAYOUT_NAMES.map(l => <option key={l}>{l}</option>)}</select></label>
      <label className="field">Windows and panes<textarea rows={8} value={v.plan} spellCheck={false} onChange={e => setV({ ...v, plan: e.target.value })} /></label>
      <p className="muted">A line without a space before it is the name of a window. Each line below it with a space before it is one pane with its command. <code>-</code> is a pane with only a shell.</p>
      <Err msg={bad} />
      {r && <>
        <div className="ex-line"><pre className="code">{r}</pre><Link className="btn small" to={`/explain?c=${encodeURIComponent(r)}&env=bash`}>Explain</Link><button onClick={() => navigator.clipboard?.writeText(r)}>Copy</button></div>
        <p className="muted">Save it as a file, for example <code>work.sh</code>, and start it with <code>sh work.sh</code>. If the session exists already, the script only shows it.</p>
      </>}
    </>
  );
}

const UNIT_FILE = `# Example. Paste your own unit file here.
[Unit]
Description=My web app
After=network-online.target

[Service]
User=app
WorkingDirectory=/srv/app
ExecStart=/usr/bin/node server.js > /var/log/app.log
Restart=always
MemoryMax=512MB

[Install]
WantedBy=multi-user.target
`;
function Systemd() {
  const [part, setPart] = useState('write');
  return (
    <div className="stack">
      <label className="field">What do you need?<select value={part} onChange={e => setPart(e.target.value)}><option value="write">Write a service or a timer</option><option value="check">Check a unit file</option><option value="times">Times of a timer, also from cron</option></select></label>
      {part === 'write' ? <UnitWriter /> : part === 'check' ? <UnitCheck /> : <TimerTimes />}
      <p className="muted">Everything stays in this browser. CMDUS does not start or change a service. The settings are those of systemd 263, older versions know fewer. <Link to="/cheatsheets/systemd">Systemd cheat sheet</Link></p>
    </div>
  );
}
const COPY_UNIT = (text: string, env: string) => <div className="ex-line"><pre className="code">{text}</pre><Link className="btn small" to={`/explain?c=${encodeURIComponent(text)}&env=${env}`}>Explain</Link><button onClick={() => navigator.clipboard?.writeText(text)}>Copy</button></div>;
function UnitProblems({ list }: { list: Problem[] }) {
  return <div className="table-wrap"><table><thead><tr><th>Line</th><th>Text</th><th>Hint</th></tr></thead><tbody>
    {list.slice(0, 200).map((p, i) => <tr key={i}><td>{p.line}</td><td><code style={{ overflowWrap: 'anywhere' }}>{p.text}</code></td><td><b>{SSH_MARK[p.severity]}:</b> <InlineMarkdown source={p.message} /></td></tr>)}
  </tbody></table></div>;
}
const NGINX_FILE = `server {
    listen 80;
    server_name example.com;
    root /var/www/example.com;

    location / {
        try_files $uri $uri/ =404;
    }
    location /images/ {
        expires 30d;
    }
    location ^~ /download/ {
        root /srv/files;
    }
    location ~* \\.(png|jpg)$ {
        expires 7d
    }
    location /api {
        proxy_pass http://127.0.0.1:3000/;
    }
}`;
function Nginx() {
  const [part, setPart] = useState('write');
  return (
    <div className="stack">
      <label className="field">What do you need?<select value={part} onChange={e => setPart(e.target.value)}><option value="write">Write a configuration</option><option value="check">Check a configuration</option><option value="find">Which location answers?</option></select></label>
      {part === 'write' ? <NginxWriter /> : part === 'check' ? <NginxCheck /> : <NginxFind />}
      <p className="muted">Everything stays in this browser. CMDUS does not start or change nginx. The directives are those of nginx 1.31. <Link to="/cheatsheets/nginx">Nginx cheat sheet</Link></p>
    </div>
  );
}
const REDIS_PARTS = { conf: 'Write a redis.conf', user: 'Create a user with rights', check: 'Check commands or a redis.conf', slot: 'Find the hash slot of keys', csv: 'Turn CSV into commands', error: 'What does this error mean?' };
function Redis() {
  const [part, setPart] = useState<keyof typeof REDIS_PARTS>('conf');
  const Part = { conf: RedisConf, user: RedisUser, check: RedisCheck, slot: RedisSlots, csv: RedisCsv, error: RedisErrors }[part];
  return (
    <div className="stack">
      <label className="field">What do you need?<select value={part} onChange={e => setPart(e.target.value as keyof typeof REDIS_PARTS)}>{Object.entries(REDIS_PARTS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <Part />
      <p className="muted">Everything stays in this browser. CMDUS does not connect to a server. The rules are those of Redis 8.12. <Link to="/cheatsheets/redis">Redis cheat sheet</Link></p>
    </div>
  );
}
function RedisConf() {
  const [v, setV] = useState<ConfWish>({ purpose: 'cache', memory: '512mb', port: '6379', address: '' });
  const [r, bad] = useMemo(() => attempt(() => writeConf(v)), [v]);
  return (
    <>
      <label className="field">What is Redis for?<select value={v.purpose} onChange={e => setV({ ...v, purpose: e.target.value as ConfWish['purpose'] })}>{Object.entries(PURPOSES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <label className="field">Memory for the data<input className="mono" value={v.memory} spellCheck={false} onChange={e => setV({ ...v, memory: e.target.value })} /></label>
      <label className="field">Port<input className="mono" value={v.port} inputMode="numeric" onChange={e => setV({ ...v, port: e.target.value })} /></label>
      <label className="field">Address for other computers (empty: only this computer)<input className="mono" value={v.address} spellCheck={false} placeholder="10.0.0.5" onChange={e => setV({ ...v, address: e.target.value })} /></label>
      <Err msg={bad} />
      {r && COPY_UNIT(r, 'redis')}
      {v.address.trim() && <p className="diag warning">Also close the port in the firewall for everybody else. Redis sends data and passwords without encryption if you do not set up TLS.</p>}
      <p className="muted">Replace <code>{'<password>'}</code> with a long random password. Leave about a third of the computer’s memory free: saving and connections need memory too.</p>
    </>
  );
}
function RedisUser() {
  const [v, setV] = useState({ name: 'shop', keys: 'shop:*', channels: '', rights: 'write' });
  const [r, bad] = useMemo(() => attempt(() => writeUser(v)), [v]);
  return (
    <>
      <label className="field">User name<input className="mono" value={v.name} spellCheck={false} onChange={e => setV({ ...v, name: e.target.value })} /></label>
      <label className="field">Keys, as patterns with spaces between them<input className="mono" value={v.keys} spellCheck={false} onChange={e => setV({ ...v, keys: e.target.value })} /></label>
      <label className="field">Channels (can stay empty)<input className="mono" value={v.channels} spellCheck={false} onChange={e => setV({ ...v, channels: e.target.value })} /></label>
      <label className="field">Rights<select value={v.rights} onChange={e => setV({ ...v, rights: e.target.value })}>{Object.entries(USER_RIGHTS).map(([k, [, t]]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <Err msg={bad} />
      {r && <>
        {COPY_UNIT(`ACL GENPASS\n${r.command}\nACL SAVE`, 'redis')}
        <p><InlineMarkdown source={r.text} /></p>
        <p className="muted"><code>ACL GENPASS</code> shows a random password. Put it in place of <code>{'<password>'}</code>. <code>reset</code> removes all rights that a user with this name has. <code>ACL SAVE</code> needs an <code>aclfile</code> in <code>redis.conf</code>; without one, use <code>CONFIG REWRITE</code>.</p>
      </>}
    </>
  );
}
function RedisCheck() {
  const [t, setT] = useState('SETNX lock:report 1\nEXPIRE lock:report 30\nLPUSH jobs:mail a b\nSADD jobs:mail c\nZRANGE board 0 9 LIMIT 0 5\nKEYS session:*');
  const [r, bad] = useMemo(() => attempt(() => checkRedis(t)), [t]);
  const wrong = r?.filter(p => p.severity === 'error').length ?? 0;
  return (
    <>
      <label className="field">Commands, redis.conf or sentinel.conf<textarea rows={10} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <Err msg={bad} />
      {r && <>
        <p role="status">{wrong ? `${wrong} ${wrong === 1 ? 'error' : 'errors'} found.` : 'No errors found.'}</p>
        {r.length > 0 && <MysqlTableOf head={['Line', 'Hint']} rows={r.slice(0, 200).map(p => [String(p.line), `**${SSH_MARK[p.severity]}:** ${p.message}`])} />}
        <p className="muted">CMDUS does not know your data. It only sees what stands in these lines.</p>
        {t.length <= 20000 && <div className="row"><Link className="btn" to={`/explain?c=${encodeURIComponent(t)}&env=redis`}>Explain each word</Link></div>}
      </>}
    </>
  );
}
function RedisSlots() {
  const [t, setT] = useState('{user:1000}:profile\n{user:1000}:orders\nuser:1000:profile');
  const [r, bad] = useMemo(() => attempt(() => slotsOf(t)), [t]);
  return (
    <>
      <label className="field">Keys, one in each line<textarea rows={5} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <Err msg={bad} />
      {r && <>
        <p role="status">{r.rows.length < 2 ? `Hash slot ${r.rows[0].slot}.` : r.same ? 'All keys have the same hash slot. One command can use them together.' : 'The keys have different hash slots. In a cluster, one command with all of them fails with CROSSSLOT.'}</p>
        <div className="table-wrap"><table><thead><tr><th>Key</th><th>Part that counts</th><th>Hash slot</th></tr></thead><tbody>{r.rows.map((x, i) => <tr key={i}><td><code>{x.key}</code></td><td><code>{x.part}</code></td><td>{x.slot}</td></tr>)}</tbody></table></div>
        <p className="muted">A Redis Cluster spreads 16,384 hash slots over its nodes. If a key has braces, only the text inside counts. So keys that belong together stay together.</p>
      </>}
    </>
  );
}
function RedisCsv() {
  const [v, setV] = useState<CsvWish>({ text: 'id,name,city\n1,Ada Lovelace,London\n2,"Grace ""Amazing"" Hopper",New York\n', separator: ',', prefix: 'user:', id: 'id', kind: 'hash', seconds: '' });
  const [r, bad] = useMemo(() => attempt(() => csvToRedis(v)), [v]);
  return (
    <>
      <label className="field">CSV with the names of the fields in the first line<textarea rows={6} value={v.text} spellCheck={false} onChange={e => setV({ ...v, text: e.target.value })} /></label>
      <label className="field">Separator<select value={v.separator} onChange={e => setV({ ...v, separator: e.target.value })}><option value=",">Comma</option><option value=";">Semicolon</option><option value={'\t'}>Tab</option></select></label>
      <label className="field">Beginning of the keys<input className="mono" value={v.prefix} spellCheck={false} onChange={e => setV({ ...v, prefix: e.target.value })} /></label>
      <label className="field">Field that makes the key unique<input className="mono" value={v.id} spellCheck={false} onChange={e => setV({ ...v, id: e.target.value })} /></label>
      <label className="field">Save each row as<select value={v.kind} onChange={e => setV({ ...v, kind: e.target.value as CsvWish['kind'] })}><option value="hash">Hash (HSET)</option><option value="json">JSON (JSON.SET)</option></select></label>
      <label className="field">Lifetime in seconds (can stay empty)<input className="mono" value={v.seconds} inputMode="numeric" onChange={e => setV({ ...v, seconds: e.target.value })} /></label>
      <Err msg={bad} />
      {r && COPY_UNIT(r, 'redis')}
      <p className="muted">Save the commands as <code>data.txt</code> and run <code>redis-cli {'<'} data.txt</code>. If the server has a password, put it in the variable <code>REDISCLI_AUTH</code> first. Empty cells are left out.</p>
    </>
  );
}
function RedisErrors() {
  const [q, setQ] = useState('(error) WRONGTYPE Operation against a key holding the wrong kind of value');
  const r = useMemo(() => findRedisErrors(q), [q]);
  return (
    <>
      <label className="field">Message or words<input className="mono" value={q} spellCheck={false} onChange={e => setQ(e.target.value)} /></label>
      <p role="status">{r.length} {r.length === 1 ? 'error' : 'errors'}</p>
      {r.length ? <MysqlTableOf head={['Error', 'Meaning', 'What helps']} rows={r.map(e => [`\`${e.key}\``, e.title, e.help])} /> : <p className="muted">CMDUS knows only the most common errors.</p>}
    </>
  );
}
const MYSQL_PARTS = { table: 'Write a table', account: 'Create an account with rights', backup: 'Save and restore a database', check: 'Check a statement or my.cnf', insert: 'Turn CSV into INSERT', error: 'What does this error mean?' };
function Mysql() {
  const [part, setPart] = useState<keyof typeof MYSQL_PARTS>('table');
  const Part = { table: MysqlTable, account: MysqlAccount, backup: MysqlBackup, check: MysqlCheck, insert: MysqlInsert, error: MysqlErrors }[part];
  return (
    <div className="stack">
      <label className="field">What do you need?<select value={part} onChange={e => setPart(e.target.value as keyof typeof MYSQL_PARTS)}>{Object.entries(MYSQL_PARTS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <Part />
      <p className="muted">Everything stays in this browser. CMDUS does not connect to a database. The rules are those of MySQL 9.7. <Link to="/cheatsheets/mysql">MySQL cheat sheet</Link></p>
    </div>
  );
}
function MysqlTable() {
  const [v, setV] = useState({ table: 'products', columns: 'name text(100) index\nprice money\nstatus (new, sold, gone) = new\ndescription long optional\nuser_id -> users', id: true, times: true });
  const [r, bad] = useMemo(() => attempt(() => writeTable(v)), [v]);
  return (
    <>
      <label className="field">Name of the table<input className="mono" value={v.table} spellCheck={false} onChange={e => setV({ ...v, table: e.target.value })} /></label>
      <label className="field">Columns, one in each line<textarea rows={7} value={v.columns} spellCheck={false} onChange={e => setV({ ...v, columns: e.target.value })} /></label>
      <div className="row">
        <label><input type="checkbox" checked={v.id} onChange={e => setV({ ...v, id: e.target.checked })} /> Number as main key (<code>id</code>)</label>
        <label><input type="checkbox" checked={v.times} onChange={e => setV({ ...v, times: e.target.checked })} /> Times of creation and change</label>
      </div>
      <Err msg={bad} />
      {r && COPY_UNIT(r, 'mysql')}
      <details className="card"><summary>How to write a column</summary>
        <p>Write the name and the kind. After them can stand <code>optional</code>, <code>unique</code>, <code>index</code> or <code>= value</code>.</p>
        <div className="table-wrap"><table><thead><tr><th>Kind</th><th>Meaning</th><th>In MySQL</th></tr></thead><tbody>
          {Object.entries(COLUMN_KINDS).map(([k, [type, text]]) => <tr key={k}><td><code>{k}</code></td><td><InlineMarkdown source={text} /></td><td><code>{type}</code></td></tr>)}
          <tr><td><code>text(50)</code></td><td>text up to a length</td><td><code>VARCHAR(50)</code></td></tr>
          <tr><td><code>(a, b, c)</code></td><td>one of these texts</td><td><code>ENUM</code></td></tr>
          <tr><td><code>{'user_id -> users'}</code></td><td>number of a row in another table</td><td><code>FOREIGN KEY</code></td></tr>
        </tbody></table></div>
      </details>
    </>
  );
}
function MysqlAccount() {
  const [v, setV] = useState({ user: 'shop_app', host: 'localhost', database: 'shop', rights: 'write' });
  const [r, bad] = useMemo(() => attempt(() => writeAccount(v)), [v]);
  return (
    <>
      <label className="field">User name<input className="mono" value={v.user} spellCheck={false} onChange={e => setV({ ...v, user: e.target.value })} /></label>
      <label className="field">From which computer (<code>%</code> means from everywhere)<input className="mono" value={v.host} spellCheck={false} onChange={e => setV({ ...v, host: e.target.value })} /></label>
      <label className="field">Database<input className="mono" value={v.database} spellCheck={false} onChange={e => setV({ ...v, database: e.target.value })} /></label>
      <label className="field">Rights<select value={v.rights} onChange={e => setV({ ...v, rights: e.target.value })}>{Object.entries(RIGHTS).map(([k, [, t]]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <Err msg={bad} />
      {r && COPY_UNIT(r, 'mysql')}
      {v.host.trim() === '%' && <p className="diag warning">Everyone who reaches the server can try to log in. A part of the network such as <code>192.168.1.%</code> is safer.</p>}
      <p className="muted">MySQL makes a random password and shows it once. Save it then. CMDUS never asks for a password.</p>
    </>
  );
}
function MysqlBackup() {
  const [v, setV] = useState<BackupWish>({ database: 'shop', user: 'root', host: '', content: 'all', compress: true });
  const [r, bad] = useMemo(() => attempt(() => writeBackup(v)), [v]);
  return (
    <>
      <label className="field">Database<input className="mono" value={v.database} spellCheck={false} onChange={e => setV({ ...v, database: e.target.value })} /></label>
      <label className="field">User name<input className="mono" value={v.user} spellCheck={false} onChange={e => setV({ ...v, user: e.target.value })} /></label>
      <label className="field">Server (can stay empty: this computer)<input className="mono" value={v.host} spellCheck={false} onChange={e => setV({ ...v, host: e.target.value })} /></label>
      <label className="field">What to save<select value={v.content} onChange={e => setV({ ...v, content: e.target.value as BackupWish['content'] })}><option value="all">Everything</option><option value="structure">Only the structure</option><option value="rows">Only the rows</option></select></label>
      <div className="row"><label><input type="checkbox" checked={v.compress} onChange={e => setV({ ...v, compress: e.target.checked })} /> Compress with gzip</label></div>
      <Err msg={bad} />
      {r && <>
        <div className="card stack"><b>Save</b>{COPY_UNIT(r.save, 'bash')}</div>
        <div className="card stack"><b>Restore</b>{COPY_UNIT(r.restore, 'bash')}{v.content !== 'rows' && <p className="diag warning">Restoring replaces tables with the same name in <code>{v.database}</code>.</p>}</div>
        <p className="muted">The commands are for Bash. They ask for the password. Test a backup by restoring it into another database.</p>
      </>}
    </>
  );
}
function MysqlCheck() {
  const [t, setT] = useState("SELECT u.name, COUNT(*) AS orders\nFROM users u\nJOIN orders o ON o.user_id = u.id\nWHERE COUNT(*) > 3 AND u.city = NULL\nGROUP BY name\nLIMIT 10;");
  const [r, bad] = useMemo(() => attempt(() => checkMysql(t)), [t]);
  const wrong = r?.filter(p => p.severity === 'error').length ?? 0;
  return (
    <>
      <label className="field">Statements or option file<textarea rows={10} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <Err msg={bad} />
      {r && <>
        <p role="status">{wrong ? `${wrong} ${wrong === 1 ? 'error' : 'errors'} found.` : 'No errors found.'}</p>
        {r.length > 0 && <MysqlTableOf head={['Line', 'Hint']} rows={r.slice(0, 200).map(p => [String(p.line), `**${SSH_MARK[p.severity]}:** ${p.message}`])} />}
        <p className="muted">CMDUS does not know your tables and columns. To test a statement safely, put <code>EXPLAIN</code> before it, or run it between <code>START TRANSACTION</code> and <code>ROLLBACK</code>.</p>
        {t.length <= 20000 && <div className="row"><Link className="btn" to={`/explain?c=${encodeURIComponent(t)}&env=mysql`}>Explain each word</Link></div>}
      </>}
    </>
  );
}
function MysqlTableOf({ head, rows }: { head: string[]; rows: string[][] }) {
  return <div className="table-wrap"><table><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}><InlineMarkdown source={c} /></td>)}</tr>)}</tbody></table></div>;
}
function MysqlInsert() {
  const [t, setT] = useState("name,price,code\nTea,3.50,007\nAnna's cake,12,\n"), [table, setTable] = useState('products'), [sep, setSep] = useState(',');
  const [r, bad] = useMemo(() => attempt(() => csvToInsert(t, table, sep)), [t, table, sep]);
  return (
    <>
      <label className="field">CSV with the names of the columns in the first line<textarea rows={6} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <label className="field">Table<input className="mono" value={table} spellCheck={false} onChange={e => setTable(e.target.value)} /></label>
      <label className="field">Separator<select value={sep} onChange={e => setSep(e.target.value)}><option value=",">Comma</option><option value=";">Semicolon</option><option value={'\t'}>Tab</option></select></label>
      <Err msg={bad} />
      {r && COPY_UNIT(r, 'mysql')}
      <p className="muted">Empty cells become <code>NULL</code>. Large files are faster with <code>mysqlimport</code> or <code>LOAD DATA</code>.</p>
    </>
  );
}
function MysqlErrors() {
  const [q, setQ] = useState("ERROR 1045 (28000): Access denied for user 'anna'@'localhost' (using password: YES)");
  const r = useMemo(() => findErrors(q), [q]);
  return (
    <>
      <label className="field">Number, message or words<input className="mono" value={q} spellCheck={false} onChange={e => setQ(e.target.value)} /></label>
      <p role="status">{r.length} {r.length === 1 ? 'error' : 'errors'}</p>
      {r.length ? <MysqlTableOf head={['Number', 'Meaning', 'What helps']} rows={r.map(e => [`\`${e.number}\``, e.title, e.help])} /> : <p className="muted">CMDUS knows only the most common errors. The server explains others with <code>perror</code> and the number.</p>}
    </>
  );
}
function NginxWriter() {
  const [v, setV] = useState<Site>({ kind: 'proxy', names: 'example.com www.example.com', folder: '/var/www/example.com', target: '127.0.0.1:3000', to: 'https://example.org', https: true, websocket: false, compress: true, cache: true, password: false, upload: '' });
  const [r, bad] = useMemo(() => attempt(() => { const f = writeSite(v); return { ...f, problems: checkNginx(f.text).filter(p => p.severity !== 'info') }; }), [v]);
  const box = (k: 'https' | 'websocket' | 'compress' | 'cache' | 'password', label: string) => <label><input type="checkbox" checked={v[k]} onChange={e => setV({ ...v, [k]: e.target.checked })} /> {label}</label>;
  const files = v.kind === 'static' || v.kind === 'spa' || v.kind === 'php', proxied = v.kind === 'proxy' || v.kind === 'balance';
  return (
    <>
      <label className="field">Kind of website<select value={v.kind} onChange={e => { const kind = e.target.value as SiteKind; setV({ ...v, kind, target: kind === 'balance' ? '10.0.0.11:3000\n10.0.0.12:3000' : v.target.split('\n')[0] }); }}>{Object.entries(SITE_KINDS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <label className="field">Names of the website, separated by spaces<input className="mono" value={v.names} spellCheck={false} onChange={e => setV({ ...v, names: e.target.value })} /></label>
      {files && <label className="field">Folder with the files<input className="mono" value={v.folder} spellCheck={false} onChange={e => setV({ ...v, folder: e.target.value })} /></label>}
      {v.kind === 'proxy' && <label className="field">Address of the program<input className="mono" value={v.target} spellCheck={false} onChange={e => setV({ ...v, target: e.target.value })} /></label>}
      {v.kind === 'balance' && <label className="field">Servers, one in each line<textarea rows={3} value={v.target} spellCheck={false} onChange={e => setV({ ...v, target: e.target.value })} /></label>}
      {v.kind === 'redirect' ? <label className="field">New address<input className="mono" value={v.to} spellCheck={false} onChange={e => setV({ ...v, to: e.target.value })} /></label>
        : <label className="field">Largest upload (can stay empty: 1m)<input className="mono" value={v.upload} placeholder="20m" spellCheck={false} onChange={e => setV({ ...v, upload: e.target.value })} /></label>}
      <div className="row">
        {box('https', 'HTTPS with a certificate from Let\u2019s Encrypt')}
        {v.kind !== 'redirect' && box('compress', 'Compress')}
        {files && box('cache', 'Browsers keep pictures and scripts')}
        {proxied && box('websocket', 'WebSocket')}
        {v.kind !== 'redirect' && box('password', 'Ask for a password')}
      </div>
      <Err msg={bad} />
      {r && <>
        <div className="card stack"><b style={{ overflowWrap: 'anywhere' }}>{r.path}</b>{COPY_UNIT(r.text, 'nginx')}{r.problems.length > 0 && <UnitProblems list={r.problems} />}</div>
        <div className="card stack"><b>Set it up</b>{COPY_UNIT(r.commands.join('\n'), 'bash')}</div>
        {v.kind === 'php' && <p className="muted">The name of the socket differs. Look in <code>/run/php/</code>.</p>}
        {v.https && <p className="muted">Get the certificate before you save the file: without it, <code>nginx -t</code> reports an error. The name must already lead to this server. <code>http2 on;</code> needs nginx 1.25.1. In an older version, delete this line and write <code>listen 443 ssl http2;</code>.</p>}
      </>}
    </>
  );
}
function NginxCheck() {
  const [t, setT] = useState(NGINX_FILE);
  const [r, bad] = useMemo(() => attempt(() => checkNginx(t)), [t]);
  const wrong = r?.filter(p => p.severity === 'error').length ?? 0;
  return (
    <>
      <label className="field">Text of the configuration<textarea rows={14} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <Err msg={bad} />
      {r && t.trim() && <>
        <p role="status">{wrong ? `${wrong} ${wrong === 1 ? 'error' : 'errors'} found.` : 'No errors found.'}</p>
        {r.length > 0 && <UnitProblems list={r} />}
        {r.length > 200 && <p className="muted">Only the first 200 hints are shown.</p>}
        <p className="muted">CMDUS cannot see other files, modules, certificates and folders. On the server itself, <code>sudo nginx -t</code> checks more.</p>
        {t.length <= 20000 && <div className="row"><Link className="btn" to={`/explain?c=${encodeURIComponent(t)}&env=nginx`}>Explain each line</Link></div>}
      </>}
    </>
  );
}
function NginxFind() {
  const [t, setT] = useState(NGINX_FILE.replace('expires 7d', 'expires 7d;'));
  const [url, setUrl] = useState('http://example.com/images/logo.png');
  const [r, setR] = useState<{ ok: boolean; error?: string; found?: NginxFound } | null>(null);
  useEffect(() => {
    const w = new Worker(new URL('../toolbox/nginx.worker.ts', import.meta.url), { type: 'module' });
    const timer = setTimeout(() => { w.terminate(); setR({ ok: false, error: 'Stopped: a regular expression is too slow for this address.' }); }, 2000);
    w.onmessage = e => { clearTimeout(timer); setR(e.data); w.terminate(); };
    w.postMessage({ config: t, address: url });
    return () => { clearTimeout(timer); w.terminate(); };
  }, [t, url]);
  const f = r?.found;
  return (
    <>
      <label className="field">Text of the configuration<textarea rows={14} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <label className="field">Address<input className="mono" value={url} spellCheck={false} onChange={e => setUrl(e.target.value)} /></label>
      {r && !r.ok && <Err msg={r.error ?? ''} />}
      {f && <div className="card stack" role="status">
        <b style={{ overflowWrap: 'anywhere' }}>{f.location ? <>Line {f.line}: <code>{f.location}</code></> : 'No location'}</b>
        <p style={{ overflowWrap: 'anywhere' }}><code>{f.result}</code></p>
        <ol>{f.steps.map((s, i) => <li key={i} style={{ overflowWrap: 'anywhere' }}><InlineMarkdown source={s} /></li>)}</ol>
      </div>}
      <p className="muted">CMDUS does not follow <code>rewrite</code>, <code>try_files</code> and <code>include</code>. The browser reads regular expressions a little differently than nginx (PCRE).</p>
    </>
  );
}
function UnitWriter() {
  const [v, setV] = useState<Plan>({ name: 'my-app', description: 'My web app', command: '/usr/bin/node server.js', user: 'app', folder: '/srv/app', env: 'NODE_ENV=production', when: 'boot', calendar: 'Mon..Fri 09:00', every: '15min', restart: true, online: true, own: false, safe: false, memory: '' });
  const [r, bad] = useMemo(() => attempt(() => { const w = writeUnits(v); return { ...w, problems: w.files.map(f => checkUnit(f.text, (s, env) => explain(s, env)).filter(p => p.severity !== 'info')) }; }), [v]);
  const text = (k: 'name' | 'description' | 'command' | 'user' | 'folder' | 'memory' | 'calendar' | 'every', label: string, hint?: string) => <label className="field">{label}<input value={v[k]} placeholder={hint} spellCheck={false} onChange={e => setV({ ...v, [k]: e.target.value })} /></label>;
  const box = (k: 'restart' | 'online' | 'own' | 'safe', label: string) => <label><input type="checkbox" checked={v[k]} onChange={e => setV({ ...v, [k]: e.target.checked })} /> {label}</label>;
  const timed = v.when === 'calendar' || v.when === 'repeat';
  return (
    <>
      {text('name', 'Name')}
      {text('description', 'Description')}
      {text('command', 'Command')}
      <label className="field">When should it run?<select value={v.when} onChange={e => setV({ ...v, when: e.target.value as Plan['when'] })}><option value="boot">All the time, from the start of the computer</option><option value="calendar">At fixed times</option><option value="repeat">Again and again, with a pause</option><option value="manual">Only when I start it</option></select></label>
      {v.when === 'calendar' && text('calendar', 'Times', 'daily')}
      {v.when === 'repeat' && text('every', 'Time between two runs', '15min')}
      {box('own', 'Service of my own user, without root')}
      {!v.own && text('user', 'User (empty: root)')}
      {text('folder', 'Folder (can stay empty)')}
      {text('memory', 'Largest memory (can stay empty)', '512M')}
      <label className="field">Variables, one per line<textarea rows={3} value={v.env} spellCheck={false} onChange={e => setV({ ...v, env: e.target.value })} /></label>
      {!timed && box('restart', 'Start again after a crash')}
      {!v.own && box('online', 'Needs the network')}
      {box('safe', 'Add protection')}
      <Err msg={bad} />
      {r && <>
        {r.files.map((f, i) => <div key={f.path} className="card stack"><b style={{ overflowWrap: 'anywhere' }}>{f.path}</b>{COPY_UNIT(f.text, 'systemd')}{r.problems[i].length > 0 && <UnitProblems list={r.problems[i]} />}</div>)}
        <div className="card stack"><b>Check it and start it</b>{COPY_UNIT(r.commands.join('\n'), 'bash')}</div>
        {r.notes.map(n => <p key={n} className="muted"><InlineMarkdown source={n} /></p>)}
      </>}
    </>
  );
}
function UnitCheck() {
  const [t, setT] = useState(UNIT_FILE);
  const [r, bad] = useMemo(() => attempt(() => checkUnit(t, (s, env) => explain(s, env))), [t]);
  const wrong = r?.filter(p => p.severity === 'error').length ?? 0;
  return (
    <>
      <label className="field">Text of the unit file<textarea rows={14} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <Err msg={bad} />
      {r && t.trim() && <>
        <p role="status">{wrong ? `${wrong} ${wrong === 1 ? 'error' : 'errors'} found.` : 'No errors found.'}</p>
        {r.length > 0 && <UnitProblems list={r} />}
        {r.length > 200 && <p className="muted">Only the first 200 hints are shown.</p>}
        <p className="muted">CMDUS cannot see whether programs, users and folders exist. On the computer itself, <code>systemd-analyze verify name.service</code> checks more.</p>
        {t.length <= 20000 && <div className="row"><Link className="btn" to={`/explain?c=${encodeURIComponent(t)}&env=systemd`}>Explain each line</Link></div>}
      </>}
    </>
  );
}
function TimerTimes() {
  const [cal, setCal] = useState('Mon..Fri *-*-* 09:00'), [cron, setCron] = useState('*/15 9-17 * * 1-5');
  const [r, bad] = attempt(() => runs(cal, localClock(new Date())));
  const [lines, badCron] = attempt(() => cronToTimer(cron));
  return (
    <>
      <label className="field">Times as after <code>OnCalendar=</code><input className="mono" value={cal} spellCheck={false} onChange={e => setCal(e.target.value)} /></label>
      <Err msg={bad} />
      {r && <div className="card stack">
        <b>{r.words}</b>
        <p>Complete form: <code>{r.full}</code></p>
        {r.times.length ? <><p>Next times{r.zone ? ` in the time zone ${r.zone}, as if its clock were the same as yours` : ', by your clock'}:</p><ol>{r.times.map((d, i) => <li key={i}><code>{clockText(d)}</code></li>)}</ol></> : <p>This time never comes again.</p>}
      </div>}
      <label className="field">Or change a time of cron<input className="mono" value={cron} spellCheck={false} onChange={e => setCron(e.target.value)} /></label>
      <Err msg={badCron} />
      {lines && <>
        {COPY_UNIT(`[Timer]\n${lines.join('\n')}`, 'systemd')}
        {lines.length > 1 && <p className="muted">Cron runs on the day of the month and also on the weekday. That is why there are two lines.</p>}
        {lines[0].startsWith('OnCalendar=') && <div className="row"><button onClick={() => setCal(lines[0].slice(11))}>Show its times</button></div>}
      </>}
    </>
  );
}

function Netcat() {
  const [v, setV] = useState({ task: 'check' as Task, host: 'example.org', port: '443', file: 'photo.jpg', udp: false });
  const [r, bad] = attempt(() => netcat(v));
  const files = v.task === 'send' || v.task === 'receive', host = v.task !== 'listen' && v.task !== 'receive';
  return (
    <div className="stack">
      <label className="field">Task<select value={v.task} onChange={e => setV({ ...v, task: e.target.value as Task })}>{Object.entries(TASKS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      {host && <label className="field">Host<input value={v.host} spellCheck={false} onChange={e => setV({ ...v, host: e.target.value })} /></label>}
      <label className="field">Port<input value={v.port} inputMode="numeric" onChange={e => setV({ ...v, port: e.target.value })} /></label>
      {files && <label className="field">File<input value={v.file} spellCheck={false} onChange={e => setV({ ...v, file: e.target.value })} /></label>}
      <label><input type="checkbox" checked={v.udp} onChange={e => setV({ ...v, udp: e.target.checked })} /> UDP instead of TCP</label>
      <Err msg={bad} />
      {r?.map(x => (
        <div key={x.name} className="card stack"><b>{x.name}</b>
          {x.code && <div className="ex-line"><pre className="code">{x.code}</pre><Link className="btn small" to={`/explain?c=${encodeURIComponent(x.code)}&env=${x.env}`}>Explain</Link><button onClick={() => navigator.clipboard?.writeText(x.code!)}>Copy</button></div>}
          {x.notes.map(n => <p key={n} className="muted"><InlineMarkdown source={n} /></p>)}
        </div>
      ))}
      <p className="muted">CMDUS only writes the command. It does not connect to anything. Netcat does not encrypt: do not send secrets this way. Test only computers where you are allowed to. <Link to="/cheatsheets/netcat">Netcat cheat sheet</Link></p>
    </div>
  );
}

const PEM = `-----BEGIN CERTIFICATE-----
MIIC5zCCAc+gAwIBAgIUHo6zpWBiakSWLb5OOQiGJTjCaKIwDQYJKoZIhvcNAQEL
BQAwNjELMAkGA1UEBhMCREUxFTATBgNVBAoMDEV4YW1wbGUgw5ZyZzEQMA4GA1UE
AwwHVGVzdCBDQTAeFw0yNjEyMjQxMDIzMzZaFw0yNzAzMjQxMDIzMzZaMBYxFDAS
BgNVBAMMC2V4YW1wbGUub3JnMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEBV4g
ELkjmgzXYmwCOtAHkdj2h5LjDQom1o6oekT7Ec225dsDmTVVyiSBgX998fa9UbD5
XypD7r7YpusdRDb1AaOB1zCB1DBjBgNVHREEXDBaggtleGFtcGxlLm9yZ4INKi5l
eGFtcGxlLm9yZ4cEwAACB4cQIAENuAAAAAAAAAAAAAAAAYENYUBleGFtcGxlLm9y
Z4YVaHR0cHM6Ly9leGFtcGxlLm9yZy94MB0GA1UdJQQWMBQGCCsGAQUFBwMBBggr
BgEFBQcDAjAOBgNVHQ8BAf8EBAMCB4AwHQYDVR0OBBYEFAjUd6KnMrounQdafQRk
08q6Kh2HMB8GA1UdIwQYMBaAFGCk4ifJa7vhfIPTkd9Hez6rDH9HMA0GCSqGSIb3
DQEBCwUAA4IBAQCiSsVPD9m2gzX5cYE09w6FICgSDdTBBSwARFUN6ZUdjWGlciax
WC0kWHZOij7Su2izYMutJVYcP/BQl8MFDcAdQ++Yy2H7xVpK5dKoWue7fItFxkOo
U+v9PLOmUycGJO5DdVd7gWZKDe/T70PH8IWnk80+wLdy6ykdWqqzZKx7kBU3q34u
jRi/8EgsPpoVloijyDRt0SUQYxr3RnMA+X0RkHj0YZoFOUKG1n/m6IoosI6uH0GY
IH5X5GLxaEMMI+udAMLtX2EZsDPI1odhLAXeeoBap34vDvxln016WcKMThSekTGp
kcmcscHvY3mXFuB1PQuEEAmSz1igUH7F9zZ7
-----END CERTIFICATE-----`;

function PemCard({ item }: { item: PemItem }) {
  const [sha, setSha] = useState('');
  useEffect(() => {
    let live = true;
    setSha('');
    if (item.der && item.title === 'Certificate') fingerprint(item.der).then(x => { if (live) setSha(x); }).catch(() => {});
    return () => { live = false; };
  }, [item]);
  return (
    <div className="card stack"><b>{item.title}</b>
      <dl style={{ margin: 0 }}>{[...item.rows, ...(sha ? [['SHA-256 fingerprint', sha]] : [])].map(([k, v]) => <div key={k} style={{ marginBottom: 4 }}><dt className="muted">{k}</dt><dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{v}</dd></div>)}</dl>
      {item.notes.map(n => <p key={n} className="muted"><InlineMarkdown source={n} /></p>)}
    </div>
  );
}

function Certificates() {
  const [t, setT] = useState(PEM);
  const [r, bad] = useMemo(() => attempt(() => readPem(t)), [t]);
  return (
    <div className="stack">
      <label className="field">Certificate, request (CSR) or public key in PEM form<textarea rows={8} value={t} spellCheck={false} onChange={e => setT(e.target.value)} /></label>
      <p className="muted">Read in this browser, never sent. Do not paste private keys. CMDUS does not check signatures or if a certificate was revoked.</p>
      <Err msg={bad} />
      {r?.map((x, i) => <PemCard key={i} item={x} />)}
      <div className="row"><Link className="btn" to={`/explain?c=${encodeURIComponent('openssl x509 -in cert.pem -noout -text')}&env=bash`}>The same with openssl</Link><Link className="btn" to="/cheatsheets/openssl">OpenSSL cheat sheet</Link></div>
    </div>
  );
}

function Github() {
  const [t, setT] = useState('https://github.com/cli/cli/pull/123');
  const [r, bad] = attempt(() => urlToGh(t));
  return (
    <div className="stack">
      <label className="field">Address of a page on GitHub
        <input type="text" value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      </label>
      <p className="muted">Works with repositories, pull requests, issues, releases, runs of GitHub Actions, files, commits, searches, gists and the API. The address is only read here. Nothing is requested.</p>
      <Err msg={bad} />
      {r?.map(c => (
        <div key={c.command} className="stack">
          <p>{c.text}</p>
          <pre className="code out">{c.command}</pre>
          <div className="row"><button onClick={() => navigator.clipboard?.writeText(c.command)}>Copy</button><Link className="btn" to={`/explain?c=${encodeURIComponent(c.command)}&env=bash`}>Explain</Link></div>
        </div>
      ))}
    </div>
  );
}

function Lua() {
  const [t, setT] = useState(SAMPLE);
  const problems = useMemo(() => jsonProblems(t), [t]);
  const [r, bad] = attempt(() => jsonToLua(t));
  return (
    <div className="stack">
      <textarea rows={8} aria-label="JSON input" value={t} spellCheck={false} onChange={e => setT(e.target.value)} />
      {r !== null && <div className="row"><button onClick={() => navigator.clipboard?.writeText(r)}>Copy</button><Link className="btn" to={`/explain?c=${encodeURIComponent(r)}&env=lua`}>Explain</Link></div>}
      <p className="muted">Save the result as <code>data.lua</code> and load it with <code>require("data")</code>. In Lua, a field with <code>nil</code> does not exist, so <code>null</code> gets lost. Whole numbers above 2<sup>53</sup> are rounded.</p>
      <Err msg={bad && (problems.error ?? bad)} />
      {r !== null && <pre className="code out">{r}</pre>}
    </div>
  );
}

function Num({ id, label, value, set }: { id: string; label: string; value: string; set: (s: string) => void }) {
  return <><label htmlFor={id}>{label}</label><input id={id} className="mono" inputMode="decimal" style={{ width: '9ch' }} value={value} onChange={e => set(e.target.value)} /></>;
}

function Arduino() {
  const [supply, setSupply] = useState('5'), [led, setLed] = useState('2'), [ma, setMa] = useState('10');
  const [value, setValue] = useState('512'), [ref, setRef] = useState('5'), [bits, setBits] = useState('10');
  const [hz, setHz] = useState('1'), [mhz, setMhz] = useState('16');
  const n = (s: string) => (s.trim() ? Number(s.replace(',', '.')) : NaN);
  const [r, rErr] = attempt(() => ledResistor(n(supply), n(led), n(ma)));
  const [v, vErr] = attempt(() => analogVoltage(n(value), n(ref), n(bits)));
  const [t, tErr] = attempt(() => timer1(n(hz), n(mhz) * 1e6));
  const fix = (x: number, d = 2) => `${+x.toFixed(d)}`;
  return (
    <div className="stack">
      <h2>Resistor for an LED</h2>
      <div className="row"><Num id="a-supply" label="Supply (V)" value={supply} set={setSupply} /><Num id="a-led" label="LED (V)" value={led} set={setLed} /><Num id="a-ma" label="Current (mA)" value={ma} set={setMa} /></div>
      <Err msg={rErr} />
      {r && <p className="summary">Use <code>{r.standard} Ω</code>. Exact value: {fix(r.exact)} Ω. The current is then {fix(r.current)} mA, and the resistor turns {fix(r.power * 1000)} mW into heat.</p>}
      <p className="muted">A red LED needs about 2 V, a blue or white one about 3 V. An Uno R3 pin should not give more than 20 mA; other boards allow less.</p>
      <h2>Voltage from analogRead</h2>
      <div className="row"><Num id="a-value" label="Value" value={value} set={setValue} /><Num id="a-ref" label="Reference (V)" value={ref} set={setRef} />
        <label htmlFor="a-bits">Resolution</label><select id="a-bits" value={bits} onChange={e => setBits(e.target.value)}><option value="10">10 bits (Uno)</option><option value="12">12 bits (ESP32)</option><option value="14">14 bits (Uno R4)</option></select></div>
      <Err msg={vErr} />
      {v !== null && <p className="summary"><code>{fix(v, 4)} V</code></p>}
      <h2>Timer1 interrupt</h2>
      <div className="row"><Num id="a-hz" label="Times per second (Hz)" value={hz} set={setHz} /><Num id="a-mhz" label="Clock (MHz)" value={mhz} set={setMhz} /></div>
      <Err msg={tErr} />
      {t && <><p className="summary">Prescaler <code>{t.prescaler}</code>, compare value <code>{t.compare}</code>, real frequency {+t.actual.toPrecision(7)} Hz.</p>
        <div className="row"><button onClick={() => navigator.clipboard?.writeText(t.code)}>Copy</button><Link className="btn" to={`/explain?c=${encodeURIComponent(t.code)}&env=arduino`}>Explain</Link></div>
        <pre className="code out">{t.code}</pre></>}
      <p className="muted">Timer1 settings are for the ATmega328P (Uno R3, Nano, Pro Mini). The Servo library and PWM on the pins 9 and 10 use the same timer.</p>
    </div>
  );
}

function Time() {
  const [t, setT] = useState(String(Math.floor(Date.now() / 1000)));
  const [d, setD] = useState(new Date().toISOString().slice(0, 16));
  const [r, err] = attempt(() => fromTimestamp(t));
  const back = new Date(d);
  return (
    <div className="stack">
      <div className="row"><label htmlFor="ts">Timestamp</label><input id="ts" className="mono" value={t} onChange={e => setT(e.target.value)} /><button onClick={() => setT(String(Math.floor(Date.now() / 1000)))}>Now</button></div>
      <Err msg={err} />
      {r && <table><tbody><tr><th>UTC</th><td><code>{r.toISOString()}</code></td></tr><tr><th>Local</th><td><code>{r.toString()}</code></td></tr></tbody></table>}
      <div className="row"><label htmlFor="dt">Date (local)</label><input id="dt" type="datetime-local" value={d} onChange={e => setD(e.target.value)} />{!isNaN(back.getTime()) && <code>{Math.floor(back.getTime() / 1000)} s · {back.getTime()} ms</code>}</div>
    </div>
  );
}

const VIEWS: Record<string, () => ReactNode> = {
  builder: Builder, compare: Compare, validate: Validate, regex: Regex, cron: Cron, chmod: Chmod, curl: Curl, subnet: Subnet, netcat: Netcat, sed: Sed, netstat: Netstat, nginx: Nginx, mysql: Mysql, redis: Redis, nmap: Nmap, ssh: Ssh, tmux: Tmux, systemd: Systemd, pem: Certificates, json: Json, csv: Csv, html: Html, jsx: Jsx, selenium: Locators, css: Css, yaml: Yaml, toml: Toml, typescript: TypeScript, arduino: Arduino, compose: Compose, php: Php, properties: Properties, cpp: Cpp, batch: Batch, dart: Dart, csharp: Csharp, rust: Rust, kotlin: Kotlin, swift: Swift, ruby: Ruby, perl: Perl, django: Django, flask: Flask, vue: Vue, nix: Nix, lua: Lua, vimrc: Vimrc, github: Github, actions: Workflow, gitignore: Gitignore, grep: GrepTranslator, c: C, time: Time,
  url: () => <TwoWay label="URL" enc={encodeURIComponent} dec={decodeURIComponent} />,
  base64: () => <TwoWay label="Base64" enc={b64encode} dec={b64decode} />,
};

export default function ToolboxPage() {
  const { tool = 'builder' } = useParams();
  const nav = useNavigate();
  const View = VIEWS[tool] ?? Builder;
  return (
    <>
      <h1>Developer Toolbox</h1>
      <p className="lede">Calculators and converters that run entirely in your browser.</p>
      <div className="tabs" role="tablist" aria-label="Tools">
        {TOOLS.map(([id, label]) => <button key={id} role="tab" aria-selected={tool === id} onClick={() => nav(`/toolbox/${id}`)}>{label}</button>)}
      </div>
      <section role="tabpanel" aria-label={TOOLS.find(t => t[0] === tool)?.[1]}><View /></section>
    </>
  );
}
