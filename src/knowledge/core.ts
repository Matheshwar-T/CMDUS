/** Curated knowledge packs bundled with the app (small, needed offline by the explainer). */
import posix from '../../data/packs/core-posix.json';
import windows from '../../data/packs/core-windows.json';
import type { Environment } from '../engine/types';
import type { CommandSpec, OptionSpec, SubSpec } from './schema';

export const CORE: CommandSpec[] = [...(posix as CommandSpec[]), ...(windows as CommandSpec[])];

// Programs that also run as a module: `python -m django` is the same as django-admin.
for (const [module, name] of [['django', 'django-admin'], ['flask', 'flask'], ['gunicorn', 'gunicorn'], ['waitress', 'waitress-serve']]) {
  const spec = CORE.find(c => c.name === name);
  if (spec) for (const c of CORE) if (c.modules && /^py(thon)?$/.test(c.name)) c.modules = { ...c.modules, [module]: spec };
}

// `git log` and `git show` share the options of `git diff`.
function share(level: SubSpec, groups: Record<string, OptionSpec[]>) {
  if (level.optionsFrom) {
    const own = new Set((level.options ?? []).flatMap(o => o.flags)), out = [...(level.options ?? [])];
    for (const o of level.optionsFrom.flatMap(g => groups[g])) {
      const flags = o.flags.filter(f => !own.has(f));
      if (flags.length) out.push(flags.length < o.flags.length ? { ...o, flags } : o);
      flags.forEach(f => own.add(f));
    }
    level.options = out;
    delete level.optionsFrom;
  }
  for (const s of Object.values(level.subcommands ?? {})) share(s, groups);
}
for (const c of CORE) if (c.optionGroups) share(c, c.optionGroups);

const byEnv = new Map<Environment, Map<string, CommandSpec>>();
for (const spec of CORE) {
  for (const env of spec.envs) {
    if (!byEnv.has(env)) byEnv.set(env, new Map());
    const m = byEnv.get(env)!;
    const ci = env !== 'bash';
    for (const n of [spec.name, ...(spec.aliases ?? [])]) {
      const key = ci ? n.toLowerCase() : n;
      // Keep the first spec registered for a name: a cmdlet's own name beats another cmdlet's alias.
      if (!m.has(key) || n === spec.name) m.set(key, spec);
    }
  }
}

export function lookup(name: string, env: Environment): CommandSpec | undefined {
  const m = byEnv.get(env);
  if (!m) return undefined;
  // Tools installed in a project keep their name: vendor/bin/phpunit, node_modules/.bin/eslint, composer.phar.
  const base = name.replace(/^(?:.*[\\/])?(?:vendor[\\/]bin|node_modules[\\/]\.bin)[\\/](?=[^\\/]+$)/, '').replace(/^\.{1,2}[\\/](?=(?:[^\\/]+\.phar|gradlew|gradlew\.bat|mvnw|mvnw\.cmd)$)/, '').replace(/^(gradlew\.bat|mvnw\.cmd)$/i, s => s.slice(0, -4)).replace(/\.(exe|phar)$/i, '').replace(/^(gcc|g\+\+|clang(?:\+\+|-format|-tidy)?)-\d{1,2}$/, '$1');
  if (/(^|[\\/])selenium-server(-standalone)?(-\d[\w.-]*)?\.jar$/.test(base)) return m.get('selenium-server');
  if (/(^|[\\/])manage\.py$/.test(base)) return m.get('django-admin');
  // bin/rails and the other start files of a Ruby project.
  const ruby = /^(?:\.[\\/])?bin[\\/](rails|rake|bundle|rspec|rubocop)$/.exec(base);
  if (ruby) return m.get(ruby[1]);
  return env === 'bash' ? m.get(base) : m.get(base.toLowerCase());
}

export function coreNames(): string[] {
  return [...new Set(CORE.map(c => c.name))].sort();
}
