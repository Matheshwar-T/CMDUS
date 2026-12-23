/** JSON → Ruby classes made with Data.define (Ruby 3.2 or later). */
import { classes, fieldNames, words, type T } from './jsonTypes';

const CORE = new Set('Array BasicObject Binding Class Comparable Complex Data Dir Encoding Enumerable Enumerator Exception Fiber File FileTest Float GC Hash IO Integer Kernel Marshal MatchData Math Method Module Monitor Mutex NilClass Numeric Object ObjectSpace Proc Process Queue Ractor Random Range Rational Refinement Regexp Ruby Set Signal String Struct Symbol Thread Time TrueClass FalseClass UnboundMethod Warning Date Gem Json'.split(' '));
/** Words of Ruby, and methods that every object needs. A field with such a name gets an underscore. */
const RESERVED = new Set(('alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield '
  + 'hash send method methods object_id freeze dup clone inspect with members to_h to_s to_json as_json tap extend display itself initialize raise lambda proc binding singleton_class instance_eval instance_exec deconstruct_keys').split(' '));

function fieldName(key: string): string {
  const n = words(key).map(w => w.toLowerCase()).join('_') || 'field';
  return /^\d/.test(n) ? `n${n}` : RESERVED.has(n) ? `${n}_` : n;
}
const str = (s: string) => JSON.stringify(s).replace(/#(?=[{$@])/g, '\\#');

export function jsonToRuby(src: string, root = 'Root'): string {
  const { names, order } = classes(src, root, CORE);

  const type = (t: T): string => {
    if (t.k === 'null' || t.k === 'any') return 'anything';
    const base = t.k === 'list' ? (t.of ? `Array of ${type(t.of).replace(', can be nil', ' or nil')}` : 'Array') : t.k === 'object' ? names.get(t)! : t.k === 'string' ? 'String' : t.k === 'bool' ? 'true or false' : t.k === 'double' ? 'Float' : 'Integer';
    return base + (t.nullable ? ', can be nil' : '');
  };
  const holds = (t: T): boolean => t.k === 'object' || (t.k === 'list' && !!t.of && holds(t.of));
  const read = (t: T, e: string): string => {
    if (!holds(t)) return e;
    if (t.k === 'list') return `${e}${t.nullable ? '&' : ''}.map { |x| ${read(t.of!, 'x')} }`;
    return t.nullable ? `${e}&.then { |x| ${names.get(t)!}.from_h(x) }` : `${names.get(t)!}.from_h(${e})`;
  };
  const write = (t: T, e: string): string => {
    if (!holds(t)) return e;
    const dot = t.nullable ? '&.' : '.';
    return t.k === 'list' ? `${e}${dot}map { |x| ${write(t.of!, 'x')} }` : `${e}${dot}as_json`;
  };

  return 'require "json"\n\n' + order.map(c => {
    const fields = fieldNames(c, fieldName), n = names.get(c)!;
    const left = fields.map((x, i) => `:${x.f}${i < fields.length - 1 ? ',' : ''}`), wide = Math.max(0, ...left.map(x => x.length));
    return [
      ...(fields.length ? [`${n} = Data.define(`, ...fields.map((x, i) => `  ${left[i].padEnd(wide)} # ${type(x.t)}`), ') do'] : [`${n} = Data.define do`]),
      ...(fields.length ? ['  def self.from_h(data)', '    new(', ...fields.map((x, i) => `      ${x.f}: ${read(x.t, `data[${str(x.key)}]`)}${i < fields.length - 1 ? ',' : ''}`), '    )', '  end'] : ['  def self.from_h(_data) = new']),
      '',
      ...(fields.length ? ['  def as_json(*)', '    {', ...fields.map((x, i) => `      ${str(x.key)} => ${write(x.t, x.f)}${i < fields.length - 1 ? ',' : ''}`), '    }', '  end'] : ['  def as_json(*) = {}']),
      '',
      '  def to_json(*args) = as_json.to_json(*args)',
      'end',
    ].join('\n');
  }).join('\n\n') + '\n';
}
