# Sesja powtórki z fiszkami po terminie (review-due-cards) Implementation Plan

## Overview

Dodajemy stronę `/dashboard/review`, na której zalogowany użytkownik widzi swoje fiszki z terminem powtórki, który minął, i odsłania odpowiedź każdej z nich po kolei. Migracja dodaje do `flashcards` kolumnę `due_at`; wszystkie dotychczasowe fiszki dostają termin „teraz” (decyzja z `context/foundation/roadmap.md:157`), więc trafiają do pierwszej sesji. To slice S-07 z roadmapy: wyświetlenie i odsłonięcie. Ocena w czterech stopniach, algorytm i przesunięcie terminu należą do S-08.

## Current State Analysis

- Tabela `public.flashcards` ma kolumny `id, user_id, front, back, created_at, updated_at`, jeden indeks `(user_id, created_at desc)` i trigger `set_updated_at` przed UPDATE (`supabase/migrations/20261123120000_create_flashcards.sql:8-37`). Żadnej kolumny terminu nie ma.
- RLS: osobne polityki select/insert/update/delete dla `authenticated` (`(select auth.uid()) = user_id`) i jawne deny dla `anon`; table-level GRANT `select, insert, update, delete` dla `authenticated` (`...120000_create_flashcards.sql:40-95`, `20261123180000_grant_flashcards_privileges.sql:9`). Aplikacja nie filtruje po `user_id` — RLS jest jedyną barierą izolacji.
- Odczyt listy: frontmatter Astro tworzy klienta `createClient(Astro.request.headers, Astro.cookies)`, pyta o `flashcards` i przekazuje wynik do wyspy React `client:load` (`src/pages/dashboard/flashcards.astro:7-32`). Przy braku konfiguracji lub błędzie strona pokazuje alert, a wyspa dostaje `loadFailed`.
- Ochrona tras: `PROTECTED_ROUTES = ["/dashboard"]` dopasowywane przez `startsWith`, więc `/dashboard/review` jest chroniona bez zmian w middleware (`src/middleware.ts:4,18`).
- UI: jedyny komponent shadcn to `src/components/ui/button.tsx`; hooki w `src/components/hooks/` (`useFlashcardList.ts:13-81`); styl kart listy to `rounded-xl border border-white/10 bg-white/5 p-4`, błędy `role="alert"`, interfejs po polsku (`src/components/FlashcardList.tsx:33-37,87-91`).
- Testy w repo: `scripts/smoke.mjs` (tabela kroków `[name, run, expected, mode]`, tryb `write` zakłada konto i zapisuje fiszkę, `smoke.mjs:69-152`) i `scripts/test-rls.mjs` (dwa konta, asercje po id wiersza z markerem, sprzątanie w `finally`, `test-rls.mjs:48-168`). Frameworka jednostkowego brak.
- Wdrożenie: migracje na produkcję przez `supabase db push --linked` jako krok ręczny, a rollback Workera nie cofa migracji, więc migracja musi być zgodna wstecznie z poprzednim Workerem (`context/deployment/deploy-plan.md:46`).

## Desired End State

Zalogowany użytkownik wchodzi na `/dashboard/review` (link „Powtórki” na obu stronach dashboardu) i widzi kolejno swoje fiszki, których `due_at <= now()`, w kolejności `due_at` rosnąco, a przy remisie `created_at` rosnąco. Przy każdej fiszce widzi pytanie, przycisk „Pokaż odpowiedź” odsłania odpowiedź, a „Następna” przechodzi dalej; po ostatniej pojawia się komunikat o końcu sesji. Gdy żadna fiszka nie jest po terminie, widać „Brak fiszek do powtórki” i termin najbliższej powtórki (albo, gdy użytkownik nie ma fiszek, zachętę do wygenerowania). Fiszki innego konta nigdy nie trafiają do sesji, a „Moje fiszki”, generowanie i usuwanie działają bez zmian.

Weryfikacja: `npm run lint`, `npm run build`, `npm run smoke` (nowe kroki), `scripts/test-rls.mjs` (nowe sprawdzenia) i ręczny przebieg sesji.

### Key Discoveries:

