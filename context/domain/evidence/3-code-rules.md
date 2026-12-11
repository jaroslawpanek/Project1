# Evidence: rules guarded in the code

Zakres: całe repozytorium (jedna aplikacja Astro + Supabase, wg `0-sources.md`). Przeszukane warstwy: migracje SQL (`supabase/migrations/*.sql`, 5 plików, przeczytane w całości), `supabase/config.toml` (tylko sekcja `[auth]`), `wrangler.jsonc`, `astro.config.mjs`, middleware, trasy API (`src/pages/api/**`, wszystkie 6), strony `.astro` (`dashboard*`, `auth/*`, `index`), serwisy (`src/lib/services/*`), `src/lib/*`, `src/types.ts`, hooki i komponenty UI (guardy: `disabled`, potwierdzenia, walidacja formularzy), testy integracyjne (tylko nagłówki `it(...)` i jeden cytowany test, jako dowód zamierzonego zachowania). Wzorce grep: `service_role|auth.admin|cron|scheduled|queues|triggers|createClient\(|disabled|MAX_|catch`. Nie czytano: `src/components/ui/*` (wyłączone), `tests/e2e/*`, pełnych treści testów, `src/layouts`, `Topbar/Banner/Welcome`, `scripts/test-*.mjs`, `scripts/smoke.mjs`. Wszystkie numery linii zweryfikowane w tej sesji.

Tabela domenowa: jedna tabela `public.flashcards` (fiszka z polami SM-2). Brak innych tabel domenowych w migracjach.

## Guarded rules

Reguły to wnioski (inference); cytaty i numery linii to evidence.

### G1. Fiszka należy do jednego użytkownika; widzi ją i zmienia tylko właściciel

| rule | guarded at | paths covered | strictness | failure handling |
| --- | --- | --- | --- | --- |
| Użytkownik czyta/wstawia/zmienia/usuwa wyłącznie własne fiszki | DB: `supabase/migrations/20261123120000_create_flashcards.sql:40` `alter table public.flashcards enable row level security;`; polityki `:43-47` (`using ((select auth.uid()) = user_id)`), `:50-55` insert `with check`, `:57-63` update `using`+`with check` ("the row must stay owned by the caller"), `:65-70` delete | wszystkie ścieżki zapisu/odczytu przez klienta z ciasteczkiem użytkownika (`src/lib/supabase.ts:11` używa `SUPABASE_KEY`, jedyny klient w kodzie) | hard (data) | brak błędu: RLS zwraca 0 wierszy; trasy mapują to na 404 (`rate.ts:69-71`, `index.ts:95-97`) -> named error |
| Anon nie ma dostępu | DB: `:72-96` polityki `... to anon using (false)` / `with check (false)`; brak `GRANT` dla anon: `20261123180000_grant_flashcards_privileges.sql:9` `grant select, insert, update, delete on table public.flashcards to authenticated;` | wszystkie | hard (data) | 42501 / 0 wierszy (potwierdza test `tests/integration/rls-isolation.test.ts:196`) |
| `user_id` nie pochodzi z klienta | DB: `create_flashcards.sql:10` `user_id uuid not null default auth.uid() references auth.users (id) on delete cascade`; app: `index.ts:47` komentarz "user_id is filled by the column default (auth.uid())", schemat `index.ts:10-20` nie przyjmuje `user_id` (zod domyślnie odrzuca nieznane klucze po cichu) | POST `/api/flashcards` | hard (data) | n/d |
| Usunięcie konta usuwa fiszki | DB: `create_flashcards.sql:10` `on delete cascade` | konto -> fiszki | hard (data) | n/d |

### G2. Fiszka ma niepusty przód (<=1000) i tył (<=2000)

