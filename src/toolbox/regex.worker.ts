/// <reference lib="webworker" />
// Runs user regexes off the main thread; the page terminates this worker on timeout,
// which protects against catastrophic backtracking.
interface Req { pattern: string; flags: string; text: string }
self.onmessage = (e: MessageEvent<Req>) => {
  const { pattern, flags, text } = e.data;
  try {
    const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
    const matches: { index: number; text: string; groups: (string | undefined)[] }[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) && matches.length < 1000) {
      matches.push({ index: m.index, text: m[0], groups: m.slice(1) });
      if (m[0] === '') re.lastIndex++;
    }
    self.postMessage({ ok: true, matches });
  } catch (err) {
    self.postMessage({ ok: false, error: (err as Error).message });
  }
};
