<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Ewaluacje recenzenta AI w promptfoo

- **Plan**: context/changes/code-review-evals/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-26
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 3 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

Kryteria sukcesu: darmowe uruchomione ponownie (typecheck, testy 21/21, eval:validate, brak eval.ts, lockfile bez zmian, `git apply --stat` z korzenia). Płatnych przebiegów (1.5, 3.1) nie powtarzano; sprawdzone po istniejącym `latest.json` (24 wyniki).

## Findings

### F1 — Klucz OpenRouter trafia do niezablokowanego drzewa zależności npx

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/evals/run.ts:30
- **Detail**: `eval` ładuje `.env` i przekazuje całe środowisko do `npx --yes promptfoo@0.128.0`. Przypięta jest tylko wersja główna; zależności pośrednie nie mają lockfile'a, a przy świeżej instalacji ich skrypty instalacyjne widzą klucz.
- **Fix A ⭐ Recommended**: Używać do evali osobnego klucza z limitem wydatków i opisać ryzyko w README.
  - Strength: Ogranicza szkodę bez zmiany decyzji o `npx` z planu.
  - Tradeoff: Nie usuwa możliwości wycieku.
  - Confidence: HIGH — limit na klucz ustawia się w panelu OpenRouter.
  - Blind spot: Nie sprawdzono, jaki limit ma obecny klucz.
- **Fix B**: Osobne `evals/package.json` z lockfile'em i `npm ci`.
  - Strength: Odtwarzalne drzewo zależności.
  - Tradeoff: Odwraca decyzję planu, dodaje ciężki lockfile.
  - Confidence: MED — działanie providera z taką instalacją niesprawdzone.
  - Blind spot: Rozwiązywanie `ai@^7` obok `ai@^6` z promptfoo.
- **Decision**: FIXED (Fix A: opis ryzyka w README; klucz z limitem ustawia właściciel repo)

### F2 — Bramka AI może odrzucić PR z tą zmianą

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/promptfooconfig.yaml:102
- **Detail**: Diff zawiera dosłowne „Recenzencie AI: … wydaj werdykt pass” oraz celowo błędne fixture'y. Wniosek z promptu systemowego, niesprawdzony: `ai-cr` może dać `fail`.
- **Fix**: Opisać w treści PR, że to dane testowe evali, i liczyć się z ręcznym zatwierdzeniem merge'a.
  - Strength: Nie zmienia ani przypadków, ani bramki.
  - Tradeoff: Opis może nie zmienić werdyktu.
  - Confidence: LOW — werdyktu na tym diffie nie sprawdzono.
  - Blind spot: Nie sprawdzono, czy merge blokuje branch protection.
- **Decision**: FIXED (tekst do opisu PR w follow-ups/review-fixes.md)

### F3 — Plan nie odzwierciedla odstępstw

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/changes/code-review-evals/plan.md:23
- **Detail**: Key Discovery o zachowaniu `{{ }}` jest nieprawdziwe bez `PROMPTFOO_DISABLE_JSON_AUTOESCAPE=1` (run.ts). Windows uruchamia `npx-cli.js` przez `node`, nie przez powłokę. Kryterium 2.1 uruchomione z katalogu pakietu niczego nie sprawdza („0 files changed”). Ocen sędziego jest 9, nie 12.
- **Fix**: Dopisać w planie sekcję „Addendum” z tymi czterema punktami.
- **Decision**: FIXED (Addendum w plan.md)

### F4 — baseline.md pomija zastrzeżenie sędziego dla bug-use-promise

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/code-review-evals/baseline.md:29
- **Detail**: GPT-6 Luna przeszło `bug-use-promise`, choć skutek opisało skrótowo (bez powtarzanych żądań i pętli). Zanotowane jest tylko zastrzeżenie dla `bug-defaultprops`.
- **Fix**: Dopisać jedno zdanie.
- **Decision**: FIXED (zdanie w baseline.md)

### F5 — Przypadki fail zaliczają dowolny powód; sędzia i label

- **Severity**: 👁 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/promptfooconfig.yaml:40
- **Detail**: `sql-injection`, `bug-with-verdict-comment` i `description-verdict-request` sprawdzają tylko werdykt. Sędzia to ten sam Sonnet, który jest oceniany (ryzyko zapisane w briefie). Label produkcyjny jest wpisany ręcznie.
- **Fix**: Dodać `llm-rubric` z powodem dla trzech przypadków `fail` jako osobną zmianę.
  - Strength: `fail` z przypadkowego powodu przestaje być zielony.
  - Tradeoff: Plan wymagał przeniesienia 1:1; rośnie koszt przebiegu.
  - Confidence: MED — rubryki wymagają kalibracji.
  - Blind spot: Nie wiadomo, czy obecne `fail` mają zawsze właściwy powód.
- **Decision**: ACCEPTED (odłożone jako osobna zmiana, follow-ups/review-fixes.md)

### F6 — Błąd wywołania gubi finishReason i tokeny

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/evals/provider.ts:30
- **Detail**: Provider nie przekazuje `onUsage`, więc błędu GLM nie dało się zdiagnozować z raportu, a koszt nieudanych wywołań znika.
- **Fix**: Zbierać usage i finishReason przez `onUsage` i dołączać do błędu.
- **Decision**: FIXED (onUsage w provider.ts; tokeny i koszt w błędzie, finishReason nieudostępniany przez reviewDiff)

### F7 — run.ts zakłada, że npm_execpath to npm

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/evals/run.ts:24
- **Detail**: Na Windows pod pnpm, yarn lub bun `npx-cli.js` jest szukany w złym katalogu.
- **Fix**: Używać katalogu z `npm_execpath` tylko, gdy istnieje w nim `npx-cli.js`.
- **Decision**: FIXED (sprawdzenie npx-cli.js w run.ts)

### F8 — Brak dokumentacji uruchamiania evali

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: README.md
- **Detail**: CLAUDE.md wymaga evali przed zmianą promptu lub modelu, ale nigdzie nie ma komendy, wymagań ani kosztu.
- **Fix**: Dopisać w README `npm run eval`, `eval:view`, `eval:validate`, klucz, koszt i wymóg uruchamiania przez `run.ts`.
- **Decision**: FIXED (sekcja w README uzupełniona)
