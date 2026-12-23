/** HTML escaping: text ⇄ HTML text. */
import { decodeEntity } from '../engine/entities';

export const MAX_HTML = 200_000;
const check = (s: string) => { if (s.length > MAX_HTML) throw new Error(`Input is longer than ${MAX_HTML.toLocaleString()} characters.`); };
const BASIC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(src: string): string { check(src); return src.replace(/[&<>"']/g, c => BASIC[c]); }
/** Also writes every character outside ASCII as a number. */
export function escapeAscii(src: string): string { return escapeHtml(src).replace(/[^\x00-\x7f]/gu, c => `&#${c.codePointAt(0)};`); }
/** Decodes numbers and the names of HTML 4. Unknown names stay as they are and are listed. */
export function unescapeHtml(src: string): { text: string; unknown: string[] } {
  check(src);
  const unknown = new Set<string>();
  const text = src.replace(/&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/gi, m => { const c = decodeEntity(m); if (c === undefined) unknown.add(m); return c ?? m; });
  return { text, unknown: [...unknown] };
}
