---
date: 2026-12-05T20:03:48+01:00
researcher: Claude (Sonnet 5.5), na polecenie Jarosława Panka
git_commit: 932a17db1002e2a1047bb88de614abf70077fcf4
branch: main
repository: m1l1 (10xdevs-exercise)
topic: "Skąd bierze się zużycie CPU Workera na planie Cloudflare Free (limit 10 ms) i czy ograniczenie getUser() w middleware pomoże"
tags: [research, codebase, middleware, supabase, cloudflare-workers, cpu]
status: partial
last_updated: 2026-12-05
last_updated_by: Claude (Sonnet 5.5)
---

# Research: Skąd bierze się zużycie CPU Workera (Free, 10 ms)

**Date**: 2026-12-05T20:03:48+01:00
**Git Commit**: 932a17db1002e2a1047bb88de614abf70077fcf4 (wdrożona wersja `ade3c1ec`, `dist/` z 18:38 UTC, przed deployem 18:47 UTC; zgodność `dist/` z tym commitem nie była sprawdzana)
**Branch**: main

## Research Question

Zmierzone `cpuTime` z `wrangler tail` (plan Free, limit 10 ms CPU na żądanie HTTP): `/dashboard` 79 ms (zimny start) i 33 ms, `POST /api/flashcards/generate` 8–17 ms, `POST /api/flashcards` 10 ms, `/dashboard/flashcards` 14 ms. Hipoteza do zweryfikowania, nie do przyjęcia z góry: `supabase.auth.getUser()` w middleware na każdym żądaniu (także publicznym) jest istotnym źródłem CPU. Ustalić, skąd naprawdę bierze się CPU, zanim zapadnie decyzja o zmianie.

## Summary

- **Hipoteza „getUser() na stronach publicznych kosztuje CPU” nie znajduje potwierdzenia na sprawdzonej ścieżce żądań anonimowych.** Middleware wywołuje `getUser()` zawsze (`src/middleware.ts:18`), ale bez ciasteczka sesji biblioteka zwraca `AuthSessionMissingError` bez żądania sieciowego (`node_modules/@supabase/auth-js/src/GoTrueClient.ts:3257-3259`). Zgadza się to z pomiarem: anonimowy `/dashboard` (middleware + `getUser()` + redirect 302, bez renderu) zużył 1, 1, 1, 1 i 8 ms CPU w 5 żądaniach, z czasem ściennym 1–11 ms.
- **Strony publiczne kosztują więcej niż sama autoryzacja i bardzo się wahają.** W 5 anonimowych żądaniach: `/` 12, 2, 20, 6, 4 ms CPU; `/auth/signin` 25, 20, 22, 6, 4 ms. Różnica względem redirectu 302 to render Astro (SSR, `Layout.astro`, a na `/auth/signin` dodatkowo wyspa React `SignInForm` z `client:load`, `src/pages/auth/signin.astro:7,14`). W tych pomiarach `wall` ≈ `cpu`, więc czas jest z CPU, nie z czekania na sieć.
- **Przy tak wąskiej próbie nie da się wskazać jednej przyczyny.** Duży rozrzut tej samej trasy (np. `/auth/signin` 4–25 ms) wskazuje na efekty rozgrzania izolatu (zimny/ciepły start, kompilacja modułów), nie na stały koszt kodu trasy. Największy chunk serwerowy to `supabase_*.mjs` (775 063 B), ładowany przez `src/lib/supabase.ts:1`.
- **Ograniczenie `getUser()` do tras chronionych i `/api` przyniosłoby na ścieżce anonimowej co najwyżej ok. 1 ms na żądanie** (koszt zmierzony na redirectcie 302 jako dolne ograniczenie całej ścieżki middleware). Nie wpłynie na `/dashboard`, `/dashboard/flashcards` ani API, bo te trasy muszą znać użytkownika.
- **Luka (dlatego `status: partial`)**: nie zmierzono żądań zalogowanych. Zalogowane `getUser()` wywołuje `GET {SUPABASE_URL}/user` (`GoTrueClient.ts:3262`), czyli subrequest sieciowy; jego udział w CPU (parsowanie odpowiedzi, JSON, ewentualne odświeżenie tokenu) jest nieznany. 33 ms i 79 ms z `/dashboard` pochodzą z wcześniejszego pomiaru w `deploy-plan.md:85` (zalogowane konto), nie z tego uruchomienia.

