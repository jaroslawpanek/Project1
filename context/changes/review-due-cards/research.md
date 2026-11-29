---
date: 2026-11-29T12:00:23+01:00
researcher: Claude Sonnet 5.5
git_commit: e379f3566ca83bc4e7cc1b7e1abed51325c38785
branch: main
repository: m1l1 (remote: jaroslawpanek/Project1)
topic: "review-due-cards: jak zaimplementować sesję powtórki i jakich bibliotek użyć"
tags: [research, codebase, flashcards, spaced-repetition, supabase, astro, ts-fsrs, sm-2]
status: complete
last_updated: 2026-11-29
last_updated_by: Claude Sonnet 5.5
---

# Research: review-due-cards — jak zaimplementować funkcjonalność i jakich bibliotek użyć

**Date**: 2026-11-29T12:00:23+01:00
**Researcher**: Claude Sonnet 5.5
**Git Commit**: e379f3566ca83bc4e7cc1b7e1abed51325c38785 (working tree z niezatwierdzonymi zmianami w roadmapie, shape-notes, prd-v2)
**Branch**: main
**Repository**: m1l1

## Research Question

Jak zaimplementować funkcjonalność `review-due-cards` (roadmap S-07) i jakich bibliotek użyć?

## Summary

- **Dane**: w tabeli `public.flashcards` nie ma żadnej kolumny terminu ani harmonogramu (kolumny: `id, user_id, front, back, created_at, updated_at`; `supabase/migrations/20261123120000_create_flashcards.sql:8-15`). Potrzebna jest nowa migracja. Istniejące polityki RLS i table-level GRANT obejmują UPDATE dla `authenticated`, więc dodanie kolumn nie wymaga nowych polityk ani GRANT (`20261123120000_create_flashcards.sql:43-69`, `20261123180000_grant_flashcards_privileges.sql:9`).
- **Wzorzec w kodzie**: odczyty list idą przez Astro SSR z klientem użytkownika bez filtra właściciela (RLS jest jedyną barierą), a mutacje przez API routes z zod i sprawdzeniem `context.locals.user` (`src/pages/dashboard/flashcards.astro:7-11`, `src/pages/api/flashcards/index.ts:31-91`). Strona `/dashboard/review` byłaby chroniona automatycznie, bo `PROTECTED_ROUTES = ["/dashboard"]` dopasowuje przez `startsWith` (`src/middleware.ts:4,18`).
- **Biblioteki** (w `package.json` nie ma żadnej biblioteki SRS; w sprawdzonych plikach `context/` brak decyzji o bibliotece, jest tylko decyzja „prosty algorytm typu SM-2”):
  1. **Własny SM-2 w `src/lib/services/`** — bez nowej zależności, zgodne z decyzją PRD v2. Rekomendowane dla S-07/S-08.
  2. **`ts-fsrs` 6.0.1** (MIT, `engines.node >=24`) — natywnie cztery oceny Again/Hard/Good/Easy, ale to FSRS, a nie SM-2, więc wymaga zmiany decyzji użytkownika.
  3. **`supermemo` 2.0.23** — SM-2, ale oceny 0–5 (nie cztery), ostatnia publikacja 2025-03-20; wymaga własnego mapowania ocen, więc zysk względem własnych kilkunastu linii jest niewielki.
- **Zakres S-07 vs S-08**: roadmapa ogranicza S-07 do wyświetlenia fiszek po terminie i odsłonięcia odpowiedzi; ocena i przesunięcie terminu są w S-08 (`context/foundation/roadmap.md:147-171`). Kolumna terminu musi jednak powstać już w S-07 (`roadmap.md:71`, `roadmap.md:157`).

## Detailed Findings

### Model danych i migracje

- `flashcards`: `id uuid pk`, `user_id uuid default auth.uid()`, `front`, `back`, `created_at`, `updated_at`. Jedyny indeks to `(user_id, created_at desc)` (`20261123120000_create_flashcards.sql:8-15,20-21`). Zapytanie „po terminie” będzie potrzebowało nowego indeksu `(user_id, due_at)` (wniosek, nie obserwacja).
- Trigger `flashcards_set_updated_at` działa przed każdym UPDATE, więc każda aktualizacja stanu powtórki zmieni też `updated_at` (`20261123120000_create_flashcards.sql:24-37`).
- RLS włączone; osobne polityki select/insert/update/delete dla `authenticated` (`(select auth.uid()) = user_id`, update ma using i with check) oraz jawne polityki deny dla `anon` (`20261123120000_create_flashcards.sql:40-95`).
- GRANT: `select, insert, update, delete` na tabeli dla `authenticated` (`20261123180000_grant_flashcards_privileges.sql:9`). Reguła z `context/foundation/lessons.md:5-10` dotyczy migracji tworzących tabelę; ALTER istniejącej tabeli jej nie wyzwala (wniosek), ale po `supabase db push --linked` warto zweryfikować to na hostowanym projekcie.
- Decyzja z roadmapy: wszystkie wcześniej zapisane fiszki mają pierwszy termin „teraz” (`roadmap.md:157`). Realizuje to `due_at timestamptz not null default now()` dodane przez `ALTER TABLE ... ADD COLUMN` (istniejące wiersze dostają wartość domyślną w chwili migracji) — wniosek z semantyki PostgreSQL, nie z kodu repo.
- Wdrożenie: migracje na produkcję przez `supabase db push --linked` (krok ręczny, człowiek), a rollback Workera nie cofa migracji, więc migracja musi być wstecznie zgodna z poprzednim Workerem (`context/deployment/deploy-plan.md:46`). Kolumna z wartością domyślną spełnia ten warunek (wniosek).

