---
type: observability-audit
date: 2026-12-05 19:27
mode: verify
commit: 9098334
branch: main
dirty_tree: true
areas: [generate-flashcards, auth, save-rate-review]
area_source: arguments
runtime_proof: partial
error_tracker: none in code (Cloudflare Workers Logs via wrangler.jsonc observability.enabled)
previous_report: context/audits/observability/2026-12-05_verify-generate-auth-save-review.md
findings: { critical: 0, high: 1, medium: 2, low: 3 }
---

# Weryfikacja audytu obserwowalności — generowanie fiszek, logowanie, zapis/powtórki (2026-12-05, przebieg 2)

Pole `findings` liczy ustalenia **nadal otwarte** (poprzedni raport: 2 critical, 2 high, 2 medium, 3 low). Audytowane drzewo jest zmodyfikowane: faza 3 zmiany `auth-observability` (`signin.ts`, `signup.ts`) jest w stagingu i nie ma jeszcze commita; faza 1 (`150ebb2`) i faza 2 (`9098334`) są zatwierdzone.

## 1. TL;DR

- **Wszystkie ustalenia krytyczne są zamknięte.** B1 (spłaszczenie błędu auth w `signin`/`signup`) i B2 (ignorowany `error` z `getUser()`) zostały naprawione, a razem z nimi B3 (cichy `null` z `createClient()`) i B4 (niezabezpieczone `formData()`). Przyczyny źródłowe 3 i 4 z poprzedniego raportu są zamknięte.
- **Zamknięte 4 z 9 otwartych ustaleń w całości, jedno (P2) w połowie.** Pozostaje 5 ustaleń z poprzedniego raportu plus 1 nowe (N1).
- **Obserwowane w środowisku uruchomieniowym (nie tylko w kodzie):** brak sekretów Supabase daje jedną linię `supabase.not_configured` przy 6 żądaniach; anonimowy `/dashboard` nie daje linii; wyłączony Supabase daje po jednej linii `auth.signin_failed` / `auth.signup_failed` ze statusem 0 bez e-maila i hasła; zły login i zepsute body nie dają linii.
- **Otwarta pozostaje strona klienta** (C7, połowa P2): cztery gołe `catch {}` w hookach i brak globalnych handlerów. To jedyne ustalenie o ważności `high`.
- **Nowe, niskie (N1):** `signout.ts` odrzuca wynik `signOut()`; przeoczone w poprzednich przebiegach.

## 2. Capture model

Bez zmian co do platformy i trackera (brak SDK; Workers Logs włączone w `wrangler.jsonc:16-18`). Zmieniły się granice przechwytywania i helper:

- **Helper:** `src/lib/report-error.ts` ma teraz `isAuthIncident`, `reportAuthError` i `reportErrorOnce` obok `reportError` i `routeContext` (`report-error.ts:86-113`). Auth jest incydentem, gdy brak numerycznego `status` albo `status` to 0, 429 lub 5xx; `AuthSessionMissingError` i pozostałe 4xx są ciche.
- **Middleware:** `src/middleware.ts:12-37` czyta `error` z `getUser()` (linie 15-24), a wyjątek z wyszukiwania użytkownika jest raportowany i rzucany dalej (linie 28-37). `next()` pozostaje poza `try`.
- **Brak sekretów:** `src/lib/supabase.ts:7-8` wywołuje `reportErrorOnce("supabase.not_configured")` i dalej zwraca `null`.
- **Trasy auth:** `signin.ts:23`, `signup.ts:23` wywołują `reportAuthError` przed niezmienionym przekierowaniem; `formData()` jest w `try/catch` z 400 (`signin.ts:8-13`, `signup.ts:8-13`).
- **Nadal brak:** trackera, `500.astro`, `onerror`/`unhandledrejection` w `src/`, tagów wydania/środowiska.

**Założenia (poza repozytorium, nie są ustaleniami)** — bez zmian, nadal niepotwierdzone przez użytkownika: Workers Logs zbierane na produkcji; retencja 3 dni / 200 tys. zdarzeń na planie Free; brak reguł alertów w panelu. Nowe, potwierdzone lokalnie: preview/dev drukuje linie `console.error` workera na stdout.

