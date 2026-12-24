# Third-party notices

## tldr-pages

Command pages in `public/packs/tldr/` are derived from [tldr-pages](https://github.com/tldr-pages/tldr), commit `7e296730aa64`.
© tldr-pages team and contributors. Licensed under the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/).
Changes: pages were parsed into JSON, sharded and assigned categories. Text is otherwise unchanged.

## npm dependencies

React, React DOM and react-router (MIT). acorn and acorn-jsx (MIT) parse JavaScript and JSX, @sveltejs/acorn-typescript (MIT) parses TypeScript. The list of attribute names in `src/engine/react.ts` comes from the source of React (MIT, © Meta Platforms, Inc. and affiliates). yaml by Eemeli Aro (ISC), used by the YAML ⇄ JSON tool and loaded only when that tool opens. smol-toml (BSD-3-Clause), used by the TOML ⇄ JSON tool in the same way. Build and test tooling: Vite, Vitest, TypeScript and @vitejs/plugin-react (MIT / Apache-2.0). See `package-lock.json` for the full tree.

## GitHub CLI

Many descriptions of commands and options of `gh` in `data/packs/core-posix.json`, and the lists of field names in `src/engine/ghdata.ts`, are taken or adapted from the help texts of [GitHub CLI](https://github.com/cli/cli) 2.92 (MIT, Copyright (c) 2019 GitHub Inc.):

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## GitHub Actions

The names of keys, events, activity types and permissions in `src/engine/actionsdata.ts` follow the workflow schema of [actions/languageservices](https://github.com/actions/languageservices) (MIT, Copyright GitHub). The names of inputs and outputs come from the `action.yml` files of the listed actions. The descriptions are original text.

## Curated content

The curated packs, cheat sheets and tips in `data/` are original text written for CMDUS (MIT), except the texts of GitHub CLI named above. They summarize facts from each tool's official documentation, which is linked from every spec.
