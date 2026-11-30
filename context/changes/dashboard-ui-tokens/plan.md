# Dashboard UI on design tokens and shared components — Implementation Plan

## Overview

Make the `/dashboard` view (`src/pages/dashboard.astro` + `src/components/FlashcardGenerator.tsx`) read the design tokens that already exist in `src/styles/global.css` instead of hardcoded palette classes, use shared shadcn components from `src/components/ui/`, render all 7 UI states, and leave a rule + check so the next agent keeps to the contract. One view, global token layer only where needed.

## Current State Analysis

- Contract variant: **fresh starter with a dead token file**. `global.css:6-111` has the full shadcn token set (`:root`, `.dark`, `@theme inline`); the 2 view files use 0 semantic-token utilities and 15 lines match the hardcoded-value scan (`research.md`, Summary).
- `bg-cosmic` (`global.css:113-115`, hex gradient) is used by 7 files; the glass-panel class string is duplicated in 6 files.
- `src/components/ui/` has only `button.tsx`; its `glass` variant is hardcoded and used by `FlashcardList.tsx:51,125` (outside this view).
- No `.dark` class is set anywhere (`Layout.astro:13-38`); the dark look comes from literals.
- Agent rules: `AGENTS.md` only points to `CLAUDE.md`, which has no UI section.
- No screenshot tooling in the repo. Available gates: `npm run lint`, `npx astro check`, `npm run build` (`package.json:5-14`).

## Desired End State

`/dashboard` renders the same dark glass look, but every colour, surface, border, focus ring and message comes from tokens (`bg-card`, `text-muted-foreground`, `border-border`, `ring-ring`, `destructive`) or from components in `src/components/ui/`. The hardcoded-value scan on the cleaned view files returns 0 matches. A dev-only kitchen-sink page shows the 7 states with screenshots (desktop + 390 px). `CLAUDE.md` has a UI block and `npm run check:ui` fails on literals in the cleaned files. Other pages look exactly as before.

### Key Discoveries:

- `.dark` scope via `class="dark"` on a wrapper works with the existing `@custom-variant dark (&:is(.dark *))` (`global.css:4`) and `.dark { … }` token block (`global.css:41-73`); `:root` stays untouched, so other pages are unaffected.
- `Button` already uses `focus-visible:ring-ring/50` and `disabled:opacity-50` (`button.tsx:8`) — the pattern textareas must match (they use `focus:outline-none` today, `FlashcardGenerator.tsx:7`).
- `body` uses `bg-background text-foreground` from `:root` (`global.css:121-123`); the `dark` wrapper must set its own background and text colour.
- `FlashcardGenerator` state comes from `useFlashcardGenerator()` (`FlashcardGenerator.tsx:10-11`), so forcing states in a kitchen sink requires a presentational split.

## What We're NOT Doing

- Other views: `flashcards.astro`, `review.astro`, `auth/*`, landing (charge C6 deferred; follow-up change).
- Changing the `bg-cosmic` definition (7 consumers) or `:root` token values.
- Changing `Button variant="glass"` (used by `FlashcardList.tsx`); the dashboard uses token variants instead.
- `shadcn init`, a second palette, Playwright / `toHaveScreenshot`, Storybook.
- `lang="en"` in `Layout.astro:14` (global; separate change).
- Dark mode toggle / user theme switching.

## Implementation Approach

Order per `10x-ui`: library → token values → one view → states → guardrail. Tokens carry the look through a tuned `.dark` block scoped to the dashboard wrapper. Raw values are written to `context/changes/dashboard-ui-tokens/token-values.md`, with a one-line pointer next to the edited block in `global.css`. After every visual phase: rerun the hardcoded-value scan on the view files, take desktop + 390 px screenshots with the Chrome tools, and compare.

Scan used throughout (from `10x-ui`), run on `src/pages/dashboard.astro src/components/DashboardPanel.astro src/components/FlashcardGenerator.tsx src/components/FlashcardGeneratorView.tsx`:

`grep -nE '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(|-\[[0-9.]+(px|rem)\]|\b(bg|text|border|ring|outline|from|via|to|fill|stroke|shadow|divide)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b' <files>`

## Phase 1: Shared components

### Overview

Add the shadcn components the view needs, through the stack's own path, without touching existing ones.

### Changes Required:

#### 1. shadcn components

