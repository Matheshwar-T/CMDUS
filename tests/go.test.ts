import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { Explanation, SyntaxNode } from '../src/engine/types';
import sheets from '../data/cheatsheets.json';
import tips from '../data/tips.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const find = (r: Explanation, raw: string) => flat(r.nodes).find(n => n.raw === raw);

describe('go', () => {
  it.each([
    'go build -o bin/app ./cmd/app', 'go run . -port 8080', 'go test -race -run TestLogin ./...', 'go mod init github.com/u/p',
    'go mod tidy', 'go get github.com/google/uuid@latest', 'go install golang.org/x/tools/gopls@latest', 'go env -w GOPROXY=direct',
    'go clean -modcache', 'go work use -r .', 'gofmt -l -w .', 'GOOS=linux GOARCH=arm64 go build -trimpath -ldflags "-s -w" .',
  ])('%s is fully known with exact ranges', src => {
    const r = explain(src);
    expect(r.env).toBe('bash');
    expect(r.commands[0].known).toBe(true);
    for (const n of flat(r.nodes)) {
      expect(r.source.slice(n.start, n.end)).toBe(n.raw);
      if (n.kind === 'option') expect(n.confidence).toBe('verified');
    }
  });
  it('single-dash long flags are not split into letters', () => {
    const n = find(explain('go test -race ./...'), '-race')!;
    expect(n.kind).toBe('option');
    expect(n.children).toEqual([]);
  });
  it('resolves nested subcommands', () => {
    const r = explain('go mod tidy');
    expect(find(r, 'mod')!.kind).toBe('subcommand');
    expect(find(r, 'tidy')!.kind).toBe('subcommand');
    expect(r.risks).toContain('file-modification');
  });
  it('flags destructive cache cleaning', () => expect(explain('go clean -modcache').risks).toContain('data-loss'));
  it('ships a Go cheat sheet and tip', () => {
    expect((sheets as { id: string }[]).some(s => s.id === 'go')).toBe(true);
    expect((tips as { id: string }[]).some(t => t.id === 'go')).toBe(true);
  });
});
