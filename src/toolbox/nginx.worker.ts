/// <reference lib="webworker" />
// Regular expressions of a configuration run off the main thread; the page terminates this worker on timeout.
import { findLocation } from './nginx';
self.onmessage = (e: MessageEvent<{ config: string; address: string }>) => {
  try {
    self.postMessage({ ok: true, found: findLocation(e.data.config, e.data.address, (pattern, i, text) => {
      // Named groups of PCRE are written `(?P<name>`; in JavaScript they have no `P`.
      try { return new RegExp(pattern.replace(/\(\?P</g, '(?<'), i ? 'i' : '').test(text); }
      catch { throw new Error(`The browser cannot read the regular expression \`${pattern}\`.`); }
    }) });
  } catch (err) { self.postMessage({ ok: false, error: (err as Error).message }); }
};
