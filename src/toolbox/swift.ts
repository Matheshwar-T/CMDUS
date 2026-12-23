/** JSON → Swift structs for Codable. */
import { classes, fieldNames, pascal, type T } from './jsonTypes';

/** Names that the output itself uses, or that Swift does not allow for a nested or own type. */
const TYPES = new Set('Any Bool Codable CodingKey CodingKeys Decoder Double Encoder Int JSONValue Protocol Self String Type'.split(' '));
const KEYWORDS = new Set('Any Self as associatedtype break case catch class continue default defer deinit do else enum extension fallthrough false fileprivate for func guard if import in init inout internal is let nil operator precedencegroup private protocol public repeat rethrows return self static struct subscript super switch throw throws true try typealias var where while'.split(' '));

function fieldName(key: string): string {
  const p = pascal(key) || 'Field';
  const n = p[0].toLowerCase() + p.slice(1);
  return /^\d/.test(n) ? `n${n}` : n;
}
const str = (s: string) => `"${s.replace(/["\\]/g, '\\$&').replace(/[\p{C}\u2028\u2029]/gu, c => (/\p{Cs}/u.test(c) ? '\\u{fffd}' : `\\u{${c.codePointAt(0)!.toString(16)}}`))}"`;
const id = (f: string) => (KEYWORDS.has(f) ? `\`${f}\`` : f);

/** Codable has no type for any JSON value, so the output brings its own. */
const JSON_VALUE = `enum JSONValue: Codable {
    case null
    case bool(Bool)
    case number(Double)
    case string(String)
    case array([JSONValue])
    case object([String: JSONValue])

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() {
            self = .null
        } else if let v = try? c.decode(Bool.self) {
            self = .bool(v)
        } else if let v = try? c.decode(Double.self) {
            self = .number(v)
        } else if let v = try? c.decode(String.self) {
            self = .string(v)
        } else if let v = try? c.decode([JSONValue].self) {
            self = .array(v)
        } else {
            self = .object(try c.decode([String: JSONValue].self))
        }
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .null: try c.encodeNil()
        case .bool(let v): try c.encode(v)
        case .number(let v): try c.encode(v)
        case .string(let v): try c.encode(v)
        case .array(let v): try c.encode(v)
        case .object(let v): try c.encode(v)
        }
    }
}`;

export function jsonToSwift(src: string, root = 'Root'): string {
  const { names, order } = classes(src, root, TYPES);
  let json = false;
  const type = (t: T): string => {
    if (t.k === 'null' || t.k === 'any') { json = true; return 'JSONValue?'; }
    const base = t.k === 'list' ? `[${t.of ? type(t.of) : (json = true, 'JSONValue')}]` : t.k === 'object' ? names.get(t)! : { string: 'String', double: 'Double', int: 'Int', long: 'Int', bool: 'Bool' }[t.k];
    return t.nullable ? `${base}?` : base;
  };
  const body = order.map(c => {
    const fields = fieldNames(c, fieldName);
    const lines = fields.map(({ f, t }) => `    let ${id(f)}: ${type(t)}`);
    // CodingKeys must name every field as soon as one name differs.
    if (fields.some(x => x.f !== x.key)) lines.push('', '    enum CodingKeys: String, CodingKey {', ...fields.map(({ key, f }) => `        case ${id(f)}${f === key ? '' : ` = ${str(key)}`}`), '    }');
    return lines.length ? `struct ${names.get(c)!}: Codable {\n${lines.join('\n')}\n}` : `struct ${names.get(c)!}: Codable {}`;
  });
  return [...body, ...(json ? [JSON_VALUE] : [])].join('\n\n');
}
