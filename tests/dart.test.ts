import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToDart } from '../src/toolbox/dart';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).find(n => n.raw === raw)?.explanation;

describe('dart and flutter commands', () => {
  it.each([
    'dart run bin/a.dart x', 'dart --enable-asserts bin/a.dart', 'dart -DX=1 bin/a.dart', 'dart pub add dev:lints http:^1.2.0', 'dart pub global activate -s git https://github.com/a/b', 'dart pub cache clean -f', 'dart test -n login -j 4 -x slow', 'dart compile js -O2 -o a.js a.dart',
    'dart compile js -O 2 a.dart', 'dart build cli -o out', 'flutter build apk --release --flavor dev -t lib/dev.dart --target-platform android-arm64', 'flutter run -d chrome --web-port 8080 --dart-define=A=b', 'flutter pub upgrade --major-versions', 'flutter channel beta', 'flutter build ipa --export-method app-store', 'flutter create --platforms=web,ios -e app',
  ])('explains %s', s => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it('leaves options after the script to the program', () => {
    for (const s of ['dart run bin/a.dart --name x', 'dart bin/a.dart -v --name x', 'dart pub global run a:b --name x']) expect(text(s, '--name')).toContain('Argument for the program');
    expect(text('dart run --enable-asserts a.dart', '--enable-asserts')).toContain('assert');
    expect(text('dart pub add http --offline', '--offline')).toContain('already downloaded');
  });
  it('knows meanings and risks', () => {
    expect(text('dart bin/a.dart', 'bin/a.dart')).toContain('Dart file to run');
    expect(text('flutter channel stable', 'stable')).toContain('normal choice');
    expect(text('flutter pub get', 'get')).toContain('pubspec.lock');
    expect(explain('dart format .', 'bash').risks).toContain('file-modification');
    expect(explain('dart pub cache clean', 'bash').risks).toContain('data-loss');
    expect(explain('dart analyze', 'bash').risks).toEqual(['read-only']);
  });
});

describe('JSON to Dart', () => {
  it('writes a class with fromJson and toJson', () => {
    expect(jsonToDart('{"id":1,"first_name":"A","score":1.5,"note":null,"home":{"zip":"1"}}', 'User')).toBe(`class User {
  const User({
    required this.id,
    required this.firstName,
    required this.score,
    this.note,
    required this.home,
  });

  factory User.fromJson(Map<String, dynamic> json) => User(
        id: json['id'] as int,
        firstName: json['first_name'] as String,
        score: (json['score'] as num).toDouble(),
        note: json['note'],
        home: Home.fromJson(json['home'] as Map<String, dynamic>),
      );

  final int id;
  final String firstName;
  final double score;
  final Object? note;
  final Home home;

  Map<String, dynamic> toJson() => {
        'id': id,
        'first_name': firstName,
        'score': score,
        'note': note,
        'home': home.toJson(),
      };
}

class Home {
  const Home({
    required this.zip,
  });

  factory Home.fromJson(Map<String, dynamic> json) => Home(
        zip: json['zip'] as String,
      );

  final String zip;

  Map<String, dynamic> toJson() => {
        'zip': zip,
      };
}`);
  });
  it('merges list items', () => {
    const d = jsonToDart('{"tags":[{"n":1},{"n":2.5,"x":"a"},null],"grid":[[1],[2]],"mix":[1,"a"],"none":[]}');
    expect(d).toContain('final List<Tag?> tags;');
    expect(d).toContain('final double n;');
    expect(d).toContain('final String? x;');
    expect(d).toContain('final List<List<int>> grid;');
    expect(d).toContain("(json['grid'] as List<dynamic>).map((e) => (e as List<dynamic>).map((e) => e as int).toList()).toList()");
    expect(d).toContain('final List<Object?> mix;');
    expect(d).toContain('final List<Object?> none;');
    expect(d).toContain('tags.map((e) => e?.toJson()).toList()');
  });
  it('makes safe and unique names', () => {
    const d = jsonToDart('{"class":1,"2fa":true,"a-b":1,"a_b":2,"$x\'":"","日本":1,"list":{"a":1},"to_json":1}', 'my user');
    for (const s of ['class MyUser {', 'int classValue;', 'bool n2fa;', 'int aB;', 'int aB2;', "json['\\$x\\'']", 'int field;', 'ListModel list;', 'int toJsonValue;']) expect(d).toContain(s);
  });
  it('gives equal names a number', () => {
    const d = jsonToDart('{"a":{"item":{"x":1}},"b":{"item":{"y":1}}}');
    expect(d).toContain('class Item {'); expect(d).toContain('class Item2 {'); expect(d).toContain('Item2.fromJson(');
  });
  it('rejects other input', () => {
    for (const s of ['', '1', '[]', '[1]', '{', `${'{"a":'.repeat(50)}1${'}'.repeat(50)}`]) expect(() => jsonToDart(s), s).toThrow();
    expect(jsonToDart('{}')).toContain('const Root();');
  });
});
