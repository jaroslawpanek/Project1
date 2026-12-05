# Auth and middleware failure reporting Implementation Plan

## Overview

Close the still-open authentication findings of the observability audit (B1, B2, B3, B4 and the middleware half of P2) by reusing `src/lib/report-error.ts` from the `error-reporting-helper` change. After this plan a Supabase Auth outage, a thrown exception in the middleware lookup and a deployment with missing Supabase secrets each leave one structured log line, while expected user mistakes (wrong password, anonymous visitors) stay silent. Client-visible behavior does not change, except that a malformed sign-in/sign-up body returns 400 instead of a context-free 500.

## Current State Analysis

- `src/middleware.ts:10-13` destructures only `data.user` from `supabase.auth.getUser()`. The call returns `{ error }` instead of throwing (re-confirmed in `node_modules/@supabase/auth-js/dist/main/GoTrueClient.js`, `_getUser`), so an auth backend outage silently becomes `locals.user = null` and looks like a mass sign-out. There is no `try/catch` around `createClient`/`getUser` (`middleware.ts:6-25`).
- `src/lib/supabase.ts:6-8` returns `null` without any signal when `SUPABASE_URL`/`SUPABASE_KEY` is missing. Seven call sites handle that `null` silently: `middleware.ts:14-16`, `signin.ts:10-12`, `signup.ts:10-12`, `flashcards/index.ts:43-45, 80-82`, `flashcards/rate.ts:55-57`.
- `src/pages/api/auth/signin.ts:13-17` and `signup.ts:13-17` redirect with `?error=<message>` for every Supabase Auth error, so wrong password and a backend outage are indistinguishable and neither is logged. `request.formData()` on line 5 of both is unguarded and a malformed body gives a default 500.
- `src/lib/report-error.ts` already provides `reportError(event, cause, context)` (allow-listed fields, never throws, `report-error.ts:62-82`) and `routeContext(source, route)` (`report-error.ts:86-96`). It has no notion of "expected" auth errors and no once-only reporting.
- `scripts/test-report-error.mjs` is a dependency-free Node check that imports the helper directly via type stripping; the helper therefore must keep zero runtime imports and use erasable TypeScript only.
- Supabase Auth errors expose `name`, `status` and `code` (`auth-js/dist/main/lib/errors.js`): `AuthApiError` carries the HTTP status, `AuthSessionMissingError` is the normal anonymous result, `AuthRetryableFetchError` has status 0 or 5xx for network failures.

## Desired End State

- An auth backend failure (status missing/0, 5xx or 429) in the middleware, `signin` or `signup` writes one JSON line with event, route, user id (null when anonymous), `cf-ray` request id and the safe cause (name, code, status, redacted message). Other 4xx auth errors (`invalid_credentials`, `weak_password`, `user_already_exists`) and `AuthSessionMissingError` write nothing.
- An exception thrown while resolving the user in the middleware is reported and rethrown, so Astro still answers 500 as today.
- Missing Supabase secrets write one `supabase.not_configured` line per Worker instance, not one per request.
- A malformed sign-in/sign-up body returns 400 and writes no error line.
- Every response, redirect and status for valid traffic is unchanged, and `npm run test:report-error`, `npm run lint` and `npm run build` pass. Verification: the unit script plus the manual probes in each phase, then `/10x-observability-audit --verify` against the 2026-12-05 report.

### Key Discoveries:

- `getUser()` returns auth errors instead of throwing, so `try/catch` alone cannot fix B2; the returned `error` must be read (`middleware.ts:10-12`).
- Middleware and `supabase.ts` import `astro:*` modules and cannot be loaded in Node, so all decision logic goes into `report-error.ts`, which can (`scripts/test-report-error.mjs:1-5`).
- `createClient()` runs on every request via the middleware, so unconditional logging of the missing-secrets case would burn the 200k events/day free-plan budget (`infrastructure.md:88`).
- The previous change established the constraint to follow: only ids, counts and allow-listed error fields are logged, expected outcomes never are (`plan-brief` of `error-reporting-helper`).

## What We're NOT Doing

