# Reduce Worker CPU on the Cloudflare Free plan — Implementation Plan

## Overview

Konto Cloudflare jest na planie Free (limit 10 ms CPU na żądanie HTTP). Wcześniejsze pomiary pokazały 33–79 ms na zalogowanym `/dashboard`, a pomiar z `research.md` pokazał 2–25 ms na stronach publicznych. Plan: najpierw zmierzyć ścieżkę zalogowaną na produkcji, potem wprowadzić wyłącznie tanie poprawki uzasadnione liczbami (większe decyzje, w tym plan Paid, zostają dla człowieka), na końcu zmierzyć ponownie i porównać z kryterium: **mediana CPU ≤ 10 ms na każdej trasie, na ciepło; zimne starty raportowane osobno**.

## Current State Analysis

- Middleware woła `getUser()` dla każdego żądania, przed sprawdzeniem `PROTECTED_ROUTES = ["/dashboard"]` (`src/middleware.ts:5,12-18,34`). Każde żądanie tworzy nowy `createServerClient` (`src/lib/supabase.ts:11`).
- Dla gości (bez ciasteczka sesji) `getUser()` nie wykonuje żądania sieciowego (`node_modules/@supabase/auth-js/src/GoTrueClient.ts:3257-3259`); zmierzony anonimowy redirect `/dashboard` → 302 kosztował 1 ms CPU w 4 z 5 żądań (`research.md`).
- Strony publiczne kosztowały 2–25 ms CPU, a wall ≈ CPU (`research.md`, tabela pomiarów): koszt to render SSR i wyspy React z `client:load` (`src/pages/auth/signin.astro:14`, `src/pages/dashboard.astro:13`, `src/pages/dashboard/flashcards.astro:36`), plus prawdopodobnie ładowanie modułów (największy chunk `supabase_*.mjs`, 775 063 B).
- `context.locals.user` czytają: trasy API (`src/pages/api/flashcards/generate.ts:22`, `index.ts:33,61`, `rate.ts:34`), `src/pages/dashboard.astro:6`, `src/components/Topbar.astro:2` i kontekst błędów (`src/lib/report-error.ts:149`). Strony publiczne (`/`, `/auth/*`) same z niego nie korzystają.
- `wrangler.jsonc` nie ustawia `limits` ani `placement`; `observability.enabled` jest włączone.
- **Luka z researchu:** brak pomiaru żądań zalogowanych w tym uruchomieniu; nie wiadomo, czy 33 ms to SSR+React, parsowanie odpowiedzi `/user` czy ładowanie modułów.

## Desired End State

Raport `measurements.md` z pomiarem bazowym i końcowym tej samej procedury; mediana `cpuTime` ≤ 10 ms na ciepło na każdej mierzonej trasie albo jawna, uzasadniona liczbami decyzja człowieka (np. plan Paid) zapisana w `deploy-plan.md` Etap 7. Zimne starty (pierwsze żądanie po bezczynności) raportowane osobno i bez progu.

### Key Discoveries:

- Ograniczenie `getUser()` do tras chronionych daje na ścieżce anonimowej co najwyżej ok. 1 ms (`research.md`, Summary); samo w sobie nie rozwiąże problemu na trasach zalogowanych.
- Dokumentacja Cloudflare: limit dotyczy CPU, nie czasu oczekiwania na sieć; izolat toleruje sporadyczne przekroczenia, ale nie stałe (`deploy-plan.md` Etap 7).
- Wdrożenie produkcyjne robi człowiek (`CLAUDE.md`, Wdrożenie; `deploy-plan.md` Etap 6/7); agent może budować, `deploy --dry-run` i czytać logi.

## What We're NOT Doing

