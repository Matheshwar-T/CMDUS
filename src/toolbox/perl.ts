/** JSON → Perl classes: plain packages that need no modules (Perl 5.36 or later). */
import { classes, fieldNames, words, type T } from './jsonTypes';

/** Packages of Perl itself, or of modules that such a program loads. */
const CORE = new Set('B O DB CORE UNIVERSAL Internals Regexp Version Encode Exporter Carp Config Safe Socket Storable Benchmark Env Fcntl English Symbol Opcode Errno Json Memoize Test Digest File Time List Scalar Hash Math Module Tie Thread Unicode Attribute Autoloader Fields Constant Overload Strict Warnings Utf8'.split(' '));
/** Methods that every object has, or that these classes write. A field with such a name gets an underscore. */
const RESERVED = new Set(['new', 'from_hash', 'can', 'isa', 'does', 'import', 'unimport']);

function fieldName(key: string): string {
  const n = words(key).map(w => w.toLowerCase()).join('_') || 'field';
  return /^\d/.test(n) ? `n${n}` : RESERVED.has(n) ? `${n}_` : n;
}
const str = (s: string) => `'${s.replace(/[\\']/g, '\\$&')}'`;

export function jsonToPerl(src: string, root = 'Root'): string {
  const { names, order } = classes(src, root, CORE);

  const type = (t: T): string => {
    if (t.k === 'null' || t.k === 'any') return 'anything';
    const base = t.k === 'list' ? (t.of ? `array of ${type(t.of).replace(', can be undef', ' or undef')}` : 'array') : t.k === 'object' ? names.get(t)! : t.k === 'string' ? 'string' : t.k === 'bool' ? 'true or false' : t.k === 'double' ? 'number' : 'integer';
    return base + (t.nullable ? ', can be undef' : '');
  };
  const holds = (t: T): boolean => t.k === 'object' || (t.k === 'list' && !!t.of && holds(t.of));
  const read = (t: T, e: string): string => {
    if (!holds(t)) return e;
    const x = t.k === 'list' ? `[map { ${read(t.of!, '$_')} } ${e}->@*]` : `${names.get(t)!}->from_hash(${e})`;
    return t.nullable ? `defined ${e} ? ${x} : undef` : x;
  };

  const body = order.map(c => {
    const fields = fieldNames(c, fieldName);
    const subs = fields.map(x => `    sub ${x.f} ($self) { $self->{${x.f}} }`), wide = Math.max(0, ...subs.map(s => s.length));
    return [
      `package ${names.get(c)!} {`,
      '    sub new ($class, %args) { return bless {%args}, $class }',
      '',
      ...(fields.length ? [
        '    sub from_hash ($class, $data) {',
        '        return $class->new(',
        ...fields.map(x => `            ${x.f} => ${read(x.t, `$data->{${str(x.key)}}`)},`),
        '        );',
        '    }',
        '',
        ...subs.map((s, i) => `${s.padEnd(wide)} # ${type(fields[i].t)}`),
        '',
        '    sub TO_JSON ($self) {',
        '        return {',
        ...fields.map(x => `            ${str(x.key)} => $self->{${x.f}},`),
        '        };',
        '    }',
      ] : ['    sub from_hash ($class, $) { return $class->new }', '    sub TO_JSON ($self) { return {} }']),
      '}',
    ].join('\n');
  }).join('\n\n');
  // Without `use utf8`, Perl reads other letters in the source as single bytes.
  return `use v5.36;\n${/[^\0-\x7f]/.test(body) ? 'use utf8;\n' : ''}\n${body}\n\n1;\n`;
}
