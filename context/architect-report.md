# Raport architektoniczny: moduł 4 (10xArchitect)

Stan: 2026-12-11. Źródło: wyłącznie artefakty z modułu 4. Co nie wynika z artefaktu, jest oznaczone „BRAK artefaktu".

## 1. Opisane projekty

| Repo | Stack | Skala (z artefaktów) | Artefakty |
| --- | --- | --- | --- |
| **cloudflare/workers-sdk** (`D:\GIT\10xdevs-exercise\workers-sdk`) | monorepo pnpm + turbo, TypeScript: `wrangler`, `miniflare`, wtyczki Vite/Vitest | 40 pakietów (graf obejmuje 27); 9127 commitów od 2021, 2788 w oknie 12 mies. | L2 (mapa), L3 (research), L4 (plan) |
| **FlashGen** (`D:\GIT\10xdevs-exercise\m1l1`) | Astro 7 SSR + React 19 na Cloudflare Workers, Supabase (auth, Postgres, RLS), LLM Gemini | 123 commity w ~18 dni, ok. 290 śledzonych plików (128 to `.claude/`), 1 autor, 5 migracji | L5 (domena, 2 plany refaktoru); druga mapa `context/foundation/repo-map.md` |

Uwaga: L2–L4 powstały na `workers-sdk` (katalog `m4-exercise`, nie jest repo git), L5 na FlashGen. Dla FlashGen istnieje też własna mapa repo, ale nie zasila ona L3/L4. Artefakty: `m4-exercise/context/map/repo-map.md`, `…/changes/wrangler-dev/research.md`, `…/changes/refactor-opportunities/{research,plan,plan-brief}.md`, `m1l1/context/domain/*`.

## 2. Mapa projektu (L2, workers-sdk)

Mapa opiera się na historii git (12 mies.) i grafie importów (dependency-cruiser, HEAD).

1. **Strefa ryzyka nr 1: lokalny runtime** (`miniflare/src/plugins/core`). 18,1% poprawek (17 z 94 commitów), cykl 46 plików, otwarty regres #16243. Mapa ocenia, że to jedyny obszar, który realnie się psuje.
2. **Konfiguracja ma największy blast radius.** Żyją dwa modele naraz (`workers-utils/config` i nowy `packages/config`). Sprzężenia przechodzą przez barrel `workers-utils/src/index.ts`: 351 importów z innych pakietów, edytowany ręcznie.
3. **Entry pointy:** `wrangler/src/index.ts` (rejestr komend, 282 importy) i `miniflare/src/index.ts` (40 importów z innych pakietów). `wrangler dev` to strefa 3: `api/startDevWorker`, 172–175 commitów, 15% poprawek.
4. **Lokalne centra:** praca przesuwa się z `wrangler` (36% commitów, udział spadł z 40% do 27%) do `deploy-helpers`, `config`, `workers-auth`. Pliki z samymi automatami (lockfile, CHANGELOG, `default-compat-date.ts`) mapa uznaje za fałszywy alarm.
5. **Najważniejsze unknowns:** brak CODEOWNERS; ludzie zmierzeni tylko dla `miniflare/plugins/core`; nie wiadomo, które z 71 modułów bez importujących to martwy kod ani gdzie zdefiniowano polecenie `cf`; brak pomiaru pokrycia testami.

## 3. Analiza ficzera (L3, workers-sdk: `wrangler dev`)

**Dlaczego ten przepływ:** to strefa ryzyka 3 z mapy (najwięcej commitów w repo), powiązana ze strefami 1, 2 i 5. Research ma status `partial`: analiza statyczna, bez uruchamiania testów i bez pomiaru pokrycia.

**Feature overview.** Wejściem jest polecenie `createCommand` w `wrangler/src/dev.ts:36`, które przez `startDev` tworzy `DevEnv`, czyli magistralę zdarzeń łączącą kontrolery Config → Bundler → Runtime → Proxy. Stan zmienia się w `LocalRuntimeController`, który buduje opcje i tworzy `new Miniflare` albo woła `setOptions` przy reloadzie. Miniflare uruchamia proces `workerd`. Zwracany jest URL workera i `proxyData` dla drugiej instancji Miniflare (ProxyWorker). Ta pauzuje i wznawia ruch (`pause`/`play`) i wstrzykuje skrypt live-reload.