- Client-side handling: the bare `catch {}` blocks in hooks (C7), `read-error.ts` (C8) and global `onerror`/`unhandledrejection` handlers, which are the other half of P2. They belong to the client fix chain and need a reporting destination first.
- `GenerationError` enrichment (A3), the 200 status on SSR error banners (C5) and `signout.ts` (its swallowed `signOut()` error is not an audit finding).
- Choosing or integrating an external error tracker (`/10x-infra-research`), alert rules, or any change to response bodies, statuses or redirects beyond the 400 for a malformed body.
- Wrapping `next()` in the middleware: errors thrown by pages and routes keep their current handling.
- Throwing when secrets are missing, or returning 503 on an auth outage.

## Implementation Approach

Test first, then wire. Phase 1 writes failing unit cases for three new pure functions and implements them in `report-error.ts`. Phase 2 uses them in the middleware and in `createClient()`. Phase 3 uses them in the two auth routes, adds the 400 for a malformed body, and runs the final gates and the audit verification. Each phase leaves the app deployable and every route response identical for valid traffic.

## Critical Implementation Details

- **Timing & lifecycle**: in the middleware the `try/catch` wraps only the user lookup (`createClient` + `getUser`), never `next()`. Wrapping `next()` would also catch and re-report exceptions from every page and route.
- **State sequencing**: the once-per-instance flag is module state inside `report-error.ts`, keyed by event name. It must stay free of runtime imports, and tests must use distinct event names per case because the module is shared inside one test process.
- **Debug & observability**: `routeContext` in the middleware is called before `locals.user` is set, so `userId` is null there. That is accepted; the `cf-ray` id still correlates with later lines of the same request.

## Phase 1: Pure helpers and failing tests first

### Overview

Extend the unit script with auth and once-per-instance cases and watch them fail, then implement the three functions until the whole script passes.

### Changes Required:

#### 1. Failing unit cases

**File**: `scripts/test-report-error.mjs`

**Intent**: Add cases for the three new functions before they exist, so the first run is red (missing exports). Cases follow the file's existing `check`/`capture` style.

**Contract**: Cover at least:
- `isAuthIncident`: `null`/`undefined` → false; `AuthSessionMissingError` (with and without a status) → false; status 400 `invalid_credentials`, 422 `weak_password`, 403 → false; status 500, 502, 503, 429 and status 0 → true; error without a numeric status (plain `Error`, string) → true; a throwing getter does not throw.
- `reportAuthError`: an expected error writes zero lines; an incident writes exactly one valid JSON line with event, route, userId, requestId and `cause.status`/`cause.code`/`cause.name`; an e-mail inside the message is redacted.
- `reportErrorOnce`: three calls with one event write exactly one line; a different event writes its own line; context fields appear in the line; a circular or `undefined` cause does not throw.

#### 2. Pure helpers

**File**: `src/lib/report-error.ts`

**Intent**: Add the classification and once-only reporting next to the existing helper so Node can import and test them, and the app code stays a one-liner at each call site.

**Contract**:
- `isAuthIncident(error: unknown): boolean`. `AuthSessionMissingError` (by `name`) and `null`/`undefined` → false. Numeric `status` → true only for 0, 429 and 500+; other numeric statuses → false. No numeric `status` → true. Property reads go through the existing `read()` guard.
- `reportAuthError(event: string, error: unknown, context?: ReportContext): void` calls `reportError(event, error, context)` only when `isAuthIncident(error)`.
- `reportErrorOnce(event: string, cause?: unknown, context?: ReportContext): void` calls `reportError` the first time an `event` is seen in this module instance and does nothing afterwards.
- No new runtime imports; erasable TypeScript only; none of the functions throws.

### Success Criteria:

#### Automated Verification:

- New cases fail before the implementation exists: `npm run test:report-error` exits non-zero
- Unit tests pass after the implementation: `npm run test:report-error`
- Linting passes: `npm run lint`

#### Manual Verification:

- Reviewing the diff shows the new functions copy no field beyond the existing allow-list

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Middleware and missing secrets (B2, P2, B3)

### Overview

Make the middleware read the `getUser()` error and survive-with-a-report on exceptions, and make `createClient()` announce missing secrets once.