- Brak kolumny terminu wymusza migrację już w S-07, mimo że S-07 niczego nie planuje (`roadmap.md:71,157`).
- `ALTER TABLE ... ADD COLUMN ... DEFAULT now()` nie wymaga nowych polityk ani GRANT — table-level GRANT obejmuje nowe kolumny (`20261123180000_grant_flashcards_privileges.sql:9`); reguła z `context/foundation/lessons.md:5-10` dotyczy migracji tworzących tabelę, ale po `db push` warto zweryfikować stan na hostowanym projekcie.
- Wzorzec odczytu SSR bez filtra właściciela jest ustalony i przetestowany na produkcji (S-06); sesja powtórki ma go powtórzyć, a nie dodawać `.eq("user_id", ...)`.
- Do S-08 nic w aplikacji nie ustawia `due_at` w przyszłości, więc w S-07 każda zapisana fiszka jest po terminie, a gałąź „najbliższy termin” w pustej kolejce jest osiągalna tylko przez bezpośrednią zmianę `due_at` w bazie.

## What We're NOT Doing

- Oceniania fiszek w czterech stopniach, wyznaczania kolejnego terminu i wyboru algorytmu (własny SM-2 czy `ts-fsrs`) — to S-08 (`rate-and-reschedule-cards`). Żadna nowa biblioteka nie jest dodawana.
- Kolumn interwału, współczynnika łatwości i liczby powtórek — dojdą z S-08 w osobnej migracji.
- Nowej trasy API i jakiejkolwiek mutacji danych: S-07 tylko czyta, więc CSRF/Origin nie dotyczy tej zmiany.
- Powtarzania fiszki od razu po zapisie (S-09), powiadomień i przypomnień (PRD v2 Non-Goals), dziennego limitu fiszek w sesji (`shape-notes.md:26`).
- Zmian w „Moje fiszki”, generowaniu, zapisie i usuwaniu; nawigacja dostaje tylko nowy link.
- Zapamiętywania postępu sesji: bez ocen termin się nie zmienia, więc ponowne wejście lub odświeżenie zaczyna sesję od początku. Komunikat końca sesji mówi o tym wprost.
- Frameworka testów jednostkowych; weryfikacja idzie przez istniejące `smoke` i `test-rls`.
- Wdrożenia produkcyjnego i `supabase db push --linked` — te kroki zatwierdza człowiek (CLAUDE.md, `deploy-plan.md`).

## Implementation Approach

Trzy fazy od danych do interfejsu: migracja, strona z wyspą, weryfikacja. Odczyt zostaje po stronie serwera Astro (wzorzec „Moich fiszek”), więc nie powstaje trasa API. Wyspa React dostaje listę fiszek z SSR i trzyma lokalnie tylko indeks bieżącej fiszki i flagę „odsłonięta”. Pusta kolejka jest renderowana przez samą stronę Astro, bo nie wymaga interakcji. Decyzje użytkownika: tylko `due_at` w S-07; „po terminie” to `due_at <= now()`; kolejność `due_at`, potem `created_at`; pusta kolejka pokazuje komunikat i najbliższy termin; weryfikacja przez smoke i RLS.

## Faza 1: Migracja `due_at`

### Overview

Dodaje do `flashcards` kolumnę terminu powtórki z wartością domyślną „teraz” i indeks pod zapytanie „po terminie”, bez zmian w politykach i uprawnieniach.

### Changes Required:

#### 1. Migracja

**File**: `supabase/migrations/20261129120000_add_flashcards_due_at.sql`

**Intent**: Każda fiszka dostaje termin powtórki; istniejące wiersze dostają termin z chwili migracji, nowe — z chwili wstawienia, więc wszystkie trafiają do sesji (decyzja roadmapy z 2026-11-25). Indeks obsługuje zapytania per użytkownik posortowane po terminie.

**Contract**: `alter table public.flashcards add column due_at timestamptz not null default now();` oraz `create index flashcards_user_id_due_at_idx on public.flashcards (user_id, due_at);`. Plik zaczyna się komentarzem nagłówkowym w stylu istniejących migracji (Migration/Purpose/Affects/Notes). Bez nowych polityk RLS i bez nowego GRANT; w Notes zapisz, że table-level GRANT z `20261123180000_grant_flashcards_privileges.sql` obejmuje nową kolumnę. Migracja jest wstecznie zgodna z obecnym Workerem: INSERT bez `due_at` dostaje wartość domyślną, a SELECT z jawną listą kolumn nie zmienia się.