- Zmiany planu na Paid ani `limits.cpu_ms` — to decyzja człowieka, tu tylko jako opcja na bramce.
- Zamiany `getUser()` na `getClaims()` (zmienia kompromis bezpieczeństwa; osobna decyzja, `research.md` Open Questions 4).
- Zakładania kont testowych na produkcji (potwierdzenie e-mail włączone; pomiar na koncie użytkownika).
- Smart Placement i innych zmian opóźnień sieciowych — nie wpływają na CPU.
- Wdrażania na produkcję przez agenta bez wyraźnego polecenia człowieka w danej turze.
- Optymalizacji tras, które po pomiarze mieszczą się w 10 ms na ciepło.

## Implementation Approach

Trzy fazy z bramką decyzyjną między pomiarem a kodem. Pomiar to `wrangler tail --format json` na produkcji, podczas gdy człowiek przechodzi zalogowanym kontem przez trasy. Procedura pomiaru jest stała i opisana w `measurements.md`, aby faza 3 użyła dokładnie tej samej metody. Poprawki w fazie 2 są warunkowe: kandydaci (kolejność: najtańszy i najmniej widoczny dla użytkownika najpierw) wchodzą tylko, gdy dane z fazy 1 pokazują trasę powyżej 10 ms mediany na ciepło i człowiek akceptuje kandydata.

## Faza 1: Pomiar bazowy na produkcji

### Overview

Zebrać `cpuTime` dla ścieżki zalogowanej i dla tras publicznych przy stałej procedurze, żeby wiedzieć, które trasy przekraczają 10 ms na ciepło i ile kosztują zimne starty.

### Changes Required:

#### 1. Raport pomiarowy

**File**: `context/changes/reduce-worker-cpu/measurements.md`

**Intent**: Zapisać procedurę, surowe wartości `cpuTime` i podsumowanie (mediana, maks., zimne starty osobno) per trasa, aby faza 3 mogła je bezpośrednio porównać.

**Contract**: Sekcje: `Procedure` (wersja Workera z `wrangler deployments status`, data, konto bez danych osobowych, liczba żądań), `Baseline` (tabela: trasa, metoda, N, wartości, mediana, maks., zimny start), `Observations`. Procedura stała: GET `/`, `/auth/signin`, `/dashboard`, `/dashboard/flashcards`, `/dashboard/review` po 10 ciepłych żądań (przeładowania); `POST /api/flashcards/generate` i `POST /api/flashcards` po 5 (limit zużycia LLM i danych); zimny start = pierwsze żądanie po co najmniej 10 minutach bez ruchu, raportowane osobno. Surowy tail zostaje w katalogu scratchpad, poza repozytorium.

#### 2. Przebieg pomiaru

**File**: brak zmian w kodzie

**Intent**: Agent uruchamia `npx wrangler tail --format json` i parsuje wynik; człowiek loguje się własnym kontem i wykonuje kroki procedury; agent nie dotyka ciasteczek ani sekretów.

**Contract**: Parsowanie: `request.method`, ścieżka, `response.status`, `cpuTime`, `wallTime`, `outcome` z obiektów JSON tail. Fiszki testowe zapisane w trakcie człowiek usuwa po pomiarze (funkcja usuwania istnieje).

### Success Criteria:

#### Automated Verification:

- `measurements.md` istnieje i zawiera sekcje `Procedure`, `Baseline`, `Observations`: `ls context/changes/reduce-worker-cpu/measurements.md`
- Plik zawiera wiersze `Baseline` dla wszystkich 7 tras procedury (5 GET, 2 POST)
- Wszystkie zmierzone żądania mają `outcome: ok` w surowym tailu (brak błędów 1102)

#### Manual Verification:

- Człowiek przeszedł procedurę zalogowanym kontem (logowanie, generowanie, zapis, lista, powtórki) i potwierdził, że nie było błędów w UI
- Fiszki testowe zapisane podczas pomiaru zostały usunięte

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Faza 2: Bramka decyzyjna i poprawki warunkowe

### Overview

Na podstawie `measurements.md` zdecydować z człowiekiem, które trasy przekraczają 10 ms mediany na ciepło i czy tanie poprawki są uzasadnione; wprowadzić tylko zaakceptowane.

