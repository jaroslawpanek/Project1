---
date: 2026-12-02T16:44:50+01:00
researcher: Claude (Sonnet 5.5) for Jarosław Panek
git_commit: b75e245cf460363028ede3653060a3495b58de22
branch: testing-isolation-and-authorization
repository: 10xdevs-exercise/m1l1 (flashgen)
topic: "Refresh of context/foundation/test-plan.md — rollout order (Risk #2 gate vs Phase 2), hot-spot evidence, stack freshness"
tags: [research, test-plan, refresh, rollout-order, risk-2, migration-privilege-parity, ci, hot-spots]
status: partial
last_updated: 2026-12-02
last_updated_by: Claude (Sonnet 5.5)
---

# Research: test-plan refresh 2026-12-02

**Date**: 2026-12-02T16:44:50+01:00
**Git Commit**: b75e245cf460363028ede3653060a3495b58de22 (local, working tree has unrelated uncommitted changes outside `src/`, `supabase/`, `scripts/`)
**Branch**: testing-isolation-and-authorization

## Research Question

Ground the refresh scope in `change.md`: (a) are the Risk #2 evidence and the Phase 4 gate wiring as described, and is moving the quality-gates phase ahead of Phase 2 justified; (b) what are the current hot-spot numbers; (c) is the stack row still fresh and what is the test-base profile. §1/§2 are not rewritten here.

## Summary