### Success Criteria:

#### Automated Verification:

- Migracja stosuje się na czystej lokalnej bazie: `npx supabase db reset`
- Kolumna i indeks istnieją lokalnie: `npx supabase db query "select column_name, is_nullable, column_default from information_schema.columns where table_name='flashcards' and column_name='due_at'"` zwraca jeden wiersz z `NO` i domyślnym `now()`
- Istniejące sprawdzenia RLS przechodzą: `node scripts/test-rls.mjs` (lokalnie, z `SUPABASE_KEY`)
- Smoke przechodzi bez zmian: `npm run smoke`

#### Manual Verification:

- Po `supabase db push --linked` (krok ręczny, zatwierdza człowiek) kolumna `due_at` istnieje na hostowanym projekcie, a `information_schema.role_table_grants` nadal pokazuje `select, insert, update, delete` dla `authenticated` na `public.flashcards` (`supabase db query --linked`)
- Wcześniej zapisane fiszki na hostowanym projekcie mają `due_at` równe chwili migracji

**Implementation Note**: Po tej fazie i przejściu kontroli automatycznych zatrzymaj się na potwierdzenie człowieka, że krok z hostowanym projektem został wykonany lub świadomie odłożony do wdrożenia. Pozostałe punkty tej fazy to zwykłe punkty; odpowiadające im pola wyboru są w `## Progress`.

---

## Faza 2: Strona i wyspa sesji powtórki

### Overview

Dodaje trasę `/dashboard/review` z odczytem po stronie serwera, wyspę React z odsłanianiem odpowiedzi, obsługę pustej kolejki i linki nawigacyjne.

### Changes Required:

#### 1. Strona sesji

**File**: `src/pages/dashboard/review.astro`

**Intent**: Pobiera fiszki użytkownika po terminie i przekazuje je do wyspy; gdy nie ma żadnej, sama renderuje pustą kolejkę. Wzorowana na `src/pages/dashboard/flashcards.astro` (Layout, karta `max-w-3xl`, alert przy błędzie zapytania, ten sam wzorzec braku konfiguracji Supabase).

**Contract**: Zapytanie 1: `from("flashcards").select("id, front, back").lte("due_at", nowIso).order("due_at", { ascending: true }).order("created_at", { ascending: true })`, bez filtra po `user_id` (RLS), gdzie `nowIso = new Date().toISOString()` liczone raz na żądanie. Zapytanie 2 tylko gdy lista pusta: `select("due_at").gt("due_at", nowIso).order("due_at", { ascending: true }).limit(1)` — pusta odpowiedź oznacza, że użytkownik nie ma fiszek. Pusta kolejka z istniejącym `nextDue`: „Brak fiszek do powtórki” i termin sformatowany `Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Warsaw" })` (Worker działa w UTC, więc strefa jest jawna); pusta kolejka bez `nextDue`: „Nie masz jeszcze fiszek” z linkiem do `/dashboard`. Do wyspy trafia `initialCards: FlashcardDto[]` (typ z `src/types.ts:15-17`, bez zmian) tylko gdy lista niepusta. Błąd któregokolwiek zapytania: alert `role="alert"` „Nie udało się wczytać fiszek do powtórki.” zamiast pustej kolejki. Linki: „Moje fiszki” i „Generuj nowe”.

#### 2. Hook sesji

**File**: `src/components/hooks/useReviewSession.ts`

**Intent**: Trzyma stan sesji w pamięci: indeks bieżącej fiszki i flagę odsłonięcia. Bez `fetch` — S-07 nic nie zapisuje.

**Contract**: `useReviewSession(cards: FlashcardDto[])` zwraca `{ current: FlashcardDto | null, position: number, total: number, revealed: boolean, finished: boolean, reveal(): void, next(): void }`. `next()` jest dozwolone tylko po odsłonięciu, zeruje `revealed` i zwiększa indeks; po ostatniej fiszce `finished = true` i `current = null`. Lista wejściowa jest niezmienna w trakcie sesji (żadnego ponownego pobierania).

