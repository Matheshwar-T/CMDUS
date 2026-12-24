/** Explains the values of GitHub CLI: JSON fields, search terms, API paths and parameters. */
import { Builder, code, type Out } from './builder';
import { FIELDS, FIELD_TEXT } from './ghdata';

/** `number,title` after `--json`. `command` is the path without `gh`, such as `pr list`. */
export function ghFields(src: string, command: string): Out {
  const b = new Builder(src), known = Object.hasOwn(FIELDS, command) ? FIELDS[command].split(' ') : undefined;
  for (const m of src.matchAll(/[^,]+/g)) {
    const f = m[0].trim(), s = m.index + m[0].indexOf(f);
    if (!f) continue;
    const ok = known ? known.includes(f) : Object.hasOwn(FIELD_TEXT, f);
    b.add('identifier', s, s + f.length, ok ? FIELD_TEXT[f] : `${code(`gh ${command}`)} has no field with this name.`, undefined, ok ? 'verified' : 'unknown');
    if (!ok && known) {
      const near = known.find(k => k.toLowerCase() === f.toLowerCase()) ?? known.find(k => k.startsWith(f) || f.startsWith(k));
      b.error(`${code(`gh ${command}`)} has no field ${code(f)}.${near ? ` Did you mean ${code(near)}?` : ' Run the command with `--json` alone to see all fields.'}`, s, s + f.length);
    }
  }
  return b;
}

const IS: Record<string, string> = { open: 'that are open', closed: 'that are closed', merged: 'that are merged', unmerged: 'that are closed without a merge', draft: 'that are drafts', pr: 'that are pull requests', issue: 'that are issues', public: 'in public repositories', private: 'in private repositories', locked: 'with a locked conversation', unlocked: 'with an open conversation', queued: 'that wait in the merge queue', blocked: 'that are blocked', blocking: 'that block others', archived: 'that are archived' };
const TERMS: Record<string, string> = {
  is: 'Kind or state', state: 'State', type: 'Kind', author: 'Author', assignee: 'Assigned person', mentions: 'Mentioned person', commenter: 'Person who commented', involves: 'Person who is involved in any way', team: 'Mentioned team', 'team-review-requested': 'Team that should review', 'review-requested': 'Person or team that should review', 'user-review-requested': 'Person who should review', 'reviewed-by': 'Person who reviewed', review: 'Result of the reviews', reviewer: 'Reviewer', label: 'Label', milestone: 'Milestone', project: 'Project', no: 'Missing part', repo: 'Repository', org: 'Organization', user: 'Owner', language: 'Programming language', head: 'Branch with the changes', base: 'Base branch', status: 'Result of the checks', sha: 'Commit', draft: 'Draft', in: 'Where the words are', linked: 'Linked issue or pull request', reason: 'Reason for closing', app: 'App that created it', archived: 'Archived repository',
  created: 'Date of creation', updated: 'Date of the last change', closed: 'Date of closing', merged: 'Date of the merge', pushed: 'Date of the last push', comments: 'Number of comments', interactions: 'Number of reactions and comments', reactions: 'Number of reactions', sort: 'Order', stars: 'Number of stars', forks: 'Number of forks', followers: 'Number of followers', size: 'Size in kilobytes', topic: 'Topic', topics: 'Number of topics', license: 'License', fork: 'Whether forks are included', 'good-first-issues': 'Number of issues for beginners', 'help-wanted-issues': 'Number of issues that need help', path: 'Path of the file', filename: 'Name of the file', extension: 'Ending of the file', content: 'Content of the file', symbol: 'Name of a function or class', hash: 'Commit', parent: 'Commit before it', tree: 'Tree of the commit', merge: 'Whether it is a merge commit', committer: 'Who made the commit', 'author-name': 'Name of the author', 'author-email': 'Email of the author', 'author-date': 'Date of the author', 'committer-name': 'Name of the committer', 'committer-email': 'Email of the committer', 'committer-date': 'Date of the commit', mirror: 'Whether it is a mirror', template: 'Whether it is a template',
};

