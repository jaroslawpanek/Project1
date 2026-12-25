---
date: 2026-12-25T17:34:46+01:00
researcher: Jarosław Panek
git_commit: fb0e4eb29f79340b299f0ca87e6907c6ada8243c
branch: main
repository: jaroslawpanek/Project1
topic: "Przegląd kodu AI w GitHub Actions z bramką merge (wymagania: requirements.md)"
tags: [research, codebase, github-actions, code-reviewer]
status: complete
last_updated: 2026-12-25
last_updated_by: Jarosław Panek
---

# Research: CI/CD z przeglądem kodu AI

## Pytanie badawcze

Czego potrzeba, żeby spełnić `context/changes/ci-cd-code-review/requirements.md`, zaczynając od szablonów `m5l3-review.yml.template` i `m5l3-action.yml.template`?

## Podsumowanie

Recenzent w `packages/code-reviewer` ma już schemat zgodny z wymaganiami (sześć kryteriów, `verdict`, `summary`). Szablonów nie da się jednak skopiować bez zmian: w obecnej postaci workflow nie uruchomi się na tym repozytorium (`master` zamiast `main`), a akcja oczekuje programu, którego pakiet nie dostarcza.

Do zrobienia w skrócie:

1. Dopasować kontrakt wejścia recenzenta (tytuł, opis) i nazwy zmiennych.
2. Uruchamiać recenzenta ze źródeł pakietu zamiast z nieistniejącego `dist/review.js`.
3. Poprawić w workflow gałąź, obsługę etykiet i źródło kodu recenzenta.
4. Po stronie człowieka: dodać sekret, etykietę `ai-cr:review` i ochronę gałęzi.

## Ustalenia

### Recenzent (`packages/code-reviewer`)

- Diff wchodzi tylko przez stdin, JSON wychodzi na stdout, zużycie i błędy na stderr (`src/index.ts:13-31`). Werdykt `fail` kończy się kodem 0, więc bramka musi czytać pole `verdict`.
- Nie czyta `PR_TITLE`, `PR_BODY` ani `DIFF_FILE`. Promptem użytkownika jest sam diff (`src/review.ts:33`).
- Wymaga `OPENROUTER_API_KEY`, opcjonalnie `REVIEW_MODEL` (`src/index.ts:7,19`). Domyślny model to `anthropic/claude-sonnet-5.6` (`src/agent.ts:8`).
- Limity: 200 000 znaków diffa (odrzucany, nie przycinany), 120 s, 4000 tokenów wyjścia (`src/review.ts:7-8,28-30`, `src/agent.ts:9`). Ponowienia: domyślne z SDK.
- Agent nie ma narzędzi (`src/agent.ts:24-29`), więc model nie ma w tej ścieżce dostępu do plików, sieci ani klucza.
- Werdykt ustala wyłącznie model. Prompt nie podaje progu `pass`/`fail` ani nie każe traktować diffa jako danych (`src/prompts.ts:2-7`).
- Brak kroku budowania. Skrypty to `review` (tsx), `typecheck`, `test` (`package.json:10-12`), Node `>=22`. Agent badawczy zgłosił: 10/10 testów i czysty typecheck; `node src/index.ts` na Node 26.13.0 ładuje się poprawnie. Node 24 nie był sprawdzany.

### Szablony a ten projekt

| Miejsce | Szablon | Stan projektu |
|---|---|---|
| Gałąź | `master` (`review.yml.template:10`) | domyślna `main`, brak `master` |
| Program | `dist/review.js` (`action.yml.template:55`) | brak builda |
| Instalacja zależności | brak w akcji | potrzebna (`npm ci`) |
| Klucz | `LLM_PROVIDER_API_KEY` (`action.yml.template:48`) | `OPENROUTER_API_KEY` |
| Model domyślny | `z-ai/glm-5.3` (`action.yml.template:26`) | `anthropic/claude-sonnet-5.6`; wartość z akcji nadpisałaby domyślną z kodu |
| Wejścia | `DIFF_FILE`, `PR_TITLE`, `PR_BODY` | nieobsługiwane |

SHA przypiętych akcji zgadzają się z tagami: `actions/checkout` v7.0.1 i `actions/setup-node` v7.1.0 (sprawdzone przez `gh api`).

### Błędy w samym szablonie workflow

- **Obca etykieta a bramka.** Dodanie dowolnej etykiety uruchamia workflow (`:11`), a zadanie jest wtedy pomijane (`:24`). Pominięte zadanie raportuje „Success” i nie blokuje merge’a ([GitHub Docs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions)). Wniosek (niesprawdzony uruchomieniem): na tym samym commicie może to przykryć wcześniejsze `fail`.
- **Anulowanie przeglądu.** `concurrency` z `cancel-in-progress` jest na poziomie workflow (`:18-20`), więc taki pominięty przebieg anuluje trwający przegląd. Rozwiązanie dla obu punktów wymaga decyzji w planie, np. brak `if` na zadaniu z bramką albo osobny, stale raportowany status.
- **Brak etykiety wyzwalającej.** Workflow tworzy `ai-cr:passed` i `ai-cr:failed` (`:57-58`), ale nie `ai-cr:review`. W repozytorium jej nie ma.
- **Brak werdyktu.** Gdy recenzent padnie (za duży diff, błąd API), nie ma komentarza ani etykiety (`:50`), a bramka jest czerwona (`:67`). Stare `ai-cr:passed` zostaje na PR.