### Changes Required:

#### 1. Middleware lookup

**File**: `src/middleware.ts`

**Intent**: Report real auth failures from `getUser()` and report-then-rethrow exceptions from the user lookup, without changing who is treated as anonymous or what is redirected.

**Contract**:
- Read `error` from `getUser()`; call `reportAuthError("auth.get_user_failed", error, ...)` with `routeContext(context, "<METHOD> <pathname>")`. `locals.user` stays `user ?? null`.
- Wrap only the lookup (`createClient` + `getUser`) in `try/catch`; in `catch` call `reportError("auth.middleware_failed", err, ...)` and `throw err`.
- The protected-route redirect and `return next()` stay outside the `try`, unchanged.

#### 2. Missing secrets signal

**File**: `src/lib/supabase.ts`

**Intent**: Replace the silent `null` with a one-time log so a bad deployment no longer looks like "everyone logged out".

**Contract**: in the `!SUPABASE_URL || !SUPABASE_KEY` branch call `reportErrorOnce("supabase.not_configured")` and still `return null`. Signature of `createClient` and every caller stay unchanged.

### Success Criteria:

#### Automated Verification:

- Unit tests still pass: `npm run test:report-error`
- Linting passes: `npm run lint`
- Type check reports no errors in touched files: `npx astro check`
- Production build succeeds: `npm run build`

#### Manual Verification:

- With the local stack running, `npm run test:integration` still passes (redirects and 401s unchanged)
- In `npm run dev` with `SUPABASE_URL` and `SUPABASE_KEY` unset, several requests to `/` and `/dashboard` print exactly one `supabase.not_configured` line and `/dashboard` still redirects to sign-in
- An anonymous request to `/dashboard` (no cookies) prints no `auth.get_user_failed` line
- After signing in locally and then stopping the local Supabase stack, reloading `/dashboard` prints one `auth.get_user_failed` line with route and cause status 0, no e-mail, and still redirects to sign-in

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 3: Auth routes and final gates (B1, B4)

### Overview

Report auth incidents from `signin` and `signup`, return 400 for a malformed body, then run the final gates and verify against the audit.

### Changes Required:

#### 1. Sign-in and sign-up routes

**Files**: `src/pages/api/auth/signin.ts`, `src/pages/api/auth/signup.ts`

**Intent**: Distinguish an auth incident from an ordinary refusal in the logs while keeping the redirect UX identical, and stop a malformed body from producing a context-free 500.

**Contract**:
- Wrap `request.formData()` in `try/catch`; on failure return `new Response(<short Polish message>, { status: 400 })` and write no error line.
- In the existing `if (error)` branch call `reportAuthError("auth.signin_failed" | "auth.signup_failed", error, routeContext(context, "POST /api/auth/signin" | "POST /api/auth/signup"))` before the unchanged redirect.
- Never pass `email` or `password` to the reporter.

### Success Criteria:

#### Automated Verification:

- Unit tests pass: `npm run test:report-error`
- Linting passes: `npm run lint`
- Type check reports no errors in touched files: `npx astro check`
- Production build succeeds: `npm run build`

#### Manual Verification:

- With the local stack running, `npm run test:integration` still passes
- A sign-in with a wrong password prints no error line and redirects as before
- With the local Supabase stack stopped, a sign-in and a sign-up each print one `auth.signin_failed` / `auth.signup_failed` line with status 0 and no e-mail, and redirect as before
- `POST /api/auth/signin` with `Content-Type: application/json` and a JSON body returns 400 and prints no error line
- `/10x-observability-audit --verify context/audits/observability/2026-12-05_verify-generate-auth-save-review.md` reports B1, B2, B3, B4 and the middleware half of P2 as fixed

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Testing Strategy

### Unit Tests:

- `scripts/test-report-error.mjs`: classification table for `isAuthIncident`, silent vs reported paths of `reportAuthError`, once-only behavior of `reportErrorOnce`, redaction and never-throws guarantees.
- Written first and run red before any implementation (Phase 1).

### Integration Tests:

- No new tests: the suite talks HTTP to a live stack and cannot capture logs. The existing `npm run test:integration` is rerun to prove responses and redirects did not change.