/** Reads `>10`, `10..20` and `2026-01-01`. */
function amount(v: string): string {
  const m = /^(>=|<=|>|<)(.+)$/.exec(v), r = /^(.+)\.\.(.+)$/.exec(v);
  if (m) return `${{ '>': 'more or later than', '>=': 'at least or from', '<': 'less or earlier than', '<=': 'at most or until' }[m[1]]} ${code(m[2])}`;
  if (r) return r[1] === '*' ? `up to ${code(r[2])}` : r[2] === '*' ? `from ${code(r[1])}` : `from ${code(r[1])} to ${code(r[2])}`;
  return code(v);
}

/** Search terms of GitHub, such as `is:open label:bug -author:@me`. */
export function ghSearch(src: string): Out {
  const b = new Builder(src);
  for (const m of src.matchAll(/(-?)([a-z][a-z-]*):(\\?"[^"]*"|[^\s"()]+)|-?"[^"]*"|[()]|[^\s()]+/g)) {
    const s = m.index, e = s + m[0].length, not = m[1] === '-';
    if (m[2] && !m[3].startsWith('//')) {
      const v = m[3].replace(/^\\?"|\\?"$/g, '');
      if (!Object.hasOwn(TERMS, m[2])) { b.add('unknown', s, e, 'Search term that is not known here.', undefined, 'unknown'); continue; }
      const is = m[2] === 'is' && Object.hasOwn(IS, v) ? IS[v] : '';
      b.add('option', s, e, is ? `Only entries ${not ? 'other than those ' : ''}${is}.` : m[2] === 'no' ? `Only entries without: ${code(v)}.` : m[2] === 'sort' ? `Sorts by ${code(v.replace(/-(asc|desc)$/, ''))}${v.endsWith('-asc') ? ', lowest first' : ', highest first'}.` : `${TERMS[m[2]]}: ${not ? 'not ' : ''}${amount(v)}${v === '@me' ? ', which is you' : ''}.`);
    } else if (/^(OR|AND|NOT)$/.test(m[0])) b.add('operator', s, e, { OR: 'One of both sides.', AND: 'Both sides.', NOT: 'Not the next part.' }[m[0]]!);
    else if (/^[()]$/.test(m[0])) b.add('operator', s, e, 'Group.');
    else b.add('string', s, e, m[0].startsWith('-') && m[0].length > 1 ? 'Entries with this text are left out.' : m[0].startsWith('"') ? 'Exactly this text.' : 'Word to look for.');
  }
  return b;
}

