# Testing isolation and authorization Implementation Plan

## Overview

Introduce Vitest and a two-account integration suite that runs over HTTP against the running app and local Supabase. It proves test-plan risks #1 (account B touches account A's cards), #4 (client rates/deletes/dates another account's card) and #7 (no session reaches protected views or endpoints). The suite absorbs and replaces the unwired `scripts/test-rls.mjs`, and runs as a step in the existing CI `smoke` job. This is test-plan §3 Phase 1.

## Current State Analysis

- Isolation is enforced only by RLS on `public.flashcards` (owner-only policies per operation for `authenticated`, deny policies for `anon`). Handlers do no owner filtering in code; a foreign id yields 404, the same as a missing id.
- `scripts/test-rls.mjs` (254 lines, plain Node) already runs two accounts through DB-level checks, but it is not in `package.json`, README or CI, so no gate runs it. Gaps: anon UPDATE/DELETE, lookup by specific id, `user_id` theft not verified as "row stayed with A", `back` CHECK, anon SELECT accepts either 42501 or empty.
- HTTP-level cross-account behavior (rate, DELETE, mixed-id DELETE) is not tested anywhere. `scripts/smoke.mjs` is single-user and does not cover anonymous `/dashboard/flashcards` or POST `/api/flashcards`.
- Page protection is one prefix entry (`PROTECTED_ROUTES = ["/dashboard"]`, `startsWith`, case-sensitive); API routes are protected per handler (401). URL variants (`/Dashboard`, `//dashboard`, `/%64ashboard`) are unverified.
- No test runner exists. Vitest 5.1.2 declares Node `^22.12 || ^24 || >=26` and Vite `^6.4 || ^7 || ^8`; the repo has Node 26.13.0 and Vite 8.3.5 (Context7 + `npm view`, 2026-11-30). Not yet proven in practice on TS 6 / Astro 7.
- The CI `smoke` job already starts local Supabase, writes `.env`/`.dev.vars`, builds and serves `npm run preview` on 4321. The `ci` job has no Supabase.

## Desired End State

`npm run test:integration` runs a Vitest suite against a running local stack (local Supabase + app server) and passes. It contains: DB-level isolation tests (ported from `test-rls.mjs` plus the gaps), anonymous-access tests for every protected page and endpoint (including URL variants), and cross-account API tests. The suite refuses to run against a non-local target. The `smoke` CI job runs it after `npm run smoke`. `scripts/test-rls.mjs` is gone. `test-plan.md` §6.2 and §6.4 describe how to add such tests, and §3 Phase 1 / §5 reflect the wired gate.

Verified by: green run locally and in CI, plus a mutation check showing the suite goes red when an RLS policy or the middleware entry is deliberately broken.

### Key Discoveries:

- Authorization model is "authenticated at the handler, owner at the database"; no code-level owner filter (`src/pages/api/flashcards/index.ts:79-81`, `rate.ts:57-62`).
- Foreign and missing ids are deliberately indistinguishable: 404 `Nie znaleziono fiszki.` (`rate.ts:66-68`, `index.ts:86-88`). A DELETE with mixed owned+foreign ids returns 200 with only the owned count.
- Client cannot supply `user_id` or `due_at` on create (zod strips unknown keys, `index.ts:9-19`); the rate body is `{id, grade}` only (`rate.ts:10-13`). The owner can still write `due_at`/`interval_days` directly via the Data API (`20261129140000_add_flashcards_review_state.sql:8`, documented decision; `test-rls.mjs:166` asserts it).
- `scripts/smoke.mjs:11-48` cookie-jar pattern (replay all `Set-Cookie` from signin) avoids depending on the unconfirmed cookie name.
- Local auth has `enable_confirmations = false` (`supabase/config.toml:209`), so sign-up yields an immediate session.
- Importing handlers would need `astro:env/server` / `astro:middleware` virtual modules (`src/lib/supabase.ts:3`, `src/middleware.ts:1`); HTTP against a running server avoids that and keeps real RLS in the loop.

## What We're NOT Doing

