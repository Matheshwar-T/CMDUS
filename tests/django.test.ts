import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToDjango } from '../src/toolbox/django';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string) => flat(explain(s, 'bash').nodes).filter(n => n.raw === raw).map(n => n.explanation).join('\n');

describe('Django commands', () => {
  it.each([
    'django-admin startproject mysite .', 'django-admin --version', 'django-admin startapp blog --template a.zip', 'python manage.py runserver 0.0.0.0:8000 --noreload', 'python3 manage.py migrate blog zero --database=other', './manage.py makemigrations blog -n add_slug --dry-run', 'manage.py check --deploy --fail-level WARNING',
    'python -m django startproject x', 'python -m django --version', 'python -Wa manage.py test', 'python backend/manage.py test blog.tests.A.test_b --parallel 4 --keepdb', 'python manage.py test --parallel --failfast', 'python manage.py test --shuffle -k a -k b', 'python manage.py test -v 2',
    'python manage.py shell -c "print(1)"', 'python manage.py dumpdata -a --indent 2 -e auth blog.Post -o a.json', 'python manage.py loaddata a b --app blog', 'python manage.py loaddata --format json -', 'python manage.py dbshell -- -c "select 1"', 'python manage.py createsuperuser --noinput --username a --email a@b.c',
    'python manage.py collectstatic -c --no-input -i "*.scss"', 'python manage.py makemessages -l de -l fr --add-location file', 'python manage.py squashmigrations blog 0001 0004', 'python manage.py sqlmigrate blog 0002 --backwards --settings=a.b', 'python manage.py my_command', 'uv run manage.py migrate', 'uv run python manage.py migrate', 'poetry run python manage.py migrate', 'python manage.py',
  ])('explains %s', s => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it('explains the command of manage.py, not only the file', () => {
    expect(text('python manage.py migrate', 'migrate')).toContain('Applies the migrations');
    expect(flat(explain('py manage.py migrate --plan', 'cmd').nodes).find(n => n.raw === '--plan')!.explanation).toContain('Only show');
    expect(text('python -m django migrate', 'migrate')).toContain('Applies the migrations');
    expect(text('python manage.py my_command', 'my_command')).toContain('not part of Django');
    expect(text('python app.py migrate', 'migrate')).not.toContain('Applies');
    expect(flat(explain('python manage.py migrate --nope', 'bash').nodes).some(n => n.confidence === 'unknown')).toBe(true);
  });
  it('knows the risks', () => {
    expect(explain('python manage.py migrate blog zero', 'bash').risks).toContain('data-loss');
    expect(explain('python manage.py migrate blog 0003', 'bash').risks).not.toContain('data-loss');
    for (const s of ['flush', 'collectstatic --clear', 'remove_stale_contenttypes']) expect(explain(`python manage.py ${s}`, 'bash').risks, s).toContain('data-loss');
    expect(explain('python manage.py showmigrations', 'bash').risks).not.toContain('system-modification');
    expect(explain('python manage.py dumpdata', 'bash').risks).toContain('privacy');
  });
  it('explains it inside docker compose', () => {
    expect(text('docker compose exec web python manage.py migrate', 'migrate')).toContain('Applies the migrations');
  });
});

describe('JSON to Django models', () => {
  it('writes models', () => {
    expect(jsonToDjango('{"id":7,"firstName":"Ann","email":"a@b.co","born":"1990-01-31","seen":"2026-01-02T10:00:00Z","site":"https://a.b/c","score":4.5,"big":9000000000,"active":true,"tags":["a"],"note":null,"address":{"city":"Oslo","zip":null},"posts":[{"id":1,"title":"x","user_id":7},{"id":2,"user_id":7}]}', 'User')).toBe(`from django.db import models


class User(models.Model):
    first_name = models.CharField(max_length=255)  # "firstName"
    email = models.EmailField()
    born = models.DateField()
    seen = models.DateTimeField()
    site = models.URLField()
    score = models.FloatField()
    big = models.BigIntegerField()
    active = models.BooleanField()
    tags = models.JSONField(default=list, blank=True)
    note = models.JSONField(null=True, blank=True)
    address = models.ForeignKey("Address", on_delete=models.CASCADE)

    def __str__(self):
        return self.email


class Address(models.Model):
    city = models.CharField(max_length=255)
    zip = models.JSONField(null=True, blank=True)


class Post(models.Model):
    user = models.ForeignKey("User", on_delete=models.CASCADE, related_name="posts")
    title = models.CharField(max_length=255, blank=True)
    # user_id comes with the field user.

    def __str__(self):
        return self.title
`);
  });
  it('avoids names that Django refuses', () => {
    const r = jsonToDjango('{"class":1,"pk":2,"check":true,"a__b":1,"a_":2,"1x":3,"id":"c1b7a1e0-1111-4222-8333-944455556666","owner":{"item":1,"owner_id":2},"owner_id":5,"empty":{}}', 'Item');
    expect(jsonToDjango('{"m":[[{"q":1}]]}', 'Item')).not.toContain('class M(');
    for (const x of ['class_value =', 'pk_value =', 'check_value =', 'a_b =', 'a =', 'n1x =', 'id = models.UUIDField(primary_key=True)', 'related_name="+"', '# owner_id comes with', 'class Empty(models.Model):\n    pass']) expect(r).toContain(x);
    expect(r).not.toMatch(/^ {4}\w*(__\w*|_) =/m);
  });
  it('takes text types only when all examples agree', () => {
    const r = jsonToDjango(`[{"a":"2026-01-02","b":"x","c":"a@b.co"},{"a":"soon","b":"${'y'.repeat(300)}","c":null}]`, 'Item');
    expect(r).toContain('a = models.CharField(max_length=255)');
    expect(r).toContain('b = models.TextField()');
    expect(r).toContain('c = models.EmailField(blank=True)');
  });
  it('stays fast and safe with hostile input', () => {
    const t = performance.now();
    jsonToDjango(JSON.stringify({ a: 'a@' + 'b.'.repeat(40000), b: 'http://' + '/'.repeat(50000), ['x\n"""\nimport os']: 1 }), 'Item');
    expect(performance.now() - t).toBeLessThan(2000);
    expect(jsonToDjango('{"x\\nimport os":1}', 'Item')).toContain('# "x\\nimport os"');
    expect(() => jsonToDjango('3')).toThrow();
  });
});
