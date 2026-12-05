---
type: observability-audit
date: 2026-12-05 18:52
mode: verify
commit: eabff1f
branch: main
dirty_tree: false
areas: [generate-flashcards, auth, save-rate-review]
area_source: arguments
runtime_proof: not-run
error_tracker: none in code (Cloudflare Workers Logs via wrangler.jsonc observability.enabled)
previous_report: context/audits/observability/2026-12-05_generate-auth-save-review.md
findings: { critical: 2, high: 2, medium: 2, low: 3 }
---

# Weryfikacja audytu obserwowalności — generowanie fiszek, logowanie, zapis/powtórki (2026-12-05)

Pole `findings` w frontmatterze liczy ustalenia **nadal otwarte** (poprzedni raport: 3 critical, 8 high, 3 medium, 4 low).

## 1. TL;DR

- **Zamknięte: 9 z 18 ustaleń w całości** (A1, A2, A4, C1, C2, C3, C4, C6, P1), a C5 częściowo (przyczyna logowana, status 200 został). Zamknięta jest cała przyczyna źródłowa 1 i 2 dla tras fiszek i stron SSR: `src/lib/report-error.ts` niesie trasę, użytkownika, `cf-ray`, encję, liczbę oraz allow-listowaną przyczynę (kod, status, komunikat).
- **Otwarte pozostaje całe uwierzytelnianie**: `signin`/`signup` nadal spłaszczają awarię Supabase Auth do `302 ?error=`, a middleware nadal ignoruje `error` z `getUser()`. To 2 z 2 pozostałych ustaleń krytycznych.
- **Cichy `null` z `createClient()` nadal jest cichy** i dotyka teraz więcej miejsc, bo nowe trasy zwracają „Baza danych nie jest skonfigurowana” bez logu (B3).
- **Klient bez zmian**: cztery gołe `catch {}` w hookach (C7) i brak globalnych handlerów (P2).
- **Dowód:** statyczny odczyt kodu plus `npm run test:report-error` (wszystkie kontrole PASS). Runtime nie był uruchamiany, więc nie ma dowodu przed/po z sond.

## 2. Capture model

Bez zmian względem poprzedniego raportu, poza nowym elementem:

- **Helper raportujący:** `src/lib/report-error.ts:62-82` zapisuje jedną linię JSON przez `console.error` (Workers Logs / `wrangler tail`). Pola z allow-listy: `event`, `route`, `userId`, `requestId`, `entityId`, `count`, `cause{name,code,status,message}`. Pomija `details`, `hint`, stack i zagnieżdżone `cause` (`report-error.ts:5-8, 36-52`). Długość pól ograniczona do 200 znaków, adresy e-mail są zastępowane (`report-error.ts:11-12, 21-24`). Nigdy nie rzuca (`report-error.ts:76-82`). `routeContext` bierze `cf-ray` jako identyfikator żądania (`report-error.ts:86-96`).
- **Użycie:** `generate.ts:25-45`, `index.ts:50, 88`, `rate.ts:66, 76, 110`, `flashcards.astro:14`, `review.astro:43`. Poza helperem został jeden stary `console.error` w `flashcard-generator.ts:129`.
- **Nadal brak:** trackera błędów, granicy w middleware (`middleware.ts:6-25`), `500.astro`, globalnych handlerów klienta, tagów wydania/środowiska.

**Założenia (poza repozytorium, nie są ustaleniami)** — bez zmian, nadal niepotwierdzone przez użytkownika: Workers Logs zbierane na produkcji; retencja 3 dni / 200 tys. zdarzeń na planie Free; brak reguł alertów w panelu.

## 3. What reaches the tracker

Wyłącznie statyczny widok (kolumna „Logi platformy” = linie `console.error` w Workers Logs; trackera nie ma).

