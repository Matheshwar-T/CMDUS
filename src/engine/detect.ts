import { looksLikeGitFile } from './gitfiles';
import { looksLikeArduino } from './arduino';
import { looksLikeWorkflow } from './actions';
import { looksLikeBatch } from './cmd';
import { looksLikeDockerfile } from './dockerfile';
import { looksLikeHtml } from './html';
import { looksLikeJs } from './js';
import { looksLikeJson } from './json';
import { looksLikeJsx } from './react';
import { looksLikeManifest } from './k8s';
import { looksLikeLua } from './lua';
import { looksLikeNix } from './nix';
import { looksLikeRegex } from './regex';
import { looksLikeTmux } from './tmux';
import { looksLikeMysql } from './mysql';
import { looksLikeNginx } from './nginx';
import { looksLikeRedis } from './redis';
import { looksLikeUnit } from './systemd';
import type { EnvironmentGuess } from './types';
import { looksLikeVim } from './vim';
import { looksLikeVue } from './vue';

const PS_VERBS = 'Get|Set|New|Remove|Start|Stop|Invoke|Test|Add|Clear|Copy|Move|Out|Select|Where|ForEach|Sort|Measure|Import|Export|ConvertTo|ConvertFrom|Write|Enable|Disable|Restart|Update|Install|Uninstall|Format|Compare|Group|Rename|Join|Split|Wait|Expand|Compress|Find|Resolve|Read|Enter|Exit';
const PS_CMDLET = new RegExp(`(^|[|;(\\s])(${PS_VERBS})-[A-Z][A-Za-z]+`);
const CMD_ONLY = /^\s*(ipconfig|dir|cls|xcopy|robocopy|tasklist|taskkill|systeminfo|chkdsk|sfc|diskpart|bcdedit|reg|schtasks|wmic|setx|findstr|attrib|icacls|tracert|pathping|netsh|mklink|ver|vol|type|copy|move|del|erase|ren|md|rd|cd|chdir|echo|set)\b/i;
/** Programs that only Windows has, or that only Windows starts like this. */
const WINDOWS = /^\s*(assoc|certutil|chcp|chkntfs|cipher|cmd|cmdkey|compact|dism|doskey|driverquery|forfiles|ftype|getmac|gpresult|gpupdate|net\s+(accounts|config|continue|file|group|localgroup|pause|session|share|start|statistics|stop|time|use|user|view)|netstat\s+-(ano|nao|aon)|pause\s*$|pnputil|powercfg|rem|runas|sc\s+(\\\\|query|queryex|create|config|delete|start|stop|qc|failure|description)|start|subst|takeown|title|tzutil|w32tm|waitfor|wevtutil)(\.exe)?(?![\w.-])/i;
const SQL = /^\s*(SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+(TABLE|(UNIQUE\s+)?INDEX|VIEW|DATABASE)|ALTER\s+TABLE|DROP\s+(TABLE|INDEX|VIEW|DATABASE)|WITH\s+(RECURSIVE\s+)?\w+\s*(\([\w, ]*\)\s*)?AS|TRUNCATE\s+TABLE)\b/i;