## Detailed Findings

### Middleware i klient Supabase

- `onRequest` tworzy klienta (`createClient`, `src/middleware.ts:12`) i woła `getUser()` dla każdej trasy, także statycznych-w-treści stron publicznych; dopiero potem sprawdza `PROTECTED_ROUTES = ["/dashboard"]` (`src/middleware.ts:5,34`). `/api/*` nie jest w `PROTECTED_ROUTES`; endpointy API same wymagają użytkownika (anonimowe `POST /api/flashcards/generate` zwraca 401 w pomiarze).
- Każde żądanie tworzy nowy `createServerClient` (`src/lib/supabase.ts:11`). Nie zmierzono, ile CPU kosztuje samo utworzenie klienta; brak takiego pomiaru to luka.
- Przy błędzie `getUser()` middleware woła `reportAuthErrorThrottled` (`src/middleware.ts:21`); `AuthSessionMissingError` dla anonimowych jest przesiewany przez `isAuthIncident` (`src/lib/report-error.ts:118`). Nie sprawdzano, czy `isAuthIncident` wyklucza ten konkretny błąd; w pomiarze anonimowy redirect kosztował 1 ms, więc nie ma na to dowodu jako kosztu.
- `getUser()` bez `jwt` idzie przez `_useSession`; gdy brak `access_token`, zwraca `{ user: null, error: AuthSessionMissingError }` bez `fetch` (`GoTrueClient.ts:3257-3259`); z tokenem robi `GET ${url}/user` (`GoTrueClient.ts:3262-3266`).

### Render stron i wyspy React

- `index.astro` renderuje `Layout` + `Welcome` (statyczna treść) (`src/pages/index.astro`); `Layout.astro` importuje `config-status` i renderuje `missingConfigs` (`src/layouts/Layout.astro:3-4,19`).
- `/auth/signin` i `/dashboard` dołączają wyspy React z `client:load` (`signin.astro:14`, `dashboard.astro:13`), `/dashboard/flashcards` — `FlashcardList` z `client:load` i dodatkowym zapytaniem do Supabase po stronie serwera (`src/pages/dashboard/flashcards.astro:10-13`). Renderowanie SSR wysp React i serializacja propsów liczą się do CPU Workera; ich udziału nie zmierzono osobno.

### Pomiar produkcyjny z tego uruchomienia

Metoda: `wrangler tail --format json` (75 s) na produkcji (wersja `ade3c1ec`), jednocześnie 5 serii po 4 anonimowe żądania (`GET /`, `GET /auth/signin`, `GET /dashboard`, `POST /api/flashcards/generate` z `{}`) z `curl`, odstęp 1 s; wszystkie `outcome: ok`. Próba: 20 żądań, jeden klient, jedna sesja, jeden punkt obecności; bez żądań zalogowanych.

| Trasa (anonimowo) | Status | CPU w 5 żądaniach (ms) |
|---|---|---|
| `GET /` | 200 | 12, 2, 20, 6, 4 |
| `GET /auth/signin` | 200 | 25, 20, 22, 6, 4 |
| `GET /dashboard` | 302 | 8, 1, 1, 1, 1 |
| `POST /api/flashcards/generate` | 401 | 10, 5, 1, 3, 1 |

Wnioski ograniczone do tej próby: (1) z 20 żądań anonimowych 5 przekroczyło 10 ms CPU (`/` 12 i 20 ms; `/auth/signin` 25, 22 i 20 ms); jedno (`POST generate`, 10 ms) dokładnie równe limitowi; (2) maksimum dla tras renderujących (25 ms) pochodzi z pierwszej serii, a minima (4 ms) z ostatniej, co zgadza się z wpływem rozgrzania, ale nie dowodzi go.

## Code References

- `src/middleware.ts:5` — `PROTECTED_ROUTES = ["/dashboard"]`
- `src/middleware.ts:12-18` — utworzenie klienta i `getUser()` dla każdego żądania
- `src/middleware.ts:34-38` — redirect na `/auth/signin` dla chronionych tras bez użytkownika
- `src/lib/supabase.ts:11-24` — `createServerClient` na każde żądanie
- `src/pages/auth/signin.astro:14`, `src/pages/dashboard.astro:13`, `src/pages/dashboard/flashcards.astro:36` — wyspy `client:load`
- `node_modules/@supabase/auth-js/src/GoTrueClient.ts:3247-3266` — `_getUser`: brak sesji → bez `fetch`, jest sesja → `GET /user`
- `wrangler.jsonc` — brak `limits`, brak `placement`; `nodejs_compat` włączone
- `context/deployment/deploy-plan.md:85,88` — wcześniejsze pomiary `cpuTime` i potwierdzenie planu Free

