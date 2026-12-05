# Shared error-reporting helper Implementation Plan

## Overview

Add one dependency-free helper, `src/lib/report-error.ts`, that writes a single structured JSON line to `console.error` (visible in Workers Logs / `wrangler tail`) describing the cause of a handled failure. Wire it into the server boundaries that today return a generic response and discard the cause: the generate, save/delete and rate API routes and the two SSR dashboard pages. Responses to clients do not change. This is fix #1 of `context/audits/observability/2026-12-05_generate-auth-save-review.md` (closes C1–C5, A1, A2, A4, P1).

## Current State Analysis

- The whole of `src/` has one `console.error` (`src/lib/services/flashcard-generator.ts:129`). It logs a per-attempt line with no user, route or request id.
- The pattern `if (error) return json({ error: "<generic>" }, 500)` discards the Supabase error object in `src/pages/api/flashcards/index.ts:48-50, 82-84` and `src/pages/api/flashcards/rate.ts:63-65, 71-73, 104-106`.
- `src/pages/api/flashcards/generate.ts:24-26` returns 500 for a missing `LLM_API_KEY` with no log; `:36-40` maps `GenerationError` to a generic message without logging the final outcome and rethrows anything else.
- `src/pages/dashboard/review.astro:15-47` and `src/pages/dashboard/flashcards.astro:9-12` render a banner when a query fails, with status 200 and no log.
- Expected outcomes (404 not found, 409 not due / already rated) are not logged today and must stay unlogged.
- `src/env.d.ts` already types `locals.user`; the user id is available in every API route after the 401 guard.

## Desired End State

Every handled server-side failure in the covered routes and pages produces exactly one JSON log line with `event`, `route`, `userId`, `requestId` (from `cf-ray` when present), and the cause reduced to a safe allow-list (`name`, `code`, `status`, a redacted and truncated `message`). No flashcard text, source text or e-mail ever reaches the log. Expected 404/409 responses log nothing. Client-visible responses (status codes, JSON bodies, banners) are byte-for-byte unchanged. Verified by `npm run test:report-error`, `npm run lint`, `npm run build` and a manual forced-failure check in the dev log.

### Key Discoveries:

