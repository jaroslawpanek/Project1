<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Dashboard UI on design tokens and shared components

- **Plan**: context/changes/dashboard-ui-tokens/plan.md
- **Scope**: Full plan (5 of 5 phases)
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-30
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 4 warnings, 3 observations

Commits reviewed: b9a819d..cc4ea18 (96be346, 2ea6762, 729e121, 2c78543, f57714d, cc4ea18).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | WARNING |

## Success criteria re-run (2026-11-30)

| Check | Result |
|-------|--------|
| `button.tsx` unchanged (b9a819d..HEAD) | PASS (empty diff) |
| `useFlashcardGenerator.ts` unchanged | PASS (empty diff) |
| `:root` untouched in `global.css` | PASS (first hunk at line 41, the `.dark` block) |
| `npm run check:ui` | PASS (4 files, no hardcoded values) |
| `npm run lint` | PASS |
| `npx astro check` | PASS (0 errors, 0 warnings, 0 hints) |
| `npm run build` | PASS; `dist/` has no kitchen-sink file or reference |
| Stray npm package `cn` | PASS (absent from `package.json` and lockfile) |
| `npm run smoke` | FAIL, environmental (signup rejected by hosted Supabase) — see F3 |
| Negative test for `check:ui` (Phase 5.2) | PASS during Phase 5 (`bg-blue-500` -> exit 1, then restored) |

All Manual rows in Progress are `[x]` with evidence in the diff (screenshots under `screenshots/`, state matrix in `token-values.md`).

## Findings

### F1 — Live region announces the character counter on every keystroke

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/FlashcardGeneratorView.tsx:66-67
- **Detail**: `<p id="source-text-status" aria-live="polite">` holds the counter ("123 / 5000"), the too-long message and the loading message. Typing in the textarea changes the text on every keystroke, so a screen reader announces each count. The previous view had no live region. The loading and too-long messages are the ones that need announcing.
- **Fix**: Set `aria-live` only while `generating || tooLong` (otherwise `off`), keeping the element and its `id` for `aria-describedby`.
- **Decision**: FIXED — `aria-live` is now `"polite"` only while `generating || tooLong`, otherwise `"off"`

### F2 — `--success` exists only inside `.dark`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/styles/global.css:59 (definition), :98 (`--color-success` in `@theme inline`)
- **Detail**: `text-success` and `border-success/40` are generated, but the variable is undefined outside a `.dark` ancestor, so the success `Alert` loses its colour anywhere but inside `DashboardPanel`. Today the only user is `FlashcardGeneratorView` under `DashboardPanel` and the kitchen sink, so nothing is broken. The plan allowed `--success` only in `.dark` plus `@theme inline`.
- **Fix**: Also define `--success` in `:root` (a new variable; no existing token or view changes), so the token exists in both scopes.
- **Decision**: FIXED — `--success: oklch(0.82 0.15 150)` added to `:root` in `global.css`; noted in `token-values.md`

### F3 — `npm run smoke` was never green for this change

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: plan.md Progress rows 1.5 and 5.3 (unchecked)
- **Detail**: CLAUDE.md requires `npm run smoke` after a dependency update (Phase 1 added `@radix-ui/react-checkbox`). Smoke fails at `signup creates account` against the hosted Supabase (`Email address … is invalid` for `@example.com`, later `email rate limit exceeded`); the other 12 failures follow from it. It is environmental and independent of the change, and it is noted in the plan, but the check has not passed.
- **Fix**: Run `npm run smoke` where signup works (local Supabase, or a project that accepts the smoke address) before merging, then tick 1.5 and 5.3.
  - Strength: Closes the only red gate with a real result.
  - Tradeoff: Needs a working Supabase target or a changed smoke address, outside this change.
  - Confidence: HIGH — the 3 steps without a session pass (home, two redirects), so the app itself is healthy.
  - Blind spot: Whether signed-in smoke steps (save, review, rate, delete) pass with the new dashboard has not been observed.
- **Decision**: FIXED (pre-merge note) — the plan now says to run `npm run smoke` against a Supabase target that accepts signup and then tick 1.5 and 5.3. The run itself is still pending and cannot be done from this environment.