### Changes Required:

#### 1. Bramka decyzyjna

**File**: `context/changes/reduce-worker-cpu/measurements.md` (sekcja `Decision`)

**Intent**: Zapisać decyzję: (a) wszystkie trasy ≤ 10 ms mediany na ciepło → brak zmian w kodzie, przejście do fazy 3 z raportem; (b) trasy powyżej progu → wybór kandydatów lub decyzja o planie Paid poza tym changem.

**Contract**: Dla każdej trasy powyżej progu: wartość mediany, hipoteza przyczyny wsparta pomiarem, oczekiwany zysk kandydata, wpływ na UX/bezpieczeństwo, decyzja człowieka (zaakceptowano / odrzucono / Paid). Żaden kandydat nie wchodzi bez tego wpisu.

#### 2. Kandydat A — `getUser()` tylko tam, gdzie potrzebny (warunkowo)

**File**: `src/middleware.ts`

**Intent**: Pominąć utworzenie klienta i `getUser()` dla tras, które nie czytają `locals.user` (strony publiczne i `/auth/*`), zachowując `locals.user = null` oraz niezmienione zachowanie na `/dashboard` i `/api/flashcards/*`.

**Contract**: Niezmiennik: dla każdej trasy czytającej `locals.user` (`/dashboard*`, `/api/flashcards/*`, `Topbar.astro` jeśli używany, `report-error.ts:149`) wartość jest taka sama jak dziś; `PROTECTED_ROUTES` bez zmian; obserwowalność błędów auth (`reportAuthErrorThrottled`, `reportError`) nietknięta na ścieżkach, gdzie `getUser()` nadal działa. Oczekiwany zysk wg researchu: ok. 1 ms na ścieżce anonimowej — kandydat jest tani, ale nie rozwiąże trasy zalogowanej.

#### 3. Kandydat B — pominięcie renderu SSR wysp React (warunkowo)

**File**: `src/pages/auth/signin.astro`, `src/pages/dashboard.astro`, `src/pages/dashboard/flashcards.astro` (po jednym kandydacie na trasę przekraczającą próg)

**Intent**: Zastąpić `client:load` wariantem bez renderu serwerowego wyspy, jeśli pomiar wskaże SSR React jako główne źródło CPU na danej trasie.

**Contract**: Zmiana widoczna dla użytkownika (krótka pusta ramka zamiast gotowego HTML-a przed hydracją); wymaga osobnej akceptacji człowieka per trasa; `check:ui` i stany widoku z `CLAUDE.md` (default, error, empty, loading) bez regresji.

#### 4. Kandydat C — odroczenie ładowania ciężkich modułów (warunkowo)

**File**: miejsce wskazane pomiarem (kandydaci: import `@/lib/supabase` w `src/middleware.ts`, importy w trasach API)

**Intent**: Ładować ciężki moduł (`supabase_*.mjs`, 775 063 B) dopiero na trasach, które go potrzebują, jeśli pomiar zimnych startów wskaże ładowanie modułów jako główny koszt.

**Contract**: Dynamiczny `import()` bez zmiany publicznych sygnatur; kod ścieżek błędów nadal raportuje przyczynę (zasada „nie ukrywaj dowodów”, `CLAUDE.md`).

### Success Criteria:

#### Automated Verification:

- Sekcja `Decision` w `measurements.md` zawiera decyzję dla każdej trasy powyżej progu (albo wpis „brak tras powyżej progu”)
- Typy: `npx astro check`
- Lint (poza istniejącymi błędami CRLF `␍`): `npm run lint`
- Kontrola UI: `npm run check:ui`
- Testy: `npm run test:report-error` i `npm run test:integration`
- Build: `npm run build`
- Dry-run paczki: `npx wrangler deploy --dry-run`

#### Manual Verification:

