/** Explains JavaScript, mostly the syntax that ES6 (2015) and later versions added, and React with JSX. The code is parsed, never run. */
import { Parser, type Options, type Token } from 'acorn';
import jsx from 'acorn-jsx';
import { Builder, code, type Out } from './builder';
import { ELEMENTS } from './html';
import { API as VUE, COMMON, FROM_VUE, MAKES_REF, OPTIONS as VUE_OPTIONS, RENAMED, mentionsVue } from './vueApi';
import { API, DIRECTIVES, EVENTS, FROM_REACT, HOOKS, SPECIAL, isComponent, isHook, jsxName } from './react';
import { MAX_DEPTH } from './script';
import { EXPORTS, FROM_SELENIUM, KEYS, METHODS as SELENIUM, mentionsSelenium } from './selenium';
import { TypeWalker, directive, hasTypeArguments, parseTs } from './ts';
import type { Confidence, SyntaxKind, SyntaxNode } from './types';

const table = (s: string) => new Map(s.trim().split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)] as const; }));

const GLOBALS = table(`
Array|Built-in object for lists.
Object|Built-in object with tools for all objects.
String|Converts to text.
Number|Converts to a number.
Boolean|Converts to true or false.
BigInt|Converts to a whole number of any size (ES2020).
Symbol|Creates a value that is always unique (ES6).
Map|Collection of keys and values; a key can be any value (ES6).
Set|Collection in which every value is there only once (ES6).
WeakMap|Like Map, but it does not keep its keys in memory (ES6).
WeakSet|Like Set, but it does not keep its values in memory (ES6).
WeakRef|Reference that does not keep an object in memory (ES2021).
Promise|Result that arrives later: it is pending, fulfilled or rejected (ES6).
Proxy|Wraps an object and controls access to it (ES6).
Reflect|Functions for basic work with objects, often used in a Proxy (ES6).
Date|Date and time.
RegExp|Regular expression.
Math|Mathematical functions and constants.
JSON|Converts between JSON text and values.
Intl|Formats numbers, dates and text for a language.
Error|Object that describes an error.
TypeError|Error: a value has the wrong type.
RangeError|Error: a value is outside the allowed range.
console|Prints messages for developers.
globalThis|The global object in every environment (ES2020).
window|The browser window and its global names.
document|The web page in a browser.
process|The running program in Node.js.
require|Loads a CommonJS module in Node.js. ES6 modules use \`import\`.
module|The current CommonJS module in Node.js.
exports|What a CommonJS module gives to others. ES6 modules use \`export\`.
fetch|Requests data from an address and returns a promise.
setTimeout|Runs a function once after a delay in milliseconds.
setInterval|Runs a function again and again.
clearTimeout|Cancels a \`setTimeout\`.
clearInterval|Stops a \`setInterval\`.
parseInt|Reads a whole number from text. Give the base as the second argument.
parseFloat|Reads a decimal number from text.
isNaN|Converts to a number and checks for NaN. \`Number.isNaN\` (ES6) does not convert.
structuredClone|Makes a deep copy.
undefined|No value was set.
NaN|Not a number. It is not equal to itself; use \`Number.isNaN\`.
Infinity|Infinity.
arguments|All arguments of a normal function. ES6 code uses \`...args\`.
eval|Runs text as code. Dangerous with text from others.
`);

const STATICS = table(`
Array.from|Makes an array from something that can be looped over (ES6).
Array.of|Makes an array from the arguments (ES6).
Array.isArray|Checks whether the value is an array.
Object.assign|Copies properties into the first object and changes it (ES6).
Object.keys|The names of the properties as an array.
Object.values|The values of the properties as an array (ES2017).
Object.entries|Pairs of name and value as an array (ES2017).
Object.fromEntries|Makes an object from pairs of name and value (ES2019).
Object.freeze|Prevents changes to the object, but not to objects inside it.
Object.is|Compares exactly; NaN equals NaN here (ES6).
Object.hasOwn|Checks whether the object itself has the property (ES2022).
Object.groupBy|Sorts items into groups (ES2024).
Number.isInteger|Checks for a whole number (ES6).
Number.isNaN|Checks for NaN without converting (ES6).
Number.isFinite|Checks for a normal number without converting (ES6).
Number.isSafeInteger|Checks for a whole number that is stored exactly (ES6).
Number.EPSILON|Smallest step above 1, for comparing decimals (ES6).
Number.MAX_SAFE_INTEGER|Largest whole number that is safe: 9007199254740991 (ES6).
Math.trunc|Removes the part after the point (ES6).
Math.sign|Gives 1, -1 or 0 (ES6).
Math.max|The largest argument.
Math.min|The smallest argument.
Math.round|Rounds to the nearest whole number.
Math.floor|Rounds down.
Math.ceil|Rounds up.
Math.random|Random number from 0 up to, but not including, 1. Not safe for passwords.
Promise.all|Waits for all promises. It fails as soon as one fails (ES6).
Promise.race|Takes the result of the first promise that ends, also when it fails (ES6).
Promise.allSettled|Waits for all promises and reports each result, also failures (ES2020).
Promise.any|Takes the first promise that succeeds (ES2021).
Promise.resolve|Makes a promise that already has this value (ES6).
Promise.reject|Makes a promise that has already failed (ES6).
JSON.parse|Reads JSON text. It throws an error when the text is not valid.
JSON.stringify|Writes a value as JSON text.
Symbol.iterator|Name of the method that makes an object work with \`for...of\` (ES6).
Symbol.asyncIterator|Name of the method that makes an object work with \`for await\` (ES2018).
Symbol.for|Gets a shared symbol by its name (ES6).
String.raw|Template text in which backslashes stay as they are (ES6).
Date.now|Milliseconds since 1970.
console.log|Prints values.
console.error|Prints an error message.
console.table|Prints a list as a table.
module.exports|What a CommonJS module gives to others. ES6 modules use \`export\`.
import.meta|Information about this module, e.g. \`import.meta.url\` (ES2020).
new.target|The class or function that was called with \`new\` (ES6).
`);

const METHODS = table(`
map|On an array: makes a new array from the result for each item.
filter|On an array: makes a new array with the items for which the function returns true.
reduce|On an array: combines all items into one value.
forEach|Calls the function for each item. It returns nothing and does not wait for \`await\`.
find|On an array: the first item for which the function returns true, or undefined (ES6).
findIndex|On an array: the position of the first match, or -1 (ES6).
findLast|On an array: the last item that matches, or undefined (ES2023).
some|On an array: true if at least one item matches.
every|On an array: true if all items match.
includes|Checks whether the value or text is in it (ES6 for text, ES2016 for arrays).
flat|On an array: puts the items of inner arrays into one array (ES2019).
flatMap|Like \`map\`, then flattens one level (ES2019).
fill|On an array: sets items to one value (ES6).
at|Item at this position; a negative number counts from the end (ES2022).
push|Adds items at the end and changes the array.
pop|Removes the last item and changes the array.
shift|Removes the first item and changes the array.
unshift|Adds items at the start and changes the array.
slice|Copies a part.
splice|Removes or inserts items and changes the array.
sort|Sorts and changes the array. Without a function it compares as text.
toSorted|Makes a sorted copy (ES2023).
reverse|Reverses the order and changes the array.
join|Joins the items into one text.
concat|Joins arrays or texts into a new one.
split|Splits text into an array.
startsWith|Checks how the text starts (ES6).
endsWith|Checks how the text ends (ES6).
repeat|Repeats the text (ES6).
padStart|Fills the text at the start up to a length (ES2017).
padEnd|Fills the text at the end up to a length (ES2017).
trim|Removes spaces at both ends.
replace|Replaces the first match, or all with the flag \`g\`.
replaceAll|Replaces every match (ES2021).
toUpperCase|Changes to capital letters.
toLowerCase|Changes to small letters.
matchAll|All matches of a regular expression, with groups (ES2020).
then|Runs the function when the promise has its result. It returns a new promise.
catch|Runs the function when the promise fails.
finally|Runs the function when the promise ends, in both cases (ES2018).
set|On a Map: stores a value under a key.
has|On a Map or Set: checks whether it is there.
add|On a Set: adds a value.
entries|Pairs of key and value, for \`for...of\`.
next|On an iterator or generator: continues to the next value.
length|Number of items or characters.
size|On a Map or Set: number of entries.
bind|Makes a function with a fixed \`this\`.
json|On a response of \`fetch\`: reads the body as JSON and returns a promise.
`);

const BINARY = table(`
===|Equal in value and type.
!==|Not equal in value or type.
==|Equal after converting types.
!=|Not equal after converting types.
<|Less than.
>|Greater than.
<=|Less than or equal.
>=|Greater than or equal.
+|Adds numbers, or joins text when one side is text.
-|Subtracts.
*|Multiplies.
/|Divides.
%|Remainder of a division.
**|Power: \`2 ** 3\` is 8 (ES2016).
&&|And: the right side is used only when the left side is truthy.
??|The right side is used only when the left side is null or undefined (ES2020).
in|Checks whether the object has this property.
instanceof|Checks whether the object was made by this class.
&|Bitwise and.
^|Bitwise exclusive or.
<<|Shifts bits to the left.
>>|Shifts bits to the right and keeps the sign.
>>>|Shifts bits to the right and fills with zeros.
`);
BINARY.set('||', 'Or: the right side is used when the left side is falsy, also for 0 and empty text.');
BINARY.set('|', 'Bitwise or.');

const ASSIGN = table(`
=|Assigns the value.
+=|Adds to the variable, or appends text.
-=|Subtracts from the variable.
*=|Multiplies the variable.
/=|Divides the variable.
%=|Stores the remainder.
**=|Raises the variable to a power (ES2016).
??=|Assigns only when the variable is null or undefined (ES2021).
&&=|Assigns only when the variable is truthy (ES2021).
`);
ASSIGN.set('||=', 'Assigns only when the variable is falsy (ES2021).');

const UNARY = table(`
!|Not: turns true into false and the other way round.
-|Negative number.
+|Converts to a number.
~|Inverts all bits.
typeof|Gives the type as text, e.g. \`"string"\`.
void|Evaluates the value and gives undefined.
delete|Removes a property from an object.
`);