| rule | guarded at | paths covered | strictness | failure handling |
| --- | --- | --- | --- | --- |
| Przód 1-1000, tył 1-2000 znaków po `btrim` | DB: `create_flashcards.sql:11-12` `check (char_length(btrim(front)) between 1 and 1000)` / `... back ... between 1 and 2000`; app: `index.ts:14-15` (`.trim().min(1,...).max(1000,...)`), `flashcard-generator.ts:28-29` (schemat odpowiedzi modelu; komentarz `:23` "bounds match the DB CHECK constraints"); UI: brak limitu na polach edycji propozycji (`FlashcardGeneratorView.tsx:148-163` `<Textarea>` bez `maxLength`) | zapis (POST) i generowanie | hard (data) | zapis: `index.ts:49-54` błąd DB -> logowany + generyczne 500 "Nie udało się zapisać fiszek" (generic error). Schemat zod daje named error 400 wcześniej. |
| Zapis 1-50 fiszek naraz | app: `index.ts:18-19` `.min(1, "Zaznacz co najmniej jedną fiszkę.").max(50)` (liczba 50 literalna, bez stałej); UI: `FlashcardGeneratorView.tsx:168` `disabled={busy \|\| selectedCount === 0}` | POST `/api/flashcards` | hard (app) | named error 400 (brak komunikatu dla >50: domyślny komunikat zod) |
| Propozycji generatora max 20 | app: `flashcard-generator.ts:13` `MAX_PROPOSALS = 20`, `:32` `.max(MAX_PROPOSALS)`, prompt `:21` | generowanie | hard (app) | GenerationError `:110` "Model response did not match the expected format" -> 502 |

### G3. Tekst źródłowy do generowania: 1-5000 znaków

| rule | guarded at | paths covered | strictness | failure handling |
| --- | --- | --- | --- | --- |
| Tekst źródłowy niepusty i <=5000 | app: `types.ts:2` `MAX_SOURCE_TEXT_LENGTH = 5000`; `generate.ts:10-16` zod `.min(1,"Wklej tekst źródłowy.").max(MAX_SOURCE_TEXT_LENGTH,...)`; UI: `FlashcardGeneratorView.tsx:40` `tooLong`, `:84` `disabled={busy \|\| tooLong \|\| text.trim().length === 0}` | POST `/api/flashcards/generate` | hard (app) (serwer) + duplikat po stronie klienta | named error 400 (`generate.ts:32-34`) |
| Generowanie tylko dla zalogowanych | `generate.ts:22-24` `if (!context.locals.user) { return json({ error: "Musisz być zalogowany." }, 401); }` | `/api/flashcards/generate` (NIE jest pod `PROTECTED_ROUTES`; chroni sam handler) | hard (app) | named error 401 |
| Brak klucza LLM -> odmowa | `generate.ts:26-29` | generate | hard (app) | `reportError` + 500 |

Uwaga: generowanie nie zapisuje niczego (propozycje nie są trwałe; zapis to osobne wywołanie `POST /api/flashcards`, `useFlashcardGenerator.ts:52`). Reguła "propozycja trafia do bazy dopiero po akceptacji" jest wymuszona strukturalnie: `generate.ts` nie importuje klienta bazy (inference).

### G4. Powtórka: fiszka jest "do powtórki", gdy `due_at <= teraz`; ocena tylko dla fiszek w terminie

