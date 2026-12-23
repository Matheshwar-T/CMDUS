# Known limitations

- Option-level explanations exist only for the 50 curated commands. Other programs show their tldr description, and their flags are marked *unknown*.
- Bash `case … esac` patterns, here-documents and arrays are tokenized but not explained in detail.
- Zsh and fish-specific syntax is parsed with the POSIX rules. Cisco IOS has library pages but no dedicated parser.
- SQL analysis is clause-level only, with no dialect-specific grammar.
- The Markdown renderer covers a CommonMark/GFM subset: no reference-style links, footnotes, images or raw HTML (HTML is shown as text on purpose).
- Go flags placed after `go run` files are passed to the program and shown as program arguments, not explained.
- Python: arguments after a script name, `-c` code or `uv run`/`poetry run` commands are passed through and not explained. Third-party `-m` modules other than `pip`, `pytest` and `uv` are unknown.
- JavaScript: package.json script names used as bare commands (`yarn dev`, `pnpm build`, `bun dev`) are shown as unknown, because scripts are project-specific. Arguments after `npm run <script> --` are passed through unexplained.
- jq: the filter program is explained as one string; its operators and functions are not broken down.
- CSS: the Explain page explains CSS tools, not CSS code. The toolbox formatter keeps a space before `:` (it cannot tell selectors from declarations without a full parser) and does not reorder or shorten values.
- YAML: `yq` options follow the Go yq v4 by Mike Farah; the Python `yq` (a jq wrapper) is not described. The toolbox parses YAML 1.2, so results can differ from YAML 1.1 tools such as PyYAML.
- TOML: `taplo` and `tombi` have manuals and explanations but no library pages, because tldr-pages does not cover them. The toolbox converter drops comments.
- Only 1,537 of the 7,729 imported pages have a category. The rest appear under their platform.
- Environment detection is heuristic. Short, ambiguous inputs (such as `cd ..`) may need the environment picked by hand.
- No Playwright end-to-end suite yet. The UI was checked by hand in desktop and mobile viewports.
- The workspace uses `localStorage` (about 5 MB limit), not IndexedDB.