## 3. What reaches the tracker (przed / po)

„Przed” = raport z 18:52 (statycznie). „Po” = stan z tego przebiegu. Kolumna „Dowód”: **R** = obserwowane w uruchomionej aplikacji (`astro preview`, lokalny Supabase), **U** = potwierdzone ręcznie przez użytkownika na `astro dev`, **S** = wyłącznie odczyt kodu.

| Kształt awarii | Przed | Po | Dowód |
|---|---|---|---|
| Brak `SUPABASE_URL`/`SUPABASE_KEY` | nic | jedna linia `supabase.not_configured` na instancję; odpowiedzi bez zmian | R: 6 żądań → 1 linia, `/dashboard` nadal 302 |
| Błąd backendu auth przy logowaniu | 302 `?error=`, nic w logach | `auth.signin_failed` z trasą i przyczyną (`AuthRetryableFetchError`, status 0) | R |
| Błąd backendu auth przy rejestracji | j.w. | `auth.signup_failed`, j.w. | R |
| Zły login (`invalid_credentials`) | 302, cisza | 302, cisza (zamierzone) | R: 302, 0 linii |
| Awaria `getUser()` w middleware | anonim, cisza | `auth.get_user_failed` z trasą i przyczyną; użytkownik nadal anonimowy | U (zalogowany użytkownik, zatrzymany Supabase) |
| Anonimowy `/dashboard` | cisza | cisza (zamierzone) | R: 3 trasy → 302, 0 linii |
| Wyjątek przy wyszukiwaniu użytkownika | domyślny 500 bez kontekstu | `auth.middleware_failed` + rzut dalej, nadal 500 | S (testowany tylko klasyfikator) |
| Zepsute body formularza auth | domyślny 500 bez kontekstu | 400 bez linii błędu (zamierzone) | R: `signin` i `signup` → 400, 0 linii |
| Model AI: pusta/niepoprawna odpowiedź | komunikat bez powodu | bez zmian | S |
| Błąd w hooku klienta | „Brak połączenia”, cisza | bez zmian | S |
| Błąd zapytania w SSR | log przyczyny, status 200 | bez zmian | S |

## 4. Systemic root causes

Status względem poprzedniego raportu:

1. **„Błąd → generyczna odpowiedź” bez zapisu przyczyny** — zamknięta w całej aplikacji po stronie serwera (trasy fiszek, strony SSR, trasy auth).
2. **Brak miejsca na raportowanie** — zamknięta; helper obejmuje teraz też klasyfikację auth i raportowanie jednorazowe.
3. **Cichy `null` z `createClient()`** — zamknięta w jednym miejscu (`supabase.ts:7-8`). Wszystkie dziewięć wywołań `createClient()` dziedziczy sygnał; ich lokalne gałęzie `null` (`index.ts:43-45, 80-82`, `rate.ts:55-57`, `signin.ts:16-18`, `signup.ts:16-18`, `middleware.ts:12-27`) nadal nie logują, ale nie muszą.
4. **Błędy auth mają ten sam kształt co oczekiwane odmowy** — zamknięta w middleware i trasach `signin`/`signup`. Pozostaje `signout.ts:6-8` (N1).
5. **Klient połyka wszystko** — otwarta, bez zmian (`useFlashcardGenerator.ts:37, 66`, `useFlashcardList.ts:64`, `useReviewSession.ts:48`; `read-error.ts:5`; brak globalnych handlerów w `src/`).

## 5. Findings

Tylko ustalenia otwarte. Numeracja jak w poprzednich raportach; N1 jest nowe.

