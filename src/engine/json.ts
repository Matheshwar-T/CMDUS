/** Explains JSON (RFC 8259) token by token, with the path of every key and exact error positions. */
import { Builder, code, type Out } from './builder';
import type { SyntaxNode } from './types';

const table = (s: string) => new Map(s.trim().split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)] as const; }));

/** Top-level keys of package.json. */
export const PACKAGE = table(`
name|Name of the package.
version|Version of the package.
description|Short description.
keywords|Words for the package search.
homepage|Website of the project.
bugs|Where to report bugs.
license|License of the code.
author|Author.
contributors|People who helped.
files|Files that are published.
main|File that is loaded when another project imports the package.
module|File with ES modules, used by some bundlers.
exports|Files that other projects may import. It replaces \`main\`.
imports|Short names for imports inside the package. They start with \`#\`.
bin|Commands that the package installs.
type|\`module\` makes .js files ES modules; \`commonjs\` is the default.
types|File with the TypeScript types.
typings|File with the TypeScript types. Same as \`types\`.
sideEffects|Files that a bundler must keep. \`false\` lets it remove unused ones.
man|Manual pages.
repository|Where the source code is.
funding|How to support the project with money.
scripts|Commands for \`npm run\`.
config|Settings that scripts can read.
dependencies|Packages that the project needs to run.
devDependencies|Packages for development only.
optionalDependencies|Packages that may fail to install.
peerDependencies|Packages that the other project must provide.
peerDependenciesMeta|Which peer dependencies are optional.
bundleDependencies|Packages that are published inside this one.
bundledDependencies|Packages that are published inside this one.
overrides|Forces versions of packages deeper in the tree (npm).
resolutions|Forces versions of packages deeper in the tree (Yarn).
packageManager|Package manager and version for this project.
engines|Versions of Node.js or npm that the package needs.
os|Operating systems that the package supports.
cpu|Processor types that the package supports.
private|\`true\` stops the package from being published.
publishConfig|Settings for publishing.
workspaces|Directories with more packages of this project.
`);

export const COMPILER = table(`
target|JavaScript version of the output.
module|Module system of the output.
moduleResolution|How imports are found.
moduleDetection|How TypeScript decides whether a file is a module.
lib|Built-in types, e.g. for the browser.
types|Type packages that are always loaded.
typeRoots|Directories with type packages.
jsx|How JSX is changed.
jsxImportSource|Package with the JSX functions.
strict|Turns on all strict checks.
noImplicitAny|Reports values whose type would become \`any\`.
strictNullChecks|\`null\` and \`undefined\` need their own checks.
noUnusedLocals|Reports unused variables.
noUnusedParameters|Reports unused parameters.
noImplicitReturns|Reports functions that do not always return a value.
noFallthroughCasesInSwitch|Reports \`switch\` cases without \`break\`.
noUncheckedIndexedAccess|Array and index access can be \`undefined\`.
noImplicitOverride|Methods that replace another need \`override\`.
exactOptionalPropertyTypes|Optional properties do not accept \`undefined\`.
outDir|Directory for the output.
rootDir|Directory with the source files.
outFile|Joins the output into one file.
noEmit|Only checks types and writes no files.
noEmitOnError|Writes no files when there are errors.
declaration|Writes type files (.d.ts).
declarationMap|Writes source maps for the type files.
emitDeclarationOnly|Writes only type files.
sourceMap|Writes source maps for debugging.
removeComments|Removes comments from the output.
importHelpers|Loads helper functions from \`tslib\`.
allowJs|Accepts JavaScript files.
checkJs|Checks types in JavaScript files.
esModuleInterop|Lets you import CommonJS modules as a default import.
allowSyntheticDefaultImports|Allows default imports from modules without one.
resolveJsonModule|Allows imports of .json files.
allowImportingTsExtensions|Allows imports that end in .ts.
isolatedModules|Every file must be compilable on its own.
verbatimModuleSyntax|Keeps imports as written, except type imports.
forceConsistentCasingInFileNames|File names must match in upper and lower case.
skipLibCheck|Does not check type files (.d.ts). Faster.
baseUrl|Base directory for imports.
paths|Short names for import paths.
plugins|Plugins for the editor.
composite|Allows other projects to refer to this one.
incremental|Remembers results, so the next run is faster.
tsBuildInfoFile|File for the remembered results.
experimentalDecorators|Old form of decorators.
emitDecoratorMetadata|Writes type information for decorators.
useDefineForClassFields|Class fields follow the JavaScript standard.
erasableSyntaxOnly|Only TypeScript syntax that can be removed without other changes.
`);
const TSCONFIG = table(`
extends|Takes the settings from this file first.
compilerOptions|Settings of the compiler.
include|Files to compile.
exclude|Files to leave out of \`include\`.
files|Exact list of files to compile.
references|Other projects that this one needs.
`);

