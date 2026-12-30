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

## Zestaw narzędzi AI 10xDevs — moduł 5, lekcja 5 (agenci asynchroniczni i zdalni)

Deleguj ograniczoną, zaplanowaną zmianę i wróć, aby ją przejrzeć. Kontrola nie znika; przenosi się do kontraktu zadania, konfiguracji sandboxa i końcowego przeglądu.

```
/10x-plan -> /goal + /10x-goal-implement (interactive or claude -p) -> review the commits and the manual checklist
```

### Router zadań — od czego zacząć

| Umiejętność | Użyj jej, gdy |
| --- | --- |
| `/10x-goal-implement <change-id>` | Zatwierdzony `context/changes/<id>/plan.md` powinien zostać wykonany bez nadzoru. Połącz go z `/goal <condition>`; zapisuje commit po każdej zielonej fazie i kończy się oczekującymi ręcznymi kontrolami. |
| `/10x-implement` | Chcesz samodzielnie kierować każdą fazą. |

### Twarde zasady

- **Deleguj wyłącznie zaplanowaną pracę.** Brak zatwierdzonego `plan.md` oznacza brak działania bez nadzoru.
- **Ogranicz każde uruchomienie.** Warunek `/goal` określa stan końcowy i limit tur.
- **Zielone uruchomienie nie oznacza ukończonej zmiany.** Przejrzyj commity i wykonaj ręczną checklistę przed mergowaniem.
- **Przyznaj sandboxowi tylko te sekrety i dostęp do sieci, których zadanie potrzebuje.**
- **Monitoruj równoległe i zdalne uruchomienia w jednym miejscu.** Uruchamiaj każdą sesję bez nadzoru w osobnym obszarze roboczym herdr, aby widzieć, którzy agenci pracują, są zablokowani lub skończyli, oraz interweniować z przeglądarki (konfiguracja w M2L6 Deep Dive).

<!-- END @przeprogramowani/10x-cli -->
