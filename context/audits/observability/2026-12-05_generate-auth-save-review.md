---
type: observability-audit
date: 2026-12-05 18:19
mode: audit
commit: 79377cd
branch: main
dirty_tree: false
areas: [generate-flashcards, auth, save-rate-review]
area_source: user
runtime_proof: not-run
error_tracker: none in code (Cloudflare Workers Logs via wrangler.jsonc observability.enabled)
previous_report: null
findings: { critical: 3, high: 8, medium: 3, low: 4 }
---

# Audyt obserwowalności — generowanie fiszek, logowanie, zapis/powtórki (2026-12-05)

## 1. TL;DR

- **Cała aplikacja ma jeden wiersz logu błędu** (`flashcard-generator.ts:129`). Każda inna awaria po stronie serwera kończy się ogólnym komunikatem dla użytkownika i niczym dla osoby reagującej.
- **Obiekt błędu jest wyrzucany na granicy**: w ~12 miejscach `if (error) return generyczna odpowiedź` gubi kod, status i treść błędu Supabase. Zapis fiszek, który padnie na RLS, CHECK albo dryfie schematu, wygląda dla użytkownika i dla operatora tak samo jak chwilowy timeout.
- **Awaria uwierzytelniania jest niewidoczna**: błąd backendu auth wraca jako `302 /auth/signin?error=…` lub jako „użytkownik anonimowy” (middleware ignoruje `error` z `getUser()`), czyli wygląda jak masowe wylogowanie.
- **Brakujące sekrety Supabase** zamieniają aplikację w „wszyscy są wylogowani”: `createClient()` zwraca `null` bez żadnego sygnału.
- **Po stronie klienta** cztery gołe `catch {}` mapują każdy wyjątek na „Brak połączenia z serwerem”, w tym błędy w kodzie UI. Nie ma globalnych handlerów.

## 2. Capture model

Jak awaria przechodzi od kodu do człowieka w tym systemie:

- **Platforma:** Astro SSR na Cloudflare Workers (`wrangler.jsonc:2-3`), `nodejs_compat`. Workers Logs włączone w repozytorium (`wrangler.jsonc:16-18`).
- **Tracker błędów:** brak. Żadnego SDK w `src/` ani `package.json` (przeszukanie: `sentry|datadog|rollbar|bugsnag|otel` w `src/` = 0 trafień). `roadmap.md:63` potwierdza: „tylko `console.error` i `wrangler tail`”. Dobór narzędzia to temat `/10x-infra-research`, nie tego audytu.
- **Granice przechwytywania:** brak. Middleware (`src/middleware.ts:6-25`) nie ma `try/catch` ani kontekstu żądania. Brak `src/pages/500.astro`, brak `onerror`/`unhandledrejection`/error boundary w `src/`. Nieobsłużony wyjątek trafia wyłącznie do surowych logów platformy.
- **Logowanie:** jeden `console.error` (`src/lib/services/flashcard-generator.ts:129`). Zawiera nazwę modelu, komunikat i flagę `retryable`. Nie zawiera użytkownika, trasy, identyfikatora żądania ani statusu dostawcy poza tekstem komunikatu. Nie ma loggera ani pomocnika raportującego.
- **Czyszczenie / próbkowanie:** brak kodu (nie ma czego czyścić).
- **Tożsamość wdrożenia:** brak tagów wydania ani środowiska w kodzie. `preview_urls: false` (`wrangler.jsonc:14`) ogranicza ruch preview.

**Założenia (poza repozytorium, nie są ustaleniami):**

- Zbieranie logów Workers Logs działa na produkcji (potwierdza je `observability.enabled` w repozytorium; dostępność w panelu niezweryfikowana). *Niepotwierdzone przez użytkownika.*
- Retencja logów na planie Free to 3 dni, 200 tys. zdarzeń/dzień (`infrastructure.md:88`). *Niepotwierdzone.*
- Nikt nie ma reguł alertów na logach. W repozytorium ich nie ma i ustawia się je w panelu. *Niepotwierdzone.*
- Użytkownik nie podał objawu („błędy, których szukam, nie pojawiają się”), więc audyt nie był kierowany objawem.

