---
date: 2026-11-30T16:59:18+01:00
researcher: Jarosław Panek
git_commit: b9a819d24666f83bd33280a0f00d3e915128866e
branch: main
repository: m1l1
topic: "Audit of /dashboard: design-token and shared-component charges"
tags: [research, codebase, dashboard, FlashcardGenerator, global.css, tokens, shadcn]
status: complete
last_updated: 2026-11-30
last_updated_by: Jarosław Panek
---

# Research: Audit of /dashboard — design-token and shared-component charges

**Date**: 2026-11-30T16:59:18+01:00
**Researcher**: Jarosław Panek
**Git Commit**: b9a819d24666f83bd33280a0f00d3e915128866e
**Branch**: main
**Repository**: m1l1

## Research Question

Which hardcoded values, missing shared components and accidental-architecture issues in the `/dashboard` view (`src/pages/dashboard.astro` + `src/components/FlashcardGenerator.tsx`) should become the charges for the `dashboard-ui-tokens` change, and which contract variant applies?

Scope: this inspected view only (2 files), the token source `src/styles/global.css`, `src/components/ui/`, `src/layouts/Layout.astro`, and the agent-rule files. Done locally (no sub-agents): the scope is two view files plus a few lookups.

## Summary

- **Contract variant: fresh starter with a dead token file.** `src/styles/global.css:6-111` defines the full shadcn token set (`:root`, `.dark`, `@theme inline`), but in the 2 inspected view files the number of semantic-token utilities (`bg-primary`, `text-muted-foreground`, `bg-card`, `border-border`, …) is 0. The only token-driven element is `Button` (`FlashcardGenerator.tsx:1,38,109`).
- **Hardcoded-value scan (the 10x-ui regex) on those 2 files: 15 matching lines** — 6 in `dashboard.astro`, 9 in `FlashcardGenerator.tsx` (listed in Charges).
- **Dark mode is not driven by tokens.** No `.dark` class is set in `src/layouts/Layout.astro:13-38`, and `grep dark` over `src/**/*.{astro,tsx,ts}` matched only `src/components/ui/button.tsx`. The dark look of the view comes entirely from the literal `bg-cosmic` background and `text-white`/`white/10` classes.
- **Agent rules do not cause the drift, but also do not prevent it.** `AGENTS.md:1` contains only `CLAUDE.md`; `CLAUDE.md` contains no UI/token instructions (conventions: Tailwind via `cn()`, shadcn in `src/components/ui/`, “new-york”).
- **No test/screenshot tooling** was found at the repo root listing (no `playwright.config.*`, no `tests/` or `e2e/` directory in the root listing) — the visual gate will have to be a kitchen-sink page.
- Auth guard for the route is fine: `/dashboard` is in `PROTECTED_ROUTES` and redirects to `/auth/signin` when `locals.user` is falsy (`src/middleware.ts:4,18-21`) — not a charge.

## Detailed Findings

### Token source → views

- `src/styles/global.css:6-39` `:root` and `:41-73` `.dark` hold the values; `:75-111` `@theme inline` publishes them as `--color-*`, so `bg-primary`, `text-muted-foreground`, `border-border`, `ring-ring` exist as utilities. Values are the neutral shadcn defaults (grayscale `oklch(… 0 0)`), i.e. no project theme has been chosen yet.
- `src/styles/global.css:113-115` — `@utility bg-cosmic { linear-gradient(to bottom, #0a0e1a, #0f1529, #0a0e1a) }`: literal hexes outside the token layer. It is used by 7 files: `Welcome.astro:5`, `auth/confirm-email.astro:22`, `auth/signin.astro:9`, `auth/signup.astro:9`, `dashboard/flashcards.astro:15`, `dashboard/review.astro:53`, `dashboard.astro:9`.
- `src/components/ui/` contains exactly one component, `button.tsx`. Its `glass` variant (`button.tsx:18-20`) is itself hardcoded (`border-white/30 bg-white/10 text-white hover:bg-white/20`) with a comment explaining it exists because `outline` renders white-on-white on the dark panel. This is a symptom: the panel surface is not a token, so the token variants do not work on it.
- `glass` is used in 2 places: `FlashcardList.tsx:51,125` — not in the dashboard view.

