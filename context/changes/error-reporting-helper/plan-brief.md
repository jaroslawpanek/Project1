# Shared error-reporting helper — Plan Brief

> Full plan: `context/changes/error-reporting-helper/plan.md`
> Research: `context/audits/observability/2026-12-05_generate-auth-save-review.md` (audit used as research input)

## What & Why

Add one small helper that writes the cause of a handled server failure as a single JSON line to the logs, and use it where the app now returns a generic error and throws the cause away. Today a failed flashcard save, delete, rating or generation is invisible to whoever runs the app; this is fix #1 of the observability audit.

## Starting Point

The whole of `src/` has one `console.error` (in the flashcard generator). Save, delete and rate routes return a generic 500 and discard the Supabase error; the two dashboard pages show an error banner with status 200 and log nothing.

## Desired End State

Every handled failure in the covered routes and pages leaves one JSON log line with event, route, user id, request id and a safe cause (code, status, redacted message). Flashcard text, source text and e-mails never appear. Expected 404/409 responses log nothing. Client-visible responses are unchanged.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Log format | One JSON line via `console.error` | Workers Logs indexes JSON fields, so entries are filterable by route/code/user. | Plan |
| SSR query failures | Log and keep the 200 banner | No behaviour change, no risk to existing UI and e2e tests. | Plan |
| Testing | Pure unit-test script for the helper | Fast, needs no live stack, and directly proves the no-text/no-email rule. | Plan |
| What is copied from an error | Only `name`, `code`, `status`, capped and redacted `message` | Supabase `details` can embed the failing row, i.e. flashcard text. | Research |
| Expected outcomes | 404/409/400 are not logged | They are normal and would drown real errors. | Research |
| Out of scope | Middleware, auth routes, client catches, generator detail | Those are audit fixes #2–#5. | Research |

## Scope

**In scope:** `src/lib/report-error.ts` and its unit test; wiring in `generate.ts`, `flashcards/index.ts`, `flashcards/rate.ts`, `review.astro`, `flashcards.astro`.

**Out of scope:** error-tracker SDK or tool choice, middleware/auth logging, client-side handling, `GenerationError` enrichment, any change to response status or body, integration tests that capture logs.

## Architecture / Approach

A pure `reportError(event, cause, context)` builds a record from an allow-list and writes one `console.error(JSON.stringify(...))`; it never throws. `routeContext()` derives route, user id and `cf-ray` request id from the Astro context. Call sites add one line each in their existing error branches.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Helper and unit test | `report-error.ts`, `scripts/test-report-error.mjs`, npm script | Leaking row data through an overlooked error field |
| 2. API routes | Logging in generate, save/delete, rate | Accidentally logging expected 404/409 or changing a response |
| 3. SSR pages and gates | Logging in the two dashboard pages, full lint/build/UI check | Logging the synthetic not-configured placeholder as a failure |

**Prerequisites:** none beyond the current repo; local Supabase stack only for the optional integration rerun.
**Estimated effort:** ~1–2 sessions across 3 small phases.

## Open Risks & Assumptions

- Assumes Workers Logs collection is enabled on production (set in the dashboard, not in the repo).
- Logs are searchable but still do not raise alerts; alerting needs a tracker or alert rules, out of scope here.
- The user id is logged (an id, not an e-mail); assumed acceptable under the privacy constraint.

## Success Criteria (Summary)

- A forced generate, save or rating failure produces one structured log line with route, user id and error code, and no user text.
- Normal and expected-error traffic (404/409) produces no error lines.
- Lint, build, UI check and the helper unit tests pass, and API responses are unchanged.