- **Hot-spot total confirmed, per-directory figures in the brief are not commits.** For `src/`, `supabase/migrations/`, `scripts/` with `--since="30 days ago" --no-merges`, `git log` returns **30 commits** (ref. HEAD b75e245). The directory figures `scripts/ 19` and `src/components/ 17` match the number of *file-path touches* (changed files summed over commits), not commits; counted as commits they are **scripts 16** and **src/components 13**. `src/pages/api/flashcards/` 6, `src/lib/services/` 6 and `supabase/migrations/` 5 are identical under both methods. The unit is mixed in the current §2 as well: it labels `src/components/` "17 commits/30d" and `src/components/auth/` "6 commits/30d"; the commit count for `src/components/auth/` is **1** (6 is the file-touch count). This affects the likelihood justification of Risk #5 and Risk #7 and is a candidate for an explicit user disposition (see Open Questions).
- **Phase 4 gate is not wired, and nothing in CI can reach the hosted project.** `.github/workflows/ci.yml` has two jobs (`ci`: lint, `astro check`, `test:scheduler`, build; `smoke`: local Supabase, build, `smoke`, `test:integration`). No step reads migrations for grants, calls `supabase db query --linked`, or uses an access token; the only secrets referenced are `SUPABASE_URL`/`SUPABASE_KEY` for the build step (ci.yml `ci` job, `npm run build` env). This matches §5 "migration privilege parity … required after §3 Phase 4".
- **Risk #2 has a real, already-occurred failure and only a partial local mitigation.** `lessons.md` records the incident (hosted Supabase did not auto-grant; 42501 on save/list) and the rule "every migration that creates a table must explicitly GRANT". The repo contains exactly **one** `create table` migration (`20261123120000_create_flashcards.sql`); the grant lives in a **separate follow-up migration** (`20261123180000_grant_flashcards_privileges.sql:9`, `authenticated` only). Later migrations only ALTER the table and state "no new GRANT" (`…add_flashcards_due_at.sql:6-7`, `…add_flashcards_review_state.sql:9-10`). So the lesson's literal rule (grant in the same migration as the create) is not what the repo history shows; a gate must accept grant-in-later-migration or enforce the lesson strictly (decision for planning).
- **Existing tests knowingly pin local behavior that differs from hosted.** `rls-isolation.test.ts:169-170` documents that locally anon SELECT/UPDATE/DELETE return empty/200 and INSERT fails 42501, while on hosted "every anon operation returns 42501"; the test is pinned strictly to the local outcome. §6.6 of the plan says the same. Local green therefore cannot detect Risk #2 by construction.
- **Order question (inspected evidence only):** Phase 2 (Risk #3) already has an existing baseline — `scripts/test-scheduler.mjs` runs 13 table cases plus 3 `dueAt` checks (`test-scheduler.mjs:19-35, 44-55`) and is wired in CI (`ci.yml`, `ci` job). Phase 4 (Risk #2) has no test of any kind. Both risks are rated High/High in §2. Evidence therefore supports "Phase 4 has zero protection, Phase 2 has partial protection" as the reason to evaluate reordering; it does not by itself decide the order (cost of the gate is unresolved, see Open Questions).
- **Stack row fresh; test base is sparse.** `package.json` pins `"vitest": "^5.1.2"` (devDependencies); §4/§8 date the check 2026-11-30 (2 days old). `tests/integration/` has **3** test files (`api-authorization`, `rls-isolation`, `route-protection`) plus `global-setup.ts` and 3 helpers; non-Vitest checks are `scripts/smoke.mjs`, `scripts/test-scheduler.mjs`, `scripts/check-ui-literals.mjs`.

## Detailed Findings

### Hot-spot evidence

- Command: `git log --since="30 days ago" --oneline --no-merges -- src supabase/migrations scripts | wc -l` → 30 (§1 states 29 commits on 2026-11-30; delta +1 within window drift; not investigated further).
- Per-directory commit counts (same flags): `scripts` 16, `src/components` 13, `src/pages/api/flashcards` 6, `src/lib/services` 6, `supabase/migrations` 5, `src/components/auth` 1.
- Per-directory file-touch counts (`git log --name-only`, directory = path minus filename): `scripts` 19, `src/components` 17, `src/components/hooks` 7, `src` 7, `src/pages/api/flashcards` 6, `src/lib/services` 6, `src/components/ui` 6, `src/components/auth` 6, `supabase/migrations` 5, `src/pages/dashboard` 5, `src/pages` 5, `src/lib` 4. The brief's "top dirs" list equals the head of this file-touch list.
- Consequence: any statement of "N commits/30d" with N from this list for `scripts/`, `src/components/`, `src/components/auth/` is wrong as a commit count. Directories supporting Risks #1–#4 (`supabase/migrations/` 5, `src/pages/api/flashcards/` 6, `src/lib/services/` 6) are unaffected.
- `supabase/migrations/` commits in window (5): `97b3056`, `bb0e069`, `b042dfe`, `61f4873`, `bfca36c`. Two of the five are the create + grant pair behind the Risk #2 incident.

### Risk #2 and the Phase 4 gate

- Incident and rule: `context/foundation/lessons.md` (single entry) — hosted Supabase does not auto-grant Data API privileges on new `public` tables; verification suggested via `supabase db query --linked` on `information_schema.role_table_grants`.
- Migration inventory (5 files, 1 `create table`): `grep -n "create table" supabase/migrations/*.sql` → only `20261123120000_create_flashcards.sql:8`. Grants found: only `20261123180000_grant_flashcards_privileges.sql:9`.
- Deploy history: `context/deployment/deploy-plan.md:46` records migrations applied to prod 2026-11-23 with `db push --linked` and `migration list` confirming local = remote. This shows a linked hosted project exists for manual use; no automation of it is present in `.github/workflows/`.
- CI facts (`ci.yml`): no job runs against the hosted project; `smoke` job uses `supabase start` (local) and writes local URL/anon key to `.env`/`.dev.vars`. A gate needing hosted access would need new secrets (not present today); a static gate over `supabase/migrations/*.sql` needs none. Whether a static gate gives enough signal versus catalog check is **not** established here (hypothesis only).
- Signals count: `change.md` lists four independent signals for Risk #2 (interview Q1, Q3, Q4, `lessons.md`). Only `lessons.md` and the migration/incident history are verifiable on disk. §2 currently cites **interview Q2** (not Q1/Q3/Q4) as the interview source for Risk #2. The 2026-12-02 interview transcript is not in the repository (grep for "interview" in `context/` finds only `test-plan.md` and this change's `change.md`).

### Phase 2 baseline (Risk #3), for the ordering comparison

- `scripts/test-scheduler.mjs`: 13 table cases covering first/second/third good, easy, hard, again, ease floor 1.30, ease ceiling 10.00, interval cap 36500, exact-multiple, two float-drift cases, repetitions clamp; plus 3 `dueAt = now + interval` checks. Imports `src/lib/services/review-scheduler.ts` directly.
- Oracle concern (§2 Risk #3 "Must challenge"): expected values are literals, not computed by the production formula (`test-scheduler.mjs:19-35`), which is favorable; whether they derive from an independent SM-2 source is **not established** here (the script header and `review-scheduler.ts:1,14,21` mention SM-2 and canonical q<3 behavior but cite no external source). Skipped days (S-08 unknown in §2) have no case in the file.
- Scheduler tests are not in Vitest; §4 and §5 already state Phase 2 may join the runner or stay in `test:scheduler`.

### Stack and test-base profile

- Vitest `^5.1.2` in `package.json`; `test:integration` script is `vitest run`. Last stack check 2026-11-30 (§4, §8) — within the 3-month refresh rule in §8; not re-verified against a registry in this research.
- Integration suite: 3 test files, helpers `env.ts`, `http.ts`, `accounts.ts`; `global-setup.ts`. Only `tests/integration/` is collected (per §4). Consistent with "sparse" in the brief.

## Code References

- `.github/workflows/ci.yml` — `ci` job (lint, astro check, `test:scheduler`, build) and `smoke` job (local Supabase, build, `smoke`, `test:integration`); no hosted-project step.
- `supabase/migrations/20261123120000_create_flashcards.sql:8` — only `create table`.
- `supabase/migrations/20261123180000_grant_flashcards_privileges.sql:9` — only GRANT (to `authenticated`).
- `supabase/migrations/20261129120000_add_flashcards_due_at.sql:6-7`, `…add_flashcards_review_state.sql:9-10` — "no new GRANT" statements.
- `tests/integration/rls-isolation.test.ts:169-170,196-203` — anon behavior pinned to local; hosted differs.
- `scripts/test-scheduler.mjs:19-55` — current scheduler cases.
- `context/foundation/lessons.md` — Data API grant rule.
- `context/deployment/deploy-plan.md:46` — manual `db push --linked` on prod.
- `context/foundation/test-plan.md` §2 (rows 2, 5, 7), §3, §5 (row "migration privilege parity"), §8.

## Architecture Insights

- The plan's own §3 Phase 1 notes already deferred hosted/local divergence to Phase 4 (`test-plan.md` §6.6); the divergence is therefore a known, documented gap, not a surprise.
- Phase 4 combines two jobs: a Risk #2 parity gate and "wire Phase 1–3 tests into CI". The second job is already done for Phase 1 (integration tests run in the `smoke` job) and for the scheduler script. Splitting the parity gate out of the umbrella phase is a possible planning shape; this research does not decide it.

## Historical Context (from prior changes)

- `context/archive/2026-11-30-testing-isolation-and-authorization/` — Phase 1 change (plan, research, tests); source of the local-only guard and pinned anon outcomes. Not re-read in full for this refresh.
- `context/archive/2026-11-29-rate-and-reschedule-cards/` and `…-review-due-cards/` — origin of `due_at`/review-state migrations and scheduler (per the migration comments above).
- Historical claim check: "Phase 4 required after §3 Phase 4" (§5) — **supported** by ci.yml; "hot-spot 29 commits" (§1) — **partial**, now 30 in the same window and flags.

## Related Research

- `context/archive/2026-11-30-testing-isolation-and-authorization/research.md` (if present; not inspected for this refresh).

## Open Questions

1. **Unit correction (needs user disposition):** current §2 Source cells use "N commits/30d" with file-touch numbers for `src/components/` (17; commits 13) and `src/components/auth/` (6; commits 1). Change to commit counts, to "file touches", or leave? Touches §2, so not edited here.
2. **Risk #2 interview attribution:** §2 cites interview Q2; the brief cites Q1, Q3, Q4. The 2026-12-02 transcript is not on disk. Which question numbers should the refreshed Source cell cite?
3. **Gate form:** static check of `supabase/migrations/*.sql` (no secrets; must decide whether grant-in-later-migration is allowed) versus catalog query on the hosted project (needs access token and secret handling, and production access is human-approved per project rules). Cost × signal comparison belongs to `/10x-plan`.
4. **Ordering:** whether to move a parity-only gate ahead of Phase 2 while keeping "wire tests into CI" in the last phase, or to move all of Phase 4. Evidence above: Phase 4 has no existing protection; Phase 2 has a wired baseline of 16 checks.
5. **Not verified:** whether the scheduler expected values trace to an independent SM-2 source; contents of the Phase 1 archive beyond file names; current hosted grants (no hosted queries were run).
