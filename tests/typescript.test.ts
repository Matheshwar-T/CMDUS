import { describe, expect, it } from 'vitest';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToTypeScript } from '../src/toolbox/typescript';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const ts = (s: string) => explain(s, 'javascript');
const text = (s: string, raw: string, env: 'bash' | 'javascript' = 'javascript') => flat(explain(s, env).nodes).find(n => n.raw === raw)?.explanation;
const messages = (s: string, env: 'bash' | 'javascript' = 'javascript') => explain(s, env).diagnostics.map(d => d.message).join('\n');

describe('TypeScript code', () => {
  it.each([
    "import type { A } from 'a'; import { type B, C as D } from 'b'; export type { A }; export { type D }; export type * from 'q';",
    'interface User<T extends object = {}> extends Base<T>, Q { readonly id: number; name?: string; [key: string]: unknown; say?(x: number): void; new (x: string): User; <U>(y: number): string; get z(): number }',
    'type P<T> = { readonly [K in keyof T as `x${K}`]-?: T[K] }; type R = A extends Promise<infer U> ? U : never; type T2 = [a: string, b?: number, ...rest: boolean[]]; type F = (a: string) => void; type N = abstract new () => X;',
    "enum E { A, B = 5, C } declare global { interface Window { x: 1 } } namespace N.M { export const a = 1 } declare module '*.svg' { const y: string; export default y; }",
    '@Dec({ a: 1 }) abstract class K<T> extends B<T> implements I, J { private static readonly x: number = 1; #p?: string; y!: string; @Input() z: string; constructor(private readonly a: string, public b = 1) { super(); } abstract foo(): void; protected override bar?(q: T): T { return q } [k: string]: unknown; accessor w = 1 }',
    'function f(x: string): void; function f(x: unknown, ...r: number[]): asserts x is string {} const g = async <T,>(this: Window, { a }: X = {}, y?: number): Promise<T> => y! as T;',
    'const App: React.FC<Props> = ({ a }: Props) => { const [s, set] = useState<string | null>(null); return <List<string> items={a as string[]} />; };',
    "import fs = require('fs'); export = fs;", 'let a = <string>b;', 'const f = <T>(x: T) => x;', 'await using a = b; using c = d;', 'try {} catch (e: unknown) {}', 'const a = [1] as const satisfies readonly number[];',
  ])('explains %s', s => {
    const r = ts(s);
    expect(r.diagnostics).toEqual([]);
    for (const n of flat(r.nodes)) { expect(n.raw).toBe(s.slice(n.start, n.end)); expect(n.confidence).not.toBe('unknown'); }
  });
  it.each([
    ['let a: number = 1', 'number', 'Type: number'], ['let a: number = 1', 'a', 'Name of the variable'], ['let a: User', 'User', 'defined outside'], ['interface U {} let a: U', 'U', 'interface'],
    ['type A = Partial<B>', 'Partial', 'every property is optional'], ['type A<T> = T[]', 'T[]', 'Array'], ['type A = keyof B', 'keyof', 'names of all properties'], ['type A = "x" | "y"', '|', 'Union'], ['type A = B & C', '&', 'Intersection'],
    ['let a: React.ReactNode', 'React.ReactNode', 'Type from React'], ["import { ReactNode } from 'react'; let a: ReactNode", 'ReactNode', 'ReactNode'], ['enum E { A, B }', 'B', 'number 1'], ['enum E { A = 4, B }', 'B', 'number 5'],
    ['f(a!)', '!', 'not null'], ['a as B', 'as', 'neither checks nor converts'], ['a as const', 'as', 'Const assertion'], ['a satisfies B', 'satisfies', 'Checks that the value fits'], ['function f(a?: string) {}', '?', 'left out'], ['class A { private b = 1 }', 'private', 'only code in this class'],
    ['// @ts-ignore\na;', '// @ts-ignore', 'Hides'], ['let a = f<string>(b)', 'string', 'Type: text'], ['function f(a): a is B { return true }', 'is', 'Type guard'], ['class A implements B {}', 'implements', 'Checks'], ['using a = b', 'using', 'closed at the end'],
    ['type A = B extends C ? D : E', '?', 'when it fits'], ['type A = { [K in B]: C }', 'in', 'Goes through'], ['function f<T extends B>() {}', 'extends', 'must fit'], ['let { a }: B = c', 'a', 'Takes the property'],
  ])('%s: %s', (s, raw, part) => { expect(flat(ts(s).nodes).filter(n => n.raw === raw).map(n => n.explanation).join('\n')).toContain(part); });
  it.each([
    ['let a: any', '`any`'], ['let a: String', '`string`'], ['let a: Function', '`Function`'], ['let a: number = "x"', 'The type is `number`, but the value is a string'], ['function f(a: string = 1) {}', 'a number'], ['class A { b: boolean = "x" }', '`boolean`'],
    ['let a: Promise', '`Promise<string>`'], ['let a: Record<string>', '2 types'], ['function f(a?: string, b: number) {}', 'after an optional'], ['try {} catch (e: Error) {}', '`unknown` or `any`'], ['abstract class A {} new A()', 'abstract class'],
    ['interface A {} new A()', 'only a type'], ['type A = 1; f(A)', 'only a type'], ['a as unknown as B', 'turns off the check'], ['enum A { B = "x", C }', 'needs its own value'], ['module A {}', '`namespace`'], ['const a: number = 1; a = 2', 'constant'],
  ])('%s', (s, part) => { expect(messages(s)).toContain(part); });
  it.each(['let a: number | string = "x"', 'let a: string = `x`', 'interface A {} const A = 1; f(A)', 'class A {} new A()', 'function f(a?: string, b = 1, ...c: string[]) {}', 'let a: Set<string> = new Set()', 'interface Set<T> {} new Set()', 'let a: Date = new Date()', 'enum A { B } f(A.B)', 'type T = 1; function f<T>(a: T): T { return a }'])('accepts %s', s => { expect(ts(s).diagnostics).toEqual([]); });
  it('keeps plain JavaScript as it was', () => {
    expect(text('a < b', '<')).toContain('Less');
    expect(ts('a < b > (c)').diagnostics.filter(d => d.severity === 'error')).toEqual([]);
    expect(messages('let a = ;')).toContain('Unexpected token');
    expect(messages('function f(a b) {}')).not.toBe('');
  });
  it('detects TypeScript', () => {
    for (const s of ['interface A { b: string }', '// note\ninterface A<T> extends B {\n  b: T\n}', 'type A = string', 'enum A { B, C }', 'let a: number = 1', 'const { a }: B = c', 'export abstract class A {}', 'function f(a: string): void {}', 'function f(): number { return 1 }', "import type { A } from './a'", 'declare const A: string', 'namespace A { }', '@Component({ selector: "x" })\nexport class A {}']) expect([s, detect(s)[0].env]).toEqual([s, 'javascript']);
    for (const s of ['type foo', 'type a.txt', 'let x=1', 'enum Color {\n Red\n Green\n}', 'function f() { echo a; }', 'export A=1', 'declare -a x', 'declare x=1', 'interface=eth0 ./run.sh', 'type ls && ls']) expect([s, detect(s)[0].env]).not.toEqual([s, 'javascript']);
  });
  it('stays fast on hostile input', () => {
    for (const s of ['<T>('.repeat(3000), 'a?.<b>('.repeat(3000), 'a<'.repeat(20000), 'type A=' + '['.repeat(5000), 'type A=' + '(a:'.repeat(3000), 'let a: ' + 'A<'.repeat(5000), 'f<string'.repeat(5000) + '>(', '@A('.repeat(3000), 'interface A '.repeat(5000), 'x is '.repeat(5000), '//\n'.repeat(5000)]) {
      const t = performance.now(); ts(s); detect(s); expect([s.slice(0, 12), performance.now() - t < 2500]).toEqual([s.slice(0, 12), true]);
    }
  });
});

