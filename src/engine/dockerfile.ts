/** Dockerfile explainer: instructions, their flags and arguments. RUN bodies go through the Bash engine. */
import type { CommandSummary, Confidence, Diagnostic, Explanation, SyntaxKind, SyntaxNode } from './types';

const INSTRUCTIONS: Record<string, string> = {
  FROM: 'Starts a build stage from a base image.', RUN: 'Runs a command while building and saves the result as a layer.', CMD: 'Default command when a container starts. Arguments after the image name in `docker run` replace it.',
  ENTRYPOINT: 'Program that always runs when a container starts. CMD and `docker run` arguments are added to it.', COPY: 'Copies files from the build context, a stage or an image.', ADD: 'Like COPY, but also downloads URLs and unpacks local tar archives. Prefer COPY for plain files.',
  WORKDIR: 'Sets the working directory for the instructions below and for the container. It is created if missing.', ENV: 'Sets environment variables for the build and the container.', ARG: 'Declares a variable that `docker build --build-arg` can set. It is not kept in the container.',
  EXPOSE: 'Documents the port the program listens on. It does not publish it; use `docker run -p`.', USER: 'Sets the user for the instructions below and for the container.', VOLUME: 'Marks paths whose data is stored outside the container layer.',
  LABEL: 'Adds metadata to the image.', HEALTHCHECK: 'Tells Docker how to test that the container works.', SHELL: 'Sets the shell used by the shell form of RUN, CMD and ENTRYPOINT.', STOPSIGNAL: 'Signal sent to stop the container.', ONBUILD: 'Runs the instruction later, when another image is built from this one.', MAINTAINER: 'Deprecated author field. Use a LABEL instead.',
};
const FLAGS: Record<string, Record<string, string>> = {
  FROM: { '--platform': 'Platform of the base image, e.g. `linux/amd64`.' },
  RUN: { '--mount': 'Mount available only during this step: `type=cache`, `bind`, `secret`, `ssh` or `tmpfs`.', '--network': 'Network for this step: `default`, `none` or `host`.', '--security': 'Security mode: `sandbox` or `insecure`.', '--device': 'Device for this step.' },
  COPY: { '--from': 'Copy from this stage, image or context instead of the build context.', '--chown': 'Owner of the copied files, as `user:group`.', '--chmod': 'Permissions of the copied files.', '--link': 'Copy into a separate layer, so it can be reused when earlier layers change.', '--parents': 'Keep the parent directories of the source.', '--exclude': 'Skip files that match this pattern.' },
  HEALTHCHECK: { '--interval': 'Time between checks (default 30s).', '--timeout': 'Longest time for one check (default 30s).', '--start-period': 'Start-up time during which failures do not count.', '--start-interval': 'Time between checks during the start period.', '--retries': 'Failures in a row before the container is unhealthy (default 3).' },
};
FLAGS.ADD = { '--chown': FLAGS.COPY['--chown'], '--chmod': FLAGS.COPY['--chmod'], '--link': FLAGS.COPY['--link'], '--exclude': FLAGS.COPY['--exclude'], '--checksum': 'Expected checksum of the downloaded file.', '--keep-git-dir': 'Keep the .git directory of a Git source.', '--unpack': 'Whether to unpack archives.' };

