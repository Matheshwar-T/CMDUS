/** JSON ⇄ CSV (RFC 4180). */
import { json } from '../engine/json';

export const MAX_CSV = 200_000;
const check = (s: string) => { if (s.length > MAX_CSV) throw new Error(`Input is longer than ${MAX_CSV.toLocaleString()} characters.`); };

/** The problems in a JSON text, with line and column. */
export function jsonProblems(src: string): { error?: string; warnings: string[] } {
  const at = (m: string, i: number) => { const l = src.slice(0, i).split('\n'); return `Line ${l.length}, column ${l[l.length - 1].length + 1}: ${m}`; };
  const d = json(src).diagnostics;
  const bad = d.filter(x => x.severity === 'error').sort((a, b) => a.start - b.start)[0];
  return { error: bad && at(bad.message, bad.start), warnings: d.filter(x => x.severity === 'warning').map(x => at(x.message, x.start)) };
}

export function jsonToCsv(src: string, sep = ','): string {
  check(src);
  let data: unknown;
  try { data = JSON.parse(src); } catch (e) { throw new Error(jsonProblems(src).error ?? (e as Error).message); }
  const rows = Array.isArray(data) ? data : [data];
  if (!rows.length || !rows.every(r => r !== null && typeof r === 'object' && !Array.isArray(r))) throw new Error('Enter an array of objects, e.g. [{"name": "Ann"}].');
  const keys = [...new Set(rows.flatMap(r => Object.keys(r as object)))];
  if (!keys.length) throw new Error('The objects have no keys.');
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return s.includes(sep) || /["\r\n]|^\s|\s$/.test(s) || (keys.length === 1 && !s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys, ...rows.map(r => keys.map(k => (Object.hasOwn(r as object, k) ? (r as Record<string, unknown>)[k] : null)))].map(r => r.map(cell).join(sep)).join('\n');
}

/** The rows with their cells as text. */
export function parseCsv(src: string, sep = ','): string[][] {
  check(src);
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false, line = 1;
  const text = src.replace(/^\uFEFF/, '');
  const endRow = () => { row.push(cell); if (row.length > 1 || cell || quoted) rows.push(row); row = []; cell = ''; quoted = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' && !cell && !quoted) {
      quoted = true;
      const from = line;
      for (i++; ; i++) {
        if (i >= text.length) throw new Error(`Line ${from}: the quoted cell has no end.`);
        if (text[i] === '"') { if (text[i + 1] === '"') { cell += '"'; i++; continue; } break; }
        if (text[i] === '\n') line++;
        cell += text[i];
      }
      if (i + 1 < text.length && text[i + 1] !== sep && !/[\r\n]/.test(text[i + 1])) throw new Error(`Line ${line}: text after a closing quote. Write "" for a quote inside a cell.`);
    } else if (c === sep) { row.push(cell); cell = ''; quoted = false; }
    else if (c === '\n' || (c === '\r' && text[i + 1] !== '\n')) { endRow(); line++; }
    else if (c !== '\r') cell += c;
  }
  endRow();
  return rows;
}

/** Every cell stays text: 007 and long ids are not changed. */
export function csvToJson(src: string, sep = ','): string {
  const [head, ...body] = parseCsv(src, sep);
  if (!head) throw new Error('Enter CSV with a header line.');
  const twice = head.find((h, i) => head.indexOf(h) !== i);
  if (twice !== undefined) throw new Error(`The column "${twice}" is there twice.`);
  const wrong = body.findIndex(r => r.length !== head.length);
  if (wrong >= 0) throw new Error(`Record ${wrong + 1} has ${body[wrong].length} cells, but the header has ${head.length}.`);
  return JSON.stringify(body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]]))), null, 2);
}
