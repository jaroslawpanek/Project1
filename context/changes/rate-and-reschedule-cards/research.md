---
date: 2026-11-29T15:58:34+01:00
researcher: Claude Sonnet 5.5
git_commit: bc64a1172fba3360923c697951b6ede31025466b
branch: main
repository: m1l1 (remote: jaroslawpanek/Project1)
topic: "rate-and-reschedule-cards (S-08): co trzeba zmienić po S-07, żeby ocenić fiszkę w czterech stopniach i ustawić kolejny termin"
tags: [research, codebase, flashcards, spaced-repetition, sm-2, ts-fsrs, supabase, rls, astro]
status: partial
last_updated: 2026-11-29
last_updated_by: Claude Sonnet 5.5
last_updated_note: "Follow-up: hosted migration 20261129130000 verified as applied (read-only)"
---

# Research: rate-and-reschedule-cards (S-08)

**Date**: 2026-11-29T15:58:34+01:00
**Researcher**: Claude Sonnet 5.5
**Git Commit**: bc64a1172fba3360923c697951b6ede31025466b (working tree clean at start)
**Branch**: main
**Repository**: m1l1

## Research Question

No question text was passed with `/10x-research rate-and-reschedule-cards`, and the change folder did not exist. The question was derived from the S-08 entry in `context/foundation/roadmap.md:160-173`, whose Unknowns are the agreed scope:

> What does S-08 (rate a card in four grades and see it again at a due date derived from the grade) have to change in the code that S-07 left behind, and what evidence exists for the three open choices: algorithm (own SM-2 vs library), who may write `due_at` (client vs server only), and what happens after skipped days?

## Summary

- **State after S-07 (this inspected tree only).** `public.flashcards` has one scheduling column, `due_at timestamptz not null default now()`, plus index `(user_id, due_at)` and a CHECK that rejects non-finite values (`supabase/migrations/20261129120000_add_flashcards_due_at.sql:11-18`, `20261129130000_flashcards_due_at_finite.sql:9-11`). No column for interval, ease factor or repetition count exists in `src/`, `scripts/` or `supabase/` (Explore grep for grade/rating/easiness/efactor/interval/repetition/fsrs/sm2: no hits in code). Nothing in `src/` calls `.update(` on any table (grep by the Supabase worker).
- **No write path for a rating exists.** The only mutating routes are `POST` (insert, columns `front`,`back` only) and `DELETE` in `src/pages/api/flashcards/index.ts:31-91`. The review UI is in-memory only and ends with a text saying the due date changes "only after rating, in a later stage" (`src/components/hooks/useReviewSession.ts:4`, `src/components/ReviewSession.tsx:42-45`). The page passes only `id, front, back` to the island (`src/pages/dashboard/review.astro:17`).
- **`due_at` is client-writable today.** The table-level `GRANT ... update ... to authenticated` (`20261123180000_grant_flashcards_privileges.sql:9`) and an owner UPDATE policy without column restriction (`20261123120000_create_flashcards.sql:57-62`, per worker) let an owner write any finite `due_at` on their own rows; `scripts/test-rls.mjs:166` asserts that "A can update own due_at". Per PostgreSQL docs, a column-level REVOKE has no effect while the table-level grant exists, so server-only writes need an allow-list regrant, a trigger, or an RPC (see Detailed Findings).
- **Algorithm evidence.** Canonical SM-2 takes no input about review lateness, so skipped days do not change the next interval in classic SM-2 or in the `supermemo` package; `ts-fsrs` does use elapsed time since the last review. Canonical SM-2 has six grades (0-5), so a four-button mapping is a convention, not part of SM-2. `ts-fsrs` 6.0.1 (published 2026-11-22) requires Node `>=24`; the repo's `.nvmrc` is 26.13.0 and CI uses Node 26, so the engine does not block it in this repo. Its v6 API differs from the v5 API shown by most Context7 snippets.
- **Cross-site protection for a JSON mutation.** Astro 7.4.4's `security.checkOrigin` is on by default, but by its documentation it checks only requests with no `content-type` or with form/text content types, so a JSON `fetch` is not covered; the existing DELETE does its own Origin check (`src/pages/api/flashcards/index.ts:60-64`) and POST does not.
- **Hosted migration state (resolved in follow-up, 2026-11-29).** `supabase migration list --linked` shows all four migrations, including `20261129130000`, with matching local and remote versions, and a read-only catalog query on the linked project returns constraint `flashcards_due_at_finite` with `convalidated = true` and the definition `due_at > '-infinity' AND due_at < 'infinity'`. This supersedes the S-07 review note that it was not yet pushed (`context/archive/2026-11-29-review-due-cards/reviews/impl-review.md:70`).
- **Gap (why `status: partial`).** Four product choices remain with the user (list under Open Questions). Nothing was built or run besides the two read-only checks above, so v6 `ts-fsrs` day-granularity behaviour and Workers runtime behaviour are not verified.

