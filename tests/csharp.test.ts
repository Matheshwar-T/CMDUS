import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToCsharp } from '../src/toolbox/csharp';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).find(n => n.raw === raw)?.explanation;

describe('dotnet commands', () => {
  it.each([
    'dotnet new console -n App -f net8.0', 'dotnet new list web', 'dotnet run app.cs', 'dotnet run --project src/App -- --name Ann', 'dotnet watch run', 'dotnet watch --no-hot-reload', 'dotnet app.dll --name Ann',
    'dotnet publish -c Release -r win-x64 -p:PublishSingleFile=true', 'dotnet publish --property:Version=1.2.3', 'dotnet build -p Version=1.2.3 -t:Rebuild -bl', 'dotnet publish -r linux-x64 -sc', 'dotnet test --filter Name~Login --logger trx', 'dotnet test -l:trx',
    'dotnet add package Serilog -v 4.0.0', 'dotnet add App.csproj package Serilog', 'dotnet add App.csproj reference A.csproj B.csproj', 'dotnet package add Serilog', 'dotnet sln App.sln add A.csproj', 'dotnet solution list',
    'dotnet tool install -g dotnet-ef', 'dotnet tool run dotnet-ef --version', 'dotnet nuget add source https://a.example/index.json -n own', 'dotnet nuget locals all --clear', 'dotnet ef database update 0', 'dotnet ef migrations script A B -i -o a.sql', 'dotnet format whitespace --verify-no-changes', 'dotnet msbuild App.csproj -t:Build -p:A=b',
  ])('explains %s', s => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it('explains the argument before the subcommand', () => {
    expect(text('dotnet sln App.sln add A.csproj', 'App.sln')).toContain('Solution file');
    expect(text('dotnet sln App.sln add A.csproj', 'add')).toContain('Adds projects');
    expect(text('dotnet add App.csproj package Serilog', 'App.csproj')).toContain('Project to work with');
  });
  it('gives arguments to the program', () => {
    for (const s of ['dotnet app.dll --name Ann', 'dotnet run -- --name Ann']) expect(text(s, '--name'), s).toMatch(/for the program/);
  });
  it('knows meanings and risks', () => {
    expect(text('dotnet new blazor', 'blazor')).toBe('Blazor web app.');
    expect(explain('dotnet ef database drop', 'bash').risks).toContain('data-loss');
    expect(explain('dotnet nuget push a.nupkg -k abc', 'bash').risks).toContain('privacy');
    expect(explain('dotnet sln list', 'bash').risks).toEqual(['read-only']);
    expect(explain('dotnet build --no-such-option', 'bash').nodes.flatMap(n => flat([n])).some(n => n.confidence === 'unknown')).toBe(true);
  });
});

describe('JSON to C#', () => {
  it('writes classes for System.Text.Json', () => {
    expect(jsonToCsharp('{"id":1,"first_name":"A","note":null,"home":{"zip":"1"}}', 'User')).toBe(`using System.Text.Json.Serialization;

public class User
{
    [JsonPropertyName("id")]
    public required int Id { get; set; }

    [JsonPropertyName("first_name")]
    public required string FirstName { get; set; }

    [JsonPropertyName("note")]
    public object? Note { get; set; }

    [JsonPropertyName("home")]
    public required Home Home { get; set; }
}

public class Home
{
    [JsonPropertyName("zip")]
    public required string Zip { get; set; }
}`);
  });
  it('merges items and picks number types', () => {
    const c = jsonToCsharp('{"tags":[{"n":1},{"n":2.5,"x":"a"},null],"ids":[1,3000000000],"huge":1e30,"mix":[1,"a"],"none":[],"grid":[[1],[2]]}');
    for (const s of ['required List<Tag?> Tags', 'required double N ', 'public string? X', 'required List<long> Ids', 'required double Huge', 'required List<object?> Mix', 'required List<object?> None', 'required List<List<int>> Grid']) expect(c).toContain(s);
  });
  it('makes safe and unique names', () => {
    const c = jsonToCsharp('{"my_user":1,"2fa":true,"a-b":1,"a_b":2,"to_string":1,"get-type":1,"日本":1,"list":{"a":1},"q\\"\\u2028":1}', 'my user');
    for (const s of ['class MyUser', 'int MyUserValue', 'bool N2fa', 'int AB ', 'int AB2', 'ToStringValue', 'GetTypeValue', 'int Field', 'ListModel List', '"q\\"\\u2028"']) expect(c).toContain(s);
    expect(jsonToCsharp('{"b":1,"a":1,"A":2}', 'a2')).toContain('int A3 ');
  });
  it('rejects other input', () => {
    for (const s of ['', '1', '[]', '[1]', '{']) expect(() => jsonToCsharp(s), s).toThrow();
  });
});