| Kształt awarii | Odpowiedź | Logi platformy: przed → teraz | Verdict |
|---|---|---|---|
| Brak `LLM_API_KEY` | 500 | nic → `generate.not_configured` + trasa/user/cf-ray | **naprawione** |
| Model AI: awaria po ostatniej próbie | 502/504 | wiersz per próba → dodatkowo `generate.failed` z trasą/user/cf-ray/statusem | **naprawione** |
| Model AI: pusta/niepoprawna odpowiedź | 502 | komunikat bez powodu → bez zmian (brak `finishReason`/`issues`/`cause`) | nadal niediagnozowalne (A3) |
| Wyjątek inny niż `GenerationError` w generate | 500 JSON | surowy wyjątek → `generate.unexpected` | **naprawione** |
| Błąd Supabase przy zapisie / usuwaniu fiszek | 500 | nic → `flashcards.save_failed` / `delete_failed` + kod + liczba | **naprawione** |
| Błąd Supabase przy ocenie (odczyt/zapis) | 500 | nic → `rate.read_failed` / `update_failed` + id fiszki | **naprawione** |
| Niezgodność schematu wiersza | 500 | nic → `rate.row_invalid` + ścieżki pól (bez wartości) | **naprawione** |
| Błąd zapytania w SSR `/dashboard/*` | 200 + baner | nic → `*.query_failed`/`list_failed`; status nadal 200 | częściowo (C5) |
| Brak sekretów Supabase | 500 / redirect / anonim | nic → bez zmian | **nadal niewidoczne** (B3) |
| Błąd Supabase Auth przy logowaniu/rejestracji | 302 `?error=` | nic → bez zmian | **nadal niewidoczne** (B1) |
| Błąd backendu auth w middleware | anonim → 302/401 | nic → bez zmian | **nadal niewidoczne** (B2) |
| Wyjątek w hooku klienta | „Brak połączenia” | nic → bez zmian | **nadal niewidoczne** (C7) |
| Nieobsłużony wyjątek w middleware/trasie auth | domyślny 500 | surowy wyjątek → bez zmian | bez kontekstu (P2, B4) |

## 4. Systemic root causes

Status względem poprzedniego raportu:

1. **„Błąd → generyczna odpowiedź” bez zapisu przyczyny — zamknięta w trasach fiszek i stronach SSR, otwarta w auth.** Pozostały miejsca: `signin.ts:15-17`, `signup.ts:15-17` (B1).
2. **Brak miejsca na raportowanie — zamknięta.** Helper istnieje i jest przetestowany. Nowy kod (auth, middleware, klient) musi z niego korzystać; middleware i trasy auth jeszcze nie importują `report-error`.
3. **Cichy `null` z `createClient()` — otwarta** (`supabase.ts:6-8`). Skutek jest teraz szerszy, bo ten sam `null` obsługują bez logu: `index.ts:43-45, 80-82`, `rate.ts:55-57`, `signin.ts:10-12`, `signup.ts:10-12`, `middleware.ts:14-16`. Strony SSR celowo nie raportują braku konfiguracji (`flashcards.astro:13`, `review.astro:42`).
4. **Błędy auth mają ten sam kształt co oczekiwane odmowy — otwarta.** `middleware.ts:10-12` nadal pobiera tylko `data.user`. Ponownie sprawdzone w `node_modules/@supabase/auth-js/dist/main/GoTrueClient.js` (`_getUser`, ok. 2709-2733): `AuthError` jest zwracany w `{ error }`, nie rzucany; dla anonima zwracany jest `AuthSessionMissingError`.
5. **Klient połyka wszystko — otwarta.** `useFlashcardGenerator.ts:37, 66`, `useFlashcardList.ts:64`, `useReviewSession.ts:48`; `read-error.ts:5` bez zmian.

## 5. Findings

Tylko ustalenia otwarte (zamknięte są w sekcji 7). Numeracja jak w poprzednim raporcie.

