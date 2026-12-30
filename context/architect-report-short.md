# Raport architektoniczny: moduł 4 (10xArchitect)

Wersja skrócona. Stan: 2026-12-30. Pełna: `context/architect-report.md`.

## 1. Projekty

| Repo | Stack i skala | Artefakty |
| --- | --- | --- |
| `cloudflare/workers-sdk` | monorepo pnpm + turbo, TypeScript; 40 pakietów, 9127 commitów | L2 mapa, L3 research, L4 plan |
| FlashGen (własny) | Astro 7, React 19, Cloudflare Workers, Supabase, Gemini; 1 autor | L5 domena i 2 plany refaktoru |

## 2. Mapa projektu (L2, workers-sdk)

Źródła: historia git z 12 miesięcy i graf importów (dependency-cruiser).

- **Ryzyko nr 1, lokalny runtime** (`miniflare/src/plugins/core`): 17 z 94 commitów to poprawki, cykl 46 plików, otwarty regres #16243.
- **Największy blast radius ma konfiguracja:** dwa modele naraz i barrel z 351 importami z innych pakietów.
- **Najwięcej ruchu:** `wrangler dev` (`api/startDevWorker`, 172–175 commitów, 15% poprawek).
- **Białe plamy:** brak CODEOWNERS i pomiaru pokrycia testami.

## 3. Analiza ficzera (L3, `wrangler dev`)

**Przepływ:** polecenie (`wrangler/src/dev.ts:36`) → `startDev` → `DevEnv` (Config → Bundler → Runtime → Proxy) → Miniflare → `workerd`. Reload opiera się na `pause`/`play` w ProxyWorker.

**Dług techniczny:**
- `startDev` ma 4 miejsca wywołania, więc zmiana dotyka też `pages dev`, `unstable_dev` i `cf-wrangler` (potwierdzone ast-grepem).
- `ProxyController` (720 linii) ma 2 testy jednostkowe.
- `.dev.vars` prawdopodobnie nie jest obserwowany. To wniosek, nie dowód.

**Weryfikacja:** ast-grep obalił jedno twierdzenie raportu i dodał pominięte miejsce wywołania. Research ma status `partial` (bez uruchamiania testów).

## 4. Plan refaktoryzacji (L4, workers-sdk)

Zakres (poziomy 0 i 1 rankingu): jedna definicja ścieżki `<persist>/v3`, jedna fasada czytania konfiguracji, jedna kopia `events.ts` i `utils.ts`. Bez zmian zachowania.

Fazy: (1) weryfikacja liczb, (2) testy charakteryzujące, (3) ścieżka persist, (4) fasada konfiguracji, (5) deduplikacja metodą Strangler Fig. Każda ma weryfikację automatyczną i ręczną.

Przegląd planu zmienił zakres: pliki uznane za duplikaty różnią się zachowaniem. Plan ma status `plan_reviewed`; **nic nie zaimplementowano**.

## 5. Domena wg DDD (L5, FlashGen)

- **Język:** fiszka, propozycja, termin powtórki, ocena (4 stopnie), stan SM-2.
- **Najsilniejszy rozjazd:** plan testów mówi, że serwer odrzuca termin podany przez klienta, a polityka UPDATE pozwala właścicielowi zapisać `due_at`.
- **Niezmiennik nr 1:** termin i stan SM-2 zmienia tylko ocena fiszki po terminie, raz. Należy do niejawnego dziś agregatu `CardSchedule`.
- **Anti-Corruption Layer:** Supabase przecieka przez 5 warstw; plan zamyka go w `src/lib/adapters/supabase/`. Kryterium: `rg "@supabase|SUPABASE_" src` zwraca tylko ten katalog.

To plany: kod produkcyjny nie został zmieniony.

## 6. Moje decyzje

- **`wrangler dev` do L3:** strefa ryzyka i najwięcej commitów; FlashGen działa na Workers, więc wnioski dotyczą też mojej pracy.
- **Supabase do ACL:** 8 punktów wobec 4 dla Gemini (liczba warstw i koszt wymiany).
- **Zakres L4:** tylko zmiany bez wpływu na zachowanie.
- **Otwarte, po mojej stronie:** czy właściciel karty może zapisywać `due_at` przez Data API. Bez tej decyzji faza 4 planu agregatu stoi.