| rule | guarded at | paths covered | strictness | failure handling |
| --- | --- | --- | --- | --- |
| Do powtórki = `due_at <= now()` | DB: `add_flashcards_due_at.sql:14` komentarz kolumny "due when due_at <= now()", `:12` `add column due_at timestamptz not null default now()`; app: odczyt `review.astro:19` `.lte("due_at", nowIso)`; kolejność `:20-21` | odczyt kolejki powtórek | hard (app) dla kolejki | błąd zapytania: `review.astro:43` `reportError`, komunikat `:72-76` |
| Nie można ocenić fiszki, której termin jeszcze nie nadszedł | `rate.ts:82-84` `if (new Date(row.data.due_at).getTime() > now.getTime()) { return json({ error: "Ta fiszka nie jest jeszcze do powtórki." }, 409); }` | POST `/api/flashcards/rate` | hard (app) (DB przyjmie bezpośredni UPDATE, patrz sekcja "Writers...") | named error 409 |
| Ocena tylko z listy `again/hard/good/easy` | `types.ts:31` `REVIEW_GRADES`; `rate.ts:13` `z.enum(REVIEW_GRADES, "Nieprawidłowa ocena.")` | rate | hard (app) | named error 400 |
| Ocena tylko po odsłonięciu odpowiedzi | UI: `useReviewSession.ts:27-28` `if (!current \|\| !revealed \|\| saving) return;`; `ReviewSession.tsx:92,116` przycisk "Pokaż odpowiedź" przed ocenami | UI sesji powtórek | client-only | cichy powrót (brak komunikatu); API nie wie o "odsłonięciu" |
| Ocena jednokrotna (brak podwójnej oceny przy współbieżności) | `rate.ts:96-108` zapis warunkowy `.eq("id", id).eq("due_at", row.data.due_at)`; `:113-115` `if (updated.length === 0) { return json({ error: "Fiszka została już oceniona." }, 409); }`; UI: `saving` blokuje `rate` (`useReviewSession.ts:28`) i przyciski (`ReviewSession.tsx:105`) | rate | hard (app), optymistyczna współbieżność, nie transakcja | named error 409 |
| Własność fiszki przy ocenie | `rate.ts:59` komentarz "RLS restricts the read to the caller's rows"; `:60-64` select `.eq("id", id).maybeSingle()` bez filtra `user_id` (polega na RLS); `:69-71` 404 | rate | hard (data) (przez RLS), brak jawnego filtra w aplikacji | named error 404 (identyczny jak dla nieistniejącej) |

### G5. Stan SM-2 w granicach

| rule | guarded at | paths covered | strictness | failure handling |
| --- | --- | --- | --- | --- |
| `due_at` skończone (nie `infinity`) | DB: `20261129130000_flashcards_due_at_finite.sql:9-11` `check (due_at > '-infinity'::timestamptz and due_at < 'infinity'::timestamptz)`; app: `rate.ts:20` `Number.isFinite(Date.parse(value))`; UI: `review.astro:45-52` (strona nie pada na nieparsowalnej dacie) | wszystkie zapisy | hard (data) | rate: `rate.ts:74-78` `reportError("rate.row_invalid",...)` + generyczne 500 |
| `interval_days` 0..36500, `ease_factor` 1.3..10, `repetitions >= 0` | DB: `20261129140000_add_flashcards_review_state.sql:16` `flashcards_interval_days_range check (interval_days between 0 and 36500)`, `:18` `flashcards_ease_factor_range check (ease_factor between 1.3 and 10)`, `:20` `flashcards_repetitions_nonneg check (repetitions >= 0)`; app: `review-scheduler.ts:6-12` (`MAX_INTERVAL_DAYS = 36_500`, `MIN_EASE = 130`, `MAX_EASE = 1000`, `MAX_REPETITIONS = 1000`), `:33,:34,:37` `clamp`/`Math.min` | wszystkie zapisy | hard (data); w aplikacji dodatkowo silently corrects (clamp) | scheduler **po cichu przycina** wynik do granic (`review-scheduler.ts:33-37`) -> *silently corrects*; wartość >1000 powtórek nie jest wykrywana, tylko ucinana (`:12` komentarz "Defensive bound (not part of SM-2)") |
| Reguła planowania SM-2 (ocena -> interwał/ease/powtórzenia) | `review-scheduler.ts:25-44`; "again" resetuje (`:21` komentarz, `:28-29` `repetitions = 0; intervalDays = 1`); interwały 1 / 6 / `ceil(prev*EF)` `:35-37` | rate (jedyne miejsce liczące termin) | hard (app); DB nie zna formuły | n/d |
| Nowa fiszka jest od razu "do powtórki", stan startowy 0/2.5/0 | DB: `add_flashcards_due_at.sql:12` default `now()`, `:4` komentarz "all cards are due immediately"; `add_flashcards_review_state.sql:15,17,19` defaults | insert | hard (data) | n/d |
| `updated_at` aktualizowany przy zmianie | DB: `create_flashcards.sql:24-37` trigger `flashcards_set_updated_at` `before update` | każdy UPDATE | hard (data) | n/d |

### G6. Usuwanie fiszek