- Człowiek zatwierdził wybór kandydatów (lub brak zmian) na bramce
- Lokalnie (`npm run preview` + lokalny Supabase): logowanie, `/dashboard`, generowanie, lista, powtórki działają jak przed zmianą; `npm run smoke` przechodzi
- Jeśli kandydat B: widok trasy w stanach default/loading/error sprawdzony wizualnie

**Note (2026-12-05, bramka fazy 2):** człowiek zdecydował o braku zmian w kodzie (patrz `measurements.md`, sekcja `Decision`). Kryteria „testy integracyjne” (`npm run test:integration` wymaga lokalnego Supabase i aplikacji na :4321, nie uruchomiono), „lokalne przepływy i smoke” oraz „stany widoku kandydata B” są bezprzedmiotowe przy niezmienionym kodzie i zostały zaznaczone jako N/A za zgodą człowieka; pozostałe bramki uruchomiono na stanie wyjściowym.

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Faza 3: Pomiar końcowy i zamknięcie

### Overview

Zmierzyć ponownie tą samą procedurą po wdrożeniu (wykonuje człowiek), porównać z kryterium i zamknąć punkt o CPU w planie wdrożenia.

### Changes Required:

#### 1. Pomiar końcowy

**File**: `context/changes/reduce-worker-cpu/measurements.md` (sekcja `After`)

**Intent**: Powtórzyć dokładnie procedurę z fazy 1 na wdrożonej wersji i wpisać wyniki w tym samym formacie.

**Contract**: Ta sama lista tras, te same N, ten sam sposób raportowania zimnych startów; wersja Workera zapisana. Jeśli faza 2 nie zmieniła kodu, pomiar końcowy może pokrywać się z bazowym i faza zamyka się raportem bez ponownego wdrożenia.

#### 2. Aktualizacja planu wdrożenia

**File**: `context/deployment/deploy-plan.md` (Etap 7, punkt „Przekroczenie CPU 10 ms (Free)”; Etap 3, punkt o budżecie CPU)

**Intent**: Zapisać wynik (spełnione kryterium albo decyzja człowieka o planie Paid) i zamknąć oba punkty tylko wtedy, gdy dane to uzasadniają.

**Contract**: Wpis zawiera wersję Workera, wartości mediany per trasa i odwołanie do `measurements.md`; punkt otwarty pozostaje otwarty, jeśli kryterium nie jest spełnione i brak decyzji o Paid.

### Success Criteria:

#### Automated Verification:

- Sekcja `After` w `measurements.md` zawiera wiersze dla wszystkich tras z `Baseline`
- Mediana na ciepło ≤ 10 ms dla każdej trasy w `After` albo wpis o decyzji człowieka (np. Paid) w `Decision`
- Wszystkie żądania pomiaru końcowego mają `outcome: ok`

#### Manual Verification:

- Człowiek wdrożył wersję (jeśli faza 2 zmieniła kod) i przeszedł procedurę pomiaru
- Człowiek zaakceptował wpis w `deploy-plan.md`

**Note (2026-12-05):** faza 2 nie zmieniła kodu, więc nic nie wdrożono, a wiersz 3.4 jest N/A (zaakceptowane przez człowieka); pomiar końcowy pokrywa się z bazowym (ta sama wersja `ade3c1ec`).

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Testing Strategy

### Unit Tests:

- Istniejące `npm run test:report-error` musi przejść po każdej zmianie w middleware lub `report-error` (kandydat A/C).

### Integration Tests:

- `npm run test:integration` i `npm run smoke` na lokalnym Supabase po zmianach z fazy 2; smoke na produkcji tylko w trybie read-only (`SMOKE_READONLY=1`), bo pełny smoke tworzyłby konta.

### Manual Testing Steps:

1. Zalogowane konto: `/dashboard` → generowanie → zapis → `/dashboard/flashcards` → usuwanie → `/dashboard/review`.
2. Anonimowo: `/`, `/auth/signin`, redirect `/dashboard` → `/auth/signin`.
3. Po zmianie w middleware: wylogowanie i ponowne logowanie, odświeżenie `/dashboard` po wygaśnięciu sesji.

