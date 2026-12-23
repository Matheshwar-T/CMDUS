import { describe, expect, it } from 'vitest';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import type { Environment, SyntaxNode } from '../src/engine/types';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string, env: Environment = 'bash') => flat(explain(s, env).nodes).find(n => n.raw === raw)?.explanation ?? `no ${raw}`;
const problems = (s: string) => explain(s, 'yaml').diagnostics.map(d => `${d.severity}: ${d.message}`).join('\n');

describe('kubectl, helm, minikube and kind', () => {
  it.each([
    'kubectl get po,svc -n shop -o wide', 'kubectl get pods -oyaml', 'kubectl -n shop get deploy/web svc/web', 'kubectl exec -it web-1 -c app -- sh -c "ls -la"', 'kubectl logs -f web-1 app --tail=20', 'kubectl set image deploy/web web=nginx:1.28 *=x', 'kubectl label pods web-1 app=web old-',
    'kubectl create secret generic db --from-literal=a=b --dry-run=client -o yaml', 'kubectl run tmp --rm -it --image=busybox --restart=Never -- wget -qO- http://web', 'kubectl drain n1 --ignore-daemonsets --force', 'kubectl taint nodes n1 gpu=true:NoSchedule-', 'kubectl port-forward web-1 8080:80 :443', 'kubectl top po --containers', 'kubectl create job x --from=cronjob/backup',
    'kubectl auth can-i create deployments --as bob', 'kubectl patch deploy web -p "{}" --type merge', 'kubectl config set-context --current --namespace=shop', 'kubectl rollout undo deploy web --to-revision=2', 'kubectl set sa deploy web robot',
    'helm upgrade -i web ./chart -f a.yaml --set x=1,y=2 --atomic --wait', 'helm uninstall web db --keep-history', 'helm repo add a https://example.com', 'helm template ./chart --debug', 'helm ls -A', 'minikube start --driver=docker -p dev --cpus 4', 'minikube kubectl -- get pods -A', 'minikube image ls', 'kind create cluster --name dev --config kind.yaml', 'kind load docker-image a:1 b:2',
  ])('explains %s', s => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it('knows resource types, short names and type/name', () => {
    expect(text('kubectl get po', 'po')).toContain('Pods');
    expect(text('kubectl get deploy,svc', 'deploy,svc')).toMatch(/Deployments.*Services/);
    expect(text('kubectl logs deploy/web', 'deploy/web')).toContain('`web` of type deploy');
    expect(text('kubectl get deployments.apps web', 'deployments.apps')).toContain('Deployments');
    expect(text('kubectl get widgets', 'widgets')).toContain('Type of the resource');
    expect(text('kubectl logs pods', 'pods')).toContain('Pod, or');
  });
  it('tells names, settings and ports apart', () => {
    expect(text('kubectl label pod/web a=b', 'a=b')).toContain('key=value');
    expect(text('kubectl label pod web a=b', 'web')).toContain('Name of the resource');
    expect(text('kubectl label -f x.yaml a=b', 'a=b')).toContain('key=value');
    expect(text('kubectl port-forward svc/web 8080:80', '8080:80')).toContain('local:remote');
    expect(text('kubectl logs -f web app', 'app')).toContain('container');
    expect(text('kubectl logs -f web', '-f')).toContain('new lines');
    expect(text('kubectl apply -f x', '-f')).toContain('File');
  });
  it('explains the command in the container and its risks', () => {
    expect(text('kubectl exec web -- ls -a', 'ls')).toContain('irectory');
    expect(explain('kubectl exec web -- rm -rf /data', 'bash').risks).toContain('data-loss');
    expect(explain('kubectl exec web -- rm -rf /data', 'powershell').risks).toContain('data-loss');
    expect(explain('kubectl get pods', 'bash').risks).toEqual(['read-only']);
    expect(explain('kubectl delete ns shop', 'bash').risks).toContain('data-loss');
    expect(explain('minikube delete --purge', 'bash').risks).toContain('data-loss');
    expect(explain('helm registry login a --password x', 'bash').risks).toContain('privacy');
    expect(flat(explain('kubectl get pods --no-such', 'bash').nodes).some(n => n.confidence === 'unknown')).toBe(true);
  });
  it('knows aliases of subcommands', () => {
    expect(text('helm del web', 'del')).toBe(text('helm uninstall web', 'uninstall'));
    expect(text('kubectl create cm app', 'cm')).toContain('ConfigMap');
  });
  it('reads joined short options in every shell', () => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) expect(text('kubectl exec -it web -- sh', '-it', env)).toContain('-i -t');
    expect(flat(explain('kubectl exec -iZ web -- sh', 'powershell').nodes).some(n => n.confidence === 'unknown')).toBe(true);
  });
});