describe('TypeScript commands', () => {
  it.each([
    'tsc --noEmit -p tsconfig.build.json', 'tsc --strict false --target es2022 app.ts', 'tsc --noemit', 'tsc -b --clean', 'npx tsc -b --watch', 'tsx --no-cache app.ts --port 80', 'tsx watch --include "src/**/*.json" app.ts', 'tsx --env-file .env app.ts', 'ts-node -T app.ts', 'ts-node -P tsconfig.json --files app.ts -x', "ts-node -p -e '1 + 1'",
    'tsup src/index.ts --format cjs,esm --dts --minify', 'tsup src/index.ts --env.NODE_ENV=production --define.DEBUG=false', 'typedoc --out docs --excludePrivate false src/index.ts',
  ])('%s', s => { const r = explain(s, 'bash'); expect(r.diagnostics.filter(d => d.severity === 'error')).toEqual([]); expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw)).toEqual([]); });
  it('reads true and false after an option', () => {
    expect(text('tsc --strict false a.ts', 'false', 'bash')).toBe('Turns --strict off.');
    expect(text('tsc --strict a.ts', 'a.ts', 'bash')).toContain('Files to compile');
  });
  it('leaves words after the script to the script', () => { expect(text('tsx app.ts --watch', '--watch', 'bash')).not.toContain('Restart'); });
});

describe('JSON → TypeScript', () => {
  it('tells missing keys from null', () => {
    expect(jsonToTypeScript('[{"id":1,"a":"x","b":null},{"id":2,"b":3}]', 'User')).toBe('export interface User {\n  id: number;\n  a?: string;\n  b: number | null;\n}\n');
  });
  it('writes nested types, mixed lists and quoted names', () => {
    const out = jsonToTypeScript('{"first-name":"a","it\'s":1,"tags":[],"mix":[1,"a",null],"items":[{"x":1.5},{"x":2,"y":true}],"n":[null,1],"none":null,"deep":[[1]],"date":{"map":{}}}', 'User');
    for (const l of ["'first-name': string;", "'it\\'s': number;", 'tags: unknown[];', 'items: Item[];', 'n: (number | null)[];', 'none: null;', 'deep: number[][];', 'y?: boolean;', 'date: DateModel;', 'export interface MapModel {}']) expect(out).toContain(l);
    expect(out).toMatch(/mix: \((number \| string|string \| number) \| null\)\[\];/);
  });
  it('rejects input without objects', () => { expect(() => jsonToTypeScript('1')).toThrow(); expect(() => jsonToTypeScript('{')).toThrow(); });
});