const FIRST = /^(?:[ \t]*(?:#.*|ARG[ \t].*)?\r?\n)*[ \t]*FROM[ \t]+(?:--platform=\S+[ \t]+)?[\w./:$@{}-]+(?:[ \t]+AS[ \t]+[\w.-]+)?[ \t]*(?:\r?\n|$)/;
/** Uppercase FROM first, alone on its line: a Dockerfile, not SQL or prose. */
export const looksLikeDockerfile = (s: string) => FIRST.test(s.slice(0, 4000));

export function explainDockerfile(src: string, shell: (s: string) => Explanation): { nodes: SyntaxNode[]; commands: CommandSummary[]; diagnostics: Diagnostic[] } {
  const nodes: SyntaxNode[] = [], commands: CommandSummary[] = [], diagnostics: Diagnostic[] = [];
  let n = 0, started = false, shells = 0;
  const seen: Record<string, boolean> = {};
  const add = (kind: SyntaxKind, start: number, end: number, explanation: string, parent?: SyntaxNode, confidence: Confidence = 'verified', role?: string): SyntaxNode => {
    const node: SyntaxNode = { id: `d${n++}`, kind, start, end, raw: src.slice(start, end), explanation, confidence, children: [], parent: parent?.id, role };
    (parent ? parent.children : nodes).push(node);
    return node;
  };
  const report = (severity: Diagnostic['severity'], message: string, start: number, end: number) => { diagnostics.push({ severity, message, start, end }); };

  /** Explains shell text and moves the result to its place in the file. Comment lines inside it become spaces. */
  const runShell = (start: number, end: number) => {
    const body = src.slice(start, end).split('\n').map((l, k) => (k && /^\s*#/.test(l) ? ' '.repeat(l.length + 1) : l + '\n')).join('').slice(0, end - start);
    const r = shell(body);
    const k = shells++;
    const move = <T extends { start: number; end: number }>(x: T): T => ({ ...x, start: x.start + start, end: x.end + start });
    const fix = (x: SyntaxNode): SyntaxNode => ({ ...move(x), id: `s${k}${x.id}`, parent: x.parent && `s${k}${x.parent}`, raw: src.slice(x.start + start, x.end + start), children: x.children.map(fix) });
    nodes.push(...r.nodes.map(fix));
    commands.push(...r.commands.map(move));
    diagnostics.push(...r.diagnostics.map(move));
  };
  const execForm = (start: number, end: number, name: string) => {
    let ok = false;
    try { const v: unknown = JSON.parse(src.slice(start, end).replace(/\\\n/g, ' ')); ok = Array.isArray(v) && v.every(x => typeof x === 'string'); } catch { /* reported below */ }
    if (!ok) { report('warning', `This is not a valid JSON array, so ${name} treats it as shell text. Use double quotes.`, start, end); return false; }
    const list = add('argument', start, end, name === 'COPY' || name === 'ADD' ? 'JSON form: needed for paths with spaces. The last path is the target.' : name === 'VOLUME' ? 'Paths to keep outside the container layer.' : name === 'SHELL' ? 'The shell and its arguments.' : 'Exec form: runs the program directly, without a shell, so it receives stop signals.');
    let k = 0;
    for (const m of src.slice(start, end).matchAll(/"(?:\\.|[^"\\])*"/g)) { add('string', start + m.index, start + m.index + m[0].length, /^(COPY|ADD|VOLUME)$/.test(name) ? 'Path.' : k === 0 && name !== 'CMD' ? 'Program.' : k === 0 ? 'Program, or the first argument when ENTRYPOINT is set.' : 'Argument.', list); k++; }
    return true;
  };

  const esc = /^\s*#\s*escape\s*=\s*`/i.test(src) ? '`' : '\\';
  let p = 0;
  while (p < src.length) {
    const lineEnd = (i: number) => { const e = src.indexOf('\n', i); return e < 0 ? src.length : e; };
    let end = lineEnd(p);
    const line = src.slice(p, end);
    if (!line.trim()) { p = end + 1; continue; }
    const at = p + line.search(/\S/);
    if (src[at] === '#') {
      const directive = !started && /^#\s*(syntax|escape|check)\s*=/i.exec(src.slice(at, end));
      add('comment', at, end, directive ? `Parser directive: ${{ syntax: 'which Dockerfile syntax version to use', escape: 'which character continues a line', check: 'which build checks to skip' }[directive[1].toLowerCase()]}.` : 'Comment: ignored.');
      p = end + 1;
      continue;
    }
    // A trailing escape continues the instruction; comment lines in between are skipped.
    let cur = line;
    while (end < src.length && (cur.trimEnd().endsWith(esc) || (/^\s*#/.test(cur) && cur !== line))) { const s = end + 1; end = lineEnd(s); cur = src.slice(s, end); }
    const m = /^([A-Za-z]+)(?=\s|$)/.exec(src.slice(at, end));
    const name = m?.[1].toUpperCase() ?? '';
    // Heredoc bodies belong to the instruction.
    const doc = /^(RUN|COPY|ADD)$/.test(name) ? /<<-?\s*(["']?)([A-Za-z_]\w*)\1/.exec(src.slice(at, end)) : null;
    let docStart = -1;
    if (doc) { docStart = end + 1; const re = new RegExp(`^\\t*${doc[2]}\\s*$`); let q = docStart; while (q < src.length) { const e = lineEnd(q); end = e; if (re.test(src.slice(q, e))) break; q = e + 1; } }
    p = end + 1;
    let stop = end; while (stop > at && /\s/.test(src[stop - 1])) stop--;
    if (!m || !INSTRUCTIONS[name]) { add('unknown', at, stop, 'Not a Dockerfile instruction.', undefined, 'structural'); report('error', `Unknown instruction ${JSON.stringify(src.slice(at, Math.min(stop, at + 30)))}.`, at, stop); started = true; continue; }
    if (!started && name !== 'FROM' && name !== 'ARG') report('error', 'A Dockerfile must start with FROM. Only ARG may come before it.', at, at + m[0].length);
    if (name !== 'ARG' || started) started = true;
    if (name === 'FROM') for (const k of Object.keys(seen)) delete seen[k];
    if (/^(CMD|ENTRYPOINT|HEALTHCHECK)$/.test(name)) { if (seen[name]) report('warning', `Only the last ${name} in a stage counts.`, at, at + m[0].length); seen[name] = true; }
    add('keyword', at, at + m[0].length, INSTRUCTIONS[name], undefined, 'verified', name);
    let i = at + m[0].length;
    const skip = () => { while (i < stop && (/\s/.test(src[i]) || (src[i] === esc && /^.[ \t]*\n/.test(src.slice(i, i + 40))))) i++; };
    skip();
    if (name === 'ONBUILD') { p = i; if (i >= stop) p = end + 1; continue; }
    for (let f = /^--[\w-]+(=("[^"]*"|\S)*)?/.exec(src.slice(i, stop)); f && FLAGS[name]; f = /^--[\w-]+(=("[^"]*"|\S)*)?/.exec(src.slice(i, stop))) {
      const [flag] = f[0].split('=');
      const text = FLAGS[name][flag];
      const o = add('option', i, i + f[0].length, text ?? `${flag} is not a documented option of ${name}.`, undefined, text ? 'verified' : 'unknown');
      if (f[0].length > flag.length + 1) add('option-value', i + flag.length + 1, i + f[0].length, `Value for ${flag}.`, o);
      i += f[0].length;
      skip();
    }
    if (i >= stop) { report('error', `${name} needs an argument.`, at, stop); continue; }
    if (doc && docStart > 0) {
      add('operator', i, docStart - 1, name === 'RUN' ? 'Here-document: the lines below are the script to run.' : 'Here-document: the lines below become the file content.');
      const last = src.lastIndexOf('\n', stop - 1) + 1;
      if (last > docStart) { if (name === 'RUN') runShell(docStart, last - 1); else add('string', docStart, last - 1, 'Content of the file.'); }
      if (last >= docStart) add('operator', last, stop, 'Ends the here-document.');
      continue;
    }
    if (name === 'HEALTHCHECK') {
      if (/^NONE\s*$/i.test(src.slice(i, stop))) { add('keyword', i, stop, 'Turns off the health check of the base image.'); continue; }
      const c = /^CMD(?=\s)/i.exec(src.slice(i, stop));
      if (!c) { report('error', 'HEALTHCHECK needs CMD or NONE.', i, stop); add('unknown', i, stop, 'Expected CMD or NONE.', undefined, 'structural'); continue; }
      add('keyword', i, i + 3, 'The check: exit code 0 means healthy, 1 means unhealthy.'); i += 3; skip();
    }
    if (/^(RUN|CMD|ENTRYPOINT|HEALTHCHECK)$/.test(name)) { if (src[i] !== '[' || !execForm(i, stop, name)) runShell(i, stop); continue; }
    if (/^(COPY|ADD|VOLUME|SHELL)$/.test(name) && src[i] === '[' && execForm(i, stop, name)) continue;
    // Remaining instructions: words, with quotes kept whole.
    const words: [number, number][] = [];
    for (const w of src.slice(i, stop).matchAll(/(?:"(?:\\.|[^"\\])*"|'[^']*'|\\[^\n]|[^\s"'\\])+/g)) if (w[0] !== esc) words.push([i + w.index, i + w.index + w[0].length]);
    const legacy = name === 'ENV' && words.length > 1 && !src.slice(...words[0]).includes('=');
    if (name === 'MAINTAINER' || legacy) {
      if (legacy) { add('assignment', words[0][0], words[0][1], 'Variable name (old form without `=`).'); add('string', words[1][0], stop, 'Value: the rest of the line.'); } else add('string', i, stop, 'Author.');
      continue;
    }
    if (/^(COPY|ADD)$/.test(name) && words.length < 2) report('error', `${name} needs a source and a target.`, i, stop);
    words.forEach(([s, e], k) => {
      const w = src.slice(s, e), lastWord = k === words.length - 1;
      if (name === 'FROM') {
        if (k === 0) {
          add('argument', s, e, w === 'scratch' ? 'The empty image.' : `Base image or earlier stage \`${w}\`.${w.includes('@sha256:') ? ' The digest fixes the exact version.' : ''}`);
          if (/^[\w./-]+(:latest)?$/.test(w) && w !== 'scratch' && !nodes.some(x => x.role === 'stage' && x.raw === w)) report('info', `${w} has no fixed version, so a later build may use a different image. Add a tag such as :1.2.`, s, e);
        } else if (/^as$/i.test(w)) add('keyword', s, e, 'Names this stage.');
        else add('identifier', s, e, 'Stage name, for `COPY --from` and `docker build --target`.', undefined, 'verified', 'stage');
      } else if (name === 'COPY' || name === 'ADD') add(/^https?:/.test(w) ? 'url' : 'path', s, e, lastWord ? 'Target path in the image.' : name === 'ADD' && /^https?:/.test(w) ? 'URL to download.' : 'Source path.');
      else if (/^(ENV|ARG|LABEL)$/.test(name)) {
        const eq = w.indexOf('='), key = eq < 0 ? w : w.slice(0, eq);
        add('assignment', s, e, name === 'LABEL' ? `Label \`${key}\`.` : name === 'ARG' ? `Build variable \`${key}\`${eq < 0 ? ', without a default' : ' with a default value'}.` : `Environment variable \`${key}\`.`);
        if (name !== 'LABEL' && /(PASSWORD|PASSWD|SECRET|TOKEN|API_?KEY|PRIVATE_KEY)/i.test(key)) report('warning', `${key} looks like a secret. ${name} values can be read from the image. Use RUN --mount=type=secret.`, s, e);
      } else if (name === 'EXPOSE') add('number', s, e, `Port${/\/udp$/i.test(w) ? ' (UDP)' : /\$/.test(w) ? ' from a variable' : ' (TCP)'}.`);
      else add(name === 'WORKDIR' || name === 'VOLUME' ? 'path' : 'argument', s, e, { WORKDIR: 'Directory in the image.', VOLUME: 'Path kept outside the container layer.', USER: 'User name or UID, optionally with `:group`.', STOPSIGNAL: 'Signal name or number.' }[name] ?? 'Argument.');
    });
  }
  return { nodes, commands, diagnostics };
}
