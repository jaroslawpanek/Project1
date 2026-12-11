---
title: "Plan refaktoru: agregat-strażnik harmonogramu karty (CardSchedule)"
created: 2026-12-11
type: refactor-plan
---

# Plan refaktoru: agregat-strażnik harmonogramu karty

Produkt tego dokumentu to plan. Kod produkcyjny nie jest zmieniany; zmiana przejdzie później przez `/10x-plan` → `/10x-implement`. Wszystkie cytaty `plik:linia` zweryfikowano w kodzie 2026-12-11 (HEAD `de62315`). Terminy pochodzą z `context/domain/glossary.md`; nowe nazwy oznaczono jako „do rejestru" (krok 5).

## Krok 0. Kontekst

**Dokumenty.** `context/foundation/prd.md` (v1, `status: draft`), `prd-v2.md` (powtórki, obowiązuje dla Core „Harmonogram powtórek"), `test-plan.md`, `README.md`, mapa `context/domain/domain-distillation.md`. Reguła biznesowa v2 (`prd-v2.md:85`): „Wejście: ocena znajomości fiszki w czterech stopniach … Wynik: termin następnej powtórki tej fiszki, własny dla każdej fiszki … Wariant planowania: prosty algorytm typu SM-2." Kryteria: `prd-v2.md:56` („Sesja zawiera wyłącznie fiszki, których termin powtórki minął"), `prd-v2.md:67` (FR-011: fiszka wraca „w terminie wyznaczonym na podstawie jego oceny").

**Stack i warstwy.** Astro 7 + React 19 na Cloudflare Workers, Supabase (Postgres + RLS), zod.

| Warstwa | Gdzie |
| --- | --- |
| UI (React) | `src/components/ReviewSession.tsx`, `src/components/hooks/useReviewSession.ts` |
| Odczyt kolejki (SSR) | `src/pages/dashboard/review.astro` |
| API | `src/pages/api/flashcards/rate.ts`, `index.ts` |
| Serwis (czysta reguła) | `src/lib/services/review-scheduler.ts` |
| Typy | `src/types.ts` |
| Persystencja | `supabase/migrations/*.sql` (RLS, GRANT, CHECK) |

Klient Supabase działa z JWT użytkownika (`src/lib/supabase.ts:6-22`); w `.env.example` jest tylko jeden klucz `SUPABASE_KEY`, nie ma klucza service-role. Konsekwencja: wszystko, co serwer robi na bazie jako użytkownik, użytkownik może zrobić sam przez Data API.

## Krok 1. Niezmienniki biznesowe

Źródła: dokumenty + kod. ID `R-xx` odpowiadają `domain-distillation.md`.

| ID | Niezmiennik | Źródło |
| --- | --- | --- |
| I-01 | Fiszki jednego użytkownika nigdy nie są widoczne ani dostępne dla innego | `prd.md:37`; RLS `20261123120000_create_flashcards.sql:43-69` |
| I-02 | Tekst źródłowy ponad limit jest odrzucany przed generowaniem | `prd.md:79`; `generate.ts:10-16` |
| I-03 | Po błędzie modelu tekst źródłowy nie ginie | `prd.md:38`; `useFlashcardGenerator.ts` (stan klienta) |
| I-04 | Odznaczona propozycja nie trafia do zapisu | `prd.md:50`; selekcja tylko w kliencie |
| I-05 | Zapis fiszek jest 1-50 par o niepustych, ograniczonych polach | `index.ts:10-20`; CHECK `20261123120000_create_flashcards.sql:11-12` |
| I-06 | Sesja zawiera wyłącznie fiszki po terminie | `prd-v2.md:56`; `review.astro:19` |
| I-07 | Termin następnej powtórki wynika z oceny i stanu SM-2 fiszki, nie z wartości podanej z zewnątrz | `prd-v2.md:85`; `test-plan.md:57` (ryzyko #4) |
| I-08 | Ocenić można tylko fiszkę po terminie | `rate.ts:82-84` |
| I-09 | Jedna ocena zmienia stan dokładnie raz (brak podwójnej oceny) | `rate.ts:96-115` |
| I-10 | Stan SM-2 mieści się w granicach (interwał ≤ 36500, łatwość 1.3-10, powtórzenia ≥ 0) | `20261129140000_add_flashcards_review_state.sql:14-20` |
| I-11 | Nowa fiszka startuje ze stanem (0, 2.5, 0) i terminem „teraz" | `20261129120000_add_flashcards_due_at.sql:12`, `20261129140000_…sql:15-19` |
| I-12 | Odpowiedź odsłonięta przed oceną | `prd-v2.md:65`; `useReviewSession.ts:28` |
| I-13 | Koszt generowania ograniczony (limit wywołań modelu) | `prd.md:79` (uzasadnienie), brak reguły w kodzie |

I-07..I-11 tworzą jeden klaster: **przejście stanu harmonogramu karty**. Dalej traktuję go jako jeden niezmiennik.

## Krok 2. Klasyfikacja i wybór #1

Skala 1-3 (3 = najwyżej). Oś (b): w ilu plikach/warstwach żyje reguła. Oś (c) odwrócona: 3 = naruszalny lub tylko deklarowany.

| Niezmiennik | (a) rdzeniowy | (b) rozsmarowanie | (c) słabość egzekucji | Uwagi |
| --- | --- | --- | --- | --- |
| I-01 własność | 2 (Supporting, ale guardrail) | 2 | 1 | RLS + testy izolacji; egzekwowany twardo w bazie |
| I-02 limit tekstu | 3 (Core Generowanie) | 1 | 1 | jedno miejsce serwera, test planowany |
| I-03 tekst nie ginie | 2 | 1 | 2 | z założenia po stronie klienta; sens: serwer nie ma stanu |
| I-04 selekcja | 3 | 1 | 2 | tylko klient, ale serwer i tak zapisuje to, co dostanie, więc „naruszenie" nikomu nie szkodzi |
| **I-07..I-11 przejście stanu harmonogramu** | **3** (Core „Harmonogram powtórek", `prd-v2.md:85`) | **3** (5 miejsc, 4 warstwy) | **3** (obejście przez Data API, pinowane testem) | wybrany |
| I-12 odsłonięcie | 1 (UX) | 1 | 2 | rekomendacja: zostaje regułą UX |
| I-13 koszt | 2 | 1 | 3 | brak reguły; to polityka operacyjna, nie niezmiennik agregatu |

**Wybór: przejście stanu harmonogramu karty (I-07..I-11).** Uzasadnienie:

1. Najbardziej rdzeniowy: cała wartość v2 to „fiszka wraca w terminie wynikającym z oceny" (`prd-v2.md:38,67,85`).
2. Najsłabiej egzekwowany: reguła „termin liczy serwer" (`test-plan.md:57`) jest prawdziwa tylko dla jednej ścieżki (`POST /rate`). Właściciel może zapisać `due_at`, `interval_days`, `ease_factor`, `repetitions` bezpośrednio, a test to **pinuje jako kontrakt** (`tests/integration/api-authorization.test.ts:195-208`).
3. Rozsmarowany: reguła terminu liczona w trzech plikach, plus bramka „po terminie" w czwartym, plus granice w migracji (kolejna warstwa).
4. Inne kandydaty dają mniejszą szkodę: I-02/I-01 są egzekwowane w jednym punkcie, I-04/I-12 nie mają szkody po stronie serwera.

**Ograniczenie, którego nie wolno przemilczeć (Q-01).** Mapa domeny zapisuje to jako otwarte pytanie: migracja nazywa zapisywalność stanu „documented decision" (`20261129140000_…sql:8`), a `test-plan.md:57` mówi coś przeciwnego. Ten plan nie rozstrzyga sporu za właściciela produktu; faza 0 jest bramką decyzji, a projekt agregatu jest ważny w obu wariantach (patrz „Zasięg egzekucji").

## Krok 3. Diagnoza: gdzie reguła żyje dziś

| # | Miejsce | Co robi | Problem |
| --- | --- | --- | --- |
| L1 | `src/pages/api/flashcards/rate.ts:19-28` | schemat zod wiersza harmonogramu | walidacja stanu odczytanego z bazy **w handlerze**, nie w domenie |
| L2 | `rate.ts:80-84` | porównanie `due_at` z `now`, status 409 | bramka „po terminie" w handlerze; ten sam 409 co przy podwójnej ocenie (`rate.ts:113-115`), więc klient nie odróżnia przyczyn |
| L3 | `rate.ts:86-94` | wywołanie `scheduleReview` | kompozycja reguły w handlerze |
| L4 | `rate.ts:96-115` | warunkowy UPDATE (`.eq("due_at", …)`) jako blokada optymistyczna | blokada tylko po `due_at`; poprawna, ale zaszyta w trasie, bez repozytorium |
| L5 | `src/lib/services/review-scheduler.ts:25-44` | czysta reguła SM-2 | dobra, ale **po cichu przycina** `repetitions` do 1000 (`:34`, `:10-12`) zamiast odrzucić uszkodzony stan |
| L6 | `supabase/migrations/20261129140000_…sql:14-20` | CHECK na granice | egzekwuje granice, ale nie przejścia; brak górnej granicy `repetitions` (scheduler przycina do 1000, baza dopuszcza 2147483647) |
| L7 | `20261123120000_create_flashcards.sql:57-62` + `20261123180000_grant_flashcards_privileges.sql:9` | polityka UPDATE `using/with check` tylko po `user_id`; grant `update` na całą tabelę | **dziura:** właściciel zmienia `due_at` i stan SM-2 bez reguły (`api-authorization.test.ts:195-208`, `rls-isolation.test.ts:319-331,358-367`) |
| L8 | brak ograniczeń kolumn przy INSERT (`grant insert` na całą tabelę, to samo `:9`) | `POST /api/flashcards` ignoruje obce pola przez zod (`index.ts:10-20`, `:48`) | ochrona tylko w trasie; zapis przez Data API może podać `due_at` i stan |
| L9 | `src/pages/dashboard/review.astro:15-22` | kolejka = `due_at <= now()` | zaufanie do `due_at`, które właściciel może ustawić ręcznie (L7); kolejka nie jest „zbudowana" z reguły, tylko z kolumny |
| L10 | `src/components/hooks/useReviewSession.ts:28` | `revealed` blokuje ocenę | strażnik wyłącznie po stronie klienta (I-12); serwer go nie zna |
| L11 | `useReviewSession.ts:37-45` | 404 i 409 „przesuwają sesję dalej" bez komunikatu | **błąd połknięty:** odrzucona ocena (np. „nie jest jeszcze do powtórki", „już oceniona") wygląda jak sukces; `rated` się nie zwiększa, ale użytkownik nie dostaje informacji |
| L12 | `src/types.ts:35-39` | `ReviewState` jako goła struktura | brak typu z zachowaniem; domena niejawna (patrz mapa, kandydat na agregat) |

Podsumowanie według pytań z zadania:

- **Warstwy, które nie egzekwują:** baza (L7, L8: zapis dowolny w granicach CHECK), UI i SSR (L9, L10).
- **Niespójnie:** granica `repetitions` (L5 vs L6); 409 oznacza dwie różne rzeczy (L2).
- **Klient jedynym strażnikiem:** odsłonięcie przed oceną (L10).
- **Błąd połknięty:** L11 oraz cichy clamp w L5.

## Krok 4. Projekt agregatu-strażnika `CardSchedule`

### Niezmiennik w jednym zdaniu (do rejestru)

> Termin powtórki i stan SM-2 fiszki zmieniają się wyłącznie przez **ocenę** fiszki **po terminie**, wyliczoną regułą planowania ze stanu poprzedniego i chwili serwera; jedna ocena zmienia stan dokładnie raz.

### Zasięg egzekucji (decyzja Q-01)

Agregat jest jedynym miejscem **w aplikacji**. Żeby był jedynym miejscem w ogóle, trzeba zamknąć Data API. Opcje:

| Opcja | Opis | Zalety | Wady |
| --- | --- | --- | --- |
| **A. Zaakceptować** (właściciel może przestawiać swoje karty) | agregat chroni ścieżkę API; niezmiennik w dokumentach przeformułowany: „ocena przez API liczy termin po stronie serwera"; `test-plan.md:57` poprawione | zero zmian w bazie | niezmiennik dalej obchodzalny; harmonogram nie ma jednego strażnika |
| **B. Zamknąć w bazie** (rekomendowana, jeśli właściciel odrzuci A) | `REVOKE UPDATE, INSERT` na tabeli od `authenticated`, potem `GRANT UPDATE (front, back)` i `GRANT INSERT (front, back)`; ocena przez funkcję `SECURITY DEFINER` `rate_flashcard(id, grade)` z SM-2 w plpgsql, `set search_path = ''`, `where user_id = auth.uid()` | niezmiennik egzekwowany tam, gdzie leżą dane; ocena jest jedną transakcją z definicji | druga implementacja SM-2 (plpgsql); TS `scheduleReview` zostaje jako wyrocznia testowa i bliźniak |
| C. Klucz service-role na serwerze | zapis harmonogramu kontem serwisowym | jedna implementacja w TS | nowy sekret (rotacja i wdrożenie zatwierdza człowiek, `CLAUDE.md`), omija RLS, ręczne `user_id` w każdym zapytaniu |

Fakty techniczne (zweryfikowane w dokumentacji PostgreSQL, `sql-revoke`/`sql-grant`): uprawnienie na całej tabeli nie jest zmniejszane przez REVOKE na pojedynczej kolumnie, więc w opcji B trzeba najpierw cofnąć uprawnienie na tabeli, a potem nadać je na liście kolumn. Reszta projektu (typy, agregat, repozytorium, trasa) jest identyczna w A i B; różni się faza 4.

### Typy domenowe (`src/lib/domain/card-schedule.ts`, do rejestru)

```ts
// Czyste TS, bez importów runtime (jak review-scheduler.ts:1-3), by Node mógł je uruchomić w scripts/.
export type ReviewGrade = "again" | "hard" | "good" | "easy";          // istnieje: src/types.ts:31-32
export interface ReviewState { intervalDays: number; easeFactor: number; repetitions: number } // istnieje: types.ts:35-39

export abstract class ScheduleError extends Error { abstract readonly code: string }
export class CardNotDueError extends ScheduleError {          // code = "card_not_due"
  constructor(readonly dueAt: Date, readonly now: Date) { super("Card is not due yet") }
}
export class ScheduleStateInvalidError extends ScheduleError { // code = "schedule_state_invalid"
  constructor(readonly fields: string[]) { super("Stored schedule state violates the domain bounds") }
}
export class ConcurrentRatingError extends ScheduleError {    // code = "concurrent_rating"
  constructor() { super("Card was rated or changed by another request") }
}
export class CardNotFoundError extends ScheduleError {        // code = "card_not_found"
  constructor() { super("Card not found") }
}
```

### Agregat

```ts
export class CardSchedule {
  private constructor(
    readonly cardId: string,
    readonly dueAt: Date,
    readonly state: ReviewState,
  ) {}

  /** Stan początkowy zapisanej fiszki: termin „teraz", (0, 2.5, 0). Zastępuje domyślne wartości kolumn jako reguła domeny. */
  static initial(cardId: string, now: Date): CardSchedule

  /** Rehydratacja z bazy. Rzuca ScheduleStateInvalidError, gdy stan łamie granice (nie przycina po cichu). */
  static rehydrate(row: { id: string; due_at: string; interval_days: number; ease_factor: number | string; repetitions: number }): CardSchedule

  isDue(now: Date): boolean { return this.dueAt.getTime() <= now.getTime() }

  /**
   * Jedyna metoda, która zmienia harmonogram.
   * Precondition: isDue(now). W przeciwnym razie rzuca CardNotDueError i NIE zwraca nowego stanu.
   * Wynik: nowy CardSchedule (niemutowalny); `previous` służy repozytorium jako token blokady optymistycznej.
   */
  rate(grade: ReviewGrade, now: Date): { next: CardSchedule; previous: CardSchedule } {
    if (!this.isDue(now)) throw new CardNotDueError(this.dueAt, now)
    const { state, dueAt } = scheduleReview(this.state, grade, now)   // istniejąca czysta reguła SM-2 (review-scheduler.ts:25)
    return { next: new CardSchedule(this.cardId, dueAt, state), previous: this }
  }
}
```

`scheduleReview` zostaje czystą funkcją obliczeniową, ale **traci** cichy clamp `repetitions` (`review-scheduler.ts:34`). Górną granicę 1000 przejmuje reguła `rehydrate` (stan > 1000 jest uszkodzony, nie „do przycięcia") i CHECK w bazie (faza 3). Clamp łatwości do 1.30-10.00 zostaje: jest częścią SM-2.

`rehydrate` sprawdza: `due_at` skończony; `interval_days` całkowity 0..36500; `ease_factor` 1.30..10.00; `repetitions` całkowite 0..1000. Zastępuje `scheduleRowSchema` z `rate.ts:19-28`.

### Repozytorium

```ts
// src/lib/repositories/card-schedule-repository.ts (do rejestru)
export interface CardScheduleRepository {
  /** Ładuje harmonogram własnej fiszki. Cudzy i nieistniejący id dają ten sam wynik: CardNotFoundError (RLS). */
  load(cardId: string): Promise<CardSchedule>
  /**
   * Zapisuje przejście `previous -> next` jako jedną operację atomową.
   * Zapis warunkowy: WHERE id = ? AND due_at = previous.dueAt AND interval_days = ? AND ease_factor = ? AND repetitions = ?
   * Zero zmienionych wierszy => ConcurrentRatingError.
   */
  commitRating(transition: { previous: CardSchedule; next: CardSchedule }): Promise<void>
}
```

**Atomowość.** Ocena to jedna instrukcja UPDATE z pełnym predykatem stanu, czyli jedna transakcja Postgresa; nie potrzeba transakcji wielostatementowej. Dziś blokada obejmuje tylko `due_at` (`rate.ts:107`). Rozszerzenie na cztery kolumny usuwa wariant, w którym równoległe żądanie (albo bezpośredni zapis z L7) zmienia stan, a `due_at` zostaje równe. W opcji B ta sama atomowość wynika z funkcji `rate_flashcard`: `SELECT … FOR UPDATE`, sprawdzenie terminu, obliczenie, UPDATE w jednej transakcji; dwa równoległe wywołania szeregują się na blokadzie wiersza, drugie widzi nowy `due_at` w przyszłości i dostaje `card_not_due`.

### Cienka trasa (`src/pages/api/flashcards/rate.ts` po refaktorze)

```ts
export const POST: APIRoute = async (context) => {
  // 1. auth (401), Origin/Content-Type (403/400), zod { id, grade } (400)  -- bez zmian
  // 2. const repo = createCardScheduleRepository(supabase)
  // 3. try {
  //      const schedule = await repo.load(id)
  //      const { next, previous } = schedule.rate(grade, new Date())
  //      await repo.commitRating({ previous, next })
  //      return json({ dueAt: next.dueAt.toISOString(), intervalDays: next.state.intervalDays })
  //    } catch (e) { return mapScheduleError(e, log) }
}

function mapScheduleError(e: unknown, log): Response {
  if (e instanceof CardNotFoundError)          return json({ error: "Nie znaleziono fiszki.", code: e.code }, 404)
  if (e instanceof CardNotDueError)            return json({ error: "Ta fiszka nie jest jeszcze do powtórki.", code: e.code }, 409)
  if (e instanceof ConcurrentRatingError)      return json({ error: "Fiszka została już oceniona.", code: e.code }, 409)
  if (e instanceof ScheduleStateInvalidError)  { reportError("rate.row_invalid", e.fields.join(","), log); return json({ error: "Nie udało się zapisać oceny. Spróbuj ponownie." }, 500) }
  reportError("rate.unexpected", e, log);                      // nieznany błąd: raport + 500, nigdy „sukces"
  return json({ error: "Nie udało się zapisać oceny. Spróbuj ponownie." }, 500)
}
```

Zmiany kontraktu: odpowiedź błędu dostaje pole `code` (rozróżnienie dwóch 409); `ApiErrorDto` w `src/types.ts:47-49` zyskuje opcjonalne `code`. Zasada fail-fast: żaden wariant nie kończy się „zapisano" bez zapisu; błąd nieznany raportuje i zwraca 500.

### Odczyt kolejki i klient

- `review.astro:15-22` nadal filtruje `due_at <= now()` (to jest zapytanie, nie reguła; `isDue` w agregacie jest tą samą definicją „po terminie" z glosariusza). W fazie 5 zapytanie przenosi się do `repo.listDue(now)`, żeby definicja żyła w jednym module. Po zamknięciu Data API (opcja B) kolumna `due_at` jest wiarygodna, więc zapytanie jest bezpieczne.
- `useReviewSession.ts:37-45`: 409 z `code: "card_not_due"` i `"concurrent_rating"` pokazuje komunikat (zamiast cichego przejścia dalej); 404 (karta usunięta) może nadal przesuwać sesję, ale z informacją. Odsłonięcie przed oceną (I-12) zostaje regułą UX; rekomendacja do zapisania w `prd-v2.md` jako decyzja, nie jako niezmiennik serwera.

## Krok 5. Before/after, plan, testy

### Before / after per miejsce

| # | Przed | Po |
| --- | --- | --- |
| L1 `rate.ts:19-28` schemat wiersza | zod w handlerze | `CardSchedule.rehydrate` (domena); `ScheduleStateInvalidError` → 500 + `reportError` (zachowuje `rate.ts:73-78`) |
| L2 `rate.ts:80-84` bramka terminu | `if` w handlerze, 409 | `CardSchedule.rate` rzuca `CardNotDueError`; kod `card_not_due` |
| L3 `rate.ts:86-94` | handler woła `scheduleReview` | woła je tylko `CardSchedule.rate` |
| L4 `rate.ts:96-115` zapis warunkowy | w trasie, predykat po `due_at` | `repo.commitRating`, predykat po 4 kolumnach, `ConcurrentRatingError` |
| L5 `review-scheduler.ts:34` clamp `repetitions` | cichy clamp do 1000 | brak clampu; `rehydrate` odrzuca > 1000 (CHECK w bazie w fazie 3) |
| L6 CHECK | granice bez górnej granicy `repetitions` | + `check (repetitions <= 1000)` (zgodne z `scripts/test-scheduler.mjs:34`, wymaga zmiany tego przypadku na „odrzucony") |
| L7 polityka UPDATE + grant | właściciel zmienia stan dowolnie | opcja A: bez zmian, dokument przeformułowany; opcja B: `GRANT UPDATE (front, back)`, funkcja `rate_flashcard` |
| L8 grant INSERT | dowolne kolumny | opcja B: `GRANT INSERT (front, back)`; opcja A: bez zmian |
| L9 `review.astro:15-22` | zapytanie w stronie | `repo.listDue` (faza 5) |
| L10 `useReviewSession.ts:28` | strażnik klienta | bez zmian; jawnie sklasyfikowany jako UX |
| L11 `useReviewSession.ts:37-45` | 404/409 po cichu | komunikat wg `code`; sesja idzie dalej tylko dla `card_not_found` |
| L12 `types.ts:35-39` | goła struktura | `ReviewState` zostaje wartością; zachowanie w `CardSchedule` |

### Fazy refaktoru

Projekt ma runner (`vitest`, `npm run test:integration`) i test jednostkowy reguły (`npm run test:scheduler`), więc fazy 1-3 idą test-first (`/10x-tdd`).

| Faza | Zakres | Tryb | Warunek zakończenia |
| --- | --- | --- | --- |
| 0. Decyzja Q-01 | Właściciel wybiera A lub B; aktualizacja `test-plan.md:57` do wybranej gwarancji | decyzja, bez kodu | zapis decyzji w dokumentach; jeśli A, faza 4 odpada |
| 1. Agregat i błędy domenowe | `src/lib/domain/card-schedule.ts`, `initial`, `rehydrate`, `rate`, 4 błędy; `scheduleReview` bez clampu `repetitions` | **test-first** (unit, bez bazy, rozszerzenie `scripts/test-scheduler.mjs` lub vitest) | wszystkie przypadki z listy poniżej na zielono |
| 2. Repozytorium + cienka trasa | `card-schedule-repository.ts`, `mapScheduleError`, predykat 4 kolumn, pole `code` w `ApiErrorDto` | **test-first** (integration, 2 konta, istniejące helpery `tests/integration/helpers/`) | istniejące testy `api-authorization` (poza przypadkiem CONTRACT) i `rls-isolation` zielone; nowe przypadki zielone |
| 3. Granice w bazie | migracja `YYYYMMDDHHmmss_flashcards_repetitions_upper_bound.sql`: `check (repetitions <= 1000)`; zgodnie z konwencją projektu | test-first (integration: `23514`) | CHECK działa, istniejące dane mieszczą się w granicy (sprawdzić zapytaniem przed migracją) |
| 4. Zamknięcie Data API (tylko opcja B) | migracja: `revoke update, insert … from authenticated`, `grant update (front, back)`, `grant insert (front, back)`, funkcja `rate_flashcard` (SM-2 w plpgsql, `SECURITY DEFINER`, `set search_path = ''`, `where user_id = auth.uid()`, `grant execute … to authenticated`); trasa woła `rpc("rate_flashcard")` | **test-first**; wdrożenie na produkcję zatwierdza człowiek (`CLAUDE.md`); najpierw wdrożyć kod zgodny z oboma wariantami, potem migrację | test CONTRACT zamieniony na „owner cannot write schedule columns"; parytet SM-2 TS vs SQL na tabeli przypadków |
| 5. Kolejka i klient | `repo.listDue`, komunikaty wg `code` w `useReviewSession.ts`; `npm run smoke` po zmianie | po implementacji (UI) | e2e `tests/e2e/review-rating.spec.ts` zielony |

Kolejność wdrożenia fazy 4 (wsteczna zgodność): migracje nie są cofane przez rollback Workera (komentarz w `20261129120000_add_flashcards_due_at.sql:8-9`), więc kod najpierw przechodzi na `rpc`, dopiero potem migracja odbiera uprawnienia.

### Przypadki testowe

**Jednostkowe (agregat, faza 1).** Oczekiwania z niezależnego źródła (kanoniczny SM-2, `test-plan.md` ryzyko #3 wymaga wyroczni spoza kodu), nie z odtworzenia wzoru.

Legalne:
- nowa fiszka (0, 2.5, 0), ocena `good` → (1, 1 dzień, 2.5), termin = `now` + 1 dzień
- drugie `good` → 6 dni; trzecie → 15 dni (istniejące przypadki `scripts/test-scheduler.mjs:20-22`)
- `again` po serii → powtórzenia 0, interwał 1, łatwość bez zmian (`:25`)
- `hard` przy łatwości 1.40 → podłoga 1.30; `easy` przy 9.95 → sufit 10.00 (`:26-27`)
- interwał 36000 × 2.5 → 36500 (`:28`)
- ocena dokładnie w chwili terminu (`dueAt == now`) jest legalna (granica `<=`)
- pominięte dni: ocena 10 dni po terminie liczy termin od `now`, nie od `dueAt` (dziś brak przypadku, `test-plan.md` ryzyko #3)

Nielegalne (każde rzuca nazwany błąd, stan wejściowy się nie zmienia):
- `rate` przed terminem (`dueAt = now + 1 ms`) → `CardNotDueError`
- `rehydrate` z `ease_factor` 1.29 / 10.01, `interval_days` −1 / 36501 / 1.5, `repetitions` −1 / 1001 / 1.5 → `ScheduleStateInvalidError` z listą pól
- `rehydrate` z `due_at` = `infinity` / nie-data → `ScheduleStateInvalidError`
- `rehydrate` z `ease_factor` jako `""`, `null`, `"abc"` → `ScheduleStateInvalidError` (zamiast 0 lub NaN, jak dziś `rate.ts:16-18`)
- nieznany `grade` → odrzucony przez zod w trasie (400); w domenie typ wyklucza

**Integracyjne (faza 2, dwa konta, lokalny Supabase).**
- A ocenia własną fiszkę po terminie → 200, stan i termin liczone serwerem; ciało z `due_at`/`intervalDays` ignorowane (istniejący test `api-authorization.test.ts:174`)
- A ocenia fiszkę przed terminem → 409 `card_not_due`, stan w bazie bez zmian
- B ocenia fiszkę A → 404 `card_not_found`, stan A bez zmian
- dwa równoległe `rate` tej samej fiszki → dokładnie jedno 200 i jedno 409 (`concurrent_rating` lub `card_not_due`), stan = wynik jednej oceny
- wiersz z uszkodzonym stanem (po stronie bazy: wstawiony w granicach CHECK, ale poza domeną, np. po fazie 3 niemożliwy) → 500 i raport, bez zapisu
- po zapisie `due_at` jest w przyszłości, więc fiszka znika z `review.astro` (`.lte("due_at", …)`)

**Integracyjne (faza 4, tylko opcja B).**
- A: `update({ due_at })`, `update({ interval_days })`, `update({ ease_factor })`, `update({ repetitions })` → błąd uprawnień `42501`; stan bez zmian
- A: `update({ front, back })` → nadal działa
- A: `insert` z `due_at` lub stanem → `42501`; `insert` z samym `front`/`back` → stan domyślny (0, 2.5, 0), termin „teraz"
- B wywołuje `rpc("rate_flashcard", { p_id: <fiszka A> })` → brak zmiany, wynik jak „nie znaleziono"
- `rate_flashcard` na fiszce przed terminem → odmowa, stan bez zmian
- parytet: ta sama tabela (stan, ocena, `now`) daje identyczny wynik w TS (`scheduleReview`) i w SQL

### Nowe nazwy „load-bearing" do rejestru

Projekt nie prowadzi formalnego rejestru kontraktów w repozytorium; przed zapisaniem sprawdzić `context/foundation/lessons.md` i glosariusz. Proponowane wpisy do `context/domain/glossary.md` (sekcja Powtórki):

| Nazwa | Rodzaj | Znaczenie |
| --- | --- | --- |
| `CardSchedule` (harmonogram karty) | agregat | termin powtórki + stan SM-2 jednej fiszki; jedyne miejsce zmiany tych pól |
| `CardSchedule.rate` | metoda domenowa | jedyna dozwolona zmiana harmonogramu; wymaga „po terminie" |
| `CardNotDueError` / `card_not_due` | błąd domenowy / kod API | ocena fiszki przed terminem |
| `ScheduleStateInvalidError` / `schedule_state_invalid` | błąd domenowy / kod | stan z bazy poza granicami domeny |
| `ConcurrentRatingError` / `concurrent_rating` | błąd domenowy / kod | stan zmienił się między odczytem a zapisem |
| `CardNotFoundError` / `card_not_found` | błąd domenowy / kod | brak fiszki lub cudza (nierozróżnialne, RLS) |
| `CardScheduleRepository` (`load`, `commitRating`, później `listDue`) | repozytorium | jedyny dostęp do kolumn harmonogramu |
| pole `code` w `ApiErrorDto` | kontrakt API | rozróżnienie błędów o tym samym statusie |
| `rate_flashcard` (opcja B) | funkcja SQL | atomowa ocena w bazie |

Nazewnictwo: zgodnie z glosariuszem (`ocena` = `ReviewGrade`; w nowym kodzie nie używać `rating`/`quality`); `rate` w nazwie trasy i metody zostaje, bo to istniejący identyfikator (decyzja Q-02 nadal otwarta).

## Ryzyka i otwarte kwestie

- **Q-01 blokuje fazę 4.** Bez decyzji właściciela agregat chroni tylko ścieżkę API.
- Opcja B wprowadza drugą implementację SM-2; ryzyko rozjazdu ograniczone testem parytetu na wspólnej tabeli przypadków.
- Wdrożenie na produkcję migracji z fazy 3-4 zatwierdza człowiek (`CLAUDE.md`); przed fazą 3 sprawdzić, czy w produkcji nie ma wierszy z `repetitions > 1000`.
- Poza zakresem: historia ocen (nie istnieje w kodzie ani w dokumentach), limit częstości generowania (I-13), Origin na `POST /api/flashcards` (R-15), selekcja propozycji (I-04).
