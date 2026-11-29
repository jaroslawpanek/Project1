<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Sesja powtórki z fiszkami po terminie (review-due-cards)

- **Plan**: context/changes/review-due-cards/plan.md
- **Scope**: Full plan (Phase 1, 2, 3 of 3)
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-11-29
- **Verdict**: APPROVED
- **Findings**: 0 critical 1 warning 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- Commits: `b042dfe` (migration), `5aeb7b9` (page, island, hook, nav), `48db3b9` (smoke + RLS), `22e736d` (epilogue). Production: migration pushed, Worker `a57a3c2c-d34f-4a6e-994a-140257beac8f` deployed.
- Plan adherence (independent reviewer, every planned change MATCH): migration (column, index, header, no policy/GRANT), `review.astro` (both queries, no owner filter, states, error alert), `useReviewSession.ts`, `ReviewSession.tsx`, both nav edits, `smoke.mjs` (two steps, write step between list and delete), `test-rls.mjs` (4 planned checks before "A can delete own row"). No violation of "What We're NOT Doing" (no API route, no rating or SM-2 columns, no new library, no persistence, no deploy step in the diff).
- EXTRA, all harmless: `comment on column` in the migration; `notConfigured` fallback and runtime narrowing in `review.astro`; `role="status"` on the finished message; `flex` wrapper around the two links in `flashcards.astro`; extra check "A can update own due_at"; the change folder files and the phase 1 review report.
- Automated criteria re-run at review time: `eslint .` with line endings ignored exit 0; `astro check` 0/0/0; `node scripts/test-rls.mjs` all 18 checks pass; local column `due_at` is `NO` / `now()`. `npm run smoke` 14/14 and `npm run build` were run on the same code before commit `48db3b9` (commits after it only touch plan.md and change.md); production read-only smoke 5/5 against the deployed Worker.
- Manual criteria: all rows are `[x]`. 1.5/1.6 backed by a read-only production check (column, index, RLS on, GRANT intact, 19/19 cards with due_at); 2.4-2.8, 3.4, 3.5 confirmed by the user.
- Isolation: the page uses the user-scoped client under the protected `/dashboard` prefix; card text is rendered as React text nodes (no `dangerouslySetInnerHTML`); the new RLS checks were break-checked (permissive SELECT/UPDATE policies turn them red).

## Findings

### F1 — Invalid `due_at` ('infinity') makes the empty-queue page throw

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/dashboard/review.astro:36-46
- **Detail**: The existing UPDATE policy lets an owner write any timestamptz into their own `due_at`, including `'infinity'` (verified locally: update succeeds and the "next due" query returns the string "infinity"). `typeof firstDue === "string"` passes, `new Date("infinity")` is an Invalid Date and `Intl.DateTimeFormat.format` throws `RangeError: Invalid time value`, so `/dashboard/review` returns 500 when the due list is empty and the earliest upcoming card is that one. Only the user's own page is affected and no UI writes `due_at` yet.
- **Fix**: Build the `Date` first and use the label only when `Number.isNaN(date.getTime())` is false; otherwise show "Brak fiszek do powtórki" without a date.
- **Decision**: FIXED via Fix now (uncommitted in the working tree). `review.astro` builds `nextDueDate` first and shows the date only when it is valid; the "Nie masz jeszcze fiszek" branch now keys on `!nextDue` (no upcoming card at all) instead of `!nextDueLabel`, so an invalid date no longer reads as "no cards". Verified locally over HTTP on a build against local Supabase: all cards `due_at = 'infinity'` -> 200 with "Brak fiszek do powtórki" and no date; cards due in 2 days -> 200 with the date; cards due now -> session rendered. The "no cards at all" branch was not re-tested over HTTP after the edit (the test account had cards); its markup is unchanged. `eslint` (line endings ignored) and `astro check` pass.

### F2 — Focus and announcements in the review session

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/ReviewSession.tsx:15-17, 38-44, 22-23
- **Detail**: After "Następna" is activated the button unmounts and "Pokaż odpowiedź" mounts, so keyboard focus falls to `<body>`. The revealed answer is not in a live region, so a screen reader hears only the focused button's label. The finished message has `role="status"` but is mounted already populated, which many screen readers skip. "przejrzano {total} fiszek" has no plural handling (1 fiszek). The manual check 2.7 passed for the reveal step; these are next-card and end-of-session edges.
- **Fix A ⭐ Recommended**: Refocus the card container (`tabIndex={-1}`) when the index changes and put `aria-live="polite"` on the answer paragraph; fix the plural.
  - Strength: Small change in one component; keeps the keyboard flow continuous across all cards.
  - Tradeoff: A focusable container needs a visible focus style that matches the glass UI.
  - Confidence: MED — standard pattern, not tested with a screen reader here.
  - Blind spot: Behaviour with real assistive technology.
