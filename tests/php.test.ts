import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToPhp, jsonToPhpCode, phpToJson } from '../src/toolbox/php';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const unknown = (s: string) => flat(explain(s, 'bash').nodes).filter(n => n.confidence === 'unknown').map(n => n.raw);

describe('PHP commands', () => {
  it.each([
    'php -d display_errors=1 -S 127.0.0.1:8000 -t public router.php', 'php -r "echo 1;"', 'php --rf strlen', 'composer require --dev "phpunit/phpunit:^12" -W', 'composer global require laravel/pint',
    'composer update -W --dry-run --no-scripts', 'composer config repositories.x vcs https://example.com/x', 'composer repo add x vcs https://example.com/x', 'composer run test -- --filter x', 'composer test',
    './vendor/bin/phpunit -c phpunit.xml --filter Foo --colors=always', 'phpstan analyse -c phpstan.neon --memory-limit=1G src tests', 'phpcs --config-set default_standard PSR12', 'phpcs -s -p --report=summary src',
    'php-cs-fixer fix --rules=@PSR12 --dry-run --diff src', 'pint --dirty', 'php artisan make:model Post -mcr', 'php artisan app:custom --x=1 y', 'sudo -u www-data php artisan queue:work redis --tries=3',
  ])('explains %s', s => { expect(unknown(s)).toEqual(s.includes('app:custom') ? ['--x=1'] : []); });
  it('reads the tool behind php', () => {
    for (const s of ['php vendor/bin/phpunit --testdox', 'php composer.phar install --no-dev', 'php -d memory_limit=-1 /usr/app/vendor/bin/phpstan analyse']) {
      expect(unknown(s), s).toEqual([]);
      expect(explain(s, 'bash').commands, s).toHaveLength(2);
    }
  });
  it('gives options after a script to the script', () => {
    for (const s of ['php job.php -v', 'python app.py -v', 'node app.js -p']) expect(explain(s, 'bash').nodes.at(-1)!.explanation, s).toContain('Passed to the script');
    expect(explain('php -v', 'bash').nodes.at(-1)!.explanation).toContain('version');
  });
  it('marks data loss', () => {
    expect(explain('php artisan migrate:fresh --seed', 'bash').risks).toContain('data-loss');
    expect(explain('php artisan migrate', 'bash').risks).not.toContain('data-loss');
    expect(explain('composer show', 'bash').risks).toEqual(['read-only']);
  });
  it('does not treat other paths as known tools', () => { expect(explain('./phpunit', 'bash').nodes[0].role).toBe('Local program'); });
});

describe('PHP serialize', () => {
  const j = (s: string) => JSON.parse(phpToJson(s));
  it('reads every type', () => {
    expect(j('a:7:{i:0;N;i:1;b:1;i:2;i:-5;i:3;d:0.5;i:4;s:2:"é";i:5;d:INF;i:6;i:9223372036854775807;}')).toEqual([null, true, -5, 0.5, 'é', 'INF', '9223372036854775807']);
    expect(j('a:2:{i:1;s:3:"a"b";s:1:"k";a:0:{}}')).toEqual({ 1: 'a"b', k: [] });
    expect(j('O:4:"User":2:{s:1:"a";i:1;s:7:"\0User\0b";i:2;}')).toEqual({ __class: 'User', a: 1, b: 2 });
    expect(j('E:11:"Suit:Hearts";')).toEqual({ __enum: 'Suit:Hearts' });
    expect(phpToJson('a:1:{s:9:"__proto__";i:1;}', 0)).toBe('{"__proto__":1}');
  });
  it('writes and reads back', () => {
    const v = { name: 'Zoë', list: [1, 2.5, false, null], 5: { x: '' }, big: 1e25 };
    expect(j(jsonToPhp(JSON.stringify(v)))).toEqual(v);
    expect(jsonToPhp('{"5":"é"}')).toBe('a:1:{i:5;s:2:"é";}');
    expect(jsonToPhpCode('{"a":["it\'s",1],"b":{}}')).toBe("[\n    'a' => [\n        'it\\'s',\n        1,\n    ],\n    'b' => [],\n]");
  });
  it('reports errors', () => {
    for (const s of ['', 's:9:"abc";', 'a:1:{i:0;}', 'x:1;', 'i:1;i:2;', 'b:2;', 'a:999999999:{', 'i:', 'a:1:{a:0:{}i:1;}', 's:-1:"";']) expect(() => phpToJson(s), s).toThrow();
    expect(() => phpToJson('a:1:{i:0;'.repeat(9000))).toThrow('nested');
    expect(() => jsonToPhp('['.repeat(5000) + ']'.repeat(5000))).toThrow();
  });
});