### API i autoryzacja

- Istniejące trasy: `src/pages/api/flashcards/index.ts` (POST zapis, DELETE usuwanie) i `generate.ts` (POST). Nie ma GET, PATCH ani trasy `[id]` (listing katalogu `src/pages/api/flashcards/`: `generate.ts`, `index.ts`).
- Każdy handler sam sprawdza `context.locals.user` i zwraca 401; middleware chroni tylko strony, nie `/api/*` (`src/middleware.ts:4-22`, `index.ts:32-34,56-58`).
- Wzorzec: `export const prerender = false` (`index.ts:7`), schemat zod na poziomie modułu, `safeParse(await request.json().catch(() => null))`, 400 z `issues[0].message`, błędy Supabase mapowane na ogólny polski komunikat 500 (`index.ts:36-50`). DELETE dodatkowo sprawdza Origin (403) i Content-Type (400) (`index.ts:60-67`); POST tego nie robi. W `astro.config.mjs` nie ma ustawienia `security.checkOrigin` (grep po `checkOrigin|security`: brak trafień), więc ochrona CSRF dla nowej mutacji (S-08) wymaga decyzji w planie.
- Klient Supabase: `createClient(headers, cookies)` z `src/lib/supabase.ts` działa jako użytkownik, więc RLS obowiązuje (`supabase.ts:5-21`, wg raportu agenta; plik nie był czytany bezpośrednio).
- Typy: `FlashcardDto {id, front, back}` bez pól terminu (`src/types.ts:15-17`); nie ma wygenerowanych typów `Database`.

### Warstwa serwisowa

- Jedyny serwis to `src/lib/services/flashcard-generator.ts` (funkcja bez klienta Supabase); dostęp do bazy jest inline w trasach i stronie .astro. Nowy serwis `src/lib/services/review.ts` z czystym algorytmem planowania zgadza się z konwencją CLAUDE.md („logika biznesowa w `src/lib/services/`”).

### UI

- Strona „Moje fiszki” pobiera dane we frontmatter Astro i przekazuje `initialCards` do wyspy React `FlashcardList client:load` (`src/pages/dashboard/flashcards.astro:7-11,32`). `src/pages/dashboard/` zawiera tylko `flashcards.astro`; nowa `review.astro` mogłaby skopiować tę strukturę.
- Linki nawigacyjne są pisane ręcznie na stronach: `dashboard.astro:19` i `flashcards.astro:21`; `Topbar.astro:10` linkuje tylko „Dashboard” i wylogowanie.
- Wyspy React używają hooków w `src/components/hooks/` (`useFlashcardList.ts:13-81`): stan statusu, `fetch`, `readError` z `@/lib/read-error`, polskie komunikaty błędów.
- shadcn/ui: zainstalowany jest tylko `src/components/ui/button.tsx`; nowe komponenty przez `npx shadcn@latest add <name>` (CLAUDE.md). Odsłonięcie odpowiedzi nie wymaga biblioteki — wystarczy stan `revealed` w hooku (wniosek).

### Biblioteki — porównanie

| Opcja | Co daje | Zgodność z wymaganiami | Ryzyko |
|---|---|---|---|
| Własny SM-2 (`src/lib/services/`) | funkcja `(stan, ocena) -> (stan, due_at)` | zgodna z decyzją „prosty SM-2”; cztery oceny mapowane na jakość 0–5 samodzielnie | trzeba napisać testy; w repo nie ma frameworka testowego |
| `ts-fsrs` 6.0.1 | `createEmptyCard`, `fsrs().next(card, now, Rating.Good)`; cztery oceny natywnie; pola karty: `due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, state, last_review` | inny algorytm niż SM-2 (decyzja użytkownika, `shape-notes.md:20-26`); `engines.node >=24` | lokalny Node w tej sesji to v22.21.1, a `.nvmrc` i CI mają 26 — instalacja lokalnie na 22 może ostrzegać; więcej kolumn (9–10) |
| `supermemo` 2.0.23 | `supermemo(item, grade 0–5)` -> `{interval, repetition, efactor}` | SM-2, ale 6 ocen zamiast 4; ostatnia publikacja 2025-03-20 | mapowanie ocen własne, więc zysk mały |

