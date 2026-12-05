# Auth and middleware failure reporting — Plan Brief

> Full plan: `context/changes/auth-observability/plan.md`
> Research: `context/audits/observability/2026-12-05_verify-generate-auth-save-review.md` (audit used as research input)

## What & Why

Make authentication failures visible in the logs. Today a Supabase Auth outage, an exception while resolving the user, or a deployment with missing Supabase secrets all look like "everyone got logged out" to users and leave nothing for whoever runs the app. This closes audit findings B1, B2, B3, B4 and the middleware half of P2 by reusing the helper built in `error-reporting-helper`.

## Starting Point

`src/lib/report-error.ts` already writes one safe JSON line per handled failure, and the flashcard routes use it. The middleware ignores the `error` returned by `getUser()`, `createClient()` silently returns `null` without secrets, and `signin`/`signup` redirect every auth error the same way without logging.

## Desired End State

A real auth incident (network failure, 5xx, rate limit) writes one log line with route, user id, request id and a safe cause; wrong passwords, weak passwords and anonymous visitors write nothing. Missing secrets log once per Worker instance. A malformed sign-in/up body returns 400. Everything valid users see stays exactly as it is.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| What counts as an incident | By HTTP status: report missing/0, 5xx, 429; skip other 4xx and `AuthSessionMissingError` | One rule covers outages and rate limits without a code list to maintain. | Plan |
| Middleware failure behavior | Report, keep behavior; rethrow exceptions so Astro still answers 500 | Adds the missing signal with zero change for users and existing tests. | Plan |
| Missing secrets | Log once per Worker instance, keep returning `null` | Fixes the silent mass sign-out without flooding the free-plan log budget or breaking public pages. | Plan |
| Malformed form body | Plain 400, no error log | It is a client fault; logging it would let bots create noise. | Plan |
| Where the logic lives | Pure functions in `report-error.ts`, thin calls in routes | Middleware and `supabase.ts` import `astro:*` and cannot be tested in Node. | Research |
| Test order | Failing unit cases first, then implementation | Required by the change brief and by the debugging rules. | Plan |
| No e-mails or passwords in logs | Reporter only receives ids, counts and allow-listed error fields | Existing privacy constraint of the helper. | Research |

## Scope

**In scope:** three pure helpers and their unit cases; `middleware.ts`, `supabase.ts`, `signin.ts`, `signup.ts`.

**Out of scope:** client hooks and global handlers (C7, C8, rest of P2), `GenerationError` (A3), SSR status 200 (C5), `signout.ts`, choosing an error tracker, wrapping `next()`, 503 pages, throwing on missing secrets.

## Architecture / Approach

`report-error.ts` gains `isAuthIncident`, `reportAuthError` and `reportErrorOnce`, all dependency-free so `scripts/test-report-error.mjs` can import them. The middleware reads `getUser().error` and wraps only the user lookup in `try/catch` with report-and-rethrow. `createClient()` calls `reportErrorOnce` in its missing-secrets branch. The auth routes call `reportAuthError` in their error branch and guard `formData()`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Pure helpers, tests first | Red unit cases, then `isAuthIncident` / `reportAuthError` / `reportErrorOnce` | Classification rule too loose or too strict |
| 2. Middleware and secrets (B2, P2, B3) | Reported auth lookup failures, one-time `supabase.not_configured` | Wrapping too much and re-reporting page errors; log noise from anonymous users |
| 3. Auth routes and gates (B1, B4) | Incident logging in signin/up, 400 on bad body, final gates and audit verify | Changing a redirect or leaking an e-mail |

**Prerequisites:** none beyond the current repo; the local Supabase stack is needed for the manual probes and the integration rerun.
**Estimated effort:** ~1–2 sessions across 3 small phases.

## Open Risks & Assumptions

- Assumes Workers Logs collection is on in production; logs are searchable but still raise no alerts.
- Status-based classification may log a user-fault code that Supabase returns with an unexpected 5xx; acceptable, easy to tighten later.
- The once-per-instance flag means one line per isolate, not one line overall.
- Middleware lines carry `userId: null` because the user is not resolved yet; `cf-ray` still correlates them.

## Success Criteria (Summary)

- Stopping the local Supabase stack produces one incident line each for `/dashboard`, sign-in and sign-up, with no e-mail, and no response changes.
- Wrong passwords, anonymous requests and malformed bodies produce no error lines; a malformed body returns 400.
- Unit tests, lint, type check, build and the existing integration suite pass; the audit `--verify` run shows B1, B2, B3, B4 and the middleware half of P2 fixed.
