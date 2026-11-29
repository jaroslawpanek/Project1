---
date: 2026-11-29T17:13:39+01:00
researcher: Jarosław Panek
git_commit: 50c1071bc7e668d6c0bdf7af364e18b0858f31c1
branch: main
repository: Project1 (10xdevs-exercise/m1l1)
topic: "review-newly-saved-cards (S-09, FR-012): co potrzeba, by powtarzać fiszkę zaraz po zapisie"
tags: [research, codebase, flashcards, review-session, save-flow, due_at]
status: complete
last_updated: 2026-11-29
last_updated_by: Jarosław Panek
---

# Research: Powtarzanie fiszki zaraz po zapisie (S-09)

**Date**: 2026-11-29T17:13:39+01:00
**Git Commit**: 50c1071bc7e668d6c0bdf7af364e18b0858f31c1 (working tree czyste w chwili startu)
**Branch**: main

## Research Question

Pytanie wyprowadzone z roadmapy (`context/foundation/roadmap.md:175-185`, S-09) i PRD v2 FR-012 (`prd-v2.md:69`): jak dziś zapisywana jest fiszka, co wyznacza jej termin powtórki i co musiałoby się zmienić, aby użytkownik mógł powtarzać fiszkę od razu po zapisie, bez naruszania S-03.

## Summary

- Na sprawdzonej ścieżce zapisu (`POST /api/flashcards`) świeżo zapisana fiszka jest już „do powtórki teraz": insert przekazuje tylko `front`/`back` (`src/pages/api/flashcards/index.ts:47`), a kolumna `due_at` ma `default now()` (`supabase/migrations/20261129120000_add_flashcards_due_at.sql:12`).
- Strona powtórek wybiera fiszki warunkiem `due_at <= now` obliczonym przy każdym żądaniu SSR (`src/pages/dashboard/review.astro:18`). Na sprawdzonych ścieżkach (migracje, review.astro, rate.ts) nie znaleziono flagi ani filtra wykluczającego nową fiszkę.
- Brakuje wyłącznie przejścia z zapisu do powtórek: komunikat po zapisie ma jeden link, do „Moje fiszki" (`src/components/FlashcardGenerator.tsx:52-53`).
- Kolejka na `/dashboard/review` zawiera wszystkie fiszki po terminie, posortowane po `due_at` rosnąco (`review.astro:19`), więc starsze zaległe fiszki mogą poprzedzać świeżo zapisane. Czy to spełnia FR-012, jest decyzją produktową, nie faktem z kodu.
- Minimalna zmiana wymaga tylko UI (link/CTA lub przekierowanie); API i DB nie wymagają zmian, jeśli akceptowana jest pełna kolejka. Ograniczenie do „tylko nowo zapisanych" wymagałoby zwrotu identyfikatorów z POST i filtra w kolejce.

## Detailed Findings

### Przepływ zapisu (S-03)

- Hook `save` wysyła `POST /api/flashcards` z `{ flashcards: [{front, back}] }` (`src/components/hooks/useFlashcardGenerator.ts:47-56`).
- Po sukcesie ustawia `savedCount`, czyści propozycje i tekst, status `"saved"` (`useFlashcardGenerator.ts:62-65`); brak nawigacji. Odpowiedź nie jest odczytywana.
- Serwer: walidacja zod (1–50 elementów, `front` ≤ 1000, `back` ≤ 2000 znaków; wg raportu pracownika `index.ts:9-19`, nieweryfikowane osobno), 401 bez użytkownika, `insert` bez `.select()` (`index.ts:47`), zwrot `{ saved: count }` (`src/types.ts:22-24`, wg raportu).
- Klient nie może ustawić `due_at` tą ścieżką: schemat zod zawiera tylko `front`/`back` (zod domyślnie usuwa nieznane klucze) — wnioskowane z raportu, nie z uruchomienia.

### Schemat i RLS

- `due_at timestamptz not null default now()` + indeks `(user_id, due_at)` (`20261129120000_add_flashcards_due_at.sql:12,17-18`); CHECK skończoności (`20261129130000_flashcards_due_at_finite.sql:9-11`).
- Stan SM-2 domyślnie 0 / 2.5 / 0 (`20261129140000_add_flashcards_review_state.sql:14-20`) — poprawny stan „nowej" fiszki.
- RLS: polityki owner-only dla select/insert/update/delete (`20261123120000_create_flashcards.sql:40-69`); grant na tabelę dla `authenticated` (`20261123180000_grant_flashcards_privileges.sql:9`). W 5 plikach migracji nie ma kolumny typu status/draft/suspended.

