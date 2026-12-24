import { describe, expect, it } from 'vitest';
import sheets from '../data/cheatsheets.json';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import { looksLikeNix } from '../src/engine/nix';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { jsonToNix } from '../src/toolbox/nix';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string, env: Environment = 'nix') => flat(explain(s, env).nodes).filter(n => n.raw === raw).map(n => n.explanation).join('\n');
const problems = (s: string) => explain(s, 'nix').diagnostics.map(d => d.message).join('\n');

const FLAKE = `{
  description = "My app"; # a comment
  inputs.nixpkgs.url = "github:NixOS/nixpkgs";
  outputs = { self, nixpkgs }: let
    pkgs = nixpkgs.legacyPackages.x86_64-linux;
  in {
    devShells.x86_64-linux.default = pkgs.mkShell { packages = with pkgs; [ git ]; };
    nixosConfigurations.pc = nixpkgs.lib.nixosSystem { modules = [ { services.openssh.enable = true; } ]; };
  };
}`;

describe('Nix commands', () => {
  it.each([
    'nix run nixpkgs#cowsay -- hello', 'nix shell nixpkgs#jq nixpkgs#ripgrep', 'nix develop -c npm run build', 'nix build .#default --print-build-logs', 'nix flake update nixpkgs', 'nix profile install nixpkgs#htop',
    'nix-shell -p jq --run "jq --version"', 'nix-env -iA nixpkgs.htop', 'nix-collect-garbage --delete-older-than 30d', 'nix-store -q --references ~/.nix-profile', 'nix-instantiate --eval --strict file.nix',
    'nixos-rebuild switch --flake .#pc', 'home-manager switch --flake .#ann', 'darwin-rebuild switch --flake .#mac', 'nh os switch', 'nixfmt flake.nix', 'statix check .', 'deadnix --edit .',
  ])('explains every part of %s', s => {
    const r = explain(s, 'bash');
    expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw)).toEqual([]);
    for (const n of flat(r.nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });
  it('marks commands that delete something or change the system', () => {
    expect(JSON.stringify(explain('nix-collect-garbage -d', 'bash').risks)).toContain('data-loss');
    expect(JSON.stringify(explain('nixos-rebuild switch', 'bash').risks)).toContain('system-modification');
  });
  it('explains a command inside a command', () => {
    expect(flat(explain('nix develop -c npm run build', 'bash').nodes).some(n => n.kind === 'program' && n.raw === 'npm')).toBe(true);
    expect(flat(explain('nix-shell -p jq --run "jq --version"', 'bash').nodes).some(n => n.kind === 'program' && n.raw === 'jq')).toBe(true);
  });
});