### View → source (evidence for charges)

`dashboard.astro` (6 lines matched):

- `:10` panel `rounded-2xl border border-white/10 bg-white/10 p-8 text-white backdrop-blur-xl` — surface/border/foreground literals.
- `:13` heading `bg-gradient-to-r from-blue-200 to-purple-200 bg-clip-text text-transparent` — palette-class gradient.
- `:16` email `text-blue-100/60`.
- `:19,22` nav links `text-blue-100/80 underline`.
- `:28` Sign out `rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 hover:bg-white/20` — hand-built button duplicating `Button variant="glass"` (`button.tsx:20`).

`FlashcardGenerator.tsx` (9 lines matched):

- `:7` shared `fieldClass` (`border-white/20 bg-white/10 text-white placeholder:text-blue-100/40 focus:border-white/50 focus:outline-none`), applied to 3 textareas (`:23-33`, `:86-95`, `:96-105`). Focus is `focus:outline-none` + lighter border, not the `--ring` token used by `Button` (`button.tsx:8`).
- `:18,20,35,45,51,75` — `text-white`, `text-blue-100`, `text-blue-100/50`, `text-blue-100/70`, `red-*`, `green-*` literals. `:32` error state for too-long text is `border-red-400` (+ `text-red-300` on the counter `:35`).
- `:71` proposal card `border-white/10 bg-white/5`.
- `:76-83` checkbox is a raw `<input type="checkbox">` with no styling or focus treatment.
- `:45-48` and `:50-60` alert/status messages are hand-built `<p role="alert|status">` blocks.

### Accidental architecture

- The panel class string is duplicated verbatim in 6 files (`grep` for `rounded-2xl border border-white/10 bg-white/10`): `auth/confirm-email.astro`, `auth/signin.astro`, `auth/signup.astro`, `dashboard/flashcards.astro`, `dashboard/review.astro`, `dashboard.astro`. Each page re-declares the `bg-cosmic` wrapper + panel.
- Navigation on the 3 dashboard pages is hand-written text links, differing per page (`dashboard.astro:19-24` Moje fiszki/Powtórki; `flashcards.astro:22-27` Powtórki/Generuj nowe). There is a `Topbar.astro`, but it is imported only by `Welcome.astro:2` (landing) — not by dashboard pages.
- Mixed UI language in one view: the heading and labels are Polish, the sign-out control is English (`dashboard.astro:30` “Sign out”); `Layout.astro:14` has `lang="en"` while the content is Polish.
- `Layout.astro:10` default title is the starter's “10x Astro Starter”; `dashboard.astro` overrides it with “Dashboard”.

### States (7-state matrix) on the inspected view

| State | Observed | Anchor |
| --- | --- | --- |
| default | literals, not tokens | `FlashcardGenerator.tsx:7` |
| hover | `Button` via tokens; Sign out via literal `hover:bg-white/20` | `dashboard.astro:28` |
| focus-visible | `Button` has `focus-visible:ring-ring/50`; textareas use `focus:outline-none` + border tint; links and checkbox have no custom focus style | `FlashcardGenerator.tsx:7,76`, `dashboard.astro:19,22` |
| disabled | textareas receive `disabled={busy}` (`:30,79,90,100`) but have no disabled style in `fieldClass`; `Button` has `disabled:opacity-50` | `button.tsx:8` |
| error | message block uses `red-*` literals; the too-long state is color-only (border + counter) | `:32,35,45` |
| empty | before the first generation, `proposals.length === 0` renders nothing (`:63`) — no empty/explanation state | `:63` |
| loading | only the button label changes (`:39`, `:110`); fields are disabled without visual cue; no skeleton | `:39` |

Whether the `disabled`/`focus` cells are visually broken in the browser was **not verified** (no screenshot taken in this research) — the table records only what the class lists imply.

## Code References

- `src/styles/global.css:6-111` — shadcn token set, published via `@theme inline`
- `src/styles/global.css:113-115` — `bg-cosmic` with hex literals (7 consumers)
- `src/components/ui/button.tsx:18-20` — hardcoded `glass` variant
- `src/pages/dashboard.astro:10,13,16,19,22,28` — literals / hand-built button
- `src/components/FlashcardGenerator.tsx:7,18,20,32,35,45,51,71,75` — literals (15 lines in total with the 6 above)
- `src/middleware.ts:4,18-21` — `/dashboard` protected, redirect to `/auth/signin`
- `src/layouts/Layout.astro:13-38` — no `.dark` class, `lang="en"`
- `src/components/Topbar.astro` — exists, used only by `Welcome.astro:2`
- `AGENTS.md:1`, `CLAUDE.md` — agent rules, no UI section