#### 3. Komponent sesji

**File**: `src/components/ReviewSession.tsx`

**Intent**: Pokazuje jedną fiszkę naraz: pytanie, przycisk odsłonięcia, odpowiedź, przycisk przejścia dalej i komunikat końca sesji. Styl i przyciski jak w `FlashcardList.tsx` (`Button`, `cn()`, kolory `blue-100`, polskie teksty).

**Contract**: Props `{ initialCards: FlashcardDto[] }`, domyślny eksport. Bieżąca fiszka ma atrybut `data-review-card-id={card.id}` (pod smoke); licznik „Fiszka {position} z {total}” w elemencie `aria-live="polite"`. Odpowiedź renderowana dopiero po `reveal()`, nie ukryta samym CSS. Po odsłonięciu fokus przechodzi na przycisk „Następna” (wzorzec ref jak `cancelRef` w `FlashcardList.tsx:22-27`). Stan `finished`: „Koniec sesji — przejrzano {total} fiszek.” z informacją, że termin fiszek zmienia się dopiero po ocenie (funkcja w kolejnym etapie), więc ponowne wejście zacznie sesję od początku, oraz linkiem do „Moje fiszki”. Bez dyrektyw Next.js.

#### 4. Nawigacja

**File**: `src/pages/dashboard.astro`, `src/pages/dashboard/flashcards.astro`

**Intent**: Dodaje link „Powtórki” do `/dashboard/review` obok istniejącego linku „Moje fiszki” (nagłówek `dashboard.astro:18-21`) oraz w nagłówku „Moich fiszek” (`flashcards.astro:17-24`).

**Contract**: Wyłącznie dodanie `<a href="/dashboard/review">` w tym samym stylu co sąsiednie linki; żadnych zmian w zapytaniach ani w obecnym markupie poza nagłówkiem.

### Success Criteria:

#### Automated Verification:

- Linting przechodzi: `npm run lint`
- Sprawdzenie typów i budowanie przechodzą: `npx astro check` i `npm run build`
- Smoke z poprzednich faz przechodzi: `npm run smoke`

#### Manual Verification:

- Lokalnie, po zalogowaniu: `/dashboard/review` pokazuje fiszki w kolejności `due_at`, potem `created_at`; „Pokaż odpowiedź” odsłania odpowiedź, „Następna” przechodzi dalej, a po ostatniej widać komunikat końca sesji
- Przy `due_at` ustawionym w przyszłości na wszystkich fiszkach (zmiana w lokalnej bazie) strona pokazuje „Brak fiszek do powtórki” i poprawną godzinę najbliższego terminu w strefie Europe/Warsaw
- Konto bez fiszek widzi „Nie masz jeszcze fiszek” z linkiem do generowania
- Nawigacja klawiaturą: po odsłonięciu fokus ląduje na „Następna”, licznik jest ogłaszany czytnikowi ekranu
- „Moje fiszki”, generowanie i usuwanie działają jak dotąd (brak regresji)

**Implementation Note**: Po tej fazie i przejściu kontroli automatycznych zatrzymaj się na potwierdzenie człowieka, że ręczny przebieg sesji się udał.

---

## Faza 3: Weryfikacja — smoke i izolacja RLS

### Overview

Dodaje kroki do istniejących skryptów, aby kolejne zmiany nie zepsuły sesji powtórki ani izolacji fiszek między kontami.

### Changes Required:

#### 1. Kroki smoke

**File**: `scripts/smoke.mjs`

**Intent**: Sprawdza, że sesja jest chroniona i że świeżo zapisana fiszka (której `due_at` = chwila wstawienia) trafia do sesji.

**Contract**: Dwa nowe wiersze w `allSteps`: `["review redirects anonymous user", () => request("/dashboard/review"), { status: 302, location: "/auth/signin" }, "all"]` oraz krok w trybie `write` umieszczony po kroku „my flashcards lists the saved card” i przed krokami usuwania: zapytanie o `/dashboard/review` ze statusem 200 i treścią zawierającą `data-review-card-id="<cardId>"` (wzorzec jak `smoke.mjs:117-127`; gdy treść nie zawiera id, zwróć status 0, żeby krok zawiódł głośno). Interakcja odsłaniania (po stronie klienta) pozostaje poza smoke i jest sprawdzana ręcznie.

