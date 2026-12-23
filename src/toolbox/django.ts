/** JSON → Django models. */
import { classes, fieldNames, words, type Obj, type T } from './jsonTypes';

const CLASSES = new Set('Model None True False Meta Exception'.split(' '));
/** Words of Python, and names that every model has already. */
const RESERVED = new Set(('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield '
  + 'pk objects check clean clean_fields delete full_clean save save_base refresh_from_db serializable_value validate_unique validate_constraints get_constraints date_error_message unique_error_message prepare_database_save from_db adelete asave arefresh_from_db get_deferred_fields models').split(' '));

function fieldName(key: string): string {
  const n = words(key).map(w => w.toLowerCase()).join('_') || 'field';
  return /^\d/.test(n) ? `n${n}` : RESERVED.has(n) ? `${n}_value` : n;
}

export function jsonToDjango(src: string, root = 'Item'): string {
  const { names, order } = classes(src, root, CLASSES);
  /** Items of a list belong to one parent, so they hold the reference: [child] → parent. */
  const parents = new Map<T, { model: string; field: string }>();
  let all = order.map(c => ({ c, fields: fieldNames(c, fieldName) }));
  const item = (t: T): Obj | undefined => (t.k === 'list' ? t.of && (t.of.k === 'object' ? t.of : undefined) : undefined);
  for (const { c, fields } of all) for (const x of fields) { const child = item(x.t); if (child) parents.set(child, { model: names.get(c)!, field: x.f }); }

  // Objects inside a JSONField need no model of their own.
  const used = new Set<T>(), visit = [all[0]];
  while (visit.length) {
    const m = visit.pop()!;
    used.add(m.c);
    for (const { f, t } of m.fields) { const to = t.k === 'object' ? (f === 'id' ? undefined : t) : item(t); if (to) visit.push(all.find(x => x.c === to)!); }
  }
  all = all.filter(x => used.has(x.c));

  const scalar = (t: T): string => {
    const empty = t.nullable ? 'null=True, blank=True' : '';
    const f = (kind: string, ...args: string[]) => `models.${kind}(${args.filter(Boolean).join(', ')})`;
    switch (t.k) {
      case 'int': return f('IntegerField', empty);
      case 'long': return f('BigIntegerField', empty);
      case 'double': return f('FloatField', empty);
      case 'bool': return f('BooleanField', empty);
      case 'list': return f('JSONField', 'default=list', 'blank=True');
      case 'string': {
        const kind = { datetime: 'DateTimeField', date: 'DateField', uuid: 'UUIDField' }[t.like as string];
        if (kind) return f(kind, empty);
        // Django keeps "no text" as an empty text, not as NULL.
        const blank = t.nullable ? 'blank=True' : '';
        if (t.like === 'email') return f('EmailField', blank);
        if (t.like === 'url') return f('URLField', (t.max ?? 0) > 200 ? 'max_length=2000' : '', blank);
        return (t.max ?? 0) > 255 ? f('TextField', blank) : f('CharField', 'max_length=255', blank);
      }
      default: return f('JSONField', 'null=True', 'blank=True');
    }
  };

  return 'from django.db import models\n\n\n' + all.map(({ c, fields }) => {
    const model = names.get(c)!, lines: string[] = [], parent = parents.get(c);
    const links = new Set(fields.filter(x => x.t.k === 'object').map(x => x.f));
    const taken = new Set(fields.map(x => x.f));
    let up = '';
    if (parent) {
      up = fieldName(parent.model);
      // Django makes up_id itself, so only the name of the field must be free.
      while (taken.has(up)) up += '_parent';
      links.add(up);
      lines.push(`${up} = models.ForeignKey("${parent.model}", on_delete=models.CASCADE, related_name="${parent.field}")`);
    }
    for (const { key, f, t } of fields) {
      const from = key === f ? '' : `  # ${JSON.stringify(key)}`;
      if (item(t)) continue;
      if (f.endsWith('_id') && links.has(f.slice(0, -3))) { lines.push(`# ${f} comes with the field ${f.slice(0, -3)}.`); continue; }
      if (f === 'id') {
        // Django adds a whole number as id by itself.
        if (t.k === 'string') lines.push(t.like === 'uuid' ? `id = models.UUIDField(primary_key=True)${from}` : `id = models.CharField(primary_key=True, max_length=255)${from}`);
        else if (t.k !== 'int' && t.k !== 'long') lines.push(`id_value = ${t.k === 'object' ? 'models.JSONField(null=True, blank=True)' : scalar(t)}  # ${JSON.stringify(key)}`);
        continue;
      }
      if (t.k === 'object') {
        const target = all.find(x => x.c === t)!;
        // Without "+", Django would add a name to the other model that it has already.
        const clash = target.fields.some(x => x.f === model.toLowerCase() || x.f === `${model.toLowerCase()}_set`);
        lines.push(`${f} = models.ForeignKey("${names.get(t)!}", on_delete=models.${t.nullable ? 'SET_NULL, null=True, blank=True' : 'CASCADE'}${clash ? ', related_name="+"' : ''})${from}`);
      } else lines.push(`${f} = ${scalar(t)}${from}`);
    }
    const title = ['name', 'title', 'username', 'label', 'email'].find(n => fields.some(x => x.f === n && x.t.k === 'string'));
    if (title) lines.push('', 'def __str__(self):', `    return self.${title}`);
    return `class ${model}(models.Model):\n${(lines.some(l => l && !l.startsWith('#')) ? lines : [...lines, 'pass']).map(l => (l ? `    ${l}` : '')).join('\n')}`;
  }).join('\n\n\n') + '\n';
}