## Detailed Findings

### Data model and privileges (current state)

- Columns of `flashcards` after S-07: the original six (`id, user_id, front, back, created_at, updated_at`; `20261123120000_create_flashcards.sql:8-15`) plus `due_at` (`20261129120000_add_flashcards_due_at.sql:11-12`). Existing rows got the migration time and new rows get the insert time, so each saved card is due immediately (`:4-5` comment, roadmap decision of 2026-11-25 at `roadmap.md:157`).
- Index `flashcards_user_id_due_at_idx (user_id, due_at)` already serves the due query (`20261129120000_add_flashcards_due_at.sql:17-18`).
- CHECK `flashcards_due_at_finite` (`20261129130000_flashcards_due_at_finite.sql:9-11`) validates values, not who writes them; owners can still set any finite time on their own rows.
- A `BEFORE UPDATE` trigger `flashcards_set_updated_at` exists, so every rating update will also advance `updated_at` (`20261123120000_create_flashcards.sql:24-37`; `test-rls.mjs:146` checks this).
- New SM-2 state columns have to come in a new migration; the S-07 plan states this explicitly: "interval, ease-factor and repetition columns arrive in S-08 in a separate migration" (`context/archive/2026-11-29-review-due-cards/plan.md:33`). The table-level grant already covers added columns (`20261129120000_add_flashcards_due_at.sql:6-7`), and the lessons rule on GRANT applies to migrations that create tables (`context/foundation/lessons.md:5-10`).

### Who may write the schedule (roadmap unknown 3, review finding F3)

Facts from the Supabase worker (PostgreSQL and Supabase docs via Context7; doc pages not opened in full), with repo anchors:

- **Column-level REVOKE/GRANT.** A role may update a column if it holds the privilege on the column or on the whole table; revoking a column privilege while the table-level grant exists has no effect. It needs `revoke update on table` followed by `grant update (front, back)` (an allow-list). INSERT is a separate privilege: an owner could still insert a row with any `due_at` unless INSERT is also allow-listed. The current POST inserts only `front` and `back` (`src/pages/api/flashcards/index.ts:47`; read by the parent). Effect on tests: `test-rls.mjs:162-166` and `:175-180` (update own `due_at`; error `23514`) would change.
- **BEFORE UPDATE guard trigger.** Rejects changes to schedule columns for the `authenticated` caller. Covers UPDATE only; INSERT needs a second trigger or the default. Identification of the caller (`current_user` vs `auth.role()`/JWT claims under PostgREST) was not confirmed in docs.
- **RPC `rate_flashcard(id, grade)`.** SECURITY INVOKER still needs UPDATE privilege on the columns, so alone it is not a barrier. SECURITY DEFINER needs its own ownership check (`user_id = (select auth.uid())`), `set search_path = ''` (repo precedent: `20261123120000_create_flashcards.sql:27`), and `revoke execute ... from public, anon` plus `grant execute ... to authenticated`. The algorithm would then live in SQL, and the repo has no unit-test runner for it.
- **Service-role key from the Worker.** No such key exists in the repo: `.env.example` and the env schema in `astro.config.mjs:20-26` list only `SUPABASE_URL`, `SUPABASE_KEY`, `LLM_API_KEY`; `wrangler.jsonc` has no vars or secrets. It would need a new secret set by a human (`context/deployment/deploy-plan.md:96`), a second client without cookies, and its own `user_id` filtering because it bypasses RLS. It does not by itself stop the user client from writing `due_at`.
- **Keep client-writable (CHECK only).** No migration needed; risk is limited to the user's own schedule because RLS isolates rows (`20261123120000_create_flashcards.sql:40-95`; S-06 production check, `context/archive/2026-11-24-verify-card-isolation/plan-brief.md`).
- **Rollback.** Migrations are not undone by a Worker rollback (`context/deployment/deploy-plan.md:46`, quoted in the S-07 research), so any option must remain compatible with the previous Worker: the current Worker never writes `due_at` (no `.update(` in `src/`).

