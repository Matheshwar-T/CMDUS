# Third-party notices

## tldr-pages

Command pages in `public/packs/tldr/` are derived from [tldr-pages](https://github.com/tldr-pages/tldr), commit `7e296730aa64`.
© tldr-pages team and contributors. Licensed under the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/).
Changes: pages were parsed into JSON, sharded and assigned categories. Text is otherwise unchanged.

## npm dependencies

React, React DOM and react-router (MIT). acorn and acorn-jsx (MIT) parse JavaScript and JSX, @sveltejs/acorn-typescript (MIT) parses TypeScript. The list of attribute names in `src/engine/react.ts` comes from the source of React (MIT, © Meta Platforms, Inc. and affiliates). yaml by Eemeli Aro (ISC), used by the YAML ⇄ JSON tool and loaded only when that tool opens. smol-toml (BSD-3-Clause), used by the TOML ⇄ JSON tool in the same way. Build and test tooling: Vite, Vitest, TypeScript and @vitejs/plugin-react (MIT / Apache-2.0). See `package-lock.json` for the full tree.

## Curated content

The curated packs, cheat sheets and tips in `data/` are original text written for CMDUS (MIT). They summarize facts from each tool's official documentation, which is linked from every spec.