| # | Location | Category | Severity | What happens in production | Fix direction |
|---|---|---|---|---|---|
| C7 | `useFlashcardGenerator.ts:37, 66`, `useFlashcardList.ts:64`, `useReviewSession.ts:48` | swallowed | high | Dowolny wyjątek (w tym błąd kodu UI, np. `data.proposals.map` na nieoczekiwanej odpowiedzi) wygląda jak „Brak połączenia z serwerem”; nic nie trafia do operatora. | `catch (err)` z `console.error`; odróżnić `Failed to fetch` od reszty. Raport zewnętrzny po wyborze narzędzia (`/10x-infra-research`). |
| A3 | `flashcard-generator.ts:99-110, 129` | identity-lost | medium | Pusta odpowiedź, niepoprawny JSON lub niezgodność ze schematem nie niosą `cause`, `finishReason` ani `issues`; `res.json().catch(() => null)` zjada treść błędu. Nie odróżnisz zmiany formatu dostawcy od przerwy w usłudze. | Przekazać `cause` do `GenerationError`; dodać `finishReason` i ścieżki `issues` (bez treści źródłowej). |
| P2 | `src/layouts/Layout.astro`, `src/` | coverage-gap (połowa kliencka) | medium | Brak `onerror`/`unhandledrejection`: błąd w zdarzeniu lub obietnicy klienta znika. Połowa serwerowa (middleware) jest naprawiona. | Krótki handler globalny w `Layout.astro`, razem z naprawą C7. |
| N1 | `src/pages/api/auth/signout.ts:6-8` | swallowed (nowe) | low | Wynik `supabase.auth.signOut()` jest odrzucany. Gdy wylogowanie zawiedzie, użytkownik trafia na `/` i może nadal mieć sesję, a operator nie ma żadnego sygnału. Przeoczone w poprzednich przebiegach. | `reportAuthError("auth.signout_failed", error, routeContext(...))` na zwróconym `error`. |
| C5 | `review.astro:43-47`, `flashcards.astro:14` | flattened-response (resztka) | low | Przyczyna jest logowana, ale odpowiedź ma status 200 z banerem; monitoring oparty na statusach nie zobaczy awarii bazy. | Rozważyć 500 dla błędów innych niż brak konfiguracji. |
| C8 | `read-error.ts:5` | swallowed | low | Nie-JSON z serwera (np. domyślny 500 HTML) znika; klient pokazuje komunikat zastępczy. | Wskazać „odpowiedź niebędąca JSON-em” w konsoli. |

Uwagi (nie ustalenia):
- Linie `auth.get_user_failed` z middleware mają `userId: null`, bo użytkownik nie jest jeszcze rozstrzygnięty; identyfikator żądania (`cf-ray`) wypełni się dopiero na Cloudflare, lokalnie go nie ma.
- `reportErrorOnce` daje jedną linię na izolat Workera, nie jedną globalnie; przy kilku izolatach zobaczysz kilka linii o tym samym zdarzeniu.
- Wygasły lub nieprawidłowy JWT zwraca z `getUser()` błąd 4xx i jest cichy. To zamierzone (nie szum), ale oznacza, że masowe unieważnienie sesji po stronie Supabase nie będzie widoczne tą ścieżką.

## 6. Recommended fix order

1. **Klient (root cause 5): C7, C8, połowa kliencka P2.** `catch (err)` z `console.error` i rozróżnieniem błędu sieci; globalne handlery w `Layout.astro`. *Ograniczenie:* raport do zewnętrznego narzędzia dopiero po wyborze narzędzia; nie logować treści fiszek ani e-maili.
2. **N1 (`signout.ts`).** Jedna linia z istniejącym `reportAuthError`; najtańsza z pozostałych poprawek.
3. **Szczegóły generatora: A3.** `cause`/`finishReason`/`issues` bez treści źródłowej.
4. **C5:** decyzja produktowa (status 500 vs baner), niski priorytet.

## 7. Changes since last audit

