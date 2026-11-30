# Token values — dashboard-ui-tokens

Source: `src/styles/global.css`, block `.dark` (scope: `class="dark"` on the `/dashboard` wrapper, Phase 3). `:root`, `@utility bg-cosmic` and every other token are unchanged. The only addition outside `.dark` is `--color-success: var(--success)` in `@theme inline`.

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

Not measured: text on the `primary` button fill (`primary-foreground` `oklch(0.17 0.03 265)` on `primary` `oklch(0.92 0.03 265)` — lightness gap 0.75, expected well above 4.5:1; check in Phase 3 screenshots).

## State matrix

Filled in Phase 4.