| rule | guarded at | paths covered | strictness | failure handling |
| --- | --- | --- | --- | --- |
| Usunięcie 1-50 fiszek, identyfikatory UUID | `index.ts:22-27` `z.uuid(...)`, `.min(1,...)`, `.max(MAX_DELETE_IDS, "Zbyt wiele fiszek naraz.")`; `types.ts:20` `MAX_DELETE_IDS = 50`; UI: `useFlashcardList.ts:11,24` `MAX_SELECTED = MAX_DELETE_IDS`, zaznaczenie ponad limit ignorowane | DELETE `/api/flashcards` | hard (app) + client dla limitu zaznaczenia | named error 400 |
| Usunięcie wymaga potwierdzenia | UI: `useFlashcardList.ts:39-41` `if (!confirming) return;`; `FlashcardList.tsx:41-51,107` dialog "Usunąć zaznaczone fiszki (...)?" | UI listy | client-only (API nie żąda potwierdzenia) | cichy powrót |
| Usunięto 0 wierszy -> 404 | `index.ts:95-97` `if (data.length === 0) { return json({ error: "Nie znaleziono fiszki." }, 404); }` | DELETE | hard (app) | named error 404; UI traktuje 404 jako sukces (`useFlashcardList.ts:54-55`) |
| Usuwanie obcych fiszek odrzucone | RLS (G1) + `index.ts:84` komentarz; mieszane `[moje, cudze]` usuwa tylko moje, odpowiedź `{deleted: n}` bez informacji o pominiętych (`:99`) | DELETE | hard (data) | *silently corrects* (pominięcie cudzych id bez sygnału, o ile choć jedno usunięto) |

### G7. Dostęp do aplikacji: logowanie, trasy chronione

| rule | guarded at | paths covered | strictness | failure handling |
| --- | --- | --- | --- | --- |
| Trasy `/dashboard*` wymagają sesji | `src/middleware.ts:5` `const PROTECTED_ROUTES = ["/dashboard"];`, `:34-38` `if (!context.locals.user) { return context.redirect("/auth/signin"); }`; `startsWith` (`:34`) | strony `/dashboard`, `/dashboard/flashcards`, `/dashboard/review` | hard (app) dla stron | redirect |
| Trasy API wymagają sesji (własny check, poza `PROTECTED_ROUTES`) | `generate.ts:22-24`, `index.ts:33-35` (POST), `index.ts:61-63` (DELETE), `rate.ts:34-36` | `/api/flashcards*` | hard (app) per handler (brak wspólnego guardu; każdy handler powtarza check) | named error 401 |
| `locals.user` pochodzi z `supabase.auth.getUser()` (weryfikacja po stronie serwera) | `middleware.ts:15-18` | wszystkie żądania | hard (app) | `middleware.ts:19-25` błąd auth -> `reportAuthErrorThrottled`, `user = null` (fail closed) |
| Ochrona CSRF/origin przy mutacjach | `index.ts:66-69` (DELETE), `rate.ts:39-42` `if (origin && origin !== context.url.origin) ... 403`; typ treści `index.ts:70-72`, `rate.ts:43-45` | DELETE `/api/flashcards`, POST `/api/flashcards/rate` | soft: brak na POST `/api/flashcards` (`index.ts:32-58`) i POST `/generate` (`generate.ts:21-47`) | named error 403/400 tam, gdzie jest |
| Hasło min. 6 znaków | UI: `SignUpForm.tsx:8` `MIN_PASSWORD_LENGTH = 6`, `:32-34`; potwierdzenie hasła `:37-40`; backend: `supabase/config.toml:175` `minimum_password_length = 6` (config lokalnego Supabase, produkcja nieweryfikowalna z repo) | rejestracja | client-only w kodzie aplikacji (`signup.ts:13-20` przekazuje `password` bez walidacji); backend Supabase egzekwuje wg konfiguracji | błąd Supabase -> redirect z `?error=` (`signup.ts:22-25`) |
| Format e-maila i niepuste hasło przy logowaniu | UI: `SignInForm.tsx:20-27`; brak walidacji w `signin.ts:13-14` (`form.get("email") as string`) | logowanie | client-only | błąd Supabase -> redirect (`signin.ts:22-25`) |

## Soft and client-only rules

