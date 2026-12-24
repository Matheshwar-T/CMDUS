/** Example patterns and code for the regex tester. */
export const EXAMPLES: { name: string; pattern: string; flags: string; text: string; replace: string }[] = [
  { name: 'Phone number', pattern: '(\\d{3})-(\\d{4})', flags: 'g', text: 'Call 555-1234 or 555-9876.', replace: '$1 $2' },
  { name: 'Date (2026-01-31)', pattern: '\\b(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])\\b', flags: 'g', text: 'From 2026-01-31 to 2026-02-14, not 2026-13-01.', replace: '$<day>.$<month>.$<year>' },
  { name: 'Time (24 hours)', pattern: '\\b(?:[01]\\d|2[0-3]):[0-5]\\d\\b', flags: 'g', text: 'Open 08:30 to 17:45, not 25:10.', replace: '[$&]' },
  { name: 'Email address (simple)', pattern: '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+', flags: 'g', text: 'Write to ann@example.com or bob.b@mail.example.org.', replace: '<$&>' },
  { name: 'Web address', pattern: 'https?:\\/\\/[^\\s"\'<>]+', flags: 'gi', text: 'See https://example.com/a?b=1 and http://example.org', replace: '(link)' },
  { name: 'IPv4 address', pattern: '\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b', flags: 'g', text: 'Server 192.168.0.1 and 10.0.0.255', replace: 'x.x.x.x' },
  { name: 'Hex color', pattern: '#(?:[\\da-f]{6}|[\\da-f]{3})\\b', flags: 'gi', text: 'color: #FF8800; background: #fff;', replace: 'black' },
  { name: 'UUID', pattern: '\\b[\\da-f]{8}(?:-[\\da-f]{4}){3}-[\\da-f]{12}\\b', flags: 'gi', text: 'id=123e4567-e89b-12d3-a456-426614174000', replace: '…' },
  { name: 'Decimal number', pattern: '-?\\d+(?:\\.\\d+)?', flags: 'g', text: 'From -3.5 to 42 degrees', replace: '<$&>' },
  { name: 'Spaces at the ends of lines', pattern: '^[ \\t]+|[ \\t]+$', flags: 'gm', text: '  first line  \n second line', replace: '' },
  { name: 'Word written twice', pattern: '\\b(\\w+)\\s+\\1\\b', flags: 'gi', text: 'This is is a test of the the pattern.', replace: '$1' },
  { name: 'Text in quotes', pattern: '"([^"\\\\]|\\\\.)*"', flags: 'g', text: 'say "hello" and "a \\"b\\" c"', replace: '…' },
  { name: 'Thousands separator', pattern: '\\B(?=(?:\\d{3})+(?!\\d))', flags: 'g', text: '1234567 people', replace: ',' },
  { name: 'Password: 8 characters with letter and digit', pattern: '^(?=.*[A-Za-z])(?=.*\\d).{8,}$', flags: 'gm', text: 'secret99\nshort1\nonlyletters', replace: 'OK' },
];

export type CodeLang = 'JavaScript' | 'Python' | 'Java' | 'C#' | 'Go' | 'PHP' | 'Ruby' | 'grep';
export const CODE_LANGS: CodeLang[] = ['JavaScript', 'Python', 'Java', 'C#', 'Go', 'PHP', 'Ruby', 'grep'];

