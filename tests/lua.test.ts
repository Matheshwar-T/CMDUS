import { describe, expect, it } from 'vitest';
import sheets from '../data/cheatsheets.json';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import { looksLikeLua } from '../src/engine/lua';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { jsonToLua } from '../src/toolbox/lua';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string, env: Environment = 'lua') => flat(explain(s, env).nodes).filter(n => n.raw === raw).map(n => n.explanation).join('\n');
const problems = (s: string) => explain(s, 'lua').diagnostics.map(d => d.message).join('\n');

describe('Lua commands', () => {
  it.each([
    'lua script.lua one -v', 'lua -i -l socket script.lua', 'luac -p script.lua', 'luac -o out.luac a.lua', 'luajit -bl test.lua', 'luajit -O3 script.lua',
    'luarocks install --local luasocket 3.1.0-1', 'luarocks list', 'luarocks make', 'busted --coverage', 'luacheck src --std luajit+busted', 'stylua --check src', 'selene src', 'lua-language-server --check .', 'love .',
  ])('explains every part of %s', s => {
    const r = explain(s, 'bash');
    expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw)).toEqual([]);
    for (const n of flat(r.nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });
  it('explains the code after -e', () => {
    const s = `lua -e 'print(("x"):rep(3))' file.lua`, all = flat(explain(s, 'bash').nodes);
    expect(all.find(n => n.raw === ':rep')!.explanation).toContain('Repeats a text');
    for (const n of all) expect(n.raw).toBe(s.slice(n.start, n.end));
    expect(explain(`lua -e 'if x then'`, 'bash').diagnostics.map(d => d.message).join()).toContain('needs `end`');
  });
  it('does not treat text that the shell changes as Lua code', () => {
    expect(flat(explain('lua -e "print(\\"a\\")"', 'bash').nodes).some(n => n.raw === 'print')).toBe(false);
  });
});

