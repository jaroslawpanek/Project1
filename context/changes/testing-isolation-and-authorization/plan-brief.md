# Testing isolation and authorization — Plan Brief

> Full plan: `context/changes/testing-isolation-and-authorization/plan.md`
> Research: `context/changes/testing-isolation-and-authorization/research.md`

## What & Why

Introduce Vitest and a two-account integration suite that proves account B cannot read, change, rate or delete account A's flashcards, and that no session means no access to protected pages or endpoints. This is test-plan §3 Phase 1 (risks #1, #4, #7): the data-isolation guarantee currently rests on RLS alone and is only checked by an unwired manual script.

## Starting Point

Isolation is enforced only by RLS policies on `public.flashcards`; handlers do no owner filtering. `scripts/test-rls.mjs` checks the DB level but runs in no gate, HTTP cross-account behavior is untested, and `smoke.mjs` is single-user. No test runner exists. CI's `smoke` job already starts local Supabase and the preview server.

## Desired End State

`npm run test:integration` runs a green Vitest suite (DB-level isolation, anonymous access incl. URL variants, cross-account API authorization) against the local stack, refuses non-local targets, runs in the CI `smoke` job, and `test-plan.md` §6.2/§6.4 explain how to add more such tests. `test-rls.mjs` is gone.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Runner | Vitest 5.1.2 | Declares Node 26 and Vite 8 support; same runner serves test-plan Phases 2–3 | Plan (Context7, npm view) |
| Test access | HTTP against a running server + supabase-js for DB checks | Exercises real middleware, handlers and RLS with no `astro:*` mocking | Research / Plan |
| `test-rls.mjs` | Port into the suite, close gaps, delete | One suite, one convention, one gate | Plan |
| Remote mode | Dropped; suite is local-only with a guard | Hosted parity belongs to test-plan Phase 4 (risk #2) | Plan |
| CI | Extra step in the `smoke` job | Reuses local Supabase and the running preview server | Plan |
| Pinned contracts | Foreign id = 404 (same as missing); mixed DELETE removes only owned ids; anon 302/401 on every protected route + URL variants; owner direct `due_at` write allowed | Makes current deliberate behavior explicit so changes are conscious | Plan / Research |

## Scope

**In scope:** Vitest setup and helpers; DB-level isolation tests; route-protection and cross-account API tests; CI step; README and test-plan cookbook updates.

**Out of scope:** application/RLS/migration changes; handler imports with mocks; hosted/remote mode; scheduler, LLM and grant-parity tests; e2e; changing the owner-writable `due_at` contract.

## Architecture / Approach

Tests live in `tests/integration/` with shared helpers (env + local-only guard, cookie-jar HTTP client ported from `smoke.mjs`, two-account factory with an HTTP client and a supabase-js client). A global setup fails fast if Supabase or the app is unreachable. Ownership is always verified by re-reading through the owner's DB client rather than trusting API responses.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Runner and harness | Vitest, config, helpers, guard, proof test | Vitest on Node 26 / TS 6 / strict lint is unproven until first run |
| 2. DB-level isolation (#1) | `test-rls.mjs` ported, gaps closed, script deleted | Anon outcome differs local vs hosted (42501 vs empty) |
| 3. API authorization (#4, #7) | Anonymous + cross-account HTTP tests, pinned contracts | URL-variant tests may reveal a real bypass (reported, not hidden) |
| 4. CI wiring and cookbook | CI step, README, test-plan §3/§4/§5/§6 | Preview server lifetime across CI steps |

**Prerequisites:** local Supabase running, `.dev.vars`, app server reachable at `BASE_URL`.
**Estimated effort:** ~3–4 sessions across 4 phases.

## Open Risks & Assumptions

- Vitest compatibility with Node 26 / TS 6 / Astro 7 is declared but not yet exercised.
- A URL-variant bypass on `/dashboard` would be a product finding needing its own change.
- Dropping remote mode removes the only scripted production RLS check; accepted because it was a one-off and Phase 4 covers hosted parity.
- Throwaway accounts accumulate in the local DB (no service-role key); acceptable for a disposable stack.

## Success Criteria (Summary)

- `npm run test:integration` is green locally and in CI, and goes red under deliberate RLS/middleware/handler breakage.
- Every original `test-rls.mjs` check has a named counterpart, and the script is removed.
- `test-plan.md` §6.2 and §6.4 let a new contributor add an isolation/authorization test without help.
