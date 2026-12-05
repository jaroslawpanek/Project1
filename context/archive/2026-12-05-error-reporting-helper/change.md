---
change_id: error-reporting-helper
title: Shared error-reporting helper for server boundaries
status: archived
created: 2026-12-05
updated: 2026-12-05
archived_at: 2026-12-05T19:48:57Z
---

## Notes

Fix #1 from context/audits/observability/2026-12-05_generate-auth-save-review.md: add a shared error-reporting helper (src/lib/report-error.ts) and use it at server boundaries to record the cause of handled failures (findings C1-C5, A1, A2, P1). Constraints: log only codes/ids/counts, never flashcard text, source text or emails; do not log expected 404/409 as errors.
