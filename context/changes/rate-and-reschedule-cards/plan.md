# Ocena fiszki i kolejny termin powtórki (rate-and-reschedule-cards) Implementation Plan

## Overview

S-08 domyka pętlę powtórek: po odsłonięciu odpowiedzi użytkownik ocenia fiszkę w czterech stopniach (Nie pamiętam / Trudne / Dobre / Łatwe), a aplikacja wyznacza jej kolejny termin własnym, prostym SM-2 i usuwa ją z bieżącej kolejki. Stan algorytmu (interwał w dniach, współczynnik łatwości, liczba udanych powtórek) trafia do trzech nowych kolumn `flashcards`; zapis idzie nową trasą `POST /api/flashcards/rate` przez klienta użytkownika (RLS bez zmian).

Reguła (potwierdzona wyborami użytkownika w planowaniu): ocena → jakość SM-2 `Again=1, Hard=3, Good=4, Easy=5`; termin = chwila oceny + `interval_days` dni; spóźnienie powtórki nie zmienia interwału.

## Current State Analysis

- `flashcards` ma jedną kolumnę harmonogramu `due_at timestamptz not null default now()` z indeksem `(user_id, due_at)` i CHECK-iem na wartości skończone; migracja `20261129130000` jest zastosowana i zwalidowana na hostowanym projekcie (zweryfikowane tylko do odczytu 2026-11-29, `research.md` Summary). Brak kolumn interwału, łatwości i powtórzeń.
- Nic w `src/` nie robi `.update(`; jedyne trasy mutujące to `POST` (insert `front`,`back`) i `DELETE` w `src/pages/api/flashcards/index.ts:31-91`.
- Sesja powtórki działa tylko w pamięci: `useReviewSession.ts` trzyma `index` i `revealed`, a `next()` jest dozwolone po odsłonięciu (`:17-22`); `ReviewSession.tsx:72-78` pokazuje „Następna”, a tekst końca sesji (`:42-45`) zapowiada ocenianie „w kolejnym etapie”. `review.astro:14-21` zwraca tylko `id, front, back` fiszek z `due_at <= now`.
- `due_at` jest zapisywalny przez klienta (grant na tabeli `20261123180000_grant_flashcards_privileges.sql:9`, polityka UPDATE `20261123120000_create_flashcards.sql:57-62`); test-rls asertuje „A can update own due_at” (`scripts/test-rls.mjs:165-166`). Użytkownik zdecydował zostawić to tak (zob. What We're NOT Doing).
- Wbudowane `security.checkOrigin` Astro 7.4.4 (domyślnie włączone) nie obejmuje żądań JSON, więc trasa JSON potrzebuje ręcznej kontroli Origin jak DELETE (`index.ts:60-64`; `research.md`).
- Testy: `scripts/smoke.mjs` (HTTP, 16 kroków) i `scripts/test-rls.mjs` (klient Supabase, bez CI); w CI jest tylko `ci` i `smoke` (`.github/workflows/ci.yml:10-56`); brak frameworka jednostkowego. Node 26 importuje czysty plik `.ts` z `import type` (sprawdzone lokalnie w tej sesji).

## Desired End State

Zalogowany użytkownik wchodzi w `/dashboard/review`, odsłania odpowiedź, wybiera jeden z czterech stopni, fiszka znika z kolejki, a po odświeżeniu strony wraca dopiero w wyznaczonym terminie (`due_at` w przyszłości; strona pustej kolejki pokazuje „Najbliższa powtórka”). Stan SM-2 jest zapisany per fiszka. Weryfikacja: `npm run test:scheduler`, `node scripts/test-rls.mjs`, `npm run smoke`, ręczny przebieg w przeglądarce, a na produkcji odczytowy smoke i ręczna ocena jednej fiszki.

### Key Discoveries:

- Tabela SM-2: `easeH += 10 - (5-q)*(8+(5-q)*2)` w setnych (Hard −14, Good 0, Easy +10), więc współczynnik łatwości da się liczyć na liczbach całkowitych bez dryfu zmiennoprzecinkowego (formuła Wozniaka, `research.md` § Algorithm).
- Konwencja: wzorzec trasy z DELETE (auth → Origin → Content-Type → zod → klient) i wzorzec hooka z `useFlashcardList.ts:46-67` (status, `readError`, „Brak połączenia z serwerem”).
- Ograniczenie: klient jest nietypowany (brak typów `Database`), więc odczytany wiersz trzeba zawęzić w runtime (zod).
- Ograniczenie: wycofanie Workera nie cofa migracji (`context/deployment/deploy-plan.md:46`), a stary Worker nie dotyka nowych kolumn, więc migracja z domyślnymi wartościami jest wstecznie zgodna.

## What We're NOT Doing

- Żadnej biblioteki harmonogramu (`ts-fsrs`, `supermemo`) — własny SM-2 w `src/lib/services/`.
- Zapisu harmonogramu wyłącznie po stronie serwera (kolumnowy REVOKE, trigger, RPC, klucz `service_role`): decyzja użytkownika — kolumny pozostają zapisywalne przez klienta dla własnych fiszek, z ograniczeniami CHECK. Użytkownik może więc przestawić terminy własnych fiszek przez Data API; to ryzyko jest zaakceptowane (RLS izoluje konta).
- Uwzględniania spóźnienia w interwale, wyrównania terminu do początku dnia i logiki stref czasowych; terminy są co do sekundy (`timestamptz`).
- Powtórki „Nie pamiętam” w tej samej sesji (krok 7 SM-2) i interwałów krótszych niż dzień.
- Zmian w „Moje fiszki”, generowaniu, zapisie i usuwaniu; S-09 (powtórka zaraz po zapisie); powiadomień; dziennego limitu; limitu zapytania o fiszki po terminie.
- Odstępstwa uzgodnione w przeglądzie implementacji (`reviews/impl-review-phases-1-3.md`): (F3) wariant `glass` w `src/components/ui/button.tsx` i zmiana dwóch przycisków „Nie” w `FlashcardList.tsx` z `outline` na `glass` — wyłącznie wygląd (biały tekst na białym tle), bez zmiany zachowania; (F2) `scheduleReview` obcina `repetitions` do 1000; (F5) komunikat końca sesji liczy tylko zapisane oceny („oceniono N …”), a przy fiszkach usuniętych lub ocenionych gdzie indziej dodaje wiersz o pozostałych.
- Frameworka testów jednostkowych (vitest itp.), dodawania `test-rls` do CI, wygenerowanych typów `Database`.
- `supabase db push --linked`, wdrożenia Workera i zmian sekretów wykonywanych przez agenta — to kroki człowieka (CLAUDE.md, `deploy-plan.md`); Faza 4 jest listą kontrolną dla człowieka.

## Implementation Approach

Od dołu do góry: najpierw dane i czysta reguła (testowalne bez sieci), potem trasa zapisu ze smoke, na końcu UI, a wydanie na produkcję osobno. Reguła mieszka w jednym pliku `src/lib/services/review-scheduler.ts` bez importów runtime, dzięki czemu `scripts/test-scheduler.mjs` testuje dokładnie ten kod, który działa w Workerze. Trasa czyta stan fiszki, liczy termin i zapisuje warunkowo (`due_at` bez zmian od odczytu), więc podwójne kliknięcie lub druga karta przeglądarki nie ocenią tej samej fiszki dwa razy.

## Critical Implementation Details

- **Arytmetyka**: współczynnik łatwości trzymaj w setnych jako liczbę całkowitą; interwał to `ceil(prev * easeH / 100)`. Na zmiennych zmiennoprzecinkowych `25 × 2.2` daje `55.00000000000001` i interwał 56 zamiast 55 (podobnie `50 × 2.2` → 111 zamiast 110) — takie przypadki mają być w tabeli testów. (Poprawka z przeglądu implementacji, F4: pierwotny przykład `10 × 1.3` jest w JavaScript dokładnie `13`, więc nie wykrywał dryfu.)
- **Kolejność wydania**: nowa trasa czyta nowe kolumny, więc migracja musi trafić na produkcję przed Workerem (stary Worker działa z nowymi kolumnami).
- **Warunkowy zapis**: `due_at` wraca z PostgREST ze znacznikiem mikrosekund; filtr `eq("due_at", <odczytana wartość>)` musi dopasować ten sam wiersz — ścieżkę 200 w smoke traktuj jako dowód.

## Phase 1: Reguła planowania i model danych

### Overview

Dodaje kolumny stanu SM-2 z ograniczeniami, typy, czystą funkcję liczącą kolejny termin oraz jej testy; rozszerza testy RLS o nowe kolumny.

### Changes Required:

#### 1. Migracja kolumn stanu

**File**: `supabase/migrations/20261129140000_add_flashcards_review_state.sql`

**Intent**: Każda fiszka dostaje stan SM-2; istniejące wiersze startują jako „nowe” (wartości domyślne), więc pierwsza ocena traktuje je jak świeżą fiszkę.

**Contract**: `alter table public.flashcards add column` — `interval_days integer not null default 0` (CHECK `between 0 and 36500`), `ease_factor numeric(4,2) not null default 2.5` (CHECK `between 1.3 and 10`), `repetitions integer not null default 0` (CHECK `>= 0`); nazwane ograniczenia (`flashcards_interval_days_range`, `flashcards_ease_factor_range`, `flashcards_repetitions_nonneg`). Bez nowych polityk i GRANT (grant na tabeli obejmuje kolumny, jak w `20261129120000_add_flashcards_due_at.sql:6-7`); nagłówek w stylu poprzednich migracji (Purpose/Affects/Notes, wsteczna zgodność). Górne granice (36500 dni, łatwość 10) to zabezpieczenie przed absurdalnymi wartościami, nie część SM-2.

#### 2. Typy współdzielone

**File**: `src/types.ts`

**Intent**: Jedno źródło prawdy o stopniach oceny i kształcie stanu dla serwisu, trasy i UI.

**Contract**: `REVIEW_GRADES = ["again","hard","good","easy"] as const`, `type ReviewGrade`, `interface ReviewState { intervalDays: number; easeFactor: number; repetitions: number }`, `interface RateFlashcardResponseDto { dueAt: string; intervalDays: number }`.

#### 3. Czysta funkcja harmonogramu

**File**: `src/lib/services/review-scheduler.ts`

**Intent**: Zamienia stan fiszki i ocenę na nowy stan i termin; bez importów runtime (tylko `import type`), aby Node mógł ją zaimportować bez transpilacji.

**Contract**: `scheduleReview(state: ReviewState, grade: ReviewGrade, now: Date): { state: ReviewState; dueAt: Date }`. Mapowanie jakości: again 1, hard 3, good 4, easy 5. `again`: `repetitions = 0`, `intervalDays = 1`, łatwość bez zmian. Pozostałe: łatwość (w setnych) `= clamp(easeH + 10 - (5-q)*(8+(5-q)*2), 130, 1000)`; `repetitions += 1`; interwał: powtórzenie 1 → 1, 2 → 6, dalej `ceil(prevInterval * easeH_nowe / 100)` (łatwość liczona przed interwałem), obcięty do 36500. `dueAt = now + intervalDays * 86400000 ms`. Wejście: `easeFactor` zaokrąglane do setnych. Kolejność „łatwość przed interwałem” to decyzja tego planu (źródła nie narzucają jej jednoznacznie).

#### 4. Test funkcji, skrypt npm, CI, README

**File**: `scripts/test-scheduler.mjs`, `package.json`, `.github/workflows/ci.yml`, `README.md`

**Intent**: Dać regule testy bez nowej zależności i uruchamiać je w CI.

**Contract**: skrypt importuje `../src/lib/services/review-scheduler.ts`, uruchamia tabelę przypadków z oczekiwanymi wartościami i kończy kodem 1 przy błędzie (styl `check(name, ok)` jak w `test-rls.mjs`). Przypadki minimum: nowa fiszka + Good → (1 powt., 1 dzień, 2.50); kolejne Good → 6, potem 15; Easy z (2,6,2.50) → (3,16,2.60); Hard z (2,6,2.50) → (3,15,2.36); Again z (3,15,2.50) → (0,1,2.50) i łatwość bez zmian; Hard przy 1.40 → 1.30 (podłoga); Easy przy 9.95 → 10.00 (sufit); interwał 36000 × 2.50 → 36500 (obcięcie); `25 × 2.20 → 55` i `50 × 2.20 → 110` (brak dryfu; zmiennoprzecinkowy ceil da 56 i 111), `10 × 1.30 → 13` (przypadek brzegowy: dokładna wielokrotność); `dueAt = now + interval dni`. `package.json`: skrypt `"test:scheduler": "node scripts/test-scheduler.mjs"`. `ci.yml`: krok `npm run test:scheduler` w jobie `ci` po `npx astro check`. `README.md`: wiersz o skrypcie w liście komend (przy `npm run smoke`, `:58`).

#### 5. Sprawdzenia RLS nowych kolumn

**File**: `scripts/test-rls.mjs`

**Intent**: Potwierdzić domyślne wartości i ograniczenia nowych kolumn oraz izolację kont dla stanu SM-2.

**Contract**: po blokach `due_at` (`:174-182`), przed „A can delete own row” (`:184`): świeży wiersz ma `interval_days=0, ease_factor=2.5, repetitions=0`; B nie zmienia stanu wiersza A (0 wierszy); A zmienia własny stan na `(6, 2.36, 2)` (udokumentowana decyzja „zapisywalne przez klienta”); odrzucenia z kodem `23514` dla `ease_factor` 1.29 i 10.01, `interval_days` −1 i 36501, `repetitions` −1; po odrzuconych aktualizacjach stan nadal `(6, 2.36, 2)`.

### Success Criteria:

#### Automated Verification:

- Migracja stosuje się czysto na lokalnym Supabase: `npx supabase migration up`
- Test funkcji harmonogramu przechodzi: `npm run test:scheduler`
- Sprawdzenia RLS przechodzą (z nowymi): `node scripts/test-rls.mjs`
- Lint przechodzi: `npm run lint`
- Kontrola typów przechodzi: `npx astro check`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Trasa API oceny

### Overview

Dodaje `POST /api/flashcards/rate`, która sprawdza właściciela i termin, liczy nowy stan i zapisuje go warunkowo; smoke obejmuje ścieżki sukcesu i błędów.

### Changes Required:

#### 1. Trasa oceny

**File**: `src/pages/api/flashcards/rate.ts`

**Intent**: Jedyny serwerowy punkt zapisu oceny; stosuje regułę z serwisu i nie pozwala ocenić fiszki dwa razy.

**Contract**: `export const prerender = false`; `POST` z ciałem `{ id: uuid, grade: ReviewGrade }` (zod: `z.uuid(...)`, `z.enum(REVIEW_GRADES, ...)`, polskie komunikaty jak w `index.ts:9-26`). Kolejność jak w DELETE: 401 (brak `locals.user`) → 403 (Origin różny od `context.url.origin`) → 400 (Content-Type nie `application/json`) → 400 (zod) → 500 (brak klienta). Odczyt `select("id, due_at, interval_days, ease_factor, repetitions").eq("id", id).maybeSingle()` przez klienta użytkownika; wiersz zawężony zod (`due_at` string, liczby przez `z.coerce.number()`); brak wiersza → 404 „Nie znaleziono fiszki.”; `due_at > teraz` → 409 „Ta fiszka nie jest jeszcze do powtórki.”; `scheduleReview(stan, grade, new Date())`; `update({ due_at, interval_days, ease_factor, repetitions }).eq("id", id).eq("due_at", odczytane due_at).select("id")`; błąd → 500 (ogólny komunikat), 0 wierszy → 409 „Fiszka została już oceniona.”; sukces → 200 `RateFlashcardResponseDto`. Wspólny helper `json()` jak w `index.ts:28-29` (rozszerz typ unii).

#### 2. Kroki smoke

**File**: `scripts/smoke.mjs`

**Intent**: Potwierdzić trasę i skutek oceny na stronie sesji; krok po „review session includes the saved card” (`:134-145`), przed krokami usuwania (`:146`).

**Contract**: `request()` dostaje opcję nadpisania nagłówka `Origin`. Nowe kroki: `readonly` — anonimowa ocena → 401 (obok `:78-93`); `write` — zły `grade` → 400; obcy Origin → 403; nieznane id (`00000000-0000-4000-8000-000000000000`) → 404; ocena `good` zapisanej fiszki → 200 i `dueAt` o ≥ 23 h późniejszy niż teraz (inaczej status 0, jak w istniejących krokach); strona `/dashboard/review` → 200, bez `data-review-card-id="<cardId>"` i z tekstem „Brak fiszek do powtórki”; ponowna ocena tej samej fiszki → 409. Komentarz, że kroki polegają na świeżym koncie (jak `:138-140`).

### Success Criteria:

#### Automated Verification:

- Lint przechodzi: `npm run lint`
- Kontrola typów przechodzi: `npx astro check`
- Build przechodzi: `npm run build`
- Smoke lokalnie przechodzi (z nowymi krokami): `BASE_URL=http://localhost:4321 npm run smoke`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 3: Ocena w sesji powtórki

### Overview

Zastępuje „Następna” czterema przyciskami ocen, zapisuje ocenę trasą z Fazy 2 i przechodzi do kolejnej fiszki dopiero po sukcesie.

### Changes Required:

#### 1. Hook sesji

**File**: `src/components/hooks/useReviewSession.ts`

**Intent**: Stan sesji wzbogacony o zapis oceny, z obsługą błędów jak w `useFlashcardList.ts:46-67`.

**Contract**: zwraca `{ current, position, total, revealed, finished, saving, error, reveal, rate }`; `next` znika. `rate(grade: ReviewGrade)`: nic nie robi bez odsłoniętej odpowiedzi lub w trakcie zapisu; `POST /api/flashcards/rate` z `{ id: current.id, grade }` i nagłówkiem `Content-Type: application/json`; sukces, a także 404 i 409 (fiszka już usunięta lub oceniona gdzie indziej) przesuwają do następnej fiszki i zerują `revealed`; inny błąd ustawia `error` z `readError(res, "Nie udało się zapisać oceny. Spróbuj ponownie.")` i zostawia fiszkę; błąd sieci → „Brak połączenia z serwerem. Spróbuj ponownie.”. Komentarz o tym, że lista wejściowa nie jest odświeżana.

#### 2. Komponent sesji

**File**: `src/components/ReviewSession.tsx`

**Intent**: Po odsłonięciu odpowiedzi pokazać cztery przyciski ocen; zaktualizować komunikat końca sesji.

**Contract**: przyciski „Nie pamiętam” (again), „Trudne” (hard), „Dobre” (good), „Łatwe” (easy), widoczne tylko po odsłonięciu, wyłączone podczas `saving`; po odsłonięciu fokus na pierwszym przycisku oceny (zamiast `nextRef`); błąd w `role="alert"`; istniejące zachowania fokusu karty i regionów `aria-live` (`:25-34, 55-69`) bez zmian. Koniec sesji: „Koniec sesji — przejrzano N …” z `cardsLabel()`, drugi akapit „Ocenione fiszki wrócą w wyznaczonym terminie.” (zamiast zapowiedzi „w kolejnym etapie”, `:42-45`) i link „Sprawdź najbliższą powtórkę” do `/dashboard/review`; link „Moje fiszki” zostaje. Warianty przycisków (np. `outline` dla pozostałych, domyślny dla „Dobre”) — decyzja implementującego w obrębie `src/components/ui/button.tsx`.

### Success Criteria:

#### Automated Verification:

- Lint przechodzi: `npm run lint`
- Kontrola typów przechodzi: `npx astro check`
- Build przechodzi: `npm run build`
- Smoke lokalnie przechodzi: `BASE_URL=http://localhost:4321 npm run smoke`

#### Manual Verification:

- Cztery przyciski ocen pojawiają się dopiero po „Pokaż odpowiedź”
- Ocena przesuwa do następnej fiszki, a po odświeżeniu strony oceniona fiszka nie wraca do kolejki
- Po ocenie wszystkich fiszek strona pokazuje „Brak fiszek do powtórki” z najbliższym terminem
- Przy błędzie zapisu (np. serwer zatrzymany) fiszka zostaje, widać komunikat, a przyciski działają ponownie
- Komunikat końca sesji i link „Sprawdź najbliższą powtórkę” działają
- Nawigacja klawiaturą: fokus trafia na przyciski ocen po odsłonięciu i na nową kartę po ocenie
- „Moje fiszki” działa bez zmian

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 4: Weryfikacja wydania (zatwierdza człowiek)

### Overview

Lista kontrolna dla człowieka: migracja i Worker trafiają na produkcję w tej kolejności, a skutek jest sprawdzony na hostowanym projekcie. Agent nie wykonuje `db push`, wdrożenia ani zmian sekretów.

### Changes Required:

#### 1. Wydanie

**File**: — (brak zmian w repozytorium)

**Intent**: Wdrożyć migrację przed Workerem i potwierdzić, że hostowany projekt ma kolumny, ograniczenia i uprawnienia.

**Contract**: `npx supabase db push --linked` (człowiek) → odczyt kontrolny przez `npx supabase db query --linked` (kolumny i CHECK-i, uprawnienia `authenticated` w `information_schema.role_table_grants` nienaruszone — reguła z `context/foundation/lessons.md:5-10`, domyślne wartości dla istniejących fiszek) → `npx wrangler deploy` (człowiek, wyłącznie `wrangler deploy`) → `SMOKE_READONLY=1 BASE_URL=<produkcja> npm run smoke` → ocena jednej prawdziwej fiszki na produkcji i odczyt jej `due_at`.

### Success Criteria:

#### Manual Verification:

- Migracja wypchnięta przez człowieka; `npx supabase migration list --linked` pokazuje `20261129140000` po obu stronach
- Hostowana baza ma trzy nowe kolumny z CHECK-ami, uprawnienia UPDATE dla `authenticated` nienaruszone, istniejące fiszki mają wartości domyślne
- Worker wdrożony przez człowieka poleceniem `npx wrangler deploy`
- Odczytowy smoke na produkcji przechodzi
- Jedna fiszka oceniona na produkcji ma `due_at` przesunięty o oczekiwany interwał

---

## Testing Strategy

### Unit Tests:

- `scripts/test-scheduler.mjs`: tabela przypadków reguły (Good/Hard/Easy/Again, podłoga i sufit łatwości, obcięcie interwału, `25 × 2.20 = 55`, `50 × 2.20 = 110`, `10 × 1.30 = 13`, obcięcie `repetitions` do 1000, `dueAt`).

### Integration Tests:

- `scripts/test-rls.mjs`: domyślne wartości, ograniczenia CHECK (`23514`), izolacja kont, zapis własnego stanu.
- `scripts/smoke.mjs`: 401/400/403/404/200/409 trasy oceny, znikanie fiszki z `/dashboard/review`.

### Manual Testing Steps:

1. Zaloguj się, wejdź w `/dashboard/review`, odsłoń odpowiedź i oceń fiszkę „Dobre”; odśwież stronę — fiszka nie wraca.
2. Oceń kolejno fiszki „Nie pamiętam”, „Trudne”, „Łatwe” i sprawdź w bazie `interval_days/ease_factor/repetitions`.
3. Zatrzymaj serwer i spróbuj ocenić — pojawia się komunikat, fiszka zostaje.

## Performance Considerations

Ocena to jeden odczyt i jeden zapis po kluczu głównym (plus indeks `(user_id, due_at)` dla zapytania sesji); wymagań niefunkcjonalnych dla powtórek PRD v2 nie określa (`roadmap.md:205`), więc przyjęto zwykły czas odpowiedzi trasy API bez osobnego budżetu. Zapytanie o fiszki po terminie nadal nie ma limitu (S-07, F4 zaakceptowane).

## Migration Notes

Istniejące fiszki dostają `interval_days=0, ease_factor=2.5, repetitions=0` i `due_at` bez zmian, więc pierwsza ocena `Good` ustawia je jak świeże (powt. 1, 1 dzień). Migracja jest wstecznie zgodna ze starym Workerem (domyślne wartości; stare zapytania wskazują jawne kolumny), a wydanie wymaga kolejności migracja → Worker. Rollback Workera nie cofa migracji; kolumny zostają nieużywane.

## References

- Related research: `context/changes/rate-and-reschedule-cards/research.md`
- Prior change: `context/archive/2026-11-29-review-due-cards/plan.md` (granice S-07/S-08), `reviews/impl-review.md` (F3)
- PRD: `context/foundation/prd-v2.md:81-87` (reguła), `context/foundation/roadmap.md:160-173` (S-08)
- Trasa wzorcowa: `src/pages/api/flashcards/index.ts:7-91`; hook wzorcowy: `src/components/hooks/useFlashcardList.ts:46-67`
- Testy: `scripts/smoke.mjs:134-145`, `scripts/test-rls.mjs:174-186`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Reguła planowania i model danych

#### Automated

- [x] 1.1 Migracja stosuje się czysto na lokalnym Supabase: `npx supabase migration up` — 97b3056
- [x] 1.2 Test funkcji harmonogramu przechodzi: `npm run test:scheduler` — 97b3056
- [x] 1.3 Sprawdzenia RLS przechodzą (z nowymi): `node scripts/test-rls.mjs` — 97b3056
- [x] 1.4 Lint przechodzi: `npm run lint` — 97b3056
- [x] 1.5 Kontrola typów przechodzi: `npx astro check` — 97b3056

### Phase 2: Trasa API oceny

#### Automated

- [x] 2.1 Lint przechodzi: `npm run lint` — 6c55916
- [x] 2.2 Kontrola typów przechodzi: `npx astro check` — 6c55916
- [x] 2.3 Build przechodzi: `npm run build` — 6c55916
- [x] 2.4 Smoke lokalnie przechodzi (z nowymi krokami): `BASE_URL=http://localhost:4321 npm run smoke` — 6c55916

### Phase 3: Ocena w sesji powtórki

#### Automated

- [x] 3.1 Lint przechodzi: `npm run lint` — 298f45e
- [x] 3.2 Kontrola typów przechodzi: `npx astro check` — 298f45e
- [x] 3.3 Build przechodzi: `npm run build` — 298f45e
- [x] 3.4 Smoke lokalnie przechodzi: `BASE_URL=http://localhost:4321 npm run smoke` — 298f45e

#### Manual

- [x] 3.5 Cztery przyciski ocen pojawiają się dopiero po „Pokaż odpowiedź” — 298f45e
- [x] 3.6 Ocena przesuwa do następnej fiszki, a po odświeżeniu strony oceniona fiszka nie wraca do kolejki — 298f45e
- [x] 3.7 Po ocenie wszystkich fiszek strona pokazuje „Brak fiszek do powtórki” z najbliższym terminem — 298f45e
- [x] 3.8 Przy błędzie zapisu (np. serwer zatrzymany) fiszka zostaje, widać komunikat, a przyciski działają ponownie — 298f45e
- [x] 3.9 Komunikat końca sesji i link „Sprawdź najbliższą powtórkę” działają — 298f45e
- [x] 3.10 Nawigacja klawiaturą: fokus trafia na przyciski ocen po odsłonięciu i na nową kartę po ocenie — 298f45e
- [x] 3.11 „Moje fiszki” działa bez zmian — 298f45e

### Phase 4: Weryfikacja wydania (zatwierdza człowiek)

#### Manual

- [ ] 4.1 Migracja wypchnięta przez człowieka; `npx supabase migration list --linked` pokazuje `20261129140000` po obu stronach
- [ ] 4.2 Hostowana baza ma trzy nowe kolumny z CHECK-ami, uprawnienia UPDATE dla `authenticated` nienaruszone, istniejące fiszki mają wartości domyślne
- [ ] 4.3 Worker wdrożony przez człowieka poleceniem `npx wrangler deploy`
- [ ] 4.4 Odczytowy smoke na produkcji przechodzi
- [ ] 4.5 Jedna fiszka oceniona na produkcji ma `due_at` przesunięty o oczekiwany interwał
