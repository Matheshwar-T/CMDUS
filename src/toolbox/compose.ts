/** docker run → compose.yaml. Parses the command as text; nothing is executed. */
import { parseBash } from '../engine/bash';
import { isCommand, type Word } from '../engine/script';
import { lookup } from '../knowledge/core';

type Service = Record<string, unknown>;
/** Compose list or value key for each `docker run` option that maps directly. */
const LIST: Record<string, string> = {
  '--publish': 'ports', '--volume': 'volumes', '--env': 'environment', '--env-file': 'env_file', '--cap-add': 'cap_add', '--cap-drop': 'cap_drop', '--device': 'devices', '--dns': 'dns', '--dns-search': 'dns_search',
  '--add-host': 'extra_hosts', '--label': 'labels', '--tmpfs': 'tmpfs', '--security-opt': 'security_opt', '--expose': 'expose', '--group-add': 'group_add', '--sysctl': 'sysctls', '--volumes-from': 'volumes_from',
};
const VALUE: Record<string, string> = {
  '--name': 'container_name', '--workdir': 'working_dir', '--user': 'user', '--restart': 'restart', '--hostname': 'hostname', '--memory': 'mem_limit', '--memory-reservation': 'mem_reservation', '--cpus': 'cpus', '--cpuset-cpus': 'cpuset',
  '--platform': 'platform', '--pull': 'pull_policy', '--shm-size': 'shm_size', '--stop-signal': 'stop_signal', '--entrypoint': 'entrypoint', '--ipc': 'ipc', '--pid': 'pid', '--mac-address': 'mac_address', '--runtime': 'runtime', '--pids-limit': 'pids_limit', '--domainname': 'domainname',
};
const FLAG: Record<string, string> = { '--interactive': 'stdin_open', '--tty': 'tty', '--privileged': 'privileged', '--init': 'init', '--read-only': 'read_only' };
/** Options about one run of the command, which Compose handles itself. */
const SKIP: Record<string, string> = { '--detach': 'Use `docker compose up -d` to run in the background.', '--rm': '`docker compose down` removes the containers.', '--quiet': '', '--sig-proxy': '' };

/** Compose replaces `$NAME` itself, so text that the shell would leave alone needs `$$`. */
const text = (w: Word) => (w.raw.includes("'") || w.parts.some(p => p.kind === 'escape' && p.raw === '\\$') ? w.value.replace(/\$/g, '$$$$') : w.value.replace(/^\$\(pwd\)|^\$\{PWD\}|^\$PWD(?=[/:]|$)/, '.'));

export async function dockerRunToCompose(src: string): Promise<{ yaml: string; notes: string[] }> {
  const script = parseBash(src.trim().replace(/^\$ /, ''));
  const error = script.diagnostics.find(d => d.severity === 'error');
  if (error) throw new Error(error.message);
  const cmds = script.items.filter(isCommand);
  if (cmds.length !== 1) throw new Error('Enter exactly one `docker run` command.');
  let words = cmds[0].words;
  if (words[0]?.value === 'sudo') words = words.slice(1);
  if (words[0]?.value !== 'docker') throw new Error('The command must start with `docker run`.');
  let i = words[1]?.value === 'container' ? 2 : 1;
  if (!['run', 'create'].includes(words[i]?.value)) throw new Error('The command must start with `docker run`.');
  i++;

  const options = lookup('docker', 'bash')!.subcommands!.run.options!;
  const find = (flag: string) => options.find(o => o.flags.includes(flag));
  const svc: Service = {}, notes: string[] = [], networks: string[] = [], aliases: string[] = [];
  const push = (key: string, v: string) => { svc[key] = [...((svc[key] as string[] | undefined) ?? []), v]; };
  const apply = (long: string, v: string, on = true) => {
    if (long in SKIP) { if (SKIP[long]) notes.push(SKIP[long]); }
    else if (FLAG[long]) { if (on) svc[FLAG[long]] = true; }
    else if (LIST[long]) push(LIST[long], v);
    else if (long === '--network') { if (/^(host|none|bridge)$|^container:/.test(v)) svc.network_mode = v; else networks.push(v); }
    else if (long === '--network-alias') aliases.push(v);
    else if (long === '--gpus' && v === 'all') svc.gpus = 'all';
    else if (long === '--entrypoint') svc.entrypoint = [v];
    else if (long === '--cpus' || long === '--pids-limit') svc[VALUE[long]] = Number(v);
    else if (VALUE[long]) svc[VALUE[long]] = v;
    else notes.push(`\`${long}${v ? ` ${v}` : ''}\` was not converted. Add it by hand.`);
  };

  for (; i < words.length; i++) {
    const w = words[i], raw = text(w);
    if (!raw.startsWith('-') || raw === '-') break;
    if (raw === '--') { i++; break; }
    const value = (name: string) => { const next = words[++i]; if (!next) throw new Error(`${name} needs a value.`); return text(next); };
    if (raw.startsWith('--')) {
      const eq = raw.indexOf('='), name = eq < 0 ? raw : raw.slice(0, eq);
      const o = find(name === '--net' ? '--network' : name);
      if (!o) throw new Error(`Unknown docker run option ${name}.`);
      const long = o.flags[o.flags.length - 1];
      if (o.arg) apply(long, eq < 0 ? value(name) : raw.slice(eq + 1)); else apply(long, '', eq < 0 || raw.slice(eq + 1) !== 'false');
      continue;
    }
    for (let k = 1; k < raw.length; k++) {
      const o = find(`-${raw[k]}`);
      if (!o) throw new Error(`Unknown docker run option -${raw[k]}.`);
      const long = o.flags[o.flags.length - 1];
      if (o.arg) { apply(long, k + 1 < raw.length ? raw.slice(k + 1).replace(/^=/, '') : value(`-${raw[k]}`)); break; }
      apply(long, '');
    }
  }
  if (!words[i]) throw new Error('The image name is missing.');
  const image = text(words[i]);
  const command = words.slice(i + 1).map(text);
  const top: Record<string, unknown> = {};

  // `-v data:/x` uses the volume called data; without `name`, Compose would create project_data instead.
  const named = ((svc.volumes as string[] | undefined) ?? []).map(v => /^([A-Za-z0-9][\w.-]+):/.exec(v)?.[1]).filter(v => v !== undefined && !/^[A-Za-z]$/.test(v)) as string[];
  if (named.length) { top.volumes = Object.fromEntries(named.map(v => [v, { name: v }])); notes.push('If a named volume already exists, add `external: true` to it so Compose uses it without a warning.'); }
  if (networks.length) {
    svc.networks = aliases.length ? Object.fromEntries(networks.map(n => [n, { aliases }])) : networks;
    top.networks = Object.fromEntries(networks.map(n => [n, { external: true }]));
    notes.push('The network is marked `external`, because `docker run` expects it to exist.');
  } else if (aliases.length) notes.push('`--network-alias` needs `--network`, so it was not converted.');
  if (cmds[0].redirects.length) notes.push('Shell redirections are not part of the container and were left out.');
  const id = (String(svc.container_name ?? image.replace(/@.*$/, '').replace(/^.*\//, '').replace(/:.*$/, '')).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')) || 'app';
  const service: Service = { image, ...svc, ...(command.length ? { command } : {}) };
  const YAML = await import('yaml');
  return { yaml: YAML.stringify({ services: { [id]: service }, ...top }, { lineWidth: 0 }), notes: [...new Set(notes)] };
}