| # | Location | Category | Severity | What happens in production | Fix direction |
|---|---|---|---|---|---|
| B1 | `signin.ts:13-17`, `signup.ts:13-17` | flattened-response | critical | Zły login i awaria Supabase Auth / limit żądań kończą się tym samym `302 ?error=<komunikat>` bez logu. Awaria logowania u wszystkich jest niewidoczna dla operatora. | `reportError` z `error.status`/`error.code` dla kodów innych niż `invalid_credentials`. |
| B2 | `middleware.ts:10-13` | missing-throw | critical | Awaria backendu auth ustawia `locals.user = null`; `/dashboard/*` przekierowuje, API zwraca 401. Wygląda jak masowe wylogowanie, bez sygnału. | Odczytać `error`; raportować wszystko poza `AuthSessionMissingError`. |
| B3 | `supabase.ts:6-8` + 8 miejsc z rootu 3 | swallowed | high | Pomyłka w sekretach po wdrożeniu: wszyscy anonimowi, zapis/ocena/usuwanie zwracają 500 „nie skonfigurowana”, a w logach pusto. Niezgodność z `generate.not_configured`, który już loguje. | Jednorazowy log przy pierwszym `null` (w `createClient`); w produkcji rzucić. |
| C7 | `useFlashcardGenerator.ts:37, 66`, `useFlashcardList.ts:64`, `useReviewSession.ts:48` | swallowed | high | Dowolny wyjątek (w tym błąd kodu UI) wygląda jak „Brak połączenia z serwerem”. | `catch (err)` z `console.error`; rozróżnić `Failed to fetch` od reszty. |
| A3 | `flashcard-generator.ts:87-92, 99-101, 106-110, 129` | identity-lost | medium | Brak `cause`, `finishReason`, `issues` zod; `res.json().catch(() => null)` zjada treść błędu. Nie odróżnisz zmiany formatu dostawcy od przerwy. Teraz `generate.failed` niesie `status` i komunikat, ale nie powód. | Przekazać `cause` do `GenerationError`; dodać `finishReason` i ścieżki `issues`. |
| P2 | `middleware.ts:6-25` | coverage-gap | medium | Wyjątek z `createClient`/`getUser` daje domyślny 500 bez trasy i użytkownika; brak `onerror`/`unhandledrejection` w kliencie. | `try/catch` z `reportError` w middleware; handler globalny w `Layout.astro`. |
| C5 | `review.astro:43-47`, `flashcards.astro:14` | flattened-response (resztka) | low | Przyczyna jest już logowana, ale odpowiedź nadal ma status 200 z banerem, więc monitoring oparty na statusach nie zobaczy awarii bazy. Obniżone z high: sygnał w logach istnieje. | Rozważyć 500 dla błędów innych niż brak konfiguracji. |
| B4 | `signin.ts:5`, `signup.ts:5` | missing-context | low | Zniekształcone body formularza → domyślny 500 bez kontekstu. | `try/catch` z logiem i 400. |
| C8 | `read-error.ts:5` | swallowed | low | Nie-JSON z serwera (np. domyślny 500 HTML) znika; klient pokazuje komunikat zastępczy. | Wskazać „odpowiedź niebędąca JSON-em” w konsoli. |

Uwaga do nowego helpera (nie jest ustaleniem): komunikaty Postgresa potrafią zawierać wartość podaną przez użytkownika (np. `invalid input syntax for type uuid: "…"`). Helper ogranicza je do 200 znaków i zastępuje e-maile, a `details`/`hint` odrzuca, więc ryzyko jest małe. Warto o tym pamiętać, jeśli kiedyś trafią tam inne pola.

## 6. Recommended fix order

Pozostałe, według usuniętej ślepoty na jednostkę wysiłku (helper już istnieje, więc 1 i 2 są tanie):

1. **Auth (root cause 4): B1, B2, P2.** Zaimportować `reportError` w `middleware.ts`, `signin.ts`, `signup.ts`. *Ograniczenie:* anonim to norma, więc filtrować `AuthSessionMissingError` i `invalid_credentials`, inaczej powstanie szum; nie logować e-maili.
2. **`createClient() === null` (root cause 3): B3.** Jedno miejsce w `supabase.ts` zamiast ośmiu wywołań. *Ograniczenie:* logować raz na instancję, nie na żądanie.
3. **Klient (root cause 5): C7, C8, część P2.** `console.error` + rozróżnienie błędu sieci. Zewnętrzny raport dopiero po wyborze narzędzia (`/10x-infra-research`).
4. **Szczegóły generatora: A3, B4.** `cause`/`finishReason`/`issues`, bez treści źródłowej.
5. **C5:** decyzja produktowa (status 500 vs baner), niski priorytet.

## 7. Changes since last audit