| rule | guard | path that bypasses it |
| --- | --- | --- |
| Termin powtórki ustawia tylko algorytm | `rate.ts:82-84`, `review-scheduler.ts` | bezpośredni UPDATE przez Data API przez właściciela: `20261129140000_add_flashcards_review_state.sql:8` "The state is writable by the owner through the existing UPDATE policy (documented decision)"; test pinuje to zachowanie: `tests/integration/api-authorization.test.ts:195-196` `CONTRACT: the owner may write due_at and interval_days directly through the Data API`. Granty: `20261123180000_...:9` daje `update` na całej tabeli. (evidence) |
| Oceniać wolno tylko po odsłonięciu | `useReviewSession.ts:28` | `POST /api/flashcards/rate` bezpośrednio (API nie sprawdza odsłonięcia) |
| Potwierdzenie usunięcia | `useFlashcardList.ts:39` | `DELETE /api/flashcards` bezpośrednio |
| Min. długość hasła (aplikacja) | `SignUpForm.tsx:33` | `POST /api/auth/signup` bezpośrednio (`signup.ts:20`); zależy od ustawień Supabase (`config.toml:175`) |
| Limit 5000 znaków (UI) | `FlashcardGeneratorView.tsx:84` | odpowiednik serwerowy istnieje (`generate.ts:15`), więc nie jest to reguła tylko kliencka |
| Origin/Content-Type | `rate.ts:39-45`, `index.ts:66-72` | `POST /api/flashcards` i `POST /api/flashcards/generate` nie mają tych sprawdzeń (evidence: brak w `index.ts:32-58`, `generate.ts:21-47`); skutek zależy od ochrony Astro przed CSRF, której w tym kodzie nie badano (unknown) |
| Edycja propozycji przed zapisem (limity długości) | brak `maxLength` w `FlashcardGeneratorView.tsx:148-163` | błąd widoczny dopiero po zapisie: 400 z `index.ts:14-15` |
| Ograniczenie liczby wygenerowanych/zapisanych fiszek na użytkownika lub częstotliwości generowania | nie znaleziono (zakres: trasy API i migracje, przeczytane w całości; osobnego grepa na "quota" nie uruchamiano); brak limitu liczby fiszek w DB i brak limitu wywołań `/generate` w kodzie aplikacji | każde zalogowane żądanie może wywoływać zewnętrzne API LLM bez ograniczenia po stronie aplikacji (unknown: limity po stronie dostawcy/Cloudflare poza repo) |
| Deduplikacja fiszek | nie znaleziono guardu w zakresie migracji (brak `UNIQUE` poza `primary key`: `create_flashcards.sql:9`) i tras | ta sama treść może być zapisana wielokrotnie |

## Writers that work against a guard

- **Właściciel zmienia własny `due_at`/`interval_days`/`ease_factor`/`repetitions` poza algorytmem.** Polityka UPDATE `create_flashcards.sql:57-63` + grant `20261123180000_...:9` + komentarz `20261129140000_...:8`. Działa wbrew guardowi "oceniaj tylko fiszki w terminie" (`rate.ts:82-84`) i regule `scheduleReview`. Ograniczone tylko CHECK-ami zakresów (`:16,:18,:20`, `20261129130000_...:9-11`). Zamierzone ("documented decision"). (evidence)
- **Reset SM-2 przez "again"** (`review-scheduler.ts:28-29,31`): to zamierzona część reguły, nie obejście; zeruje `repetitions` i ustawia interwał 1 dzień (ease bez zmian).
- **Klienci uprzywilejowani:** `grep service_role|auth.admin` w `src scripts wrangler.jsonc astro.config.mjs .env.example supabase/config.toml package.json` nie znalazł dopasowań. Jedyna fabryka klienta to `src/lib/supabase.ts:6-22`, z kluczem `SUPABASE_KEY` (rodzaj klucza nieweryfikowalny z kodu: unknown, czy to anon/publishable). Brak klienta admin w kodzie aplikacji (evidence w tym zakresie).
- **Endpointy odpowiadające bez sesji:** `POST /api/auth/signin`, `/signup` (z założenia), `POST /api/auth/signout` (`signout.ts:4-9`, brak sprawdzenia sesji, tylko wylogowanie). Strony `/`, `/auth/*` publiczne. Wszystkie trasy `/api/flashcards*` zwracają 401 bez sesji. Nie znaleziono publicznego endpointu zwracającego dane fiszek.
- **Ciche nadpisanie ocen:** `scheduleReview` przycina (`clamp`) wartości poza granicami zamiast je odrzucić (`review-scheduler.ts:33-37`); wartość `ease_factor` spoza zakresu zapisana bezpośrednio jest już odrzucona przez CHECK, więc ucinanie jest głównie obroną.