- Opis SM-2 z biblioteki `supermemo` (dokumentacja Context7 `/viendinhcom/supermemo`): dla oceny ≥3 interwał to 1 dzień, potem 6 dni, potem `round(interval * efactor)`; dla oceny <3 reset do 1 dnia i `repetition = 0`; `efactor` ma minimum 1.3 i start 2.5.
- `ts-fsrs` (dokumentacja Context7 `/open-spaced-repetition/ts-fsrs`): `next()` rzuca `FSRSValidationError` dla `Rating.Manual` (0); domyślnie `enable_short_term: true` z krokami nauki `['1m','10m']`, co daje terminy w minutach, a nie tylko w dniach (do rozważenia, jeśli „termin” ma być dniem kalendarzowym).

## Code References

- `supabase/migrations/20261123120000_create_flashcards.sql:8-15` — definicja tabeli (brak kolumn harmonogramu)
- `supabase/migrations/20261123120000_create_flashcards.sql:40-95` — RLS i polityki
- `supabase/migrations/20261123180000_grant_flashcards_privileges.sql:9` — GRANT dla `authenticated`
- `src/middleware.ts:4,12,18` — `PROTECTED_ROUTES`, `getUser()`, dopasowanie `startsWith`
- `src/pages/api/flashcards/index.ts:7,31-91` — wzorzec trasy API (POST/DELETE, zod, Origin)
- `src/pages/dashboard/flashcards.astro:7-11,32` — odczyt SSR i wyspa React
- `src/pages/dashboard.astro:19` — ręczny link nawigacyjny
- `src/components/hooks/useFlashcardList.ts:13-81` — wzorzec hooka z `fetch`
- `src/types.ts:15-17` — `FlashcardDto`
- `src/lib/services/flashcard-generator.ts` — jedyny istniejący serwis
- `scripts/smoke.mjs`, `scripts/test-rls.mjs` — istniejące kontrole smoke i RLS

## Architecture Insights

- RLS jest jedyną barierą izolacji (aplikacja nie filtruje po `user_id`); zweryfikowano to na produkcji w S-06 (`context/archive/2026-11-24-verify-card-isolation/plan-brief.md`). Nowe odczyty i aktualizacje powinny trzymać ten styl, a `scripts/test-rls.mjs` warto rozszerzyć o nowe kolumny/trasy (wniosek).
- Testy w repo to `npm run smoke` (`scripts/smoke.mjs`, tabela kroków z trybami `all|readonly|write`) i `scripts/test-rls.mjs`; frameworka jednostkowego brak. Czysta funkcja algorytmu byłaby testowalna skryptem Node bez nowej zależności (wniosek).

## Historical Context (from prior changes)

- `context/foundation/prd-v2.md:81-87` — reguła: SR na podstawie oceny w czterech stopniach, „prosty algorytm typu SM-2”, termin własny dla każdej fiszki.
- `context/foundation/shape-notes.md:20-26` — sesja zawiera wyłącznie fiszki po terminie, bez dziennego limitu.
- `context/foundation/roadmap.md:147-158` — S-07: tylko wyświetlenie i odsłonięcie; `:160-172` — S-08: ocena i przesunięcie terminu.
- `context/archive/2026-11-24-delete-flashcards/plan-brief.md` — wzorzec jednego endpointu, twardy delete, 404 przy 0 usuniętych wierszy.
- `context/archive/2026-11-24-review-delete-flashcards/follow-ups/review-fixes.md` — utwardzenie DELETE (Origin, Content-Type) i wydzielenie `readError`.
- Decyzji o konkretnej bibliotece SRS w sprawdzonych plikach `context/` nie znaleziono (grep po fsrs/sm-2: trafienia tylko w prd-v2, roadmap, shape-notes).

## Related Research

Brak w `context/changes/**` i `context/archive/**` dotyczącego powtórek (nie czytano pełnych plan.md zarchiwizowanych zmian, tylko plan-briefy i follow-upy).

## Open Questions

1. **Zakres S-07**: czy w S-07 powstaje tylko kolumna `due_at` (bez ocen), a kolumny SM-2 (interwał, efactor, repetycje) dochodzą migracją w S-08? Wniosek: tak, bo S-08 zależy od S-07, a dodanie kolumn jest wstecznie zgodne; do potwierdzenia w `/10x-plan`.
2. **Wybór algorytmu/biblioteki** — decyzja użytkownika to „typ SM-2”; czy utrzymać własny SM-2, czy świadomie zmienić na FSRS (`ts-fsrs`)? Wpływa na kształt migracji S-07/S-08.
3. **Pusta kolejka** — co widzi użytkownik (`prd-v2.md:104`, `roadmap.md:156`); nierozstrzygnięte.
4. **Pominięte dni** w harmonogramie (`roadmap.md:169`) — dotyczy S-08.
5. **CSRF dla nowych mutacji** — w `astro.config.mjs` brak `security.checkOrigin`; DELETE ma ręczną kontrolę Origin, POST nie.
6. **Strefa czasowa „terminu”** — czy termin liczony jest co do sekundy (`timestamptz`), czy do dnia kalendarzowego; nie rozstrzygnięto w PRD.
7. **Niezweryfikowane**: `src/lib/supabase.ts` znany z raportu agenta; `.github/workflows/ci.yml` i `global.css` nie były czytane; stan migracji na hostowanym projekcie nie był sprawdzany.