## 3. What reaches the tracker

Wyłącznie statyczny widok (runtime nie uruchomiono). Tracker nie istnieje, więc kolumna oznacza „co trafia do logów platformy”, a nie do issue/alertu.

| Kształt awarii | Odpowiedź | Logi platformy | Verdict |
|---|---|---|---|
| Model AI: timeout / 5xx / sieć | 502/504 generyczny JSON | 1 wiersz per próba modelu (bez użytkownika/żądania) | widoczne, trudne do powiązania |
| Model AI: pusta/niepoprawna odpowiedź | 502 generyczny | 1 wiersz z komunikatem bez szczegółów | widoczne, niediagnozowalne |
| Brak `LLM_API_KEY` | 500 „nie skonfigurowane” | nic | **niewidoczne** |
| Błąd Supabase przy zapisie fiszek | 500 generyczny JSON | nic | **niewidoczne** |
| Błąd Supabase przy usuwaniu / ocenie | 500 generyczny JSON | nic | **niewidoczne** |
| Niezgodność schematu wiersza (`scheduleRowSchema`) | 500 generyczny JSON | nic | **niewidoczne** |
| Błąd Supabase przy logowaniu/rejestracji | 302 z `?error=` | nic | **niewidoczne** |
| Błąd backendu auth w middleware | użytkownik traktowany jak anonimowy → 302/401 | nic | **niewidoczne** |
| Błąd zapytania w SSR (`/dashboard/*`) | 200 z banerem błędu | nic | **niewidoczne** |
| Wyjątek w hooku klienta | komunikat „Brak połączenia” | nic (przeglądarka) | **niewidoczne** |
| Nieobsłużony wyjątek w trasie | domyślny 500 Astro | surowy wyjątek bez kontekstu | widoczne, bez kontekstu |

## 4. Systemic root causes

1. **Wzorzec „błąd → generyczna odpowiedź” bez zapisu przyczyny.** `if (error) return json({ error: "Nie udało się …" }, 500)` powtarza się w `index.ts:48-50, 82-84`, `rate.ts:63-65, 71-73, 104-106`, `signin.ts:15-17`, `signup.ts:15-17`, `review.astro:25-47`, `flashcards.astro:9-12`. To rozsądna lokalna decyzja (nie wyciekać szczegółów klientowi), ale nikt nie dopisał drugiej połowy: zapisu przyczyny po stronie serwera. Wyjaśnia B1, B2, C1–C4, C6.
2. **Brak miejsca na raportowanie.** W całym `src/` jest jeden `console.error`. Nie ma pomocnika, który niesie trasę, identyfikator użytkownika/encji, kod i przyczynę błędu. Dlatego każdy nowy handler powtarza wzorzec 1. Wyjaśnia A1, A2, P1.
3. **Cichy `null` z `createClient()`** (`supabase.ts:6-8`). Brak `SUPABASE_URL`/`SUPABASE_KEY` nie rzuca i nie loguje; middleware traktuje wtedy wszystkich jak anonimowych (`middleware.ts:9-16`). Wdrożenie z pomyłką w sekretach wygląda jak „wszyscy się wylogowali”. Wyjaśnia B3.
4. **Błędy uwierzytelniania mają ten sam kształt co oczekiwane odmowy.** Zły login, awaria Supabase Auth i limit żądań kończą się identycznym `302 /auth/signin?error=…`; w middleware `getUser()` ignoruje `error` (`middleware.ts:10-12`). Wyjaśnia B1, B2.
5. **Klient połyka wszystko.** Cztery gołe `catch {}` (`useFlashcardGenerator.ts:37, 66`, `useFlashcardList.ts:64`, `useReviewSession.ts:48`) wyświetlają „Brak połączenia z serwerem” dla każdego wyjątku, także błędów w kodzie (np. `data.proposals.map` na nieoczekiwanej odpowiedzi). Brak globalnych handlerów. Wyjaśnia C7.

