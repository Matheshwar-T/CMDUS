import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToFlask } from '../src/toolbox/flask';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string, env: 'bash' | 'powershell' = 'bash') => flat(explain(s, env).nodes).filter(n => n.raw === raw).map(n => n.explanation).join('\n');
const risks = (s: string) => JSON.stringify(explain(s, 'bash').risks);

describe('Flask commands', () => {
  it.each([
    'flask run', 'flask --app hello run --debug', 'flask -A shop:create_app run -h 0.0.0.0 -p 8080 --no-reload', "flask --app 'shop:create_app(\"test\")' run", 'flask run --cert=cert.pem --key=key.pem', 'flask -e .env.dev run --extra-files a.txt:b.txt',
    'flask routes --sort rule --all-methods', 'flask shell', 'flask --version', 'python -m flask --app hello run', 'FLASK_APP=hello flask run',
    'flask db init --multidb', 'flask db migrate -m "add posts"', 'flask db upgrade', 'flask db upgrade --sql ae1027a6acf', 'flask db downgrade base', 'flask db stamp head --purge', 'flask db history -r a1:b2 -v', 'flask db merge -m join heads', 'flask db -d other current', 'flask db list-templates',
    'gunicorn -w 4 -b 0.0.0.0:8000 wsgi:app', "gunicorn 'shop:create_app()' --reload --log-level debug", 'gunicorn -k uvicorn.workers.UvicornWorker app:app', 'gunicorn --proxy-protocol auto --access-logfile - app:app', 'gunicorn -Db unix:/run/a.sock app:app', 'python -m gunicorn app:app',
    'waitress-serve --port=8080 --call shop:create_app', 'waitress-serve --listen=*:8080 --no-ipv6 wsgi:app', 'python -m waitress --host 127.0.0.1 wsgi:app',
  ])('explains every part of %s', s => {
    const r = explain(s, 'bash');
    expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw)).toEqual([]);
    for (const n of flat(r.nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });
  it('knows what the options mean', () => {
    expect(text('flask run -h 0.0.0.0', '-h')).toContain('Address to listen on');
    expect(text('python -m flask run --debug', '--debug')).toContain('Never use it on a public site');
    expect(text('gunicorn -w 4 app:app', '-w')).toContain('processes');
    expect(text('waitress-serve --call shop:create_app', '--call', 'powershell')).toContain('function');
  });
  it('explains own commands of an app without inventing a meaning', () => {
    expect(text('flask import-users users.csv', 'import-users')).toMatch(/app or an extension/);
  });
  it('marks steps that can delete data', () => {
    expect(risks('flask db downgrade')).toContain('data-loss');
    expect(risks('flask db upgrade')).not.toContain('data-loss');
  });
});

describe('JSON to Flask models', () => {
  it('writes types and relations', () => {
    const r = jsonToFlask('{"id":1,"title":"Hi","created":"2026-01-02T10:00:00Z","big":9999999999,"tags":["a"],"note":null,"author":{"id":"8b1f0f4e-1111-4222-8333-444455556666"},"comments":[{"text":"x"}]}', 'Post');
    for (const x of ['id: Mapped[int] = mapped_column(primary_key=True)', 'title: Mapped[str] = mapped_column(String(255))', 'mapped_column(DateTime(timezone=True))', 'big: Mapped[int] = mapped_column(BigInteger)', 'mapped_column(JSON, default=list)',
      'author_id: Mapped[UUID] = mapped_column(ForeignKey("author.id"))', 'comments: Mapped[list["Comment"]] = relationship(back_populates="post", cascade="all, delete-orphan")', 'post_id: Mapped[int] = mapped_column(ForeignKey("post.id"))', 'post: Mapped["Post"] = relationship(back_populates="comments")',
      'from sqlalchemy import BigInteger, DateTime, ForeignKey, JSON, String\n', 'from uuid import UUID']) expect(r).toContain(x);
  });
  it('allows empty values, and imports only what it needs', () => {
    const r = jsonToFlask('[{"a":{"q":1},"n":1},{"a":null,"n":null}]');
    expect(r).toContain('a_id: Mapped[Optional[int]] = mapped_column(ForeignKey("a.id"))');
    expect(r).toContain('a: Mapped[Optional["A"]] = relationship()');
    expect(r).toContain('n: Mapped[Optional[int]] = mapped_column()');
    expect(jsonToFlask('{"n":1}')).toMatch(/^from flask_sqlalchemy import SQLAlchemy\nfrom sqlalchemy\.orm import DeclarativeBase, Mapped, mapped_column\n/);
  });
  it('avoids names that Python or SQLAlchemy keep', () => {
    const r = jsonToFlask('{"class":1,"metadata":1,"db":1,"1x":1,"id":1.5,"comments":[{"item":"y"}],"a_b":{"x":1},"ab":{"x":1}}');
    for (const x of ['class_value:', 'metadata_value:', 'db_value:', 'n1x:', 'id_value: Mapped[float]', 'item_parent: Mapped["Item"]', '__tablename__ = "ab"', '__tablename__ = "ab_2"', 'ForeignKey("ab_2.id")']) expect(r).toContain(x);
  });
  it('keeps hostile input in comments, and stays fast', () => {
    expect(jsonToFlask('{"x\\nimport os":1}')).toContain('# "x\\nimport os"');
    const t = performance.now();
    jsonToFlask(JSON.stringify(Object.fromEntries(Array.from({ length: 4000 }, (_, i) => [`k${i}`, { a: [{ b: i }] }]))));
    expect(performance.now() - t).toBeLessThan(3000);
    expect(() => jsonToFlask('3')).toThrow();
  });
});
