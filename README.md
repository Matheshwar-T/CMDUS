# CMDUS — Command Understanding System

**Every Command. Every Argument. Explained.** · *Understand before you execute.*

CMDUS is an open-source, privacy-first, offline-capable web app. Paste a shell command and see each part (program, subcommand, flag, value, path, operator, variable, substitution) highlighted and explained. It also includes a browsable command library, cheat sheets, a developer toolbox and a local workspace.

- **Nothing is executed.** Commands are parsed as text. They are never run, evaluated or interpolated.
- **Nothing leaves your device.** There is no telemetry, no analytics, no AI service and no third-party request.
- **Nothing is invented.** Components that CMDUS cannot document are labelled *unknown* or *inferred*. They are never given a made-up meaning.

## Features

| Area | What it does |
| --- | --- |
| Explainer | Bash/POSIX/Zsh, PowerShell, Windows CMD and SQL parsers. Every node maps to its exact source range, with highlighting both ways (token to card, card to token) and SVG connectors. It detects the environment, flags risks (file modification, data loss, network, elevated, privacy), reports syntax diagnostics, detects secrets and narrates pipes and `&&`/`\|\|`. |
| Library | 7,729 command pages (7,553 unique names) and 33,731 examples imported from tldr-pages, across 9 platforms. 51 categories: the 30 Linux Command Library categories plus 21 more. |
| Curated knowledge | 47 commands with option-level specs: 363 options and 50 subcommands, written for CMDUS. |
| Cheat sheets / Tips | 13 cheat sheets and 15 fundamentals lessons. |
| Toolbox | Command builder, side-by-side comparison, syntax validator, regex tester (sandboxed worker with a 1 s timeout) and explainer, cron, chmod, subnet, URL, Base64, JSON and timestamp tools. |
| Workspace | Bookmarks, favorites, collections, notes, custom commands and sheets, optional history, JSON import/export. |
| Offline | A PWA service worker caches the app shell. The imported pack can be saved for offline use from Settings. |

## Quick start

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest
npm run build      # typecheck and production build in dist/
```

To regenerate the library from tldr-pages:

```sh
git clone --depth 1 https://github.com/tldr-pages/tldr ../tldr-src
npm run ingest     # writes public/packs/tldr and data/reports/ingest-report.json
```

## Documentation

[ARCHITECTURE](ARCHITECTURE.md) · [SECURITY](SECURITY.md) · [CONTRIBUTING](CONTRIBUTING.md) · [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES.md) · [CHANGELOG](CHANGELOG.md) · [docs/](docs/)

## License

The code is MIT licensed (see [LICENSE](LICENSE)). The imported tldr-pages content is CC BY 4.0. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