export function detect(src: string): EnvironmentGuess[] {
  const s: Record<'bash' | 'powershell' | 'cmd' | 'sql' | 'dockerfile' | 'html' | 'json' | 'javascript' | 'vue' | 'nix' | 'lua' | 'vim' | 'arduino' | 'yaml' | 'regex' | 'git' | 'tmux' | 'systemd' | 'nginx' | 'mysql' | 'redis', { score: number; why: string[] }> = {
    bash: { score: 1, why: ['default POSIX shell'] }, powershell: { score: 0, why: [] }, cmd: { score: 0, why: [] }, sql: { score: 0, why: [] }, dockerfile: { score: 0, why: [] }, html: { score: 0, why: [] }, json: { score: 0, why: [] }, javascript: { score: 0, why: [] }, vue: { score: 0, why: [] }, nix: { score: 0, why: [] }, lua: { score: 0, why: [] }, vim: { score: 0, why: [] }, arduino: { score: 0, why: [] }, yaml: { score: 0, why: [] }, regex: { score: 0, why: [] }, git: { score: 0, why: [] }, tmux: { score: 0, why: [] }, systemd: { score: 0, why: [] }, nginx: { score: 0, why: [] }, mysql: { score: 0, why: [] }, redis: { score: 0, why: [] },
  };
  const add = (e: keyof typeof s, n: number, why: string) => { s[e].score += n; s[e].why.push(why); };
  if (looksLikeDockerfile(src)) add('dockerfile', 20, 'starts with a FROM instruction');
  const jsx = looksLikeJsx(src);
  if (!jsx && looksLikeHtml(src)) add('html', 20, 'starts with an HTML tag');
  if (looksLikeJson(src)) add('json', 20, 'starts with a JSON object or array');
  if (jsx) add('javascript', 20, 'has React code (JSX)');
  else if (looksLikeJs(src)) add('javascript', 20, 'starts with a JavaScript declaration');
  if (looksLikeVue(src)) add('vue', 22, 'has blocks or directives of Vue');
  if (looksLikeNix(src)) add('nix', 23, 'has the form of Nix code');
  if (looksLikeLua(src)) add('lua', 23, 'has the form of Lua code');
  if (looksLikeVim(src)) add('vim', 24, 'has the form of commands or keys of Vim');
  if (looksLikeRegex(src)) add('regex', 19, 'has the form of a regular expression');
  const git = looksLikeGitFile(src);
  if (git) add('git', 26, `has the form of a ${{ ignore: '.gitignore', attributes: '.gitattributes', config: '.gitconfig' }[git]} file`);
  if (looksLikeTmux(src)) add('tmux', 27, 'has settings, keys or commands of tmux');
  if (looksLikeNginx(src)) add('nginx', 38, 'has blocks or directives of nginx');
  if (looksLikeMysql(src)) add('mysql', 41, 'has words of MySQL');
  if (looksLikeRedis(src)) add('redis', 42, 'has commands or settings of Redis');
  if (looksLikeUnit(src)) add('systemd', 40, 'has the sections of a unit file of systemd');
  if (looksLikeArduino(src)) add('arduino', 21, 'has Arduino functions or libraries');
  if (looksLikeManifest(src)) add('yaml', 20, 'has apiVersion and kind, like a Kubernetes manifest');
  if (looksLikeWorkflow(src)) add('yaml', 25, 'has events, jobs or steps, like a workflow of GitHub Actions');
  if (SQL.test(src)) add('sql', 8, 'starts with an SQL statement keyword');
  if (PS_CMDLET.test(src)) add('powershell', 6, 'Verb-Noun cmdlet name');
  if (/\$_\b|\$PSItem|\$true|\$false|\$null/i.test(src)) add('powershell', 3, 'PowerShell automatic variable');
  if (/\s-(eq|ne|gt|lt|ge|le|like|match|contains)\s/i.test(src)) add('powershell', 2, 'PowerShell comparison operator');
  if (looksLikeBatch(src)) add('cmd', 6, 'batch file syntax');
  if (/%\w+%/.test(src)) add('cmd', 3, '%VARIABLE% expansion');
  if (/(^|\s)\/[a-z?]{1,12}(\s|$|:)/i.test(src) && !/(^|\s)\/[a-z]+\//i.test(src)) add('cmd', 2, '/switch style options');
  if (/\b[A-Z]:\\/i.test(src)) { add('cmd', 2, 'Windows drive path'); add('powershell', 2, 'Windows drive path'); }
  const m = CMD_ONLY.exec(src);
  if (m) {
    const name = m[1].toLowerCase();
    if (['cd', 'chdir', 'echo', 'set', 'type', 'dir'].includes(name)) { if (/\s\/[a-z?]+(\s|$|:)/i.test(src) || /[A-Za-z]:\\|\s\\\\\w/.test(src)) add('cmd', 2, `'${name}' with Windows-style arguments`); }
    else add('cmd', 3, `'${name}' is a Windows command`);
  }
  if (WINDOWS.test(src)) add('cmd', 4, 'a command of Windows');
  if (/\$\(|`|\|\||&&|~\/|\$\{?\w|(^|\s)-{1,2}[a-z]/.test(src)) add('bash', 2, 'POSIX shell syntax (options, expansions or operators)');
  if (/(^|\s)\/(home|usr|etc|var|tmp|opt|dev|bin)\b/.test(src)) add('bash', 2, 'Unix path');
  if (/^\s*(sudo|apt|ls|grep|cat|chmod|chown|tar|find|ssh|export)\b/.test(src)) add('bash', 2, 'Unix command');
  return (Object.keys(s) as (keyof typeof s)[])
    .map(env => ({ env, score: s[env].score, reason: s[env].why.join('; ') }))
    .filter(g => g.score > 0)
    .sort((a, b) => b.score - a.score);
}