describe('Lua language', () => {
  it('explains names of the library, also through a local name', () => {
    expect(text('local fmt = string.format\nprint(fmt("%5.2f", 1))', 'fmt')).toContain('string.format');
    expect(text('string.format("%5.2f", 1)', '%5.2f')).toBe('Number with decimals, at least 5 characters wide, with 2 decimals.');
    expect(text('local f = io.open("a")\nf:close()', 'f:close()')).toContain('Closes');
    expect(text('local json = require("cjson")', 'local json = require("cjson")')).toContain('JSON');
  });
  it('explains patterns', () => {
    const s = 's:match("^(%w+)%s*=(.-)$")';
    expect(text(s, '%w+')).toBe('One letter or digit, once or more.');
    expect(text(s, '.-')).toContain('as few as possible');
    expect(text(s, '$')).toBe('End of the text.');
  });
  it('explains objects, games, editor settings, tests and rockspecs', () => {
    expect(text('function A:add(n) self.n = n end', 'function A:add(n) self.n = n end')).toContain('adds the argument `self`');
    expect(text('function love.update(dt) end', 'function love.update(dt) end')).toContain('before every picture');
    expect(text('vim.opt.number = true', 'vim.opt.number = true')).toContain(":help 'number'");
    expect(text('it("x", function() assert.are.equal(1, 1) end)', 'assert.are.equal(1, 1)')).toContain('Test of busted');
    const rock = 'package = "a"\nversion = "1-1"\nsource = { url = "git://a" }';
    expect(explain(rock).env).toBe('lua');
    expect(text(rock, 'url = "git://a"')).toContain('Address of the source code');
  });
  it('does not claim to know names it does not know', () => {
    const n = flat(explain('foo.bar(1)', 'lua').nodes);
    expect(n.filter(x => x.raw.startsWith('foo')).every(x => x.confidence === 'structural')).toBe(true);
    expect(text('local string = {}\nstring.format(1)', 'string.format(1)')).not.toContain('Fills');
  });
  it('keeps comments, long texts and source ranges', () => {
    const s = '#!/usr/bin/env lua\n--[==[ a ]] b ]==]\nlocal t = [[\nx]] -- end\nfunction f()\n  -- inside\n  return 1\nend';
    const r = explain(s);
    expect(r.env).toBe('lua');
    expect(r.diagnostics).toEqual([]);
    for (const n of flat(r.nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
    expect(flat(r.nodes).filter(n => n.kind === 'comment').length).toBe(4);
  });
  it.each([
    ['if a != b then end', 'Lua writes `~=`'], ['if a && b then end', '`and`'], ['x += 1', 'x = x + …'], ['x++', 'x = x + 1'], ['if a = 1 then end', '`==`'],
    ['if a print(1) end', '`then`'], ['while a do', 'needs `end`'], ['if a then x() else if b then y() end', '`elseif`'], ['f() end', 'too many'], ['// note', '`--`'],
    ['while a do continue end', '`goto continue`'], ['print("a" + b)', '`..`'], ['if not a == b then end', '`~=`'], ['break', 'inside a loop'], ['return 1\nf()', '`return`'],
    ['goto x', '`::x::`'], ['function f() return ... end', '`...`'], ['x = "abc', 'never closed'], ['x = "\\d"', '`%d`'], ['x + 1', 'not a statement'],
    ['local a <const> = 1\na = 2', 'cannot be changed'], ['for i = 1, 5, 0 do end', 'step of 0'], ['for i = 5, 1 do end', '`-1`'], ['for i = 0, #t do end', 'start at 1'], ['for k, v in {} do end', 'pairs'],
    ['a:b', 'arguments must follow'], ['t = { a: 1 }', 'not a colon'], ['t = { a = 1 b = 2 }', 'comma'], ['t = { a = 1, a = 2 }', 'twice'], ['string.format("%d %d", 1)', '2 places'],
    ['if a == "x" or "y" then end', 'always true'], ['if t == {} then end', 'never equal'], ['function f(a = 1) end', 'default values'], ['os.execute("rm " .. x)', 'any command'], ['local a: number = 1', 'no types'],
  ])('finds the mistake in %s', (s, part) => expect(problems(s)).toContain(part));
  it.each([
    'a, b = b, a', 'print(#t, -x ^ 2, not a, ~b)', 'f"x"; f{1}; f[[x]]', 'local x <close> = f()', 'goto a\n::a::', 'x = 0x1p4 + 1e3 + .5 + 3. + 10LL', 't[#t + 1] = a.b["c"]:d(1).e',
    'return function(...) return select("#", ...) end', '("x"):rep(2)', 'global x = 1', 'global <const> *', 'x = "\\z  a\\x41\\u{48}\\065"', 'for a, b in next, t do end', 'x = a and b or c', 'x = "10" + 1', 'if x == (a == b) then end',
    'repeat local a = f() until a', 'if not a == true then end', 'local x = { f = function() end, [1] = 2; 3 }',
  ])('accepts %s', s => expect(problems(s)).toBe(''));
  it('stays fast and does not fail on hostile input', () => {
    for (const x of ['(', '{', 'a(', 'function() ', 'if a then else if ', 'not ', '2^', '[=', '--\n', '::a::', 'a.', '- ', ' \n', 'a..', '"\\']) {
      const s = x.repeat(Math.floor(19000 / x.length)), t = performance.now();
      explain(s, 'lua'); looksLikeLua(s); looksLikeLua(`return {${s}`);
      expect(performance.now() - t).toBeLessThan(3000);
    }
  });
});

describe('Detection of Lua', () => {
  it.each(['local x = 1', 'local function f() end', 'function f()\n  return 1\nend', 'for i = 1, 3 do print(i) end', 'for k, v in pairs(t) do end', 'if a then b() end', 'repeat f() until x', 'return { a = 1 }', 'vim.opt.number = true', '-- note\nlocal M = {}\nreturn M', '#!/usr/bin/lua\nprint(1)', 'require("x").setup({})'])('detects %s', s => expect(detect(s)[0].env).toBe('lua'));
  it.each(['local x=1', 'for f in *.txt; do echo $f; done', 'if [ -f a ]; then echo; fi', 'function f() { return 1 }', 'return { a: 1 }', 'for x in range(3):', '-- a\nSELECT 1', 'lua script.lua', 'while true; do ls; done', 'name = "x"'])('does not take %s for Lua', s => expect(looksLikeLua(s)).toBe(false));
  it('detects its own cheat sheet and no other', () => {
    for (const sheet of sheets) for (const s of sheet.sections) for (const b of s.blocks as { type: string; code?: string }[]) {
      if (b.type !== 'code') continue;
      const mine = ((s as { env?: string }).env ?? (sheet as { env?: string }).env) === 'lua';
      if (!mine) expect(looksLikeLua(b.code!), b.code).toBe(false);
      else expect(explain(b.code!, 'lua').diagnostics, b.code).toEqual([]);
    }
  });
});

describe('JSON to Lua', () => {
  it('writes the same data', () => {
    expect(jsonToLua('{"name":"Ann","end":1,"first name":null,"tags":["a","b"],"o":{},"n":-1.5}')).toBe('return {\n  name = "Ann",\n  ["end"] = 1,\n  ["first name"] = nil,\n  tags = { "a", "b" },\n  o = {},\n  n = -1.5,\n}\n');
  });
  it('escapes texts', () => {
    expect(jsonToLua('"a\\n\\"\\\\\\u00001"')).toBe('return "a\\n\\"\\\\\\0001"\n');
    expect(explain(jsonToLua('{"a]] b":"\\u0001x\\ty","big":1e30}')).diagnostics).toEqual([]);
  });
  it('rejects invalid JSON', () => expect(() => jsonToLua('{a:1}')).toThrow());
});