**Dług techniczny (3 z 11 pozycji D1–D11):**
- **D7: `startDev` ma 4 wejścia** (`dev.ts:76`, `api/dev.ts:237`, `cf-wrangler/dev.ts:46`, `pages/dev.ts:971`). **Potwierdzone ast-grepem** (`startDev($$$)`, kod nietestowy). Zmiana `startDev` ciągnie `pages dev`, `unstable_dev` i `cf-wrangler`.
- **D1: `ProxyController` (720 linii) ma 2 testy** (`test($$$)`: `:11`, `:36`, ast-grep). Niesie pause/play całego reloadu, więc zmianę w nim wykryje dopiero e2e. Dodatkowo (D2) `dev.test.ts` kończy się po pierwszym parsowaniu konfiguracji, bo spy rzuca `FatalError`. Wiele testów daje więc mniejszą pewność, niż sugeruje ich liczba.
- **D9: `.dev.vars` prawdopodobnie nie jest obserwowany.** W `api/startDevWorker/` są dokładnie 3 wywołania `watch(...)` (ast-grep), ale „brak `.dev.vars` w watcherze" to **wniosek, nie dowód** (open question #1).

Weryfikacja ast-grepem skorygowała raport: obalono tezę o importerze `getLocalPersistencePath` w `test-harness.ts:27` i dodano pominięty `ConfigController.ts:30`. Doprecyzowano też `new Miniflare`: 11 miejsc nietestowych, z czego 3 w przepływie dev, 1 w `getPlatformProxy` i 7 w helperach CLI.

## 4. Plan refaktoryzacji (L4, workers-sdk)

Plan `refactor-opportunities` ma status `plan_reviewed`. Wszystkie kroki w sekcji Progress są niezaznaczone, więc **nic nie zaimplementowano**.

**Co refaktoryzujemy.** Wybrano poziomy 0 + 1 rankingu (P1, P5, P8). Docelowy kształt:
- jedna definicja ścieżki `<persist>/v3` zamiast literałów w 4 miejscach wranglera,
- jedna fasada wyboru `readNewConfig`/`readConfig` zamiast rozgałęzień w 2 miejscach,
- jedna kopia `events.ts`/`utils.ts` w `remote-bindings`, importowana przez wrangler (kierunek zależności wrangler → RB, bez cyklu).

**Czego świadomie NIE robimy:**
- Zmian zachowania: obserwowanie `.dev.vars` (N1), ujednolicenie `.cloudflare/state` i `.wrangler/state` (N2), format `v3` (N3), bramkowanie e2e (N4).
- Części vite-plugin w P1, wspólnego helpera dla poleceń CLI (5.1), testów `ProxyController`, pozostałych 4 plików duplikatu D5.
- Rozstrzygania losu flagi `--experimental-new-config` i docelowego kształtu `remote-bindings`.

**Fazy** (fazy 3–5 są niezależne, każda to osobny commit do cofnięcia):

| Faza | Jednolinijkowo | Weryfikacja |
| --- | --- | --- |
| 1 | Weryfikacja liczb z badania ast-grepem, bez zmian w kodzie | auto (liczby, pusty `git diff`) + ręcznie (rozbieżności, zakres) |
| 2 | Testy charakteryzujące: d1 `--persist-to`, domyślna ścieżka persist, wybór modelu konfiguracji | auto (testy, typy, lint) + ręcznie (próba mutacji 4 literałów `v3`) |
| 3 | P1: jedna definicja `<persist>/v3` i `.wrangler/state` | auto (testy fazy 2, ast-grep: 0 literałów `v3`) + ręcznie (`d1 execute --local --persist-to`, `getPlatformProxy`) |
| 4 | P5: fasada czytania konfiguracji (`write-build-output.ts` poza zakresem) | auto (testy, ast-grep na `readNewConfig(`) + ręcznie (`wrangler dev` z flagą i bez) |
| 5 | P8: `utils.ts`, potem `events.ts` do `remote-bindings` (Strangler Fig, jeden plik na commit) | auto (testy obu pakietów, build, ast-grep duplikatów) + ręcznie (`--remote`, brak cyklu) |

Przegląd planu poprawił zakres: `events.ts` i `utils.ts` w RB **nie są podzbiorami zachowania** (np. `castErrorCause`), a `write-build-output.ts` wypadł z P5. Szacunek: 4–5 sesji.

## 5. Domena wg DDD (L5, FlashGen)

**Ubiquitous language** (z `glossary.md`; destylacja ma 21 terminów Core i Supporting):
- **fiszka**: zapisana para przód/tył należąca do jednego konta.
- **propozycja**: para zwrócona przez model, jeszcze niezapisana.
- **termin powtórki** (`due_at`) i **po terminie** (`due_at <= now()`).
- **ocena** (4 stopnie) i **stan SM-2** (interwał, łatwość, liczba powtórzeń).