**File**: `src/components/ui/textarea.tsx`, `src/components/ui/checkbox.tsx`, `src/components/ui/alert.tsx` (new), `package.json` / `package-lock.json` (possible new dependency)

**Intent**: Add `textarea`, `checkbox` and `alert` in the repo's "new-york" style so the view can import them instead of hand-built elements. `checkbox` may add `@radix-ui/react-checkbox`; this was approved in planning.

**Contract**: Created by `npx shadcn@latest add textarea checkbox alert` (aliases from `components.json:13-19`). Do not run `shadcn init`; do not edit `button.tsx`. Each component exposes the shadcn default API (`Textarea`, `Checkbox`, `Alert`/`AlertTitle`/`AlertDescription`) and styles itself only through tokens (`border-input`, `ring-ring`, `aria-invalid:*`, `disabled:*`).

### Success Criteria:

#### Automated Verification:

- Files exist: `src/components/ui/textarea.tsx`, `src/components/ui/checkbox.tsx`, `src/components/ui/alert.tsx`
- `button.tsx` unchanged: `git diff --stat -- src/components/ui/button.tsx` is empty
- Linting passes: `npm run lint`
- Type check passes: `npx astro check`
- Smoke after dependency change: `npm run smoke` (CLAUDE.md convention)
  - Note (2026-11-30, implementation): smoke fails at `signup creates account` because this Supabase rejects the `@example.com` address (`Email address … is invalid`); the other 13 failures follow from it. Environmental and independent of Phase 1 (new `ui/` files unused). Recorded as not run green here; row 1.5 stays unchecked until smoke is run where signup works.
  - Note (2026-11-30, implementation): the shadcn CLI generated `import { cn } from "cn"` and added `cn` + `radix-ui`; adapted to `@/lib/utils` and `@radix-ui/react-checkbox` (the dependency the plan anticipated).

#### Manual Verification:

- `git diff package.json` shows only the dependency the shadcn CLI added (if any)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Token values

### Overview

Make the existing `.dark` tokens express the cosmic glass look so the view can drop its literals. Other pages must not change.

### Changes Required:

#### 1. `.dark` token block

**File**: `src/styles/global.css` (the `.dark` block, `:41-73`)

**Intent**: Retune the dark tokens to the cosmic palette used today by the dashboard: translucent white card/surface over the gradient, a light bluish `muted-foreground` instead of `text-blue-100/60`, `border`/`input` as white alpha, `destructive` readable on dark glass, and a green-ish success accent if the `Alert` needs one. Keep the token names and the small set (primary, card, border, input, muted, destructive, ring, radius).

**Contract**: Only the `.dark { … }` block changes. `:root`, `@theme inline` and `@utility bg-cosmic` are not modified. A comment line next to the block points to `context/changes/dashboard-ui-tokens/token-values.md`. If a success token is needed, add it as `--success` / `--success-foreground` in `.dark` and publish it in `@theme inline` as `--color-success*` (this is the one allowed addition outside `.dark`).

#### 2. Token values record

**File**: `context/changes/dashboard-ui-tokens/token-values.md` (new)

**Intent**: Store the raw before/after values and the reasoning (contrast targets) so a later session does not reinvent them.

**Contract**: A table `token | before | after | used for`, plus the measured contrast of `foreground` and `muted-foreground` on the panel surface (target at least 4.5:1 for body text).

### Success Criteria:

#### Automated Verification:

- Only the intended CSS changed: `git diff --stat` lists `global.css` and the new record file in this phase
- `:root` untouched: `git diff -U0 src/styles/global.css` shows no hunk before the `.dark` block except the optional `@theme inline` additions
- Build passes: `npm run build`
- Linting passes: `npm run lint`

#### Manual Verification:

- Landing, sign-in and `/dashboard/flashcards` look unchanged (no `.dark` class there yet) — screenshots before/after
- Contrast values recorded in `token-values.md` meet the target

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Dashboard view on tokens and components

### Overview

Rebuild the view from tokens and shared components, with the panel and navigation as one component used only by `/dashboard`.

### Changes Required:

#### 1. DashboardPanel

**File**: `src/components/DashboardPanel.astro` (new)

**Intent**: One place for the `bg-cosmic` wrapper, the glass panel, the heading, the user email and the navigation (Moje fiszki, Powtórki, Wyloguj). Replaces the inline structure in `dashboard.astro:9-37`.

