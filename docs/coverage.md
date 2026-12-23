# Coverage report

All numbers are computed from the data files. Source: `public/packs/tldr/manifest.json`, `data/reports/ingest-report.json`, `data/packs/*.json`.

| Item | Count |
| --- | --- |
| Imported command pages (tldr-pages @ 7e296730aa64) | 7,729 |
| Unique command names | 7,553 |
| Examples | 33,731 |
| Pages assigned to a category | 1,941 |
| Ingest failures | 0 |
| Categories | 60 (30 Linux Command Library + 30 more) |
| Curated command specs | 146 |
| Curated options | 4,385 |
| Curated subcommands | 644 |
| Cheat sheets | 27 |
| Tips | 30 |

By platform: common 4,809 · linux 2,141 · macos 376 · windows 306 · dos 26 · android 23 · bsd 20 · cisco-ios 17 · sunos 11.

Explanation depth differs by source. Curated commands get option-level, *verified* explanations. Commands that are only imported are explained *from tldr-pages*: the page description, plus the example that uses each part. Options that the page never uses stay *unknown*. `tests/explain-all.test.ts` checks that every cheat sheet item and every imported example has an explanation for each part.
