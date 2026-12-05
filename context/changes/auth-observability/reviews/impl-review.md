<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Auth and middleware failure reporting

- **Plan**: context/changes/auth-observability/plan.md
- **Scope**: Full plan (3 of 3 phases)
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-05
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

Notes: all five planned items are MATCH. Harmless extras (not raised as findings): `context.locals.user = null` set before the `try` in `src/middleware.ts:8` (behavior-neutral), `import * as helper` plus `run()`/`need()` in `scripts/test-report-error.mjs` so a missing export fails one check instead of crashing the script, and the second verify audit report required by step 3.9. Automated criteria re-run on the final tree: unit tests 51 PASS, lint clean, `astro check` 0 errors, build OK, integration 64 tests PASS. Manual rows 1.4, 2.5-2.8 and 3.5-3.9 are ticked with evidence in the conversation and in `context/audits/observability/2026-12-05_verify-generate-auth-save-review-2.md` (2.8 was confirmed by the user, not observed by the reviewer). Lesson in `context/foundation/lessons.md` (GRANT privileges) does not apply to this change.

## Findings

### F1 — A wrong or rotated SUPABASE_KEY may be silent

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/lib/report-error.ts:86-95 (`isAuthIncident`), test "isAuthIncident: 403 is expected" in scripts/test-report-error.mjs
- **Detail**: `isAuthIncident` reports only status 0, 429 and 5xx. auth-js turns any non-5xx HTTP answer into `AuthApiError(message, status, code)` (node_modules/@supabase/auth-js/dist/main/lib/fetch.js `handleError`). A hosted gateway that rejects a bad apikey most likely answers 401/403 with no GoTrue `error_code`, so such an error would be classified as expected and nothing is logged, while every sign-in and `getUser` fails. `supabase.not_configured` only covers a missing key, not a wrong one. NOT reproduced: a local probe showed the local gateway does not reject a wrong key at all (sign-in returned `400 invalid_credentials`, `getUser` with a bad JWT returned `403 bad_jwt`), so the hosted response shape is unverified.
- **Fix A ⭐ Recommended**: Also treat a 401/403 with no `code` (or code `invalid_api_key`/`no_api_key`) as an incident, and add two unit cases (401 without code → incident, 403 `bad_jwt` → expected)
  - Strength: Real user outcomes carry a GoTrue code (`invalid_credentials`, `user_already_exists`, `bad_jwt`), so a code-less 401/403 is a reliable infrastructure signal; a few lines in one function.
  - Tradeoff: Refines the status-only rule you approved in planning; if the hosted gateway does send a code for bad keys it adds nothing.
  - Confidence: MED — the classification logic is sound against errors.js, but the hosted response was not observed.
  - Blind spot: Actual body and status of a hosted Supabase gateway for an invalid apikey.
- **Fix B**: Leave the rule as is and record the gap in the plan's open risks
  - Strength: Keeps the approved rule and the code unchanged.
  - Tradeoff: A bad key after a secret rotation stays invisible, which is the failure class this change targets.
  - Confidence: MED — depends on how the hosted gateway answers.
  - Blind spot: Same as above.
- **Decision**: FIXED via Fix A (code-less 401/403 and invalid_api_key/no_api_key are incidents; test 403 case replaced by 4 cases; break-check red on 3 cases)

### F2 — auth.get_user_failed is not rate-limited

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/middleware.ts:19-25
- **Detail**: During an auth outage the middleware writes one line per request, including bot and asset-like routes. The Workers Logs free-plan budget (200k events/day, `context/foundation/infrastructure.md:88`) can be exhausted within hours, and it would also bury other errors. `supabase.not_configured` already uses once-per-isolate reporting. Accepting per-request lines is a valid choice if full visibility matters more than budget.
- **Fix**: Report `auth.get_user_failed` at most once per time window per isolate (for example 60 s), keeping the first line per window.
  - Strength: Keeps the signal and the first occurrence of each incident while capping volume; the timestamp lives next to the existing once-only state.
  - Tradeoff: Needs a small piece of time-based module state and a unit case; per-request counts are lost.
  - Confidence: MED — a sound pattern, but the real log volume was not measured.
  - Blind spot: Actual request rate in production during an outage.
- **Decision**: FIXED via Fix now (reportAuthErrorThrottled, 60 s window per event per isolate, injectable clock; middleware uses it for auth.get_user_failed; 6 new unit cases written red first; break-check red on the window case)

### F3 — Logged route contains up to 200 user-chosen characters

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/middleware.ts:21, 32
- **Detail**: The route label is `METHOD + url.pathname`. It is capped at 200 characters, e-mail-redacted and JSON-escaped (no log injection, query string not logged), but an arbitrary string or an opaque token placed in the path could still reach the logs.
- **Fix**: Log a fixed label such as `middleware` plus the method instead of the raw pathname, or cap the pathname to a lower length.
- **Decision**: FIXED via Fix now (middleware reports use the fixed route label `middleware <METHOD>` instead of the raw pathname; lint, astro check, build, unit and integration green)

### F4 — Tests cover the helpers, not the wiring; one case passes trivially

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/test-report-error.mjs ("reportErrorOnce: circular cause does not throw")
- **Detail**: Nothing asserts that `signin`/`signup`/middleware actually call the reporter or that the middleware rethrows; this was accepted in the plan (Node-only unit script, wiring checked manually). The circular-cause case passes trivially because `describeCause` reads only `name`, `code`, `status` and `message` and never walks nested properties.
- **Fix**: Replace the circular case with one that has a circular value inside a read field, or drop it; keep wiring covered by the manual probes.
- **Decision**: FIXED via Fix now (circular case now puts circular values in the read fields message/code and asserts one valid line; break-check red when the string guard on message is removed)