**Contract**: Props `{ title: string; email?: string }` plus a default `<slot />`. Root wrapper keeps `bg-cosmic` (token-layer utility, unchanged) and adds `class="dark"`; the panel uses `bg-card text-card-foreground border border-border` with `backdrop-blur-xl`; heading uses `text-foreground` (no gradient palette classes); email uses `text-muted-foreground`. Navigation items are `Button asChild variant="ghost"` anchors to `/dashboard/flashcards` and `/dashboard/review`; sign-out is a `<form method="POST" action="/api/auth/signout">` with `Button type="submit" variant="outline"` labelled „Wyloguj”.

#### 2. dashboard page

**File**: `src/pages/dashboard.astro`

**Intent**: Use `DashboardPanel` and render `FlashcardGenerator`; no literal classes remain in the page.

**Contract**: Keeps `Astro.locals.user` and `client:load` for `FlashcardGenerator`. The middleware guard (`src/middleware.ts:4,18-21`) is not touched.

#### 3. FlashcardGenerator split and token migration

**File**: `src/components/FlashcardGenerator.tsx`, `src/components/FlashcardGeneratorView.tsx` (new)

**Intent**: Move all markup into a presentational `FlashcardGeneratorView` so every state can be rendered without the hook; `FlashcardGenerator` becomes a thin container calling `useFlashcardGenerator()`. In the view, replace `fieldClass` + `<textarea>` with `Textarea`, the raw checkbox with `Checkbox` + `Label`, the `<p role="alert|status">` blocks with `Alert`, and all literal colours with tokens (`text-muted-foreground`, `border-destructive`, `text-destructive`, `bg-card/…`).

**Contract**: `FlashcardGeneratorView` props mirror the hook's return: `{ text, proposals, status, error, savedCount, busy-derived flags computed inside, onTextChange, onGenerate, onUpdateProposal, onSave }`. `status` stays `"idle" | "generating" | "saving" | "saved"` as defined in `useFlashcardGenerator` (read the hook before coding; do not change its API). The container passes through `MAX_SOURCE_TEXT_LENGTH` logic unchanged. Keep `role="alert"` / `role="status"` and `aria-label` values on the proposal textareas.

### Success Criteria:

#### Automated Verification:

- Hardcoded-value scan (command in Implementation Approach) on the 4 view files returns 0 matches
- Type check passes: `npx astro check`
- Linting passes: `npm run lint`
- Build passes: `npm run build`
- Hook API unchanged: `git diff --stat -- src/components/hooks/useFlashcardGenerator.ts` is empty
  - Note (2026-11-30, implementation): navigation and „Wyloguj” use `buttonVariants()` from `button.tsx` on plain `<a>` / `<button>` instead of `Button asChild` — in `.astro` files Astro wraps component children in `<astro-slot>`, so `Slot` cannot merge props onto the anchor. Same variants (`ghost`, `outline`), no change to `button.tsx`.

#### Manual Verification:

- In `npm run dev`, signing in and opening `/dashboard`: generating, editing and saving flashcards works as before
- Navigation links and „Wyloguj” work; signed-out visit to `/dashboard` still redirects to `/auth/signin`
- Screenshots desktop + 390 px show the dark glass look close to the original (differences are intentional and noted)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: States and visual gate

### Overview

Show all 7 states side by side and fix whatever the kitchen sink reveals.

### Changes Required:

#### 1. Kitchen-sink page

**File**: `src/pages/dev/kitchen-sink.astro` (new)

**Intent**: Render `DashboardPanel` + `FlashcardGeneratorView` in the 7 states (default, hover note, focus-visible, disabled, error, empty, loading) with fixed props, so screenshots are reproducible.

**Contract**: Dev-only: when `!import.meta.env.DEV` the page returns a 404 response, so it never ships. It is not under `/dashboard`, hence outside `PROTECTED_ROUTES`; it contains no user data. States that cannot be forced by props (hover, focus-visible) are documented in the page with the exact keyboard/hover steps and checked manually.

#### 2. State fixes

**File**: `src/components/FlashcardGeneratorView.tsx` (and `src/styles/global.css` only if a token is missing)

**Intent**: Close the gaps from charge C4: visible disabled style for fields during `busy`; a loading cue beyond the button label (disabled fields plus an `aria-busy` region and a visible „Generuję…” status, no layout jump when proposals arrive); the too-long error not conveyed by colour alone (message text next to the counter, `aria-invalid` on the textarea); an empty state explaining what to do before the first generation; `focus-visible` ring from `--ring` on links, checkbox and textareas.