export const SCHEMA = table(`
$schema|Version of JSON Schema.
$id|Address that identifies this schema.
$ref|Uses the schema at this place.
$defs|Schemas for use with \`$ref\`.
definitions|Schemas for use with \`$ref\`. Newer schemas use \`$defs\`.
$comment|Note for people who read the schema.
$anchor|Name of this place, for \`$ref\`.
title|Short name.
description|Explanation.
default|Usual value. It is information only.
examples|Example values.
deprecated|Should no longer be used.
readOnly|The value is only sent by the server.
writeOnly|The value is only sent to the server.
type|Allowed type: \`string\`, \`number\`, \`integer\`, \`boolean\`, \`object\`, \`array\` or \`null\`.
enum|List of allowed values.
const|The only allowed value.
properties|Schema for each key of the object.
required|Keys that must be present.
additionalProperties|Schema for all other keys. \`false\` forbids them.
patternProperties|Schemas for keys that match a regular expression.
propertyNames|Schema for the key names.
minProperties|Smallest number of keys.
maxProperties|Largest number of keys.
dependentRequired|Keys that are required when another key is present.
dependentSchemas|Schemas that apply when a key is present.
items|Schema for the items of the array.
prefixItems|Schemas for the first items, in order.
contains|At least one item must match this schema.
minItems|Smallest number of items.
maxItems|Largest number of items.
uniqueItems|No two items may be equal.
minLength|Smallest number of characters.
maxLength|Largest number of characters.
pattern|Regular expression that the text must match.
format|Meaning of the text, e.g. \`email\` or \`date\`. Many tools do not check it.
minimum|Smallest value.
maximum|Largest value.
exclusiveMinimum|The value must be larger than this.
exclusiveMaximum|The value must be smaller than this.
multipleOf|The value must be a multiple of this.
allOf|All of these schemas must match.
anyOf|At least one of these schemas must match.
oneOf|Exactly one of these schemas must match.
not|This schema must not match.
if|When this schema matches, \`then\` applies, otherwise \`else\`.
then|Applies when \`if\` matches.
else|Applies when \`if\` does not match.
`);
/** Below these keys come names chosen by the author, not schema keywords. */
const NAMES = new Set(['properties', 'patternProperties', '$defs', 'definitions', 'dependentSchemas', 'dependentRequired']);
const DATA = new Set(['enum', 'const', 'default', 'examples']);

