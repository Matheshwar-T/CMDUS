/** JSON → models for Flask-SQLAlchemy 3.1 (SQLAlchemy 2). */
import { classes, fieldNames, words, type Obj, type T } from './jsonTypes';

const CLASSES = new Set('None True False Any Optional Base Mapped String Text Uuid JSON Json Date DateTime Datetime Float BigInteger DeclarativeBase ForeignKey SQLAlchemy'.split(' '));
/** Words of Python, names that the generated code uses, and names that SQLAlchemy keeps for itself. */
const RESERVED = new Set(('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield '
  + 'db dt int str float bool list relationship metadata registry query').split(' '));

const snake = (s: string) => words(s).map(w => w.toLowerCase()).join('_');
function fieldName(key: string): string {
  const n = snake(key) || 'field';
  return /^\d/.test(n) ? `n${n}` : RESERVED.has(n) ? `${n}_value` : n;
}
const item = (t: T): Obj | undefined => (t.k === 'list' && t.of?.k === 'object' ? t.of : undefined);

/** Python type and column type of a value without its own model. */
function column(t: T): { py: string; type: string; args?: string } {
  switch (t.k) {
    case 'int': return { py: 'int', type: '' };
    case 'long': return { py: 'int', type: 'BigInteger' };
    case 'double': return { py: 'float', type: '' };
    case 'bool': return { py: 'bool', type: '' };
    case 'list': return { py: 'list', type: 'JSON', args: 'default=list' };
    case 'string': {
      if (t.like === 'datetime') return { py: 'dt.datetime', type: 'DateTime(timezone=True)' };
      if (t.like === 'date') return { py: 'dt.date', type: '' };
      if (t.like === 'uuid') return { py: 'UUID', type: '' };
      const max = t.max ?? 0;
      return { py: 'str', type: max <= 255 ? 'String(255)' : t.like === 'url' && max <= 2000 ? 'String(2000)' : 'Text' };
    }
    default: return { py: 'Any', type: 'JSON', args: 'nullable=True' };
  }
}

export function jsonToFlask(src: string, root = 'Item'): string {
  const { names, order } = classes(src, root, CLASSES);
  const all = new Map(order.map(c => [c as T, fieldNames(c, fieldName)]));
  const idOf = (c: T) => all.get(c)!.find(x => x.f === 'id');
  /** The first model and all that it reaches. Objects deeper inside a JSON column need no model. */
  const used = new Set<T>([order[0]]);
  const parents = new Map<T, { of: T; field: string }>();
  for (const c of used) {
    for (const { f, t } of all.get(c)!) {
      const child = item(t);
      if (child) parents.set(child, { of: c, field: f });
      if (child) used.add(child);
      else if (t.k === 'object' && f !== 'id') used.add(t);
    }
  }
  const tables = new Map<T, string>();
  for (const c of used) {
    const base = snake(names.get(c)!);
    let n = base;
    for (let i = 2; [...tables.values()].includes(n); i++) n = `${base}_${i}`;
    tables.set(c, n);
  }
  /** Python type of the primary key, and its column type. A foreign key must have the same. */
  const key = (c: T): { py: string; type: string } => {
    const t = idOf(c)?.t;
    return t && (t.k === 'string' ? !t.like || t.like === 'uuid' : t.k === 'long') ? column({ ...t, nullable: false }) : { py: 'int', type: '' };
  };
  const col = (f: string, py: string, args: string[], nullable = false) => `${f}: Mapped[${nullable ? `Optional[${py}]` : py}] = mapped_column(${args.filter(Boolean).join(', ')})`;
  const link = (f: string, to: T, nullable: boolean) => col(`${f}_id`, key(to).py, [key(to).type, `ForeignKey("${tables.get(to)!}.id")`], nullable);

  /** Name of the field in the child that points to its parent. */
  const backName = (child: T) => {
    const taken = new Set(all.get(child)!.map(x => x.f));
    let n = fieldName(names.get(parents.get(child)!.of)!);
    while (taken.has(n)) n += '_parent';
    return n;
  };

  const models = order.filter(c => used.has(c)).map(c => {
    const fields = all.get(c)!, model = names.get(c)!, parent = parents.get(c);
    const links = new Set(fields.filter(x => x.t.k === 'object').map(x => x.f));
    const up = parent ? backName(c) : '';
    if (parent) links.add(up);
    const lines = [`__tablename__ = "${tables.get(c)!}"`, '', col('id', key(c).py, [key(c).type, 'primary_key=True'])];
    if (parent) lines.push(link(up, parent.of, false), `${up}: Mapped["${names.get(parent.of)!}"] = relationship(back_populates="${parent.field}")`);
    for (const { key: name, f, t } of fields) {
      const from = name === f ? '' : `  # ${JSON.stringify(name)}`;
      const child = item(t);
      if (f.endsWith('_id') && links.has(f.slice(0, -3))) lines.push(`# ${f} comes with the field ${f.slice(0, -3)}.`);
      else if (f === 'id') {
        // Only whole numbers and texts are useful as a primary key. Other values get a column of their own.
        if (t.k === 'int' || t.k === 'long' || (t.k === 'string' && key(c).py !== 'int')) continue;
        const { py, type, args } = column(t.k === 'object' ? { k: 'any', nullable: true } : t);
        lines.push(`${col('id_value', py, [type, args ?? ''], t.nullable && py !== 'Any')}  # "id"`);
      } else if (child) {
        lines.push(`${f}: Mapped[list["${names.get(child)!}"]] = relationship(back_populates="${backName(child)}", cascade="all, delete-orphan")${from}`);
      } else if (t.k === 'object') {
        lines.push(link(f, t, t.nullable), `${f}: Mapped[${t.nullable ? `Optional["${names.get(t)!}"]` : `"${names.get(t)!}"`}] = relationship()${from}`);
      } else {
        const { py, type, args } = column(t);
        lines.push(col(f, py, [type, args ?? ''], t.nullable && py !== 'Any') + from);
      }
    }
    return `class ${model}(db.Model):\n${lines.map(l => (l ? `    ${l}` : '')).join('\n')}`;
  });

  const body = models.join('\n\n\n');
  const uses = (list: string) => list.split(' ').filter(n => new RegExp(`\\b${n}\\b`).test(body)).join(', ');
  const from = (module: string, list: string) => (uses(list) ? `from ${module} import ${uses(list)}\n` : '');
  const std = (/\bdt\./.test(body) ? 'import datetime as dt\n' : '') + from('typing', 'Any Optional') + from('uuid', 'UUID');
  return `${std}${std ? '\n' : ''}from flask_sqlalchemy import SQLAlchemy\n${from('sqlalchemy', 'BigInteger DateTime ForeignKey JSON String Text')}from sqlalchemy.orm import DeclarativeBase, ${uses('Mapped mapped_column relationship')}\n\n\n`
    + `class Base(DeclarativeBase):\n    pass\n\n\ndb = SQLAlchemy(model_class=Base)\n\n\n${body}\n`;
}
