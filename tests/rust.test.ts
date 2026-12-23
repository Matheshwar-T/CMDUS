import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToRust } from '../src/toolbox/rust';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).find(n => n.raw === raw)?.explanation;

describe('cargo, rustc and rustup commands', () => {
  it.each([
    'cargo b -r', 'cargo +nightly build -Z timings', 'cargo run -- --name Ann -v', 'cargo run --bin app x --name Ann', 'cargo test login -- --nocapture --test-threads=1', 'cargo test --test api -p core', 'cargo clippy --all-targets -- -D warnings -W clippy::pedantic', 'cargo clippy --fix --allow-dirty',
    'cargo add serde@1 -F derive', 'cargo add --git https://github.com/a/b --branch main b', 'cargo tree -i syn -e features', 'cargo install --path . --locked', 'cargo publish --dry-run', 'cargo update -p serde --precise 1.0.200', 'cargo build -j4', 'cargo fmt --all --check', 'cargo -q check',
    'rustc -O -C opt-level=3 -C lto main.rs', 'rustc -Copt-level=3 -L native --edition=2024 main.rs', 'rustc +nightly -Zunpretty=expanded main.rs', 'rustup toolchain install nightly --profile minimal -c rust-src', 'rustup run nightly cargo build --release', 'rustup target add wasm32-unknown-unknown', 'rustup self uninstall', 'rustfmt --check --edition 2024 a.rs',
  ])('explains %s', s => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it('explains the toolchain before the command', () => {
    expect(text('cargo +nightly build', '+nightly')).toContain('Rust version for this command');
    expect(text('cargo +nightly build', 'build')).toContain('Compiles');
    expect(text('rustc +beta main.rs', 'main.rs')).toContain('source file');
  });
  it('keeps -O and -o apart in PowerShell', () => {
    expect(flat(explain('rustc -O main.rs', 'powershell').nodes).find(n => n.raw === '-O')?.explanation).toContain('Optimize');
  });
  it('knows meanings and risks', () => {
    expect(text('cargo run -- --release', '--release')).toContain('for the program');
    expect(text('cargo run --release', '--release')).toContain('optimizations');
    expect(text('cargo test -- --ignored', '--ignored')).toContain('#[ignore]');
    expect(text('rustup run nightly cargo build', 'cargo')).toContain('Rust projects');
    expect(text('rustup default nightly', 'nightly')).toContain('unstable');
    expect(explain('cargo tree', 'bash').risks).toEqual(['read-only']);
    expect(explain('rustup self uninstall', 'bash').risks).toContain('data-loss');
    expect(explain('cargo login abc', 'bash').risks).toContain('privacy');
    expect(flat(explain('cargo build --no-such-option', 'bash').nodes).some(n => n.confidence === 'unknown')).toBe(true);
  });
});

describe('JSON to Rust', () => {
  it('writes structs for serde', () => {
    expect(jsonToRust('{"id":1,"firstName":"A","type":"x","note":null,"home":{"zip":"1"}}', 'User')).toBe(`use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: i64,
    #[serde(rename = "firstName")]
    pub first_name: String,
    #[serde(rename = "type")]
    pub r#type: String,
    pub note: Option<serde_json::Value>,
    pub home: Home,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Home {
    pub zip: String,
}`.replace('    #[serde(rename = "type")]\n', ''));
  });
  it('merges items', () => {
    const r = jsonToRust('{"tags":[{"n":1},{"n":2.5,"x":"a"},null],"ids":[1,3000000000],"huge":1e30,"mix":[1,"a",null],"none":[],"grid":[[1],[2]],"on":[true,null]}');
    for (const s of ['tags: Vec<Option<Tag>>,', 'n: f64,', 'x: Option<String>,', 'ids: Vec<i64>,', 'huge: f64,', 'mix: Vec<serde_json::Value>,', 'none: Vec<serde_json::Value>,', 'grid: Vec<Vec<i64>>,', 'on: Vec<Option<bool>>,']) expect(r).toContain(s);
  });
  it('makes safe and unique names', () => {
    const r = jsonToRust('{"2fa":true,"a-b":1,"a_b":2,"self":{"a":1},"日本":1,"option":{"a":1},"q\\"\\u2028\\\\\\n":1}', 'my user');
    for (const s of ['struct MyUser', 'n2fa: bool', 'a_b: i64', 'a_b2: i64', 'self_value: SelfModel', 'rename = "日本"', 'field: i64', 'option: OptionModel', 'rename = "q\\"\\u{2028}\\\\\\u{a}"']) expect(r).toContain(s);
  });
  it('rejects other input', () => {
    for (const s of ['', '1', '[]', '[1]', '{']) expect(() => jsonToRust(s), s).toThrow();
  });
});
