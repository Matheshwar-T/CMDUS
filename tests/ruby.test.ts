import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToRuby } from '../src/toolbox/ruby';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).find(n => n.raw === raw)?.explanation;

describe('Ruby commands', () => {
  it.each([
    'ruby app.rb --name x -v', 'ruby -W0 -Ilib -rjson app.rb', 'ruby -W:no-deprecated a.rb', 'ruby -lane "print 1" a.txt', 'ruby -0777 -ne "p 1" a.txt', 'ruby -pi.bak -e "x" a.txt', 'ruby -pi -e "x" a.txt', 'ruby --yjit --enable=frozen-string-literal a.rb', 'irb --simple-prompt -f', 'irb -rjson',
    'gem install rails -v 8.0.0 -N', 'gem i rails --user-install', 'gem uninstall -aIx rails', 'gem update --system', 'gem push a.gem --otp 123456', 'gem yank a -v 1.0', 'gem owner a --add b@c.d', 'gem sources --add https://a.b', 'gem build a.gemspec -o a.gem', 'gem exec rails new x',
    'bundle', 'bundle install --jobs 4', 'bundle exec rake test', 'bundle exec rails db:migrate', 'bundler exec rspec -f d', 'bundle add a --git https://a.b/c --branch x', 'bundle config set --global path vendor', 'bundle lock --update', 'bundle gem a --test=rspec --ci=github --mit', 'bundle clean --force',
    'rake -T db', 'rake db:migrate VERSION=1', 'rake -j 4 -m', 'rake -f a.rake -t', 'rails new a -T -d postgresql --skip-kamal', 'rails g scaffold Post title:string -p', 'bin/rails s -p 80 -e production', './bin/rails db:migrate', 'rails runner "puts 1"', 'rails c -s', 'rails my:task', 'rails credentials:edit --environment production',
    'rspec spec/a_spec.rb:3 --tag ~slow --fail-fast=3', 'rspec -p 5 --order rand:1', 'rspec --profile --bisect', 'rubocop -A --only Lint/A,Style/B app lib', 'rubocop --show-cops Style/A', 'rubocop -L', 'rbenv install -s 3.4.1', 'rbenv local --unset', 'rbenv exec bundle install', 'rbenv init - bash', 'erb -T - a.erb x=1',
  ])('explains %s', s => {
    for (const env of s.startsWith('rbenv') ? ['bash'] as const : ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it('gives options after the script to the program', () => {
    expect(text('ruby app.rb -v', '-v')).toContain('program');
    expect(text('ruby -v', '-v')).toContain('version');
  });
  it('does not read the next option as the ending of -i', () => {
    expect(text("ruby -pi -e 'x' a.txt", '-e')).toContain('Run this Ruby code');
    expect(text("ruby -i -pe 'x' a.txt", '-pe')).toContain('Combined');
    expect(explain("ruby -pi -e 'x' a.txt", 'bash').risks).toContain('file-modification');
  });
  it('knows meanings and risks', () => {
    expect(text('rspec a_spec.rb:42', 'a_spec.rb:42')).toContain('line 83');
    expect(text('rake spec', 'spec')).toContain('RSpec');
    expect(text('bundle install --deployment', '--deployment')).toContain('Removed in Bundler 4');
    expect(text('bundle config unset path', 'unset')).toContain('Removes');
    for (const s of ['bin/rails db:drop', 'rake db:reset', 'rails db:rollback', 'gem cleanup', 'rbenv uninstall 3.2.0', 'rails log:clear']) expect(explain(s, 'bash').risks, s).toContain('data-loss');
    expect(explain('rails routes', 'bash').risks).toEqual(['read-only']);
    expect(explain('rubocop -a', 'bash').risks).toContain('file-modification');
    expect(explain('bin/deploy', 'bash').nodes[0].confidence).toBe('unknown');
    expect(flat(explain('bundle install --no-such-option', 'bash').nodes).some(n => n.confidence === 'unknown')).toBe(true);
  });
});

describe('JSON to Ruby', () => {
  it('writes classes', () => {
    expect(jsonToRuby('{"id":1,"firstName":"A","class":null,"home":{"zip":"1"},"tags":[{"n":1.5},{}]}', 'User')).toBe(`require "json"

User = Data.define(
  :id,         # Integer
  :first_name, # String
  :class_,     # anything
  :home,       # Home
  :tags        # Array of Tag
) do
  def self.from_h(data)
    new(
      id: data["id"],
      first_name: data["firstName"],
      class_: data["class"],
      home: Home.from_h(data["home"]),
      tags: data["tags"].map { |x| Tag.from_h(x) }
    )
  end

  def as_json(*)
    {
      "id" => id,
      "firstName" => first_name,
      "class" => class_,
      "home" => home.as_json,
      "tags" => tags.map { |x| x.as_json }
    }
  end

  def to_json(*args) = as_json.to_json(*args)
end

Home = Data.define(
  :zip # String
) do
  def self.from_h(data)
    new(
      zip: data["zip"]
    )
  end

  def as_json(*)
    {
      "zip" => zip
    }
  end

  def to_json(*args) = as_json.to_json(*args)
end

Tag = Data.define(
  :n # Float, can be nil
) do
  def self.from_h(data)
    new(
      n: data["n"]
    )
  end

  def as_json(*)
    {
      "n" => n
    }
  end

  def to_json(*args) = as_json.to_json(*args)
end
`);
  });
  it('keeps odd keys safe', () => {
    const r = jsonToRuby('{"#{exit}":1,"a-b":1,"a_b":2,"1x":3,"":4,"q\\"":5,"file":{},"o":[{"p":{"z":1}},{"p":null}]}', 'Root');
    expect(r).toContain('data["\\#{exit}"]');
    expect(r).toContain('a_b2:');
    expect(r).toContain('n1x:');
    expect(r).toContain('FileModel = Data.define do');
    expect(r).toContain('&.then { |x| P.from_h(x) }');
    expect(() => jsonToRuby('3')).toThrow();
  });
});