- **Fix B**: Leave as is for the MVP and note it as a known limitation.
  - Strength: No change; a single user.
  - Tradeoff: Keyboard users must tab back in after each card.
  - Confidence: HIGH — behaviour follows directly from the code.
  - Blind spot: None significant.
- **Decision**: FIXED via Fix A (uncommitted in the working tree). `ReviewSession.tsx`: focus moves to the new card (`tabIndex={-1}`, not on the first card) or to the end-of-session container after "Następna"; the answer sits in a persistent `aria-live="polite"` region; `cardsLabel()` gives 1 fiszkę / 2-4 fiszki / 5+ fiszek (12-14 take "fiszek"). `eslint` (line endings ignored) and `astro check` pass; the plural function was checked for 0-5, 11-15, 21, 22, 25, 100, 101, 112. Focus movement and announcements were not tested in a browser or with a screen reader.

### F3 — `due_at` stays writable by the client

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architecture
- **Location**: supabase/migrations/20261129120000_add_flashcards_due_at.sql (existing UPDATE policy)
- **Detail**: A user can only skip, reorder or push out their own cards (`user_id` stays pinned by `with check`), which is acceptable for the MVP and is covered by the new RLS checks. It is the root cause of F1 and decides how S-08 should write the schedule: client updates through the Data API versus a server-side path.
- **Fix**: Keep as is for S-07; decide in the S-08 plan whether `due_at` should be written only server-side (column-level REVOKE, a trigger, or an RPC).
- **Decision**: FIXED differently (uncommitted in the working tree): CHECK constraint instead of a server-only write path. New migration `supabase/migrations/20261129130000_flashcards_due_at_finite.sql` adds `flashcards_due_at_finite` (`due_at > '-infinity' and due_at < 'infinity'`); `scripts/test-rls.mjs` gains "A cannot store a non-finite due_at" (error 23514) and "due_at is unchanged after the rejected update". Applied to LOCAL Supabase only; `test-rls` passes, and a break-check (constraint dropped) turned both new checks red before the constraint was restored. Production read-only check: 0 non-finite values in 19 cards, so a future push will validate. NOT pushed to production (needs `supabase db push --linked`, a human step). The server-only vs client-writable question for `due_at` still belongs to the S-08 plan; users can still reschedule their own cards to any finite time.

### F4 — No explicit limit on the due query

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/pages/dashboard/review.astro:14-21
- **Detail**: The result is capped silently by the project's `max_rows` (1000 in `supabase/config.toml`; the hosted value was not checked) and every due card is serialised into the island props. At the CHECK limits (1000 + 2000 characters) the worst case is about 3 MB of HTML. Today production holds 19 cards. The plan already records the cap in Performance Considerations, and the product decision from `shape-notes.md:26` is "no daily limit".
- **Fix**: Accept for S-07 (documented); revisit with a per-session `.limit(N)` and a "X due in total" count if a user ever gets near a few hundred due cards.
- **Decision**: SKIPPED (accepted: documented in the plan, 19 cards in production, product decision is "no daily limit").

### F5 — New RLS check depends on the runner's clock

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/test-rls.mjs:149-151
- **Detail**: "A's due query includes own row" compares the row's DB-side `due_at = now()` with the runner's `new Date()`. On a remote run a runner clock behind the database by more than the setup round trips (plus the 50 ms `sleep`) would fail the check spuriously. The remote run passed, so this is a latent flake, not a current failure.
- **Fix**: Compare against a margin, e.g. `new Date(Date.now() + 60_000).toISOString()`, in `dueQuery`.
- **Decision**: FIXED via Fix now (uncommitted in the working tree). `dueQuery` in `scripts/test-rls.mjs` uses `dueCutoff()` = now + 60 s; the "excludes once due_at is in the future" check still uses now + 1 day. Lint passes and `node scripts/test-rls.mjs` passes locally (all checks, including the two new F3 checks).

### F6 — New smoke step assumes a single due card

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/smoke.mjs:135-143
- **Detail**: The island renders only the first due card, ordered by `due_at`, so `data-review-card-id="<cardId>"` is present only when the smoke account has no other due card. Default write mode always creates a fresh account, so the assumption holds today; a reused account would make the step fail for a non-bug reason.
- **Fix**: Add a one-line comment that the step relies on the fresh account created above.
- **Decision**: FIXED via Fix now (uncommitted in the working tree): comment added in `scripts/smoke.mjs` above the step; no behaviour change.