#### 2. Sprawdzenia RLS

**File**: `scripts/test-rls.mjs`

**Intent**: Potwierdza, że zapytanie sesji nie ujawnia fiszek innego konta i że `due_at` jest chronione tak samo jak reszta wiersza.

**Contract**: Nowe `check(...)` w głównym bloku `try`, używające wiersza A z istniejącego setupu (marker i sprzątanie w `finally` bez zmian), przed usunięciem wiersza: (1) A z zapytaniem `select("id").lte("due_at", new Date().toISOString())` widzi własny wiersz; (2) B z tym samym zapytaniem go nie widzi; (3) B nie może zmienić `due_at` wiersza A (`update` zwraca 0 wierszy, jak `test-rls.mjs:105-111`); (4) po ustawieniu przez A `due_at` w przyszłości jego wiersz znika z zapytania „po terminie” A. Asercje po id wiersza, nie po sumach (zgodnie z nagłówkiem skryptu). Tryb zdalny wymaga wcześniej zastosowanej migracji z fazy 1.

### Success Criteria:

#### Automated Verification:

- Smoke z nowymi krokami przechodzi na lokalnej bazie i serwerze: `npm run smoke`
- Sprawdzenia RLS przechodzą lokalnie, w tym nowe: `node scripts/test-rls.mjs`
- Linting przechodzi: `npm run lint`

#### Manual Verification:

- Po wdrożeniu migracji na hostowany projekt (krok człowieka) `RLS_TARGET=remote node scripts/test-rls.mjs` z dwoma istniejącymi kontami przechodzi, a produkcyjny smoke w trybie `SMOKE_READONLY=1` nadal przechodzi
- Sesja na produkcji pokazuje fiszki zalogowanego użytkownika i żadnej cudzej (zgodnie z guardrailem PRD)

**Implementation Note**: Po tej fazie zatrzymaj się na potwierdzenie człowieka; wdrożenie produkcyjne i `db push --linked` zatwierdza człowiek poza tym planem.

---

## Testing Strategy

### Unit Tests:

- Brak frameworka jednostkowego i nie dodajemy go. Logika hooka (odsłonięcie, następna fiszka, koniec) jest prosta i sprawdzana ręcznie oraz pośrednio przez smoke.

### Integration Tests:

- `scripts/smoke.mjs`: przekierowanie anonima z `/dashboard/review`; zapisana fiszka pojawia się w sesji.
- `scripts/test-rls.mjs`: izolacja zapytania „po terminie” między kontami, brak możliwości zmiany `due_at` cudzego wiersza, wyjście fiszki z sesji po przesunięciu `due_at` w przyszłość.

### Manual Testing Steps:

1. Zaloguj się lokalnie, zapisz kilka fiszek, wejdź na `/dashboard/review` i przejdź całą sesję do komunikatu końca.
2. Ustaw `due_at` wszystkich fiszek w przyszłość w lokalnej bazie i sprawdź pustą kolejkę z terminem najbliższej powtórki.
3. Zaloguj się na konto bez fiszek i sprawdź komunikat „Nie masz jeszcze fiszek”.
4. Sprawdź nawigację klawiaturą i ogłaszanie licznika.
5. Sprawdź „Moje fiszki”, generowanie i usuwanie pod kątem regresji.

## Performance Considerations

Dla małej skali z PRD (garstka użytkowników, małe dane) lista fiszek po terminie jest ładowana w całości przy wejściu na stronę. Indeks `(user_id, due_at)` pokrywa filtr i pierwszy klucz sortowania. Limit wierszy odpowiedzi PostgREST (domyślnie 1000 w Supabase, wartość `max_rows` z `supabase/config.toml` nie była sprawdzana) przy tej skali nie jest ograniczeniem, ale przy bardzo dużej liczbie fiszek sesja obejmie tylko pierwszą porcję w kolejności `due_at`.

## Migration Notes

