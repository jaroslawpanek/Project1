# Sesja powtórki z fiszkami po terminie — Plan Brief

> Full plan: `context/changes/review-due-cards/plan.md`
> Research: `context/changes/review-due-cards/research.md`

## What & Why

Dodajemy stronę `/dashboard/review`, na której użytkownik widzi swoje fiszki z minionym terminem powtórki i odsłania odpowiedź każdej po kolei. To pierwszy wycinek (S-07) zakresu powtórek z PRD v2: aplikacja ma przestać kończyć się na przeglądaniu listy i zacząć służyć do nauki. Ocenianie i harmonogram dochodzą w S-08.

## Starting Point

Tabela `flashcards` to zwykły magazyn pytanie/odpowiedź bez żadnej kolumny terminu. „Moje fiszki” czytają dane po stronie serwera Astro z klientem użytkownika, a izolację kont zapewnia wyłącznie RLS (sprawdzona na produkcji w S-06).

## Desired End State

Po wejściu w „Powtórki” użytkownik przechodzi przez swoje fiszki po terminie: pytanie, „Pokaż odpowiedź”, „Następna”, aż do komunikatu końca sesji. Gdy nic nie jest po terminie, widzi komunikat i termin najbliższej powtórki. Fiszki innych kont nigdy się nie pojawiają, a istniejące widoki działają jak dotąd.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Dane w S-07 | Tylko `due_at timestamptz not null default now()` + indeks `(user_id, due_at)` | Najmniejsza wstecznie zgodna migracja, zgodna z granicą S-07/S-08; kolumny SM-2 dojdą z S-08 | Plan |
| Pierwszy termin starych fiszek | „teraz”, wszystkie w pierwszej sesji | Decyzja użytkownika z 2026-11-25 | Research |
| Definicja „po terminie” | `due_at <= now()` | Fiszki z terminem równym chwili zapytania (np. świeżo zapisane) też są po terminie | Plan |
| Kolejność sesji | `due_at` rosnąco, remis po `created_at` rosnąco | Deterministyczna, a remis jest normą (wszystkie stare fiszki mają ten sam termin) | Plan |
| Pusta kolejka | Komunikat + termin najbliższej powtórki (strefa Europe/Warsaw); bez fiszek — zachęta do generowania | Odpowiada na zastrzeżenie PRD „nie wiem, kiedy wrócić” | Plan |
| Pobieranie danych | SSR w `review.astro`, bez nowej trasy API, bez RLS-obejść | Powtarza ustalony wzorzec „Moich fiszek”; S-07 tylko czyta | Research |
| Biblioteki | Żadna nowa w S-07; wybór algorytmu (własny SM-2 vs `ts-fsrs`) w planie S-08 | S-07 nic nie planuje terminów | Research |
| Weryfikacja | Nowe kroki smoke + asercje w `test-rls.mjs`, bez frameworka jednostkowego | Wykorzystuje istniejącą aparaturę i pokrywa guardrail izolacji | Plan |

## Scope

**In scope:** migracja `due_at`; strona `/dashboard/review` z wyspą React (odsłonięcie, następna, koniec sesji); pusta kolejka; linki „Powtórki”; kroki smoke i RLS.

**Out of scope:** ocena w czterech stopniach i przesunięcie terminu (S-08); wybór algorytmu i biblioteki; powtórka po zapisie (S-09); powiadomienia; dzienny limit; zapamiętywanie postępu sesji; wdrożenie produkcyjne i `db push --linked` (zatwierdza człowiek).

## Architecture / Approach

Migracja dodaje kolumnę i indeks. Strona Astro pyta Supabase jako zalogowany użytkownik (RLS ogranicza wiersze), sortuje po `due_at` i `created_at` i przekazuje listę do wyspy React; hook trzyma tylko indeks bieżącej fiszki i flagę odsłonięcia. Pustą kolejkę renderuje sama strona na podstawie drugiego zapytania o najbliższy termin. Bez ocen termin się nie zmienia, więc odświeżenie zaczyna sesję od początku — komunikat końca mówi o tym wprost.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Migracja `due_at` | Kolumna terminu + indeks, wstecznie zgodna | Weryfikacja GRANT/kolumny na hostowanym projekcie jest krokiem ręcznym człowieka |
| 2. Strona i wyspa sesji | `/dashboard/review`, odsłanianie, pusta kolejka, nawigacja | Gałąź „najbliższy termin” jest w S-07 nieosiągalna z UI (nic nie ustawia terminu w przyszłości) — wymaga ręcznej zmiany w bazie do testu |
| 3. Weryfikacja | Kroki smoke i asercje RLS | Tryb zdalny `test-rls` wymaga wcześniej wdrożonej migracji |

**Prerequisites:** S-04 gotowe (widok „Moje fiszki”); lokalny Supabase (`npx supabase start`); dostęp człowieka do `supabase db push --linked` dla kroków na produkcji.
**Estimated effort:** ~2 sesje w 3 fazach; jedna migracja, ~3 nowe pliki w `src/`, dwie edycje skryptów.

## Open Risks & Assumptions

- Po migracji wszystkie dotychczasowe fiszki są po terminie, więc pierwsza sesja może być długa; limitu dziennego świadomie brak.
- Wynik zapytania PostgREST ma domyślny limit wierszy (domyślnie 1000 w Supabase; wartość z `supabase/config.toml` nie była sprawdzana) — przy małej skali nieistotne.
- Termin pokazywany w strefie Europe/Warsaw jest założeniem (jeden użytkownik, interfejs po polsku); inna strefa wymagałaby decyzji produktowej.
- Pytania niezwiązane z S-07 pozostają otwarte w roadmapie: kryteria sukcesu Secondary i wymagania niefunkcjonalne powtórek (`roadmap.md:202-204`).

## Success Criteria (Summary)

- Zalogowany użytkownik przechodzi sesję ze swoimi fiszkami po terminie, odsłaniając odpowiedzi, i nigdy nie widzi cudzych.
- Pusta kolejka mówi, że nie ma czego powtarzać, i kiedy wrócić.
- `npm run lint`, `npm run build`, `npm run smoke` i `node scripts/test-rls.mjs` przechodzą, a „Moje fiszki”, generowanie i usuwanie działają bez zmian.