**Najważniejsze rozjazdy model-vs-kod:**
- **D-01 (najsilniejszy):** `test-plan.md:57` mówi „serwer odrzuca termin podany przez klienta", a właściciel może zapisać `due_at` i stan SM-2 przez politykę UPDATE. Migracja nazywa to „documented decision", a test to pinuje (`api-authorization.test.ts:195`).
- **T-19** `nowo zapisana fiszka` jest w PRD (FR-012), ale **missing in code**. `kolejka` i `sesja powtórki` istnieją tylko jako zapytanie i stan UI.
- **D-07:** pojęcie oceny ma trzy nazwy w kodzie (`rate`, `grade`, „ocena").

**Niezmiennik #1:** przejście stanu harmonogramu karty (I-07..I-11). Termin i stan SM-2 zmieniają się wyłącznie przez ocenę fiszki po terminie, liczoną regułą planowania z chwili serwera, a jedna ocena zmienia stan dokładnie raz. Należy do agregatu **`CardSchedule`**, który dziś jest niejawny (`ReviewState` w `types.ts:35-39` to goła struktura). Destylacja stwierdza, że logika leży w trzech miejscach (handler, serwis, baza), a plan refaktoru liczy 5 miejsc w 4 warstwach. Status w destylacji: *contradicted*. Zakres egzekucji zależy od otwartego Q-01 (opcje A/B/C w planie 02).

**Anti-Corruption Layer: przecieka Supabase.** Plan 03 wylicza 5 warstw: helper, typy globalne (`env.d.ts`), middleware, API, SSR. Dodatkowo informację o dostawcy zna UI (`Topbar.astro`, `dashboard.astro` czytają pole obiektu `User`). Liczby: 9 wywołań `createClient` w 8 plikach i literał `"flashcards"` w 7 miejscach. Do bundla klienta nic nie przecieka (nie ma importu `@supabase/*` w `src/components`). Gemini jest zamknięty w jednym pliku, więc to kandydat #2 (faza opcjonalna). Kryterium sukcesu planu: `rg "@supabase|SUPABASE_" src` zwraca tylko `src/lib/adapters/supabase/`. Komendy nie uruchomiono, bo to plan.

Artefakty L5 to plany: **kod produkcyjny FlashGen nie został zmieniony**. W L5 użyto grepa i `rg`, nie ast-grepa.

## 6. Decyzje, które należą do mnie

Artefakty nie zawierają rejestru „AI zaproponowało / ja rozstrzygnąłem" (**BRAK artefaktu**), więc podział poniżej opiera się tylko na tym, co jest zapisane.

1. **Rozstrzygnięte i zapisane:** zakres planu L4 (poziomy 0 + 1, wyłączenie zmian zachowania N1–N4) i odroczenie decyzji do `/10x-plan`. `change.md` formułuje to wprost: ranking nie jest decyzją. Kolumna „Source" w `plan-brief.md` wskazuje tylko „Plan" lub „Research", a nie autora.
2. **Podpowiedzi AI, które zweryfikowano zamiast przyjąć:** ast-grep w L3 obalił jedno twierdzenie i doprecyzował kilka, a przegląd planu zmienił zakres P5 i P8 (sekcja 4).
3. **Czeka na mnie, jako właściciela:** Q-01 (czy właściciel karty może zapisywać `due_at` i stan SM-2 przez Data API, czy obowiązuje `test-plan.md:57`). Bez tego faza 4 planu 02 jest zablokowana. Do tego Q-02 (nazwa oceny) i Q-ACL-1..3 (komunikaty auth po polsku, zakres Gemini, komunikat w `config-status.ts`).
4. **Dlaczego `wrangler dev` (L3):** to strefa ryzyka 3 z mapy, z największą liczbą commitów w repo, powiązana z runtime, konfiguracją i barrelami. Znam ten przepływ od strony użytkownika, bo FlashGen działa na Cloudflare Workers, więc wnioski z analizy mogę odnieść do własnej pracy.
5. **Dlaczego Supabase (ACL):** przecieka przez 5 warstw (9 wywołań `createClient` w 8 plikach) i jest najdroższy do wymiany: 8 punktów wobec 4 dla Gemini, który siedzi w jednym pliku. To zarazem granica bezpieczeństwa (RLS), więc plan izoluje klienta i kształt API, a nie semantykę Postgresa.
