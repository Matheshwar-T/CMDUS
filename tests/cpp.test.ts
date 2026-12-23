import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { cppToText, textToCpp, textToRaw } from '../src/toolbox/cppstring';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const unknown = (s: string, e: Environment = 'bash') => flat(explain(s, e).nodes).filter(n => n.confidence === 'unknown').map(n => n.raw);
const text = (s: string, raw: string) => explain(s, 'bash').nodes.find(n => n.raw === raw)?.explanation;

describe('C++ commands', () => {
  it.each([
    'g++ -std=c++23 -O3 -g -Wall -Wno-unused -Werror=return-type -fsanitize=address -DX=1 -D Y -I inc -Llib -lfoo -Wl,-rpath,/x a.cpp -o a', 'g++-14 -mavx2 -funroll-loops a.cpp', 'clang++-18 --target=aarch64-linux-gnu -stdlib=libc++ a.cpp', 'gcc -MMD -MP -MF a.d -c a.c',
    'cmake -S . -Bbuild -G "Unix Makefiles" -DA:BOOL=ON', 'cmake --build build -j -- -k 0', 'cmake --install build --prefix /usr --strip', 'cmake -E copy_directory a b', 'cmake -E time make all', 'cmake --workflow --preset ci',
    'ctest --test-dir build -j4 -R "^a" -V', 'make -j all', 'make -j 8 -C src CXX=clang++', 'make -j$(nproc)', 'ninja -C build -t clean', 'gdb -p 12', 'gdb -ex run --args ./app -v x', 'valgrind --leak-check=full --tool=memcheck ./app -x',
    'clang-format -style=file -i a.cpp', 'clang-tidy -checks=* a.cpp -- -Iinc -std=c++20', 'cppcheck --enable=all -Iinc -j 4 src',
  ])('explains %s', s => { expect(unknown(s).filter(r => !['-v', '-x', 'x'].includes(r))).toEqual([]); });
  it('works in CMD and PowerShell', () => {
    for (const e of ['cmd', 'powershell'] as const) for (const s of ['g++ -O2 -Wall -Iinc main.cpp -o app.exe', 'cmake --build build --config Release', 'cmake -B build -DX=1']) expect(unknown(s, e), `${e}: ${s}`).toEqual([]);
  });
  it('does not take a target as the job count', () => {
    expect(text('make -j test', 'test')).toContain('runs the tests');
    expect(explain('make -j 8 test', 'bash').nodes.find(n => n.raw === '8')!.kind).toBe('number');
  });
  it('separates words after --', () => {
    expect(text('clang-tidy a.cpp -- -Iinc', '-Iinc')).toContain('Option for the compiler');
    expect(text('clang-tidy a.cpp -- -Iinc', 'a.cpp')).toContain('Source files');
    expect(text('cmake --build build -- -v', '-v')).toContain('build tool itself');
  });
  it('prefers a specific flag to a general one', () => {
    expect(text('g++ -Wall a.cpp', '-Wall')).toContain('common warnings');
    expect(text('g++ -Werror a.cpp', '-Werror')).toBe('Treat warnings as errors.');
    expect(text('g++ -Werror=shadow a.cpp', '-Werror=shadow')).toContain('this warning');
    expect(text('g++ -Wno-shadow a.cpp', '-Wno-shadow')).toContain('off');
    expect(text('g++ -fno-rtti a.cpp', '-fno-rtti')).toContain('type information');
  });
  it('marks risks', () => {
    expect(explain('cmake -E rm -rf build', 'bash').risks).toContain('data-loss');
    expect(explain('make install', 'bash').risks).toContain('system-modification');
    expect(explain('clang-format a.cpp', 'bash').risks).toEqual(['read-only']);
    expect(explain('clang-format -i a.cpp', 'bash').risks).toContain('file-modification');
  });
});

describe('C++ string literals', () => {
  it('escapes text', () => {
    expect(textToCpp('a"b\\\n\x01' + '2??=é')).toBe('"a\\"b\\\\\\n"\n"\\0012?\\?=é"');
    expect(textToCpp('')).toBe('""');
    expect(textToRaw('a)"b')).toBe('R"x(a)"b)x"');
  });
  it('reads literals', () => {
    expect(cppToText('"a\\x41" "\\102\\u00e9" u8"\\U0001F600"')).toBe('aABé😀');
    expect(cppToText('"\\xc3\\xa9"')).toBe('é');
    expect(cppToText('R"x(a)"\\n)x"')).toBe('a)"\\n');
    expect(cppToText('L"\\xe9"')).toBe('é');
  });
  it('round-trips', () => {
    for (const s of ['', 'x', '\0' + '7\x7f\t\v', '??/??', 'Zoë "q" \\ \n\n😀', ')"', ')x")"']) { expect(cppToText(textToCpp(s))).toBe(s); expect(cppToText(textToRaw(s))).toBe(s); }
  });
  it('reports errors', () => {
    for (const s of ['', 'abc', '"abc', '"\\q"', '"\\x100"', '"\\xff"', 'R"(a', '"\\ud800"', '"a\nb"', '"\\']) expect(() => cppToText(s), s).toThrow();
  });
});
