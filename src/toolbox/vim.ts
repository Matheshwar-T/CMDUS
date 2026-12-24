/** Rewrites a vimrc as `init.lua` for Neovim. Lines that have no sure Lua form stay Vim script inside of `vim.cmd`. */
import { OPTIONS } from '../engine/vimdata';

const OPTS = new Map<string, { name: string; type: string }>();
for (const l of OPTIONS.trim().split('\n')) {
  const [names, type] = l.slice(0, l.indexOf('|')).split(':');
  for (const n of names.split('/')) OPTS.set(n, { name: names.split('/')[0], type });
}
/** Options of Vim that Neovim does not have. */
const GONE = new Set('compatible ttymouse pastetoggle cryptmethod termencoding ttyfast ttyscroll ttybuiltin shelltype antialias esckeys key guipty highlight restorescreen balloonexpr'.split(' '));

const str = (s: string) => `"${s.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/[\0-\x1f\x7f]/g, c => `\\${String(c.charCodeAt(0)).padStart(3, '0')}`)}"`;
const list = (a: string[]) => (a.length === 1 ? str(a[0]) : `{ ${a.map(str).join(', ')} }`);
const raw = (s: string) => { let eq = ''; while (s.includes(`]${eq}]`) || s.endsWith(`]${eq}`)) eq += '='; return `[${eq}[${s}]${eq}]`; };
const field = (n: string) => (/^[A-Za-z_]\w*$/.test(n) && !/^(?:and|break|do|else|elseif|end|false|for|function|goto|if|in|local|nil|not|or|repeat|return|then|true|until|while)$/.test(n) ? `.${n}` : `[${str(n)}]`);

/** A plain value as Lua, or undefined for a real expression. */
function literal(v: string): string | undefined {
  v = v.trim();
  if (/^-?(?:\d+|\d+\.\d+|0x[\da-f]+)$/i.test(v)) return /^-?0\d+$/.test(v) ? undefined : v;
  if (/^v:(?:true|false)$/.test(v)) return v.slice(2);
  if (/^'(?:[^']|'')*'$/.test(v)) return str(v.slice(1, -1).replace(/''/g, "'"));
  if (/^"[^"\\]*"$/.test(v)) return str(v.slice(1, -1));
  if (v === '"\\<Space>"') return '" "';
  if (v === '"\\\\"') return '"\\\\"';
  return undefined;
}

