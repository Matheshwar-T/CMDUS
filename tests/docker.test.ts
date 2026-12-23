import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { dockerRunToCompose } from '../src/toolbox/compose';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const unknown = (s: string, e: Environment = 'bash') => flat(explain(s, e).nodes).filter(n => n.confidence === 'unknown').map(n => n.raw);

describe('docker command line', () => {
  it.each([
    'docker run -d --name web -p 8080:80 -v data:/data:ro --mac-address 02:42:ac:11:00:02 nginx',
    'docker container run --rm -it --gpus all ubuntu bash', 'docker --context prod ps -aq', 'docker image prune -af', 'docker network connect --alias db net c1',
    'docker compose -f a.yml -p demo up -d --scale web=3 --wait', 'docker-compose logs -f --tail=10 web', 'docker buildx build --platform linux/amd64,linux/arm64 -t a/b:1 --push .',
    'docker system prune -a --volumes', 'docker builder prune', 'docker login ghcr.io -u me --password-stdin', 'hadolint --ignore DL3008 -f json Dockerfile',
  ])('explains %s', s => { expect(unknown(s)).toEqual([]); });
  it('keeps the image and command apart from options with values', () => {
    const n = explain('docker run --mac-address 02:42:ac:11:00:02 alpine ls -l', 'bash').nodes;
    expect(n.find(x => x.role === 'image')?.raw).toBe('alpine');
  });
  it('marks data loss', () => {
    for (const s of ['docker volume rm data', 'docker compose down -v', 'docker system prune']) expect(explain(s, 'bash').risks, s).toContain('data-loss');
    expect(explain('docker compose down', 'bash').risks).not.toContain('data-loss');
    expect(explain('docker ps', 'bash').risks).toEqual(['read-only']);
  });
});

const FILE = '# syntax=docker/dockerfile:1\nARG V=24\nFROM node:$V AS build\nRUN --mount=type=cache,target=/c apt-get update && \\\n  # note\n  # more\n  rm -rf /tmp/x\nCOPY --from=build --chown=me:me a b /app/\nENV A=1 B="x y"\nCMD ["node", "server.js"]\n';
describe('Dockerfile', () => {
  it('explains instructions, options and shell code with exact positions', () => {
    const r = explain(FILE);
    expect(r.env).toBe('dockerfile');
    expect(r.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
    for (const n of flat(r.nodes)) expect(n.raw).toBe(FILE.slice(n.start, n.end));
    expect(new Set(flat(r.nodes).map(n => n.id)).size).toBe(flat(r.nodes).length);
    expect(r.commands.map(c => c.program)).toEqual(['apt-get', 'rm']);
    expect(r.nodes.map(n => n.raw)).toEqual(expect.arrayContaining(['node:$V', 'build', '--chown=me:me', 'B="x y"', '-rf']));
    expect(r.nodes.some(n => n.raw === 'note')).toBe(false);
  });
  const messages = (s: string) => explain(s, 'dockerfile').diagnostics.map(d => d.message).join('\n');
  it('reports problems', () => {
    expect(messages('RUN ls')).toContain('must start with FROM');
    expect(messages('FROM a:1\nFOO x')).toContain('Unknown instruction');
    expect(messages('FROM a:1\nCMD a\nCMD b')).toContain('Only the last CMD');
    expect(messages('FROM a:1\nCMD a\nFROM b:1\nCMD b')).not.toContain('Only the last');
    expect(messages("FROM a:1\nCMD ['node']")).toContain('not a valid JSON array');
    expect(messages('FROM node')).toContain('no fixed version');
    expect(messages('FROM a:1\nENV API_KEY=x')).toContain('looks like a secret');
    expect(messages('FROM a:1 AS base\nFROM base')).toBe('');
  });
  it('reads here-documents, ONBUILD and health checks', () => {
    const s = 'FROM a:1\nRUN <<EOF\nls -l\npwd\nEOF\nCOPY <<EOF /x\nFROM here\nEOF\nONBUILD COPY . /src\nHEALTHCHECK --retries=3 CMD curl -f http://localhost/ || exit 1\nHEALTHCHECK NONE';
    const r = explain(s, 'dockerfile');
    expect(r.commands.map(c => c.program)).toEqual(['ls', 'pwd', 'curl', 'exit']);
    expect(r.nodes.filter(n => n.raw === 'FROM')).toHaveLength(1);
    expect(r.nodes.some(n => n.raw === '/src')).toBe(true);
  });
  it('is not confused with SQL or prose', () => {
    for (const s of ['SELECT *\nFROM users\nWHERE a = 1', 'FROM users SELECT x', 'from here to there']) expect(explain(s).env, s).not.toBe('dockerfile');
  });
  it('finishes quickly on hostile input', () => {
    for (const s of ['\n'.repeat(19000) + 'x', '# a\n'.repeat(4900), 'RUN a\n'.repeat(3300), 'FROM a\nRUN \\\n' + '#\n'.repeat(9000), 'RUN <<A\n'.repeat(2400), 'ENV ' + '"'.repeat(19000), 'ENV ' + 'a\\ '.repeat(6000), 'COPY [' + '"a",'.repeat(4900), 'ONBUILD '.repeat(2400), 'ARG a\n'.repeat(3300)]) for (const e of ['dockerfile', undefined] as const) {
      const t = performance.now();
      for (const n of flat(explain(s, e).nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
      expect(performance.now() - t, s.slice(0, 12)).toBeLessThan(2500);
    }
  });
});

describe('Compose keys', () => {
  it('explains keys by their place', () => {
    const n = explain('services:\n  ports:\n    image: x\n    ports:\n      - "80:80"\n    healthcheck:\n      retries: 3\nvolumes:\n  image:\n', 'yaml').nodes;
    const at = (raw: string) => n.filter(x => x.raw === raw).map(x => x.explanation);
    expect(at('ports:')[0]).toContain('Service: also its host name');
    expect(at('ports:')[1]).toContain('Published ports');
    expect(at('retries:')[0]).toContain('unhealthy');
    expect(at('image:')[1]).not.toContain('Image to run');
  });
});

describe('docker run to Compose', () => {
  it('converts options, volumes, networks and the command', async () => {
    const YAML = await import('yaml');
    const r = await dockerRunToCompose("sudo docker run -dit --name My.App -p8080:80 -v data:/d -v \"$PWD\":/w -v /etc/x:/x:ro -e 'A=$x' --net=app --cpus 1.5 --rm ghcr.io/o/web:1 sh -c 'echo hi'");
    expect(YAML.parse(r.yaml)).toEqual({
      services: { 'my-app': { image: 'ghcr.io/o/web:1', container_name: 'My.App', stdin_open: true, tty: true, ports: ['8080:80'], volumes: ['data:/d', '.:/w', '/etc/x:/x:ro'], environment: ['A=$$x'], cpus: 1.5, networks: ['app'], command: ['sh', '-c', 'echo hi'] } },
      volumes: { data: { name: 'data' } }, networks: { app: { external: true } },
    });
  });
  it('says what it could not convert', async () => {
    expect((await dockerRunToCompose('docker run --cpu-quota 5 a')).notes.join()).toContain('--cpu-quota 5');
    await expect(dockerRunToCompose('docker run --nope a')).rejects.toThrow('--nope');
    await expect(dockerRunToCompose('docker run -d')).rejects.toThrow('image name');
    await expect(dockerRunToCompose('ls')).rejects.toThrow('docker run');
    await expect(dockerRunToCompose('docker run a; docker run b')).rejects.toThrow('exactly one');
  });
});
