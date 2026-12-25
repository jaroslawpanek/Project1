# Modularny recenzent kodu na `ToolLoopAgent` — Plan Brief

> Full plan: `context/changes/tool-loop-agent/plan.md`

## What & Why

Przerabiamy jednoplikowy skrypt do przeglądu kodu na modularnego agenta AI SDK. Chodzi o to, żeby tego samego recenzenta mogło wywołać CLI, a później evale.

## Starting Point

`packages/code-reviewer/src/index.ts` robi wszystko naraz (env, stdin, model, koszt), a jego import od razu uruchamia recenzję. Schemat leży już osobno, ale razem z promptem systemowym. Testów brak.

## Desired End State

Prompt, schemat, agent i wywołanie recenzji są w osobnych modułach bez efektów ubocznych. CLI działa jak dotąd, a testy z atrapą modelu pokazują, że agenta da się użyć poza nim.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| API agenta | `createReviewerAgent` + `reviewDiff` | Eval może podmienić model lub prompt, a test podać atrapę. |
| Narzędzia | Brak | Przewidywalny koszt i powtarzalne evale. |
| Układ modułów | Płasko w `src/` | Proporcjonalne do ok. 100 linii, ścieżka schematu zostaje. |
| Weryfikacja | `node:test` + `MockLanguageModelV4` i jeden ręczny przebieg | Darmowy, deterministyczny dowód bez nowych zależności. |
| Zachowanie CLI | Bez zmian | To refaktor, a kontrakt stdout/stderr będzie czytała bramka. |

## Scope

**In scope:** `prompts.ts`, `agent.ts`, `review.ts`, odchudzone `index.ts`, `review-schema.ts` bez promptu, testy i skrypt `npm test`.

**Out of scope:** evale, narzędzia agenta, zmiany schematu, promptu i modelu, bramka CI, nowa obsługa błędów.

## Architecture / Approach

`index.ts` (env, stdin, wyjście) → `review.ts` (`reviewDiff`) → `agent.ts` (`ToolLoopAgent`, OpenRouter) → `prompts.ts` + `review-schema.ts`

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Moduły i `ToolLoopAgent` | Podział na moduły, CLI bez zmian w zachowaniu | Zgubienie `usage: { include: true }`, a z nim kosztu |
| 2. Testy z atrapą | `npm test` i ręczny przebieg | Atrapa nie potwierdzi zachowania prawdziwego modelu |

**Prerequisites:** klucz `OPENROUTER_API_KEY` z limitem kredytów (tylko do ręcznego przebiegu).
**Estimated effort:** jedna krótka sesja, 2 fazy.

## Open Risks & Assumptions

- Nieudany przebieg (np. odpowiedź niezgodna ze schematem) nadal nie loguje kosztu, choć `CLAUDE.md` wymaga śledzenia kosztu każdego uruchomienia; warto to domknąć przed pracą bez nadzoru.
- Koszt jest czytany z ostatniego kroku; dodanie narzędzi będzie wymagało sumowania po krokach.

## Success Criteria (Summary)

- `git diff | npm run --silent review` daje ten sam kształt wyniku i log kosztu co dziś.
- `npm test` i `npm run typecheck` przechodzą bez klucza API.
- Recenzenta można zaimportować i uruchomić z innym modelem lub promptem.
