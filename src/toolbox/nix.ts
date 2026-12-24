/** JSON → the same data as a Nix expression. */
const KEYWORDS = new Set(['assert', 'else', 'if', 'in', 'inherit', 'let', 'or', 'rec', 'then', 'with']);
const ESCAPES: Record<string, string> = { '\n': '\\n', '\r': '\\r', '\t': '\\t', '"': '\\"', '\\': '\\\\', '${': '\\${' };

function text(s: string): string {
  if (s.includes('\0')) throw new Error('A text contains the character U+0000. Nix cannot store it.');
  return `"${s.replace(/\$\{|["\\\n\r\t]/g, c => ESCAPES[c])}"`;
}

function number(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 2 ** 63) return BigInt(n).toString();
  const s = String(n);
  // Nix reads `1e+21` as a call of the function 1, so a fraction needs its dot.
  return /\./.test(s) ? s : s.replace(/^-?\d+/, d => `${d}.0`);
}

export function jsonToNix(src: string): string {
  const value = (v: unknown, pad: string, inList = false): string => {
    const deeper = `${pad}  `;
    if (typeof v === 'string') return text(v);
    if (typeof v === 'number') return inList && v < 0 ? `(${number(v)})` : number(v);
    if (Array.isArray(v)) {
      if (!v.length) return '[ ]';
      const items = v.map(x => value(x, deeper, true)), line = `[ ${items.join(' ')} ]`;
      return line.length <= 60 && !line.includes('\n') ? line : `[\n${items.map(i => deeper + i).join('\n')}\n${pad}]`;
    }
    if (v && typeof v === 'object') {
      const entries = Object.entries(v);
      if (!entries.length) return '{ }';
      return `{\n${entries.map(([k, x]) => `${deeper}${/^[A-Za-z_][\w'-]*$/.test(k) && !KEYWORDS.has(k) ? k : text(k)} = ${value(x, deeper)};`).join('\n')}\n${pad}}`;
    }
    return String(v);
  };
  return `${value(JSON.parse(src), '')}\n`;
}
