import { code } from './builder';

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let k = 1; k <= b.length; k++) next.push(Math.min(row[k] + 1, next[k - 1] + 1, row[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}
export function near(name: string, list: Iterable<string>): string {
  let best = '', d = name.length < 5 ? 2 : 3;
  if (name.length < 40) for (const x of list) { const n = distance(name, x); if (n < d) { d = n; best = x; } }
  return best ? ` Did you mean ${code(best)}?` : '';
}
