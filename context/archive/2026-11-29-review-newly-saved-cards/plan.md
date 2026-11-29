# Powtarzanie fiszki zaraz po zapisie Implementation Plan

## Overview

Po udanym zapisie fiszek komunikat „Zapisano fiszek: N." dostaje drugi link, „Powtórz teraz", prowadzący do istniejącej sesji powtórki `/dashboard/review`. Realizuje FR-012 / US-02 (roadmapa S-09) bez zmian w API, bazie i stronie powtórek.

## Current State Analysis

- Nowo zapisana fiszka jest już „po terminie" w chwili zapisu: `POST /api/flashcards` wstawia tylko `front`/`back` (`src/pages/api/flashcards/index.ts:47`), a `due_at` ma `default now()` (`supabase/migrations/20261129120000_add_flashcards_due_at.sql:12`).
- Strona powtórek wybiera fiszki warunkiem `due_at <= now` liczonym przy każdym żądaniu SSR, sortuje po `due_at`, a potem `created_at`, rosnąco, bez `limit` (`src/pages/dashboard/review.astro:10,14-20`). Na sprawdzonych ścieżkach nic nie wyklucza nowej fiszki (research.md).
- Brakuje wyłącznie przejścia: po zapisie `FlashcardGenerator.tsx:50-57` pokazuje jeden link, do `/dashboard/flashcards`. Hook ustawia status `"saved"` i nie nawiguje (`src/components/hooks/useFlashcardGenerator.ts:62-65`).

## Desired End State

Po zapisie fiszek użytkownik widzi komunikat z dwoma linkami: „Zobacz Moje fiszki" (bez zmian) i „Powtórz teraz" (`/dashboard/review`). Po kliknięciu trafia do zwykłej sesji powtórki z pełną kolejką fiszek po terminie; nowo zapisane fiszki są w niej obecne. Weryfikacja: ręczne przejście zapis → powtórka oraz `npm run lint` i `npm run build`.

### Key Discoveries:

- Termin powtórki jest własnością bazy (default), więc zapis nie wymaga zmian (`index.ts:47`, migracja `...add_flashcards_due_at.sql:12`).
- Kolejka jest czytana tylko przy ładowaniu SSR (`review.astro:10`), więc „powtórz teraz" to zwykła nawigacja (link), nie stan wyspy React.
- Konwencja linku w komunikacie: `<a href=... className="underline">` (`FlashcardGenerator.tsx:53`).

## What We're NOT Doing

- Brak filtra „tylko właśnie zapisane" i zmiany kolejności „nowe najpierw" — decyzja użytkownika: pełna kolejka zaległych; przy zaległych starszych fiszkach nowe będą na jej końcu. Zmiana POST/review byłaby osobną zmianą.
- Brak automatycznego przekierowania po zapisie — decyzja użytkownika: link, aby zachować potwierdzenie zapisu i możliwość generowania dalej (S-03 bez zmian).
- Brak limitu sesji (`.limit(N)`) — decyzja użytkownika; zgodnie z zaakceptowanym wcześniej F4 (`context/archive/2026-11-29-review-due-cards/reviews/impl-review.md:72-80`).
- Brak zmian w `src/pages/api/flashcards/index.ts`, migracjach, `review.astro`, `ReviewSession.tsx` i `src/types.ts`.

## Implementation Approach

Jedna zmiana UI w komponencie React, który już renderuje komunikat po zapisie. Link prowadzi do ścieżki chronionej przez `/dashboard` w middleware, więc nie zmienia modelu dostępu.

## Phase 1: Link „Powtórz teraz" po zapisie

### Overview

Dodanie drugiego linku w komunikacie sukcesu zapisu.

### Changes Required:

#### 1. Komunikat po zapisie

**File**: `src/components/FlashcardGenerator.tsx`

**Intent**: Obok istniejącego linku „Zobacz Moje fiszki" dodać link „Powtórz teraz", aby użytkownik mógł od razu przejść do powtórki zapisanych fiszek.

