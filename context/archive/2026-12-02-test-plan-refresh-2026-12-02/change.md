---
change_id: test-plan-refresh-2026-12-02
title: Refresh test plan rollout order and hot-spot evidence
status: archived
created: 2026-12-02
updated: 2026-12-02
archived_at: 2026-12-02T16:05:31Z
---

## Notes

Open a refresh change for context/foundation/test-plan.md (guide last updated 2026-11-30). Phase 1 of §3 is complete; Phases 2-4 not started.
Refresh scope: confirm risk map and §7 negative space unchanged (interview 2026-12-02 re-confirmed P1-P5). Reassess rollout order: Risk #2 (migration/RLS permission denied on hosted Supabase) now has four independent signals (interview Q1, Q3, Q4 and lessons.md) and its gate "migration privilege parity" is wired only "required after §3 Phase 4". Evaluate moving the quality-gates phase ahead of Phase 2 (review scheduling rule, Risk #3). Update hot-spot evidence (30 commits/30d in src/, supabase/migrations/, scripts/; top dirs scripts/ 19, src/components/ 17, src/pages/api/flashcards/ 6, src/lib/services/ 6, supabase/migrations/ 5). Stack: Vitest 5.1.2 checked 2026-11-30 (fresh); test base profile sparse (3 integration files). Do not rewrite §1/§2 without explicit user disposition.
After creating the folder, follow the downstream continuation rule.
