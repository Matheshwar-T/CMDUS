/** The TypeScript part of the JavaScript explainer: types, interfaces, enums and the other syntax that only TypeScript has. The code is only parsed, never run or type-checked. */
import { Parser, type Options } from 'acorn';
import { tsPlugin } from '@sveltejs/acorn-typescript';
import { code } from './builder';
import type { Walker } from './js';

// Acorn nodes differ in every type, so they are read dynamically.
type N = any;

const table = (s: string) => new Map(s.trim().split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)] as const; }));

/** Stops hostile input: the plugin tries generic arrow functions first and goes back when that fails, which can double the work at every level. */
const limited = (P: typeof Parser) => class extends P {
  nextToken() {
    const self = this as unknown as { steps?: number; input: string };
    self.steps = (self.steps ?? 0) + 1;
    if (self.steps > 20 * self.input.length + 2000) throw new RangeError('Too many steps.');
    // The method exists in Acorn, but its types leave it out.
    (P.prototype as unknown as { nextToken(): void }).nextToken.call(this);
  }
} as unknown as typeof Parser;
const PARSERS = [true, false].map(jsx => Parser.extend(tsPlugin({ jsx }) as (P: typeof Parser) => typeof Parser, limited));

/** Reads TypeScript, first with JSX and then without it, because `<T>value` has another meaning there. */
export function parseTs(src: string, options: Options, reset: () => Partial<Options>): { tree?: N; failure?: { message: string; pos: number } } {
  let failure: { message: string; pos: number } | undefined;
  for (const P of PARSERS) {
    try { return { tree: P.parse(src, { ...options, ...reset(), sourceType: 'module' }) }; } catch (e) {
      const pos = (e as { pos?: number }).pos ?? 0;
      const text = (e as Error).message.replace(/ \(\d+:\d+\)$/, '');
      if (e instanceof RangeError || !failure || pos > failure.pos) failure = { message: e instanceof RangeError ? 'The code is nested too deeply.' : /=>|\{\s*\w+\s*\}|reserved in files/.test(text) ? 'This is not allowed here.' : `${text}.`, pos };
    }
  }
  return { failure };
}