const deploy = (sel: string, label: string, rest = '') => `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  selector:\n    matchLabels:\n      app: ${sel}\n  template:\n    metadata:\n      labels:\n        app: ${label}\n    spec:\n      containers:\n      - name: a\n        image: a:1\n${rest}`;
const y = (s: string, raw: string) => text(s, raw, 'yaml');

describe('Kubernetes manifests', () => {
  it('explains fields by their place', () => {
    const s = deploy('web', 'web', '        resources:\n          limits:\n            cpu: 500m\n            memory: 256Mi\n        imagePullPolicy: Always\n');
    expect(problems(s)).toBe('');
    expect(y(s, 'Deployment')).toContain('copies of a pod');
    expect(y(s, 'selector:')).toContain('Which pods belong');
    expect(y(s, 'containers:')).toContain('share the network');
    expect(y(s, '500m')).toBe('0.5 of a CPU core.');
    expect(y(s, '256Mi')).toBe('256 MiB.');
    expect(y(s, 'Always')).toContain('every start');
    expect(y('apiVersion: v1\nkind: Service\nspec:\n  selector:\n    app: web\n', 'selector:')).toContain('get the traffic');
    expect(y('selector: x\nreplicas: 1', 'replicas:')).toBe('Key `replicas`.');
  });
  it('reads each document on its own', () => {
    const s = 'apiVersion: v1\nkind: ConfigMap\ndata:\n  a: b\n---\napiVersion: v1\nkind: Secret\ndata:\n  a: YWJj\n';
    const d = flat(explain(s, 'yaml').nodes).filter(n => n.raw === 'data:').map(n => n.explanation);
    expect(d[0]).toContain('Settings as text');
    expect(d[1]).toContain('not encryption');
  });
  it('finds common mistakes', () => {
    const bad: [string, string][] = [
      [deploy('web', 'shop'), 'error: The pod template has no label `app: web`'], [deploy('w', 'w', '        env:\n        - name: P\n          value: 80\n'), 'error: This value must be text'], [deploy('w', 'w').replace('a:1', 'a'), 'fixed tag'], [deploy('w', 'w').replace('a:1', 'reg:5000/a'), 'fixed tag'], [deploy('w', 'w').replace('a:1', 'a:latest'), 'fixed tag'],
      [deploy('w', 'w').replace('apps/v1', 'extensions/v1beta1'), 'now in `apps/v1`'], [deploy('w', 'w', '        imagepullpolicy: Always\n'), 'write `imagePullPolicy`'], [deploy('w', 'w', '        resources:\n          limits:\n            memory: 512m\n'), 'thousandths of a byte'], [deploy('w', 'w', '        securityContext:\n          privileged: true\n'), 'full access'],
      ['apiVersion: v1\nkind: Secret\ndata:\n  p: change-me\n', 'not base64'], ['apiVersion: v1\nkind: ConfigMap\ndata:\n  p: 8080\n', 'must be text'], ['apiVersion: batch/v1\nkind: CronJob\nspec:\n  schedule: "0 3 * *"\n', 'five fields'],
    ];
    for (const [s, m] of bad) expect(problems(s), s).toContain(m);
    for (const s of [deploy('w', 'w').replace('a:1', 'reg:5000/a:1'), deploy('w', 'w').replace('a:1', 'a@sha256:00'), deploy('w', '"w"'), 'apiVersion: example.com/v1\nkind: Widget\nspec:\n  size: 3\n']) expect(problems(s), s).toBe('');
  });
  it('explains Helm templates', () => {
    const s = 'apiVersion: v1\nkind: Service\nmetadata:\n  name: {{ .Release.Name }}\nspec:\n  {{- if .Values.type }}\n  type: {{ .Values.type | default "ClusterIP" }}\n  {{- end }}\n';
    expect(problems(s)).toBe('');
    expect(y(s, '{{- if .Values.type }}')).toContain('only if');
    expect(y(s, '{{ .Values.type | default "ClusterIP" }}')).toBe('Inserts the value `type` from values.yaml, `-f` or `--set`, with a default.');
    for (const n of flat(explain(s, 'yaml').nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });
  it('is detected and stays fast', () => {
    expect(detect(deploy('w', 'w'))[0].env).toBe('yaml');
    expect(detect('kubectl get pods')[0].env).toBe('bash');
    for (const s of ['apiVersion: v1\nkind: Pod\n---\n'.repeat(600), '{{ .Values.a '.repeat(1500), 'a: {{ if\n'.repeat(1900), 'apiVersion: v1\nkind: Pod\n' + 'spec:\n '.repeat(2500)]) {
      const t = performance.now();
      const r = explain(s, 'yaml');
      expect(performance.now() - t, s.slice(0, 12)).toBeLessThan(2000);
      expect(flat(r.nodes).filter(n => n.raw !== s.slice(n.start, n.end)).length).toBe(0);
    }
  });
});
