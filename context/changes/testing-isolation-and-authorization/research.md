---
date: 2026-11-30
researcher: Claude (Sonnet 5.5)
git_commit: 1850d31159fa6865d00386ec97900befa9dc10f0
branch: main
repository: m1l1 (flashgen)
topic: "Test plan phase 1 — runner + isolation and authorization (risks #1, #4, #7)"
tags: [research, codebase, rls, middleware, api-auth, test-runner]
status: partial
last_updated: 2026-11-30
last_updated_by: Claude (Sonnet 5.5)
---

# Research: Runner + isolation and authorization (test-plan §3 Phase 1)

**Date**: 2026-11-30
**Git Commit**: 1850d31 (working tree: only untracked `context/` files)
**Branch**: main

## Research Question

For test-plan risks #1 (account B touches account A's cards), #4 (client sets due date / rates / deletes another account's card) and #7 (no session reaches protected views or endpoints): what exists today, what does it already prove, what is unproven, and what constrains a runner and two-account integration tests against local Supabase?

## Summary

- **Isolation is enforced only by RLS.** One table, `public.flashcards`, with owner-only SELECT/INSERT/UPDATE/DELETE policies for `authenticated` and deny policies for `anon` (`supabase/migrations/20261123120000_create_flashcards.sql:43-95`). Handlers do no owner filtering in code: DELETE (`src/pages/api/flashcards/index.ts:79-81`) and rate (`src/pages/api/flashcards/rate.ts:57-62`) rely on RLS. Tests of ownership therefore need a real Supabase.
- **DB-level isolation is already largely covered, but manually.** `scripts/test-rls.mjs` (254 lines) runs two accounts through cross-account SELECT/UPDATE/DELETE/INSERT, `user_id` theft, anon, due_at and review-state checks. It is not in `package.json` scripts, README, or `.github/workflows/ci.yml` (grep over those paths found no `test-rls`/`test:rls`), so no gate runs it.
- **HTTP-level ownership (risk #4) is not tested cross-account anywhere.** `scripts/smoke.mjs` is single-user. For a foreign id, rate and DELETE return 404 `"Nie znaleziono fiszki."` (rate.ts:66-68; index.ts:86-88), indistinguishable from a missing id. A DELETE with mixed owned+foreign ids returns 200 with only the owned count (index.ts:79-91, per worker).
- **Client cannot choose the due date through the API.** The rate body is `{id, grade}`; review state is read from the DB (rate.ts:10-13, 18-27). POST create strips unknown keys via `z.object`, so `user_id`/`due_at` cannot be supplied (index.ts:9-19). But the owner *can* write `due_at`/`interval_days`/`ease_factor`/`repetitions` directly through the Data API: no column restriction (migration `20261129140000_add_flashcards_review_state.sql:8`, documented decision) and `test-rls.mjs:166` asserts it works. This is the current state, not a bug to fix in a test phase.
- **Risk #7: page protection is a one-entry prefix list; API protection is per-handler.** `PROTECTED_ROUTES = ["/dashboard"]`, `startsWith`, case-sensitive (`src/middleware.ts:4,18`). Anonymous on a protected page → 302 `/auth/signin` (`:20`). API routes are not in the list; each handler returns 401 on `locals.user` null (generate.ts:21-22, index.ts:32-33 and 56-57, rate.ts:33-34). `smoke.mjs` anonymously covers `/dashboard`, `/dashboard/review`, generate, DELETE, rate; it does not cover `/dashboard/flashcards` or POST `/api/flashcards`.
- **No test runner exists.** No vitest/jest/playwright config or app `*.test.*`; `package.json` has `smoke`, `check:ui`, `test:scheduler` only. Importing handlers or middleware directly needs `astro:env/server` / `astro:middleware` virtual modules (src/lib/supabase.ts:3, middleware.ts:1), which Node/Vitest do not resolve alone. HTTP against a running server (the `smoke.mjs` pattern) avoids that.

## Detailed Findings

### DB policies (risk #1)

- Columns/constraints: `user_id uuid not null default auth.uid()` referencing `auth.users` (`create_flashcards.sql:10`); CHECKs on `front` 1–1000 and `back` 1–2000 (`:11-12`); RLS enabled, no `force row level security` (`:40`).
- Policies per operation, all `(select auth.uid()) = user_id`: authenticated SELECT `:43-47`, INSERT `:50-54`, UPDATE (using + with check) `:57-62`, DELETE `:65-69`; anon deny (`false`) for all four operations `:72-95`.
- Grants: select/insert/update/delete to `authenticated` only (`20261123180000_grant_flashcards_privileges.sql:9`). Hosted anon gets 42501; local anon may get 0 rows (worker inference from `test-rls.mjs:127` comment; not verified).
- No trigger protects `user_id` or review state; `user_id` immutability rests only on the UPDATE `with check` (inspected migrations only).
- Local auth: `enable_confirmations = false` (`supabase/config.toml:209`), so sign-up yields an immediate session; API port 54321.

### What `scripts/test-rls.mjs` proves (inspected path: full file, per worker)

- Local default mode signs up two throwaway users and signs in; remote mode needs `RLS_TARGET=remote` plus 4 credentials env vars (`:25-73`). Rows are marked and cleaned in `finally` (`:237-251`).
- Covered: B cannot see/update/delete A's row (`:103,111,115`); B cannot insert with `user_id = A` (`:119`); A cannot reassign `user_id` (`:123`, asserts only `!!error`); anon SELECT and INSERT (`:128-134`); due_at isolation and finite CHECK (`:153-182`); review-state defaults, cross-account update no-op, 5 out-of-range rejections (`:191-229`).
- Gaps (worker-reported, this file only): anon UPDATE/DELETE untested; anon SELECT accepts either 42501 or empty; `back` CHECK untested; cross-account lookup by specific id untested (B's check is a list filtered client-side); `user_id` theft not verified as "row stayed with A"; no service-role/force-RLS check.
- Script is plain Node with its own assertions; it is not a runner suite (no reporting, no per-test isolation).

### API ownership and authentication (risk #4)

| Endpoint | No session | Foreign/missing id | Client-controlled fields |
|---|---|---|---|
| POST `/api/flashcards` | 401 (index.ts:32-33) | n/a | only `front`,`back` (unknown keys stripped) |
| DELETE `/api/flashcards` | 401 (:56-57); 403 on foreign Origin (:61-63) | all ids foreign/missing → 404; mixed → 200 with owned count | `ids` uuid[] 1–50 |
| POST `/api/flashcards/rate` | 401; 403 foreign Origin; 400 non-JSON | 404 `Nie znaleziono fiszki.` | `id`, `grade` only |
| POST `/api/flashcards/generate` | 401 (generate.ts:21-22) | n/a | `text`; no Origin/Content-Type check |

- The only 403 is the Origin check; there is no 403 for ownership.
- Auth endpoints (`/api/auth/signin|signup|signout`) have no auth check and respond with 302 redirects; signin success sets session cookies (smoke.mjs cookie-jar pattern).
- Cookie name/format (`sb-<ref>-auth-token`, possibly chunked) is unconfirmed; the robust approach is to replay all `Set-Cookie` from signin, as `smoke.mjs:11-48` does.

### Route protection (risk #7)

- Middleware sets `locals.user` from `supabase.auth.getUser()`; with Supabase env missing, `createClient` returns null and everyone is anonymous (middleware.ts:6-16; supabase.ts:6-8).
- Page routes in `src/pages`: `/`, `/auth/signin|signup|confirm-email` public; `/dashboard`, `/dashboard/flashcards`, `/dashboard/review` protected by prefix. Dev-only `/dev/kitchen-sink` exists only under `astro dev` (astro.config.mjs:88-96).
- Pages do not check `locals.user` themselves (worker grep of `src/pages/**/*.astro`), so a new route outside `/dashboard` is public by default. The `PROTECTED_ROUTES` list is the single page-level control.
- Untested edge cases (not verified by anyone): `/Dashboard`, `//dashboard`, `/%64ashboard`.

### Runner constraints

- Node pinned to 26.13.0 (`.nvmrc`), TypeScript ^6, Astro 7, eslint typed `strictTypeChecked` (`eslint.config.js`); tsconfig `include: **/*` and alias `@/* → ./src/*`. Vitest is not installed; compatibility with Node 26/TS 6/Astro 7 is **unverified** (Context7 check is a plan-phase step per test-plan §4).
- Option A (HTTP against running server): fits `smoke.mjs`; anonymous cases work even with no Supabase env; signed-in cases need local Supabase and `.dev.vars` for `astro dev`.
- Option B (import handlers/middleware): needs aliasing/mocking of `astro:*` virtual modules and a mocked `context`; mocking `@/lib/supabase` would discard RLS coverage. Pure modules (scheduler, zod schemas) import fine (`scripts/test-scheduler.mjs` does it via Node type stripping).
- CI `smoke` job already starts local Supabase (CLI 2.122.0, minimal services), writes `.env`/`.dev.vars` from `supabase status -o env`, builds, serves `npm run preview` on 4321, runs `npm run smoke` (ci.yml:28-57 per worker). A new integration step could reuse that environment. The `ci` job has no Supabase.

## Code References

- `src/middleware.ts:4,18-21` — protected list, prefix match, 302 redirect
- `src/pages/api/flashcards/index.ts:9-19,31-91` — POST/DELETE, zod, RLS-reliant delete, 404
- `src/pages/api/flashcards/rate.ts:10-13,33-68,101-103` — auth, Origin, RLS-reliant read, 404, conditional update
- `src/pages/api/flashcards/generate.ts:21-22` — 401
- `supabase/migrations/20261123120000_create_flashcards.sql:40-95` — RLS and policies
- `supabase/migrations/20261129140000_add_flashcards_review_state.sql:8,14-20` — owner-writable review state, CHECKs
- `scripts/test-rls.mjs` — existing two-account DB checks (not wired)
- `scripts/smoke.mjs:11-48,53-103` — cookie jar, read-only anon steps
- `.github/workflows/ci.yml:28-57` — smoke job with local Supabase

## Architecture Insights

- Authorization model: "authenticated at the handler, owner at the database." No code-level owner filter; every ownership guarantee is RLS.
- Not-found and not-owned are deliberately indistinguishable (404), which is a property a test can pin.
- Existing test style is dependency-free Node scripts with HTTP + cookie jar; adding a runner is a new convention.

## Historical Context (from prior changes)

- `context/archive/2026-11-24-verify-card-isolation/plan-brief.md` — produced the 13-check `test-rls.mjs` remote mode and a read-only smoke mode; production pass recorded in `deploy-plan.md`. Out of scope then: CI job. Supported: RLS is the only barrier (statement "The app has no owner filter in code").
- `context/archive/2026-11-29-rate-and-reschedule-cards/research.md:33,57` — `due_at` was client-writable via table-level grant; "keep client-writable (CHECK only)" option. Partially superseded: review state columns now exist and the rate endpoint computes them server-side, but direct owner writes remain possible (`add_flashcards_review_state.sql:8`).
- `context/archive/2026-11-29-review-due-cards/research.md:91-94` (cited by the above) — reads have no owner filter; RLS only.
- `context/foundation/lessons.md:5-10` — hosted grants rule; relevant to Phase 4, not this phase.

## Related Research

- `context/archive/2026-11-29-rate-and-reschedule-cards/research.md`
- `context/archive/2026-11-29-review-due-cards/research.md`

## Open Questions

1. **Runner choice and version** (Vitest vs. Node's built-in `node:test`) on Node 26 / TS 6 / Astro 7 — not verified; needs Context7 in `/10x-plan`. A product-level choice: whether `test-rls.mjs` is migrated into the runner or kept and wrapped.
2. **Option A vs B** for HTTP-level tests; evidence favors A (real RLS, no virtual-module aliasing). Not decided.
3. Whether to pin as a contract that owner-direct writes to review state (`due_at` etc.) via Data API are allowed (current, documented) — risk #4 wording "klient ustawia termin" is satisfied only at the API layer.
4. URL normalization edge cases on `/dashboard` (case, `//`, percent-encoding) are unverified; a test would settle them.
5. Signup cookie behavior with confirmations off, and the exact cookie name, unverified.
6. Whether local `anon` has default table grants (anon-test accepting 42501 or 0 rows) is unverified.
7. README line ~116 claims no tables/migrations are required (worker-reported); stale, outside this phase.
8. Coverage limits: no code was run; `config.toml` and `smoke.mjs` were read partially by workers; `supabase/snippets` not inspected; middleware.ts and rate.ts:28-70 were read directly by the parent.