type Kind = 'package' | 'tsconfig' | 'schema' | undefined;
function fileKind(src: string): Kind {
  if (/"\$schema"\s*:\s*"https?:\/\/json-schema\.org\//.test(src)) return 'schema';
  if (/"compilerOptions"\s*:/.test(src)) return 'tsconfig';
  if (/"(scripts|dependencies|devDependencies|peerDependencies)"\s*:/.test(src) && !/"(require|lockfileVersion|autoload)"\s*:/.test(src)) return 'package';
  return undefined;
}
function meaning(kind: Kind, path: (string | number)[]): string | undefined {
  const key = String(path[path.length - 1]);
  const up = path[path.length - 2];
  if (kind === 'package') {
    if (path.length === 1) return PACKAGE.get(key);
    if (path.length === 2 && up === 'scripts') return `Script: \`npm run ${key.replace(/`/g, "'")}\` runs this command.`;
    if (path.length === 2 && /^(dependencies|(dev|peer|optional)Dependencies)$/.test(String(up))) return 'Package and the versions that are allowed.';
  }
  if (kind === 'tsconfig') return path.length === 1 ? TSCONFIG.get(key) : path.length === 2 && up === 'compilerOptions' ? COMPILER.get(key) : undefined;
  if (kind === 'schema') {
    let named = false;
    for (const p of path.slice(0, -1)) { if (named) named = false; else if (DATA.has(String(p))) return undefined; else named = NAMES.has(String(p)); }
    return named ? undefined : SCHEMA.get(key);
  }
  return undefined;
}

const NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/;
const ESCAPES: Record<string, string> = { '"': 'Quotation mark.', '\\': 'Backslash.', '/': 'Slash.', b: 'Backspace.', f: 'Form feed.', n: 'Line break.', r: 'Carriage return.', t: 'Tab.' };
const WORDS: Record<string, string> = { True: 'true', TRUE: 'true', False: 'false', FALSE: 'false', None: 'null', NULL: 'null', Null: 'null', nil: 'null', undefined: 'null' };
const MAX_PROBLEMS = 50;

interface Frame { obj: boolean; open: SyntaxNode; keys: Set<string>; path: string | number; count: number; /** What may come next. */ want: 'item' | 'colon' | 'value' | 'comma'; comma: number }