const oneLine = (p: string) => p.replace(/\r/g, '\\r').replace(/\n/g, '\\n');
/** Writes `\/` for each `/` that has no backslash yet. */
const slashes = (p: string) => p.replace(/\\[\s\S]|\//g, m => (m === '/' ? '\\/' : m));
const quoted = (p: string) => `"${p.replace(/["\\]/g, '\\$&')}"`;
const pick = (flags: string, map: Record<string, string>, join: string) => Object.keys(map).filter(f => flags.includes(f)).map(f => map[f]).join(join);

/** Code that finds all matches of a JavaScript pattern in another language. */
export function regexCode(pattern: string, flags: string, lang: CodeLang): { code: string; notes: string[] } {
  const p = oneLine(pattern), notes: string[] = [], inline = pick(flags, { i: 'i', m: 'm', s: 's' }, '');
  if (lang !== 'JavaScript' && /\\u\{|\\u[\da-fA-F]{4}/.test(p) && ['Go', 'PHP', 'grep'].includes(lang)) notes.push('Write characters as `\\x{…}` instead of `\\u…` here.');
  if (['Java', 'C#', 'PHP', 'grep'].includes(lang) && /\[\]|\[\^\]/.test(p)) notes.push('`[]` and `[^]` work only in JavaScript.');
  switch (lang) {
    case 'JavaScript': {
      const f = [...new Set(`${flags}g`.replace(/[^dgimsuvy]/g, ''))].join('');
      return { code: `const pattern = /${slashes(p) || '(?:)'}/${f};\nfor (const match of text.matchAll(pattern)) console.log(match[0]);`, notes };
    }
    case 'Python': {
      const py = p.replace(/\\[^k]|\(\?<(?=[A-Za-z_])|\\k<(\w+)>/g, (m, n: string | undefined) => (n ? `(?P=${n})` : m === '(?<' ? '(?P<' : m));
      const f = pick(flags, { i: 're.IGNORECASE', m: 're.MULTILINE', s: 're.DOTALL' }, ' | ');
      if (/\\p\{/i.test(p)) notes.push('The module `re` does not know `\\p{…}`. The package `regex` does.');
      return { code: `import re\n\npattern = re.compile(${/"|(?:^|[^\\])(?:\\\\)*\\$/.test(py) ? quoted(py) : `r"${py}"`}${f ? `, ${f}` : ''})\nfor match in pattern.finditer(text):\n    print(match[0])`, notes };
    }
    case 'Java': {
      const f = pick(flags, { i: 'Pattern.CASE_INSENSITIVE', m: 'Pattern.MULTILINE', s: 'Pattern.DOTALL' }, ' | ');
      return { code: `Matcher matcher = Pattern.compile(${quoted(p)}${f ? `, ${f}` : ''}).matcher(text);\nwhile (matcher.find()) System.out.println(matcher.group());`, notes };
    }
    case 'C#': {
      const f = pick(flags, { i: 'RegexOptions.IgnoreCase', m: 'RegexOptions.Multiline', s: 'RegexOptions.Singleline' }, ' | ');
      return { code: `foreach (Match match in Regex.Matches(text, @"${p.replace(/"/g, '""')}"${f ? `, ${f}` : ''}))\n    Console.WriteLine(match.Value);`, notes };
    }
    case 'Go': {
      if (/\(\?(?:=|!|<=|<!)|\\[1-9]|\\k</.test(p)) notes.push('Go has no look-around and no references to groups, so this pattern does not work there.');
      const g = `${inline ? `(?${inline})` : ''}${p}`;
      return { code: `pattern := regexp.MustCompile(${g.includes('`') ? quoted(g) : `\`${g}\``})\nfor _, match := range pattern.FindAllString(text, -1) {\n\tfmt.Println(match)\n}`, notes };
    }
    case 'PHP': return { code: `preg_match_all('/${slashes(p).replace(/['\\]/g, '\\$&')}/${inline}${flags.includes('u') ? 'u' : ''}', $text, $matches);\nprint_r($matches[0]);`, notes };
    case 'Ruby': {
      if (!flags.includes('m') && /(?:^|[^\\[])[\^$]/.test(p)) notes.push('In Ruby, `^` and `$` always match at line breaks. Use `\\A` and `\\z` for the whole text.');
      return { code: `pattern = /${slashes(p)}/${flags.includes('i') ? 'i' : ''}${flags.includes('s') ? 'm' : ''}\ntext.scan(pattern) { puts $~[0] }`, notes };
    }
    case 'grep': {
      notes.push('`grep` reads one line at a time. `-P` is part of GNU grep; on macOS use `rg -P` or `pcre2grep`.');
      return { code: `grep -oP${flags.includes('i') ? 'i' : ''} -- '${p.replace(/'/g, "'\\''")}' file.txt`, notes };
    }
  }
}