### Algorithm and libraries (roadmap unknowns 1 and 3)

- **SM-2 (Wozniak 1990, super-memory.com/english/ol/sm2.htm, read by worker).** I(1)=1, I(2)=6, I(n)=I(n-1)*EF with fractions rounded up; initial EF 2.5, minimum 1.3; `EF' = EF + (0.1 - (5-q)*(0.08 + (5-q)*0.02))`; for q<3 repetitions restart from I(1) without changing EF; step 7 asks to repeat in the same session items scored below 4. Grades q are 0-5. A mapping from four buttons to q is not in the source; the Again→~1, Hard→3, Good→4, Easy→5 pattern is the worker's recollection of common practice and is unverified.
- **`supermemo` 2.0.23** (npm; last published 2025-03-20; MIT; no dependencies): `supermemo({interval, repetition, efactor}, grade 0-5)`; stores three fields; takes no dates, so `due_at` is computed by the caller. Differences from the original text (source read from unpkg by the worker): rounds with `Math.round`, updates EF also on failure, does not implement step 7.
- **`ts-fsrs` 6.0.1** (published 2026-11-22; MIT; `engines.node >=24.0.0`; one dependency `@open-spaced-repetition/srs-kit@1.0.1`; the shipped dist has no `node:`/`process`/`Buffer`/`WebAssembly` hits by grep; the srs-kit dependency was not inspected). v6 API: `await DefaultScheduler(opts)`, `scheduler.newCard(...)`, `scheduler.review({card, grade, now})`; the card carries `cardId, stabilityFast, stability, difficulty, dueAt, lastReviewAt, reps, lapses, scheduledDays, learningStep, state, scheduleStatus` (FSRS-7 default). The last 5.x is 5.4.2 (2026-09-01, `engines >=20`) with `fsrs().next(card, now, Rating.X)` and fields `due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, state, last_review`. Context7 snippets for `/open-spaced-repetition/ts-fsrs` are mostly v5-flavoured, so they cannot be used as-is for v6. Day-granular intervals: v5 `enable_short_term: false`; v6 `enableShortTerm: false` or empty learning steps, but the v6 docs say FSRS-7 may still give fractional days — not verified.
- **Lateness.** Classic SM-2 formulas and `supermemo` take no review timestamp, so for those two, in the inspected formulas, an overdue review yields the same next interval as an on-time one. In `ts-fsrs` the interval depends on elapsed time since the last review (v5 `reviewState` via Context7; v6 CHANGELOG line "derive elapsed time from actual review timestamps, not the scheduled due date"); v6 per-grade formulas were not read.
- **Repo fit.** `package.json` has no SRS library. `.nvmrc` is 26.13.0 and CI is Node 26 (`.github/workflows/ci.yml:16,33`), but the S-07 research recorded local Node v22.21.1 at that time, which is below the `ts-fsrs` v6 engine; current local Node was not re-checked this session except `node -v` = v26.13.0 in this run. Convention: business logic lives in `src/lib/services/` (CLAUDE.md); the only service today is `flashcard-generator.ts`.

### API, security and UI conventions a rating route would copy

