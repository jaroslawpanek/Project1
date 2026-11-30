---
change_id: dashboard-ui-tokens
title: Dashboard UI on design tokens and shared components
status: archived
created: 2026-11-30
updated: 2026-11-30
archived_at: 2026-11-30T17:04:54Z
---

## Notes

- **Widok (jeden):** `/dashboard` — `src/pages/dashboard.astro` + `src/components/FlashcardGenerator.tsx`.
- **Źródło tokenów:** `src/styles/global.css` (`:root` / `.dark` → `@theme inline`), komponenty w `src/components/ui/`.
- **Wariant kontraktu:** świeży starter z martwym plikiem tokenów — shadcn ma pełny zestaw tokenów, ale widok go nie czyta (0 użyć `bg-primary`, `text-muted-foreground` itd.; 15 trafień skanu wartości zakodowanych na sztywno). Faza 1 podłącza widok pod istniejące tokeny, nie wybiera nowego motywu.
- **Wstępne zarzuty (do potwierdzenia w /10x-research):**
  1. Brakujące tokeny — `global.css:113-115` (`bg-cosmic`, hexy), literały `white/10`, `blue-100/*`, `red-*`, `green-*`, gradient nagłówka w `dashboard.astro` i `FlashcardGenerator.tsx`.
  2. Brakujący współdzielony komponent — Sign out (`dashboard.astro:26-32`) zamiast `Button variant="glass"`; 3× `<textarea>` z `fieldClass`, surowy checkbox, ręczne komunikaty błędu/sukcesu.
  3. Przypadkowa architektura — linki nawigacyjne jako podkreślony tekst; panel `rounded-2xl border-white/10 bg-white/10` skopiowany w `flashcards.astro` i `review.astro`; mieszany język („Sign out”).
  4. Stany (macierz 7) — `disabled`, empty, loading, error tylko kolorem (`tooLong`); focus na polach to `focus:outline-none`, nie token `--ring`.
- **Zakres:** `bg-cosmic` jest używany w 7 miejscach (landing, auth, dashboard) — zostaje globalnym tokenem; ta zmiana dotyka tylko widoku `/dashboard`.
- **Do decyzji uczestnika:** dodanie komponentów shadcn (`npx shadcn@latest add textarea checkbox alert`) — to dodanie zależności/komponentów do repo.