### Sesja powtórki (S-07/S-08)

- Kolejka: `select("id, front, back").lte("due_at", nowIso).order("due_at").order("created_at")`, bez `limit`, z `nowIso` liczonym raz na żądanie (`review.astro:10,17-20`). Czytana tylko przy ładowaniu SSR; hook nie odświeża (wg raportu `useReviewSession.ts:5-8`).
- Pusta kolejka: dwa stany (przyszła fiszka / brak fiszek), `review.astro:27-38` (zapytanie „upcoming") i dalej wg raportu.
- Ocena: `rate.ts` zwraca 409, gdy `due_at > now` (wg raportu `rate.ts:75-79`), więc nowa fiszka jest oceniana normalnie; `scheduleReview` (SM-2) w `src/lib/services/review-scheduler.ts:25-44`.
- Wejścia do `/dashboard/review`: linki nawigacyjne w `dashboard.astro:22` i `flashcards.astro:22` (wg raportu); brak z ekranu po zapisie.

## Code References

- `src/components/FlashcardGenerator.tsx:50-57` — komunikat po zapisie, jedyny link do „Moje fiszki"
- `src/components/hooks/useFlashcardGenerator.ts:47-65` — zapis i stan `saved`
- `src/pages/api/flashcards/index.ts:47` — insert tylko front/back
- `supabase/migrations/20261129120000_add_flashcards_due_at.sql:12` — default `now()`
- `src/pages/dashboard/review.astro:17-20` — zapytanie o kolejkę
- `src/pages/api/flashcards/rate.ts` — ocena, 409 dla nie-po-terminie
- `src/lib/services/review-scheduler.ts:25-44` — SM-2

## Architecture Insights

- Termin powtórki jest własnością bazy (default), nie logiki zapisu; nowa funkcja nie dotyka kontraktu POST.
- Kolejka jest renderowana serwerowo przy wejściu na stronę; „powtórz teraz" = nawigacja/przeładowanie, nie push stanu do wyspy React.
- Konwencje projektu (CLAUDE.md): React tylko dla interaktywności, `cn()` do klas, Astro dla treści statycznych.

## Historical Context (from prior changes)

- Decyzja 2026-11-25: wcześniej zapisane fiszki mają pierwszy termin „teraz" (`roadmap.md:157`) — potwierdzone: cytowana w archiwalnych planach.
- Oba archiwalne plany jawnie wyłączają S-09 z zakresu: `context/archive/2026-11-29-review-due-cards/plan.md:35`, `context/archive/2026-11-29-rate-and-reschedule-cards/plan.md:35` (wg raportu). Nic nie zaprojektowano dla S-09.
- Znalezisko F4 (`review-due-cards/reviews/impl-review.md:72-80`): brak limitu zapytania zaakceptowany; cichy limit `max_rows` 1000 — powiązane z ryzykiem S-09 (długa kolejka po zapisie wielu fiszek). Częściowo poparte: nie zweryfikowano wartości `max_rows` w `supabase/config.toml`.
- F3 (client-writable `due_at`): naprawione inaczej (CHECK skończoności); lokalnie zastosowane, stan zdalny niezweryfikowany. W S-08 faktycznie zaakceptowane: `rate.ts` zapisuje przez klienta RLS.
- `context/foundation/lessons.md`: jedna lekcja (GRANT w migracjach tworzących tabele) — nie dotyczy S-09, o ile nie powstanie nowa tabela.

## Related Research

- `context/archive/2026-11-29-review-due-cards/research.md`
- `context/archive/2026-11-29-rate-and-reschedule-cards/research.md`

## Open Questions

1. **Zakres kolejki po zapisie**: pełna kolejka zaległych (zero zmian backendu) czy tylko właśnie zapisane fiszki (wymaga identyfikatorów z POST i filtra)? Decyzja produktowa; roadmapa ma `Unknowns: —`.
2. **Forma przejścia**: link/CTA obok „Zobacz Moje fiszki" czy automatyczne przekierowanie po zapisie.
3. **Długa kolejka po zapisie do 50 fiszek naraz** (limit zapisu wg `index.ts:9-19`): czy potrzebny limit sesji (powiązane z F4).
4. Nieprzeprowadzone: uruchomienie aplikacji, zapytania do żywej bazy, weryfikacja zdalnych migracji, odczyt `scripts/test-rls.mjs`/smoke pod kątem założeń o liczbie fiszek po terminie.
