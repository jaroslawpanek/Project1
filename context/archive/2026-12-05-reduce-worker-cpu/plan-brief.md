# Reduce Worker CPU on the Cloudflare Free plan — Plan Brief

> Full plan: `context/changes/reduce-worker-cpu/plan.md`
> Research: `context/changes/reduce-worker-cpu/research.md`

## What & Why

Konto Cloudflare jest na planie Free z limitem 10 ms CPU na żądanie, a zalogowany `/dashboard` kosztował wcześniej 33–79 ms. Chcemy ustalić, skąd bierze się CPU, i zejść pod limit albo świadomie wybrać plan Paid, zamiast poprawiać kod na podstawie hipotezy, którą research osłabił.

## Starting Point

Middleware woła `getUser()` na każdym żądaniu (`src/middleware.ts:18`), ale dla gości bez sesji nie ma wtedy żądania sieciowego i redirect kosztuje ok. 1 ms. Strony publiczne kosztowały 2–25 ms na samym renderze SSR i wyspach React. Nie ma pomiaru ścieżki zalogowanej w tym uruchomieniu.

## Desired End State

Jest raport `measurements.md` z pomiarem przed i po tą samą procedurą. Mediana CPU na ciepło wynosi ≤ 10 ms na każdej mierzonej trasie albo człowiek świadomie zdecydował o planie Paid, a decyzja jest zapisana w `deploy-plan.md`. Zimne starty są raportowane osobno.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Metoda pomiaru | `wrangler tail` na produkcji, człowiek przechodzi trasy własnym kontem | Prawdziwy `cpuTime` bez zakładania kont (potwierdzenie e-mail jest włączone) | Plan |
| Zakres po pomiarze | Pomiar, potem bramka; tylko tanie poprawki uzasadnione liczbami | Research pokazał, że sam `getUser()` da ok. 1 ms | Research / Plan |
| Kryterium sukcesu | Mediana CPU ≤ 10 ms na ciepło per trasa; zimne starty osobno | Mierzalne i zgodne z tolerancją izolatu Cloudflare | Plan |
| Hipoteza `getUser()` | Nie przyjęta jako przyczyna | Brak sieci bez sesji (`GoTrueClient.ts:3257-3259`) i pomiar 1 ms | Research |
| Wdrożenie | Robi człowiek | Reguła projektu: produkcję wdraża człowiek | CLAUDE.md |
| Poza zakresem | Plan Paid, `getClaims()`, konta testowe, Smart Placement | To osobne decyzje lub nie dotyczą CPU | Plan |

## Scope

**In scope:** pomiar bazowy i końcowy na produkcji; bramka decyzyjna; warunkowe poprawki (middleware, SSR wysp React, odroczenie ładowania modułów); aktualizacja `deploy-plan.md`.

**Out of scope:** zmiana planu na Paid, `limits.cpu_ms`, `getClaims()`, nowe konta na produkcji, Smart Placement, optymalizacja tras mieszczących się w 10 ms.

## Architecture / Approach

Trzy kroki z bramką: stała procedura pomiaru (7 tras: 5 GET po 10 żądań, 2 POST po 5, zimny start po 10 minutach bez ruchu), decyzja z człowiekiem na podstawie liczb, powtórzenie tej samej procedury po wdrożeniu. Kandydaci poprawek to: `getUser()` tylko tam, gdzie potrzebny (najtańszy), pominięcie SSR wysp React (widoczne dla użytkownika, wymaga akceptacji per trasa) i leniwe ładowanie modułu `supabase`. Wchodzi tylko to, co dane uzasadniają.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Pomiar bazowy | `measurements.md` z `cpuTime` dla 7 tras, w tym ścieżki zalogowanej | Wymaga człowieka przy klawiaturze; mała próba, jeden punkt obecności |
| 2. Bramka i poprawki | Decyzja per trasa i zaakceptowane poprawki z zielonymi bramkami | Poprawki mogą dać mały zysk; kandydat B zmienia UX |
| 3. Pomiar końcowy | Porównanie z kryterium i zamknięcie punktu w `deploy-plan.md` | Wymaga wdrożenia przez człowieka, jeśli faza 2 zmieniła kod |

**Prerequisites:** konto Cloudflare na planie Free (potwierdzone), dostęp do konta w aplikacji na produkcji, `wrangler` zalogowany.
**Estimated effort:** ok. 2–3 sesje w 3 fazach; faza 2 może być pusta, jeśli pomiar nie wykaże przekroczeń.

## Open Risks & Assumptions

- Zimne starty mogą przekraczać 10 ms mimo spełnionej mediany na ciepło i nadal grozić błędem 1102; kryterium ich nie obejmuje.
- Liczby N (10 i 5 żądań) to założenie planu; przy dużym rozrzucie może być potrzebne więcej próbek.
- Hipoteza o ładowaniu modułów jako źródle zimnych startów jest niepotwierdzona.
- Atrybucja CPU do SSR, parsowania czy ładowania modułów jest pośrednia (bez profilera na produkcji); kandydat jest weryfikowany pomiarem po zmianie.

## Success Criteria (Summary)

- Mediana CPU na ciepło ≤ 10 ms na każdej z 7 tras albo zapisana decyzja człowieka o planie Paid.
- Brak błędów 1102 i `outcome: ok` we wszystkich żądaniach pomiaru.
- Punkty o CPU w `deploy-plan.md` (Etap 3 i 7) zamknięte lub otwarte z uzasadnieniem opartym na liczbach.