## Architecture Insights

- Koszt autoryzacji jest rozłożony inaczej niż sugerowała hipoteza: dla gości jest pomijalny (brak sieci), dla zalogowanych jest siecią (nie liczy się do CPU, ale jej odpowiedź jest parsowana). To drugie nie zostało zmierzone.
- Dokumentacja Cloudflare (źródło: Context7, `developers.cloudflare.com/workers/platform/limits`): limit 10 ms dotyczy CPU, nie czasu ściennego; izolat ma „elastyczność” przy sporadycznych przekroczeniach, przy stałym przekraczaniu żądanie jest ucinane. Brak błędów 1102 w dotychczasowych logach nie dowodzi bezpieczeństwa.
- Hipoteza robocza (niepotwierdzona w tym badaniu): skoki CPU mogą pochodzić z ładowania modułów przy rozgrzewaniu izolatu; największe chunki to `supabase_*.mjs` (775 063 B) i `schemas_*.mjs` w `dist/server/chunks/`. Związek z pomiarem nie został udowodniony (patrz Open Questions).

## Historical Context (from prior changes)

- `context/deployment/deploy-plan.md:85` — wcześniejszy pomiar `cpuTime` (zalogowane konto): `/dashboard` 79 ms (zimny start) i 33 ms, `POST /generate` 8–17 ms, `POST /api/flashcards` 10 ms, `/dashboard/flashcards` 14 ms; wszystkie `outcome: ok`. Nadal wspierane tylko jako dane z tamtego uruchomienia; nie powtórzone tutaj (brak sesji zalogowanej).
- `context/deployment/deploy-plan.md:89` — pomysł z planu wdrożenia: „wywołanie `getUser()` tylko dla tras chronionych i `/api`; rozważyć Smart Placement”. Częściowo podważony: na ścieżce anonimowej zysk to ok. 1 ms (ten dokument), a Smart Placement dotyczy opóźnień do backendu, nie CPU.
- Brak wcześniejszych artefaktów badawczych o CPU w `context/changes/` i `context/archive/` (wyszukanie `cpu|cputime|1102` w `context/**/*.md` zwróciło tylko `deploy-plan.md`, `infrastructure.md`, `roadmap.md` i bieżący `change.md`; treści `infrastructure.md` i `roadmap.md` nie czytano).

## Related Research

Nie dotyczy (brak innych `research.md` o tym temacie w sprawdzonym zakresie).

## Open Questions

1. **Ile CPU kosztuje zalogowane żądanie rozbite na składniki?** Wymaga ścieżki zalogowanej (sesja testowa; konto testowe na prod albo lokalnie `wrangler dev`/`npm run preview` z profilowaniem). Bez tego nie wiadomo, czy 33 ms to SSR+React, parsowanie odpowiedzi `/user`, czy ładowanie modułów.
2. **Czy skoki CPU to zimne starty?** Rozrzut 4–25 ms dla tej samej trasy sugeruje tak, ale nie rozróżniono żądań zimnych i ciepłych (tail nie podaje flagi zimnego startu w sprawdzonym wyjściu).
3. **Jaki jest udział modułu `supabase` (775 063 B) w koszcie pierwszego żądania?** Rozważane: leniwy import tylko w trasach, które go potrzebują; nie sprawdzono, czy middleware wymusza ładowanie dla każdej trasy.
4. **Czy `getClaims()` (lokalna weryfikacja JWT) zastąpiłoby `getUser()`?** Zmieniłoby to kompromis bezpieczeństwa (dokumentacja auth-js zaleca `getUser()` do autoryzacji po stronie serwera, `GoTrueClient.ts:3159`) i wymaga osobnej decyzji; poza zakresem tego badania.
5. **Decyzja produktowa/kosztowa**: przejście na plan Paid (5 USD/mies.) usuwa limit 10 ms bez zmian w kodzie; porównanie z kosztem pracy nad optymalizacją nie jest częścią tego badania.
