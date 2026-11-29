<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Ocena fiszki i kolejny termin powtórki (rate-and-reschedule-cards)

- **Plan**: context/changes/rate-and-reschedule-cards/plan.md
- **Scope**: Phases 1, 2, 3 of 4 (Phase 4 is the human-approved release checklist and is still pending)
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-11-29
- **Verdict**: NEEDS ATTENTION (all six findings fixed after triage, pending commit)
- **Findings**: 0 critical 3 warnings 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- Commits: `97b3056` (phase 1), `6c55916` (phase 2), `298f45e` (phase 3). Uncommitted: only the Progress SHA write-back in `plan.md`.
- Plan adherence (independent reviewer, every planned file read at HEAD): all planned changes MATCH; one cosmetic implementation difference (`floor((prev*easeH+99)/100)` instead of `ceil(prev*easeH/100)`, integer-exact equivalent); extras are harmless except `FlashcardList.tsx` (F3).
- Automated criteria re-run at review time: `npx supabase migration up` applied locally (migration list shows `20261129140000` local only, not pushed); `npm run test:scheduler` all pass; `node scripts/test-rls.mjs` all 29 checks pass; `npx astro check` 0/0/0; `npm run build` ok; `npm run smoke` all steps pass in default mode and in `SMOKE_READONLY=1` mode against a local Supabase.
- Lint: `npx eslint .` exits 0 with `prettier/prettier` set to `endOfLine: auto`. Plain `npm run lint` reports 1208 `Delete ␍` errors on this Windows checkout (`core.autocrlf=true`; it was 1057 at the start of the change and grew because `git checkout --` restored files with CRLF). It is not caused by this change and Linux CI does not see it.
- Break-checks done during implementation: scheduler float-ceil mutation turned `25 x 2.20` and `50 x 2.20` red; dropping `flashcards_ease_factor_range` turned three test-rls checks red; removing the Origin check and the not-due check in `rate.ts` turned the 403 and 409 smoke steps red. All edits were reverted.
- Manual criteria 3.5-3.11: all `[x]`; confirmed by the user in the session after two UI fixes (Polish letters in the seeded test data, white-on-white buttons). Phase 4 items are `[ ]` (pending, human).
- Not verified: real PostgREST/Postgres behaviour of the `due_at` round-trip is covered only by the smoke 200 path; focus behaviour of a disabled focused button was not tested in a browser or with a screen reader; the hosted database was not touched.

## Findings

### F1 — Keyboard focus is lost after a failed save

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/ReviewSession.tsx (grade buttons, `disabled={saving}`; focus effect on `[revealed]`)
- **Detail**: Clicking a grade disables all four buttons while the request is in flight. In browsers that drop focus from a disabled element (Firefox/Safari per the reviewer; Chrome keeps it as `activeElement` but sends no key events) the keyboard user lands on `<body>`. On an error (5xx, 400/401/403 or network failure) the buttons re-enable and the `role="alert"` appears, but nothing refocuses a grade button because the focus effect depends only on `revealed`. The success path is handled; the error path is the same class of regression as F2 of the S-07 review.
- **Fix A ⭐ Recommended**: Refocus the first grade button when `error` becomes non-null
  - Strength: Small, local to `ReviewSession.tsx`; keeps the keyboard flow continuous after a failure, like the success path.
  - Tradeoff: Moves focus programmatically (the alert is announced by `role="alert"` anyway).
  - Confidence: MED — standard pattern; not tested with a screen reader here.
  - Blind spot: Exact per-browser focus behaviour of a disabled focused button.
- **Fix B**: Use `aria-disabled` and ignore clicks while saving instead of `disabled`
  - Strength: The button never loses focus, so no refocus logic is needed.
  - Tradeoff: Loses the native disabled styling/semantics; the `Button` component's `disabled:` classes would not apply.
  - Confidence: MED — works in all browsers but changes shared styling behaviour.
  - Blind spot: Visual state while saving.
- **Decision**: FIXED via Fix A (uncommitted in the working tree). ReviewSession.tsx: a new effect refocuses the first grade button when `error` becomes non-null. eslint (line endings ignored) and astro check pass; the focus move was not tested in a browser or with a screen reader.

### F2 — `repetitions` has no upper bound, so a tampered card can become un-ratable

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: supabase/migrations/20261129140000_add_flashcards_review_state.sql (`flashcards_repetitions_nonneg`); src/lib/services/review-scheduler.ts (`repetitions + 1`)
- **Detail**: The CHECK is only `repetitions >= 0` on an `integer` column. If the owner stored 2147483647 through the Data API (allowed by the accepted client-writable decision), the next rating computes 2147483648 and Postgres raises `22003`; the route returns a generic 500 every time and the hook never advances (only 404/409 advance), so the session is stuck on that card. Self-inflicted and per-user, but every other column got an upper bound and this one did not.
- **Fix A ⭐ Recommended**: Clamp repetitions in `scheduleReview` (e.g. `Math.min(state.repetitions + 1, 1000)`) and add a test case for a stored value near the limit
  - Strength: No migration needed (the migration is applied locally and not yet pushed, and this keeps it untouched); a tampered card also recovers on its next rating.
  - Tradeoff: The database still accepts huge values written directly; the bound lives only in the service.
  - Confidence: HIGH — the scheduler already clamps interval and ease the same way.
  - Blind spot: None significant.
