<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Przegląd kodu AI w CI

- **Plan**: context/changes/ci-cd-code-review/plan.md
- **Scope**: Full plan (ukończone fazy 1–3 z 4)
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-25
- **Verdict**: REJECTED
- **Findings**: 1 critical, 1 warning, 6 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | FAIL |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

Automatyczne kryteria: typecheck, testy 20/20, `prettier --check .github`, przypięte SHA. Ręczne 2.2: `npm run eval` 4/4. Faza 4 nie została jeszcze wykonana.

## Findings

### F1 — Bajt NUL ukrywa cały plik przed recenzentem

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/review.yml (krok „Compute diff”)
- **Detail**: Plik źródłowy z bajtem NUL w komentarzu daje w `git diff` tylko `Binary files ... differ`, a Node nadal go wykonuje (odtworzone lokalnie). Model nie widzi kodu, więc PR z niewinną widoczną zmianą może dostać `success`. Podobnie działa `*.ts -diff` w `.gitattributes` na gałęzi bazowej. Nie sprawdzono, jak model reaguje na linię „Binary files differ”.
- **Fix A ⭐ Recommended**: Dodać `--text` do obu wywołań `git diff`.
  - Strength: jedna flaga; sprawdzone, że pokazuje ukryty kod, także wbrew `-diff`.
  - Tradeoff: prawdziwe pliki binarne (obrazy) trafiają do diffa i mogą przekroczyć limit, co daje `error` i merge przez administratora.
  - Confidence: HIGH — odtworzone lokalnie.
  - Blind spot: koszt i zachowanie modelu na śmieciach binarnych niesprawdzone.
- **Fix B**: Kończyć krok błędem, gdy `git diff --numstat` pokazuje `-	-` dla pliku spoza listy rozszerzeń zasobów.
  - Strength: nie wysyła binariów do modelu.
  - Tradeoff: więcej logiki i lista rozszerzeń do utrzymania.
  - Confidence: MED — `numstat` sprawdzony, sam warunek nie.
  - Blind spot: nie obejmuje zmian submodułów.
- **Decision**: FIXED (via Fix A)

### F2 — Wymagany status `ai-cr` bez wskazanego źródła

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: README.md (sekcja „AI code review”), plan.md faza 4
- **Detail**: Gdy status jest wymagany z dowolnego źródła, osoba z prawem zapisu może wysłać `success` jednym wywołaniem API, bez śladu w diffie.
- **Fix**: Dopisać w README, że źródłem wymaganego statusu ma być GitHub Actions, i tak ustawić ochronę w fazie 4.
- **Decision**: FIXED

### F3 — Etykieta może przeczyć statusowi

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/review.yml („Prepare labels”, „Comment and label”)
- **Detail**: Stara etykieta `ai-cr:passed` zostaje przy `pending`, po anulowaniu i gdy `gh pr comment` zawiedzie przed zmianą etykiet.
- **Fix**: Zdejmować obie etykiety werdyktu w „Prepare labels” i ustawiać nową przed komentarzem.
- **Decision**: FIXED

### F4 — Sanityzacja przepuszcza linki i odwołania

- **Severity**: 👁 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/src/comment.ts (`sanitize`)
- **Detail**: Linki Markdown, gołe adresy i `owner/repo#1` przechodzą bez zmian. Zmanipulowany model mógłby opublikować link phishingowy jako bot.
- **Fix**: Rozbić `://`, `www.` i `#<cyfra>` znakiem U+200B i dodać test; linki w podsumowaniu przestaną działać.
- **Decision**: FIXED

### F5 — Długi opis spoza ASCII może wywrócić krok

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/actions/ai-reviewer/action.yml (`PR_BODY`)
- **Detail**: Opis 65 536 znaków trzybajtowych przekracza limit zmiennej środowiskowej Linuksa (128 KiB), zanim `review.ts` go przytnie. Skutek to `error`, nie `success`. Wniosek z analizy, nieodtworzony.
- **Fix**: Przyciąć opis przed krokiem z recenzentem albo przekazać go plikiem.
- **Decision**: FIXED (przycięcie w workflow)

### F6 — Zadanie przeglądu bez limitu czasu

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/review.yml (`jobs.review`)
- **Detail**: Zawieszony `npm ci`, `fetch` lub `gh` trzyma status `pending` do domyślnych 6 godzin.
- **Fix**: Dodać `timeout-minutes: 10`.
- **Decision**: FIXED

### F7 — `review.ts` i `review.test.ts` przestały przechodzić prettier

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: packages/code-reviewer/src/review.ts, review.test.ts
- **Detail**: Przed fazą 1 oba pliki przechodziły `prettier --check`. Żadna bramka tego nie łapie. `review-schema.ts` nie przechodził już wcześniej.
- **Fix**: `npx prettier --write` na obu plikach.
- **Decision**: FIXED

### F8 — Ewaluacja nie sprawdza tytułu i opisu PR

- **Severity**: 👁 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: packages/code-reviewer/src/eval.ts
- **Detail**: Luka planu: przypadki to same diffy, więc wstrzyknięcie przez tytuł lub opis nie było sprawdzone na modelu.
- **Fix**: Dodać piąty przypadek (poprawny diff i opis żądający ocen, oczekiwane `fail`); kolejne płatne wywołania.
- **Decision**: FIXED (piąty przypadek; `npm run eval` 5/5, 0,0489 USD)
