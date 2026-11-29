<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Sesja powtórki z fiszkami po terminie (review-due-cards)

- **Plan**: context/changes/review-due-cards/plan.md
- **Scope**: Phase 1 of 3
- **Reviewed phases**: 1
- **Date**: 2026-11-29
- **Verdict**: APPROVED
- **Findings**: 0 critical 0 warnings 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- Commit `b042dfe`: `supabase/migrations/20261129120000_add_flashcards_due_at.sql` (+18) plus change folder (`change.md`, `research.md`, `plan.md`, `plan-brief.md`). The folder files are the planned bootstrap set for phase 1.
- Migration matches the plan Contract: `add column due_at timestamptz not null default now()` and `create index flashcards_user_id_due_at_idx on public.flashcards (user_id, due_at)`; header comment in the style of the existing migrations; no new policy and no new GRANT, stated in Notes.
- `now()` has volatility `s` (stable) in the local Postgres, so the added column with this default does not rewrite the table.
- Automated criteria: 1.1 `supabase db reset` applied all three migrations (run earlier this session on the same code); 1.2 column `due_at` is `NO` / `now()` (re-run, plan command without `--local` connects to the local DB); 1.3 `scripts/test-rls.mjs` 13/13 (re-run); 1.4 `npm run smoke` 12/12 against local Supabase with Node 26.13.0 (run earlier this session; no code changed since).
- Manual criteria 1.5 and 1.6 are unchecked in Progress (explicitly deferred by the user to deploy time); no premature checkmarks.

## Findings

### F1 — Unplanned `comment on column` in the migration

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: supabase/migrations/20261129120000_add_flashcards_due_at.sql:14
- **Detail**: The plan Contract lists the column and the index only. The implementing subagent added `comment on column public.flashcards.due_at is 'When the card is due for review; due when due_at <= now().'`. It matches the `comment on table` style of the first migration and records the agreed "due" rule next to the data; it changes no behaviour.
- **Fix**: Keep it; no code change. Optionally add a one-line note to the phase 1 Contract in the plan.
- **Decision**: PENDING

### F2 — Hosted-project verification deferred while a Phase 3 check depends on it

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: context/changes/review-due-cards/plan.md (Progress 1.5, 1.6; Phase 3 item 3.4)
- **Detail**: `context/foundation/lessons.md` asks to verify table grants on the hosted project. This migration only alters an existing table, so the rule's trigger (table creation) does not apply, but no hosted check has run. Until `supabase db push --linked` is done, `RLS_TARGET=remote node scripts/test-rls.mjs` (3.4) cannot pass, and a Worker deployed before the push would read a column that does not exist on production.
- **Fix**: Keep 1.5/1.6 as the tracked gate and run the push before `npx wrangler deploy` (additive migration, safe in that order per `context/deployment/deploy-plan.md:46`).
  - Strength: The rows already exist in Progress, so the gap stays visible to `/10x-status` and `/10x-archive`.
  - Tradeoff: Production remains unchecked until the human performs the push.
  - Confidence: HIGH — additive column with a default is backward compatible with the current Worker.
  - Blind spot: Hosted privilege state was not queried.
- **Decision**: PENDING