**Contract**: 7-state matrix is the success criterion — each cell shown in the kitchen sink or marked N/A with a reason in `token-values.md` (section „State matrix”).

### Success Criteria:

#### Automated Verification:

- Hardcoded-value scan on the view files still returns 0 matches
- Kitchen sink is dev-only: `npm run build` output (`dist/`) contains no `kitchen-sink` page (`ls dist` / grep)
  - Note (2026-11-30, implementation): the page lives in `src/dev/kitchen-sink.astro` (not `src/pages/dev/`) and `astro.config.mjs` injects the route `/dev/kitchen-sink` only when `command === "dev"`. The planned runtime 404 guard still left a server chunk and the URL in `dist/` and in `sitemap-0.xml`, so it did not satisfy this criterion. `src/dev/` is also the path referenced in `CLAUDE.md` and `token-values.md`.
- Type check, lint and build pass: `npx astro check`, `npm run lint`, `npm run build`

#### Manual Verification:

- Desktop and 390 px screenshots of the kitchen sink saved under `context/changes/dashboard-ui-tokens/screenshots/`
- Each of the 7 states is shown or marked N/A with a reason; keyboard Tab shows a visible ring on every control; every control has an accessible name
- Loading → proposals transition has no visible layout jump

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 5: Guardrail

### Overview

Make the contract survive the next agent session.

### Changes Required:

#### 1. UI rule

**File**: `CLAUDE.md`

**Intent**: Add a short UI block: tokens live in `src/styles/global.css` (`:root` / `.dark` → `@theme inline`), components in `src/components/ui/`, check that folder before creating a component and add missing ones with `npx shadcn@latest add <name>`, no literal colours or arbitrary values in views, kitchen sink at `src/pages/dev/kitchen-sink.astro`.

**Contract**: Written outside any `<!-- BEGIN @przeprogramowani/10x-cli -->` … `<!-- END … -->` block (the CLI overwrites it). Extend the existing file; do not create a second rules file. No existing rule encouraging one-off values was found (`AGENTS.md:1`, `CLAUDE.md`).

#### 2. Literal check

**File**: `scripts/check-ui-literals.mjs` (new), `package.json` (script `check:ui`)

**Intent**: Run the hardcoded-value scan over the cleaned files and exit non-zero on any match, so the rule is enforced.

**Contract**: Node script, no new dependency; file list is an explicit array (`dashboard.astro`, `DashboardPanel.astro`, `FlashcardGenerator.tsx`, `FlashcardGeneratorView.tsx`); `npm run check:ui` exits 0 on the current tree and 1 when a literal is introduced. Wiring into `lint-staged` is not part of this plan.

### Success Criteria:

#### Automated Verification:

- `npm run check:ui` exits 0
- Negative test: temporarily adding `bg-blue-500` to `FlashcardGeneratorView.tsx` makes `npm run check:ui` exit 1 (then revert)
- Final gates pass: `npm run lint`, `npx astro check`, `npm run build`, `npm run smoke`
  - Note (2026-11-30, implementation): lint, astro check and build pass; smoke fails at `signup creates account` (`email rate limit exceeded` from the hosted Supabase; earlier `Email address … is invalid` for `@example.com`), the other 12 failures follow from it. Environmental and independent of this change; row 5.3 stays unchecked until smoke is run where signup works (same as 1.5). Pre-merge action: run `npm run smoke` against a Supabase target that accepts signup, then tick 1.5 and 5.3 (impl-review F3).

#### Manual Verification:

- `CLAUDE.md` UI block reads correctly and sits outside the CLI-managed block
- Ready for `/10x-impl-review`: charges C1–C5 each map to a finished phase; C6 stays deferred

---

## Testing Strategy

### Unit Tests:

- None added: the repo has no component test runner. `npm run check:ui` is the automated guard.

### Integration Tests:

- `npm run build` plus `npm run smoke` confirm nothing else broke.

### Manual Testing Steps:

1. `npm run dev`; sign in; open `/dashboard`; generate, edit, deselect and save proposals.
2. Open `/dev/kitchen-sink`; compare 7 states at desktop and 390 px against saved screenshots.
3. Tab through `/dashboard`; confirm a visible ring on every control.
4. Open landing, `/auth/signin`, `/dashboard/flashcards`, `/dashboard/review`; confirm no visual change.

