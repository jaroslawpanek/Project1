# Token values — dashboard-ui-tokens

Source: `src/styles/global.css`, block `.dark` (scope: `class="dark"` on the `/dashboard` wrapper, Phase 3). `:root`, `@utility bg-cosmic` and every other token are unchanged. The only additions outside `.dark` are `--color-success: var(--success)` in `@theme inline` and, after impl-review F2, `--success: oklch(0.82 0.15 150)` in `:root` (a new variable, so the success colour also resolves outside a `.dark` ancestor).

Look being reproduced (before, as literals in the view): backdrop `bg-cosmic` (`#0a0e1a → #0f1529 → #0a0e1a`), glass panel `bg-white/10 border-white/10 text-white`, secondary text `text-blue-100/60…80`, field `bg-white/10 border-white/20`, error `red-*`, success `green-*`.

## Token table

| token | before (`.dark`, shadcn default) | after | used for |
| --- | --- | --- | --- |
| `--background` | `oklch(0.145 0 0)` | `oklch(0.17 0.03 265)` | dark navy base of the scoped wrapper (≈ `#0a0e1a`) |
| `--foreground` | `oklch(0.985 0 0)` | unchanged | body text (was `text-white`) |
| `--card` | `oklch(0.205 0 0)` | `oklch(1 0 0 / 10%)` | glass panel and proposal cards (was `bg-white/10`) |
| `--card-foreground` | `oklch(0.985 0 0)` | unchanged | text on the panel |
| `--popover` | `oklch(0.205 0 0)` | `oklch(0.21 0.04 265)` | opaque overlay surface (≈ `#0f1529`) |
| `--primary` | `oklch(0.922 0 0)` | `oklch(0.92 0.03 265)` | default `Button` (slightly blue light) |
| `--primary-foreground` | `oklch(0.205 0 0)` | `oklch(0.17 0.03 265)` | text on primary |
| `--secondary` | `oklch(0.269 0 0)` | `oklch(1 0 0 / 10%)` | secondary surface |
| `--muted` | `oklch(0.269 0 0)` | `oklch(1 0 0 / 8%)` | muted surface |
| `--muted-foreground` | `oklch(0.708 0 0)` | `oklch(0.82 0.04 265)` | secondary text (was `text-blue-100/60…80`) |
| `--accent` | `oklch(0.269 0 0)` | `oklch(1 0 0 / 12%)` | hover of `ghost` / `outline` variants |
| `--destructive` | `oklch(0.704 0.191 22.216)` | unchanged | errors (was `red-*`) |
| `--success` | — (new) | `oklch(0.82 0.15 150)` | success alert (was `green-*`) |
| `--border` | `oklch(1 0 0 / 10%)` | unchanged | panel/card borders |
| `--input` | `oklch(1 0 0 / 15%)` | `oklch(1 0 0 / 25%)` | field border; field fill is `dark:bg-input/30` ≈ white/7.5% |
| `--ring` | `oklch(0.556 0 0)` | `oklch(0.8 0.1 265)` | focus-visible ring on every control |

Unchanged in `.dark`: `--accent-foreground`, `--secondary-foreground`, `--popover-foreground`, `--chart-*`, `--sidebar-*`.

## Contrast (measured 2026-11-30)

Method: OKLCH → sRGB, panel = white 10% alpha blended in sRGB over each stop of `bg-cosmic`, WCAG 2.x relative luminance. Script was a throwaway in the session scratchpad.

| pair | on `#0a0e1a` | on `#0f1529` | target |
| --- | --- | --- | --- |
| `foreground` on panel | 14.44:1 | 13.21:1 | ≥ 4.5:1 |
| `muted-foreground` on panel | 8.63:1 | 7.89:1 | ≥ 4.5:1 |
| `destructive` on panel | 5.21:1 | 4.77:1 | ≥ 4.5:1 |
| `success` on panel | 9.13:1 | 8.35:1 | ≥ 4.5:1 |
| `ring` on backdrop | 10.25:1 | 9.64:1 | ≥ 3:1 (non-text) |

Measured later (impl-review, 2026-11-30, same method): `primary-foreground` on `primary` (`oklch(0.17 0.03 265)` on `oklch(0.92 0.03 265)`) is 15.10:1.

Disabled controls (`disabled:opacity-50`, so the text is blended 50% over what is behind it): `foreground` on the panel 4.50-4.73:1; `foreground` on the textarea fill (white 7.5% over the panel) 3.94-4.17:1; `muted-foreground` on the panel 3.14-3.27:1 (range over the two `bg-cosmic` stops). Disabled controls are exempt from WCAG text-contrast requirements; the screenshot `desktop-4-disabled.jpg` shows the text readable.

## State matrix

View: `/dashboard` (`FlashcardGeneratorView`). Kitchen sink: `src/dev/kitchen-sink.astro`, served as `/dev/kitchen-sink` by `astro dev` only (route injected in `astro.config.mjs`; absent from `dist/`). Screenshots: `context/changes/dashboard-ui-tokens/screenshots/` (desktop + 390 px iframe).

| state | status | how it is shown / verified |
| --- | --- | --- |
| default | shown | sink section 1; tokens and `ui/` components only (scan = 0) |
| hover | manual | not forceable by props; steps are on the sink page; token-driven (`accent`, `primary/90`) |
| focus-visible | shown + measured | Tab ring visible on „Wyloguj” (`desktop-3-focus-visible-wyloguj.png`); scripted check: 19 enabled focusables on the sink all show a box-shadow ring (the only 2 without are Radix `aria-hidden`, `tabindex=-1` bubble inputs, not real controls) |
| disabled | shown | sink section 4 (saving): fields, checkboxes and buttons dimmed but readable (`disabled:opacity-50`) |
| error | shown | sink section 5: too-long text shows a message next to the field (`… — tekst jest za długi, skróć go.`) plus `aria-invalid`; server error in `Alert variant="destructive"` |
| empty | shown | sink section 6: dashed placeholder explaining what to do before the first generation |
| loading | shown | sink section 7: spinner + „Może potrwać do minuty…” in the fixed-height status slot, skeleton in place of proposals, fields disabled |

Layout jump check at 390 px: row height 36 px and button offset 8 px are identical in the idle (`empty`) and `loading` sections (measured in the sink iframe); the error section's row is 48 px because the message wraps to two lines (not a loading transition).

Accessible names: 0 enabled controls on the sink without a name (scripted check).
