# Dashboard UI on design tokens and shared components — Plan Brief

> Full plan: `context/changes/dashboard-ui-tokens/plan.md`
> Research: `context/changes/dashboard-ui-tokens/research.md`

## What & Why

Make the `/dashboard` view read the design tokens that already exist in `global.css` and use shared shadcn components, instead of ~15 lines of hardcoded palette classes. Without this, re-theming means editing every file and every new view copies the drift.

## Starting Point

`global.css` has the full shadcn token set but the view uses none of it; `src/components/ui/` has only `Button`; the glass panel is copy-pasted in 6 files and `bg-cosmic` (hex gradient) is used by 7. No UI rules exist in `CLAUDE.md`, and the repo has no screenshot tooling.

## Desired End State

`/dashboard` looks like today's dark glass view, but built from tokens and `ui/` components, with all 7 states visible on a dev-only kitchen-sink page. The hardcoded-value scan returns 0 on the cleaned files, `CLAUDE.md` has a UI block and `npm run check:ui` fails if literals come back. Other pages are untouched.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Contract variant | Fresh starter with dead token file: wire the view to existing tokens | Tokens and `@theme inline` already exist; no `shadcn init` | Research |
| Theme direction | Tune `.dark` tokens, apply `class="dark"` on the dashboard wrapper | `:root` stays untouched, so the other 5 pages do not shift | Plan |
| New components | Add `textarea`, `checkbox`, `alert` via `npx shadcn@latest add` | Removes the 3× `fieldClass` duplicate and hand-built alerts, gets `--ring` focus for free | Plan |
| Panel + nav | One `DashboardPanel.astro` for `/dashboard` only; nav as `Button` variants; „Wyloguj” | Fixes C3 for this view without widening to 5 other views | Plan |
| Visual gate | Dev-only kitchen-sink page + desktop/390 px screenshots | No new dependency; works without a test runner | Plan |
| `Button glass` and `bg-cosmic` | Left unchanged | Used outside this view (`FlashcardList.tsx`, 7 pages) | Plan |
| Testability | Split `FlashcardGenerator` into container + presentational view | States can be forced without the hook | Plan |

## Scope

**In scope:** `/dashboard` view, `.dark` token block, 3 shadcn components, `DashboardPanel`, kitchen sink, `CLAUDE.md` UI block, `check:ui` script.

**Out of scope:** other 5 views (deferred C6), `bg-cosmic` definition, `:root` values, `Button glass`, `lang="en"`, Playwright, theme toggle.

## Architecture / Approach

Tokens carry the look: `.dark` values are tuned to the cosmic palette and scoped by a `dark` class on the dashboard wrapper. The view is rebuilt from `DashboardPanel` + `FlashcardGeneratorView` (presentational) using `Button`, `Textarea`, `Checkbox`, `Alert`. After each visual phase the hardcoded-value scan and screenshots are rerun.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Shared components | `textarea`, `checkbox`, `alert` in `ui/` | New Radix dependency for checkbox |
| 2. Token values | `.dark` tuned to cosmic, values recorded in repo | Contrast on glass; `:root` accidentally changed |
| 3. Dashboard view | `DashboardPanel`, view on tokens/components, scan = 0 | Look drifts from original; hook API must not change |
| 4. States + gate | 7-state kitchen sink, screenshots, state fixes | Hover/focus states cannot be forced by props |
| 5. Guardrail | `CLAUDE.md` UI rule, `npm run check:ui`, final gates | Rule written inside the CLI-managed block |

**Prerequisites:** local `npm run dev` with Supabase configured to sign in; Chrome tools for screenshots.
**Estimated effort:** ~3-4 sessions across 5 phases.

## Open Risks & Assumptions

- Tuned `.dark` tokens may need 1-2 iterations to match the original glass look; recorded values make that cheap.
- `class="dark"` scopes tokens to the dashboard only; if another component later renders `.dark` globally it will pick up these values.
- Assumes `shadcn add checkbox` is acceptable as a dependency addition (approved in planning).

## Success Criteria (Summary)

- A user sees the same dark glass dashboard, now with visible keyboard focus, clear disabled/error/empty/loading states and a Polish „Wyloguj”.
- Changing a token in `global.css` re-themes the dashboard without editing any view file.
- The next agent is told by `CLAUDE.md` and `npm run check:ui` to keep using tokens and `ui/` components.