| Previous id | Status | Evidence |
|---|---|---|
| A3 | still open | `flashcard-generator.ts:99-110, 129` bez zmian; brak `cause`/`finishReason`/`issues` (przeszukanie: 0 trafień). |
| B1 | fixed | `signin.ts:23`, `signup.ts:23` wywołują `reportAuthError`. Zaobserwowane: wyłączony Supabase → po jednej linii `auth.signin_failed`/`auth.signup_failed` (status 0, bez e-maila); zły login → 302 i 0 linii. |
| B2 | fixed | `middleware.ts:15-24` czyta `error` z `getUser()` i raportuje incydenty. Zaobserwowane: anonimowy `/dashboard` → 0 linii; incydent potwierdzony przez użytkownika na `astro dev` (zatrzymany Supabase przy zalogowanej sesji). |
| B3 | fixed | `supabase.ts:7-8`. Zaobserwowane: bez sekretów 6 żądań → dokładnie 1 linia `supabase.not_configured`, `/dashboard` nadal 302. |
| B4 | fixed | `signin.ts:8-13`, `signup.ts:8-13`. Zaobserwowane: JSON zamiast formularza → 400 `Nieprawidłowe dane formularza`, 0 linii. |
| C5 | still open (low) | `review.astro:43-47`, `flashcards.astro:14` bez zmian: logowanie jest, status 200 pozostaje. |
| C7 | still open | Cztery gołe `catch {` w hookach bez zmian (przeszukanie `src/components/hooks`). |
| C8 | still open | `read-error.ts:5` bez zmian. |
| P2 | changed | Połowa serwerowa naprawiona: `middleware.ts:11-37` ma `try/catch` z `auth.middleware_failed` i rzutem dalej. Połowa kliencka otwarta: brak `onerror`/`unhandledrejection` w `Layout.astro` i `src/`. |

Z ustaleń zamkniętych wcześniej (A1, A2, A4, C1–C4, C6, P1) żadne nie wróciło: `reportError` jest wywoływany w tych samych miejscach (`generate.ts:27, 41, 44`, `index.ts:50, 88`, `rate.ts:66, 76, 110`).

Rozkład (9 otwartych w poprzednim raporcie): 4 fixed (B1–B4), 1 changed (P2), 4 still open (A3, C5, C7, C8). Otwartych teraz 6: 5 z poprzedniego raportu (A3, C5, C7, C8, P2) plus nowe N1.

## 8. Method and limits

- **Metoda:** statyczna, ręczna, jeden audytor (repozytorium małe). Ponownie przeczytano diffy `git diff eabff1f -- src` (5 plików), `middleware.ts`, `supabase.ts`, `signin.ts`, `signup.ts`, `signout.ts`, hooki klienta, `Layout.astro`, wywołania `catch`/`console` w całym `src/`.
- **Uruchomione:** `npm run test:report-error` (51 PASS, w tym przypadki `isAuthIncident`, `reportAuthError`, `reportErrorOnce`), `npm run lint`, `npx astro check` (0 błędów), `npm run build`, `npm run test:integration` (64 testy), wszystko zielone.
- **Runtime (częściowy, bez harnessu):** próby wykonano ręcznie na `astro preview` (port 4400) ze zbudowanym kodem, przeciw lokalnemu Supabase, w tym ze stosem zatrzymanym. Skrypty nie zostały zapisane w repozytorium, więc nie ma polecenia do identycznego powtórzenia. Pozytywny przypadek middleware (`auth.get_user_failed`) potwierdził użytkownik na `astro dev`; nie widziałem tej linii osobiście. Gałąź `auth.middleware_failed` (wyjątek przy wyszukiwaniu użytkownika) nie została wywołana w runtime.
- **Przeszkoda:** `astro dev` nie pozwala na drugą instancję projektu, więc próby poszły na `astro preview`. Preview czyta sekrety z `dist\server\.dev.vars` (kopii z builda), nie z głównego `.dev.vars`; pierwszy przebieg próby „brak sekretów” był przez to nieważny i został powtórzony.
- **Nieweryfikowalne:** jak Workers Logs renderuje linie JSON w panelu, retencja, reguły alertów (poza repozytorium).
- **Weryfikacja po następnych poprawkach:** `/10x-observability-audit --verify context/audits/observability/2026-12-05_verify-generate-auth-save-review-2.md`.