### F4 — Plan text is stale for two adaptations

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: plan.md:136 (`Button asChild`), plan.md:184 and :228 (`src/pages/dev/kitchen-sink.astro`)
- **Detail**: Two implementation decisions differ from the plan text: navigation uses `buttonVariants()` on plain `<a>` and `<button>` (`Button asChild` does not work in `.astro`, where children are wrapped in `<astro-slot>`), and the kitchen sink lives in `src/dev/kitchen-sink.astro` with the route injected only for `astro dev` in `astro.config.mjs` (the planned runtime 404 left the chunk and the URL in the build and the sitemap). Both are documented in `CLAUDE.md`, `token-values.md` and the commit messages, but the plan, which later reviews use as ground truth, still says the old thing. Only the `cn` import and the smoke failure have notes in the plan.
- **Fix**: Add two short "Note (2026-11-30, implementation)" bullets in the Phase 3 and Phase 4 blocks of plan.md, the way Phase 1 already does.
- **Decision**: FIXED — notes added to the Phase 3 (`buttonVariants` instead of `Button asChild`) and Phase 4 (`src/dev/kitchen-sink.astro` injected in dev only) blocks of plan.md

### F5 — Other dashboard views still use the old literal styling

- **Severity**: 👀 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Pattern Consistency
- **Location**: src/pages/dashboard/flashcards.astro:15-16, src/pages/dashboard/review.astro:53, src/components/FlashcardList.tsx:51,88,125, src/components/ReviewSession.tsx:83,104, src/pages/auth/*, src/components/ui/button.tsx:20 (`glass`)
- **Detail**: This is charge C6, deferred by the plan (one view per change). The result is two styling systems side by side: `/dashboard` is built from tokens under `class="dark"`, while `/dashboard/flashcards`, `/dashboard/review` and the auth pages keep `bg-white/10`, `border-white/10`, `Button variant="glass"` and `bg-cosmic`. `ui/` components added later to those pages would resolve to the light `:root` tokens there. The `check:ui` list and the `CLAUDE.md` rule only cover the cleaned files.
- **Fix**: Open a follow-up change (e.g. `/10x-ui dashboard/flashcards`) that moves those views onto `DashboardPanel`/tokens and retires the `glass` variant.
- **Decision**: FIX DIFFERENTLY — handled as a separate follow-up change (e.g. `/10x-ui dashboard/flashcards`), not edited in this change; C6 stays deferred

### F6 — Disabled-state contrast is below 4.5:1 on the field fill

- **Severity**: 👀 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: context/changes/dashboard-ui-tokens/token-values.md (State matrix, `disabled` row); src/components/ui/textarea.tsx, checkbox.tsx (`disabled:opacity-50`)
- **Detail**: The state matrix says disabled controls are "dimmed but readable". Measured now (sRGB blend, WCAG 2.x): foreground at 50% opacity on the panel is 4.50-4.73:1; on the textarea fill (white 7.5%) it is 3.94-4.17:1; muted-foreground at 50% is 3.14-3.27:1. Disabled controls are exempt from WCAG text contrast, and the screenshot shows readable text. The primary button pair that Phase 2 left unmeasured is 15.10:1.
- **Fix**: Record these measurements in `token-values.md` (the primary pair and the disabled values) so the "readable" claim has numbers behind it; no code change.
- **Decision**: FIXED — measurements (primary pair 15.10:1, disabled values) and the `:root` `--success` note recorded in `token-values.md`; no code change

### F7 — `check:ui` has known blind spots

- **Severity**: 👀 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/check-ui-literals.mjs:16-29 (`LITERAL` regex), :9-14 (`VIEW_FILES`)
- **Detail**: The regex is the plan's own scan and catches `bg-white/10`, `ring-[3px]`, `text-[10px]` and hex. It does not catch arbitrary values without px/rem (`w-[calc(...)]`, `text-[1.5em]`, `%`, `vw`), colour utilities outside the list (`accent-`, `caret-`, `decoration-`, `placeholder-`), and `#abc` in an `href` or comment is a false positive. Only the 4 listed files are checked, by design, and classes assembled from string fragments would escape. A missing listed file throws (non-zero exit), which is acceptable.
- **Fix**: Leave as is; extend the regex only if a real miss shows up.
- **Decision**: SKIPPED — left as is; extend the regex only if a real miss shows up