## Architecture Insights

- The glass-on-dark look is produced by white-alpha literals layered over a hardcoded gradient. The shadcn tokens are light-mode defaults (`:root` background `oklch(1 0 0)`), so they cannot simply be read by the existing view until the project decides which theme it uses: either the app's native theme becomes dark (tokens in `:root` carry the cosmic palette) or `.dark` is applied on the dashboard layout. This is the main design decision for the plan.
- Because `bg-cosmic` and the panel string are shared by 7 and 6 files respectively, changing them affects other views. `change.md` scoped this change to `/dashboard`; the plan should either (a) introduce new tokens and a shared panel/layout used only by `/dashboard` for now, or (b) keep `bg-cosmic` as is. Option (a) leaves the other 5 pages as known drift.

## Charges

| # | Category | Evidence | User impact | Proposed phase |
| --- | --- | --- | --- | --- |
| C1 | Missing tokens | `global.css:113-115`; `dashboard.astro:10,13,16,19,22`; `FlashcardGenerator.tsx:7,18,20,35,45,51,71,75` | Re-theming requires editing every file; the heading gradient is the default “AI landing” look. | Phase 2 (token values) |
| C2 | Missing shared component | `dashboard.astro:26-32` (duplicate of `Button variant="glass"`); `FlashcardGenerator.tsx:23,86,96` (3× textarea on `fieldClass`), `:76` raw checkbox, `:45,50` hand-built alerts | Inconsistent controls; textareas lack the token focus ring. | Phase 1 (components) + Phase 3 (view) |
| C3 | Accidental architecture | Panel + `bg-cosmic` wrapper duplicated in 6 files; nav as underlined text links differing per page (`dashboard.astro:19-24`, `flashcards.astro:22-27`); `Topbar.astro` unused outside landing; “Sign out” in English | Navigation between dashboard pages is hard to spot; copies will drift. | Phase 3 (view) — shared panel scoped to `/dashboard`; other pages deferred |
| C4 | States | `FlashcardGenerator.tsx:7,30,32,35,39,63,76,110` | While generating (up to a minute, `:39`) fields look active; the too-long error is color-only; nothing explains the empty state. | Phase 4 (7-state matrix) |
| C5 | Agent rules | `AGENTS.md:1`, `CLAUDE.md` (no UI section) | The next agent has nowhere to learn that tokens/components exist, so literals will return. | Phase 5 (rule) |
| C6 (deferred) | Landing/auth/review/list views | `bg-cosmic` consumers in 6 other files; `FlashcardList.tsx`, `ReviewSession.tsx` | Same drift in other views. | **Deferred**: out of scope (one view per change); open a follow-up change after this contract exists |

## Historical Context (from prior changes)

Not checked: `context/archive/**` and `context/changes/**` were not searched for prior UI decisions (this audit stayed inside the view/token source). The only existing active change is `context/changes/bootstrap-verification`. `context/foundation/lessons.md` has one entry (Supabase GRANTs) — not UI-related.

## Related Research

Not applicable.

## Open Questions

1. **Theme direction (blocks Phase 2):** make the cosmic dark palette the app's token values in `:root`, or apply `.dark` to the dashboard layout and tune the `.dark` tokens? Affects whether the other 5 pages keep working unchanged.
2. **New shadcn components (decision for the participant):** adding `textarea`, `checkbox`, `alert` (`npx shadcn@latest add …`) adds files to `src/components/ui/`; the alternative is to keep native elements styled by tokens.
3. **Visual verification:** no screenshot of the running view has been taken yet; the states table is derived from code. Needs a baseline screenshot (desktop + one mobile width) before Phase 2.
4. **`Button variant="glass"`:** keep it (hardcoded, used in `FlashcardList.tsx`) or re-express it with tokens in this change? It is outside the `/dashboard` view files but inside the token layer.