### Bezpieczeństwo

- Workflow bierze akcję z checkoutu PR (`review.yml.template:42`) i przekazuje jej klucz. PR z tego samego repozytorium może więc zmienić recenzenta, wydobyć klucz albo wymusić `pass`.
- Ładowanie recenzenta z gałęzi bazowej (osobny checkout) chroni przed zmianą kodu recenzenta w PR. Nie jest to pełna ochrona: przy `pull_request` sam plik workflow także pochodzi z merge commita PR, więc osoba z prawem zapisu nadal może go zmienić.
- PR z forka nie dostaje sekretów i ma token tylko do odczytu ([GitHub Docs](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target)); przegląd się nie powiedzie. Repozytorium jest publiczne, więc to realny przypadek. To samo dotyczy PR-ów Dependabota. `pull_request_target` z checkoutem kodu PR nie jest zalecanym obejściem.
- Prompt injection przez diff pozostaje otwarte (znalezisko F4, świadomie odłożone: `context/changes/tool-loop-agent/reviews/impl-review.md:62-74`). Tytuł i opis PR zwiększają powierzchnię. `summary` trafia do komentarza, więc może nieść linki i `@wzmianki`.

### Obecne CI i ustawienia repozytorium

- `.github/workflows/ci.yml` działa na push i PR do `main`; nie instaluje ani nie testuje `packages/code-reviewer` (lint i tsconfig go wykluczają: `eslint.config.js:84-85`, `tsconfig.json:4`).
- Stan z `gh` w dniu badania: repozytorium publiczne, brak sekretów i zmiennych Actions, `main` bez ochrony, brak rulesetów, domyślny `GITHUB_TOKEN` tylko do odczytu (workflow sam deklaruje `permissions`).
- Skoro nie ma sekretów, `ci.yml` dostaje dziś puste `SUPABASE_URL` i `SUPABASE_KEY`; poza zakresem tej zmiany.

### Modele i koszt

Publiczna lista OpenRouter (2026-12-25) podaje `structured_outputs` dla wszystkich czterech modeli:

| Model | USD / 1 mln wejście | USD / 1 mln wyjście |
|---|---|---|
| `anthropic/claude-sonnet-5.6` | 2,00 | 10,00 |
| `z-ai/glm-5.3` | 0,45 | 2,00 |
| `openai/gpt-5.6-luna` | 0,20 | 1,20 |
| `deepseek/deepseek-v4.1-flash` | 0,13 | 0,59 |

Szacunek dla Sonnet 5.6 przy założeniu ok. 4 znaków na token: diff 200 000 znaków i pełne 4000 tokenów wyjścia to ok. 0,14 USD za próbę. Ponowienia i etykieta `ai-cr:review` mnożą koszt. Modele mają też `reasoning`; czy 4000 tokenów wystarcza dla każdego z nich, nie sprawdzono.

Opis PR kosztuje niewiele w porównaniu z diffem, o ile ma limit długości (np. 4000 znaków).

## Kontekst historyczny

- Bramka CI i ewaluacje zostały świadomie odłożone przy recenzencie (`context/changes/tool-loop-agent/plan.md:32`, `plan-brief.md:31`).
- Brak narzędzi agenta to decyzja dla przewidywalnego kosztu (`plan-brief.md:22`).
- Reguły M5L3 w `CLAUDE.md`: akcje przypięte do SHA, bramka na `verdict`, diff przez plik, ewaluacje przed zmianą promptu lub modelu. Ta zmiana dodaje tytuł i opis do promptu, a zestawu ewaluacyjnego jeszcze nie ma (`m5l3-promptfoo` to osobny krok).

## Rekomendacje do planu

- `main` zamiast `master`.
- Akcja: `npm ci --omit=dev` w `packages/code-reviewer`, potem `node src/index.ts < "$DIFF_FILE"`; bez bundlera.
- `PR_TITLE` i `PR_BODY` czytane w `index.ts`, składane do promptu w `review.ts`, z wyraźnymi ogranicznikami i limitem opisu.
- Sekret nazwany `OPENROUTER_API_KEY`; model domyślny zostawić w kodzie (akcja nie nadpisuje go pustą wartością).
- Kod recenzenta brać z gałęzi bazowej. Skutek: PR wprowadzający tę zmianę nie przejrzy sam siebie, dopóki pliki nie trafią na `main`.
- Wykluczyć lockfile z diffa.
- Testy nowego wejścia z atrapą modelu; dodać pakiet do CI.

## Otwarte pytania

1. Czy opis PR trafia do modelu (w wymaganiach „??”)? Rekomendacja: tak, z limitem.
2. Który model domyślny: Sonnet 5.6 (obecny kod) czy tańszy z szablonu?
3. Czy PR-y z forków i Dependabota mają być blokowane, czy pomijane przez bramkę?
4. Czy przy braku werdyktu (awaria, za duży diff) merge ma być zablokowany? Szablon blokuje.

## Kroki dla człowieka

Sekret `OPENROUTER_API_KEY` (klucz z limitem kredytów), etykieta `ai-cr:review`, a po pierwszym udanym przebiegu ochrona `main` z wymaganym checkiem.

## Luki

Nie uruchomiono żadnego workflow ani wywołania modelu. Zachowanie etykiet i wymaganego checku wynika z dokumentacji i lektury szablonu.
