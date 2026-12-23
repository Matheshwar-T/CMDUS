import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToC } from '../src/toolbox/cstruct';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).find(n => n.raw === raw)?.explanation;

describe('C tools', () => {
  it.each([
    'cc -std=c17 -Wall main.c -lm -o app', 'c99 -c a.c', 'gcc -Wstrict-prototypes -Wformat=2 --coverage a.c', 'gcc-14 -Wvla -ffreestanding a.c', 'ar rcs libfoo.a a.o b.o', 'ar t libfoo.a', 'nm -gC app', 'nm --size-sort -t d app', 'objdump -d -M intel app', 'objdump -dS -j .text app', 'objdump -Mintel -d app',
    'readelf -hW app', 'readelf -p .comment app', 'readelf -wi app', 'objcopy -O binary app.elf app.bin', 'objcopy --only-keep-debug app app.debug', 'strip -g libfoo.a', 'strip -o small app', 'size -A -x app', 'ldd -v app', 'gcov -b -c main.c', 'pkg-config --cflags --libs gtk4 openssl',
  ])('explains %s', s => {
    const n = flat(explain(s, 'bash').nodes);
    expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw)).toEqual([]);
    for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
  });
  it('knows meanings and risks', () => {
    expect(text('gcc -Wstrict-prototypes a.c', '-Wstrict-prototypes')).toContain('without the types');
    expect(text('ar rcs a.a b.o', 'rcs')).toContain('usual choice');
    expect(explain('ar rcs a.a b.o', 'bash').risks).toContain('file-modification');
    expect(explain('ar t a.a', 'bash').risks).not.toContain('file-modification');
    expect(explain('nm app', 'bash').risks).toEqual(['read-only']);
    expect(explain('strip app', 'bash').risks).toContain('file-modification');
    expect(explain('ldd app', 'bash').risks).toContain('unknown');
  });
});

describe('JSON to C', () => {
  it('writes types and data', () => {
    expect(jsonToC('{"id":1,"name":"A","note":null,"home":{"zip":"1"},"ids":[1,2]}', 'User')).toBe(`#include <stdbool.h>
#include <stddef.h>

typedef struct {
    const char *zip;
} Home;

typedef struct {
    const int *items;
    size_t count;
} IntList;

typedef struct {
    int id;
    const char *name;
    /* note: left out, because the example does not give it one type */
    Home home;
    IntList ids;
} User;

const User user_data = {
    .id = 1,
    .name = "A",
    .home = {
        .zip = "1",
    },
    .ids = { .items = (const int[]){ 1, 2 }, .count = 2 },
};`);
  });
  it('handles missing values, numbers and nested lists', () => {
    const c = jsonToC('{"tags":[{"n":1},{"n":2.5,"x":"a"},null],"ids":[3000000000],"on":[true,null],"none":[],"grid":[[1],null],"s":["a",null]}');
    for (const s of ['OptionalTag', '.n = 1.0,', '3000000000LL', '{ .has_value = true, .value = true }, { 0 }', '/* none:', 'IntListList grid;', '{ NULL, 0 }', '(const char *const[]){ "a", NULL }']) expect(c).toContain(s);
  });
  it('makes safe names and text', () => {
    const c = jsonToC('{"int":1,"2fa":true,"a-b":1,"a_b":2,"linux":1,"日本":"é7??/\\n\\"","int_list":{"a":[1]}}');
    for (const s of ['int int_value;', 'bool n2fa;', 'int a_b2;', 'int linux_value;', '.field = "\\303\\251" "7\\?\\?/\\n\\"",', '} IntList2;']) expect(c).toContain(s);
  });
  it('writes an array for a list of objects', () => {
    const c = jsonToC('[{"a":1},{"b":"x"}]', 'Item');
    expect(c).toContain('const Item item_data[] = {'); expect(c).toContain('const size_t item_data_count = 2;');
    expect(jsonToC('{}')).toContain('char unused;');
  });
  it('rejects other input', () => {
    for (const s of ['', '1', '[]', '[1]', '{', '{"a":"\\u0000"}']) expect(() => jsonToC(s), s).toThrow();
  });
});
