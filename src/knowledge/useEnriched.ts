import { useEffect, useState } from 'react';
import { enrich, type Page } from '../engine/enrich';
import type { Explanation } from '../engine/types';
import { getRecord, pagesFor } from './library';

/** Fills gaps from the imported tldr pages (local files) once they load. `hint` is the page the user came from. */
export function useEnriched<T extends Explanation | null>(r: T, hint: string | null = null): T {
  const [done, setDone] = useState<{ from: Explanation; hint: string | null; to: Explanation } | null>(null);
  useEffect(() => {
    if (!r) return;
    let live = true;
    const page: Promise<Page | undefined> = hint && /^[\w-]+\/[^/]+$/.test(hint) ? getRecord(hint) : Promise.resolve(undefined);
    // If the packs cannot be loaded, the plain explanation stays.
    Promise.all([pagesFor(r), page]).then(([pages, h]) => { if (live) setDone({ from: r, hint, to: enrich(r, pages, h) }); }).catch(() => undefined);
    return () => { live = false; };
  }, [r, hint]);
  return done && done.from === r && done.hint === hint ? done.to as T : r;
}
