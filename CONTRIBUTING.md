# Contributing

1. `npm install`, then `npm run dev`.
2. Before opening a PR, run `npm test` and `npm run build`. Both must pass.

## Adding curated command knowledge

Add a `CommandSpec` to `data/packs/core-posix.json` or `core-windows.json` (schema: `src/knowledge/schema.ts`).

- Write the text yourself, based on the tool's official manual, and set `docUrl` to that source. Do not paste copyrighted manual text.
- Only document options you have checked. Leave the rest out; CMDUS will label them *unknown*.
- Add a test in `tests/explain.test.ts` for any non-obvious parsing.

## Parser changes

Keep source ranges exact: every node's `raw` must equal `source.slice(start, end)`. The fuzz test checks this.
