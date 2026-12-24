/** Writes a workflow of GitHub Actions that runs the given commands. The commands are only copied as text. */

export interface WorkflowOptions { commands: string; name?: string; push?: boolean; pull?: boolean; manual?: boolean; cron?: string; branch?: string; os?: string[]; versions?: string }

/** Programs that need a setup step. The versions of the actions were current in December 2026. */
interface Tool { id: string; label: string; test: RegExp; uses: string; key?: string; version?: string; with?: (commands: string) => string[]; before?: (commands: string) => string[] }
const AT = '(?:^|[;&|(]\\s*|\\b(?:sudo|time|env)\\s+)';
const word = (names: string) => new RegExp(`${AT}(?:${names})(?=\\s|$)`, 'm');
const PNPM = word('pnpm|pnpx');
const TOOLS: Tool[] = [
  { id: 'node', label: 'Node.js', test: word('npm|npx|node|yarn|pnpm|pnpx|corepack|tsc'), uses: 'actions/setup-node@v7', key: 'node-version', version: '24', with: c => (PNPM.test(c) ? ['cache: pnpm'] : word('yarn').test(c) ? ['cache: yarn'] : word('npm').test(c) ? ['cache: npm'] : []), before: c => (PNPM.test(c) ? ['- uses: pnpm/action-setup@v6'] : []) },
  { id: 'bun', label: 'Bun', test: word('bun|bunx'), uses: 'oven-sh/setup-bun@v2', key: 'bun-version', version: 'latest' },
  { id: 'deno', label: 'Deno', test: word('deno'), uses: 'denoland/setup-deno@v2', key: 'deno-version', version: 'v2.x' },
  { id: 'python', label: 'Python', test: word('python3?|pip3?|pytest|tox|poetry|pipenv'), uses: 'actions/setup-python@v7', key: 'python-version', version: '3.14' },
  { id: 'uv', label: 'uv', test: word('uv|uvx'), uses: 'astral-sh/setup-uv@v10.4.2' },
  { id: 'go', label: 'Go', test: word('go|gofmt'), uses: 'actions/setup-go@v7', key: 'go-version', version: 'stable' },
  { id: 'java', label: 'Java', test: word('mvn|\\./mvnw|gradle|\\./gradlew|javac?'), uses: 'actions/setup-java@v6', key: 'java-version', version: '25', with: c => ['distribution: temurin', ...(word('mvn|\\./mvnw').test(c) ? ['cache: maven'] : word('gradle|\\./gradlew').test(c) ? ['cache: gradle'] : [])] },
  { id: 'dotnet', label: '.NET', test: word('dotnet'), uses: 'actions/setup-dotnet@v6', key: 'dotnet-version', version: '10.0.x' },
  { id: 'rust', label: 'Rust', test: word('cargo|rustc'), uses: 'dtolnay/rust-toolchain@stable' },
  { id: 'ruby', label: 'Ruby', test: word('ruby|bundle|gem|rake|rspec'), uses: 'ruby/setup-ruby@v1', key: 'ruby-version', version: '3.4', with: c => (word('bundle').test(c) ? ['bundler-cache: true'] : []) },
  { id: 'php', label: 'PHP', test: word('php|composer|phpunit'), uses: 'shivammathur/setup-php@v2', key: 'php-version', version: '8.5' },
];
export const SYSTEMS = ['ubuntu-latest', 'windows-latest', 'macos-latest'];

