import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { jsonToProperties, parseProperties, propertiesToJson, propertiesToYaml } from '../src/toolbox/properties';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const unknown = (s: string, e: Environment = 'bash') => flat(explain(s, e).nodes).filter(n => n.confidence === 'unknown').map(n => n.raw);

describe('Java commands', () => {
  it.each([
    'java -Xmx2g -Xms512m -XX:+UseZGC -XX:MaxRAMPercentage=75 -XX:+SomeFlag -Dfoo.bar=x -ea:com.example... -jar app.jar --port 80 -v', 'java --enable-preview --source 25 Main.java',
    'java -p mods -m app/com.example.Main x', 'java -Xlog:gc*:file=gc.log -javaagent:a.jar=x=y -cp "a:b/*" Main', 'javac -g:none -Xlint:all,-serial -proc:none -J-Xmx1g @args', 'jar cvfm a.jar m.txt -C out .', 'jar -xvf a.jar', 'jar uf a.jar x.txt',
    'mvn clean install -DskipTests -Pprod -T1C -pl web -am -ntp', 'mvn -D skipTests package', './mvnw -Dexec.args="a b" exec:java', './gradlew :app:build -Pversion=1.0 -Dx=y -x test --console=plain', 'gradle test --tests "*Foo*" --rerun',
    'jcmd 1 GC.heap_dump /tmp/x.hprof', 'jmap -dump:live,format=b,file=h.hprof 1', 'keytool -list -v -keystore k.p12 -storetype PKCS12',
  ])('explains %s', s => { expect(unknown(s)).toEqual([]); });
  it('works in CMD and PowerShell', () => {
    for (const e of ['cmd', 'powershell'] as const) for (const s of ['java -Xmx2g -jar app.jar', 'mvn package -DskipTests', 'java -verbose:gc -jar a.jar']) expect(unknown(s, e), `${e}: ${s}`).toEqual([]);
    expect(unknown('gradlew.bat build', 'cmd')).toEqual([]);
  });
  it('splits attached values', () => {
    const n = explain('java -Xmx2g Main', 'bash').nodes[1];
    expect(n.children.map(c => c.raw)).toEqual(['2g']);
    expect(flat(explain('jar cfe a.jar Main out', 'bash').nodes).find(x => x.raw === 'Main')!.explanation).toContain('Main class');
  });
  it('separates Java options from program arguments', () => {
    const r = explain('java -jar app.jar -Xmx2g -version', 'bash');
    expect(r.nodes.slice(-2).every(n => n.explanation?.includes('not for Java'))).toBe(true);
    expect(r.diagnostics.map(d => d.message).join()).toContain('Put it before the class');
    expect(explain('java -Xmx2g -jar app.jar', 'bash').diagnostics).toEqual([]);
    expect(explain('python -m tool -v', 'bash').nodes.at(-1)!.explanation).toContain('Passed to the script');
  });
  it('explains goals, tasks and their risks', () => {
    const text = (s: string, raw: string) => explain(s, 'bash').nodes.find(n => n.raw === raw)!.explanation;
    expect(text('mvn clean verify', 'verify')).toContain('integration tests');
    expect(text('gradle :app:clean', ':app:clean')).toContain('Deletes the build directory');
    expect(text('gradle constructor', 'constructor')).toContain('Task');
    expect(explain('mvn deploy', 'bash').risks).toContain('network');
    expect(explain('keytool -delete -alias a', 'bash').risks).toContain('data-loss');
  });
});

describe('Java properties', () => {
  it('reads like java.util.Properties', () => {
    expect([...parseProperties('# c\n! c\n a = 1 \nb:2\nc 3\nd\\ e\\=f=\\u00e9\\tx\nlong=a,\\\n   b\nempty\nw=c:\\\\dir\\\\\na=9')]).toEqual([['a', '9'], ['b', '2'], ['c', '3'], ['d e=f', 'é\tx'], ['long', 'a,b'], ['empty', ''], ['w', 'c:\\dir\\']]);
    expect(() => parseProperties('a=1\nb=\\u12')).toThrow('Line 2');
    expect(propertiesToJson('__proto__=1')).toContain('"__proto__": "1"');
  });
  it('writes and reads back', () => {
    const v = { ' a:b=c': ' x\\y\n', '#k': '#v', z: 'ü😀' };
    expect(JSON.parse(propertiesToJson(jsonToProperties(JSON.stringify(v))))).toEqual(v);
    expect(jsonToProperties('{"a":{"b":[1,true],"c":null,"d":{}}}')).toBe('a.b[0]=1\na.b[1]=true\na.c=\na.d=');
    expect(() => jsonToProperties('[1]')).toThrow('object');
  });
  it('nests YAML', async () => {
    const YAML = await import('yaml');
    expect(YAML.parse(await propertiesToYaml('s.port=8080\ns.on=true\nh[1]=b\nh[0]=a\nv=1.10\nz=007\nu[0].n=x'))).toEqual({ s: { port: 8080, on: true }, h: ['a', 'b'], v: '1.10', z: '007', u: [{ n: 'x' }] });
    await expect(propertiesToYaml('a=1\na.b=2')).rejects.toThrow('both');
    await expect(propertiesToYaml('a.b=1\na=2')).rejects.toThrow('both');
    await expect(propertiesToYaml('a[1]=x')).rejects.toThrow('gaps');
  });
  it('stays fast on hostile input', async () => {
    const t = performance.now();
    parseProperties('\\'.repeat(199_999)); parseProperties('a\\\n'.repeat(60_000)); parseProperties(' '.repeat(199_999));
    await expect(propertiesToYaml('a.'.repeat(90_000))).rejects.toThrow('levels');
    expect(performance.now() - t).toBeLessThan(2000);
  });
});
