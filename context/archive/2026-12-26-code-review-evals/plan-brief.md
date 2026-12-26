# Ewaluacje recenzenta AI w promptfoo: brief planu

> Pełny plan: `context/changes/code-review-evals/plan.md`
> Badanie: `context/changes/code-review-evals/research.md`

## What & Why

Wdrażamy promptfoo w `packages/code-reviewer`, żeby porównywać modele na tym samym prompcie przeglądu kodu. Sprawdzamy nie tylko werdykt, ale też to, czy recenzja wskazuje konkretne błędy.

## Starting Point

`src/eval.ts` uruchamia 5 przypadków na jednym modelu i sprawdza tylko werdykt pass/fail. Agent i prompt da się importować bez zmian w kodzie.

## Desired End State

`npm run eval` pokazuje macierz 6 przypadków × 4 modele z kosztem. Nowy przypadek (migracja React 16→19) mówi dla każdego modelu, który z trzech błędów wskazał, a który przeoczył.

## Key Decisions Made

| Decyzja | Wybór | Dlaczego | Źródło |
| --- | --- | --- | --- |
| Integracja | Własny provider nad `createReviewerAgent` + `reviewDiff` | Testuje dokładnie tor produkcyjny | Research |
| Przekazanie diffa | `prompts: ['{{diff}}']` | Inaczej `{{ }}` znika po cichu | Research |
| Modele | GLM 5.3, DeepSeek V4.1 Flash, GPT-6 Luna + Sonnet 5.6 | Sonnet to model produkcyjny w CI | Plan |
| Sędzia | Sonnet 5.6 | Mocny, spoza badanej trójki | Plan |
| Zaliczenie | 3 z 3 błędów, osobne metryki | Widać, który błąd model przeoczył | Plan |
| Test statyczny | `verdict === "fail"` i `implementationCorrectness <= 5` | Recenzja musi odrzucić kod także oceną poprawności | Plan |
| `eval.ts` | Zastąpiony | Jedno miejsce na przypadki | Plan |
| Instalacja | `npx promptfoo@0.128.0` | CI i lockfile bez zmian | Plan |
| CI | Tylko lokalnie | Bez nowych sekretów i kosztów | Plan |

## Scope

**In scope:** provider, konfiguracja, skrypt uruchamiający, przeniesienie 5 przypadków, fixture React, rubryki, wyniki bazowe.

**Out of scope:** zmiany promptu, schematu, agenta i limitu tokenów; evale w GitHub Actions; warianty promptu; zmiana modelu produkcyjnego.

## Architecture / Approach

`npm run eval` → `evals/run.ts` → `npx promptfoo` → `evals/provider.ts` → `reviewDiff` → OpenRouter; potem asercje `javascript` i `llm-rubric`.

## Phases at a Glance

| Faza | Co dostarcza | Główne ryzyko |
| --- | --- | --- |
| 1. Harness | `npm run eval` z 5 przypadkami, bez `eval.ts` | Provider TS przez `npx` z zależnościami pakietu |
| 2. Przypadek React | Diff z 3 błędami i 5 asercji | Niezamierzone błędy w diffie |
| 3. Przebieg bazowy | Skalibrowane rubryki i `baseline.md` | Niestabilne oceny |

**Prerequisites:** `OPENROUTER_API_KEY` w `packages/code-reviewer/.env`, dostęp do npm.
**Estimated effort:** 1-2 sesje, 3 fazy.

## Open Risks & Assumptions

- Prompt wymaga 2-3 zdań podsumowania, więc zmieszczenie trzech błędów może być trudne. Czerwony wynik z tego powodu to informacja o prompcie; nie zmieniamy go tutaj.
- Modele rozumujące mogą nie zmieścić się w 4000 tokenów albo zwrócić niezgodny format. Zapisujemy to jako wynik.
- Sonnet ocenia również własne recenzje.
- Każdy przypadek przechodzi raz, więc pojedynczy przebieg nie mierzy stabilności.
- Fixture z celowymi błędami trafi do bramki AI przy PR i może dostać `fail` (niesprawdzone).

## Success Criteria (Summary)

- Jedna komenda porównuje cztery modele na tych samych przypadkach.
- Raport pokazuje trafienia dla każdego z trzech błędów osobno.
- Oceny sędziego zgadzają się z ręczną lekturą.