/** Used only when the code cannot be parsed, so the context is not known. */
const WORDS = table(`
const|Declares a constant (ES6).
let|Declares a variable for this block (ES6).
var|Declares a variable the old way.
function|Function.
class|Class (ES6).
extends|Names the parent class (ES6).
import|Loads from a module (ES6).
export|Gives something to other modules (ES6).
async|Marks an asynchronous function (ES2017).
await|Waits for a promise (ES2017).
yield|Gives out a value of a generator (ES6).
return|Ends the function and gives back a value.
if|Condition.
else|Runs when the condition is false.
for|Loop.
while|Loop.
do|Loop.
switch|Chooses between cases.
case|One case.
default|Default.
break|Leaves the loop or switch.
continue|Goes to the next round of the loop.
new|Creates an object.
this|The current object.
super|The parent class (ES6).
try|Runs code that may fail.
catch|Handles an error.
finally|Runs in every case.
throw|Reports an error.
typeof|Gives the type as text.
instanceof|Checks the class.
in|Checks for a property.
of|Values of a \`for...of\` loop (ES6).
true|Boolean true.
false|Boolean false.
null|No value, on purpose.
=>|Arrow function (ES6).
...|Spread or rest (ES6).
`);

// Acorn nodes differ in every type, so they are read dynamically.
type N = any;
export interface Note { s: number; e: number; kind: SyntaxKind; text: string; conf: Confidence }

const OPTIONS: Options = { ecmaVersion: 'latest', allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true, allowHashBang: true };
const JsxParser = Parser.extend(jsx());
const DECLARES: Record<string, string> = { const: 'Constant', let: 'Variable', var: 'Variable', function: 'Function', class: 'Class', import: 'Imported name', parameter: 'Parameter', error: 'Error', using: 'Constant', 'await using': 'Constant', enum: 'Enum', namespace: 'Namespace' };

