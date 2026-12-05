# Measurements: Worker CPU on the Cloudflare Free plan

Change: `reduce-worker-cpu`. Metryka: `cpuTime` (ms) z `wrangler tail --format json`; próg z planu: **mediana ≤ 10 ms na ciepło per trasa**, zimne starty raportowane osobno bez progu.

## Procedure

- **Data i wersja:** 2026-12-05, ok. 20:14–20:30 (CET); aktywna wersja Workera `ade3c1ec-5028-4696-bb99-bf673a2a465f` (`wrangler deployments status`).
- **Tail:** `npx wrangler tail --format json` na produkcji, jeden klient, jedna sesja, jeden punkt obecności; surowy plik poza repozytorium (scratchpad sesji).
- **Trasy publiczne:** `GET /` i `GET /auth/signin`, po 10 żądań anonimowo z `curl`, odstęp 1 s.
- **Trasy zalogowane:** konto użytkownika, żądania z konsoli DevTools (`fetch`, `credentials: same-origin`, `redirect: manual`; status `0` oznaczałby redirect/brak sesji, nie wystąpił). Pierwsza seria bez odstępów: `GET /dashboard`, `/dashboard/flashcards`, `/dashboard/review` po 10, `POST /api/flashcards/generate` po 5, `POST /api/flashcards` po 5.
- **Odchylenie od planu:** `wrangler tail` zarejestrował z pierwszej serii tylko część żądań (`/dashboard/flashcards` 4 z 10, `/dashboard/review` 1 z 10, `POST generate` 3 z 5, `POST /api/flashcards` 0 z 5). Braki uzupełniono drugą serią z odstępem 1,5 s: `/dashboard/flashcards` i `/dashboard/review` po 10, `POST generate` 2, `POST /api/flashcards` 5. Liczby poniżej to wszystkie zarejestrowane żądania obu serii, więc N dla `/dashboard/flashcards` (14) i `/dashboard/review` (11) jest wyższe niż w planie.
- **Dodatkowe żądania w danych:** logowanie i wylogowanie użytkownika (`POST /api/auth/signin`, `POST /api/auth/signout`), 1 usunięcie fiszek (`DELETE /api/flashcards`) oraz po 1–3 dodatkowe żądania `GET /` i `GET /auth/signin` spoza serii (włączone do N tych tras).
- **Zimny start:** nie rozróżniono automatycznie (tail nie podaje flagi). Pierwsze żądanie po tailu (`GET /auth/signin`, ok. 15 minut po poprzednim ruchu) kosztowało 4 ms; to jedyna próbka „po bezczynności” z tego uruchomienia.
- **Wszystkie 74 zarejestrowane żądania miały `outcome: ok`** (brak błędów 1102 i wyjątków).

## Baseline

| Trasa | Metoda | Status | N | CPU w kolejności zdarzeń (ms) | Mediana | Maks. | Żądań > 10 ms |
|---|---|---|---|---|---|---|---|
| `/` | GET | 200 | 13 | 2, 4, 3, 5, 1, 3, 3, 1, 2, 2, 1, 5, 13 | 3 | 13 | 1 |
| `/auth/signin` | GET | 200 | 11 | 4, 8, 2, 30, 52, 29, 4, 4, 28, 4, 5 | 5 | 52 | 4 |
| `/dashboard` | GET | 200 | 12 | 6, 10, 6, 5, 6, 9, 4, 3, 4, 4, 3, 4 | 4,5 | 10 | 0 |
| `/dashboard/flashcards` | GET | 200 | 14 | 12, 8, 4, 8, 5, 4, 4, 3, 5, 4, 5, 3, 4, 4 | 4 | 12 | 1 |
| `/dashboard/review` | GET | 200 | 11 | 8, 4, 4, 7, 5, 8, 4, 4, 4, 7, 4 | 4 | 8 | 0 |
| `/api/flashcards/generate` | POST | 200 | 5 | 8, 3, 2, 2, 2 | 2 | 8 | 0 |
| `/api/flashcards` | POST | 201 | 5 | 3, 3, 4, 3, 4 | 3 | 4 | 0 |

Poza procedurą (po 1 próbce): `POST /api/auth/signin` 302, 10 ms; `POST /api/auth/signout` 302, 8 ms; `DELETE /api/flashcards` 200, 5 ms.

**Kryterium (mediana ≤ 10 ms na ciepło per trasa) jest w tym pomiarze spełnione na wszystkich 7 trasach.** Wniosek dotyczy tej próby: jeden klient, jeden punkt obecności, ok. 15 minut, wersja `ade3c1ec`.

## Observations

- **Zmierzone wartości na ścieżce zalogowanej są znacznie niższe niż wcześniejszy pomiar** z `deploy-plan.md` (33 ms i 79 ms na `/dashboard`, 14 ms na `/dashboard/flashcards`): tutaj `/dashboard` miał maks. 10 ms, `/dashboard/flashcards` maks. 12 ms. Nie ustalono, dlaczego (inna wersja kodu, inne warunki rozgrzania izolatu, zimny start w poprzednim pomiarze); wcześniejsze wartości mogły pochodzić z zimnego startu.
- **`GET /auth/signin` ma rozkład dwumodalny na ciepło:** 7 z 11 żądań kosztowało 2–8 ms, a 4 z 11 aż 28–52 ms (30, 52, 29, 28). Pierwsze żądanie po bezczynności kosztowało 4 ms, więc skoki nie wyglądają na zimny start. Mediana (5 ms) spełnia kryterium, ale to jedyna trasa z częstymi i dużymi przekroczeniami limitu 10 ms (36% żądań w tej próbce). Przyczyna nieustalona; hipotezy niezweryfikowane: render SSR wyspy `SignInForm` z `client:load` (`src/pages/auth/signin.astro:14`), pauzy odśmiecania pamięci, inne. Dla porównania `GET /` (bez wyspy React) miał maks. 13 ms.
- **`GET /` i `GET /dashboard/flashcards` mają po jednym żądaniu powyżej 10 ms** (13 i 12 ms); `GET /dashboard` osiągnął dokładnie 10 ms (nie powyżej).
- **Hipoteza z `getUser()` nie znajduje wsparcia także na ścieżce zalogowanej** w tej próbce: `/dashboard`, który woła `getUser()` z siecią (sesja istnieje), ma medianę 4,5 ms, niższą niż anonimowy `/auth/signin` bez żadnej autoryzacji (5 ms) w tej samej próbie.
- **Sam tail zgubił część zdarzeń przy szybkiej serii żądań** (patrz Procedure); przyszłe pomiary (faza 3) trzeba wykonywać z odstępem ok. 1,5 s.

## Decision

(Do wypełnienia w fazie 2.)

## After

(Do wypełnienia w fazie 3.)