/** `f<string>(x)` is also valid JavaScript (two comparisons), but nobody means that. */
export const hasTypeArguments = (src: string) => /[\w$]<[\w$[{'"(][^;=]{0,300}>\s?\(/.test(src);

/** Comments that give orders to the compiler. */
export function directive(text: string): string | undefined {
  const m = /^\/?\s*(@ts-\w+(-\w+)?|<reference\b)/.exec(text);
  return m ? ({
    '@ts-ignore': 'Hides all type errors in the next line. Prefer `@ts-expect-error`: it reports when there is no error any more.',
    '@ts-expect-error': 'Hides the type error in the next line, and reports an error when there is none.',
    '@ts-nocheck': 'Turns off type checks for this file.', '@ts-check': 'Turns on type checks for this JavaScript file.',
    '<reference': 'Tells the compiler to include other type declarations.',
  } as Record<string, string>)[m[1]] : undefined;
}

const KEYWORDS: Record<string, string> = {
  TSStringKeyword: 'Type: text.', TSNumberKeyword: 'Type: number, whole or with decimals.', TSBooleanKeyword: 'Type: `true` or `false`.', TSBigIntKeyword: 'Type: whole number of any size.',
  TSSymbolKeyword: 'Type: symbol, a unique value.', TSObjectKeyword: 'Type: any value that is not a primitive, such as an object, array or function.',
  TSAnyKeyword: 'Type: anything. It turns off type checks for this value.', TSUnknownKeyword: 'Type: not known yet. The code must check it before it can use it.',
  TSNeverKeyword: 'Type: no value is possible, for example when a function always throws.', TSVoidKeyword: 'Type: the function gives back nothing useful.',
  TSUndefinedKeyword: 'Type: undefined.', TSNullKeyword: 'Type: null.', TSIntrinsicKeyword: 'Type built into the compiler.',
};
/** Name | number of type arguments that it needs at least | explanation. */
const KNOWN = new Map(`
Partial|1|the same object type, but every property is optional
Required|1|the same object type, but no property is optional
Readonly|1|the same object type, but no property can be assigned again
Record|2|an object type with these keys and this type for the values
Pick|2|only these properties of the object type
Omit|2|the object type without these properties
Exclude|2|the union without these members
Extract|2|only the members of the union that fit
NonNullable|1|the type without null and undefined
Parameters|1|the parameters of a function type, as a tuple
ConstructorParameters|1|the parameters of a constructor, as a tuple
ReturnType|1|the type that a function gives back
InstanceType|1|the type of the objects that a class creates
ThisParameterType|1|the type of \`this\` in a function type
OmitThisParameter|1|the function type without its \`this\` parameter
ThisType|1|sets the type of \`this\` in an object
NoInfer|1|TypeScript does not work out a type from this place
Awaited|1|the type that a promise gives after \`await\`
Uppercase|1|the text type in capital letters
Lowercase|1|the text type in small letters
Capitalize|1|the text type with a capital first letter
Uncapitalize|1|the text type with a small first letter
Array|1|an array with items of this type; \`T[]\` means the same
ReadonlyArray|1|an array that cannot be changed
Promise|1|a promise that gives a value of this type
PromiseLike|1|anything with a \`then\` method like a promise
Map|2|a Map with this type of keys and this type of values
ReadonlyMap|2|a Map that cannot be changed
WeakMap|2|a WeakMap with these keys and values
Set|1|a Set with values of this type
ReadonlySet|1|a Set that cannot be changed
WeakSet|1|a WeakSet with these objects
Iterable|1|anything that \`for...of\` can go through
AsyncIterable|1|anything that \`for await...of\` can go through
Iterator|1|an iterator that gives these values
Generator|0|what a generator function gives back
AsyncGenerator|0|what an async generator function gives back
Date|0|a date and time
RegExp|0|a regular expression
Error|0|an error
URL|0|a web address
Function|0|any function, without checks of its parameters
`.trim().split('\n').map(l => { const [name, args, text] = l.split('|'); return [name, { args: +args, text }] as const; }));
const REACT = table(`
ReactNode|anything that React can show: elements, text, numbers, lists or nothing
ReactElement|the result of JSX
FC|a function component with these props
FunctionComponent|a function component with these props
ComponentProps|the props of a component or HTML element
PropsWithChildren|these props plus \`children\`
CSSProperties|an object for the \`style\` attribute
Dispatch|the function that sends a new value or action
SetStateAction|a new state, or a function that calculates it from the old one
RefObject|the object from \`useRef\`
ChangeEvent|event when a field changes
MouseEvent|mouse event
KeyboardEvent|keyboard event
FormEvent|event of a form
`);
const WRAPPERS: Record<string, string> = { String: 'string', Number: 'number', Boolean: 'boolean', Symbol: 'symbol', BigInt: 'bigint' };
const ACCESS: Record<string, string> = { public: 'Public: all code can use it. This is the default.', private: 'Private: only code in this class can use it. TypeScript checks this only when it compiles; `#name` is private when the code runs, too.', protected: 'Protected: only this class and classes that extend it can use it.' };

export class TypeWalker {
  /** Names of types that this code declares, and what they are. */
  readonly types = new Map<string, string>();
  private seen = new Set<string>();
  constructor(private w: Walker) {}

  /** Called for every node before the walk, because types can be used before their declaration. */
  collect(n: N) {
    const what = ({ TSInterfaceDeclaration: 'interface', TSTypeAliasDeclaration: 'type', TSEnumDeclaration: 'enum', ClassDeclaration: 'class', TSTypeParameter: 'type parameter', TSImportEqualsDeclaration: 'import', TSModuleDeclaration: 'namespace' } as Record<string, string>)[n.type];
    if (!what) { if (/^Import.*Specifier$/.test(n.type)) this.types.set(n.local.name, 'import'); return; }
    const name = n.type === 'TSTypeParameter' ? n.name : n.id?.name;
    if (typeof name !== 'string' || (what === 'namespace' && this.types.has(name))) return;
    this.types.set(name, n.type === 'ClassDeclaration' && n.abstract ? 'abstract class' : what);
  }

  private once(id: string) { if (this.seen.has(id)) return false; this.seen.add(id); return true; }
  private all(list: N[] | undefined) { for (const n of list ?? []) if (n) this.w.visit(n); }
  private member(n: N, text: string) { this.w.note(n.start, n.end, 'identifier', text); }

  /** \`: type\` after a name. */
  annotation(n: N) { if (n?.typeAnnotation) this.w.visit(n.typeAnnotation.type === 'TSTypeAnnotation' ? n.typeAnnotation.typeAnnotation : n.typeAnnotation); }
  optional(from: number, what: string) { this.w.mark(from, '?', 'operator', `Optional: ${what}.`); }
  access(n: N, from: number) { if (n.accessibility) this.w.mark(from, n.accessibility, 'keyword', ACCESS[n.accessibility]); }
  args(n: N) { this.all(n?.params); }
  generics(n: N) {
    for (const p of n?.params ?? []) {
      if (p.const) this.w.mark(p.start, 'const', 'keyword', 'Works out the type as if the argument had `as const`.');
      if (p.in) this.w.mark(p.start, 'in', 'keyword', 'The type is only taken in, as a parameter.');
      if (p.out) this.w.mark(p.start, 'out', 'keyword', 'The type is only given out, as a result.');
      const at = this.w.mark(p.start, p.name, 'identifier', `Type parameter ${code(p.name)}: stands for a type that is known only when this is used (generics).`);
      if (p.constraint) { this.w.mark(at, 'extends', 'keyword', 'The type must fit this one.'); this.w.visit(p.constraint); }
      if (p.default) { this.w.mark(p.constraint?.end ?? at, '=', 'operator', 'Type that is used when none is given.'); this.w.visit(p.default); }
    }
  }
  /** Parameters: a required one cannot stand after an optional one. */
  order(params: N[]) {
    let open = false;
    for (const raw of params) {
      const p = raw.type === 'TSParameterProperty' ? raw.parameter : raw;
      if (p.optional) open = true;
      else if (open && p.type !== 'AssignmentPattern' && p.type !== 'RestElement') { this.w.b.error('A required parameter cannot stand after an optional one.', p.start, p.end); return; }
    }
  }
  /** A plain value that does not fit the plain type next to it. */
  fits(type: N, value: N) {
    const t = (type?.typeAnnotation ?? type)?.type, want = ({ TSStringKeyword: 'string', TSNumberKeyword: 'number', TSBooleanKeyword: 'boolean', TSBigIntKeyword: 'bigint' } as Record<string, string>)[t];
    if (!want || !value) return;
    const has = value.type === 'TemplateLiteral' ? 'string' : value.type === 'Literal' && value.value !== null && !value.regex ? (value.bigint !== undefined ? 'bigint' : typeof value.value) : value.type === 'ArrayExpression' ? 'array' : value.type === 'ObjectExpression' ? 'object' : want;
    if (has !== want) this.w.b.error(`The type is ${code(want)}, but the value is ${/^[aeiou]/.test(has) ? 'an' : 'a'} ${has}.`, value.start, value.end);
  }
  /** Explains a name that is only a type but stands where a value is needed. */
  onlyType(n: N) {
    const what = this.types.get(n.name);
    if ((what === 'interface' || what === 'type') && this.once(`value ${n.name}`)) this.w.b.warn(`${code(n.name)} is only a type. Types do not exist when the code runs, so they cannot be used as a value.`, n.start, n.end);
  }
  creates(n: N) { if (n.type === 'Identifier' && this.types.get(n.name) === 'abstract class') this.w.b.error(`${code(n.name)} is an abstract class, so no object can be made from it. Extend it first.`, n.start, n.end); }

  /** TypeScript allows only these two types for a caught error. */
  caught(p: N) { const t = p?.typeAnnotation?.typeAnnotation; if (t && !/^TS(Unknown|Any)Keyword$/.test(t.type)) this.w.b.error('A caught error can only have the type `unknown` or `any`, because code can throw anything.', t.start, t.end); }

  /** Members of a class that only TypeScript has. Returns where the usual keywords start. */
  classMember(m: N, from: number) {
    const { w } = this;
    if (m.declare) w.mark(from, 'declare', 'keyword', 'Only tells the type; it makes no code.');
    this.access(m, from);
    if (m.abstract) w.mark(from, 'abstract', 'keyword', 'Has no code here. Classes that extend this one must write it.');
    if (m.override) w.mark(from, 'override', 'keyword', 'Replaces the member of the parent class. It is an error if the parent has none.');
    if (m.readonly) w.mark(from, 'readonly', 'keyword', 'Can be set only here or in the constructor. TypeScript checks this only when it compiles.');
    if (m.type === 'AccessorProperty' || m.accessor) w.mark(from, 'accessor', 'keyword', 'Field with an automatic getter and setter.');
  }

  private name(n: N) {
    const { w } = this;
    if (n.type === 'TSQualifiedName') {
      const full = w.raw(n), react = full.startsWith('React.') ? REACT.get(full.slice(6)) : undefined;
      if (react) { w.note(n.start, n.end, 'type', `Type from React: ${react}.`); return; }
      w.note(n.start, n.end, 'type', `Type ${code(full)}.`, 'structural'); return;
    }
    if (n.type !== 'Identifier') { w.visit(n); return; }
    const own = this.types.get(n.name), known = KNOWN.get(n.name);
    if (own === 'type parameter') w.note(n.start, n.end, 'type', `Type parameter ${code(n.name)}.`);
    else if (own === 'import' && REACT.has(n.name) && w.isReact(n.name)) w.note(n.start, n.end, 'type', `Type from React: ${REACT.get(n.name)}.`);
    else if (own) w.note(n.start, n.end, 'type', own === 'import' ? `Imported type ${code(n.name)}.` : own === 'type' ? `Type ${code(n.name)} from this code.` : `${own[0].toUpperCase()}${own.slice(1)} ${code(n.name)} from this code.`);
    else if (known) w.note(n.start, n.end, 'type', `Built-in type: ${known.text}.`);
    else if (Object.hasOwn(WRAPPERS, n.name)) {
      w.note(n.start, n.end, 'type', `Object type ${code(n.name)}.`);
      w.b.warn(`${code(n.name)} means an object around the value. Write ${code(WRAPPERS[n.name])} with a small letter.`, n.start, n.end);
    } else w.note(n.start, n.end, 'type', `Type ${code(n.name)}, which is defined outside this code.`, 'structural');
  }

  private signature(n: N, from: number, arrow = false) {
    const { w } = this;
    this.generics(n.typeParameters);
    for (const p of n.parameters) w.pattern(p, 'Parameter. The name only helps to read the type.');
    this.order(n.parameters);
    if (arrow) w.mark(n.parameters.at(-1)?.end ?? n.typeParameters?.end ?? from, '=>', 'operator', 'The type after this is what the function gives back.');
    this.annotation(n);
  }
  private body(n: N) { this.all(n.type === 'TSModuleDeclaration' ? [n] : n.body); }

  visit(n: N): void {
    const { w } = this;
    if (Object.hasOwn(KEYWORDS, n.type)) {
      w.note(n.start, n.end, 'type', KEYWORDS[n.type]);
      if (n.type === 'TSAnyKeyword' && this.once('any')) w.b.warn('`any` turns off type checks, so mistakes stay hidden until the code runs. Use `unknown` or a real type.', n.start, n.end);
      return;
    }
    switch (n.type) {
      // Declarations
      case 'TSInterfaceDeclaration': {
        const at = n.declare ? w.mark(n.start, 'declare', 'keyword', 'Only tells the type; it makes no code.') : n.start;
        w.mark(at, 'interface', 'keyword', 'Interface: describes which properties and methods an object has. It makes no code. A second interface with the same name adds to it.');
        this.member(n.id, 'Name of the interface.');
        this.generics(n.typeParameters);
        if (n.extends?.length) { w.mark(n.typeParameters?.end ?? n.id.end, 'extends', 'keyword', 'Takes over all members of these types.'); this.all(n.extends); }
        this.all(n.body.body); return;
      }
      case 'TSTypeAliasDeclaration': {
        const at = n.declare ? w.mark(n.start, 'declare', 'keyword', 'Only tells the type; it makes no code.') : n.start;
        w.mark(at, 'type', 'keyword', 'Type alias: gives a type a name. It makes no code.');
        this.member(n.id, 'Name of the type.');
        this.generics(n.typeParameters);
        w.mark(n.typeParameters?.end ?? n.id.end, '=', 'operator', 'The type itself follows.');
        w.visit(n.typeAnnotation); return;
      }
      case 'TSEnumDeclaration': {
        let at = n.start;
        if (n.declare) at = w.mark(at, 'declare', 'keyword', 'Tells that the enum exists elsewhere; it makes no code.');
        if (n.const) at = w.mark(at, 'const', 'keyword', 'The compiler puts the values directly into the code and leaves out the enum.');
        w.mark(at, 'enum', 'keyword', 'Enum: a fixed set of named values. Unlike other types, it also exists when the code runs.');
        this.member(n.id, 'Name of the enum.');
        const text = n.members.some((m: N) => m.initializer?.type === 'Literal' && typeof m.initializer.value === 'string');
        let next: number | undefined = 0;
        for (const m of n.members) {
          const v = m.initializer?.type === 'Literal' ? m.initializer.value : undefined;
          this.member(m.id, `Value of the enum${m.initializer ? '' : next === undefined ? '' : `. It gets the number ${next}`}.`);
          if (m.initializer) { w.mark(m.id.end, '=', 'operator', 'Sets the value.'); w.visit(m.initializer); } else if (text && next === undefined) w.b.error('After a value that is not a number, every enum member needs its own value.', m.start, m.end);
          next = m.initializer ? (typeof v === 'number' ? v + 1 : undefined) : next === undefined ? undefined : next + 1;
        }
        return;
      }
      case 'TSModuleDeclaration': {
        if (n.global) {
          if (n.declare) w.mark(n.start, 'declare', 'keyword', 'Only tells types; it makes no code.');
          this.member(n.id, 'Adds to the names that exist everywhere.'); this.body(n.body); return;
        }
        let at = n.start;
        if (n.declare) at = w.mark(at, 'declare', 'keyword', 'Only tells types; it makes no code.');
        if (n.id.type === 'Literal') { w.mark(at, 'module', 'keyword', 'Describes the types of a module.'); w.note(n.id.start, n.id.end, 'path', 'Name of the module, as in `import`. `*` stands for any text.'); } else if (/^(module|namespace)$/.test((w.src.slice(at, n.id.start).match(/\w+/) ?? [''])[0])) {
          const old = /^\W*module/.test(w.src.slice(at, n.id.start));
          w.mark(at, old ? 'module' : 'namespace', 'keyword', 'Namespace: puts names together in one object. New code uses ES6 modules instead.');
          if (old) w.b.warn('For a namespace, write `namespace`. The word `module` is the old form.', n.id.start, n.id.end);
          this.member(n.id, 'Name of the namespace.');
        } else this.member(n.id, 'Namespace inside the one before.');
        if (n.body) this.body(n.body);
        return;
      }
      case 'TSModuleBlock': this.all(n.body); return;
      case 'TSDeclareFunction': {
        const at = n.declare ? w.mark(n.start, 'declare', 'keyword', 'Tells that this exists elsewhere; it makes no code.') : n.start;
        w.mark(at, 'function', 'keyword', n.declare ? 'Function without its code.' : 'Overload: one way to call the function. The code follows in the last one.');
        if (n.id) this.member(n.id, 'Name of the function.');
        w.fn(n, n.start); return;
      }
      case 'TSImportEqualsDeclaration':
        if (n.isExport) w.mark(n.start, 'export', 'keyword', 'Makes this name available to other modules.');
        w.mark(n.start, 'import', 'keyword', n.moduleReference.type === 'TSExternalModuleReference' ? 'Loads a CommonJS module. Only TypeScript has this form.' : 'Short name for a part of a namespace.');
        if (n.importKind === 'type') w.mark(n.start, 'type', 'keyword', 'Only for types; it makes no code.');
        this.member(n.id, 'Name in this file.'); w.mark(n.id.end, '=', 'operator', 'Assigns the value.');
        if (n.moduleReference.type === 'TSExternalModuleReference') { w.mark(n.moduleReference.start, 'require', 'program', 'Loads the module.'); w.source(n.moduleReference.expression); } else this.name(n.moduleReference);
        return;
      case 'TSExportAssignment': w.mark(n.start, 'export', 'keyword', 'Makes this the whole export of the module, like `module.exports`.'); w.mark(n.start, '=', 'operator', 'The exported value follows.'); w.visit(n.expression); return;
      case 'TSNamespaceExportDeclaration': w.note(n.start, n.end, 'keyword', 'Scripts without modules find this library under the global name.'); this.member(n.id, 'Global name.'); return;

      // Members of interfaces and object types
      case 'TSPropertySignature': case 'TSMethodSignature': {
        const method = n.type === 'TSMethodSignature';
        if (n.readonly) w.mark(n.start, 'readonly', 'keyword', 'Cannot be assigned again. TypeScript checks this only when it compiles.');
        if (n.kind === 'get' || n.kind === 'set') w.mark(n.start, n.kind, 'keyword', n.kind === 'get' ? 'Getter: type when the property is read.' : 'Setter: type when the property is assigned.');
        if (n.computed) w.visit(n.key); else this.member(n.key, `${method && n.kind !== 'get' && n.kind !== 'set' ? 'Method' : 'Property'} ${code(w.raw(n.key))}.`);
        if (n.optional) this.optional(n.key.end, 'the object can leave it out');
        if (method) this.signature(n, n.key.end); else this.annotation(n);
        return;
      }
      case 'TSIndexSignature':
        this.classMember(n, n.start);
        if (n.static) w.mark(n.start, 'static', 'keyword', 'Belongs to the class itself, not to its objects.');
        for (const p of n.parameters) { w.mark(p.start, p.name, 'identifier', 'Index signature: the object can have any number of properties. The name only helps to read the type.'); this.annotation(p); }
        this.annotation(n); return;
      case 'TSCallSignatureDeclaration': w.note(n.start, n.end, 'argument', 'The object can be called like a function.'); this.signature(n, n.start); return;
      case 'TSConstructSignatureDeclaration': w.mark(n.start, 'new', 'keyword', 'The object can be used with `new`.'); this.signature(n, n.start); return;

      // Types
      case 'TSTypeAnnotation': this.annotation(n); return;
      case 'TSTypeReference': case 'TSExpressionWithTypeArguments': {
        const name = n.typeName ?? n.expression, args = n.typeArguments ?? n.typeParameters;
        this.name(name); this.args(args);
        const known = name.type === 'Identifier' && !this.types.has(name.name) ? KNOWN.get(name.name) : undefined, count = args?.params.length ?? 0;
        if (known && count < known.args) w.b.error(`${code(name.name)} needs ${known.args === 1 ? 'a type' : `${known.args} types`} in angle brackets, for example ${code(`${name.name}<${known.args === 1 ? 'string' : name.name === 'Record' || name.name.endsWith('Map') ? 'string, number' : /^(Pick|Omit)$/.test(name.name) ? "User, 'id'" : 'A, B'}>`)}.`, n.start, n.end);
        if (name.name === 'Function' && known) w.b.warn('`Function` accepts any function and checks nothing. Write the shape, for example `() => void`.', name.start, name.end);
        return;
      }
      case 'TSQualifiedName': this.name(n); return;
      case 'TSUnionType': case 'TSIntersectionType': {
        const union = n.type === 'TSUnionType';
        n.types.forEach((t: N, i: number) => { if (i) w.mark(n.types[i - 1].end, union ? '|' : '&', 'operator', union ? 'Union: the value has one of these types.' : 'Intersection: the value has all of these types at once.'); w.visit(t); });
        return;
      }
      case 'TSLiteralType':
        if (n.literal.type === 'TemplateLiteral') w.template(n.literal, 'Template type: text of this form.');
        else if (n.literal.type === 'Literal' && n.literal.value !== null) w.note(n.start, n.end, typeof n.literal.value === 'string' ? 'string' : typeof n.literal.value === 'number' ? 'number' : 'keyword', 'Type: exactly this value.');
        else w.visit(n.literal);
        return;
      case 'TSArrayType': w.note(n.start, n.end, 'type', 'Array: a list of items of this type.'); w.visit(n.elementType); return;
      case 'TSTupleType': w.note(n.start, n.end, 'type', 'Tuple: an array with a fixed type for each position.'); this.all(n.elementTypes); return;
      case 'TSNamedTupleMember': this.member(n.label, 'Name of the position. It only helps to read the type.'); if (n.optional) this.optional(n.label.end, 'the item can be left out'); w.visit(n.elementType); return;
      case 'TSOptionalType': w.visit(n.typeAnnotation); this.optional(n.typeAnnotation.end, 'the item can be left out'); return;
      case 'TSRestType': w.note(n.start, n.start + 3, 'operator', 'Rest: any number of items.'); w.visit(n.typeAnnotation); return;
      case 'TSTypeLiteral': w.note(n.start, n.end, 'type', n.members.length ? 'Object type: an object with these members.' : 'Any value except null and undefined, not only an empty object.'); this.all(n.members); return;
      case 'TSFunctionType': w.note(n.start, n.end, 'type', 'Function type: which parameters a function takes and what it gives back.'); this.signature(n, n.start, true); return;
      case 'TSConstructorType': w.note(n.start, n.end, 'type', 'Constructor type: something that can be used with `new`.'); if (n.abstract) w.mark(n.start, 'abstract', 'keyword', 'Abstract classes fit, too.'); w.mark(n.start, 'new', 'keyword', 'Creates an object.'); this.signature(n, n.start, true); return;
      case 'TSParenthesizedType': w.visit(n.typeAnnotation); return;
      case 'TSTypeOperator':
        w.note(n.start, n.start + n.operator.length, 'keyword', n.operator === 'keyof' ? 'The names of all properties of this type, as a union.' : n.operator === 'unique' ? 'One certain symbol.' : 'The array or tuple cannot be changed.');
        w.visit(n.typeAnnotation); return;
      case 'TSIndexedAccessType': w.visit(n.objectType); w.mark(n.objectType.end, '[', 'operator', 'Takes the type of this property.'); w.visit(n.indexType); return;
      case 'TSTypeQuery': w.note(n.start, n.start + 6, 'keyword', 'Takes the type of this variable or function.'); if (n.exprName.type === 'TSQualifiedName') w.note(n.exprName.start, n.exprName.end, 'variable', `Name ${code(w.raw(n.exprName))}.`, 'structural'); else w.visit(n.exprName); this.args(n.typeArguments ?? n.typeParameters); return;
      case 'TSImportType': w.note(n.start, n.start + 6, 'keyword', 'Takes a type from another module.'); w.source(n.argument.literal ?? n.argument); if (n.qualifier) w.note(n.qualifier.start, n.qualifier.end, 'type', 'Name of the type in that module.', 'structural'); this.args(n.typeArguments ?? n.typeParameters); return;
      case 'TSConditionalType':
        w.visit(n.checkType); w.mark(n.checkType.end, 'extends', 'keyword', 'Conditional type: checks whether the left type fits the right one.'); w.visit(n.extendsType);
        w.mark(n.extendsType.end, '?', 'operator', 'The type when it fits.'); w.visit(n.trueType); w.mark(n.trueType.end, ':', 'operator', 'The type when it does not fit.'); w.visit(n.falseType); return;
      case 'TSInferType': w.note(n.start, n.start + 5, 'keyword', 'Works out this part of the type and gives it a name.'); this.generics({ params: [n.typeParameter] }); return;
      case 'TSMappedType': {
        const p = n.typeParameter;
        w.note(n.start, n.end, 'type', 'Mapped type: makes one property for each name.');
        if (n.readonly) w.mark(n.start, 'readonly', 'keyword', n.readonly === '-' ? 'With the minus: properties are no longer read-only.' : 'Properties cannot be assigned again.');
        const at = w.mark(p.start, p.name, 'identifier', `Type parameter ${code(p.name)}: stands for each name in turn.`);
        w.mark(at, 'in', 'keyword', 'Goes through all names of the union.'); w.visit(p.constraint);
        if (n.nameType) { w.mark(p.end, 'as', 'keyword', 'Changes the name, or leaves the property out when the result is `never`.'); w.visit(n.nameType); }
        if (n.optional) w.mark((n.nameType ?? p).end, '?', 'operator', n.optional === '-' ? 'With the minus: properties are no longer optional.' : 'Properties are optional.');
        this.annotation(n); return;
      }
      case 'TSTypePredicate':
        if (n.asserts) w.mark(n.start, 'asserts', 'keyword', 'When the function comes back without an error, the condition is true.');
        if (n.parameterName.type === 'TSThisType') w.visit(n.parameterName); else this.member(n.parameterName, 'Parameter that is checked.');
        if (n.typeAnnotation) { w.mark(n.parameterName.end, 'is', 'keyword', 'Type guard: when the function gives back `true`, the value has this type.'); this.annotation(n); }
        return;
      case 'TSThisType': w.note(n.start, n.end, 'type', 'The type of the current object.'); return;

      // Expressions
      case 'TSAsExpression': {
        const t = n.typeAnnotation;
        w.visit(n.expression);
        if (t.type === 'TSTypeReference' && t.typeName.name === 'const') { w.mark(n.expression.end, 'as', 'keyword', 'Const assertion: the type is exactly these values, and nothing in it can be assigned again.'); w.mark(t.start, 'const', 'keyword', 'Exactly these values.'); return; }
        w.mark(n.expression.end, 'as', 'keyword', 'Type assertion: tells the compiler to treat the value as this type. It neither checks nor converts the value.');
        w.visit(t);
        if (n.expression.type === 'TSAsExpression' && /^TS(Unknown|Any)Keyword$/.test(n.expression.typeAnnotation.type)) w.b.warn('Going through `unknown` or `any` turns off the check of this assertion. Make sure that the value really has this type.', n.start, n.end);
        return;
      }
      case 'TSTypeAssertion': w.mark(n.start, '<', 'operator', 'Old form of `as`: tells the compiler to treat the value as this type. It does not work in files with JSX.'); w.visit(n.typeAnnotation); w.visit(n.expression); return;
      case 'TSSatisfiesExpression': w.visit(n.expression); w.mark(n.expression.end, 'satisfies', 'keyword', 'Checks that the value fits this type, but keeps its own, more exact type.'); w.visit(n.typeAnnotation); return;
      case 'TSInstantiationExpression': w.visit(n.expression); this.args(n.typeArguments ?? n.typeParameters); return;
    }
  }
}
