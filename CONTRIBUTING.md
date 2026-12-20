# Contributing to HookForge

Thanks for helping creators ship better first 5 seconds. HookForge is
offline-first and zero-dependency by design — please keep it that way.

## Ground rules

- **Zero runtime dependencies.** Node >= 18 built-ins only (`node:test`,
  `node:child_process`, global `fetch`). No npm install should ever be needed.
- **Deterministic core.** `src/core/` must stay pure: no network, no API keys,
  no randomness, no clock-dependent scoring. Same input → same report.
- **Keys stay secret.** BYOK code (`src/llm/`) reads keys from the environment
  or an explicit argument only. Never log, persist, or commit a key.
- **Safe subprocesses.** ffmpeg calls use `execFile` with argument arrays —
  never shell strings built from user input.

## Development

```bash
node --version          # >= 18
ffmpeg -version         # optional, enables media features + tests
npm test                # node:test suites in tests/
npm run build           # validation + dist-web copy
node src/cli/index.js --help
```

## Adding a fixture hook

Add an entry to `fixtures/hooks.json` with `id`, `text`, `preset`, `niche`,
`expectedTier`, `expectedMechanism`, and `notes`. Fixture stability tests
require every `strong` fixture to outscore every `weak` fixture, so run
`npm test` before opening a PR. If your hook is genuinely strong but scores
low, that is a scorer bug worth an issue with the hook text.

## Adding a hook mechanism or flag

1. Add detection signals in `src/core/classify.js` / `src/core/analyze.js`.
2. Add the enum value to `schemas/hook-report.schema.json` and
   `src/core/types.d.ts` in the same PR.
3. Add a classification test and, if user-facing, a README mention.
4. Mirror the change in `web/index.html` (the web inspector is a deliberate
   single-file port of the core logic).

## Pull requests

- Keep PRs focused; describe the before/after scores for scoring changes.
- Include test output (`npm test`) in the PR description.
- Update `examples/` by re-running the CLI if output format changes — never
  hand-edit generated examples.