| Previous id | Status | Evidence |
|---|---|---|
| A1 | fixed | `generate.ts:26-28` raportuje `generate.not_configured` z `routeContext`. |
| A2 | fixed | `generate.ts:41` raportuje `generate.failed` (trasa, user, `cf-ray`, status z `GenerationError`). Wiersze per próba w `flashcard-generator.ts:129` nadal bez kontekstu, ale wiersz podsumowujący istnieje. |
| A3 | still open | `flashcard-generator.ts:87-92, 99-110`: bez zmian; `GenerationError` nie dostaje `cause`. |
| A4 | fixed | `generate.ts:44-45` łapie inne wyjątki, raportuje `generate.unexpected`, zwraca JSON. |
| B1 | still open | `signin.ts:15-17`, `signup.ts:15-17`: bez zmian, brak importu `report-error`. |
| B2 | still open | `middleware.ts:10-13`: bez zmian; zachowanie `getUser()` ponownie potwierdzone w `GoTrueClient.js`. |
| B3 | still open | `supabase.ts:6-8` bez zmian; zakres szerszy (nowe trasy zwracają „nie skonfigurowana” bez logu). |
| B4 | still open | `signin.ts:5`, `signup.ts:5`: bez zmian. |
| C1 | fixed | `index.ts:48-54`: `flashcards.save_failed` + kod, liczba fiszek, user, `cf-ray`; bez treści fiszek. |
| C2 | fixed | `index.ts:86-92`: `flashcards.delete_failed` + liczba id. |
| C3 | fixed | `rate.ts:65-67, 109-111`: `rate.read_failed`/`update_failed` + `entityId`; 404/409 nie są raportowane. |
| C4 | fixed | `rate.ts:73-78`: `rate.row_invalid` ze ścieżkami pól (bez wartości). |
| C5 | changed | `review.astro:43`, `flashcards.astro:14` logują przyczynę i pomijają brak konfiguracji; status 200 pozostaje (patrz tabela w sekcji 5, low). |
| C6 | fixed (ograniczenie dotrzymane) | 404/409 w `rate.ts:70, 83, 114` i `index.ts:96` nie są raportowane. |
| C7 | still open | Cztery gołe `catch {` w hookach bez zmian (przeszukanie: `src/components/hooks`). |
| C8 | still open | `read-error.ts:5` bez zmian. |
| P1 | fixed | `src/lib/report-error.ts` istnieje, jest używany w 5 plikach, ma test `scripts/test-report-error.mjs`. |
| P2 | still open | `middleware.ts:6-25` bez `try/catch`; brak `onerror`/`unhandledrejection` w `src/`. |

Rozkład (18 ustaleń): 9 fixed, 1 changed (C5, zostaje jako low), 8 still open. Otwartych w sumie 9 (8 + C5), co zgadza się z frontmatterem.

## 8. Method and limits

- **Metoda:** statyczna, ręczna, jeden audytor (repozytorium małe, podagenty zbędne). Ponownie przeczytano w całości: `generate.ts`, `index.ts`, `rate.ts`, `middleware.ts`, `supabase.ts`, `signin.ts`, `signup.ts`, `read-error.ts`, `report-error.ts`, frontmatter `review.astro` i `flashcards.astro`, wywołania `catch`/`console` w hookach i generatorze. `git diff --stat 79377cd..HEAD -- src` pokazuje 6 zmienionych plików (helper + 5 tras/stron), co zgadza się z zakresem zamkniętych ustaleń.
- **Uruchomione:** `npm run test:report-error`: wszystkie kontrole PASS (allow-lista, brak stack/`hint`/zagnieżdżonego `cause`, redakcja e-maili, obcinanie do 200 znaków, odporność na `null`/`undefined`/cykliczne/gettery rzucające, `routeContext`). Dowodzi zachowania helpera, **nie** tego, że trasy go wywołują; to wynika z odczytu kodu.
- **Runtime:** nie uruchomiono. Pierwszy audyt nie tworzył harnessu sond, więc nie ma zestawu do powtórzenia ani porównania przed/po. Wszystkie statusy „fixed” są potwierdzone statycznie. Aby zamienić je w dowód, wystarczy przy następnym uruchomieniu użyć `--runtime` (lokalny fałszywy endpoint, izolowany worktree).
- **Nieweryfikowalne:** jak Workers Logs renderuje linie JSON w panelu (czy `event`/`route` są filtrowalne), retencja, reguły alertów.
- **Weryfikacja po następnych poprawkach:** `/10x-observability-audit --verify context/audits/observability/2026-12-05_verify-generate-auth-save-review.md`.
