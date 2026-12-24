/// <reference lib="webworker" />
// Runs user regexes off the main thread; the page terminates this worker on timeout,
// which protects against catastrophic backtracking.
interface Req { pattern: string; flags: string; text: string; replace: string }
self.onmessage = (e: MessageEvent<Req>) => {
  const { pattern, flags, text, replace } = e.data;
  try {
    const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
    const matches: { index: number; text: string; groups: (string | undefined)[] }[] = [];
    let names: string[] = [];
    let m: RegExpExecArray | null;
    while (matches.length < 1000 && (m = re.exec(text))) {
      if (m.groups) names = Object.keys(m.groups);
      matches.push({ index: m.index, text: m[0], groups: m.slice(1) });
      if (m[0] === '') re.lastIndex++;
      // Without `g`, only the first match counts.
      if (!flags.includes('g')) break;
    }
    // The replacement is a text with `$1`, `$&` and `$<name>`, never code.
    const replaced = text.replace(new RegExp(pattern, flags), replace);
    self.postMessage({ ok: true, matches, names, replaced: replaced.slice(0, 200000) });
  } catch (err) {
    self.postMessage({ ok: false, error: (err as Error).message });
  }
};