const API: Record<string, string> = {
  repos: 'Repositories.', user: 'You, the account that is logged in.', users: 'Accounts.', orgs: 'Organizations.', issues: 'Issues. Pull requests count as issues too.', pulls: 'Pull requests.', releases: 'Releases.', latest: 'The latest one.', tags: 'Tags.', branches: 'Branches.', protection: 'Protection rules of the branch.', commits: 'Commits.', contents: 'Files and directories.', readme: 'The README file.', actions: 'GitHub Actions.', workflows: 'Workflows.', runs: 'Runs of workflows.', jobs: 'Jobs of a run.', logs: 'Logs.', artifacts: 'Files that a run has stored.', caches: 'Caches.', secrets: 'Secrets. Only their names can be read.', variables: 'Variables.', dispatches: 'Starts a workflow.', comments: 'Comments.', reviews: 'Reviews.', labels: 'Labels.', milestones: 'Milestones.', assignees: 'People who can be assigned.', collaborators: 'People with access.', contributors: 'People who made commits.', languages: 'Programming languages.', topics: 'Topics.', forks: 'Forks.', stargazers: 'People who gave a star.', subscribers: 'People who watch the repository.', hooks: 'Webhooks.', keys: 'Keys.', deployments: 'Deployments.', environments: 'Environments for deployments.', pages: 'GitHub Pages.', traffic: 'Visits.', views: 'Views.', clones: 'Clones.', compare: 'Difference between two versions.', merges: 'Merges a branch.', merge: 'Merge of the pull request.', files: 'Changed files.', git: 'Data of Git.', refs: 'Branches and tags.', trees: 'Directories of a commit.', blobs: 'Contents of files.', search: 'Search.', repositories: 'Repositories.', code: 'Code.', notifications: 'Your notifications.', gists: 'Gists.', rate_limit: 'How many requests you have left.', starred: 'Repositories with your star.', members: 'Members.', teams: 'Teams.', invitations: 'Invitations.', events: 'Events.', statuses: 'Results of checks for a commit.', status: 'Result of all checks.', 'check-runs': 'Checks.', 'check-suites': 'Groups of checks.', rulesets: 'Rules for branches and tags.', timeline: 'Everything that has happened.', reactions: 'Reactions.', stats: 'Statistics.', dependabot: 'Dependabot.', alerts: 'Warnings.', 'code-scanning': 'Results of code scanning.', 'secret-scanning': 'Secrets that were found.', meta: 'Information about GitHub, such as its IP addresses.', zen: 'A saying of GitHub.', emails: 'Your email addresses.', followers: 'Followers.', following: 'People who are followed.', subscription: 'Whether you watch it.', packages: 'Packages.', versions: 'Versions.', generate: 'Creates a repository from a template.', transfer: 'Moves it to another owner.', lock: 'Lock of the conversation.', rerun: 'Starts the run again.', cancel: 'Cancels the run.', approve: 'Approves the run.', 'requested_reviewers': 'People who should review.', gitignore: 'Templates for `.gitignore`.', licenses: 'Licenses.', license: 'License.', emojis: 'Emojis of GitHub.', octocat: 'Picture of the mascot.', markdown: 'Changes Markdown to HTML.', projects: 'Projects.', attestations: 'Signed proofs of files.', runners: 'Computers that run the jobs.', permissions: 'Permissions.', permission: 'What the person may do.',
};
const QUERY: Record<string, string> = { per_page: 'Entries on one page, at most 100.', page: 'Number of the page.', state: 'State: `open`, `closed` or `all`.', sort: 'What to sort by.', direction: 'Order: `asc` or `desc`.', labels: 'Labels, separated by commas.', since: 'Only entries that changed after this time.', ref: 'Branch, tag or commit.', sha: 'Branch or commit to start from.', branch: 'Branch.', q: 'Search terms.', type: 'Kind of entries.', affiliation: 'Your relation to the repository.', visibility: 'Who can see it.', status: 'Status or result.', event: 'Event that started the run.', head: 'Branch with the changes.', base: 'Base branch.', path: 'Path of a file.', author: 'Author.', recursive: 'Includes all subdirectories.', creator: 'Who created it.', assignee: 'Assigned person.', milestone: 'Milestone.', order: 'Order: `asc` or `desc`.', until: 'Only entries before this time.', key: 'Key.' };
const PLACES: Record<string, string> = { '{owner}': 'Owner of the repository in this directory. `gh` fills it in.', '{repo}': 'Name of the repository in this directory. `gh` fills it in.', '{branch}': 'Current branch. `gh` fills it in.', ':owner': 'Owner of the repository in this directory. Old form of `{owner}`.', ':repo': 'Name of the repository in this directory. Old form of `{repo}`.', ':branch': 'Current branch. Old form of `{branch}`.' };

