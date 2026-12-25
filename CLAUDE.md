## Reguły projektu

Komendy: `package.json` (skrypty) i `README.md`. Node: `.nvmrc`. Zmienne środowiskowe: `.env.example`.

### Konwencje

- **Archiwum**: umiejętności nie zapisują do `context/archive/`. Zarchiwizowane zmiany są niezmienne; jeśli ścieżka docelowa zaczyna się od `context/archive/`, przerwij z komunikatem: „Ta zmiana jest zarchiwizowana. Zamiast tego otwórz nową zmianę za pomocą `/10x-new`.”
- **Komponenty**: Astro dla treści statycznych i layoutu; React tylko tam, gdzie potrzebna jest interaktywność. Bez dyrektyw Next.js (`"use client"` itp.). Hooki w `src/components/hooks/`.
- **Klasy Tailwind**: warunkowe i łączone przez `cn()` z `@/lib/utils`; nie sklejaj stringów ręcznie.
- **shadcn/ui**: komponenty w `src/components/ui/`, styl „new-york”; nowe dodawaj przez `npx shadcn@latest add [name]`.
- **API routes**: eksporty `GET`/`POST` wielkimi literami, `export const prerender = false`, walidacja wejścia przez zod.
- **Supabase**: migracje w `supabase/migrations/` jako `YYYYMMDDHHmmss_short_description.sql`. Na każdej nowej tabeli włącz RLS z politykami osobno dla operacji i ról (dane fiszek są per użytkownik).
- **Auth**: klient w `src/lib/supabase.ts`, ochrona tras w `src/middleware.ts` (lista `PROTECTED_ROUTES`).
- **Miejsca kodu**: serwisy i helpery w `src/lib/` (logika biznesowa w `src/lib/services/`), współdzielone typy (encje, DTO) w `src/types.ts`.
- **Testy**: `npm run smoke` uruchamiaj po aktualizacji zależności.
- **Wdrożenie**: Cloudflare Workers, wyłącznie `npx wrangler deploy`. Nie używaj `wrangler pages ...`. Wdrożenie na produkcję, rotację sekretów i usuwanie zasobów zatwierdza człowiek. Plan: `context/deployment/deploy-plan.md`.

### UI: tokeny i komponenty

- **Tokeny**: kolory, promienie i odstępy pochodzą z `src/styles/global.css` (`:root` / `.dark` → `@theme inline`). W widokach używaj klas ról (`bg-card`, `text-muted-foreground`, `border-border`, `text-destructive`, `ring-ring`). Bez literalnych kolorów, klas palety (`bg-blue-500`) i wartości arbitralnych (`p-[13px]`). Ciemny motyw „cosmic” działa przez `class="dark"` w `src/components/DashboardPanel.astro`.
- **Komponenty**: przed utworzeniem komponentu sprawdź `src/components/ui/`; brakujący dodaj przez `npx shadcn@latest add [name]` (bez ponownego `shadcn init`). Jeśli CLI wygeneruje `import { cn } from "cn"`, zamień na `@/lib/utils` i usuń paczkę `cn` z zależności.
- **Linki jako przyciski w `.astro`**: używaj `buttonVariants()` z `@/components/ui/button` na zwykłym `<a>`; `Button asChild` nie działa w Astro (dzieci są opakowane w `<astro-slot>`).
- **Stany widoku `/dashboard`** (default, hover, focus-visible, disabled, error, empty, loading) sprawdzaj w `src/dev/kitchen-sink.astro` (trasa `/dev/kitchen-sink`, tylko `astro dev`).
- **Kontrola**: `npm run check:ui` zgłasza literały w oczyszczonych widokach (lista `VIEW_FILES` w `scripts/check-ui-literals.mjs`); nowy oczyszczony widok dopisz do tej listy.

## Łańcuch umiejętności 10xDevs

```
/10x-init  →  /10x-shape  →  /10x-prd  →  /10x-tech-stack-selector  →  /10x-bootstrapper
```

Opis, wejścia i wyjścia każdej umiejętności są w jej `SKILL.md` w `.claude/skills/<nazwa>/`; wczytuj je dopiero przy uruchamianiu danej umiejętności. Pliki pośrednie (notatki, PRD, wybór stosu, lekcje) leżą w `context/foundation/`.
<!-- BEGIN @przeprogramowani/10x-cli -->

## Zestaw narzędzi AI 10xDevs — Moduł 5, Lekcja 3 (Przegląd kodu w CI)

Przenieś agenta przeglądu do GitHub Actions i zamień jego werdykt w bramkę merge. Oceń zmiany promptów i modeli na stałym zestawie przypadków przed ich wdrożeniem.

```
m5l3-requirements -> /10x-new -> /10x-research -> /10x-plan -> review.yml + composite action -> promptfoo evals
```

### Router zadań — od czego zacząć

| Umiejętność / prompt / szablon | Użyj, gdy |
| --- | --- |
| `m5l3-requirements` + `m5l3-cicd` (prompty) | Prowadzisz badania i planujesz przepływ pracy przeglądu CI na podstawie pisemnych wymagań. |
| `m5l3-review.yml.template`, `m5l3-action.yml.template` (szablony konfiguracji) | Podłączasz recenzenta do przepływu PR: akcja kompozytowa z wejściami tytułu, treści i diffu, etykietami `ai-cr:passed` / `ai-cr:failed` oraz nieudaną kontrolą przy werdykcie `fail`. |
| `m5l3-promptfoo` (prompt) + `m5l3-promptfooconfig.yaml.template` | Porównujesz modele lub zmiany promptów na tych samych diffach za pomocą asercji is-json, llm-rubric i javascript. |
| `/10x-impl-review-ci` | Przeglądasz PR względem jego `context/changes/<id>/plan.md` w CI za pomocą Claude Code Action; szablon jego workflow znajduje się w katalogu `references/` umiejętności. |

### Twarde zasady

- **Przypinaj akcje zewnętrzne do pełnego SHA commita** z tagiem w komentarzu.
- **Bramkuj na polu werdyktu**, nigdy na swobodnym tekście wyjściowym.
- **Przekazuj wielowierszowe wartości (diffy) przez pliki lub ograniczniki heredoc**, a nie przez jednowierszowe zapisy `$GITHUB_OUTPUT`.
- **Uruchom zestaw ewaluacyjny przed zmianą promptu lub modelu przeglądu.**

<!-- END @przeprogramowani/10x-cli -->
