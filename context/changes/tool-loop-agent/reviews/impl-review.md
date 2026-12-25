<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Modularny recenzent kodu na `ToolLoopAgent`

- **Plan**: context/changes/tool-loop-agent/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-25
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 5 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Findings

### F1 — Koszt ginie przy nieudanym przebiegu (częściowo regresja)

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: packages/code-reviewer/src/review.ts:10
- **Detail**: Stary `index.ts` logował zużycie przed odczytem `result.output`. Teraz `reviewDiff` czyta `output` przed zwróceniem, więc przy pustej odpowiedzi z `finishReason: "length"` (`NoOutputGeneratedError`) płatne wywołanie nie zostaje zalogowane. Odtworzone na atrapie. Ucięty, niepusty JSON nie był logowany także wcześniej. Łamie regułę „loguj użycie z każdego przeglądu”. Plan zakładał błędnie, że zachowanie się nie zmienia.
- **Fix**: Przechwycić `usage` i `providerMetadata` w `onStepEnd` (przed parsowaniem wyjścia) i oddać je wywołującemu także przy błędzie; test na przypadek `length`.
  - Strength: Naprawia regresję i przypadek uciętego JSON naraz.
  - Tradeoff: `reviewDiff` dostaje drugi kanał wyniku (callback albo własny błąd ze zużyciem).
  - Confidence: MED — kolejność `onStepEnd` względem parsowania do potwierdzenia testem.
  - Blind spot: Błędy HTTP nadal nie mają danych o zużyciu.
- **Decision**: FIXED (onUsage w onStepEnd + 2 testy)

### F2 — Błąd providera wypisuje cały diff na stderr

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/src/index.ts:20
- **Detail**: Nieobsłużony `APICallError` jest drukowany razem z `requestBodyValues` (prompt i pełny diff). Odtworzone przez recenzenta na atrapie `fetch`; klucz API się nie pojawił. W CI sekret z diffa trafiłby do logu. Istniało już przed zmianą.
- **Fix**: `try/catch` w `index.ts`, wypisać tylko nazwę, komunikat i status, zakończyć kodem 1.
- **Decision**: FIXED (try/catch w index.ts)

### F3 — Oceny spoza zakresu 1–10 przechodzą walidację

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/src/review-schema.ts:11
- **Detail**: `100`, `-5`, `0` czy `7.5` dają poprawny `Review`; zakres istnieje tylko w opisach i promptcie. Istniało już przed zmianą (schemat z szablonu lekcji).
- **Fix**: Dodać `refine` (liczba całkowita 1–10) bez `.min()/.max()/.int()` i sprawdzić, że emitowany JSON Schema się nie zmienia; test.
  - Strength: Bramka CI i evale nie przyjmą bezsensownych ocen.
  - Tradeoff: Schemat to kontrakt, a taka odpowiedź modelu zacznie kończyć przebieg błędem.
  - Confidence: MED — zgodność `refine` z emisją schematu niesprawdzona.
  - Blind spot: Jak często model faktycznie wychodzi poza zakres.
- **Decision**: FIXED (refine 1-10; JSON Schema bez zmian)

### F4 — Treść diffa może sterować werdyktem

- **Severity**: ⚠️ WARNING
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/src/prompts.ts:2
- **Detail**: Diff jest całą wiadomością użytkownika, a prompt nie mówi, że to dane. `summary` ma trafiać do komentarza PR jako Markdown. Z lektury kodu, nie testowane na modelu. Istniało już przed zmianą; plan zamroził treść promptu.
- **Fix**: Osobna zmiana: prompt traktujący diff jako dane i ograniczniki, przypadek wstrzyknięcia w evalach, sanityzacja `summary` w bramce.
  - Strength: Zmiana promptu daje się zmierzyć evalem.
  - Tradeoff: Zmniejsza ryzyko, nie usuwa go.
  - Confidence: MED — skuteczność zależy od modelu.
  - Blind spot: Brak próby na prawdziwym modelu.
- **Decision**: SKIPPED (osobna zmiana razem z evalami)

### F5 — Brak limitu rozmiaru wejścia i limitu czasu

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/src/review.ts:6
- **Detail**: Cały stdin idzie do modelu (lockfile to duży koszt), `maxRetries` domyślnie 2, brak `timeout`. Reguły projektu wymagają twardego limitu budżetu przed pracą bez nadzoru. Istniało już przed zmianą.
- **Fix**: Limit znaków w `reviewDiff` z czytelnym błędem (bez cichego obcinania) i `timeout` w `agent.generate`.
  - Strength: Działa dla CLI, evali i CI.
  - Tradeoff: Trzeba wybrać progi.
  - Confidence: HIGH — `generate` przyjmuje `timeout`.
  - Blind spot: Typowy rozmiar diffów w repo niezmierzony.
- **Decision**: FIXED (limit 200 000 znaków, timeout 120 s)

### F6 — Część testów dowodzi mniej, niż mówią nazwy

- **Severity**: 👀 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: packages/code-reviewer/src/review.test.ts:97
- **Detail**: Test niezgodności ze schematem pada już na brakujących polach; test formatu nie sprawdza `responseFormat.schema`; usunięcie `usage: { include: true }` nie zaczerwieni żadnego testu.
- **Fix**: Zepsuć tylko `verdict` w poprawnej recenzji, sprawdzić `responseFormat.schema`, dodać test `createReviewModel`.
- **Decision**: FIXED (mocniejsze testy; 2 break-checki czerwone)
