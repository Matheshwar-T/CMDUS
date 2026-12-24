/** Explains a jq filter such as `.[] | select(.active) | .name`. The filter is only read, never run. */
import { Builder, code, type Out } from './builder';

const FUNCTIONS: Record<string, string> = {
  select: 'Keeps the value only if the condition is true.', map: 'Applies the filter to each element of the list.', map_values: 'Applies the filter to each value and keeps the keys.', length: 'Number of elements, keys or characters.', keys: 'The keys, sorted.', keys_unsorted: 'The keys in their order.', has: 'Whether the key exists.', in: 'Whether the value is a key of this object.',
  contains: 'Whether the value contains this one.', inside: 'Whether the value is contained in this one.', test: 'Whether the text matches this regular expression.', match: 'Details of the match with this regular expression.', capture: 'The named groups of the match as an object.', scan: 'Every match of this regular expression.', sub: 'Replaces the first match.', gsub: 'Replaces all matches.', split: 'Splits the text into a list.', join: 'Joins the list to one text with this separator.',
  startswith: 'Whether the text starts with this one.', endswith: 'Whether the text ends with this one.', ltrimstr: 'Removes this text from the start.', rtrimstr: 'Removes this text from the end.', ascii_downcase: 'Small letters.', ascii_upcase: 'Capital letters.', tostring: 'Changes the value to text.', tonumber: 'Changes the text to a number.', tojson: 'Writes the value as JSON text.', fromjson: 'Reads JSON text.', type: 'The type as text, such as `string`.',
  sort: 'Sorts the list.', sort_by: 'Sorts the list by this value.', group_by: 'Puts elements with the same value into lists.', unique: 'Removes doubles and sorts.', unique_by: 'Keeps one element for each value.', reverse: 'Turns the order around.', first: 'The first element.', last: 'The last element.', limit: 'Only this many results.', nth: 'The element at this place.', range: 'Numbers up to this one.', flatten: 'Puts nested lists into one list.', add: 'Adds all elements.', min: 'The smallest element.', max: 'The largest element.', min_by: 'The element with the smallest value.', max_by: 'The element with the largest value.',
  any: 'Whether at least one element is true.', all: 'Whether all elements are true.', not: 'Turns true to false and false to true.', empty: 'No result.', error: 'Stops with an error.', index: 'Position of the first match.', indices: 'Positions of all matches.', to_entries: 'Changes an object to a list of `key` and `value`.', from_entries: 'Changes a list of `key` and `value` to an object.', with_entries: 'Changes each pair of `key` and `value`.', del: 'Removes this part.', paths: 'All paths.', path: 'The path as a list.', getpath: 'The value at this path.', recurse: 'The value and everything in it.', env: 'The environment variables.', input: 'The next input.', inputs: 'All further inputs.', now: 'The present time in seconds.', todate: 'Changes seconds to a date.', fromdate: 'Changes a date to seconds.', fromdateiso8601: 'Changes a date to seconds.', todateiso8601: 'Changes seconds to a date.', strftime: 'Writes a time in this format.', strptime: 'Reads a time in this format.', mktime: 'Changes a time to seconds.', floor: 'Rounds down.', ceil: 'Rounds up.', round: 'Rounds to a whole number.', sqrt: 'Square root.', abs: 'Value without its sign.', explode: 'Changes text to a list of character codes.', implode: 'Changes character codes to text.', splits: 'Splits the text at this regular expression.', transpose: 'Swaps rows and columns.', values: 'Keeps values that are not `null`.', nulls: 'Keeps only `null`.', strings: 'Keeps only text.', numbers: 'Keeps only numbers.', arrays: 'Keeps only lists.', objects: 'Keeps only objects.', booleans: 'Keeps only `true` and `false`.', debug: 'Shows the value as a message and passes it on.', isvalid: 'Whether the filter works without an error.', tostream: 'Changes the value to a stream of paths.', halt: 'Ends the program.', halt_error: 'Ends the program with an error.', walk: 'Applies the filter to every part of the value.', trim: 'Removes spaces at both ends.', ltrim: 'Removes spaces at the start.', rtrim: 'Removes spaces at the end.', IN: 'Whether the value is one of these.', INDEX: 'Builds an object to look up elements.', ascii: 'The character with this code.', utf8bytelength: 'Number of bytes.', input_line_number: 'Number of lines read so far.', input_filename: 'Name of the present file.', infinite: 'Infinity.', nan: 'Not a number.', isnan: 'Whether the value is not a number.', pick: 'Keeps only these parts.',
};
const WORDS: Record<string, string> = { and: 'Both sides must be true.', or: 'One side must be true.', if: 'Starts a condition.', then: 'What happens if the condition is true.', elif: 'A further condition.', else: 'What happens if no condition is true.', end: 'Ends the block.', as: 'Stores the value in a variable.', def: 'Defines a function.', reduce: 'Combines many values into one.', foreach: 'Goes through values and keeps a state.', try: 'Ignores errors, or handles them with `catch`.', catch: 'What happens after an error.', label: 'Names a place for `break`.', import: 'Loads a module.', include: 'Loads a module.', __loc__: 'Position in the filter.' };
const SIGNS: Record<string, string> = {
  '|': 'Gives each result on the left to the filter on the right.', ',': 'Separates parts. Both are used.', '//': 'Takes the right side if the left one is `null`, `false` or missing.', '==': 'Equal.', '!=': 'Not equal.', '<': 'Less than.', '<=': 'Less than or equal.', '>': 'Greater than.', '>=': 'Greater than or equal.', '+': 'Adds numbers, or joins texts, lists and objects.', '-': 'Subtracts, or removes elements of a list.', '*': 'Multiplies, or merges objects.', '/': 'Divides, or splits text.', '%': 'Remainder of a division.',
  '=': 'Sets the value.', '|=': 'Changes the value with this filter.', '+=': 'Adds to the value.', '-=': 'Subtracts from the value.', '*=': 'Multiplies the value.', '/=': 'Divides the value.', '%=': 'Sets the remainder.', '//=': 'Sets the value if it is missing.', '?': 'Ignores errors.', '..': 'The value and everything in it.', '?//': 'Tries another pattern.', ':': 'Separates key and value.', ';': 'Separates arguments.',
};
const CLOSE: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

