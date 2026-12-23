/** Text ⇄ C++ string literal. */
export const MAX_CPP = 100_000;
const NAMED: Record<string, string> = { a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };

function check(s: string) { if (s.length > MAX_CPP) throw new Error(`Input is longer than ${MAX_CPP.toLocaleString()} characters.`); }

/** One ordinary literal per line of text. Control characters use three octal digits, which cannot run into the next character. */
export function textToCpp(src: string): string {
  check(src);
  const esc = (s: string) => s.replace(/[\\"]/g, '\\$&').replace(/[\x00-\x1f\x7f]/g, c => {
    const name = Object.keys(NAMED).find(k => NAMED[k] === c && /[a-z]/.test(k));
    return name ? `\\${name}` : `\\${c.charCodeAt(0).toString(8).padStart(3, '0')}`;
  });
  // ??= and similar are trigraphs before C++17.
  const lines = src.split(/(?<=\n)/).map(l => `"${esc(l).replace(/\?(?=\?)/g, '?\\')}"`);
  return lines.join('\n') || '""';
}

/** Raw literal: nothing is escaped. The delimiter grows until the text does not contain it. */
export function textToRaw(src: string): string {
  check(src);
  let d = '';
  for (let i = 0; src.includes(`)${d}"`); i++) d = i ? `x${i}` : 'x';
  return `R"${d}(${src})${d}"`;
}

/** Reads one or more neighboring literals, ordinary or raw, with an optional u8, u, U or L prefix. */
export function cppToText(src: string): string {
  check(src);
  const bytes: number[] = [];
  const enc = new TextEncoder();
  const put = (s: string) => { for (const b of enc.encode(s)) bytes.push(b); };
  let p = 0, count = 0, wide = false;
  const fail = (m: string): never => { throw new Error(`${m} at character ${p + 1}.`); };
  const code = (n: number) => { if (n > 0x10ffff || (n >= 0xd800 && n < 0xe000)) fail('Not a valid character'); put(String.fromCodePoint(n)); };
  for (;;) {
    while (p < src.length && /\s/.test(src[p])) p++;
    if (p >= src.length) break;
    const m = /^(u8|u|U|L)?(R?)"/.exec(src.slice(p, p + 5));
    if (!m) return fail('Expected a string literal in double quotes');
    p += m[0].length;
    count++;
    wide = !!m[1] && m[1] !== 'u8';
    if (m[2]) {
      const d = /^([^()\\\s"]{0,16})\(/.exec(src.slice(p, p + 17));
      if (!d) return fail('Invalid raw string delimiter');
      const end = src.indexOf(`)${d[1]}"`, p + d[0].length);
      if (end < 0) return fail('The raw string has no end');
      put(src.slice(p + d[0].length, end));
      p = end + d[1].length + 2;
      continue;
    }
    for (;;) {
      if (p >= src.length || src[p] === '\n') return fail('The string has no closing quote');
      if (src[p] === '"') { p++; break; }
      if (src[p] !== '\\') { const c = String.fromCodePoint(src.codePointAt(p)!); put(c); p += c.length; continue; }
      const c = src[p + 1] ?? '';
      if (Object.hasOwn(NAMED, c)) { put(NAMED[c]); p += 2; continue; }
      if (c === '\n') { p += 2; continue; }
      const rest = src.slice(p + 1, p + 40);
      const u = /^(?:u([0-9a-fA-F]{4})|U([0-9a-fA-F]{8}))/.exec(rest);
      const n = /^(?:x([0-9a-fA-F]+)|([0-7]{1,3}))/.exec(rest);
      if (u) code(parseInt(u[1] ?? u[2], 16));
      else if (n) {
        const v = n[1] ? parseInt(n[1], 16) : parseInt(n[2], 8);
        if (wide) code(v); else if (v > 255) fail('This escape does not fit in one byte'); else bytes.push(v);
      } else return fail('Unknown escape');
      p += 1 + (u ?? n)![0].length;
    }
  }
  if (!count) throw new Error('Enter a string literal, e.g. "a\\n".');
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new Uint8Array(bytes)); } catch { throw new Error('The bytes in this string are not UTF-8 text.'); }
}
