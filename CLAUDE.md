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

## Zestaw narzędzi AI 10xDevs - Moduł 4, Lekcja 5 (Modernizacja DDD)

Ujawnij domenę, której kod legacy nigdy nie nazwał, a następnie użyj jej jako danych wejściowych do kolejnego cyklu.

```
domain distillation -> invariant aggregate / anti-corruption layer -> /10x-shape -> /10x-roadmap -> /10x-research -> /10x-plan
```

### Router zadań - Od czego zacząć

| Umiejętność / prompt | Użyj, gdy |
| --- | --- |
| `/10x-domain-distillation` | Jednorazowa mapa domeny. Zapisuje wszechobecny język wraz z jego źródłami, poddomenami Core/Supporting/Generic, niezmiennikami oraz informacją, czy kod je egzekwuje, rozbieżnościami między modelem a kodem i rankingiem „napraw najpierw” do `context/domain/domain-distillation.md`, a także `context/domain/glossary.md`. Użyj `--replace`, aby odświeżyć; poprzednie uruchomienie trafia do `context/archive/`. |
| `m4l5-1-domain-distillation` | Ta sama destylacja jako pojedynczy prompt, wykonywana krok po kroku. |
| `m4l5-2-invariant-aggregate-refactor` | Kluczowa reguła biznesowa jest egzekwowana w wielu miejscach albo wcale. Planuje agregat strażniczy, który jest jej właścicielem. |
| `m4l5-3-anti-corruption-layer` | Zewnętrzna zależność przenika do domeny. Planuje wokół niej warstwę Anti-Corruption Layer. |
| `/10x-shape` -> `/10x-roadmap` -> `/10x-research` -> `/10x-plan` | Przekazywanie artefaktów `context/domain/` do kolejnego cyklu. |

### Twarde zasady

- **Odkrywaj domenę; nie zakładaj jej.** Zacznij bez nazw encji, agregatów ani ścieżek i wskaż, skąd pochodzi każdy termin (z dokumentu lub kodu).
- **Twórz mapę albo plan, nie kod.** Te artefakty nie modyfikują kodu produkcyjnego; zmiana następuje później przez `/10x-plan` -> `/10x-implement`.
- **Używaj terminów ze słownika.** Gdy istnieje `context/domain/glossary.md`, używaj jego terminów w kodzie, planach i rozmowach oraz unikaj nazw oznaczonych przez niego jako „don't call it”.

<!-- END @przeprogramowani/10x-cli -->
