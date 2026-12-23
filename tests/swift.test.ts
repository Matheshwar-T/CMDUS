import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToSwift } from '../src/toolbox/swift';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).find(n => n.raw === raw)?.explanation;

describe('Swift commands', () => {
  it.each([
    'swift build -c release -Xswiftc -O -Xlinker -s', 'swift run --skip-build app --name Ann -v', 'swift main.swift --name Ann', 'swift test --filter LoginTests/testEmpty --parallel --num-workers 4', 'swift test list', 'swift build --package-path app -j 4 -v',
    'swift package --package-path app update -n', 'swift package init --type=tool', 'swift package plugin --allow-writing-to-package-directory docs --x y', 'swift package edit Lib --branch fix', 'swift package config set-mirror --original https://a.b/c --mirror https://d.e/f', 'swift package tools-version --set 6.0', 'swift package-registry login https://a.b --token-file t', 'swift package-collection search --keywords yaml', 'swift sdk install https://a.b/c.zip --checksum abc',
    'swift format -i -r Sources', 'swift format lint -s a.swift', 'swift-format dump-configuration -e', 'swift repl',
    'swiftc -Osize -target arm64-apple-macosx14.0 a.swift -o a', 'swiftc -Ilib -Llib -lfoo -DDEBUG -strict-concurrency=complete a.swift', 'swiftc -emit-library -emit-module -module-name Foo a.swift', 'swiftc -swift-version 6 -Xfrontend -debug-time-compilation a.swift', 'swiftc -sanitize=address,undefined -lto=llvm-thin a.swift',
    'swiftlint --fix --format Sources', 'swiftlint lint --config a.yml --only-rule force_cast', 'swiftlint rules -c', 'swiftlint baseline compare a.json --other-baseline b.json', 'swiftformat --lint --rules indent,semicolons Sources', 'swiftformat --indent 2 --swift-version 6 .', 'swiftly install latest --use -y', 'swiftly run swift build -c release +6.2', 'swiftly run +6.2 swift build', 'swiftly run ./a.sh ++ +abc',
  ])('explains %s', s => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it('knows meanings and risks', () => {
    expect(text('swift run app --version', '--version')).toContain('program');
    expect(text('swift build -c release', '-c')).toContain('release');
    expect(text('swiftc -c a.swift', '-c')).toContain('do not link');
    expect(text('swift package reset', 'reset')).toContain('whole build directory');
    expect(explain('swift package describe', 'bash').risks).toEqual(['read-only']);
    expect(explain('swift package unedit --force Lib', 'bash').risks).toContain('data-loss');
    expect(explain('swiftformat .', 'bash').risks).toContain('file-modification');
    expect(explain('swift format -i a.swift', 'bash').risks).toContain('file-modification');
    expect(explain('swiftly self-uninstall', 'bash').risks).toContain('data-loss');
    expect(flat(explain('swift build --no-such-option', 'bash').nodes).some(n => n.confidence === 'unknown')).toBe(true);
  });
  it('finds the version of swiftly run anywhere', () => {
    expect(text('swiftly run swift build +6.2', '+6.2')).toContain('Swift version for this command');
    expect(text('swiftly run +6.2 swift build', 'build')).toContain('Builds the package');
  });
  it('explains the shell command shift', () => {
    expect(text('shift 2', 'shift')).toContain('first argument');
    expect(text('shift 2', '2')).toContain('How many');
    expect(flat(explain('while [ $# -gt 0 ]; do echo "$1"; shift; done', 'bash').nodes).filter(n => n.confidence === 'unknown')).toEqual([]);
  });
});

describe('JSON to Swift', () => {
  it('writes structs for Codable', () => {
    expect(jsonToSwift('{"id":1,"first_name":"A","class":"x","home":{"zip":"1"},"none":{}}', 'User')).toBe(`struct User: Codable {
    let id: Int
    let firstName: String
    let \`class\`: String
    let home: Home
    let none: None

    enum CodingKeys: String, CodingKey {
        case id
        case firstName = "first_name"
        case \`class\`
        case home
        case none
    }
}

struct Home: Codable {
    let zip: String
}

struct None: Codable {}`);
  });
  it('adds JSONValue only when it is needed', () => {
    expect(jsonToSwift('{"a":1}')).toBe('struct Root: Codable {\n    let a: Int\n}');
    expect(jsonToSwift('{"a":null}')).toContain('enum JSONValue: Codable');
  });
  it('merges items', () => {
    const r = jsonToSwift('{"tags":[{"n":1},{"n":2.5,"x":"a"},null],"ids":[1,3000000000],"huge":1e30,"mix":[1,"a",null],"none":[],"grid":[[1],[2]],"on":[true,null]}');
    for (const s of ['tags: [Tag?]', 'n: Double', 'x: String?', 'ids: [Int]', 'huge: Double', 'mix: [JSONValue?]', 'none: [JSONValue]', 'grid: [[Int]]', 'on: [Bool?]']) expect(r).toContain(s);
  });
  it('makes safe and unique names', () => {
    const r = jsonToSwift('{"2fa":true,"a-b":1,"a_b":2,"日本":1,"string":{"a":1},"type":{"b":1},"self":1,"x\\\\(y)\\"\\u2028\\n":1,"\\ud800":1}', 'my user');
    for (const s of ['struct MyUser', 'n2fa: Bool', 'aB: Int', 'aB2: Int', 'case field = "日本"', 'string: StringModel', 'type: TypeModel', '`self`: Int', '= "x\\\\(y)\\"\\u{2028}\\u{a}"', '= "\\u{fffd}"']) expect(r).toContain(s);
  });
  it('rejects other input', () => {
    for (const s of ['', '1', '[]', '[1]', '{']) expect(() => jsonToSwift(s), s).toThrow();
  });
});