export function jqFilter(src: string): Out {
  const b = new Builder(src);
  const open: [string, number][] = [];
  /** End of a text that starts at `i`. A `\(…)` in it can contain further texts. */
  const text = (i: number): number => {
    let depth = 0;
    for (let p = i + 1; p < src.length; p++) {
      if (src[p] === '\\' && src[p + 1] === '(') { depth++; p++; }
      else if (src[p] === '\\') p++;
      else if (depth && src[p] === '(') depth++;
      else if (depth && src[p] === ')') depth--;
      else if (src[p] === '"' && !depth) return p + 1;
    }
    return -1;
  };
  let i = 0;
  while (i < src.length) {
    const s = i, rest = src.slice(i, i + 200), c = src[i];
    let m: RegExpExecArray | null;
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') { i = b.lineEnd(i); b.add('comment', s, i, 'Comment.'); continue; }
    if (c === '"' || c === '.' && src[i + 1] === '"') {
      const e = text(c === '"' ? i : i + 1);
      if (e < 0) { b.error('This text is never closed.', s, src.length); b.add('unknown', s, src.length, 'Text that is not closed.'); break; }
      i = e;
      const key = open.at(-1)?.[0] === '{' && /^\s*:/.test(src.slice(i, i + 20));
      b.add('string', s, i, c === '.' ? 'The value of this key.' : key ? 'Key of the new object.' : src.slice(s, i).includes('\\(') ? 'Text. `\\(…)` puts a value into it.' : 'Text.');
      continue;
    }
    if ((m = /^\.([A-Za-z_]\w*)/.exec(rest))) { i += m[0].length; b.add('variable', s, i, `The value of ${code(m[1])}.`); continue; }
    if (rest.startsWith('..')) { i += 2; b.add('operator', s, i, SIGNS['..']); continue; }
    if ((m = /^\.?\[(?:\s*\]|(-?\d+)\]|(-?\d*):(-?\d*)\])/.exec(rest)) && (c === '.' || /[\w\])"?]/.test(src[i - 1] ?? ''))) {
      i += m[0].length;
      const n = Number(m[1]);
      b.add('operator', s, i, m[1] !== undefined ? (n === 0 ? 'The first element.' : n === -1 ? 'The last element.' : n < 0 ? `Element ${-n} from the end.` : `Element with the number ${n}. Counting starts at 0.`)
        : m[2] !== undefined ? `Part of the list${m[2] ? ` from number ${m[2]}` : ''}${m[3] ? ` up to number ${m[3]}, which is not included` : ''}. Counting starts at 0.` : 'Every element, one after the other.');
      continue;
    }
    if (c === '.' && !/^\.\d/.test(rest)) { i++; b.add('variable', s, i, 'The present value.'); continue; }
    if ((m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest))) { i += m[0].length; b.add('number', s, i, 'Number.'); continue; }
    if ((m = /^\$(\w+)/.exec(rest))) { i += m[0].length; b.add('variable', s, i, m[1] === 'ENV' ? 'The environment variables.' : m[1] === 'ARGS' ? 'The arguments of the command line.' : 'Variable.'); continue; }
    if ((m = /^@(\w+)/.exec(rest))) {
      i += m[0].length;
      const f = { csv: 'Writes the list as a line of CSV.', tsv: 'Writes the list as a line with tabs.', json: 'Writes the value as JSON.', text: 'Writes the value as text.', html: 'Makes the text safe for HTML.', uri: 'Makes the text safe for a URL.', urid: 'Decodes text from a URL.', sh: 'Puts the text in quotes for a shell.', base64: 'Encodes the text as Base64.', base64d: 'Decodes Base64.' }[m[1]];
      b.add('keyword', s, i, f ?? 'Format that is not known here.', undefined, f ? 'verified' : 'unknown');
      continue;
    }
    if ((m = /^[A-Za-z_]\w*(?:::\w+)*/.exec(rest))) {
      i += m[0].length;
      const w = m[0], next = /^\s*(.?)/s.exec(src.slice(i, i + 50))![1];
      const before = /([{,:])\s*$/.exec(src.slice(Math.max(0, s - 50), s))?.[1];
      if (open.at(-1)?.[0] === '{' && (next === ':' || (next === ',' || next === '}') && before !== ':')) b.add('identifier', s, i, next === ':' ? 'Key of the new object.' : 'Key of the new object, with the value of the same name.');
      else if (/^(true|false|null)$/.test(w)) b.add('argument', s, i, w === 'null' ? 'No value.' : w === 'true' ? 'Yes.' : 'No.');
      else if (Object.hasOwn(WORDS, w)) b.add('keyword', s, i, WORDS[w]);
      else if (Object.hasOwn(FUNCTIONS, w)) b.add('keyword', s, i, FUNCTIONS[w]);
      else b.add('keyword', s, i, 'Function that is not known here.', undefined, 'unknown');
      continue;
    }
    if (c === '(' || c === '[' || c === '{') { open.push([c, i]); i++; b.add('operator', s, i, c === '(' ? 'Start of a group or of arguments.' : c === '[' ? /[\w\])"]/.test(src[i - 2] ?? '') ? 'Start of a key or position.' : 'Collects the results in a list.' : 'Builds an object.'); continue; }
    if (c === ')' || c === ']' || c === '}') {
      const o = open.pop();
      if (!o || CLOSE[o[0]] !== c) b.error(o ? `${code(o[0])} is closed with ${code(c)}.` : `${code(c)} has no opening bracket.`, s, s + 1);
      i++; b.add('operator', s, i, 'End.');
      continue;
    }
    if ((m = /^(?:\?\/\/|\/\/=|[|+*/%-]=|\/\/|[=!<>]=|[|,<>+\-*/%=?:;])/.exec(rest))) { i += m[0].length; b.add('operator', s, i, SIGNS[m[0]]); continue; }
    i++; b.add('unknown', s, i, 'This sign has no meaning in jq.', undefined, 'unknown');
    if (c === "'") b.error("jq has no texts in `'`. Use `\"`.", s, i);
  }
  for (const [c, at] of open) b.error(`${code(c)} is never closed.`, at, at + 1);
  return b;
}