- Route pattern: `export const prerender = false`, module-level zod schema, `locals.user` check first (401), `request.json().catch(() => null)`, first zod issue as 400, generic Polish 500 (`src/pages/api/flashcards/index.ts:7-53`). DELETE adds Origin (403) and Content-Type (400) checks after auth (`:60-67`); POST and `generate.ts:111-133` do not.
- Middleware protects only pages under `/dashboard` (`src/middleware.ts:4,19-23`); `/api/*` handlers authenticate themselves.
- `security.checkOrigin`: no `security` block in `astro.config.mjs`; Astro 7.4.4 default is `true` (`node_modules/astro/dist/core/config/schemas/defaults.js:46`); documented scope is no-content-type/form/text requests only, so a JSON rating request needs the DELETE-style manual check if cross-site protection is wanted.
- The Supabase client is untyped and user-scoped (`src/lib/supabase.ts:5-22`), so RLS applies to anything the Worker does with it.
- Client hook pattern: `useFlashcardList.ts:46-67` (status state, `fetch` with JSON headers, `readError` fallback from `src/lib/read-error.ts`, "Brak połączenia z serwerem" on network error). `useReviewSession.ts` holds only `index` and `revealed`; `next()` is gated on `revealed` (`:17-22`). `ReviewSession.tsx:72-78` shows "Następna" after reveal, which is where four grade buttons would replace one button; `data-review-card-id` on the card (`:62`) is what the smoke step reads.
- Navigation to `/dashboard/review` already exists in `dashboard.astro:22-24` and `flashcards.astro:22-24`.

### Verification infrastructure

- `scripts/smoke.mjs` (190 lines): HTTP-only, 16 steps; the step "review session includes the saved card" is at `:134-145` and relies on a fresh account having no other card; a rating step would fit after `:145` and before the delete steps at `:146`. `request()` already sends JSON and `Origin` (`:25-47`).
- `scripts/test-rls.mjs` (207 lines): Supabase client direct to PostgREST; due-related block `:148-182`; new schedule-column checks would fit after `:177-182` and before "A can delete own row" (`:184-186`). It is not in `package.json` scripts and not in any workflow (`ci.yml` has only the `ci` and `smoke` jobs, `:10-56`).
- No unit-test framework in `package.json` dependencies or devDependencies (no vitest/jest/mocha/playwright; `node_modules` not searched). A pure scheduling function could be checked by a Node script, as the S-07 research suggested; that is an inference, not an observed practice here.

## Code References

- `supabase/migrations/20261129120000_add_flashcards_due_at.sql:11-18` — `due_at` column and `(user_id, due_at)` index
- `supabase/migrations/20261129130000_flashcards_due_at_finite.sql:9-11` — finite CHECK
- `supabase/migrations/20261123180000_grant_flashcards_privileges.sql:9` — table-level grant incl. UPDATE
- `supabase/migrations/20261123120000_create_flashcards.sql:24-37,57-62` — `updated_at` trigger, owner UPDATE policy
- `src/pages/api/flashcards/index.ts:7-91` — POST/DELETE pattern, manual Origin check on DELETE
- `src/pages/dashboard/review.astro:14-21` — due query selecting `id, front, back`
- `src/components/ReviewSession.tsx:42-45,72-78` — end-of-session text and reveal/next buttons
- `src/components/hooks/useReviewSession.ts:4,17-22` — in-memory state, `next()` gated on reveal
- `src/components/hooks/useFlashcardList.ts:46-67` — fetch/error pattern
- `src/types.ts:15-17` — `FlashcardDto` without schedule fields
- `scripts/smoke.mjs:134-145`, `scripts/test-rls.mjs:148-186` — insertion points for new checks
- `.github/workflows/ci.yml:10-56` — CI jobs (no `test-rls`, no unit tests)
- `node_modules/astro/dist/core/config/schemas/defaults.js:46` — `checkOrigin: true` default

## Architecture Insights

