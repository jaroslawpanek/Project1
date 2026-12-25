# Przegląd kodu AI w CI — Plan Brief

> Full plan: `context/changes/ci-cd-code-review/plan.md`
> Research: `context/changes/ci-cd-code-review/research.md`

## What & Why

Recenzent z `packages/code-reviewer` przechodzi z localhosta do GitHub Actions. Jego werdykt staje się bramką merge dla pull requestów do `main`.

## Starting Point

Recenzent czyta diff ze stdin i zwraca JSON. Nie zna tytułu ani opisu PR, CI go nie testuje, a szablonów z lekcji nie da się skopiować bez zmian.

## Desired End State

Każdy PR z gałęzi tego repozytorium dostaje komentarz z ocenami, etykietę i status `ai-cr`. Po włączeniu ochrony `main` status inny niż `success` blokuje merge.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Opis PR | trafia do modelu, do 4000 znaków | tani kontekst przy ograniczonym koszcie | Research |
| Model | `claude-sonnet-5.6` | bez ewaluacji porównawczej nie zmieniamy | Research |
| Forki, Dependabot | zablokowane | nie dostają klucza | Research |
| Brak werdyktu | blokuje merge | awaria nie może przepuszczać | Research |
| Bramka | status commita `ai-cr` | pominięty przebieg go nie nadpisze | Plan |
| Kod recenzenta | z gałęzi bazowej | PR nie podmieni recenzenta | Plan |
| Ewaluacje | 4 diffy, ręcznie | reguła z `CLAUDE.md` małym kosztem | Plan |
| Lockfile | pomijany; gdy zmienił się tylko on, pełny diff | mniej szumu, nic bez przeglądu | Plan |
| Komentarz | werdykt, 6 ocen, `summary` | widać, co zawiodło | Plan |
| Testy w CI | osobne zadanie | strażnik bramki też jest testowany | Plan |

## Scope

**In scope:** wejście tytuł/opis, ochrona przed prompt injection w prompcie, komentarz, zestaw 4 diffów, composite action, `review.yml`, zadanie w `ci.yml`, sekcja w README.

**Out of scope:** progi punktowe, zmiany schematu, promptfoo, osobne repozytorium, przegląd forków.

## Architecture / Approach

`pull_request` → strażnik (fork/Dependabot) → status `pending` → checkout bazy → `git diff` z commitem PR jako danymi → composite action (`npm ci`, `node src/index.ts`) → komentarz i etykieta → status `ai-cr`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Recenzent | tytuł, opis, komentarz, testy | zmiana kontraktu `reviewDiff` |
| 2. Ewaluacja | 4 diffy na prawdziwym modelu | werdykt modelu bywa niestabilny |
| 3. GitHub Actions | action, workflow, testy w CI | YAML da się w pełni sprawdzić dopiero na GitHubie |
| 4. Uruchomienie | sekret, próbne PR-y, ochrona `main` | wymaga Twoich działań |

**Prerequisites:** klucz OpenRouter z limitem kredytów, uprawnienia administratora repozytorium.
**Estimated effort:** ok. 2 sesji; faza 4 zależy od Ciebie.

## Open Risks & Assumptions

- Prompt injection jest ograniczone, nie usunięte.
- Osoba z prawem zapisu może zmienić `review.yml` we własnym PR.
- PR wprowadzający zmianę nie przejrzy sam siebie.
- Zachowanie przy forku pozostanie niesprawdzone bez drugiego konta.
- Duże PR-y z dokumentami `context/` mogą przekroczyć limit i zostać zablokowane.

## Success Criteria (Summary)

- Poprawny PR przechodzi, PR z wadą jest zablokowany, oba z czytelnym komentarzem.
- Obca etykieta nie zmienia wyniku.
- Awaria recenzji nigdy nie daje `success`.
