# Agent guide

- Stack: Vite + React 19 + TypeScript (strict). Tests: `npm test`. Build: `npm run build`.
- Never execute user input. Never add `dangerouslySetInnerHTML`, network calls to other origins, or telemetry.
- Never invent command explanations. Unknown means `confidence: 'unknown'`.
- Parsers live in `src/engine`; semantics live in `explain.ts`; data lives in `data/`. Generated files are in `public/packs/tldr` (regenerate with `npm run ingest`; do not hand-edit them).
- Every node's `raw` must equal `source.slice(start, end)`.