/** Text as a YAML value. Text that YAML could read in another way gets quotes. */
const plain = (s: string) => /^[A-Za-z./][^\n]*$/.test(s) && !/:(\s|$)|\s#|\s$/.test(s) && !/^(true|false|null|yes|no|on|off|y|n)$/i.test(s);
const scalar = (s: string) => (plain(s) ? s : `'${s.replace(/'/g, "''")}'`);
/** Lines that change the shell for the next lines, or that belong together. */
const TOGETHER = /^\s*(cd|export|source|\.|set|unset|alias|pushd|shopt|umask|if|then|else|elif|fi|for|while|until|do|done|case|esac|function|\{|\}|\))(\s|;|$)|<<|\\$|^\s*[A-Za-z_]\w*\+?=\S*\s*$|^\s*[\w-]+\s*\(\)|[|&({]\s*$|^\s/;

export function commandsToWorkflow(o: WorkflowOptions): { code: string; notes: string[] } {
  const text = o.commands.replace(/\r/g, '').replace(/\n+$/, '');
  if (!text.trim()) throw new Error('Enter at least one command.');
  if (text.length > 10000) throw new Error('This text is too long.');
  if (text.includes('\t') && /^\t/m.test(text)) throw new Error('A line begins with a tab. Use spaces.');
  const notes: string[] = [], lines = text.split('\n'), out: string[] = [];
  const branch = (o.branch ?? 'main').trim() || 'main';
  if (/[\s~^:\\]/.test(branch)) throw new Error('This is not the name of a branch.');
  const os = (o.os ?? []).filter(x => SYSTEMS.includes(x)), systems = os.length ? os : ['ubuntu-latest'];
  const code = lines.filter(l => !/^\s*#/.test(l)).join('\n');
  const tools = TOOLS.filter(t => t.test.test(code));
  const versions = (o.versions ?? '').split(/[\s,]+/).filter(Boolean);
  if (versions.some(v => !/^[\w.*/+-]+$/.test(v))) throw new Error('A version has only letters, digits, dots, `*`, `/`, `+` and `-`.');
  const main = tools.find(t => t.key), many = !!main && versions.length > 1;
  if (versions.length && !main) notes.push('The versions are not used, because no command belongs to a language with a version here.');
  if (main && versions.length && tools.filter(t => t.key).length > 1) notes.push(`The versions are used for ${main.label}.`);

  out.push(`name: ${scalar((o.name ?? '').replace(/\s+/g, ' ').trim() || 'CI')}`, '', 'on:');
  const events = out.length;
  if (o.push) out.push('  push:', `    branches: [${/^[\w./-]+$/.test(branch) ? scalar(branch) : `'${branch.replace(/'/g, "''")}'`}]`);
  if (o.pull) out.push('  pull_request:');
  if (o.manual) out.push('  workflow_dispatch:');
  const cron = (o.cron ?? '').trim();
  if (cron) { if (!/^[\w*/,-]+( +[\w*/,-]+){4}$/.test(cron)) throw new Error('A schedule needs five fields, e.g. `0 6 * * 1`.'); out.push('  schedule:', `    - cron: '${cron}'`); }
  if (out.length === events) throw new Error('Choose at least one event.');
  out.push('', 'permissions:', '  contents: read', '', 'jobs:', '  build:', `    runs-on: ${systems.length > 1 ? '${{ matrix.os }}' : systems[0]}`, '    timeout-minutes: 15');
  if (systems.length > 1 || many) {
    out.push('    strategy:', '      fail-fast: false', '      matrix:');
    if (systems.length > 1) out.push(`        os: [${systems.join(', ')}]`);
    if (many) out.push(`        ${main!.id}: [${versions.map(v => `'${v}'`).join(', ')}]`);
  }
  out.push('    steps:', '      - uses: actions/checkout@v7');
  for (const t of tools) {
    for (const l of t.before?.(code) ?? []) out.push(`      ${l}`);
    out.push(`      - uses: ${t.uses}`);
    const inputs = [...(t.key ? [`${t.key}: ${t === main && many ? `\${{ matrix.${t.id} }}` : `'${t === main && versions[0] || t.version}'`}`] : []), ...(t.with?.(code) ?? [])];
    if (inputs.length) out.push('        with:', ...inputs.map(i => `          ${i}`));
  }
  if (lines.some(l => TOGETHER.test(l))) {
    // YAML would read the spaces of a first line as the indentation.
    if (/^\s/.test(lines.find(l => l.trim())!)) throw new Error('The first line begins with a space.');
    if (systems.includes('windows-latest')) out.push('      - shell: bash', '        run: |'); else out.push('      - run: |');
    for (const l of lines) out.push(l.trim() ? `          ${l}` : '');
    notes.push('The commands stay in one step. Each step starts a new shell, so a `cd` or a variable would not reach the next step.');
  } else for (const l of lines) {
    if (!l.trim()) continue;
    if (/^\s*#/.test(l)) { out.push(`      ${l.trim()}`); continue; }
    if (plain(l.trim())) out.push(`      - run: ${l.trim()}`); else out.push('      - run: |', `          ${l.trim()}`);
  }
  if (systems.length > 1 && systems.includes('windows-latest') && !lines.some(l => TOGETHER.test(l))) notes.push('On Windows the commands run in PowerShell. Add `shell: bash` to a step for Bash.');
  if (/\bsudo\b/.test(code) && systems.includes('windows-latest')) notes.push('Windows machines do not need `sudo`.');
  if (PNPM.test(code)) notes.push('`pnpm/action-setup` reads the version from `packageManager` in `package.json`. Without it, add `version`.');
  if (/\$\{\{/.test(code)) notes.push('GitHub replaces `${{ }}` before the shell reads the command.');
  return { code: `${out.join('\n')}\n`, notes };
}