describe('Nix language', () => {
  it('explains a flake', () => {
    const r = explain(FLAKE);
    expect(r.env).toBe('nix');
    expect(r.diagnostics).toEqual([]);
    expect(text(FLAKE, 'self')).toContain('this flake itself');
    expect(text(FLAKE, 'git')).toContain('Package `git`');
    expect(text(FLAKE, 'services.openssh.enable = true;')).toContain('SSH');
    expect(text(FLAKE, '# a comment')).toContain('ignores');
  });
  it('explains modules, packages and settings without braces', () => {
    expect(text('{ pkgs, ... }: { networking.firewall.allowedTCPPorts = [ 80 ]; }', 'networking.firewall.allowedTCPPorts = [ 80 ];')).toContain('TCP ports');
    expect(text('{ stdenv }: stdenv.mkDerivation { pname = "a"; }', 'pname = "a";')).toContain('Name of the package');
    expect(text('time.timeZone = "UTC";', 'time.timeZone = "UTC";')).toContain('Time zone');
  });
  it('does not claim to know names it does not know', () => {
    expect(flat(explain('foo.bar 1', 'nix').nodes).find(n => n.raw === 'foo.bar')!.confidence).toBe('structural');
    expect(flat(explain('{ my.thing = 1; }', 'nix').nodes).find(n => n.raw === 'my.thing = 1;')!.confidence).toBe('structural');
  });
  it('reads correct code without complaints', () => {
    for (const s of [
      'a/b', '-3 + 2', '[ (-1) 1.5 .5 1.0e3 ]', 'x: y: x + y', '{ a, b ? 1, ... }@args: args', 'args@{ a, ... }: a', '{ }: 1', '"a ${"b ${c}"} \\${d} $${e}"', "''a ''${b} ''' ''\\n ${c}''", '{ "a b".${c}.d = 1; }', 'a.b or c.d',
      'a ? b.c && !d', 'if a then b else if c then d else e', 'let inherit (a) b; in b', 'rec { a = 1; b = a; }', '~/x + /etc/y', '<nixpkgs/lib>', 'assert a; b', '{ inherit a; inherit (b) c d; }', 'f { a = 1; } [ 2 ] (g 3)', 'a.${b}', '/* c */ 1 # d', '{ a.b = 1; a.c = 2; }', '{ a = { b = 1; }; a = { c = 1; }; }',
    ]) expect(problems(s), s).toBe('');
  });
  it.each([
    ['{ a = 1 b = 2; }', '`;` is missing'], ['[ 1, 2 ]', 'separated by spaces'], ['{ a: 1; }', 'not a colon'], ['if a = 1 then 2 else 3', '`==`'], ['if a then b', 'always needs `else`'], ['let a = 1; a', '`in`'],
    ['{ a = 1; a = 2; }', 'set twice'], ['let x = x; in x', 'refers to itself'], ['[ callPackage ./x.nix { } ]', 'two separate items'], ['{ a, ..., b }: a', 'last argument'], ['{ a = 1; };', 'No `;`'], ['readFile ./x', 'builtins.readFile'],
    ['{ a = "x', 'never closed'], ['[ 1 2', 'never closed'], ['(1', 'never closed'], ['services.nginx.enable = "true";', 'without quotes'], ['users.users.ann.password = "x";', 'Nix store'], ['fetchTarball "https://x.org/a.tar.gz"', 'Without a hash'],
  ])('finds the mistake in %s', (s, message) => expect(problems(s)).toContain(message));
  it('keeps the ranges, and stays fast with hostile input', () => {
    for (const u of ['(', '[', '{a=', '"${', "''${", 'x: ', 'a.', 'a + ', '!', 'if a then b else ', 'let a = 1; in ', '{ a ? ', '# x\n', '/**/', 'a = 1;\n', '{a@', 'with a; ']) for (const p of ['', '{ ']) {
      const s = (p + u.repeat(20000)).slice(0, 19000), t = performance.now(), r = explain(s, 'nix');
      detect(s);
      expect(performance.now() - t, p + u).toBeLessThan(3000);
      for (const n of flat(r.nodes)) expect(n.raw === s.slice(n.start, n.end)).toBe(true);
    }
  });
  it('is detected, and leaves other languages alone', () => {
    for (const s of [FLAKE, '{ pkgs ? import <nixpkgs> { } }:\npkgs.hello', '{ lib, ... }: { }', 'let a = 1; in a', 'with import <nixpkgs> { }; hello', 'services.openssh.enable = true;', 'self: super: { a = 1; }', 'builtins.readFile ./x']) expect(detect(s)[0].env, s).toBe('nix');
    for (const s of ['let a = 1; for (const b in a) {}', '{ "a": 1 }', 'import x.png', 'WITH a AS (SELECT 1) SELECT * FROM a;', 'a { color: red; }', 'const { a, b } = c;', 'window.name = "x";', '{ ls; pwd; }', 'x = 1', '({ a, b }) => a', 'a: 1\nb: 2', 'let x = 5;\nx in y;']) expect(looksLikeNix(s), s).toBe(false);
  });
  it('explains everything in the cheat sheet', () => {
    const sheet = (sheets as { id: string; env?: string; sections: { env?: string; blocks: { type: string; code?: string; rows?: string[][] }[] }[] }[]).find(s => s.id === 'nix')!;
    for (const sec of sheet.sections) for (const b of sec.blocks) {
      const env = (sec.env ?? 'nix') as Environment;
      for (const s of b.code ? (env === 'bash' ? b.code.split('\n') : [b.code]) : (b.rows ?? []).map(r => r[0])) {
        const r = explain(s, env);
        expect(r.diagnostics, s).toEqual([]);
        expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw), s).toEqual([]);
      }
    }
  });
});

describe('JSON to Nix', () => {
  it('writes the same data', () => {
    expect(jsonToNix('{"name":"Ann","age":30,"ok":true,"none":null,"tags":["a",-1],"in":{},"a b":[]}')).toBe('{\n  name = "Ann";\n  age = 30;\n  ok = true;\n  none = null;\n  tags = [ "a" (-1) ];\n  "in" = { };\n  "a b" = [ ];\n}\n');
  });
  it('escapes text, and keeps large and small numbers valid', () => {
    expect(jsonToNix('"${x} \\"q\\" \\\\ \\n $y"')).toBe('"\\${x} \\"q\\" \\\\ \\n $y"\n');
    expect(jsonToNix('[1e21, 1e-7, 1.5]')).toBe('[ 1.0e+21 1.0e-7 1.5 ]\n');
    expect(() => jsonToNix('"\\u0000"')).toThrow('U+0000');
  });
  it('makes code that the explainer accepts', () => {
    const r = jsonToNix('{"${a}":"${b}","list":[{"id":1},{"id":-2.5}],"with":"\'\'"}');
    expect(problems(r)).toBe('');
    expect(detect(r)[0].env).toBe('nix');
  });
});