export function json(src: string): Out {
  const b = new Builder(src);
  const kind = fileKind(src);
  const stack: Frame[] = [];
  let docs = 0, i = 0, lastEnd = 0;
  const error = (m: string, s: number, e: number) => { if (b.diagnostics.length < MAX_PROBLEMS) b.error(m, s, e); };
  const warn = (m: string, s: number, e: number) => { if (b.diagnostics.length < MAX_PROBLEMS) b.warn(m, s, e); };
  const path = () => stack.map(f => f.path);
  const show = (p: (string | number)[]) => {
    const t = p.map(x => (typeof x === 'number' ? `[${x}]` : /^[A-Za-z_]\w*$/.test(x) ? `.${x}` : `["${x}"]`)).join('');
    return code(t.length > 78 ? `…${t.slice(-76)}` : t.startsWith('[') ? `.${t}` : t);
  };

  /** Called before every value or key at position s. */
  const before = (s: number, e: number): 'key' | 'value' => {
    const f = stack[stack.length - 1];
    if (!f) {
      if (docs++ && !/\n/.test(src.slice(lastEnd, s))) error('Only one value is allowed here.', s, e);
      return 'value';
    }
    if (f.want === 'comma') { error('A comma is missing before this.', s, e); f.want = 'item'; }
    if (f.obj && f.want === 'item') { f.want = 'colon'; f.count++; return 'key'; }
    if (f.want === 'colon') error('A colon is missing before this.', s, e);
    if (!f.obj) f.path = f.count++;
    f.want = 'comma';
    return 'value';
  };
  // Building a path costs its length, so very deep parts are shown without it.
  const place = () => (stack.length && stack.length <= 40 && !stack[stack.length - 1].obj ? ` Path: ${show(path())}.` : '');
  const key = (s: number, e: number, name: string) => {
    const f = stack[stack.length - 1];
    f.path = name;
    if (f.keys.has(name)) warn(`The key ${code(name)} is given twice. Most programs keep only the last one.`, s, e);
    f.keys.add(name);
    const p = stack.length <= 40 ? path() : [];
    const known = p.length ? meaning(kind, p) : undefined;
    return b.add('identifier', s, e, `Key.${known ? ` ${known}` : ''}${p.length ? ` Path: ${show(p)}.` : ''}`)!;
  };

  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
    const f = stack[stack.length - 1];
    if (c === '\uFEFF' && i === 0) { warn('The file starts with a byte order mark. Some programs reject it.', 0, 1); i++; continue; }
    if (c === '{' || c === '[') {
      const what = before(i, i + 1);
      if (what === 'key') { error('A key must be text in double quotes.', i, i + 1); f!.want = 'comma'; }
      const n = b.add('operator', i, i + 1, '')!;
      n.explanation = place();
      stack.push({ obj: c === '{', open: n, keys: new Set(), path: 0, count: 0, want: 'item', comma: -1 });
      i++;
      continue;
    }
    if (c === '}' || c === ']') {
      if (!f || f.obj !== (c === '}')) {
        error(f ? `Expected ${code(f.obj ? '}' : ']')} here, for the ${code(f.obj ? '{' : '[')} before.` : `There is no open ${code(c === '}' ? '{' : '[')}.`, i, i + 1);
        b.add('operator', i, i + 1, 'Closing bracket without a partner.', undefined, 'structural');
        i++;
        continue;
      }
      if (f.want === 'item' && f.comma >= 0 && kind !== 'tsconfig') error('Remove this comma: JSON does not allow one after the last item.', f.comma, f.comma + 1);
      if (f.want === 'colon' || f.want === 'value') error('This key has no value.', i, i + 1);
      const n = f.count;
      f.open.explanation = `${f.obj ? `Starts an object with ${n} ${n === 1 ? 'key' : 'keys'}` : `Starts an array with ${n} ${n === 1 ? 'item' : 'items'}`}.${f.open.explanation}`;
      b.add('operator', i, i + 1, f.obj ? 'Ends the object.' : 'Ends the array.');
      stack.pop();
      lastEnd = ++i;
      continue;
    }
    if (c === ',') {
      if (f?.want === 'comma') f.want = 'item'; else { error(!f ? 'A comma is only allowed inside an object or array.' : f.want === 'item' ? 'There is no value before this comma.' : 'This key has no value.', i, i + 1); if (f) f.want = 'item'; }
      if (f) f.comma = i;
      b.add('operator', i, i + 1, 'Separates items.');
      i++;
      continue;
    }
    if (c === ':') {
      if (f?.want === 'colon') f.want = 'value'; else error('This colon is not expected here.', i, i + 1);
      b.add('operator', i, i + 1, 'Separates the key from its value.');
      i++;
      continue;
    }
    if (c === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) {
      const at = src[i + 1] === '/' ? src.indexOf('\n', i) : src.indexOf('*/', i + 2);
      const e = at < 0 ? src.length : src[i + 1] === '/' ? at : at + 2;
      if (at < 0 && src[i + 1] === '*') error('The comment has no `*/`.', i, e);
      else if (kind !== 'tsconfig') error('JSON does not allow comments. Some programs accept them in their own settings files.', i, e);
      b.add('comment', i, e, 'Comment.');
      i = e;
      continue;
    }
    if (c === '"' || c === "'") {
      let e = i + 1;
      const bad: [string, number, number][] = [];
      const parts: [number, number, string][] = [];
      let text = '';
      while (e < src.length && src[e] !== c && src[e] !== '\n') {
        if (src[e] !== '\\') { if (src[e] < ' ') bad.push(['A tab or other control character must be written as an escape, e.g. `\\t`.', e, e + 1]); text += src[e++]; continue; }
        const x = src[e + 1] ?? '';
        const u = /^u[0-9a-fA-F]{4}/.exec(src.slice(e + 1, e + 6));
        const len = u ? 6 : Math.min(2, src.length - e);
        if (u) { const ch = String.fromCharCode(parseInt(u[0].slice(1), 16)); text += ch; parts.push([e, e + 6, `The character U+${u[0].slice(1).toUpperCase()}${/[\p{L}\p{N}\p{P}\p{S}]/u.test(ch) ? ` (${ch})` : ''}.`]); }
        else if (Object.hasOwn(ESCAPES, x)) { text += JSON.parse(`"\\${x}"`); parts.push([e, e + 2, ESCAPES[x]]); }
        else bad.push([x === '' || x === '\n' ? 'The text ends with a backslash.' : `JSON does not know the escape ${code(`\\${x}`)}. Write ${code('\\\\')} for a backslash.`, e, e + len]);
        e += x === '\n' ? 1 : len;
      }
      const closed = src[e] === c;
      if (closed) e++;
      const isKey = before(i, e) === 'key';
      if (!closed) error('The text has no closing quote.', i, e);
      else if (c === "'") error('JSON needs double quotes.', i, e);
      for (const x of bad) error(...x);
      const n = isKey ? key(i, e, text) : b.add(/^https?:\/\/\S+$/.test(text) ? 'url' : 'string', i, e, `${/^https?:\/\/\S+$/.test(text) ? 'Web address, stored as text.' : text ? 'Text.' : 'Empty text.'}${place()}`)!;
      for (const [s, t, d] of parts) b.add('substitution', s, t, d, n);
      if (!isKey) lastEnd = e;
      i = e;
      continue;
    }
    let e = i + 1;
    while (e < src.length && !/[\s,:[\]{}"']/.test(src[e]) && !(src[e] === '/' && /[/*]/.test(src[e + 1] ?? ''))) e++;
    const w = src.slice(i, e);
    if (before(i, e) === 'key') {
      error(`Put the key in double quotes: ${code(`"${w}"`)}.`, i, e);
      key(i, e, w);
      i = e;
      continue;
    }
    if (w === 'true' || w === 'false') b.add('keyword', i, e, `${w === 'true' ? 'Yes' : 'No'} (boolean).${place()}`);
    else if (w === 'null') b.add('keyword', i, e, `No value.${place()}`);
    else if (NUMBER.test(w)) {
      b.add('number', i, e, `Number.${place()}`);
      const v = Number(w);
      if (!Number.isFinite(v)) warn('This number is too large for most programs.', i, e);
      else if (/^-?\d+$/.test(w) && !Number.isSafeInteger(v)) warn('JavaScript and many other programs round this number. Store long ids as text.', i, e);
    } else {
      const fix = Object.hasOwn(WORDS, w) ? WORDS[w] : undefined;
      error(fix ? `Write ${code(fix)} instead of ${code(w)}.` : /^(NaN|[+-]?Infinity)$/.test(w) ? `JSON has no ${code(w)}. Use ${code('null')} or text.` : /^-?0\d/.test(w) ? 'A number must not start with 0.' : /^\+/.test(w) ? 'A number must not start with +.' : /^[-+]?\.?\d/.test(w) ? 'This is not a number that JSON accepts.' : `Text needs double quotes: ${code(`"${w}"`)}.`, i, e);
      b.add('argument', i, e, 'Not a JSON value.', undefined, 'structural');
    }
    lastEnd = e;
    i = e;
  }
  for (const f of stack) {
    error(`This ${code(f.obj ? '{' : '[')} is never closed.`, f.open.start, f.open.end);
    f.open.explanation = `Starts ${f.obj ? 'an object' : 'an array'}.${f.open.explanation}`;
  }
  if (docs > 1 && !b.diagnostics.some(d => d.severity === 'error')) b.diagnostics.push({ severity: 'info', message: `${docs} JSON values, one after another (JSON Lines). A normal JSON file holds one value.`, start: 0, end: src.length });
  return b;
}

/** True for text that is clearly JSON and not a shell group or test. */
export function looksLikeJson(src: string): boolean {
  const s = src.trim();
  if (/^\{\s*(?:"(?:[^"\\\n]|\\.)*"|'[^'\n]*')\s*:/.test(s) || s === '{}' || /^\[\s*\{\s*"(?:[^"\\\n]|\\.)*"\s*:/.test(s)) return true;
  if (!/^\[(?=[\n"\d-])/.test(s) || !s.includes(',')) return false;
  try { JSON.parse(s); return true; } catch { return false; }
}