- No handler/middleware imports with mocked `astro:*` modules (decided: HTTP only).
- No remote/hosted mode. `RLS_TARGET=remote` is dropped; the suite refuses non-local targets. Hosted-vs-local grant parity belongs to Phase 4 (risk #2).
- No change to application code, RLS policies, migrations or `PROTECTED_ROUTES`. If a URL-variant test reveals a real bypass, it is reported as a finding for a separate change, not fixed here (the test is recorded as `it.fails`/skipped-with-note only if the user agrees at implementation time).
- No column restriction on `due_at`; the current owner-writable contract is pinned, not changed.
- No scheduler (Phase 2), LLM/generation (Phase 3) or migration-grant checks (Phase 4); no e2e/browser tests; no coverage thresholds.
- No service-role key in tests; created throwaway accounts are not deleted (local DB is disposable); their cards are cleaned up.

## Implementation Approach

Add Vitest as a Node-environment runner scoped to `tests/integration/`. Shared helpers provide an env/guard module, an HTTP client with a cookie jar (the `smoke.mjs` pattern), and a two-account factory (sign up with `supabase-js`, sign in via `/api/auth/signin` for cookies, keep the supabase-js client for direct DB assertions). A global setup fails fast with a clear message when Supabase or the app server is unreachable. Phase 2 ports DB-level checks; Phase 3 adds HTTP authorization; Phase 4 wires CI and writes the cookbook. Test files must satisfy the repo's typed `strictTypeChecked` ESLint and `astro check`, since `tsconfig` includes `**/*`.

## Critical Implementation Details

- **Environment resolution**: tests read `SUPABASE_URL`, `SUPABASE_KEY` and `BASE_URL` from `process.env`, falling back to `.dev.vars` (present locally, written by CI), with `BASE_URL` defaulting to `http://localhost:4321`. The local-only guard must check both the Supabase URL host and `BASE_URL` host (`localhost`, `127.0.0.1`, `[::1]`).
- **Test data hygiene**: every account uses a unique email (`it-<timestamp>-<random>@example.com`) and every card is marked so a `finally`/`afterAll` can delete it as its owner. Tests must not depend on a fresh DB or on card ordering.

## Phase 1: Runner and harness

### Overview

Vitest installed and configured; shared helpers and fail-fast global setup in place; one anonymous test proves the harness works on Node 26 / TS 6.

### Changes Required:

#### 1. Dependency and script

**File**: `package.json`

**Intent**: Add `vitest` (^5.1.2) as a devDependency and a `test:integration` script that runs the suite once.

**Contract**: script `"test:integration": "vitest run"`; no change to existing scripts.

#### 2. Runner configuration

**File**: `vitest.config.ts`

**Intent**: Configure Vitest for Node-environment integration tests with generous timeouts (network + auth), restricted to `tests/integration/**/*.test.ts`, with the global setup registered. Keep it independent of the Astro Vite plugins.

**Contract**: `test.environment = "node"`, `include = ["tests/integration/**/*.test.ts"]`, `globalSetup = ["tests/integration/global-setup.ts"]`, `testTimeout`/`hookTimeout` ≥ 30 s. Verify option names against Vitest 5 docs (Context7) while implementing.

#### 3. Environment, guard and reachability

**Files**: `tests/integration/helpers/env.ts`, `tests/integration/global-setup.ts`

**Intent**: Resolve config (env first, `.dev.vars` fallback), refuse any non-local Supabase or app host, and fail the whole run early with an actionable message when Supabase auth or `BASE_URL` is unreachable.

**Contract**: `env.ts` exports `{ supabaseUrl, supabaseKey, baseUrl }` and throws on a non-local host; `global-setup.ts` performs one reachability probe of each (`BASE_URL/` returns 200; Supabase auth health responds).

#### 4. HTTP client and account factory

**Files**: `tests/integration/helpers/http.ts`, `tests/integration/helpers/accounts.ts`

**Intent**: Provide a typed port of the `smoke.mjs` request helper (cookie jar, `redirect: "manual"`, optional Origin override, JSON/form bodies) and a factory that returns an account with both an authenticated cookie-jar client and a supabase-js client, plus a card-cleanup helper.

**Contract**: `createHttpClient(): { request(path, opts): Promise<{status, location, body}> }`; `createAccount(label): Promise<{ email, userId, http, db }>` where `db` is a signed-in supabase-js client; `trackCards`/`cleanup` deletes the account's marked cards as owner.

#### 5. Harness proof test

**File**: `tests/integration/harness.test.ts`

**Intent**: One minimal test (anonymous `GET /dashboard` → 302 `/auth/signin`) plus one account-creation test, proving config, guard, global setup, helpers and lint/type settings all work end to end.

**Contract**: both tests pass against a running local stack; deleted or folded into Phase 3 files once those exist.

### Success Criteria:

#### Automated Verification:

- Dependency installs and lockfile updates: `npm install`
- Harness tests pass against the local stack: `npm run test:integration`
- Suite refuses a non-local target: `SUPABASE_URL=https://example.supabase.co npm run test:integration` exits non-zero with the guard message
- Linting passes: `npm run lint`
- Typecheck passes: `npx astro check`

#### Manual Verification:

- With the app server stopped, `npm run test:integration` fails fast with a message naming `BASE_URL`, not a cryptic fetch error
- Run completes in a reasonable time (a few seconds) on a developer machine

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: DB-level isolation (risk #1)

### Overview

Port every check from `scripts/test-rls.mjs` into Vitest, close the gaps found by research, and remove the script.

### Changes Required:

#### 1. RLS isolation suite

**File**: `tests/integration/rls-isolation.test.ts`

**Intent**: Express the existing 13+ checks as named tests using two accounts: B cannot SELECT/UPDATE/DELETE A's row (including lookup by A's specific id); B cannot INSERT with `user_id = A`; A cannot reassign `user_id` and the row verifiably remains with A; anon SELECT/INSERT/UPDATE/DELETE are all denied; `due_at` isolation and finite-`due_at` CHECK; review-state defaults, cross-account update no-op and the out-of-range rejections; `front`/`back` length CHECKs including `back`.

**Contract**: assertions must be independent of policy text (observable outcomes only: error code or zero affected rows, and the owner re-reading the row afterwards). Anon expectations must be strict on observed local behavior — determine the actual local outcome (42501 vs empty) during implementation and assert exactly that, noting the hosted difference in a comment.

#### 2. Remove the superseded script

**Files**: `scripts/test-rls.mjs` (delete); references in `context/foundation/test-plan.md` §4 table row "RLS check" updated

**Intent**: Once every original check has a counterpart test, delete the script so there is one suite and one convention. Historical mentions in `context/deployment/deploy-plan.md` and `context/archive/**` stay untouched (archives are immutable).

**Contract**: a checklist mapping each original check to its new test is recorded in the implementation commit message or PR description before deletion.

### Success Criteria:

#### Automated Verification:

- RLS suite passes: `npm run test:integration`
- Script is gone and nothing in `package.json`/`README.md`/`.github/` references it: `grep -rn "test-rls" package.json README.md .github` returns nothing
- Linting and typecheck pass: `npm run lint` and `npx astro check`

#### Manual Verification:

- Mutation check: temporarily weaken one policy in the local DB (e.g. make the SELECT policy `using (true)`), the suite goes red on the cross-account tests; restore afterwards
- Every original `test-rls.mjs` check has a named counterpart (review the mapping)

---

## Phase 3: API authorization (risks #4 and #7)

### Overview

Prove over HTTP that no session means 302/401 everywhere, that account B cannot rate or delete A's cards through the API, and pin the agreed contracts.

### Changes Required:

#### 1. Anonymous access

**File**: `tests/integration/route-protection.test.ts`

**Intent**: Table-driven checks: anonymous `GET` of `/dashboard`, `/dashboard/flashcards`, `/dashboard/review` → 302 `/auth/signin`; anonymous POST/DELETE of every API endpoint (POST `/api/flashcards`, DELETE `/api/flashcards`, POST `/api/flashcards/rate`, POST `/api/flashcards/generate`) → 401; public pages (`/`, `/auth/signin`) stay 200. Add URL variants (`/Dashboard`, `//dashboard`, `/%64ashboard`, trailing slash, query string) and assert the observed outcome: either 302 to sign-in or no protected content served.

**Contract**: for variants, the invariant is "an anonymous client never receives protected page content"; assert on status/redirect and absence of authenticated-only markers. If a variant is found to serve protected content, stop and report it to the user as a finding before recording the test.

#### 2. Cross-account authorization

**File**: `tests/integration/api-authorization.test.ts`

**Intent**: With accounts A and B: B rating A's card id → 404 `Nie znaleziono fiszki.` identical in status and body to rating a random unknown id, and A's card state is unchanged; B DELETE of A's id → 404 and the card still exists for A; B DELETE with `[B's card, A's card]` → 200 with deleted count 1, B's card gone, A's card intact; A's own flows (rate, delete) still succeed so the tests are not vacuous.

**Contract**: ownership is verified by re-reading through A's `db` client, not by trusting the API response. The 404-indistinguishability assertion compares the two response shapes to each other.

#### 3. Client-supplied fields and owner-write contract

**File**: `tests/integration/api-authorization.test.ts` (second `describe`)

**Intent**: POST `/api/flashcards` with extra keys `user_id` (another account's id) and `due_at` in the card payload → card stored for the caller with default due state, extra keys ignored; rate with a body containing a client `due_at`/`intervalDays` → ignored, date computed server-side; separately pin that the owner may write `due_at`/`interval_days` directly via the Data API (current documented decision), with a comment naming it as the contract so a future column restriction is a deliberate change.

**Contract**: "ignored" means observable stored values equal the server-computed/default ones, verified by a direct read as the owner.

#### 4. Fold in the harness proof

**File**: `tests/integration/harness.test.ts`

**Intent**: Delete the Phase 1 proof test now that real files cover its assertions.

**Contract**: none.

### Success Criteria:

#### Automated Verification:

- Full suite passes: `npm run test:integration`
- Existing smoke still passes: `npm run smoke`
- Linting and typecheck pass: `npm run lint` and `npx astro check`

#### Manual Verification:

- Mutation check 1: remove `"/dashboard"` from `PROTECTED_ROUTES` locally — route-protection tests fail; restore
- Mutation check 2: remove the `locals.user` 401 guard from one API handler locally — the matching test fails; restore
- Any URL-variant finding was reported to the user rather than silently encoded

---

## Phase 4: CI wiring and cookbook

### Overview

Run the suite in CI with the existing local Supabase, and record how to add tests like these.

### Changes Required:

#### 1. CI step

**File**: `.github/workflows/ci.yml`

**Intent**: In the `smoke` job, after the smoke step and while the preview server and local Supabase are still up, run the integration suite against the same `BASE_URL`. Keep `supabase stop` in the existing `if: always()` step.

**Contract**: add `BASE_URL=http://localhost:4321 npm run test:integration` in the same shell session as the preview server (it is started in the same step as smoke today, so the new command extends that step or the server must be kept alive across steps). `.env`/`.dev.vars` already provide Supabase config.

#### 2. README commands

**File**: `README.md`

**Intent**: Document `test:integration`, its prerequisites (local Supabase + server running, local-only guard) and that `test-rls.mjs` no longer exists. Also correct the stale "no tables/migrations are required" line if it sits in the same section.

**Contract**: README section naming the command, `BASE_URL`, and the prerequisite stack.

#### 3. Test plan updates

**File**: `context/foundation/test-plan.md`

**Intent**: Fill §6.2 (adding an integration test: location, helper usage, two-account pattern, cleanup, run command) and §6.4 (adding a test for a new API endpoint: authorization-of-ownership pattern with reference tests); set §3 Phase 1 status to `complete`; update §4 stack row (Vitest 5.1.2, `checked: <date>`) and §5 `unit + integration` gate from "required after Phase 1" to wired; add a §6.6 note recording local-only scope and the pinned contracts; refresh §8 dates.

**Contract**: reference tests named are the new files from Phases 2–3; the run command is `npm run test:integration`.

### Success Criteria:

#### Automated Verification:

- Workflow YAML is valid and the suite step is present: `grep -n "test:integration" .github/workflows/ci.yml`
- Local full pipeline: `npm run lint`, `npx astro check`, `npm run test:scheduler`, `npm run smoke`, `npm run test:integration`
- CI `smoke` job is green on the PR branch (verified after push)

#### Manual Verification:

- `test-plan.md` §6.2/§6.4 read as a self-sufficient recipe for a contributor who has not seen this change
- CI run log shows the integration suite executing against local Supabase, not skipped

---

## Testing Strategy

### Unit Tests:

- None in this change (scheduler unit tests belong to Phase 2 of the test-plan rollout).

### Integration Tests:

- RLS isolation with two accounts, DB-level (Phase 2).
- Anonymous route protection incl. URL variants; cross-account API authorization; client-field handling; owner-write contract (Phase 3).

### Manual Testing Steps:

1. Run the suite against a fresh local stack (`supabase start`, app server) and confirm green.
2. Perform the mutation checks listed in Phases 2 and 3 and confirm red, then restore.
3. Stop the app server and confirm the fail-fast message.

## Performance Considerations

Each test file creates its own accounts via the live auth service; keep account creation to a few per file (shared across tests in a `beforeAll`) so the suite stays in the tens of seconds. Do not enable parallel file execution until runtime proves a problem; unique emails make it safe if needed.

## Migration Notes

No data or schema migration. Removing `scripts/test-rls.mjs` removes the only remote-mode RLS check; production RLS was verified once (recorded in `context/deployment/deploy-plan.md`), and hosted privilege parity is planned for test-plan Phase 4 (risk #2).

## References

- Related research: `context/changes/testing-isolation-and-authorization/research.md`
- Test plan: `context/foundation/test-plan.md` (§2 risks #1, #4, #7; §3 Phase 1; §4–§6)
- Similar implementation: `scripts/smoke.mjs:11-48` (cookie jar), `scripts/test-rls.mjs` (checks to port)
- CI environment: `.github/workflows/ci.yml:28-57`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Runner and harness

#### Automated

- [x] 1.1 Dependency installs and lockfile updates: `npm install` — fd8d80d
- [x] 1.2 Harness tests pass against the local stack: `npm run test:integration` — fd8d80d
- [x] 1.3 Suite refuses a non-local target: `SUPABASE_URL=https://example.supabase.co npm run test:integration` exits non-zero with the guard message — fd8d80d
- [x] 1.4 Linting passes: `npm run lint` — fd8d80d
- [x] 1.5 Typecheck passes: `npx astro check` — fd8d80d

#### Manual

- [x] 1.6 With the app server stopped, `npm run test:integration` fails fast with a message naming `BASE_URL` — fd8d80d
- [x] 1.7 Run completes in a reasonable time (a few seconds) on a developer machine — fd8d80d

### Phase 2: DB-level isolation (risk #1)

#### Automated

- [x] 2.1 RLS suite passes: `npm run test:integration` — 3b71ac7
- [x] 2.2 Script is gone and nothing in `package.json`/`README.md`/`.github/` references it — 3b71ac7
- [x] 2.3 Linting and typecheck pass: `npm run lint` and `npx astro check` — 3b71ac7

#### Manual

- [x] 2.4 Mutation check: weakening one RLS policy locally turns the cross-account tests red; policy restored afterwards — 3b71ac7
- [x] 2.5 Every original `test-rls.mjs` check has a named counterpart (mapping reviewed) — 3b71ac7

### Phase 3: API authorization (risks #4 and #7)

#### Automated

- [x] 3.1 Full suite passes: `npm run test:integration` — 9df6192
- [x] 3.2 Existing smoke still passes: `npm run smoke` — 9df6192
- [x] 3.3 Linting and typecheck pass: `npm run lint` and `npx astro check` — 9df6192

#### Manual

- [x] 3.4 Mutation check 1: removing `"/dashboard"` from `PROTECTED_ROUTES` turns route-protection tests red; restored afterwards — 9df6192
- [x] 3.5 Mutation check 2: removing a handler's 401 guard turns the matching test red; restored afterwards — 9df6192
- [x] 3.6 Any URL-variant finding was reported to the user rather than silently encoded — 9df6192

### Phase 4: CI wiring and cookbook

#### Automated

- [x] 4.1 Workflow YAML is valid and the suite step is present: `grep -n "test:integration" .github/workflows/ci.yml` — baf8691
- [x] 4.2 Local full pipeline passes: lint, astro check, test:scheduler, smoke, test:integration — baf8691
- [x] 4.3 CI `smoke` job is green on the PR branch

#### Manual

- [x] 4.4 `test-plan.md` §6.2/§6.4 read as a self-sufficient recipe for a new contributor — baf8691
- [x] 4.5 CI run log shows the integration suite executing against local Supabase, not skipped