- A PostgREST error carries `details` and `hint`; for a CHECK or unique violation `details` embeds the failing row (e.g. `Failing row contains (…front…, …back…)`), so those fields must never be logged. Only `code`, `status`, `name` and a sanitised `message` are safe.
- `src/lib/services/review-scheduler.ts:1-2` shows the repo convention for unit-testable modules: no runtime imports, erasable TypeScript only, so `scripts/test-scheduler.mjs` can import the `.ts` file under Node type stripping. The helper follows the same rule and is tested the same way.
- Route-level 404/409 branches are `rate.ts:66-68, 77-79, 107-108` and `index.ts:86-88`; they stay as they are.
- `getUser()` returns `{ error }` for anonymous users too (`AuthSessionMissingError`); middleware/auth logging is a separate fix (#2) and is deliberately not part of this plan.

## What We're NOT Doing

- No error-tracker SDK and no tracker choice (that is `/10x-infra-research`).
- No changes to middleware, `signin`/`signup` routes or `createClient()` (audit fix #2 and #3: B1–B3).
- No client-side `catch` changes or global handlers (audit fix #4: C7, C8).
- No enrichment of `GenerationError` with `cause`, `finishReason` or zod issues (audit fix #5: A3). The existing per-attempt `console.error` in the generator stays as is.
- No change to any response status or body, including making SSR pages return 500.
- No logging of 404/409 or of validation failures (400).
- No integration test that captures Worker logs.

## Implementation Approach

A pure function builds the log record from an allow-list and writes it with one `console.error(JSON.stringify(record))`. It never throws: serialisation failures degrade to a minimal record. A small companion `routeContext()` turns an Astro request plus `locals.user` into the shared `{ route, userId, requestId }` so each call site stays one line. Phase 1 delivers and tests the helper in isolation; phase 2 wires the API routes; phase 3 wires the SSR pages and runs the full gates.

## Critical Implementation Details

- **Never log `details`, `hint` or raw `message` unfiltered.** The Supabase error `details` can contain row values (flashcard text). Log `code`, `status`, `name` and a `message` that is length-capped and has e-mail-like substrings replaced, nothing else from the error object.
- **The helper must stay free of runtime imports** (type-only imports are fine) so the Node test script can import it directly.

## Phase 1: Helper and unit test

### Overview

Create the helper and prove the redaction rules before any call site uses it.

### Changes Required:

#### 1. Helper module

**File**: `src/lib/report-error.ts`

**Intent**: Provide the single place that turns a handled failure into one safe JSON log line, so routes stop discarding the cause.

**Contract**: `reportError(event: string, cause: unknown, context?: ReportContext): void` where `ReportContext = { route?: string; userId?: string | null; requestId?: string | null; entityId?: string; count?: number }`. Output is exactly one `console.error(JSON.stringify(record))` with the fields `level: "error"`, `event`, the context fields that are present, and a `cause` object limited to `name`, `code`, `status`, `message`. `message` is capped (about 200 characters) and e-mail-like substrings are replaced. Any other property of `cause` (including `details`, `hint`, `stack` and nested `cause`) is ignored; non-object causes (string, undefined) produce only a capped, redacted `message`. The function never throws. Also export `routeContext(ctx: { request: Request; locals: { user?: { id: string } | null } }, route: string): { route: string; userId: string | null; requestId: string | null }` (`requestId` from the `cf-ray` header). Carry the same `eslint-disable-next-line no-console` justification used in the generator.

#### 2. Unit test script

**File**: `scripts/test-report-error.mjs`

**Intent**: Pin the safety guarantees with fast tests that need no Supabase or network.

**Contract**: Node script in the style of `scripts/test-scheduler.mjs`, importing `src/lib/report-error.ts` directly and capturing `console.error`. Cases: output is a single parseable JSON line; allow-listed fields only (a cause with `details`, `hint`, `stack`, `cause` yields none of them); e-mail redaction in `message`; long `message` is truncated; string/undefined/null causes do not throw; `routeContext` reads `cf-ray` and user id and tolerates a missing user; a cause whose getter throws or a circular object still produces a line.

#### 3. npm script

**File**: `package.json`

**Intent**: Make the test runnable like the existing ones.

**Contract**: add `"test:report-error": "node scripts/test-report-error.mjs"` next to `test:scheduler`.

### Success Criteria:

#### Automated Verification:

- Helper unit tests pass: `npm run test:report-error`
- Linting passes: `npm run lint`

#### Manual Verification:

- Reading `src/lib/report-error.ts` shows no runtime imports and no property of the error object other than `name`, `code`, `status`, `message` being copied

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: API routes

### Overview

Record the cause at every handled failure in the generate, save/delete and rate routes without altering any response.

### Changes Required:

#### 1. Generate route

**File**: `src/pages/api/flashcards/generate.ts`

**Intent**: Make a missing key and the final generation outcome visible with user and request context, and stop non-`GenerationError` exceptions from escaping unlogged (A1, A2, A4).

**Contract**: call `reportError` for the missing `LLM_API_KEY` branch (event such as `generate.not_configured`), in the `GenerationError` branch (event `generate.failed`, cause carries its `status`), and in the final fallthrough, which now logs and returns the same generic JSON error with status 500 instead of rethrowing. The `text` body is never passed to the helper. Existing status codes and messages for the other branches are unchanged.

#### 2. Save and delete routes

**File**: `src/pages/api/flashcards/index.ts`

**Intent**: Record Supabase insert/delete failures (C1, C2).

**Contract**: in the insert error branch (`:48-50`) call `reportError("flashcards.save_failed", error, { ...routeContext(context, "POST /api/flashcards"), count })`; in the delete error branch (`:82-84`) the same with event `flashcards.delete_failed` and `count` of requested ids. No logging in the 404 branch (`:86-88`) or in any 400/401/403 branch.

#### 3. Rate route

**File**: `src/pages/api/flashcards/rate.ts`

**Intent**: Record read/update failures and the schedule-row mismatch (C3, C4).

**Contract**: log in the read error branch (`:63-65`, event `rate.read_failed`), in the schedule-row mismatch branch (`:70-73`, event `rate.row_invalid`, with `entityId` = card id; the zod issue paths may be passed only as the `message`-safe field names, never values) and in the update error branch (`:104-106`, event `rate.update_failed`). Do not log the 404 (`:66-68`), the not-due 409 (`:77-79`) or the already-rated 409 (`:107-108`) branches.

### Success Criteria:

#### Automated Verification:

- Helper unit tests still pass: `npm run test:report-error`
- Linting passes: `npm run lint`
- Production build succeeds: `npm run build`

#### Manual Verification:

- With the local stack running, `npm run test:integration` still passes (responses unchanged)
- In `npm run dev`, a generate request with an invalid `LLM_API_KEY` returns the same 502 body as before and prints one JSON `generate.failed` line containing `userId` and no source text
- Rating a not-due card (409) and a missing card (404) print no error line

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 3: SSR pages and final gates

### Overview

Log query failures on the dashboard pages while keeping the in-page banner and status 200 (C5), then run the whole gate set.

### Changes Required:

#### 1. Review page

**File**: `src/pages/dashboard/review.astro`

**Intent**: Record the due-cards and next-due query errors that today only render a banner.

**Contract**: after the queries, when `dueError` or `nextError` is a real Supabase error call `reportError("review.query_failed", error, routeContext(Astro, "GET /dashboard/review"))`. The synthetic `notConfigured` error (`:13`) is not a failure to report here. Rendering and status are unchanged.

#### 2. Flashcards page

**File**: `src/pages/dashboard/flashcards.astro`

**Intent**: Record the list query error.

**Contract**: when `error` comes from Supabase (not the not-configured placeholder at `:11`) call `reportError("flashcards.list_failed", error, routeContext(Astro, "GET /dashboard/flashcards"))`. Rendering and status unchanged.

### Success Criteria:

#### Automated Verification:

- Helper unit tests pass: `npm run test:report-error`
- Linting passes: `npm run lint`
- UI literal check passes: `npm run check:ui`
- Production build succeeds: `npm run build`

#### Manual Verification:

- With an unreachable Supabase URL in `npm run dev`, `/dashboard/flashcards` and `/dashboard/review` still show the same error banner and each prints one JSON error line with the route
- Normal pages with a healthy stack print no error lines

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Testing Strategy

### Unit Tests:

- `scripts/test-report-error.mjs`: single JSON line, allow-listed fields, `details`/`hint`/`stack`/`cause` never emitted, e-mail redaction, truncation, hostile causes (string, null, circular, throwing getter) do not throw, `routeContext` with and without a user.

### Integration Tests:

- No new tests. The existing `npm run test:integration` suite is rerun manually to prove that responses did not change.

### Manual Testing Steps:

1. Run `npm run dev`, call generate with an invalid `LLM_API_KEY`, and confirm one `generate.failed` JSON line with `userId` and no source text.
2. Rate a missing and a not-due card; confirm no error lines.
3. Point `SUPABASE_URL` at an unreachable host and load both dashboard pages; confirm banner unchanged and one error line per page.

## Performance Considerations

One `console.error` per handled failure; no work on the success path. The helper does no I/O besides the log write.

## Migration Notes

None. No schema, config or dependency changes. Rollback is a plain revert.

## References

- Audit: `context/audits/observability/2026-12-05_generate-auth-save-review.md` (findings A1, A2, A4, C1–C5, P1)
- Unit-test convention: `src/lib/services/review-scheduler.ts:1-2`, `scripts/test-scheduler.mjs`
- Existing log line to stay compatible with: `src/lib/services/flashcard-generator.ts:127-129`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Helper and unit test

#### Automated

- [x] 1.1 Helper unit tests pass: `npm run test:report-error` — 8ae4157
- [x] 1.2 Linting passes: `npm run lint` — 8ae4157

#### Manual

- [x] 1.3 Reading `src/lib/report-error.ts` shows no runtime imports and no property of the error object other than `name`, `code`, `status`, `message` being copied — 8ae4157

### Phase 2: API routes

#### Automated

- [x] 2.1 Helper unit tests still pass: `npm run test:report-error` — c5ed0fc
- [x] 2.2 Linting passes: `npm run lint` — c5ed0fc
- [x] 2.3 Production build succeeds: `npm run build` — c5ed0fc

#### Manual

- [x] 2.4 With the local stack running, `npm run test:integration` still passes (responses unchanged) — c5ed0fc
- [x] 2.5 In `npm run dev`, a generate request with an invalid `LLM_API_KEY` returns the same 502 body as before and prints one JSON `generate.failed` line containing `userId` and no source text — c5ed0fc
- [x] 2.6 Rating a not-due card (409) and a missing card (404) print no error line — c5ed0fc

### Phase 3: SSR pages and final gates

#### Automated

- [x] 3.1 Helper unit tests pass: `npm run test:report-error` — fd3742c
- [x] 3.2 Linting passes: `npm run lint` — fd3742c
- [x] 3.3 UI literal check passes: `npm run check:ui` — fd3742c
- [x] 3.4 Production build succeeds: `npm run build` — fd3742c

#### Manual

- [x] 3.5 With an unreachable Supabase URL in `npm run dev`, `/dashboard/flashcards` and `/dashboard/review` still show the same error banner and each prints one JSON error line with the route — fd3742c
- [x] 3.6 Normal pages with a healthy stack print no error lines — fd3742c