/** Removes a comment at the end of a line. Without quotes in the line this is sure. */
function comment(s: string): [string, string] {
  const m = /^([^"']*?)\s+"([^"]*)$/.exec(s);
  return m && !m[1].endsWith('\\') ? [m[1], ` --${m[2].startsWith(' ') ? '' : ' '}${m[2]}`] : [s, ''];
}

function set(rest: string, local: boolean): string[] | undefined {
  const [body, note] = comment(rest), out: string[] = [], base = local ? 'vim.opt_local' : 'vim.opt';
  for (const w of body.match(/(?:\\[\s\S]|[^\s\\])+/g) ?? []) {
    const m = /^(no|inv)?([a-z]+)(?:(!)|([-+^]?=|:)([\s\S]*))?$/.exec(w);
    if (!m) return undefined;
    let prefix = m[1] ?? '', o = OPTS.get(prefix + m[2]);
    if (o) prefix = ''; else o = OPTS.get(m[2]);
    if (!o || prefix && o.type !== 'b' || (o.type === 'b') === !!m[4]) return undefined;
    if (GONE.has(o.name)) { out.push(`-- Neovim has no option \`${o.name}\`: set ${w}`); continue; }
    const at = `${base}${field(o.name)}`;
    if (m[3] || prefix === 'inv') { out.push(`${at} = not ${at}:get()`); continue; }
    if (!m[4]) { if (o.type !== 'b') return undefined; out.push(`${at} = ${prefix !== 'no'}`); continue; }
    const v = m[5].replace(/\\([\s\S])/g, '$1');
    if (o.type === 'n' && !/^-?\d+$/.test(v) || /\$\w/.test(v) && o.type === 's') return undefined;
    const lua = o.type === 'n' ? String(+v) : str(v);
    out.push(m[4].length === 1 ? `${at} = ${lua}` : o.type === 'n' ? `${at} = ${at}:get() ${{ '+': '+', '-': '-', '^': '*' }[m[4][0]]} ${lua}` : `${at}:${{ '+': 'append', '-': 'remove', '^': 'prepend' }[m[4][0]]}(${lua})`);
  }
  if (out.length && note) out[out.length - 1] += note;
  return out.length ? out : undefined;
}

function map(name: string, bang: boolean, rest: string): string | undefined {
  const un = name.includes('un'), nore = name.includes('nore');
  const mode = bang ? '!' : /^[nvxsoict](?=nore|un|map)/.test(name) && !/^(?:noremap|unmap|map)$/.test(name) ? name[0] : '';
  const opts: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = /^<(silent|buffer|expr|nowait|unique|script|special)>\s*/i.exec(rest))) {
    const f = m[1].toLowerCase();
    if (f === 'script' || f === 'special') return undefined;
    if (!opts.includes(`${f} = true`)) opts.push(`${f} = true`);
    rest = rest.slice(m[0].length);
  }
  if (/<SID>|(?:^|[^\\])\||\bs:|\x16/i.test(rest)) return undefined;
  rest = rest.replace(/\\\|/g, '|');
  m = /^(\S+)(?:\s+([\s\S]+))?$/.exec(rest);
  if (!m) return undefined;
  const lhs = m[1], tail = (o: string[]) => (o.length ? `, { ${o.join(', ')} }` : '');
  if (un) return m[2]?.trim() ? undefined : `vim.keymap.del(${str(mode)}, ${str(lhs)}${tail(opts)})`;
  if (!m[2]) return undefined;
  if (!nore) opts.push('remap = true');
  return `vim.keymap.set(${str(mode)}, ${str(lhs)}, ${str(m[2])}${tail(opts)})`;
}

/** Splits `*.c,*.{h,hpp}` at commas outside of braces. */
function patterns(s: string): string[] { const out = ['']; let d = 0; for (const c of s) { if (c === '{') d++; else if (c === '}') d--; if (c === ',' && !d) out.push(''); else out[out.length - 1] += c; } return out.filter(Boolean); }

function autocmd(rest: string, group: boolean): string | undefined {
  const m = /^([A-Za-z]+(?:,[A-Za-z]+)*)\s+(\S+)\s+((?:(?:\+\+once|\+\+nested|nested)\s+)*)([\s\S]+)$/.exec(rest);
  if (!m || /<SID>|\bs:/.test(m[4]) || /^<buffer[=]/.test(m[2])) return undefined;
  const o = [group && 'group = group', m[2] === '<buffer>' ? 'buffer = 0' : `pattern = ${list(patterns(m[2]))}`, m[3].includes('once') && 'once = true', m[3].includes('nested') && 'nested = true', `command = ${str(m[4])}`].filter(Boolean);
  return `vim.api.nvim_create_autocmd(${list(m[1].split(','))}, { ${o.join(', ')} })`;
}

const OPEN = /^(?:silent!?\s+)?(if|for|while|try|fu|fun|func|function|def)\b/, SHUT = /^(?:en|end|endif|endfo|endfor|endw|endwhile|endt|endtry|endf|endfun|endfunc|endfunction|enddef)$/;

export function vimrcToLua(src: string): { code: string; kept: number; notes: string[] } {
  const text = src.replace(/\r/g, '');
  if (/^\s*vim9script\b/m.test(text)) throw new Error('This is Vim9 script. Neovim cannot read it, and this tool only knows the older Vim script.');
  const lines = text.replace(/\n[ \t]*"\\ [^\n]*/g, '').replace(/\n[ \t]*\\/g, '').split('\n');
  const out: string[] = [], notes = new Set<string>();
  let keep: string[] = [], kept = 0, group = '', plug = false;
  const flush = () => { if (keep.length) out.push(keep.length === 1 ? `vim.cmd(${raw(keep[0])})` : `vim.cmd(${raw(`\n${keep.join('\n')}\n`)})`); keep = []; };
  const put = (...l: string[]) => { flush(); out.push(...l); };
  const vimscript = (...l: string[]) => { keep.push(...l); kept += l.length; if (l.some(x => /\bs:\w|<SID>/i.test(x))) notes.add('Some lines use names with `s:`. They only work inside of the same `vim.cmd` block. Rename them if other lines need them.'); };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim().replace(/^:+\s*/, '');
    if (!line) { put(''); continue; }
    if (line[0] === '"') { put(`--${line.slice(1).startsWith(' ') || line.length === 1 ? '' : ' '}${line.slice(1)}`); continue; }
    let m: RegExpExecArray | null;
    // Lua code goes over as it is.
    if ((m = /^lua\s*<<\s*(?:trim\s*)?(\S*)$/.exec(line))) {
      const end = m[1] || '.', body: string[] = [];
      while (++i < lines.length && lines[i].trim() !== end) body.push(lines[i]);
      put(...body); continue;
    }
    if ((m = /^lua\s+([^=\s][\s\S]*)$/.exec(line))) { put(m[1]); continue; }
    if ((m = OPEN.exec(line)) && !/\|\s*end\w*\s*$/.test(line) && !(m[1].startsWith('fu') && !line.includes('('))) {
      const body = [lines[i]];
      let depth = 1;
      while (depth && ++i < lines.length) { const l = lines[i].trim(), w = /^\w+/.exec(l)?.[0] ?? ''; if (SHUT.test(w)) depth--; else if (OPEN.test(l) && !/\|\s*end\w*\s*$/.test(l)) depth++; body.push(lines[i]); }
      if (depth) notes.add(`A block that starts with \`${m[1]}\` has no end.`);
      vimscript(...body); continue;
    }
    if (/=<<|^(?:py\w*|ruby|perl)\s*<</.test(line)) {
      const end = line.split(/\s+/).pop()!, body = [lines[i]];
      while (++i < lines.length) { body.push(lines[i]); if (lines[i].trim() === end) break; }
      vimscript(...body); continue;
    }
    const w = /^([a-zA-Z]+)(!?)\s*([\s\S]*)$/.exec(line), [, cmd, bang, rest] = w ?? ['', '', '', ''];
    // Spaces at the end belong to a mapping: `:b ` waits for a name.
    const keys = rest + /[ \t]*$/.exec(lines[i])![0];
    let r: string[] | string | undefined;
    if (/^(?:se|set|setl|setlocal|setg|setglobal)$/.test(cmd) && !/^setg/.test(cmd)) r = set(rest, cmd.startsWith('setl'));
    else if (cmd === 'let' && (m = /^(g:|b:|w:)?([A-Za-z_][\w#]*)\s*=\s*([\s\S]+)$/.exec(rest))) {
      const [value, note] = comment(m[3]), v = literal(value);
      if (v !== undefined) r = `vim.${(m[1] ?? 'g:')[0]}${field(m[2])} = ${v}${note}`;
    } else if (cmd === 'let' && (m = /^&(?:g:)?([a-z]+)\s*=\s*([\s\S]+)$/.exec(rest))) {
      const o = OPTS.get(m[1]), v = literal(m[2]);
      if (o && v !== undefined && !GONE.has(o.name) && (o.type === 's') === v.startsWith('"')) r = `vim.opt${field(o.name)} = ${o.type === 'b' ? v !== '0' : v}`;
    } else if (/^(?:[nvxsoict]?(?:nore)?map|[nvxsoict]?unmap)$/.test(cmd)) r = map(cmd, !!bang, keys);
    else if (/^(?:nn|vn|xn|ino|no|nm|vm|xm|im|cno|tno|ono)$/.test(cmd)) r = map({ nn: 'nnoremap', vn: 'vnoremap', xn: 'xnoremap', ino: 'inoremap', no: 'noremap', nm: 'nmap', vm: 'vmap', xm: 'xmap', im: 'imap', cno: 'cnoremap', tno: 'tnoremap', ono: 'onoremap' }[cmd]!, !!bang, keys);
    else if (/^(?:colo|colorscheme)$/.test(cmd) && /^[\w.-]+$/.test(rest)) r = `vim.cmd.colorscheme(${str(rest)})`;
    else if (/^(?:aug|augroup)$/.test(cmd) && rest) {
      if (/^end$/i.test(rest)) { group = ''; r = []; }
      else {
        let clear = false;
        for (let k = i + 1; k < lines.length && !/^\s*aug(?:roup)?\s+end\b/i.test(lines[k]); k++) if (/^\s*au(?:tocmd)?!\s*$/.test(lines[k])) clear = true;
        group = rest; r = `local group = vim.api.nvim_create_augroup(${str(rest)}, { clear = ${clear} })`;
      }
    } else if (/^(?:au|autocmd)$/.test(cmd)) { if (bang && !rest && group) r = []; else if (!bang) r = autocmd(rest, !!group); }
    else if (/^(?:sy|syn|syntax)$/.test(cmd) && /^(?:on|enable)$/.test(rest) || /^(?:filet|filetype)$/.test(cmd) && /^(?:(?:plugin|indent)\s+)*on$/.test(rest)) r = `-- Neovim does this by itself: ${line}`;
    else if (cmd === 'call' && (m = /^plug#(begin|end)\(\s*((?:'[^']*'|"[^"\\]*")?)\s*\)$/.exec(rest))) {
      plug = m[1] === 'begin';
      r = plug ? ['local Plug = vim.fn["plug#"]', `vim.call("plug#begin"${m[2] ? `, ${literal(m[2])}` : ''})`] : 'vim.call("plug#end")';
    } else if (cmd === 'Plug' && plug && (m = /^('[^']*'|"[^"\\]*")\s*(?:"\s.*)?$/.exec(rest))) r = `Plug(${literal(m[1])})`;
    if (r === undefined) vimscript(...(group && /^au/.test(cmd) ? [`augroup ${group}`, line, 'augroup END'] : [line])); else put(...(typeof r === 'string' ? [r] : r));
  }
  flush();
  if (/\bplug#begin\b/.test(text) && out.some(l => /vim\.cmd\(\[=*\[(?:\n)?Plug /.test(l))) notes.add('A `Plug` line with options stays Vim script. vim-plug also accepts them as a Lua table.');
  return { code: `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`, kept, notes: [...notes] };
}