- RLS is the only isolation barrier and reads are done without an owner filter (S-07 research, `context/archive/2026-11-29-review-due-cards/research.md:91-94`); a rating write through the user client inherits that, and a service-role client would not.
- The choice "client-writable vs server-only" couples to two other choices: where the algorithm runs (TS in `src/lib/services/` vs SQL in an RPC) and whether `test-rls.mjs:162-180` is rewritten. Any server-only variant changes those existing checks.
- The PRD wording "after rating the card leaves the current queue and returns at the set time" (`prd-v2.md:85`) is consistent with SM-2 Again giving I(1)=1 day (no same-session repeat); canonical SM-2 step 7 (same-session repeat below 4) would contradict it. This is an observation about the two texts, not a decision.

## Historical Context (from prior changes)

- `context/archive/2026-11-29-review-due-cards/plan.md:32-33` — supported: S-08 owns four-grade rating, next-due calculation and algorithm choice, and the interval/ease/repetition columns in a separate migration.
- `context/archive/2026-11-29-review-due-cards/plan.md:28` — partial: "nothing in the app sets `due_at` in the future until S-08" still holds for the inspected `src/`; a future `due_at` can still be written by the owner directly (`test-rls.mjs:166-168`).
- `context/archive/2026-11-29-review-due-cards/research.md:111-116` — Open Questions 1, 2, 3, 4, 5, 6: (1) scope, now resolved by S-07 shipping only `due_at`; (2) library choice, still open; (4) skipped days, still open; (5) CSRF, refined here (default on, JSON not covered); (6) timestamp vs calendar day, still open.
- `context/archive/2026-11-29-review-due-cards/research.md:71` — partial/updated: it listed `ts-fsrs` 6.0.1 with `engines.node >=24` and a local Node 22 mismatch; the version and engines are confirmed here, the local Node is now v26.13.0.
- `context/archive/2026-11-29-review-due-cards/reviews/impl-review.md:62-70` (F3) — supported: `due_at` stays client-writable; fixed differently with the CHECK migration; server-only vs client-writable explicitly deferred to S-08. Its note that the CHECK migration was not pushed is superseded: it is applied on the hosted project (see Summary).
- `context/foundation/shape-notes.md:22-26` — decisions: simple SM-2-type algorithm with a per-card interval; four steps "from 'nie pamiętam' to 'łatwe'"; session holds only cards past due, no daily limit.
- `context/foundation/prd-v2.md:81-87,99-106` — rule and open questions 3, 5 (rule wording, skipped days) still open.
- `context/foundation/lessons.md:5-10` — GRANT rule for table-creating migrations.

## Related Research

- `context/archive/2026-11-29-review-due-cards/research.md` — S-07 research (library comparison, data model, API pattern); this document updates its library data and CSRF finding.

## Open Questions

1. **Production state of the finite-`due_at` CHECK — resolved.** Applied and validated on the hosted project (see Summary, follow-up of 2026-11-29); the S-08 migration set starts from the same four migrations locally and remotely.
2. **Algorithm (user).** Own SM-2 in `src/lib/services/`, `supermemo` (grades 0-5, caller computes dates), or `ts-fsrs` v6 (different algorithm than the recorded SM-2 decision, Node >=24, new card fields, lateness-sensitive). Needs a stated mapping of the four buttons.
3. **Server-only schedule writes (user).** Options and consequences are listed above; none was verified on the hosted project.
4. **Skipped days (user).** Classic SM-2 ignores lateness; FSRS uses it. Needs a decision, including whether `due_at` is "now + N days" at the second or aligned to a calendar day (S-07 research open question 6).
5. **Rule wording confirmation and NFRs (user).** `prd-v2.md:103` (rule wording) and `roadmap.md:205` (non-functional requirements for reviews) remain unconfirmed.
6. **Not verified in this research.** Workers runtime behaviour of `ts-fsrs` 6.0.1 and its `srs-kit` dependency; v6 day-granularity with learning steps off; `current_user`/`auth.role()` behaviour inside a trigger under PostgREST; service-role grants on `public.flashcards`; `src/pages/api/auth/signup.ts`, `signout.ts`, `Layout.astro` and the `pomoc/` directory were not read; no build, test or smoke command was run.