## Performance Considerations

None beyond one extra client component split; `client:load` is kept.

## Migration Notes

No data or schema changes. Rollback is a git revert of the change commits; `.dark` is only applied under the dashboard wrapper.

## References

- Related research: `context/changes/dashboard-ui-tokens/research.md`
- Token source: `src/styles/global.css:6-115`
- Button pattern for focus/disabled: `src/components/ui/button.tsx:8`
- Route guard: `src/middleware.ts:4,18-21`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Shared components

#### Automated

- [x] 1.1 Files exist: `src/components/ui/textarea.tsx`, `src/components/ui/checkbox.tsx`, `src/components/ui/alert.tsx` — 96be346
- [x] 1.2 `button.tsx` unchanged: `git diff --stat -- src/components/ui/button.tsx` is empty — 96be346
- [x] 1.3 Linting passes: `npm run lint` — 96be346
- [x] 1.4 Type check passes: `npx astro check` — 96be346
- [ ] 1.5 Smoke after dependency change: `npm run smoke`

#### Manual

- [x] 1.6 `git diff package.json` shows only the dependency the shadcn CLI added (if any) — 96be346

### Phase 2: Token values

#### Automated

- [x] 2.1 Only the intended CSS changed: `git diff --stat` lists `global.css` and the new record file in this phase — 2ea6762
- [x] 2.2 `:root` untouched: `git diff -U0 src/styles/global.css` shows no hunk before the `.dark` block except the optional `@theme inline` additions — 2ea6762
- [x] 2.3 Build passes: `npm run build` — 2ea6762
- [x] 2.4 Linting passes: `npm run lint` — 2ea6762

#### Manual

- [x] 2.5 Landing, sign-in and `/dashboard/flashcards` look unchanged (screenshots before/after) — 2ea6762
- [x] 2.6 Contrast values recorded in `token-values.md` meet the target — 2ea6762

### Phase 3: Dashboard view on tokens and components

#### Automated

- [x] 3.1 Hardcoded-value scan on the 4 view files returns 0 matches — 729e121
- [x] 3.2 Type check passes: `npx astro check` — 729e121
- [x] 3.3 Linting passes: `npm run lint` — 729e121
- [x] 3.4 Build passes: `npm run build` — 729e121
- [x] 3.5 Hook API unchanged: `git diff --stat -- src/components/hooks/useFlashcardGenerator.ts` is empty — 729e121

#### Manual

- [x] 3.6 In `npm run dev`, generating, editing and saving flashcards on `/dashboard` works as before — 729e121
- [x] 3.7 Navigation links and „Wyloguj” work; signed-out visit to `/dashboard` still redirects to `/auth/signin` — 729e121
- [x] 3.8 Screenshots desktop + 390 px show the dark glass look close to the original — 729e121

### Phase 4: States and visual gate

#### Automated

- [x] 4.1 Hardcoded-value scan on the view files still returns 0 matches — 2c78543
- [x] 4.2 Kitchen sink is dev-only: build output contains no `kitchen-sink` page — 2c78543
- [x] 4.3 Type check, lint and build pass: `npx astro check`, `npm run lint`, `npm run build` — 2c78543

#### Manual

- [x] 4.4 Desktop and 390 px kitchen-sink screenshots saved under `context/changes/dashboard-ui-tokens/screenshots/` — 2c78543
- [x] 4.5 Each of the 7 states is shown or marked N/A with a reason; Tab shows a visible ring on every control; every control has an accessible name — 2c78543
- [x] 4.6 Loading → proposals transition has no visible layout jump — 2c78543

### Phase 5: Guardrail

#### Automated

- [x] 5.1 `npm run check:ui` exits 0 — f57714d
- [x] 5.2 Negative test: adding `bg-blue-500` to `FlashcardGeneratorView.tsx` makes `npm run check:ui` exit 1 (then revert) — f57714d
- [ ] 5.3 Final gates pass: `npm run lint`, `npx astro check`, `npm run build`, `npm run smoke`

#### Manual

- [x] 5.4 `CLAUDE.md` UI block reads correctly and sits outside the CLI-managed block — f57714d
- [x] 5.5 Charges C1–C5 each map to a finished phase; C6 stays deferred — f57714d
