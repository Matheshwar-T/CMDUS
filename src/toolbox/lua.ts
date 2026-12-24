/** JSON → the same data as a Lua table. */
const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'global', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while']);
const ESCAPES: Record<string, string> = { '\n': '\\n', '\r': '\\r', '\t': '\\t', '"': '\\"', '\\': '\\\\' };

function text(s: string): string {
  // Three digits, so that a digit after it does not belong to the escape.
  return `"${s.replace(/["\\\u0000-\u001f\u007f]/g, c => ESCAPES[c] ?? `\\${String(c.charCodeAt(0)).padStart(3, '0')}`)}"`;
}

function number(n: number): string {
  if (!Number.isFinite(n)) return n > 0 ? 'math.huge' : '-math.huge';
  return Number.isInteger(n) && Math.abs(n) < 2 ** 63 ? BigInt(n).toString() : String(n);
}

export function jsonToLua(src: string): string {
  const value = (v: unknown, pad: string): string => {
    if (typeof v === 'string') return text(v);
    if (typeof v === 'number') return number(v);
    if (v === null) return 'nil';
    if (typeof v !== 'object') return String(v);
    const deeper = `${pad}  `;
    const items = Array.isArray(v) ? v.map(x => value(x, deeper)) : Object.entries(v as object).map(([k, x]) => `${/^[A-Za-z_]\w*$/.test(k) && !KEYWORDS.has(k) ? k : `[${text(k)}]`} = ${value(x, deeper)}`);
    if (!items.length) return '{}';
    const line = `{ ${items.join(', ')} }`;
    return Array.isArray(v) && line.length <= 60 && !line.includes('\n') ? line : `{\n${items.map(i => `${deeper}${i},`).join('\n')}\n${pad}}`;
  };
  return `return ${value(JSON.parse(src), '')}\n`;
}
