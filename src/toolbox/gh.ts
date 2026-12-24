/** Turns an address of GitHub into commands of GitHub CLI. Nothing is requested: only the text of the address is read. */

export interface GhCommand { command: string; text: string }

/** Puts a value in quotes if the shell could change it. A value that `gh` would read as an option is refused. */
const word = (s: string, dash = false) => {
  if (s.startsWith('-') && !dash) throw new Error('A name in this address starts with `-`, so `gh` would read it as an option.');
  return /^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`;
};

export function urlToGh(input: string): GhCommand[] {
  const text = input.trim();
  if (!text) return [];
  if (text.length > 2000) throw new Error('This address is too long.');
  const ssh = /^(?:ssh:\/\/)?git@([\w.-]+)[:/](.+)$/.exec(text);
  let url: URL;
  try { url = new URL(ssh ? `https://${ssh[1]}/${ssh[2]}` : /^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { throw new Error('This is not an address.'); }
  let parts: string[];
  try { parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { throw new Error('This address has a `%` that is not valid.'); }
  if (parts.some(p => /[\u0000-\u001f\u007f]/.test(p))) throw new Error('This address contains control characters.');
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const out: GhCommand[] = [];
  const add = (command: string, what: string) => { out.push({ command, text: what }); };
  if (host === 'api.github.com' || parts[0] === 'api' && parts[1] === 'v3') {
    const path = (host === 'api.github.com' ? parts : parts.slice(2)).map(encodeURIComponent).join('/') + url.search;
    if (!path) throw new Error('This address has no path of the API.');
    const at = host === 'api.github.com' ? '' : `--hostname ${host} `;
    add(`gh api ${at}${word(path)}`, 'Get the answer of the API.');
    add(`gh api ${at}--paginate ${word(path)}`, 'Get all pages.');
    return out;
  }
  if (host === 'gist.github.com') {
    const id = parts.at(-1);
    if (!id || !/^[0-9a-f]{8,}$/i.test(id)) throw new Error('This address does not name a gist.');
    add(`gh gist view ${id}`, 'Show the gist.');
    add(`gh gist clone ${id}`, 'Download it with Git.');
    add(`gh gist edit ${id}`, 'Change it. This only works for your own gists.');
    return out;
  }
  if (host === 'raw.githubusercontent.com') {
    const [o, r, ref, ...file] = parts;
    if (!file.length) throw new Error('This address does not name a file.');
    // refs/heads/main/file
    const long = ref === 'refs' && file.length > 2, branch = long ? file[1] : ref, path = long ? file.slice(2) : file;
    add(`gh api ${word(`repos/${o}/${r}/contents/${path.map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`)} -H 'Accept: application/vnd.github.raw+json'`, 'Print the file.');
    return out;
  }
  if (host !== 'github.com' && !/(^|\.)ghe\.com$/.test(host) && !/github|^git\./.test(host)) throw new Error('This is not an address of GitHub.');
  const [owner, name, kind, id, ...rest] = parts;
  if (!owner) throw new Error('This address has no repository.');
  const SITE = ['settings', 'notifications', 'marketplace', 'explore', 'topics', 'trending', 'login', 'features', 'pricing', 'about', 'sponsors', 'codespaces', 'issues', 'pulls', 'new', 'apps', 'enterprise'];
  if (owner === 'search') {
    const q = url.searchParams.get('q'), type = { issues: 'issues', pullrequests: 'prs', commits: 'commits', code: 'code', repositories: 'repos' }[url.searchParams.get('type') ?? 'repositories'];
    if (!q || !type) throw new Error('This search has no command in GitHub CLI.');
    // Terms with a leading minus need `--` before them.
    const terms = q.match(/-?[\w-]+:"[^"]*"|"[^"]*"|\S+/g) ?? [];
    add(`gh search ${type} ${terms.some(t => t.startsWith('-')) ? '-- ' : ''}${terms.map(t => word(/^"[^"]*"$/.test(t) ? t.slice(1, -1) : t.replace(/"/g, ''), true)).join(' ')}`, 'Search in the terminal.');
    return out;
  }
  if (owner === 'orgs' && name) {
    if (kind === 'projects' && /^\d+$/.test(id ?? '')) add(`gh project view ${id} --owner ${word(name)}`, 'Show the project.');
    else add(`gh repo list ${word(name)}`, 'List the repositories.');
    return out;
  }
  if (owner === 'users' && kind === 'projects' && /^\d+$/.test(id ?? '')) { add(`gh project view ${id} --owner ${word(name)}`, 'Show the project.'); return out; }
  if (SITE.includes(owner)) throw new Error('This page does not belong to a repository.');
  if (!name) { add(`gh repo list ${word(owner)}`, 'List the repositories.'); return out; }
  const repo = `${host === 'github.com' ? '' : `${host}/`}${owner}/${name.replace(/\.git$/, '')}`;
  if (!/^[\w.-]+(\/[\w.-]+){1,2}$/.test(repo) || repo.startsWith('-')) throw new Error('The name of the repository is not valid.');
  const R = `-R ${repo}`, num = /^\d+$/.test(id ?? '');
  if (kind === 'pull' && num) {
    add(`gh pr view ${id} ${R}`, 'Show the pull request.');
    if (rest[0] === 'files') add(`gh pr diff ${id} ${R}`, 'Show the changes.');
    add(`gh pr checkout ${id} ${R}`, 'Get the branch. Run it in a copy of the repository.');
    if (rest[0] !== 'files') add(`gh pr diff ${id} ${R}`, 'Show the changes.');
    add(`gh pr checks ${id} ${R}`, 'Show the results of the checks.');
  } else if (kind === 'issues' && num) {
    add(`gh issue view ${id} ${R} --comments`, 'Show the issue with its comments.');
    add(`gh issue develop ${id} ${R} --checkout`, 'Create a branch for it. Run it in a copy of the repository.');
    add(`gh issue comment ${id} ${R}`, 'Write a comment.');
  } else if (kind === 'pulls') add(`gh pr list ${R}`, 'List the open pull requests.');
  else if (kind === 'issues') { const q = url.searchParams.get('q'); add(`gh issue list ${R}${q ? ` --search ${word(q, true)}` : ''}`, q ? 'List the issues of this search.' : 'List the open issues.'); }
  else if (kind === 'labels') add(`gh label list ${R}`, 'List the labels.');
  else if (kind === 'releases') {
    const tag = id === 'tag' || id === 'download' ? rest[0] : undefined;
    if (id === 'download' && tag && rest[1]) add(`gh release download ${word(tag)} ${R} --pattern ${word(rest[1])}`, 'Download this file.');
    else if (tag) { add(`gh release view ${word(tag)} ${R}`, 'Show the release.'); add(`gh release download ${word(tag)} ${R}`, 'Download its files.'); }
    else if (id === 'latest') { add(`gh release view ${R}`, 'Show the latest release.'); add(`gh release download ${R}`, 'Download its files.'); }
    else add(`gh release list ${R}`, 'List the releases.');
  } else if (kind === 'actions') {
    if (id === 'runs' && /^\d+$/.test(rest[0] ?? '')) {
      const job = rest[1] === 'job' && /^\d+$/.test(rest[2] ?? '') ? rest[2] : '';
      if (job) add(`gh run view ${R} --job ${job} --log`, 'Show the log of this job.');
      add(`gh run view ${rest[0]} ${R}`, 'Show the run.');
      add(`gh run view ${rest[0]} ${R} --log-failed`, 'Show the log of the steps that failed.');
      add(`gh run watch ${rest[0]} ${R} --exit-status`, 'Wait until it ends.');
      add(`gh run download ${rest[0]} ${R}`, 'Download the files that it stored.');
    } else if (id === 'workflows' && rest[0]) { add(`gh run list ${R} --workflow ${word(rest[0])}`, 'List the runs of this workflow.'); add(`gh workflow view ${word(rest[0])} ${R} --yaml`, 'Show the file of the workflow.'); }
    else add(`gh run list ${R}`, 'List the last runs.');
  } else if ((kind === 'blob' || kind === 'raw') && id && rest.length) {
    const line = /^#L(\d+)/.exec(url.hash)?.[1];
    add(`gh api ${word(`repos/${owner}/${name}/contents/${rest.map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(id)}`)} -H 'Accept: application/vnd.github.raw+json'${host === 'github.com' ? '' : ` --hostname ${host}`}`, 'Print the file.');
    add(`gh browse ${word(`${rest.join('/')}${line ? `:${line}` : ''}`)} --branch ${word(id)} ${R}`, 'Open it in the browser.');
  } else if (kind === 'commit' && id) {
    add(`gh api repos/${owner}/${name.replace(/\.git$/, '')}/commits/${word(id)}${host === 'github.com' ? '' : ` --hostname ${host}`}`, 'Get the commit from the API.');
    add(`gh browse ${word(id)} ${R}`, 'Open it in the browser.');
  } else if (kind === 'compare' && id) {
    const [base, head] = id.split('...');
    if (head) add(`gh pr create ${R} --base ${word(base)} --head ${word(head)}`, 'Create a pull request from these branches.');
  } else if (kind === 'wiki') add(`gh browse --wiki ${R}`, 'Open the wiki in the browser.');
  else if (kind === 'settings') add(`gh browse --settings ${R}`, 'Open the settings in the browser.');
  if (!out.length || !kind) {
    const branch = kind === 'tree' && id && !rest.length ? id : '';
    add(`gh repo clone ${repo}${branch ? ` -- --branch ${word(branch)}` : ''}`, branch ? 'Download the repository with this branch.' : 'Download the repository with Git.');
    add(`gh repo view ${repo}${branch ? ` --branch ${word(branch)}` : ''}`, 'Show its description and README.');
    add(`gh repo fork ${repo} --clone`, 'Create your own copy and download it.');
  }
  return out;
}