## 5. Findings by area

### Generowanie fiszek (`/api/flashcards/generate`)

| # | Location | Category | Severity | What happens in production | Fix direction |
|---|---|---|---|---|---|
| A1 | `generate.ts:24-26` | swallowed | high | Brak `LLM_API_KEY` → każdy użytkownik dostaje 500 „Generowanie nie jest skonfigurowane”, brak wiersza logu. Główna funkcja produktu przestaje działać, a operator dowiaduje się od użytkowników. | Zalogować raz na żądanie (`console.error` z trasą) albo rzucić przy starcie; dodać do wspólnego helpera. |
| A2 | `generate.ts:36-39`, `flashcard-generator.ts:119-133` | logged-not-captured / missing-context | medium | Awaria modelu daje jeden wiersz na próbę, bez identyfikatora użytkownika/żądania i bez wiersza „ostateczny wynik”. Przy dwóch próbach trzeba ręcznie sklejać wiersze. Nic nie staje się alertem. | Jeden wiersz podsumowujący (trasa, user id, modele, statusy, czas) w `catch` trasy. |
| A3 | `flashcard-generator.ts:87-92, 99-101, 106-110` | identity-lost | medium | Przy pustej odpowiedzi, niepoprawnym JSON-ie lub niezgodności ze schematem błąd nie zawiera powodu zakończenia, blokady bezpieczeństwa (`promptFeedback`), problemów zod ani przyczyny (`cause`) z `fetch`. Nie ma jak odróżnić zmiany formatu dostawcy od przerwy w usłudze; `res.json().catch(() => null)` zjada treść błędu. | Przekazać `cause` do `GenerationError`; logować `finishReason` i `issues` (bez treści źródłowej). |
| A4 | `generate.ts:40` | missing-context | low | Inny wyjątek niż `GenerationError` jest rzucany dalej i kończy się domyślnym 500 bez JSON-a; w logach platformy trafia surowy wyjątek bez trasy i użytkownika. | Opakować w `catch` z logiem i generyczną odpowiedzią JSON. |

### Uwierzytelnianie (`/api/auth/*`, middleware)

| # | Location | Category | Severity | What happens in production | Fix direction |
|---|---|---|---|---|---|
| B1 | `signin.ts:13-17`, `signup.ts:13-17` | flattened-response | critical | Zły login (oczekiwany) i awaria Supabase Auth / limit żądań (incydent) kończą się tym samym `302 /auth/signin?error=<komunikat>` i bez logu. Awaria logowania dla wszystkich użytkowników jest niewidoczna dla operatora; użytkownicy widzą „błąd logowania”. | Logować `error.status`/`error.code`; wywoływać alarm tylko dla kodów innych niż `invalid_credentials`. |
| B2 | `middleware.ts:10-13` | missing-throw | critical | `getUser()` zwraca `{ error }` (zweryfikowane w `auth-js` `GoTrueClient.js` `_getUser`: błędy `AuthError` są zwracane, nie rzucane); kod ich nie odczytuje. Awaria backendu auth ustawia `locals.user = null`, a `/dashboard/*` przekierowuje na logowanie, API zwraca 401. Wygląda jak masowe wylogowanie; brak sygnału. | Odczytać `error`; logować wszystko poza `AuthSessionMissingError` (anonimowy użytkownik to norma). |
| B3 | `supabase.ts:6-8`, `middleware.ts:9-16`, `signin.ts:10-12`, `signup.ts:10-12` | swallowed | high | Brak sekretów Supabase po wdrożeniu: `createClient()` zwraca `null` bez logu, wszyscy są anonimowi, formularze przekierowują z „Supabase is not configured”. Aplikacja wygląda na działającą, tylko „nikt się nie loguje”. | Logować raz przy pierwszym `null`; w produkcji rzucić. |
| B4 | `signin.ts:5`, `signup.ts:5` | missing-context | low | `request.formData()` bez zabezpieczenia; zniekształcone body daje domyślny 500 bez kontekstu. | `try/catch` z krótkim logiem i 400. |

