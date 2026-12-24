# Coverage report

All numbers are computed from the data files. Source: `public/packs/tldr/manifest.json`, `data/reports/ingest-report.json`, `data/packs/*.json`.

| Item | Count |
| --- | --- |
| Imported command pages (tldr-pages @ 7e296730aa64) | 7,729 |
| Unique command names | 7,553 |
| Examples | 33,731 |
| Pages assigned to a category | 2,304 |
| Ingest failures | 0 |
| Categories | 78 (30 Linux Command Library + 48 more) |
| Curated command specs | 432 |
| Curated options | 26,163 |
| Curated subcommands | 2,875 |
| Cheat sheets | 53 |
| Tips | 61 |

By platform: common 4,809 · linux 2,141 · macos 376 · windows 306 · dos 26 · android 23 · bsd 20 · cisco-ios 17 · sunos 11.

Explanation depth differs by source. Curated commands get option-level, *verified* explanations. Commands that are only imported are explained *from tldr-pages*: the page description, plus the example that uses each part. Options that the page never uses stay *unknown*. `tests/explain-all.test.ts` checks that every cheat sheet item and every imported example has an explanation for each part.

Options and subcommands are counted at every level, including `python -m` modules. Identical entries under two names (aliases) count once. An option that several subcommands share counts once for each of them. The 191 options that `git log`, `git show`, `git diff` and similar commands share are stored once and count once. Versions before 0.22.0 used a narrower count.
