import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { Explanation, SyntaxNode } from '../src/engine/types';
import sheets from '../data/cheatsheets.json';
import tips from '../data/tips.json';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const find = (r: Explanation, raw: string) => flat(r.nodes).find(n => n.raw === raw);

describe('python', () => {
  it.each([
    'python3 -m venv .venv', 'python3 -m pip install -r requirements.txt', 'pip install -U --pre requests',
    'pip3 freeze', 'pip list --outdated --format json', 'pip uninstall -y requests', 'pytest -x -k "login and not slow" tests/',
    'pytest --lf --tb short', 'python -m unittest discover -v', 'python -m timeit -n 1000 "sum(range(9))"',
    'pipx install ruff', 'uv add --dev pytest', 'uv pip install -r requirements.txt', 'uv python install 3.13',
    'uvx ruff check .', 'poetry add -G dev pytest', 'poetry env info -p', 'python -X importtime -OO -E app.py',
  ])('%s is fully known with exact ranges', src => {
    const r = explain(src, 'bash');
    expect(r.commands[0].known).toBe(true);
    for (const n of flat(r.nodes)) {
      expect(r.source.slice(n.start, n.end)).toBe(n.raw);
      if (n.kind === 'option') expect(n.confidence).toBe('verified');
    }
  });
  it('walks pip subcommands under python -m pip', () => {
    const r = explain('python -m pip install requests', 'bash');
    expect(find(r, 'pip')!.kind).toBe('subcommand');
    expect(find(r, 'install')!.kind).toBe('subcommand');
    expect(r.risks).toContain('network');
  });
  it('marks --break-system-packages as a system change', () =>
    expect(explain('pip install --break-system-packages x', 'bash').risks).toContain('system-modification'));
  it('knows the Windows py launcher', () => {
    const r = explain('py -3.12 -m pip list', 'powershell');
    expect(r.commands[0].known).toBe(true);
    expect(find(r, '-3.12')!.confidence).toBe('verified');
  });
  it('ships a Python cheat sheet and tip', () => {
    expect((sheets as { id: string }[]).some(s => s.id === 'python')).toBe(true);
    expect((tips as { id: string }[]).some(t => t.id === 'python')).toBe(true);
  });
});