export function looksLikeJs(src: string): boolean {
  return /^\s*(\/\/|\/\*)/.test(src) && /\b(const|let|function|import|class)\b/.test(src)
    || /^\s*(export\s+)?(const|let|var)\s+([\w$]+|\{[^}]*\}|\[[^\]]*\])\s+=\s/.test(src)
    // Bash has `function name() {` too, so an empty list of parameters is not enough.
    || /^\s*((export\s+(default\s+)?|async\s+)+function\b|function\s*\*?\s*[\w$]*\s*\(\s*[\w${[][^)]*\)\s*\{)/.test(src)
    || /^\s*(export\s+(default\s+)?)?class\s+[A-Z][\w$]*(\s+extends\s+[\w$.]+)?\s*\{/.test(src)
    || /^\s*import\s+([\w${},*\s]+\s+from\s+)?['"][^'"]+['"]/.test(src)
    || /^\s*await\s+[\w$]+(\.[\w$]+)*\(/.test(src)
    || /^\s*export\s+(\{|\*|default\s)/.test(src)
    || looksLikeTs(src);
}
/** TypeScript that does not also look like plain JavaScript. */
export function looksLikeTs(src: string): boolean {
  src = src.slice(0, 4000).replace(/^(\s+|\/\/[^\n]*|\/\*[^]*?\*\/)+/, '');
  return /^\s*(export\s+)?(const|let|var)\s+([\w$]+|\{[^}]*\}|\[[^\]]*\])!?\s*:\s*[\w$[{('"`]/.test(src)
    || /^\s*(export\s+(default\s+)?)?(declare\s+)?interface\s+[A-Za-z_$][\w$]*\s*(<[^{}]*>\s*)?(extends\s[^{}]+)?\{/.test(src)
    || /^\s*(export\s+)?(declare\s+)?type\s+[A-Za-z_$][\w$]*\s*(<[^{};]*>\s*)?=(?!=)/.test(src)
    // PowerShell has enums too, but without commas.
    || /^\s*(export\s+)?(declare\s+)?(const\s+)?enum\s+[A-Za-z_$][\w$]*\s*\{\s*[\w$'"-]+\s*(=[^,\n}]+)?[,}]/.test(src)
    || /^\s*(export\s+)?declare\s+(const|let|var|function|class|abstract|module|namespace|global)\b/.test(src)
    || /^\s*(export\s+)?namespace\s+[\w$.]+\s*\{/.test(src)
    || /^\s*(export\s+(default\s+)?)?(abstract\s+)?class\s+[A-Z][\w$]*\s*(<[^{}]*>\s*)?((extends|implements)\s[^{}]+)?\{/.test(src)
    || /^\s*(export\s+(default\s+)?)?(async\s+)?function\s*\*?\s*[\w$]+\s*(<[^(){}]*>\s*\(|\(\s*\)\s*:\s*\w|\(\s*[\w$]+\s*\??\s*:\s*[\w$[{('"])/.test(src)
    || /^\s*import\s+type\s+([\w$]+|\{[^}]*\}|\*\s+as\s+[\w$]+)\s+from\s+['"]/.test(src) || /^\s*export\s+type\s+(\{|\*)/.test(src)
    || /^\s*@[A-Z][\w$]*(\([^@]{0,2000}?\))?\s*(export\s+(default\s+)?)?(abstract\s+)?class\s/.test(src);
}

export function javascript(src: string, vue = false): Out {
  const b = new Builder(src);
  const notes: Note[] = [];
  let tokens: Token[] = [];
  const comment = (_block: boolean, text: string, s: number, e: number) => { notes.push({ s, e, kind: 'comment', text: directive(text) ?? 'Comment: ignored.', conf: 'verified' }); };
  let tree: N;
  let failure: { message: string; pos: number } | undefined;
  const ts = () => {
    const r = parseTs(src, OPTIONS, () => { tokens = []; notes.length = 0; return { onToken: tokens, onComment: comment }; });
    tree = r.tree;
    if (r.failure && (!failure || r.failure.pos > failure.pos)) failure = r.failure;
  };
  if (hasTypeArguments(src)) { ts(); failure = undefined; }
  if (!tree) for (const sourceType of ['module', 'script'] as const) {
    tokens = []; notes.length = 0;
    try { tree = JsxParser.parse(src, { ...OPTIONS, sourceType, onToken: tokens, onComment: comment }); break; } catch (e) {
      const at = (e as { pos?: number }).pos;
      failure ??= at === undefined ? { message: 'The code is nested too deeply.', pos: 0 } : { message: `${(e as Error).message.replace(/ \(\d+:\d+\)$/, '')}.`, pos: at };
    }
  }
  if (!tree) ts();
  if (tree) {
    try { new Walker(src, b, tokens, notes, vue || mentionsVue(src)).program(tree); } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      b.error('The code is nested too deeply.', 0, src.length);
      notes.length = 0;
    }
  } else {
    notes.length = 0;
    b.error(failure!.message, Math.min(failure!.pos, Math.max(src.length - 1, 0)), Math.min(failure!.pos + 1, src.length));
    lexical(src, notes, comment);
  }
  build(b, notes);
  return b;
}

/** Explains single words when the code has an error. */
function lexical(src: string, notes: Note[], onComment: (b: boolean, t: string, s: number, e: number) => void) {
  let last = 0;
  try {
    for (const t of JsxParser.tokenizer(src, { ...OPTIONS, sourceType: 'module', onComment })) {
      const raw = src.slice(t.start, t.end);
      last = t.end;
      const word = WORDS.get(raw);
      if (word) notes.push({ s: t.start, e: t.end, kind: raw === '=>' || raw === '...' ? 'operator' : 'keyword', text: word, conf: 'structural' });
      else if (/^["']/.test(raw)) notes.push({ s: t.start, e: t.end, kind: 'string', text: 'Text.', conf: 'structural' });
      else if (/^\d/.test(raw)) notes.push({ s: t.start, e: t.end, kind: 'number', text: 'Number.', conf: 'structural' });
      else if (/^[\p{L}$_#]/u.test(raw)) notes.push({ s: t.start, e: t.end, kind: 'identifier', text: 'Name.', conf: 'structural' });
    }
  } catch {
    notes.push({ s: last, e: src.length, kind: 'unknown', text: 'Not valid JavaScript from here on.', conf: 'structural' });
  }
}

/** Turns ranges into a tree: a range inside another one becomes its child. */
export function build(b: Builder, notes: Note[]) {
  notes.sort((x, y) => x.s - y.s || y.e - x.e);
  const open: { node: SyntaxNode; e: number }[] = [];
  let last = -1, lastEnd = -1;
  for (const n of notes) {
    if (n.s === last && n.e === lastEnd) continue;
    last = n.s; lastEnd = n.e;
    while (open.length && open[open.length - 1].e <= n.s) open.pop();
    if (open.length >= MAX_DEPTH) continue;
    const node = b.add(n.kind, n.s, n.e, n.text, open[open.length - 1]?.node, n.conf);
    if (node) open.push({ node, e: n.e });
  }
}

export class Walker {
  /** How each name was declared; undefined when it was declared more than once. */
  readonly names = new Map<string, string | undefined>();
  private ts = new TypeWalker(this);
  /** Names imported from React: local name → name in React. */
  private react = new Map<string, string>();
  /** State variables from useState and useReducer, and the functions that change them. */
  private state = new Map<string, string>();
  /** Whether the code uses Selenium, the names from its package, and the values of all variables. */
  private selenium = false;
  private fromSelenium = new Map<string, string>();
  private values = new Map<string, N>();
  /** Names imported from Vue, and how the variables of the script were made: with `ref`, `reactive`, `defineProps`... */
  private fromVue = new Map<string, string>();
  private made = new Map<string, { by: string; init: N }>();
  constructor(readonly src: string, readonly b: Builder, private tokens: Token[], private notes: Note[], private vue = false) {}

  program(t: N) {
    this.selenium = mentionsSelenium(this.src);
    this.collect(t);
    if (this.src.startsWith('#!')) this.note(0, this.b.lineEnd(0), 'comment', 'Shebang: tells the system which program runs this file.');
    this.all(t.body);
    if (!this.vue || this.react.size) this.rules(t);
    if (this.selenium) this.seleniumRules(t);
  }

  note(s: number, e: number, kind: SyntaxKind, text: string, conf: Confidence = 'verified') { this.notes.push({ s, e, kind, text, conf }); }
  raw(n: N) { return this.src.slice(n.start, n.end); }
  /** Marks the first token with this text at or after a position. */
  mark(from: number, word: string, kind: SyntaxKind, text: string) {
    let lo = 0, hi = this.tokens.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.tokens[m].start < from) lo = m + 1; else hi = m; }
    for (let i = lo; i < this.tokens.length; i++) {
      const t = this.tokens[i];
      if (t.end - t.start === word.length && this.src.startsWith(word, t.start)) { this.note(t.start, t.end, kind, text); return t.end; }
    }
    return from;
  }
  private keyword(n: N, word: string, text: string) { this.note(n.start, n.start + word.length, 'keyword', text); }
  private all(list: N[]) { for (const n of list) if (n) this.visit(n); }

  /** Finds declared names first, because functions can be used before their declaration. */
  private collect(root: N) {
    const declare = (p: N, how: string): void => {
      if (!p) return;
      switch (p.type) {
        // Overloads declare the same function several times.
        case 'Identifier': this.names.set(p.name, this.names.has(p.name) && !(how === 'function' && this.names.get(p.name) === how) ? undefined : how); break;
        case 'TSParameterProperty': declare(p.parameter, how); break;
        case 'ObjectPattern': p.properties.forEach((x: N) => declare(x.type === 'RestElement' ? x : x.value, how)); break;
        case 'ArrayPattern': p.elements.forEach((x: N) => declare(x, how)); break;
        case 'AssignmentPattern': declare(p.left, how); break;
        case 'RestElement': declare(p.argument, how); break;
      }
    };
    const stack: N[] = [root];
    while (stack.length) {
      const n = stack.pop();
      this.ts.collect(n);
      if (n.type === 'ImportDeclaration' && FROM_REACT.test(n.source.value)) {
        for (const s of n.specifiers) this.react.set(s.local.name, s.type === 'ImportSpecifier' ? s.imported.name ?? s.imported.value : n.source.value.startsWith('react-dom') ? 'ReactDOM' : 'React');
      }
      if (this.vue) {
        if (n.type === 'ImportDeclaration' && FROM_VUE.test(n.source.value)) for (const s of n.specifiers) if (s.type === 'ImportSpecifier') this.fromVue.set(s.local.name, s.imported.name ?? s.imported.value);
        if (n.type === 'VariableDeclarator' && n.init?.type === 'CallExpression' && n.init.callee.type === 'Identifier') {
          const inner = n.init.callee.name === 'withDefaults' ? 'defineProps' : n.init.callee.name;
          if (n.id.type === 'Identifier') this.made.set(n.id.name, { by: inner, init: n.init });
          else if (n.id.type === 'ObjectPattern' && inner === 'reactive') this.b.warn('Values that are taken out of a reactive object do not follow its changes. Use `toRefs(...)`.', n.id.start, n.id.end);
        }
      }
      if (n.type === 'VariableDeclarator' && n.id.type === 'ArrayPattern' && /^(React\.)?use(State|Reducer)$/.test(n.init?.callee ? this.raw(n.init.callee) : '')) {
        const [value, change] = n.id.elements;
        if (value?.type === 'Identifier') this.state.set(value.name, change?.type === 'Identifier' ? change.name : '');
      }
      if (this.selenium) {
        if (n.type === 'ImportDeclaration' && FROM_SELENIUM.test(n.source.value)) for (const s of n.specifiers) this.fromSelenium.set(s.local.name, s.type === 'ImportSpecifier' ? s.imported.name ?? s.imported.value : '*');
        if (n.type === 'VariableDeclarator' && n.init?.type === 'CallExpression' && n.init.callee.name === 'require' && FROM_SELENIUM.test(n.init.arguments[0]?.value)) {
          if (n.id.type === 'Identifier') this.fromSelenium.set(n.id.name, '*');
          else for (const p of n.id.properties ?? []) if (p.value?.type === 'Identifier') this.fromSelenium.set(p.value.name, p.key.name);
        } else if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init) this.values.set(n.id.name, n.init);
        if (n.type === 'AssignmentExpression' && n.operator === '=' && n.left.type === 'Identifier' && !this.values.has(n.left.name)) this.values.set(n.left.name, n.right);
        if (n.type === 'ForOfStatement' && n.left.declarations?.[0]?.id.type === 'Identifier') this.values.set(n.left.declarations[0].id.name, { type: 'ItemOf', list: n.right });
      }
      if (n.type === 'VariableDeclaration') n.declarations.forEach((d: N) => declare(d.id, n.kind));
      else if (n.type === 'FunctionDeclaration' || n.type === 'TSDeclareFunction') declare(n.id, 'function');
      else if (n.type === 'TSEnumDeclaration') declare(n.id, 'enum');
      else if (n.type === 'TSModuleDeclaration' && !n.global) declare(n.id, 'namespace');
      else if (n.type === 'TSImportEqualsDeclaration') declare(n.id, 'import');
      else if (n.type === 'ClassDeclaration') declare(n.id, 'class');
      else if (/^Import.*Specifier$/.test(n.type)) declare(n.local, 'import');
      else if (n.type === 'CatchClause') declare(n.param, 'error');
      if (n.params) n.params.forEach((p: N) => declare(p, 'parameter'));
      for (const v of Object.values(n)) {
        if (Array.isArray(v)) { for (const x of v) if (x && typeof (x as N).type === 'string') stack.push(x); }
        else if (v && typeof (v as N).type === 'string') stack.push(v);
      }
    }
  }

  /** Names that get a value: declarations, parameters and destructuring. */
  pattern(p: N, text: string) {
    if (!p) return;
    for (const d of p.decorators ?? []) this.visit(d);
    // The range of a name with a type includes the type.
    const end = p.type === 'Identifier' && this.src.startsWith(p.name, p.start) ? p.start + p.name.length : p.typeAnnotation?.start ?? p.end;
    if (p.typeAnnotation) this.ts.annotation(p);
    switch (p.type) {
      case 'Identifier':
        this.note(p.start, end, p.name === 'this' ? 'keyword' : 'identifier', p.name === 'this' ? 'Not a real parameter: tells the type of `this` in the function.' : text);
        if (p.optional) this.ts.optional(end, 'it can be left out, and is then undefined');
        break;
      case 'TSParameterProperty':
        this.ts.classMember(p, p.start);
        this.pattern(p.parameter, 'Parameter that also becomes a field of the object.'); break;
      case 'ObjectPattern':
        this.note(p.start, end, 'argument', 'Destructuring: takes properties out of an object (ES6).');
        for (const x of p.properties) {
          if (x.type === 'RestElement') { this.rest(x, 'an object with the remaining properties (ES2018)', text); continue; }
          const target = x.value.type === 'AssignmentPattern' ? x.value.left : x.value;
          if (x.shorthand) { this.note(target.start, target.end, 'identifier', `Takes the property ${code(target.name)} into a variable with the same name.`); if (x.value !== target) this.fallback(x.value); continue; }
          if (x.computed) this.visit(x.key); else this.note(x.key.start, x.key.end, 'identifier', target.type === 'Identifier' ? `Takes the property ${code(this.raw(x.key))} and calls it ${code(target.name)}.` : `Takes from the property ${code(this.raw(x.key))}.`);
          this.pattern(x.value, target.type === 'Identifier' && !x.computed ? `New name for ${code(this.raw(x.key))}.` : text);
        }
        break;
      case 'ArrayPattern':
        this.note(p.start, end, 'argument', 'Destructuring: takes items out of an array by position (ES6).');
        p.elements.forEach((x: N, i: number) => { if (x?.type === 'RestElement') this.rest(x, 'an array with the remaining items', text); else this.pattern(x, `Item ${i + 1} of the array.`); });
        break;
      case 'AssignmentPattern': this.pattern(p.left, text); this.fallback(p); break;
      case 'RestElement': this.rest(p, 'an array with all remaining arguments', text); break;
      default: this.visit(p);
    }
  }
  private fallback(p: N) { this.mark(p.left.end, '=', 'operator', 'Default value: used when the value is missing or undefined (ES6).'); this.ts.fits(p.left.typeAnnotation, p.right); this.visit(p.right); }
  private rest(p: N, what: string, text: string) { this.note(p.start, p.start + 3, 'operator', `Rest: makes ${what}${what.includes('(ES') ? '' : ' (ES6)'}.`); this.pattern(p.argument, text); }

  fn(n: N, start: number, name?: string) {
    if (n.async) this.mark(start, 'async', 'keyword', 'Asynchronous: the function returns a promise, and `await` works inside (ES2017).');
    this.ts.generics(n.typeParameters);
    for (const p of n.params) this.pattern(p, name === 'set' ? 'New value.' : 'Parameter.');
    this.ts.order(n.params);
    if (n.returnType) this.visit(n.returnType);
    this.visit(n.body);
  }

  private property(x: N) {
    if (x.type === 'SpreadElement') { this.note(x.start, x.start + 3, 'operator', 'Spread: copies all properties of the object into this one (ES2018).'); this.visit(x.argument); return; }
    const key = code(this.raw(x.key));
    if (x.shorthand) { this.note(x.start, x.end, 'identifier', `Shorthand for ${code(`${this.raw(x.key)}: ${this.raw(x.key)}`)} (ES6).`); return; }
    if (x.kind !== 'init') this.keyword(x, x.kind, x.kind === 'get' ? 'Getter: runs when the property is read.' : 'Setter: runs when the property is assigned.');
    if (x.method && x.value.generator) this.mark(x.start, '*', 'operator', 'Generator method: gives out values one by one with `yield` (ES6).');
    if (x.computed) { this.mark(x.start, '[', 'operator', 'Computed name: the value in brackets becomes the name of the property (ES6).'); this.visit(x.key); }
    else this.note(x.key.start, x.key.end, 'identifier', x.method ? `Method ${key}, in the short form (ES6).` : `Property ${key}.`);
    if (x.method || x.kind !== 'init') this.fn(x.value, x.start, x.kind); else this.visit(x.value);
    if (x.value.type === 'ArrowFunctionExpression' && this.usesThis(x.value.body)) this.b.warn(`\`this\` in an arrow function is not this object. Write ${code(`${this.raw(x.key)}() { ... }`)} instead.`, x.value.start, x.value.end);
  }

  /** Whether `this` is used, not counting inner functions with their own `this`. */
  private usesThis(root: N): boolean {
    const stack: N[] = [root];
    while (stack.length) {
      const n = stack.pop();
      if (n.type === 'ThisExpression') return true;
      if (/^(Function|Class)/.test(n.type)) continue;
      for (const v of Object.values(n)) {
        if (Array.isArray(v)) { for (const x of v) if (x && typeof (x as N).type === 'string') stack.push(x); }
        else if (v && typeof (v as N).type === 'string') stack.push(v);
      }
    }
    return false;
  }

  private klass(n: N) {
    for (const d of n.decorators ?? []) this.visit(d);
    const from = n.decorators?.at(-1)?.end ?? n.start;
    if (n.declare) this.mark(from, 'declare', 'keyword', 'Tells that the class exists elsewhere; it makes no code.');
    if (n.abstract) this.mark(from, 'abstract', 'keyword', 'Abstract class: no object can be made from it, only from classes that extend it.');
    this.mark(from, 'class', 'keyword', 'Class: a plan for objects with the same methods (ES6).');
    if (n.id) this.note(n.id.start, n.id.end, 'identifier', 'Name of the class.');
    this.ts.generics(n.typeParameters);
    if (n.superClass) { this.mark(n.id?.end ?? n.start, 'extends', 'keyword', 'The class gets everything from this parent class (ES6).'); this.visit(n.superClass); this.ts.args(n.superTypeArguments ?? n.superTypeParameters); }
    if (n.implements?.length) { this.mark((n.superTypeArguments ?? n.superTypeParameters ?? n.superClass ?? n.typeParameters ?? n.id)?.end ?? n.start, 'implements', 'keyword', 'Checks that the class has everything that these types ask for. It adds nothing to the class.'); this.all(n.implements); }
    for (const m of n.body.body) {
      if (m.type === 'StaticBlock') { this.keyword(m, 'static', 'Static block: runs once when the class is created (ES2022).'); this.all(m.body); continue; }
      if (m.type === 'TSIndexSignature') { this.visit(m); continue; }
      for (const d of m.decorators ?? []) this.visit(d);
      const at = m.decorators?.at(-1)?.end ?? m.start;
      this.ts.classMember(m, at);
      if (m.static) this.mark(at, 'static', 'keyword', 'Belongs to the class itself, not to its objects.');
      const priv = m.key.type === 'PrivateIdentifier';
      if (m.kind === 'get' || m.kind === 'set') this.mark(at, m.kind, 'keyword', m.kind === 'get' ? 'Getter: runs when the property is read.' : 'Setter: runs when the property is assigned.');
      if (m.value?.generator && m.type === 'MethodDefinition') this.mark(at, '*', 'operator', 'Generator method: gives out values one by one with `yield` (ES6).');
      if (m.computed) { this.mark(at, '[', 'operator', 'Computed name: the value in brackets becomes the name (ES6).'); this.visit(m.key); }
      else if (m.kind === 'constructor') {
        this.note(m.key.start, m.key.end, 'keyword', 'Runs when an object is created with `new`.');
        if (n.superClass && m.value.body && !/\bsuper\s*\(/.test(this.raw(m.value))) this.b.error('A class with `extends` must call `super()` in its constructor before it uses `this`.', m.key.start, m.key.end);
      } else this.note(m.key.start, m.key.end, 'identifier', `${priv ? 'Private ' : ''}${m.type === 'MethodDefinition' ? 'method' : 'field'}${priv ? ': only code inside the class can use it (ES2022)' : m.type === 'MethodDefinition' ? ' of the class' : ': every object gets it (ES2022)'}.`.replace(/^./, c => c.toUpperCase()));
      if (m.optional) this.ts.optional(m.key.end, 'the object may not have it');
      if (m.definite) this.mark(m.key.end, '!', 'operator', 'Says that the field gets a value before it is used. Nothing checks this.');
      if (m.typeAnnotation) this.visit(m.typeAnnotation);
      this.ts.fits(m.typeAnnotation, m.value);
      if (m.type === 'MethodDefinition') this.fn(m.value, at, m.kind);
      else if (m.value) { this.mark(m.typeAnnotation?.end ?? m.key.end, '=', 'operator', 'Start value.'); this.visit(m.value); }
    }
  }

  private callee(n: N, call: boolean) {
    if (n.type === 'Identifier') {
      const react = this.fromReact(n.name, true) ?? this.seleniumName(n.name);
      if (!this.names.has(n.name) && !GLOBALS.has(n.name)) this.ts.onlyType(n);
      if (react) this.note(n.start, n.end, 'program', react);
      else if (this.vue && isHook(n.name)) this.note(n.start, n.end, 'program', `Composable ${code(n.name)}: a function that uses Vue${this.names.has(n.name) ? '' : ', defined outside this code'}.`, 'structural');
      else if (isHook(n.name) && n.name !== 'use') this.note(n.start, n.end, 'program', `Own hook ${code(n.name)}: a function that uses other hooks${this.names.has(n.name) ? '' : ', defined outside this code'}.`, 'structural');
      else if (!this.names.has(n.name) && GLOBALS.has(n.name)) this.visit(n);
      else this.note(n.start, n.end, 'program', `${call ? 'Calls' : 'Creates an object of'} ${code(n.name)}${this.names.has(n.name) ? '' : ', which is defined outside this code'}.`, this.names.has(n.name) ? 'verified' : 'structural');
    } else this.visit(n, call);
  }

  private test(t: N) {
    this.wantsValue(t);
    if (t.type === 'AssignmentExpression' && t.operator === '=' && !this.src.slice(0, t.start).endsWith('((')) this.b.warn('This assigns a value. Use `===` to compare.', t.start, t.end);
    this.visit(t);
  }

  visit(n: N, called = false): void {
    if (!n) return;
    const { b } = this;
    switch (n.type) {
      // Statements
      case 'ExpressionStatement':
        if (n.directive) { this.note(n.expression.start, n.expression.end, 'keyword', n.directive === 'use strict' ? 'Strict mode: more mistakes become errors. Modules and classes are always strict (ES6).' : DIRECTIVES.get(n.directive) ?? 'Directive for the tool that reads this file.', n.directive === 'use strict' || DIRECTIVES.has(n.directive) ? 'verified' : 'structural'); return; }
        this.visit(n.expression); return;
      case 'VariableDeclaration': {
        const at = n.declare ? this.mark(n.start, 'declare', 'keyword', 'Tells that the name exists elsewhere; it makes no code.') : n.start;
        if (n.kind === 'await using') this.mark(at, 'await', 'keyword', 'Waits until the value is closed.');
        if (/using$/.test(n.kind)) this.mark(at, 'using', 'keyword', 'Constant that is closed at the end of the block, also after an error.');
        else this.mark(at, n.kind, 'keyword', n.kind === 'const' ? 'Constant: the name cannot be assigned again, but the content of an object or array can still change. It is valid in this block (ES6).'
          : n.kind === 'let' ? 'Variable that can be assigned again. It is valid only in this block (ES6).' : 'Old way to declare a variable. It is valid in the whole function; prefer `let` or `const`.');
        for (const d of n.declarations) {
          if (d.id.type === 'ArrayPattern' && d.id.elements[0]?.type === 'Identifier' && this.state.has(d.id.elements[0].name)) {
            const [value, change] = d.id.elements;
            this.note(d.id.start, d.id.typeAnnotation?.start ?? d.id.end, 'argument', 'Destructuring: takes both results of the hook (ES6).');
            this.note(value.start, value.end, 'identifier', 'The current state. It stays the same during one render.');
            if (change?.type === 'Identifier') this.note(change.start, change.end, 'identifier', d.init && /Reducer$/.test(this.raw(d.init.callee)) ? 'Function that sends an action to the reducer. React then renders again.' : 'Function that sets the state. React then renders again.');
            if (d.id.typeAnnotation) this.visit(d.id.typeAnnotation);
          } else this.pattern(d.id, n.kind === 'const' ? 'Name of the constant.' : 'Name of the variable.');
          if (d.definite) this.mark(d.id.start, '!', 'operator', 'Says that the variable gets a value before it is used. Nothing checks this.');
          this.ts.fits(d.id.typeAnnotation, d.init);
          if (this.vue && d.id.type === 'ObjectPattern' && d.init?.type === 'Identifier' && this.madeBy(d.init.name) === 'reactive') b.warn(`Values that are taken out of a reactive object do not follow its changes. Write ${code(`toRefs(${d.init.name})`)}.`, d.id.start, d.init.end);
          if (d.init) { this.mark(d.id.end, '=', 'operator', 'Assigns the value.'); this.visit(d.init); }
        }
        return;
      }
      case 'FunctionDeclaration': case 'FunctionExpression':
        this.mark(n.start, 'function', 'keyword', `Function${n.type === 'FunctionDeclaration' ? '. It can be called before this line' : ' as a value. It has its own `this`'}.`);
        if (n.generator) this.mark(n.start, '*', 'operator', 'Generator: gives out values one by one with `yield` (ES6).');
        if (n.id) this.note(n.id.start, n.id.end, 'identifier', 'Name of the function.');
        this.fn(n, n.start); return;
      case 'ClassDeclaration': case 'ClassExpression': this.klass(n); return;
      case 'ReturnStatement': this.keyword(n, 'return', n.argument ? 'Ends the function and gives back this value.' : 'Ends the function.'); this.visit(n.argument); return;
      case 'IfStatement':
        this.keyword(n, 'if', 'Runs the next part only when the condition is truthy.'); this.test(n.test); this.visit(n.consequent);
        if (n.alternate) { this.mark(n.consequent.end, 'else', 'keyword', 'Runs when the condition is falsy.'); this.visit(n.alternate); }
        return;
      case 'ForStatement': this.keyword(n, 'for', 'Loop with start, condition and step.'); this.visit(n.init); this.visit(n.test); this.visit(n.update); this.visit(n.body); return;
      case 'ForOfStatement': case 'ForInStatement': {
        const of = n.type === 'ForOfStatement';
        this.keyword(n, 'for', of ? 'Loop over the values of an array, text, Map, Set or other iterable (ES6).' : 'Loop over the property names of an object.');
        if (n.await) this.mark(n.start, 'await', 'keyword', 'Waits for each value (ES2018).');
        this.visit(n.left);
        this.mark(n.left.end, of ? 'of' : 'in', 'keyword', of ? 'Takes each value (ES6).' : 'Takes each name, as text. For the values of an array use `of`.');
        if (!of && n.right.type === 'ArrayExpression') b.warn('`for...in` gives the positions of an array as text, not its values. Use `for...of`.', n.left.start, n.right.end);
        this.visit(n.right); this.visit(n.body); return;
      }
      case 'WhileStatement': this.keyword(n, 'while', 'Repeats while the condition is truthy.'); this.test(n.test); this.visit(n.body); return;
      case 'DoWhileStatement': this.keyword(n, 'do', 'Runs once, then repeats while the condition is truthy.'); this.visit(n.body); this.mark(n.body.end, 'while', 'keyword', 'Condition for the next round.'); this.test(n.test); return;
      case 'SwitchStatement':
        this.keyword(n, 'switch', 'Compares the value with each case (like `===`).'); this.visit(n.discriminant);
        for (const c of n.cases) { this.keyword(c, c.test ? 'case' : 'default', c.test ? 'Runs from here when the value is equal.' : 'Runs when no case fits.'); this.visit(c.test); this.all(c.consequent); }
        return;
      case 'BreakStatement': this.keyword(n, 'break', 'Leaves the loop or switch.'); return;
      case 'ContinueStatement': this.keyword(n, 'continue', 'Goes to the next round of the loop.'); return;
      case 'ThrowStatement': this.keyword(n, 'throw', 'Reports an error. The code stops here unless a `catch` handles it.'); this.visit(n.argument); return;
      case 'TryStatement':
        this.keyword(n, 'try', 'Runs code that may fail.'); this.visit(n.block);
        if (n.handler) { this.keyword(n.handler, 'catch', `Runs when an error happens${n.handler.param ? '' : '. The name of the error can be left out (ES2019)'}.`); this.pattern(n.handler.param, 'The error.'); this.ts.caught(n.handler.param); this.visit(n.handler.body); }
        if (n.finalizer) { this.mark((n.handler ?? n.block).end, 'finally', 'keyword', 'Runs in every case, with or without an error.'); this.visit(n.finalizer); }
        return;
      case 'BlockStatement': this.all(n.body); return;
      case 'LabeledStatement': this.note(n.label.start, n.label.end, 'identifier', 'Label for `break` or `continue`.'); this.visit(n.body); return;
      case 'DebuggerStatement': this.keyword(n, 'debugger', 'Stops here when developer tools are open.'); return;
      case 'WithStatement': this.keyword(n, 'with', 'Old and not allowed in strict mode. Do not use it.'); this.visit(n.object); this.visit(n.body); return;
      case 'EmptyStatement': return;

      // Modules
      case 'ImportDeclaration': {
        this.keyword(n, 'import', n.specifiers.length ? 'Loads names from another module (ES6).' : 'Runs another module without taking names from it (ES6).');
        if (n.importKind === 'type') this.mark(n.start, 'type', 'keyword', 'Loads only types. The line disappears when the code is compiled.');
        for (const s of n.specifiers) {
          if (s.importKind === 'type') this.mark(s.start, 'type', 'keyword', 'Loads only the type.');
          if (s.type === 'ImportDefaultSpecifier') this.note(s.start, s.end, 'identifier', 'Name for the default export of the module.');
          else if (s.type === 'ImportNamespaceSpecifier') { this.note(s.start, s.start + 1, 'operator', 'Everything that the module exports, as one object.'); this.note(s.local.start, s.local.end, 'identifier', 'Name of that object.'); }
          else if (s.imported.start === s.local.start) this.note(s.local.start, s.local.end, 'identifier', `Takes the export ${code(this.raw(s.local))}.${this.fromReact(s.local.name) ? ` ${this.fromReact(s.local.name)}` : this.seleniumName(s.local.name) ? ` ${this.seleniumName(s.local.name)}` : ''}`);
          else { this.note(s.imported.start, s.imported.end, 'identifier', `Takes the export ${code(this.raw(s.imported))}.`); this.mark(s.imported.end, 'as', 'keyword', 'Gives it another name here.'); this.note(s.local.start, s.local.end, 'identifier', 'Name in this file.'); }
        }
        if (n.specifiers.length) this.mark(n.specifiers.at(-1).end, 'from', 'keyword', 'Names the module.');
        this.source(n.source); this.attributes(n); return;
      }
      case 'ExportNamedDeclaration':
        this.keyword(n, 'export', n.source ? 'Passes on exports of another module (ES6).' : 'Makes these names available to other modules (ES6).');
        if (n.exportKind === 'type' && !n.declaration) this.mark(n.start, 'type', 'keyword', 'Passes on only types.');
        this.visit(n.declaration);
        for (const s of n.specifiers) {
          if (s.exportKind === 'type') this.mark(s.start, 'type', 'keyword', 'Passes on only the type.');
          this.note(s.local.start, s.local.end, 'identifier', 'Exported name.');
          if (s.exported.start !== s.local.start) { this.mark(s.local.end, 'as', 'keyword', 'Exports it under another name.'); this.note(s.exported.start, s.exported.end, 'identifier', 'Name for other modules.'); }
        }
        if (n.source) { this.mark(n.specifiers.at(-1)?.end ?? n.start, 'from', 'keyword', 'Names the module.'); this.source(n.source); }
        return;
      case 'ExportDefaultDeclaration': if (this.vue) this.options(n.declaration); this.keyword(n, 'export', 'Makes this available to other modules (ES6).'); this.mark(n.start, 'default', 'keyword', 'Main export of the module. Others choose the name when they import it.'); this.visit(n.declaration); return;
      case 'ExportAllDeclaration': this.keyword(n, 'export', 'Passes on exports of another module (ES6).'); if (n.exportKind === 'type') this.mark(n.start, 'type', 'keyword', 'Passes on only types.'); this.mark(n.start, '*', 'operator', 'All names, but not the default export.'); if (n.exported) this.note(n.exported.start, n.exported.end, 'identifier', 'Puts them into one object with this name (ES2020).'); this.source(n.source); return;
      case 'ImportExpression': this.keyword(n, 'import', 'Loads a module while the code runs and returns a promise (ES2020).'); this.visit(n.source); return;

      // Expressions
      case 'Identifier': {
        const how = this.names.get(n.name);
        if (!this.names.has(n.name) && !GLOBALS.has(n.name)) this.ts.onlyType(n);
        const react = this.fromReact(n.name) ?? this.seleniumName(n.name);
        if (react) this.note(n.start, n.end, 'variable', react);
        else if (!this.names.has(n.name) && GLOBALS.has(n.name)) {
          this.note(n.start, n.end, 'variable', GLOBALS.get(n.name)!);
          if (n.name === 'eval') b.warn('`eval` runs text as code. Never use it with text from others.', n.start, n.end);
        } else this.note(n.start, n.end, 'variable', how ? `${DECLARES[how]} ${code(n.name)}.` : `Name ${code(n.name)}${this.names.has(n.name) ? '' : ', defined outside this code'}.`, this.names.has(n.name) ? 'verified' : 'structural');
        return;
      }
      case 'PrivateIdentifier': this.note(n.start, n.end, 'identifier', 'Private name of the class (ES2022).'); return;
      case 'Literal':
        if (n.regex) this.note(n.start, n.end, 'string', `Regular expression${n.regex.flags ? ` with the flags ${code(n.regex.flags)}` : ''}.`);
        else if (n.bigint !== undefined) this.note(n.start, n.end, 'number', 'BigInt: whole number of any size (ES2020).');
        else if (typeof n.value === 'string') this.note(n.start, n.end, 'string', 'Text.');
        else if (typeof n.value === 'number') {
          const r = this.raw(n);
          this.note(n.start, n.end, 'number', `${/^0b/i.test(r) ? 'Binary number (ES6)' : /^0o/i.test(r) ? 'Octal number (ES6)' : /^0x/i.test(r) ? 'Hexadecimal number' : 'Number'}${r.includes('_') ? '. The underscores only make it easier to read (ES2021)' : ''}.`);
          if (Number.isInteger(n.value) && Math.abs(n.value) > Number.MAX_SAFE_INTEGER && /^\d+$/.test(r)) b.warn('This number is too large to be stored exactly. Add `n` for a BigInt, or use text.', n.start, n.end);
        } else this.note(n.start, n.end, 'keyword', n.value === null ? 'Null: no value, on purpose.' : `Boolean ${n.value}.`);
        return;
      case 'TemplateLiteral': this.template(n); return;
      case 'TaggedTemplateExpression': this.callee(n.tag, true); this.ts.args(n.typeArguments ?? n.typeParameters); this.template(n.quasi, 'Tagged template: the function before it gets the text parts and the values (ES6).'); return;
      case 'ArrowFunctionExpression': {
        const body = n.body, block = body.type === 'BlockStatement';
        const at = n.returnType?.end ?? (n.params.length ? n.params.at(-1).end : n.typeParameters?.end ?? n.start);
        this.mark(at, '=>', 'operator', `Arrow function: ${block ? 'runs the block; it needs `return` to give back a value' : 'gives back the value on the right'}. It uses \`this\` from the code around it (ES6).`);
        if (block && body.body.length && body.body.every((x: N) => x.type === 'LabeledStatement')) b.warn('These braces are a block, not an object, so nothing is returned. Write `=> ({ ... })`.', body.start, body.end);
        this.fn(n, n.start); return;
      }
      case 'CallExpression': {
        if (n.callee.type === 'Super') this.note(n.callee.start, n.callee.end, 'keyword', 'Calls the constructor of the parent class (ES6).'); else this.callee(n.callee, true);
        if (n.optional) this.mark(n.callee.end, '?.', 'operator', 'Calls it only if it exists (ES2020).');
        const m = n.callee.type === 'MemberExpression' && !n.callee.computed ? n.callee.property.name : '';
        if (m === 'forEach' && n.arguments[0]?.async) b.warn('`forEach` does not wait for an async function. Use `for...of` with `await`, or `Promise.all` with `map`.', n.arguments[0].start, n.arguments[0].end);
        if (m === 'sort' && !n.arguments.length) b.warn('Without a function, `sort` compares as text, so 10 comes before 9. For numbers write `sort((a, b) => a - b)`.', n.callee.property.start, n.end);
        this.ts.args(n.typeArguments ?? n.typeParameters);
        if (this.vue) this.vueCall(n); else this.reactCall(n, m);
        this.args(n.arguments); return;
      }
      case 'JSXElement': case 'JSXFragment': this.element(n); return;
      case 'JSXText': if (n.value.trim()) this.note(n.start, n.end, 'string', 'Text on the page.'); return;
      case 'JSXExpressionContainer': case 'JSXSpreadChild': this.braces(n); return;
      case 'NewExpression':
        this.keyword(n, 'new', 'Creates an object.'); this.ts.creates(n.callee); this.callee(n.callee, false); this.ts.args(n.typeArguments ?? n.typeParameters);
        if (n.callee.name === 'Promise' && n.arguments[0]?.async) b.warn('An error in an async function inside `new Promise` is lost. Use the async function directly.', n.arguments[0].start, n.arguments[0].end);
        this.args(n.arguments); return;
      case 'ChainExpression': this.visit(n.expression, called); return;
      case 'MemberExpression': this.member(n, called); return;
      case 'MetaProperty': this.note(n.start, n.end, 'variable', STATICS.get(`${n.meta.name}.${n.property.name}`)!); return;
      case 'ThisExpression': this.note(n.start, n.end, 'keyword', 'The object that the function was called on.'); return;
      case 'Super': this.note(n.start, n.end, 'keyword', 'The parent class (ES6).'); return;
      case 'SpreadElement': this.args([n]); return;
      case 'ArrayExpression':
        for (const x of n.elements) {
          if (x?.type === 'SpreadElement') { this.note(x.start, x.start + 3, 'operator', 'Spread: puts all items into this array (ES6).'); this.visit(x.argument); } else this.visit(x);
        }
        return;
      case 'ObjectExpression': for (const x of n.properties) this.property(x); return;
      case 'AssignmentExpression':
        if (/Pattern$/.test(n.left.type)) this.pattern(n.left, 'Gets a new value.'); else this.visit(n.left);
        if (n.left.type === 'MemberExpression' && n.left.object.type === 'Identifier' && this.isState(n.left.object.name)) b.warn(`This changes the state directly, so React does not render again. Make a copy and pass it to ${code(this.state.get(n.left.object.name) || 'the set function')}.`, n.start, n.end);
        if (this.vue) this.vueChange(n.left, n.start, n.end);
        if (n.left.type === 'Identifier' && this.names.get(n.left.name) === 'const' && !this.isRef(n.left)) b.error(`${code(n.left.name)} is a constant and cannot be assigned again. Declare it with \`let\`.`, n.left.start, n.left.end);
        this.mark(n.left.end, n.operator, 'operator', ASSIGN.get(n.operator) ?? 'Calculates with bits and assigns the result.'); this.visit(n.right); return;
      case 'BinaryExpression': case 'LogicalExpression': {
        this.wantsValue(n.left); this.wantsValue(n.right);
        this.visit(n.left);
        const loose = (n.operator === '==' || n.operator === '!=') && ![n.left, n.right].some((x: N) => x.type === 'Literal' && x.value === null && !x.regex);
        this.mark(n.left.end, n.operator, 'operator', BINARY.get(n.operator)!);
        if (loose) b.warn(`${code(n.operator)} converts types first: \`0 == ""\` is true. Use ${code(`${n.operator}=`)}.`, n.start, n.end);
        if (/^[!=]==?$/.test(n.operator) && [n.left, n.right].some((x: N) => x.type === 'Identifier' && x.name === 'NaN')) b.warn('NaN is not equal to anything, not even to itself. Use `Number.isNaN(value)`.', n.start, n.end);
        this.visit(n.right); return;
      }
      case 'UnaryExpression': this.note(n.start, n.start + n.operator.length, 'operator', UNARY.get(n.operator)!); if (n.operator !== 'typeof') this.wantsValue(n.argument); this.visit(n.argument); return;
      case 'UpdateExpression': {
        const s = n.prefix ? n.start : n.end - 2;
        this.note(s, s + 2, 'operator', n.operator === '++' ? 'Adds 1.' : 'Subtracts 1.');
        if (this.vue) this.vueChange(n.argument, n.start, n.end);
        if (this.names.get(n.argument.name) === 'const' && !this.isRef(n.argument)) b.error(`${code(n.argument.name)} is a constant and cannot change. Declare it with \`let\`.`, n.argument.start, n.argument.end);
        this.visit(n.argument); return;
      }
      case 'ConditionalExpression':
        this.visit(n.test); this.mark(n.test.end, '?', 'operator', 'Short if: the first value when the condition is truthy, otherwise the second.');
        this.visit(n.consequent); this.mark(n.consequent.end, ':', 'operator', 'Otherwise this value.'); this.visit(n.alternate); return;
      case 'AwaitExpression': this.keyword(n, 'await', 'Waits for the promise and gives its result; other code can run meanwhile. If the promise fails, it throws the error (ES2017).'); this.visit(n.argument); return;
      case 'YieldExpression': this.keyword(n, 'yield', n.delegate ? 'Gives out all values of another iterable, one by one (ES6).' : 'Gives out this value and pauses until the next one is needed (ES6).'); this.visit(n.argument); return;
      case 'SequenceExpression': this.all(n.expressions); return;
      case 'Decorator': this.note(n.start, n.start + 1, 'operator', 'Decorator: a function that can watch or change the class or member after it.'); if (n.expression.type === 'Identifier') this.callee(n.expression, true); else this.visit(n.expression); return;
      case 'TSNonNullExpression': this.visit(n.expression, called); this.note(n.end - 1, n.end, 'operator', 'Says that the value is not null or undefined. Nothing checks this when the code runs.'); return;
      default: if (/Pattern$|^RestElement$/.test(n.type)) this.pattern(n, 'Gets a value.'); else if (n.type.startsWith('TS')) this.ts.visit(n);
    }
  }

  isReact(name: string) { return this.react.has(name); }
  /** Explanation for a name from React. Names that nothing declares count too, because examples often leave out the import. */
  private fromReact(name: string, called = false): string | undefined {
    if (this.vue && !this.react.has(name)) {
      const own = this.fromVue.get(name) ?? (this.names.has(name) || !called && COMMON.has(name) ? undefined : name);
      return own === undefined ? undefined : VUE.get(own);
    }
    const own = this.react.get(name) ?? (this.names.has(name) || !(HOOKS.has(name) && name !== 'use' || /^(React|ReactDOM|createRoot|Suspense|StrictMode|Fragment)$/.test(name)) ? undefined : name);
    return own === undefined ? undefined : HOOKS.get(own) ?? API.get(own);
  }

  /** The function that made a variable. Undefined when several variables have this name. */
  private madeBy(name: string) { return this.names.get(name) === undefined || !/^(const|let|var)$/.test(this.names.get(name)!) ? undefined : this.made.get(name)?.by; }
  private isRef(n: N) { return this.vue && n?.type === 'Identifier' && MAKES_REF.test(this.fromVue.get(this.madeBy(n.name) ?? '') ?? this.madeBy(n.name) ?? ''); }
  /** A ref is an object, so it is always truthy and never equal to a number or text. */
  private wantsValue(n: N) { if (this.isRef(n)) this.b.warn(`${code(n.name)} is a ref. Its content is ${code(`${n.name}.value`)}.`, n.start, n.end); }

  private vueChange(left: N, s: number, e: number) {
    const { b } = this;
    if (this.isRef(left)) b.error(`${code(left.name)} is a ref. Change ${code(`${left.name}.value`)} instead.`, left.start, left.end);
    if (left.type !== 'MemberExpression') return;
    const from = left.object;
    if (from.type === 'Identifier' && this.madeBy(from.name) === 'defineProps') b.error('Props cannot be changed here, because they belong to the parent. Send an event, or use `defineModel`.', s, e);
    if (from.type === 'Identifier' && this.madeBy(from.name) === 'computed' && left.property.name === 'value' && /Function/.test(this.made.get(from.name)!.init.arguments[0]?.type ?? '')) b.error(`${code(from.name)} is calculated and cannot be set. Change the values that it uses, or give \`computed\` an object with \`get\` and \`set\`.`, s, e);
  }

  private vueCall(n: N) {
    const { b } = this, f = n.callee, first = n.arguments[0];
    if (f.type !== 'Identifier' || this.names.has(f.name) && !this.fromVue.has(f.name)) return;
    const name = this.fromVue.get(f.name) ?? f.name;
    if (name === 'watch' && first?.type === 'MemberExpression') {
      const from = first.object;
      if (this.isRef(from) && first.property.name === 'value') b.warn(`This watches only the current content. Write ${code(`watch(${from.name}, ...)`)} without \`.value\`, or a function.`, first.start, first.end);
      else if (from.type === 'Identifier' && /^(defineProps|reactive)$/.test(this.madeBy(from.name) ?? '')) b.warn(`This watches only the current value. Write a function: ${code(`() => ${this.raw(first)}`)}.`, first.start, first.end);
    }
    if (name === 'reactive' && first && /^(Literal|TemplateLiteral)$/.test(first.type)) b.error('`reactive` works only with objects and arrays. Use `ref` for a single value.', first.start, first.end);
    if (name === 'computed' && first?.async) b.error('A computed value cannot wait for a promise. Load the data in `watch` or `onMounted` and put it into a ref.', first.start, first.end);
    if (name === 'computed' && first?.type === 'ArrowFunctionExpression' && first.body.type === 'BlockStatement' && !first.body.body.some((x: N) => /^(Return|If|Switch|For|ForOf|Try|Throw|While)/.test(x.type))) b.warn('This function gives nothing back. Add `return`.', first.start, first.end);
    if (/^(defineComponent|createApp)$/.test(name)) this.options(first);
  }

  /** Marks the options of a component that is written as an object. */
  private options(o: N) {
    if (o?.type !== 'ObjectExpression') return;
    for (const p of o.properties) {
      const key = p.key?.type === 'Identifier' && !p.computed ? p.key.name : undefined;
      if (key && VUE_OPTIONS.has(key)) this.note(p.key.start, p.key.end, 'keyword', `Vue option. ${VUE_OPTIONS.get(key)}`);
      if (key && Object.hasOwn(RENAMED, key)) this.b.warn(`Vue 3 calls this ${code(RENAMED[key])}.`, p.key.start, p.key.end);
      if (key === 'data' && p.value.type === 'ObjectExpression') this.b.error('`data` must be a function that gives back an object: `data() { return { ... } }`.', p.start, p.end);
    }
  }

  private reactCall(n: N, method: string) {
    const { b } = this, f = n.callee;
    const name = f.type === 'Identifier' ? this.react.get(f.name) ?? f.name : f.object?.type === 'Identifier' && /^React(DOM)?$/.test(f.object.name) ? method : '';
    const [first, second] = n.arguments;
    if (/^use(Layout|Insertion)?Effect$/.test(name) && this.fromReactCall(f)) {
      if (first?.async) b.error('An effect cannot be an async function, because React expects a cleanup function or nothing. Write an async function inside the effect and call it.', first.start, first.end);
      if (n.arguments.length === 1) b.warn('Without a list as second argument, this effect runs after every render. Add `[]` to run it once, or list the values it uses.', n.start, n.end);
      if (n.arguments.length === 2 && second.type === 'ArrayExpression') this.note(second.start, second.end, 'argument', second.elements.length ? 'Dependencies: the effect runs again when one of these values changes.' : 'No dependencies: the effect runs once when the component appears. In development, StrictMode runs it twice.');
    }
    if (/^use(Memo|Callback)$/.test(name) && this.fromReactCall(f)) {
      if (n.arguments.length === 1) b.warn(`Without a list as second argument, ${code(name)} keeps nothing.`, n.start, n.end);
      if (second?.type === 'ArrayExpression') this.note(second.start, second.end, 'argument', 'Dependencies: a new result is made when one of these values changes.');
    }
    if (f.type === 'MemberExpression' && f.object.name === 'ReactDOM' && /^(render|hydrate)$/.test(method)) b.warn(`React 19 has no ${code(`ReactDOM.${method}`)} any more. Use ${method === 'render' ? '`createRoot(element).render(...)`' : '`hydrateRoot(element, ...)`'}.`, f.start, f.end);
    if (f.type === 'MemberExpression' && f.object.type === 'Identifier' && this.isState(f.object.name) && /^(push|pop|shift|unshift|splice|sort|reverse|fill)$/.test(method)) b.warn(`${code(method)} changes the state directly, so React does not render again. Make a copy and pass it to ${code(this.state.get(f.object.name) || 'the set function')}.`, n.start, n.end);
    if (/^(map|flatMap)$/.test(method) && first?.type === 'ArrowFunctionExpression') this.list(first);
  }
  private fromReactCall(f: N) { return f.type !== 'Identifier' || this.fromReact(f.name) !== undefined; }
  private isState(name: string) { return this.state.has(name) && this.names.get(name) !== undefined; }

  /** Items of a list need a key. */
  private list(f: N) {
    const made: N[] = f.body.type === 'BlockStatement' ? f.body.body.filter((x: N) => x.type === 'ReturnStatement').map((x: N) => x.argument) : [f.body];
    for (const x of made.flatMap(e => (e?.type === 'ConditionalExpression' ? [e.consequent, e.alternate] : e?.type === 'LogicalExpression' ? [e.right] : [e]))) {
      if (x?.type === 'JSXFragment') { this.b.warn('Every item of a list needs a `key`. The short form `<>` cannot have one: write `<Fragment key={...}>`.', x.start, x.openingFragment.end); continue; }
      if (x?.type !== 'JSXElement') continue;
      const attrs = x.openingElement.attributes, key = attrs.find((a: N) => a.name?.name === 'key');
      if (!key && !attrs.some((a: N) => a.type === 'JSXSpreadAttribute')) this.b.warn('Every item of a list needs a `key`, for example `key={item.id}`.', x.openingElement.start, x.openingElement.end);
      else if (key?.value?.expression?.type === 'Identifier' && key.value.expression.name === f.params[1]?.name) this.b.warn('The position is a poor key: when items move, React mixes up their state. Use an id from the data.', key.start, key.end);
    }
  }

  private element(n: N) {
    const open = n.openingElement ?? n.openingFragment, close = n.closingElement ?? n.closingFragment;
    if (n.type === 'JSXFragment') this.note(open.start, open.end, 'keyword', 'Fragment: groups elements without adding one to the page.');
    else {
      const name = this.raw(open.name), html = /^[a-z][^.]*$/.test(name);
      const text = html ? (ELEMENTS.has(name) ? `HTML element. ${ELEMENTS.get(name)}` : `Element ${code(name)} of the page.`)
        : this.fromReact(name) ?? (name.startsWith('React.') ? API.get(name.slice(6)) : undefined) ?? (/\.Provider$/.test(name) ? 'Gives the value to all components inside that read this context.' : `Shows the component ${code(name)}${this.names.has(name.split('.')[0]) ? '' : ', which is defined outside this code'}. The attributes are its props.`);
      this.note(open.start, open.end, html ? 'keyword' : 'program', text, html && !ELEMENTS.has(name) || !html && !this.names.has(name.split('.')[0]) && !this.fromReact(name) && !name.startsWith('React.') ? 'structural' : 'verified');
      if (html && this.names.has(name) && !ELEMENTS.has(name)) this.b.warn(`React reads ${code(`<${name}>`)} as an HTML element. The name of a component must start with a capital letter.`, open.name.start, open.name.end);
      this.ts.args(open.typeArguments ?? open.typeParameters);
      this.props(open, name, html);
    }
    this.all(n.children);
    if (close) this.note(close.start, close.end, 'keyword', 'Closing tag.');
  }

  private props(open: N, element: string, html: boolean) {
    const { b } = this, seen = new Set<string>(open.attributes.map((a: N) => a.name && this.raw(a.name)));
    for (const a of open.attributes) {
      if (a.type === 'JSXSpreadAttribute') { this.note(a.start, a.end, 'operator', 'Spread: passes all properties of the object as attributes.'); this.visit(a.argument); continue; }
      const name = this.raw(a.name), v = a.value, x = v?.type === 'JSXExpressionContainer' ? v.expression : undefined;
      const event = /^on[A-Z]/.test(name), right = html && !element.includes('-') ? jsxName(name) : undefined;
      const text = name === 'key' || name === 'ref' || html ? SPECIAL.get(name) : undefined;
      this.note(a.name.start, a.name.end, 'option', text ?? (html ? EVENTS.get(name) : undefined) ?? (event ? (html ? 'Runs when this event happens.' : 'Prop with a function. The component decides when it runs.') : html ? /^data-/.test(name) ? 'Own data on the element.' : /^aria-/.test(name) ? 'Information for screen readers.' : `Attribute ${code(name)}.${v ? '' : ' Without a value it means `true`.'}` : `Prop ${code(name)} for the component.${v ? '' : ' Without a value it means `true`.'}`), text || EVENTS.has(name) || !html ? 'verified' : 'structural');
      if (right) b.warn(`In JSX, ${code(name)} is written ${code(right)}.`, a.name.start, a.name.end);
      if (html && (name === 'style') && v?.type === 'Literal') b.error('In JSX, `style` needs an object: `style={{ color: "red" }}`.', a.start, a.end);
      if (html && name === 'style' && x?.type === 'ObjectExpression') for (const p of x.properties) if (p.key?.type === 'Literal' && /^[a-z]+(-[a-z]+)+$/.test(p.key.value)) b.warn(`In JSX, CSS names have no hyphens: ${code(p.key.value.replace(/-(.)/g, (_: string, c: string) => c.toUpperCase()))}.`, p.key.start, p.key.end);
      if (name === 'dangerouslySetInnerHTML') b.warn('React does not check this HTML. Text from users can then run scripts in the page (XSS). Clean it first, or show it as normal text.', a.start, a.end);
      if (event && html && x?.type === 'CallExpression' && x.callee.type === 'Identifier' && !/^(handle|make|create|use)\w*For$|^debounce$|^throttle$/.test(x.callee.name)) b.warn(`This calls the function while rendering, not at the event. Write ${code(`${name}={() => ${this.raw(x)}}`)}, unless the call returns a function.`, x.start, x.end);
      if (event && html && v?.type === 'Literal') b.error(`${code(name)} needs a function in braces, not text.`, v.start, v.end);
      if (!v) continue;
      if (v.type === 'Literal') this.note(v.start, v.end, 'string', 'Text.'); else this.visit(v);
    }
    if (html && /^(input|textarea|select)$/.test(element) && !open.attributes.some((a: N) => a.type === 'JSXSpreadAttribute')) {
      const type = open.attributes.find((a: N) => a.name?.name === 'type')?.value?.value;
      const fixed = seen.has('value') && !/^(submit|button|reset|hidden|radio|checkbox|image)$/.test(type ?? '') ? 'value' : seen.has('checked') ? 'checked' : '';
      if (fixed && !['onChange', 'onInput', 'readOnly', 'disabled'].some(k => seen.has(k))) b.warn(`With ${code(fixed)} but no \`onChange\`, nobody can change this field. Add \`onChange\`, or use ${fixed === 'value' ? '`defaultValue`' : '`defaultChecked`'}.`, open.start, open.end);
    }
  }

  private braces(n: N) {
    const x = n.expression;
    if (x.type === 'JSXEmptyExpression') return;
    this.note(n.start, n.end, 'substitution', x.type === 'ObjectExpression' ? 'Braces: JavaScript in JSX. The inner braces are an object.' : 'Braces: puts the value of this JavaScript here.');
    if (x.type === 'LogicalExpression' && x.operator === '&&' && x.right.type.startsWith('JSX')) {
      if (x.left.type === 'MemberExpression' && x.left.property.name === 'length') this.b.warn('For an empty list this shows a `0` on the page. Write `list.length > 0 && ...`.', x.left.start, x.left.end);
    }
    this.visit(x);
  }

  /** Hooks must run in the same order in every render, so they stand at the top of a component or another hook. */
  private rules(root: N) {
    interface At { fn?: 'component' | 'other' | 'inner'; name?: string; cond?: string }
    const stack: { n: N; at: At; as?: string }[] = [{ n: root, at: {} }];
    const has = (n: N, type: string): boolean => {
      const todo = [n];
      while (todo.length) {
        const x = todo.pop();
        if (x.type === type) return true;
        if (/Function|Class/.test(x.type)) continue;
        for (const v of Object.values(x)) for (const y of Array.isArray(v) ? v : [v]) if (y && typeof (y as N).type === 'string') todo.push(y as N);
      }
      return false;
    };
    while (stack.length) {
      const { n, at, as } = stack.pop()!;
      if (!n || typeof n.type !== 'string') continue;
      if (/^Class(Decl|Expr)/.test(n.type)) { stack.push({ n: n.body, at: { fn: 'other', name: 'class' } }); continue; }
      if (/^TS.*(Function|Method|Type|Declaration)/.test(n.type) && !/^TS(TypeAssertion|ModuleDeclaration|InstantiationExpression)$/.test(n.type)) continue;
      if (/Function/.test(n.type)) {
        const name: string | undefined = n.id?.name ?? as;
        const fn = at.name === 'class' ? 'other' : name ? (isComponent(name) || isHook(name) ? 'component' : at.fn === 'component' || at.fn === 'inner' ? 'inner' : 'other') : at.fn === 'component' || at.fn === 'inner' ? 'inner' : undefined;
        if (n.body.type !== 'BlockStatement') { stack.push({ n: n.body, at: { fn, name: at.name === 'class' ? 'class' : name } }); continue; }
        let cond: string | undefined;
        for (const s of n.body.body) { stack.push({ n: s, at: { fn, name: at.name === 'class' ? 'class' : name, cond } }); if (s.type === 'IfStatement' && has(s, 'ReturnStatement')) cond = 'after a `return` that may end the component early'; }
        continue;
      }
      if (n.type === 'CallExpression') {
        const f = n.callee, hook = f.type === 'Identifier' ? f.name : f.type === 'MemberExpression' && f.object.name === 'React' ? f.property.name : '';
        if (hook !== 'use' && isHook(hook) && (HOOKS.has(hook) || this.react.has(hook) || at.fn === 'component')) {
          if (at.cond && (at.fn === 'component' || at.fn === undefined)) this.b.error(`Hooks must run in the same order in every render. ${code(hook)} stands ${at.cond}. Move it to the top of the component.`, f.start, f.end);
          else if (at.fn === 'inner') this.b.error(`${code(hook)} stands inside another function. Call hooks only at the top of a component or of your own hook.`, f.start, f.end);
          else if (at.fn === 'other') this.b.warn(at.name === 'class' ? 'Hooks do not work in class components.' : `${code(at.name!)} uses a hook, so its name must start with a capital letter (component) or with \`use\` (hook).`, f.start, f.end);
        }
        // memo(function () { ... }) and forwardRef keep the name of the component.
        const wraps = /^(memo|forwardRef|observer)$/.test(f.type === 'Identifier' ? f.name : f.property?.name ?? '');
        stack.push({ n: f, at });
        for (const x of n.arguments) stack.push({ n: x, at, as: wraps ? as ?? 'Component' : undefined });
        continue;
      }
      if (n.type === 'VariableDeclarator') { stack.push({ n: n.init, at, as: n.id.name }); continue; }
      const under = (cond: string) => ({ ...at, cond: at.cond ?? cond });
      if (n.type === 'IfStatement') { stack.push({ n: n.test, at }, { n: n.consequent, at: under('in a condition') }, { n: n.alternate, at: under('in a condition') }); continue; }
      if (n.type === 'ConditionalExpression') { stack.push({ n: n.test, at }, { n: n.consequent, at: under('in a condition') }, { n: n.alternate, at: under('in a condition') }); continue; }
      if (n.type === 'LogicalExpression') { stack.push({ n: n.left, at }, { n: n.right, at: under('in a condition') }); continue; }
      if (n.type === 'SwitchStatement') { stack.push({ n: n.discriminant, at }); for (const c of n.cases) for (const s of c.consequent) stack.push({ n: s, at: under('in a condition') }); continue; }
      if (/^(For|While|DoWhile)/.test(n.type)) { stack.push({ n: n.body, at: under('in a loop') }); continue; }
      for (const v of Object.values(n)) for (const x of Array.isArray(v) ? v : [v]) if (x && typeof (x as N).type === 'string') stack.push({ n: x as N, at });
    }
  }

  private seleniumName(name: string): string | undefined {
    const own = this.fromSelenium.get(name) ?? (this.selenium && !this.names.has(name) && /^(By|until|Key|Builder)$/.test(name) ? name : undefined);
    return own === undefined ? undefined : own === '*' ? 'Selenium: a part of the package `selenium-webdriver`.' : EXPORTS.get(own);
  }

  /** Which Selenium object an expression gives, e.g. `driver` or `element`. `p` is a promise of something else. */
  private kindOf(n: N, depth = 0): string | undefined {
    if (!n || depth > 60) return undefined;
    switch (n.type) {
      case 'Identifier': {
        const own = this.fromSelenium.get(n.name) ?? n.name;
        if (/^(By|until|Key)$/.test(own) && (this.fromSelenium.has(n.name) || !this.names.has(n.name))) return own;
        const v = this.values.get(n.name);
        return (v && this.kindOf(v, depth + 1)) ?? (n.name === 'driver' ? 'driver' : undefined);
      }
      case 'ItemOf': return this.kindOf(n.list, depth + 1) === 'elements' ? 'element' : undefined;
      case 'AwaitExpression': { const k = this.kindOf(n.argument, depth + 1); return k === 'p' ? undefined : k; }
      case 'NewExpression': {
        const name = n.callee.type === 'MemberExpression' ? n.callee.property.name : n.callee.name;
        return name === 'Builder' ? 'builder' : name === 'Options' ? 'options' : undefined;
      }
      case 'MemberExpression': return n.computed && this.kindOf(n.object, depth + 1) === 'elements' ? 'element' : n.object.type === 'ThisExpression' && n.property.name === 'driver' ? 'driver' : undefined;
      case 'CallExpression': {
        if (n.callee.type !== 'MemberExpression' || n.callee.computed) return undefined;
        const from = this.kindOf(n.callee.object, depth + 1), gives = from && SELENIUM.get(`${from}.${n.callee.property.name}`)?.gives;
        if (gives === 'wait') {
          const c = n.arguments[0]?.callee?.property?.name ?? '';
          return /^elementsLocated$/.test(c) ? 'elements' : /^element/.test(c) ? 'element' : c === 'alertIsPresent' ? 'alert' : 'p';
        }
        return gives === '=' ? from : gives || undefined;
      }
    }
    return undefined;
  }

  private seleniumRules(root: N) {
    const { b } = this, stack: N[] = [root];
    const call = (n: N) => n?.type === 'CallExpression' && n.callee.type === 'MemberExpression';
    /** Calls that send something to the browser and so give a promise. */
    const sends = (n: N) => call(n) && (() => { const g = SELENIUM.get(`${this.kindOf(n.callee.object)}.${n.callee.property.name}`)?.gives; return g === 'p' || g === 'wait'; })();
    let started: N, ended = false;
    while (stack.length) {
      const n = stack.pop();
      if (n.type === 'ExpressionStatement' && sends(n.expression)) b.warn(`Without ${code('await')}, the code goes on before ${code(`${n.expression.callee.property.name}`)} is done.`, n.start, n.end);
      if (n.type === 'ExpressionStatement') {
        const x = n.expression.type === 'AwaitExpression' ? n.expression.argument : n.expression;
        if (call(x) && this.kindOf(x) === 'actions') b.warn('These actions never run. Add `.perform()` at the end.', x.start, x.end);
      }
      if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && sends(n.init) && this.kindOf(n.init) === 'p') b.warn(`This is a promise, not the value. Write ${code(`await ${this.src.slice(n.init.start, Math.min(n.init.end, n.init.start + 60))}`)}.`, n.init.start, n.init.end);
      if (call(n)) {
        const kind = this.kindOf(n.callee.object), name = n.callee.property.name, first = n.arguments[0];
        if (kind === 'driver' && name === 'quit') ended = true;
        if (kind === 'builder' && name === 'build') started = n;
        if (kind === 'driver' && name === 'sleep') b.warn('A fixed waiting time is either too short or too long. Wait for a condition with `driver.wait(until...)`.', n.start, n.end);
        if (kind === 'By' && typeof first?.value === 'string') {
          if (name === 'className' && /\S\s+\S/.test(first.value)) b.error(`\`By.className\` takes only one class. Write ${code(`By.css('.${first.value.trim().split(/\s+/).join('.')}')`)}.`, first.start, first.end);
          if (name === 'id' && first.value.startsWith('#')) b.warn('`By.id` takes the id without `#`.', first.start, first.end);
          if (name === 'xpath' && /^\/html\b/.test(first.value)) b.warn('A full path from `/html` breaks with every small change of the page. Start with `//` and an id or attribute.', first.start, first.end);
        }
        if (kind === 'until' && /^elementI|^elementText/.test(name) && this.kindOf(first) === 'locator') b.error(`${code(`until.${name}`)} needs an element, not a locator. Wait for \`until.elementLocated\` first.`, first.start, first.end);
        if (/^(driver|element)$/.test(kind ?? '') && /^findElements?$/.test(name) && first?.type === 'Literal') b.error('`findElement` needs a locator such as `By.css("...")`, not text.', first.start, first.end);
      }
      for (const v of Object.values(n)) for (const x of Array.isArray(v) ? v : [v]) if (x && typeof (x as N).type === 'string') stack.push(x as N);
    }
    if (started && !ended) b.warn('Nothing calls `driver.quit()`. The browser stays open. Call it in `finally`.', started.start, started.end);
  }

  private member(n: N, called: boolean) {
    const p = n.property;
    const full = n.object.type === 'Identifier' && !this.names.has(n.object.name) && !n.computed ? STATICS.get(`${n.object.name}.${p.name}`) : undefined;
    this.visit(n.object);
    if (n.optional) this.mark(n.object.end, '?.', 'operator', 'Optional chaining: gives undefined instead of an error when the left side is null or undefined (ES2020).');
    if (n.computed) { this.visit(p); return; }
    if (p.type === 'PrivateIdentifier') { this.visit(p); return; }
    const react = n.object.type === 'Identifier' && /^React(DOM)?$/.test(this.react.get(n.object.name) ?? (this.names.has(n.object.name) ? '' : n.object.name)) ? HOOKS.get(p.name) ?? API.get(p.name) : undefined;
    if (react) { this.note(p.start, p.end, called ? 'subcommand' : 'identifier', react); return; }
    if (this.selenium) {
      const kind = this.kindOf(n.object), method = called ? SELENIUM.get(`${kind}.${p.name}`) : undefined, text = kind === 'Key' ? KEYS.get(p.name) : method?.text;
      if (text) { this.note(p.start, p.end, called ? 'subcommand' : 'identifier', text); return; }
    }
    const known = full ?? (n.object.type === 'Super' ? undefined : METHODS.get(p.name));
    const isValue = p.name === 'length' || p.name === 'size';
    if (known && (full || called || isValue)) this.note(p.start, p.end, called ? 'subcommand' : 'identifier', known);
    else this.note(p.start, p.end, called ? 'subcommand' : 'identifier', `${called ? 'Calls the method' : 'Property'} ${code(p.name)}.`, 'structural');
  }

  private args(list: N[]) {
    for (const x of list) {
      if (x.type === 'SpreadElement') { this.note(x.start, x.start + 3, 'operator', 'Spread: passes the items as single arguments (ES6).'); this.visit(x.argument); } else this.visit(x);
    }
  }
  source(s: N) { this.note(s.start, s.end, 'path', /^\.{0,2}\//.test(s.value) ? 'File of the module, from the place of this file.' : /^node:/.test(s.value) ? 'Module that is part of Node.js.' : /^https?:/.test(s.value) ? 'Module from this address.' : 'Installed package, or a name that is set up elsewhere.'); }
  private attributes(n: N) { for (const a of n.attributes ?? []) { this.note(a.key.start, a.key.end, 'identifier', 'Tells how to load the file (ES2025).'); this.note(a.value.start, a.value.end, 'string', 'Kind of the file.'); } }
  template(n: N, text = 'Template literal: text that can contain values in `${...}` and several lines (ES6).') {
    this.note(n.start, n.end, 'string', text);
    n.expressions.forEach((x: N, i: number) => {
      // From ${ to }: the text parts are next to them.
      const s = n.quasis[i].end, e = n.quasis[i + 1].start;
      this.note(s, e, 'substitution', 'Puts this value into the text.');
      this.visit(x);
    });
  }
}