### Zapis, ocena i powtórki (`/api/flashcards`, `/dashboard/*`)

| # | Location | Category | Severity | What happens in production | Fix direction |
|---|---|---|---|---|---|
| C1 | `index.ts:47-50` | flattened-response | critical | Zapis fiszek (końcówka głównego przepływu „wklej → przejrzyj → zapisz”) przy błędzie Supabase (RLS, CHECK, dryf schematu, awaria) zwraca generyczny 500 bez logu. Użytkownik traci wygenerowane propozycje, a operator nie wie, że zapis w ogóle nie działa. | Logować `error.code/message/details` + user id + liczbę fiszek. |
| C2 | `index.ts:81-84` | flattened-response | high | Usuwanie fiszek: ten sam wzorzec, generyczny 500 bez logu. | Jak C1. |
| C3 | `rate.ts:58-65, 93-106` | flattened-response | high | Ocena fiszki: błąd odczytu lub aktualizacji → generyczny 500 bez logu; sesja powtórek się zatrzymuje. | Logować kod błędu + id fiszki; nie logować 404/409 jako błędów (oczekiwane). |
| C4 | `rate.ts:70-73` | identity-lost | high | `scheduleRowSchema` odrzuca wiersz (np. `ease_factor`/`due_at` w nieoczekiwanym kształcie): to sygnał uszkodzonych danych lub dryfu schematu, a użytkownik widzi „Nie udało się zapisać oceny”. Brak informacji, która fiszka i które pole. | Logować `row.error.issues` (ścieżki pól) + id fiszki, bez wartości. |
| C5 | `review.astro:15-47`, `flashcards.astro:9-12` | flattened-response | high | Błąd zapytania w SSR (`dueError`, `nextError`, `error`) renderuje baner na stronie ze statusem 200. Monitoring oparty na statusach nie widzi awarii bazy; w logach nic. Dodatkowo `notConfigured` (`review.astro:13`) podstawia sztuczny obiekt błędu. | Logować `error` w frontmatter; rozważyć 500 dla błędów innych niż konfiguracja. |
| C6 | `rate.ts:76-79, 107-108`, `index.ts:86-88` | noise (ryzyko przyszłe) | low | Dziś 404/409 nie są nigdzie logowane, więc nie ma szumu. Po dodaniu logów z C1–C4 te oczekiwane odpowiedzi nie mogą trafić na poziom błędu. | Ograniczenie dla poprawek, nie osobna poprawka. |
| C7 | `useFlashcardGenerator.ts:37, 66`, `useFlashcardList.ts:64`, `useReviewSession.ts:48` | swallowed | high | Gołe `catch {}` mapują dowolny wyjątek na „Brak połączenia z serwerem”: `res.json()` na odpowiedzi 200 bez JSON-a, `TypeError` na `data.proposals` itp. Błąd w kodzie UI wygląda jak problem z siecią, nic nie trafia do operatora. | `catch (err)` z `console.error` w przeglądarce i (po wyborze narzędzia) raportem; rozróżnić `TypeError: Failed to fetch` od reszty. |
| C8 | `read-error.ts:5` | swallowed | low | `res.json().catch(() => null)` ukrywa fakt, że serwer zwrócił nie-JSON (np. domyślny 500 HTML); klient pokazuje komunikat zastępczy. | Odróżnić w komunikacie „odpowiedź niebędąca JSON-em” (do konsoli). |

### Platforma / infrastruktura kodowa