- **Fix B**: Add `repetitions <= 1000` to the CHECK in the not-yet-pushed migration (and the same ALTER on the local database)
  - Strength: The bound is enforced by the database like the other columns.
  - Tradeoff: Edits an already applied local migration; requires a local `ALTER` or reset and a new test-rls check.
  - Confidence: MED — the new column holds default values on production today, but the hosted state was not checked.
  - Blind spot: Hosted state of the new column (not pushed).
- **Decision**: FIXED via Fix A (uncommitted in the working tree). review-scheduler.ts clamps repetitions to MAX_REPETITIONS = 1000; test-scheduler.mjs gains "repetitions 2147483647 -> clamped to 1000". Break-check: without the clamp the new case goes red (got 2147483648), restored afterwards. The migration is unchanged.

### F3 — `FlashcardList.tsx` changed although the plan says "Moje fiszki" stays untouched

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: src/components/FlashcardList.tsx (two "Nie" buttons), src/components/ui/button.tsx (new `glass` variant)
- **Detail**: "What We're NOT Doing" lists no changes to "Moje fiszki". The two "Nie" buttons were switched from `outline` to the new `glass` variant after the user asked for the white-on-white bug to be fixed. It is style-only, no behaviour changed, and the user confirmed the result; manual item 3.11 ("Moje fiszki działa bez zmian") is slightly stretched. After the change no `variant="outline"` usage remains in `src`.
- **Fix**: Record the deviation in the plan (addendum under "What We're NOT Doing" naming the `glass` variant and the two "Nie" buttons).
- **Decision**: FIXED (uncommitted in the working tree): the plan now has an addendum under "What We are NOT Doing" naming the glass variant and the two "Nie" buttons (together with the F2 and F5 deviations).

### F4 — The plan contains a false claim about float drift

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/changes/rate-and-reschedule-cards/plan.md (Critical Implementation Details "Arytmetyka"; Phase 1 test list entry "10 × 1.30 → 13")
- **Detail**: The plan says `10 × 1.3` gives `13.000000000000002` and a float ceil returns 14. In JavaScript `10 * 1.3` is exactly `13`; the break-check showed that test never goes red. The tests now guard the real drift cases (`25 × 2.20` → 55, `50 × 2.20` → 110, where float math gives 56 and 111) and the source comment was corrected, but the plan text still carries the wrong example.
- **Fix**: Replace the example in the plan with `25 × 2.20` (55.00000000000001 → 56 with a float ceil) and describe the `10 × 1.30` case as an exact-multiple boundary case.
- **Decision**: FIXED (uncommitted in the working tree): plan.md Critical Implementation Details, the Phase 1 test contract and the Testing Strategy entry now use 25 x 2.20 -> 55 and 50 x 2.20 -> 110 as the drift cases and describe 10 x 1.30 -> 13 as an exact-multiple boundary case.

### F5 — End-of-session text can overstate what was saved

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/ReviewSession.tsx (end-of-session paragraph), src/components/hooks/useReviewSession.ts (404/409 advance)
- **Detail**: "Koniec sesji — przejrzano N fiszek" counts cards whose rating returned 404 or 409 and so were not saved here (deleted or already rated in another tab). "Ocenione fiszki wrócą w wyznaczonym terminie" is still true for the saved ones, so the wording is slightly generous, not wrong.
- **Fix**: Leave as is, or track the number of saved ratings separately and show it in the message.
- **Decision**: FIXED (uncommitted in the working tree): useReviewSession.ts counts saved ratings (`rated`, incremented only on res.ok); the end-of-session message reads "oceniono N ..." and, when rated < total, adds "Pozostałe fiszki zostały usunięte lub ocenione w innym miejscu." The wording change is recorded in the plan addendum. Not tested in a browser.

### F6 — Row narrowing in `rate.ts` is more lenient than it looks

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/api/flashcards/rate.ts (`scheduleRowSchema`, `z.coerce.number()`)
- **Detail**: `z.coerce.number()` turns `""`, `null`, `[]` and `false` into 0 and other non-numeric input into NaN, and an unparsable `due_at` would make the not-due comparison false (`NaN > now`). Not reachable today: the columns are NOT NULL, typed and PostgREST returns numbers, and the conditional update still guards the write.
- **Fix**: Use `z.number().int().min(0)` for `interval_days` and `repetitions`, a finite number for `ease_factor`, and treat a non-finite `due_at` as a 500.
- **Decision**: FIXED (uncommitted in the working tree): rate.ts scheduleRowSchema uses z.number().int().min(0) for interval_days and repetitions, accepts ease_factor as a number or a non-empty numeric string via transform(Number) piped into z.number(), and requires a parsable due_at; a failed parse already returns the generic 500. Lint flagged z.number().finite() as deprecated in zod 4 (z.number() already rejects NaN and Infinity), so it was left out. Smoke 200 path passes with real PostgREST values.
