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

### Supplement (faza 2, 2026-12-05 20:36 CET): dodatkowe próbki stron z wyspą React

Cel: sprawdzić, czy skoki CPU na `/auth/signin` są cechą tej trasy. Metoda: nowy `wrangler tail`, 20 anonimowych żądań `GET /auth/signin` i 20 `GET /auth/signup` na przemian co 1,5 s, wersja `ade3c1ec`; 40 żądań, wszystkie `outcome: ok`, status 200.

| Trasa | N | CPU w kolejności zdarzeń (ms) | Mediana | Maks. | Żądań > 10 ms |
|---|---|---|---|---|---|
| `/auth/signin` | 20 | 6, 37, 5, 31, 5, 5, 3, 9, 4, 12, 7, 4, 2, 3, 4, 8, 4, 3, 3, 2 | 4,5 | 37 | 3 |
| `/auth/signup` | 20 | 3, 29, 6, 4, 6, 52, 6, 9, 8, 3, 21, 4, 12, 5, 3, 6, 3, 7, 16, 4 | 6 | 52 | 5 |

Wnioski ograniczone do tej próby (anonimowo, jeden klient, jeden punkt obecności):
- Razem z baseline `/auth/signin` ma 7 żądań powyżej 10 ms na 31 (23%), a `/auth/signup` 5 na 20 (25%); obie trasy renderują wyspę React z `client:load`. Skoki 21–52 ms występują w mniejszości żądań i nie są specyficzne dla `/auth/signin`.
- `GET /` (bez wyspy React) miał 1 żądanie powyżej 10 ms na 13 (maks. 13 ms) — wyraźnie mniej skoków, ale próba jest mała i nie rozstrzyga o przyczynie.
- Mediany obu tras (4,5 i 6 ms) spełniają kryterium.
- W żadnym z 114 zarejestrowanych żądań z tego dokumentu (74 z baseline i 40 z uzupełnienia) nie było błędu 1102 ani `outcome` innego niż `ok`, mimo skoków do 52 ms.

## Decision

**Decyzja człowieka (2026-12-05, bramka fazy 2): bez zmian w kodzie.**

| Trasa | Mediana na ciepło | Powyżej progu? | Decyzja |
|---|---|---|---|
| `/` | 3 ms | nie | bez zmian |
| `/auth/signin` | 5 ms (baseline), 4,5 ms (uzupełnienie) | nie, ale skoki 28–52 ms w 7 z 31 żądań | bez zmian w kodzie; obserwacja 1102 w logach |
| `/auth/signup` | 6 ms (uzupełnienie) | nie, skoki 12–52 ms w 5 z 20 żądań | bez zmian w kodzie; obserwacja 1102 w logach |
| `/dashboard` | 4,5 ms | nie | bez zmian |
| `/dashboard/flashcards` | 4 ms | nie | bez zmian |
| `/dashboard/review` | 4 ms | nie | bez zmian |
| `POST /api/flashcards/generate` | 2 ms | nie | bez zmian |
| `POST /api/flashcards` | 3 ms | nie | bez zmian |

- **Uzasadnienie:** kryterium planu (mediana ≤ 10 ms na ciepło per trasa) jest spełnione na wszystkich trasach; w 114 zarejestrowanych żądaniach nie było błędu 1102; przyczyna skoków na stronach z wyspą React (`client:load`) jest nieustalona, więc żadna poprawka (kandydaci A, B, C z planu) nie jest poparta dowodem.
- **Odrzucone/odłożone:** kandydat A (`getUser()` tylko na trasach chronionych) — zysk ok. 1 ms według researchu, a `/dashboard` z `getUser()` ma niższą medianę niż anonimowy `/auth/signin`; kandydat B (pominięcie SSR wysp React na `/auth/signin` i `/auth/signup`) — rozważony na bramce i **odrzucony przez człowieka**; kandydat C (leniwe ładowanie modułów) — brak dowodu, że ładowanie modułów jest przyczyną.
- **Plan Paid:** poza zakresem tego changu, bez decyzji.
- **Ryzyko do obserwacji:** skoki do 52 ms w ok. 23–25% żądań stron z formularzem mogą przy wzroście ruchu przejść w 1102 (limit 10 ms CPU, plan Free). Wyzwalacz powrotu do tematu: pierwszy 1102 w logach (`wrangler tail --status error` lub panel Cloudflare, retencja logów na Free: 3 dni).
- **Bramki repozytorium (kod bez zmian, uruchomione dla potwierdzenia stanu wyjściowego):** `npx astro check` 0 błędów; `npm run lint` bez błędów; `npm run check:ui` OK; `npm run test:report-error` przechodzi; `npm run build` przechodzi; `npx wrangler deploy --dry-run` przechodzi. `npm run test:integration` **nie uruchomiono poprawnie**: wymaga lokalnego Supabase i aplikacji na `http://localhost:4321` (`tests/integration/global-setup.ts`), których tu nie uruchomiono.

## After

Faza 2 zakończyła się decyzją „bez zmian w kodzie” (patrz `Decision`), więc po fazie 1 nic nie zostało wdrożone: aktywna wersja nadal `ade3c1ec-5028-4696-bb99-bf673a2a465f` (`wrangler deployments status`, 2026-12-05). Zgodnie z planem (Faza 3, pkt 1) pomiar końcowy pokrywa się z bazowym i **nie wymagał ponownego wdrożenia ani ponownych żądań**: liczby poniżej są tymi samymi zarejestrowanymi żądaniami z sekcji `Baseline` i `Supplement`, na tej samej wersji i tą samą metodą.

| Trasa | Metoda | N | Mediana na ciepło (ms) | Maks. (ms) | Żądań > 10 ms | Kryterium ≤ 10 ms |
|---|---|---|---|---|---|---|
| `/` | GET | 13 | 3 | 13 | 1 | spełnione |
| `/auth/signin` | GET | 31 (11 baseline + 20 supplement) | 5 (11) / 4,5 (20) | 52 | 7 | spełnione |
| `/auth/signup` | GET | 20 (supplement; poza procedurą bazową) | 6 | 52 | 5 | spełnione |
| `/dashboard` | GET | 12 | 4,5 | 10 | 0 | spełnione |
| `/dashboard/flashcards` | GET | 14 | 4 | 12 | 1 | spełnione |
| `/dashboard/review` | GET | 11 | 4 | 8 | 0 | spełnione |
| `/api/flashcards/generate` | POST | 5 | 2 | 8 | 0 | spełnione |
| `/api/flashcards` | POST | 5 | 3 | 4 | 0 | spełnione |

- Wszystkie 114 zarejestrowanych żądań miały `outcome: ok`; brak błędów 1102.
- **Wynik:** mediana CPU na ciepło ≤ 10 ms na każdej z 7 tras procedury (i na `/auth/signup`). Zimne starty: jedna próbka po bezczynności (4 ms), więc bez wniosków o zimnych startach.
- **Nierozwiązane ryzyko:** skoki 21–52 ms w ok. 23–25% żądań stron z wyspą React (`/auth/signin`, `/auth/signup`) przy planie Free (limit 10 ms). Brak 1102 w tej próbie nie dowodzi, że nie wystąpią przy większym ruchu.