### Manual Testing Steps:

1. Start `npm run dev` with and without Supabase secrets and watch the console for the one-time `supabase.not_configured` line.
2. Sign in locally, stop the local Supabase stack, reload `/dashboard` and submit the sign-in/sign-up forms; confirm one incident line each.
3. Submit a wrong password and an anonymous `/dashboard` request; confirm silence.
4. Post a non-form body to `/api/auth/signin`; confirm 400 and silence.

## Performance Considerations

`reportErrorOnce` does a `Set` lookup per call on the missing-secrets path only. The incident path adds one status comparison per auth result and writes a line only on real failures, so normal traffic produces no extra log volume.

## Migration Notes

None. No schema, configuration or secret changes; the change is code-only and deploys with the normal `npx wrangler deploy`, which stays a human-approved step.

## References

- Audit (research input): `context/audits/observability/2026-12-05_verify-generate-auth-save-review.md`
- Helper this builds on: `src/lib/report-error.ts:62-96`, change `context/changes/error-reporting-helper/`
- Call sites: `src/middleware.ts:6-25`, `src/lib/supabase.ts:5-9`, `src/pages/api/auth/signin.ts:4-19`, `src/pages/api/auth/signup.ts:4-19`
- Supabase Auth error shape: `node_modules/@supabase/auth-js/dist/main/lib/errors.js`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Pure helpers and failing tests first

#### Automated

- [x] 1.1 New cases fail before the implementation exists: `npm run test:report-error` exits non-zero — 150ebb2
- [x] 1.2 Unit tests pass after the implementation: `npm run test:report-error` — 150ebb2
- [x] 1.3 Linting passes: `npm run lint` — 150ebb2

#### Manual

- [x] 1.4 Reviewing the diff shows the new functions copy no field beyond the existing allow-list — 150ebb2

### Phase 2: Middleware and missing secrets (B2, P2, B3)

#### Automated

- [x] 2.1 Unit tests still pass: `npm run test:report-error` — 9098334
- [x] 2.2 Linting passes: `npm run lint` — 9098334
- [x] 2.3 Type check reports no errors in touched files: `npx astro check` — 9098334
- [x] 2.4 Production build succeeds: `npm run build` — 9098334

#### Manual

- [x] 2.5 With the local stack running, `npm run test:integration` still passes (redirects and 401s unchanged) — 9098334
- [x] 2.6 In `npm run dev` with `SUPABASE_URL` and `SUPABASE_KEY` unset, several requests to `/` and `/dashboard` print exactly one `supabase.not_configured` line and `/dashboard` still redirects to sign-in — 9098334
- [x] 2.7 An anonymous request to `/dashboard` (no cookies) prints no `auth.get_user_failed` line — 9098334
- [x] 2.8 After signing in locally and then stopping the local Supabase stack, reloading `/dashboard` prints one `auth.get_user_failed` line with route and cause status 0, no e-mail, and still redirects to sign-in — 9098334

### Phase 3: Auth routes and final gates (B1, B4)

#### Automated

- [x] 3.1 Unit tests pass: `npm run test:report-error` — 107a39d
- [x] 3.2 Linting passes: `npm run lint` — 107a39d
- [x] 3.3 Type check reports no errors in touched files: `npx astro check` — 107a39d
- [x] 3.4 Production build succeeds: `npm run build` — 107a39d

#### Manual

- [x] 3.5 With the local stack running, `npm run test:integration` still passes — 107a39d
- [x] 3.6 A sign-in with a wrong password prints no error line and redirects as before — 107a39d
- [x] 3.7 With the local Supabase stack stopped, a sign-in and a sign-up each print one `auth.signin_failed` / `auth.signup_failed` line with status 0 and no e-mail, and redirect as before — 107a39d
- [x] 3.8 `POST /api/auth/signin` with `Content-Type: application/json` and a JSON body returns 400 and prints no error line — 107a39d
- [x] 3.9 `/10x-observability-audit --verify context/audits/observability/2026-12-05_verify-generate-auth-save-review.md` reports B1, B2, B3, B4 and the middleware half of P2 as fixed — 107a39d