| # | Location | Category | Severity | What happens in production | Fix direction |
|---|---|---|---|---|---|
| P1 | `src/` (cały) | missing-context | high | Brak jednego helpera raportującego błędy z trasą, user id i encją; każdy handler musiałby go wymyślać od nowa (stąd root cause 2). | Dodać `src/lib/report-error.ts` i używać go w C1–C5, A1–A2, B1–B3. |
| P2 | `middleware.ts:6-25` | coverage-gap | medium | Middleware nie ma `try/catch` ani kontekstu: wyjątek z `createClient`/`getUser` kończy się domyślnym 500 bez trasy i użytkownika; brak globalnego handlera po stronie klienta (`onerror`/`unhandledrejection`). | Owinąć middleware w `try/catch` z logiem; dodać krótki handler globalny w `Layout.astro`. |

## 6. Recommended fix order

1. **Helper raportujący + zapis przyczyny na granicach (root cause 1 i 2).** Zamyka C1, C2, C3, C4, C5, A1, A2, P1. *Ograniczenia:* nie logować treści fiszek, tekstu źródłowego ani e-maili (tylko kody, identyfikatory, liczby); nie logować 404/409 jako błędów (C6).
2. **Middleware i auth (root cause 4).** Odczytać `error` z `getUser()` i zalogować wszystko poza `AuthSessionMissingError`; w `signin`/`signup` logować `status`/`code`, a alarmować poza `invalid_credentials`. Zamyka B1, B2, P2. *Ograniczenie:* anonimowy użytkownik jest normą, więc bez filtrowania powstanie szum.
3. **Cichy `null` z `createClient()` (root cause 3).** Jednorazowy log lub wyjątek w produkcji. Zamyka B3.
4. **Klient (root cause 5).** `catch (err)` z logiem w konsoli i rozróżnieniem błędów sieci od błędów kodu; globalne handlery. Zamyka C7, C8. Raport do zewnętrznego narzędzia wymaga najpierw wyboru narzędzia (`/10x-infra-research`).
5. **Szczegóły generatora.** `cause`, `finishReason`, `issues` w `GenerationError`. Zamyka A3, A4.

## 7. Changes since last audit

Pominięte (pierwsze uruchomienie).

## 8. Method and limits

- **Metoda:** statyczna, wykonana ręcznie przez jednego audytora. Repozytorium jest małe (~2300 linii w `src/`), więc podagenty nie były potrzebne. Przeczytałem w całości: `middleware.ts`, `supabase.ts`, `read-error.ts`, `config-status.ts`, wszystkie trasy `src/pages/api/**`, oba serwisy w `src/lib/services/`, `review.astro`, `flashcards.astro` (frontmatter) i hooki w `src/components/hooks/`.
- **Sprawdzone w źródłach zależności:** `node_modules/@supabase/auth-js/dist/main/GoTrueClient.js`, `_getUser`: błędy `AuthError` są zwracane w `{ error }`, nie rzucane (podstawa B2). Wniosek o `AuthSessionMissingError` dla anonimowego użytkownika pochodzi z tego samego fragmentu.
- **Przeszukanie całego repozytorium:** `console.*` w `src/` (poza `kitchen-sink`): 1 trafienie. Gołe `catch {`: 5 (4 w hookach klienta, 1 w serwisie generatora). `.catch(() => null)`: 6. Wzorzec `sentry|datadog|…` w `src/`: 0.
- **Runtime:** nie uruchomiono (decyzja użytkownika). Wszystkie ustalenia są *wyłącznie statyczne*. Tabela w sekcji 3 jest wnioskiem z kodu, nie wynikiem sond. Harness sond nie powstał, więc nie ma polecenia do ponownego uruchomienia.
- **Nieweryfikowalne:** jak Workers Logs renderuje wiersze w panelu, retencja i limity planu, istnienie reguł alertów (wszystko poza repozytorium).
- **Pominięte celowo:** `kitchen-sink.astro` (tylko `astro dev`), komponenty UI bez logiki sieciowej, treść `dist/`.
- **Weryfikacja po poprawkach:** `/10x-observability-audit --verify context/audits/observability/2026-12-05_generate-auth-save-review.md`.
