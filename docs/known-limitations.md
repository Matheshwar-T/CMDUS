# Known limitations

- Option-level explanations written from official documentation exist only for the 104 curated commands. For other programs, a flag is explained by quoting a tldr example that uses it, which shows its use but not its exact meaning. Flags that no example uses are marked *unknown*.
- The YAML, TOML, CSS and Markdown explainers describe syntax. They are not validators; use the Toolbox to validate YAML and TOML. CSS properties outside the built-in list are named but not described.
- Bash `case … esac` patterns, here-documents and arrays are tokenized but not explained in detail.
- Zsh and fish-specific syntax is parsed with the POSIX rules. Cisco IOS has library pages but no dedicated parser.
- SQL analysis is clause-level only, with no dialect-specific grammar.
- The Markdown renderer covers a CommonMark/GFM subset: no reference-style links, footnotes, images or raw HTML (HTML is shown as text on purpose).
- Go flags placed after `go run` files are passed to the program and shown as program arguments, not explained.
- Python: arguments after a script name, `-c` code or `uv run`/`poetry run` commands are passed through and not explained. Third-party `-m` modules other than `pip`, `pytest` and `uv` are unknown.
- Docker: swarm, service, node, stack, secret, plugin, manifest and scout commands have no curated spec. `RUN` code in a Dockerfile is always read as Bash, also in Windows images. The `docker run` converter covers the options that map directly to Compose and lists the ones it leaves out.
- JavaScript: package.json script names used as bare commands (`yarn dev`, `pnpm build`, `bun dev`) are identified as scripts, but what they do is project-specific. Arguments after `npm run <script> --` are passed through unexplained.
- jq: the filter program is explained as one string; its operators and functions are not broken down.
- CSS: the toolbox formatter keeps a space before `:` (it cannot tell selectors from declarations without a full parser) and does not reorder or shorten values.
- YAML: `yq` options follow the Go yq v4 by Mike Farah; the Python `yq` (a jq wrapper) is not described. The toolbox parses YAML 1.2, so results can differ from YAML 1.1 tools such as PyYAML.
- TOML: `taplo` and `tombi` have manuals and explanations but no library pages, because tldr-pages does not cover them. The toolbox converter drops comments.
- Only 1,537 of the 7,729 imported pages have a category. The rest appear under their platform.
- Environment detection is heuristic. Short, ambiguous inputs (such as `cd ..`) may need the environment picked by hand.
- No Playwright end-to-end suite yet. The UI was checked by hand in desktop and mobile viewports.
- The workspace uses `localStorage` (about 5 MB limit), not IndexedDB.
