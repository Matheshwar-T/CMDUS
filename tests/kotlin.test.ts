import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToKotlin } from '../src/toolbox/kotlin';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).find(n => n.raw === raw)?.explanation;

describe('Kotlin commands', () => {
  it.each([
    'kotlinc Main.kt -include-runtime -d app.jar', 'kotlinc-jvm Main.kt -jvm-target=17 -Werror', 'kotlinc src -Xjdk-release=17 -Xjsr305=strict -J-Xmx2g', 'kotlinc -P plugin:org.example:key=value Main.kt', 'kotlinc -script a.kts',
    'kotlin MainKt --name Ann -v', 'kotlin -cp build com.example.MainKt', 'kotlin -howtorun .main.kts script', 'kotlin -J-Xmx1g -Da=b app.jar', 'kotlinc-js Main.kt -ir-output-dir out -module-kind es',
    'ktlint -F src', 'ktlint --reporter=checkstyle,output=a.xml', 'ktlint --stdin --stdin-path a.kt --log-level=none', 'ktlint generateEditorConfig --code-style ktlint_official', 'ktlint installGitPrePushHook',
    'detekt -i src -in a -ex b -r html:a.html', 'detekt-cli --input src --all-rules --parallel', 'detekt -b b.xml -cb', 'gradle ktlintCheck detekt',
  ])('explains %s', s => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it('knows meanings and risks', () => {
    expect(text('kotlinc a.kt -include-runtime', '-include-runtime')).toContain('java -jar');
    expect(text('kotlin app.jar -version', '-version')).toContain('program');
    expect(text('kotlin -version', '-version')).toContain('version');
    expect(text('detekt -in a -i b', '-in')).toContain('only files');
    expect(explain('ktlint', 'bash').risks).toEqual(['read-only']);
    expect(explain('ktlint -F', 'bash').risks).toContain('file-modification');
    expect(explain('detekt -i src -ac', 'bash').risks).toContain('file-modification');
    expect(flat(explain('kotlinc --no-such-option', 'bash').nodes).some(n => n.confidence === 'unknown')).toBe(true);
  });
});

describe('JSON to Kotlin', () => {
  it('writes data classes for kotlinx.serialization', () => {
    expect(jsonToKotlin('{"id":1,"first_name":"A","class":"x","note":null,"home":{"zip":"1"},"none":{}}', 'User')).toBe(`import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class User(
    val id: Int,
    @SerialName("first_name")
    val firstName: String,
    val \`class\`: String,
    val note: JsonElement? = null,
    val home: Home,
    val none: None,
)

@Serializable
data class Home(
    val zip: String,
)

@Serializable
class None`);
  });
  it('imports only what it uses', () => {
    expect(jsonToKotlin('{"a":1}')).toBe('import kotlinx.serialization.Serializable\n\n@Serializable\ndata class Root(\n    val a: Int,\n)');
  });
  it('merges items', () => {
    const r = jsonToKotlin('{"tags":[{"n":1},{"n":2.5,"x":"a"},null],"ids":[1,3000000000],"huge":1e30,"mix":[1,"a",null],"none":[],"grid":[[1],[2]],"on":[true,null]}');
    for (const s of ['tags: List<Tag?>,', 'n: Double,', 'x: String? = null,', 'ids: List<Long>,', 'huge: Double,', 'mix: List<JsonElement?>,', 'none: List<JsonElement>,', 'grid: List<List<Int>>,', 'on: List<Boolean?>,']) expect(r).toContain(s);
  });
  it('makes safe and unique names', () => {
    const r = jsonToKotlin('{"2fa":true,"a-b":1,"a_b":2,"日本":1,"string":{"a":1},"$x\\"\\u2028\\\\\\n":1,"\\ud800":1,"\\udb40\\udc01":1}', 'my user');
    for (const s of ['class MyUser', 'n2fa: Boolean', 'aB: Int', 'aB2: Int', '@SerialName("日本")', 'field: Int', 'string: StringModel', '@SerialName("\\$x\\"\\u2028\\\\\\u000a")', '@SerialName("\\ud800")', '@SerialName("\\udb40\\udc01")']) expect(r).toContain(s);
  });
  it('rejects other input', () => {
    for (const s of ['', '1', '[]', '[1]', '{']) expect(() => jsonToKotlin(s), s).toThrow();
  });
});