## Failure handling

| miejsce | tryb | cytat / dowód |
| --- | --- | --- |
| `reportError` i warianty | *swallowed silently* (błąd samego raportowania) | `report-error.ts:76-82` wewnętrzny `catch { ... // Reporting must never break the request it is describing. }` (zamierzone, finding niskiej wagi) |
| Wszystkie błędy DB w trasach | *generic error* (log + ogólny komunikat 500) | `index.ts:54`, `index.ts:92`, `rate.ts:67,77,111`: "Nie udało się ... Spróbuj ponownie." (szczegóły tylko w logu) |
| Generowanie | *named error* (`GenerationError` ze statusem 502/504/500) | `flashcard-generator.ts:41-50`; `generate.ts:40-43`; błąd dostawcy nie jest przekazywany klientowi (`:95` komentarz) |
| Retry modelu | *logs and continues* (przejście na model zapasowy) | `flashcard-generator.ts:121-131` `console.error(...)`, `if (!err.retryable) break;` |
| Błąd auth w middleware | *logs and continues* (`user = null`, żądanie idzie dalej) | `middleware.ts:19-27`; strony chronione przekierują, API zwróci 401 (fail closed) |
| Brak konfiguracji Supabase | *logs and continues* w middleware i `createClient` (`supabase.ts:7-9` `reportErrorOnce` + `return null`); `signin.ts:17-19` redirect z komunikatem; trasy API: 500 `index.ts:43-45` | n/d |
| Błąd zapytania w `dashboard/flashcards.astro` / `review.astro` | *logs and continues* (renderuje komunikat) | `flashcards.astro:14`, `review.astro:43` |
| Błąd zapytania "najbliższa powtórka" | wynik błędu łączony z głównym (`review.astro:41` `dueError ?? nextError`) | bez osobnego rozróżnienia |
| Niepasujący wiersz przy ocenie | *generic error* + log tylko ścieżek pól | `rate.ts:73-78` |
| Klient: odpowiedzi 404/409 przy ocenie | *swallowed silently* po stronie UI (sesja idzie dalej bez komunikatu, ocena nie liczona) | `useReviewSession.ts:37-45`; użytkownik nie dowiaduje się, że ocena nie zapisała się (wprost opisane w komentarzu `:11-12`) |
| Klient: 404 przy usuwaniu | traktowane jak sukces | `useFlashcardList.ts:54-60` |
| Auth: nieprawidłowe dane formularza | 400 bez logu (zamierzone) | `signin.ts:10-12`, `signup.ts:10-12` |

## Atomicity

- **Zapis wielu fiszek** (`index.ts:48`): jedno `insert(array)` do PostgREST, czyli jedna instrukcja SQL; zapis wszystko albo nic. Częściowy zapis: nie występuje przy błędzie CHECK/RLS jednej fiszki (cała partia odrzucona, `index.ts:49-54`). Wniosek z budowy PostgREST (inference); w kodzie brak jawnej transakcji.
- **Usunięcie wielu** (`index.ts:86`): jedno `delete().in("id", ids)`; atomowe jako jedna instrukcja. Częściowe "sukcesy" dotyczą tylko pominięcia cudzych/nieistniejących id (patrz G6).
- **Ocena fiszki** (`rate.ts:60-108`): dwa kroki (SELECT, potem UPDATE) w osobnych wywołaniach, bez transakcji. Spójność zapewnia warunek `.eq("due_at", row.data.due_at)` (`:107`), czyli optymistyczna blokada na `due_at`. Przy wyścigu przegrywający dostaje 409 (`:113-115`). Brak częściowych zapisów (jedna instrukcja UPDATE czterech kolumn). Nie ma historii ocen (brak tabeli ani zapisu logu ocen: unknown, czy wymagana).
- **Generowanie -> zapis**: dwa niezależne wywołania (`generate.ts`, potem `index.ts` POST). Propozycje żyją tylko w stanie klienta (`useFlashcardGenerator.ts:15,35`); utrata przy odświeżeniu to zachowanie zamierzone (inference).
- **Rejestracja**: delegowana do Supabase Auth (`signup.ts:20`); brak własnych zapisów dodatkowych (np. profilu).