**Contract**: W bloku `status === "saved"` (`FlashcardGenerator.tsx:50-57`) komunikat zawiera dwa linki: istniejący `href="/dashboard/flashcards"` oraz nowy `href="/dashboard/review"` z tekstem „Powtórz teraz", w tym samym stylu (`className="underline"`), rozdzielone widocznym separatorem. Pozostałe elementy, w tym `role="status"` i licznik `savedCount`, bez zmian.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Build passes: `npm run build`
- Type check passes: `npx astro check`

#### Manual Verification:

- Po zapisie wybranych propozycji komunikat pokazuje „Zobacz Moje fiszki" i „Powtórz teraz"
- Kliknięcie „Powtórz teraz" otwiera `/dashboard/review` z sesją zawierającą nowo zapisane fiszki (przy zaległych starszych fiszkach są na końcu kolejki)
- „Zobacz Moje fiszki" działa jak dotąd, a zapis (S-03) nie zmienił zachowania: błąd zapisu nadal pokazuje alert i nie pokazuje linków
- Konto bez zaległych starszych fiszek: sesja zaczyna się od właśnie zapisanej fiszki

**Implementation Note**: Po zakończeniu fazy i przejściu weryfikacji automatycznej zatrzymaj się na ręczne potwierdzenie przez człowieka. Odpowiadające punktom `- [ ]` pola wyboru są w sekcji `## Progress` na dole planu.

---

## Testing Strategy

### Unit Tests:

- Brak: w repozytorium nie ma testów komponentów UI; zmiana to dodanie linku w JSX. `npm run smoke` nie obejmuje tego komunikatu i według CLAUDE.md jest wymagany po aktualizacji zależności, których ta zmiana nie dotyczy.

### Integration Tests:

- Brak nowych; API i baza nie są zmieniane.

### Manual Testing Steps:

1. Zaloguj się, wklej tekst, wygeneruj propozycje, zaznacz kilka i zapisz.
2. Sprawdź dwa linki w komunikacie i kliknij „Powtórz teraz".
3. Na `/dashboard/review` odsłoń odpowiedź i oceń nową fiszkę — przejdzie normalnie, bo ma `due_at <= now`.
4. Wróć i sprawdź „Zobacz Moje fiszki".

## Performance Considerations

Brak nowych zapytań. Kolejka pozostaje bez limitu (zaakceptowane F4); po zapisie do 50 fiszek naraz może być długa.

## Migration Notes

Nie dotyczy: brak zmian schematu ani danych.

## References

- Related research: `context/changes/review-newly-saved-cards/research.md`
- Roadmap: `context/foundation/roadmap.md:175-185` (S-09)
- PRD: `context/foundation/prd-v2.md:69` (FR-012)
- Similar link pattern: `src/components/FlashcardGenerator.tsx:53`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Link „Powtórz teraz" po zapisie

#### Automated

- [x] 1.1 Linting passes: `npm run lint` — 2b74a53
- [x] 1.2 Build passes: `npm run build` — 2b74a53
- [x] 1.3 Type check passes: `npx astro check` — 2b74a53

#### Manual

- [x] 1.4 Po zapisie wybranych propozycji komunikat pokazuje „Zobacz Moje fiszki" i „Powtórz teraz" — 2b74a53
- [x] 1.5 Kliknięcie „Powtórz teraz" otwiera `/dashboard/review` z sesją zawierającą nowo zapisane fiszki (przy zaległych starszych fiszkach są na końcu kolejki) — 2b74a53
- [x] 1.6 „Zobacz Moje fiszki" działa jak dotąd, a błąd zapisu nadal pokazuje alert i nie pokazuje linków — 2b74a53
- [x] 1.7 Konto bez zaległych starszych fiszek: sesja zaczyna się od właśnie zapisanej fiszki — 2b74a53