## Performance Considerations

Budżet: mediana CPU ≤ 10 ms na ciepło per trasa; zimne starty raportowane bez progu. Pomiar CPU to `cpuTime` z `wrangler tail`; czas oczekiwania na sieć się nie liczy, parsowanie i serializacja tak. Wnioski z jednego klienta i jednego punktu obecności (patrz `research.md`) nie uogólniają się na wszystkich użytkowników.

## Migration Notes

Brak migracji Supabase. Rollback wersji Workera jest przećwiczony (`deploy-plan.md`, weryfikacja końcowa, 2026-12-05): `npx wrangler rollback <VERSION_ID>`; punkt powrotu przed fazą 2 to wersja aktywna w chwili startu fazy (aktualnie `ade3c1ec-5028-4696-bb99-bf673a2a465f`). Wdrożenie produkcyjne wykonuje człowiek.

## References

- Related research: `context/changes/reduce-worker-cpu/research.md`
- Middleware: `src/middleware.ts:5,12-18,34-38`
- Klient Supabase: `src/lib/supabase.ts:11-24`
- Plan wdrożenia: `context/deployment/deploy-plan.md` (Etap 3 punkt o CPU, Etap 7)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Pomiar bazowy na produkcji

#### Automated

- [x] 1.1 measurements.md istnieje z sekcjami Procedure, Baseline, Observations — ffe5e3a
- [x] 1.2 Baseline zawiera wiersze dla wszystkich 7 tras procedury (5 GET, 2 POST) — ffe5e3a
- [x] 1.3 Wszystkie zmierzone żądania mają outcome ok (brak błędów 1102) — ffe5e3a

#### Manual

- [x] 1.4 Człowiek przeszedł procedurę zalogowanym kontem bez błędów w UI — ffe5e3a
- [x] 1.5 Fiszki testowe zapisane podczas pomiaru zostały usunięte — ffe5e3a

### Phase 2: Bramka decyzyjna i poprawki warunkowe

#### Automated

- [x] 2.1 Sekcja Decision zawiera decyzję dla każdej trasy powyżej progu albo wpis o braku takich tras — 4f495a4
- [x] 2.2 Typy przechodzą: npx astro check — 4f495a4
- [x] 2.3 Lint przechodzi poza istniejącymi błędami CRLF: npm run lint — 4f495a4
- [x] 2.4 Kontrola UI przechodzi: npm run check:ui — 4f495a4
- [x] 2.5 Testy przechodzą: npm run test:report-error i npm run test:integration — 4f495a4
- [x] 2.6 Build przechodzi: npm run build — 4f495a4
- [x] 2.7 Dry-run paczki przechodzi: npx wrangler deploy --dry-run — 4f495a4

#### Manual

- [x] 2.8 Człowiek zatwierdził wybór kandydatów lub brak zmian na bramce — 4f495a4
- [x] 2.9 Lokalnie logowanie, dashboard, generowanie, lista i powtórki działają, a npm run smoke przechodzi — 4f495a4
- [x] 2.10 Jeśli kandydat B: widok trasy w stanach default, loading i error sprawdzony wizualnie — 4f495a4

### Phase 3: Pomiar końcowy i zamknięcie

#### Automated

- [x] 3.1 Sekcja After zawiera wiersze dla wszystkich tras z Baseline — 13bb5c1
- [x] 3.2 Mediana na ciepło ≤ 10 ms dla każdej trasy albo wpis o decyzji człowieka w Decision — 13bb5c1
- [x] 3.3 Wszystkie żądania pomiaru końcowego mają outcome ok — 13bb5c1

#### Manual

- [x] 3.4 Człowiek wdrożył wersję (jeśli faza 2 zmieniła kod) i przeszedł procedurę pomiaru — 13bb5c1
- [x] 3.5 Człowiek zaakceptował wpis w deploy-plan.md — 13bb5c1