## Scheduled and asynchronous work

- `wrangler.jsonc:1-19`: brak kluczy `triggers`, `crons`, `queues`, `durable_objects`, `workflows`; są tylko `assets`, `workers_dev`, `preview_urls`, `observability`. (evidence)
- grep `cron|scheduled|queues|triggers` w `src scripts wrangler.jsonc astro.config.mjs .env.example supabase/config.toml package.json` zwrócił 0 dopasowań poza nazwami w komentarzach (brak trafień). Nie przeszukano `.github/`, `.husky/` (wyłączone w zakresie), ani `supabase/functions` (katalog nie występuje w `git ls-files`).
- Reguły zależne od czasu są obliczane leniwie przy żądaniu, bez zadań w tle: "do powtórki" liczone przy odczycie (`review.astro:11,19`), termin ustawiany przy ocenie (`rate.ts:81`, `review-scheduler.ts:42`). Brak przypomnień, wygasania ani sprzątania. Handler bez triggera lub trigger bez handlera: nie znaleziono.
- Asynchroniczne wywołanie zewnętrzne: generowanie LLM z timeoutami 20 s / 40 s i modelem zapasowym (`flashcard-generator.ts:8-11,85,121-131`); brak kolejki i ponowień poza zapasowym modelem.
- Nie istnieje (w tym zakresie) mechanizm wygasania sesji poza konfiguracją Supabase: `supabase/config.toml:158` `jwt_expiry = 3600` (konfiguracja lokalna).

## Unknowns

- Czy `SUPABASE_KEY` to klucz anon/publishable (kod tylko go używa; `astro.config.mjs:35`). Jeśli to klucz service-role, RLS byłby pomijany; nic w kodzie nie sugeruje tego (inference).
- Stan produkcyjnej konfiguracji Supabase (min. hasło, potwierdzenie e-maila: lokalnie `config.toml:209` `enable_confirmations = false`, `:175` `minimum_password_length = 6`). Brak dostępu poza repo.
- Ochrona przed CSRF na `POST /api/flashcards` i `/generate` (brak własnego checku Origin; zachowanie ramowe Astro nie badane).
- Rate limiting wywołań `/api/flashcards/generate` (brak w kodzie; ewentualne limity po stronie Cloudflare/Google poza repo).
- Czy `startsWith("/dashboard")` (`middleware.ts:34`) obejmuje niezamierzone ścieżki typu `/dashboardX` (tak: ochrona jest szersza niż ścieżki aplikacji; skutek bezpieczny).
- Niesprawdzone: `tests/e2e/*`, `src/layouts/*`, `Topbar/Banner/Welcome`, pełne testy integracyjne (przejrzano tylko nagłówki), `scripts/smoke.mjs`.

## Commands run

- `git ls-files | grep -vE ...` (lista plików w zakresie)
- `cat -n` na migracjach, `wrangler.jsonc`, `middleware.ts`, `src/lib/**`, trasach API, stronach `.astro`, hookach, `types.ts`
- `grep -nE "disabled|maxLength|MAX_|minLength|required|confirm|selected|length" src/components/*.tsx src/components/auth/*.tsx`
- `grep -rnE "service_role|SERVICE|createClient\(|auth\.admin|cron|scheduled|queues|triggers" src scripts wrangler.jsonc astro.config.mjs .env.example supabase/config.toml package.json`
- `grep -nE "enable_signup|enable_confirmations|minimum_password|..." supabase/config.toml`
- `grep -nE "^\s*(it|test|describe)\(" tests/integration/*.ts`