- Migracja jest addytywna i wstecznie zgodna z poprzednim Workerem, więc kolejność „najpierw `supabase db push --linked`, potem `npx wrangler deploy`” jest bezpieczna, a rollback Workera nie wymaga cofania migracji (`deploy-plan.md:46`).
- `db push --linked` i wdrożenie produkcyjne zatwierdza człowiek; ten plan ich nie wykonuje.
- Istniejące fiszki dostają `due_at` równe chwili migracji i wszystkie trafiają do pierwszej sesji, zgodnie z decyzją z 2026-11-25. Przy dużej liczbie istniejących fiszek pierwsza sesja będzie długa; limitu dziennego świadomie nie ma (`shape-notes.md:26`).

## References

- Related research: `context/changes/review-due-cards/research.md`
- Roadmapa: `context/foundation/roadmap.md:147-158` (S-07), `:160-172` (S-08)
- PRD: `context/foundation/prd-v2.md:45-58,63,99-106`
- Wzorzec odczytu SSR: `src/pages/dashboard/flashcards.astro:7-32`
- Wzorzec hooka i listy: `src/components/hooks/useFlashcardList.ts:13-81`, `src/components/FlashcardList.tsx:19-155`
- Wzorzec testów: `scripts/smoke.mjs:69-152`, `scripts/test-rls.mjs:48-168`
- Reguła migracji i GRANT: `context/foundation/lessons.md:5-10`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Migracja `due_at`

#### Automated

- [x] 1.1 Migracja stosuje się na czystej lokalnej bazie: `npx supabase db reset` — b042dfe
- [x] 1.2 Kolumna `due_at` (not null, domyślnie `now()`) istnieje lokalnie — b042dfe
- [x] 1.3 Istniejące sprawdzenia RLS przechodzą: `node scripts/test-rls.mjs` — b042dfe
- [x] 1.4 Smoke przechodzi bez zmian: `npm run smoke` — b042dfe

#### Manual

- [x] 1.5 Po `supabase db push --linked` (zatwierdza człowiek) kolumna istnieje na hostowanym projekcie, a GRANT dla `authenticated` jest nienaruszony — 48db3b9
- [x] 1.6 Wcześniej zapisane fiszki na hostowanym projekcie mają `due_at` równe chwili migracji — 48db3b9

### Phase 2: Strona i wyspa sesji powtórki

#### Automated

- [x] 2.1 Linting przechodzi: `npm run lint` — 5aeb7b9
- [x] 2.2 Sprawdzenie typów i budowanie przechodzą: `npx astro check` i `npm run build` — 5aeb7b9
- [x] 2.3 Smoke z poprzednich faz przechodzi: `npm run smoke` — 5aeb7b9

#### Manual

- [x] 2.4 Lokalnie sesja pokazuje fiszki w kolejności `due_at`, potem `created_at`, odsłania odpowiedź, przechodzi dalej i kończy komunikatem — 5aeb7b9
- [x] 2.5 Przy `due_at` w przyszłości strona pokazuje „Brak fiszek do powtórki” i poprawny najbliższy termin w strefie Europe/Warsaw — 5aeb7b9
- [x] 2.6 Konto bez fiszek widzi „Nie masz jeszcze fiszek” z linkiem do generowania — 5aeb7b9
- [x] 2.7 Nawigacja klawiaturą i ogłaszanie licznika działają — 5aeb7b9
- [x] 2.8 „Moje fiszki”, generowanie i usuwanie działają bez regresji — 5aeb7b9

### Phase 3: Weryfikacja — smoke i izolacja RLS

#### Automated

- [x] 3.1 Smoke z nowymi krokami przechodzi: `npm run smoke` — 48db3b9
- [x] 3.2 Sprawdzenia RLS z nowymi asercjami przechodzą lokalnie: `node scripts/test-rls.mjs` — 48db3b9
- [x] 3.3 Linting przechodzi: `npm run lint` — 48db3b9

#### Manual

- [x] 3.4 Po wdrożeniu migracji (krok człowieka) `RLS_TARGET=remote node scripts/test-rls.mjs` i produkcyjny smoke `SMOKE_READONLY=1` przechodzą
- [x] 3.5 Sesja na produkcji pokazuje fiszki zalogowanego użytkownika i żadnej cudzej