/** `repos/{owner}/{repo}/issues?state=all` or `graphql`. */
export function ghEndpoint(src: string): Out {
  const b = new Builder(src);
  if (src === 'graphql') { b.add('keyword', 0, 7, 'The GraphQL API. The question is in `-f query=…`.'); return b; }
  const host = /^https?:\/\/[^/]+(?:\/api\/v3)?\/?/.exec(src)?.[0] ?? '';
  if (host) b.add('url', 0, host.length, 'Address of the API.');
  const cut = src.indexOf('?', host.length), end = cut < 0 ? src.length : cut;
  const parts = [...src.slice(host.length, end).matchAll(/[^/]+/g)].map(m => ({ s: m.index + host.length, t: m[0] }));
  parts.forEach(({ s, t }, i) => {
    const up = parts[i - 1]?.t ?? '', first = parts[0].t;
    let text = '', kind: 'path-part' | 'variable' | 'number' = 'path-part';
    if (Object.hasOwn(PLACES, t)) { text = PLACES[t]; kind = 'variable'; }
    else if (first === 'repos' && i === 1) text = 'Owner of the repository.';
    else if (first === 'repos' && i === 2) text = 'Name of the repository.';
    else if (i === 1 && /^(users|orgs)$/.test(first)) text = first === 'users' ? 'Name of the account.' : 'Name of the organization.';
    else if (/^\d+$/.test(t)) { text = /^(issues|pulls|milestones)$/.test(up) ? 'Its number.' : 'Its ID.'; kind = 'number'; }
    else if (parts.slice(3, i).some(p => p.t === 'contents')) text = 'Part of the path in the repository.';
    else if (/^(tags|branches|labels|commits|workflows|compare|refs|heads|trees|blobs|secrets|variables|environments|collaborators|assignees|teams|members|gists|statuses|topics|starred|licenses|templates)$/.test(up) && !(up === 'compare' && !t) && !(up === 'refs' && /^(heads|tags)$/.test(t))) text = up === 'compare' ? 'The two versions, with `...` between them.' : 'Name or ID of the entry.';
    else if (Object.hasOwn(API, t)) text = API[t];
    else if (up === 'refs') text = t === 'heads' ? 'Branches.' : 'Tags.';
    b.add(kind, s, s + t.length, text || 'Part of the path.', undefined, text ? 'verified' : 'structural');
  });
  if (cut >= 0) for (const m of src.slice(cut + 1).matchAll(/([^&=]+)(?:=([^&]*))?/g)) {
    const s = cut + 1 + m.index, known = Object.hasOwn(QUERY, m[1]);
    b.add('identifier', s, s + m[0].length, known ? QUERY[m[1]] : 'Parameter of the request.', undefined, known ? 'verified' : 'structural');
  }
  return b;
}

/** `key=value` of `gh api` and `gh workflow run`. `typed` is `-F`, where values get a type. */
export function ghField(src: string, typed: boolean, api: boolean): Out {
  const b = new Builder(src), eq = src.indexOf('=');
  if (eq < 0) {
    if (api && src.endsWith('[]')) b.add('identifier', 0, src.length, 'Empty list with this name.');
    else { b.add('unknown', 0, src.length, 'Parameter without a value.'); b.error(`Write the parameter as ${code(`${src.slice(0, 30)}=value`)}.`, 0, src.length); }
    return b;
  }
  const key = src.slice(0, eq), v = src.slice(eq + 1);
  b.add('identifier', 0, eq, api && key === 'query' ? 'The GraphQL question.' : !api ? 'Name of the input in the workflow.' : key.endsWith('[]') ? 'One element of this list. Repeat it for more.' : key.includes('[') ? 'Name inside of an object.' : 'Name of the parameter.');
  if (v) b.add(typed && /^-?\d+$/.test(v) && api ? 'number' : 'argument', eq + 1, src.length,
    typed && v === '@-' ? 'Reads the value from the standard input.' : typed && v.startsWith('@') ? 'Reads the value from this file.' : typed && api && /^(true|false|null|-?\d+)$/.test(v) ? 'Value. It is sent with its JSON type.' : typed && api && Object.hasOwn(PLACES, v) ? PLACES[v] : 'Value, sent as text.');
  return b;
}
