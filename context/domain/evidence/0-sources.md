# Sources: code

- repo_root: D:/GIT/10xdevs-exercise/m1l1
- code_scope: . (whole repository; single application)
- head: de62315 (dirty: none)

## Stack
- TypeScript, Astro (SSR pages + API routes), React islands, Tailwind
- Hosted Postgres-style backend accessed through a JS client; SQL migrations
- Deployed to an edge worker runtime (wrangler.jsonc)
- Tests: Vitest (integration), Playwright (e2e), plain Node scripts

## Layers
| layer | path patterns | notes |
| --- | --- | --- |
| entry points | `src/pages/api/**/*.ts`, `src/pages/**/*.astro`, `src/middleware.ts` | API routes (GET/POST), page routes, request middleware. No scheduled jobs or queues found in the listing (to be confirmed by agents). |
| application logic | `src/lib/services/*.ts`, `src/lib/*.ts` | services and helpers |
| domain types | `src/types.ts` | shared entity/DTO types; no separate domain layer directory |
| persistence | `supabase/migrations/*.sql`, `supabase/config.toml`, `src/lib/supabase.ts` | SQL migrations, client factory |
| UI | `src/components/**/*.tsx`, `src/components/**/*.astro`, `src/components/hooks/*.ts`, `src/layouts/*.astro` | React islands, Astro components, hooks; user-visible copy is inline in components |
| tests | `tests/integration/**`, `tests/e2e/**`, `scripts/test-*.mjs`, `scripts/smoke.mjs` | Vitest integration, Playwright e2e, node scripts |

## Excluded
| path | reason |
| --- | --- |
| `context/` (incl. `context/domain/`, `context/archive/`) | documents and earlier analyses, not code |
| `.claude/`, `.agents/`, `.husky/`, `.github/`, `.vscode/`, `skills-lock.json`, `.10x-cli.json` | agent configuration and developer tooling |
| `src/dev/kitchen-sink.astro` | dev-only UI state gallery |
| `src/components/ui/*` | generic UI kit (shadcn), no business vocabulary expected |
| `scripts/check-ui-literals.mjs`, `scripts/agent-hooks.test.mjs` | developer tooling |
| `package-lock.json`, `public/`, `src/styles/global.css` | generated / assets / styling |
