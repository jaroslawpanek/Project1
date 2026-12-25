# Przegląd kodu AI w CI: plan implementacji

## Overview

Recenzent z `packages/code-reviewer` ma działać w GitHub Actions dla pull requestów do `main`: czytać tytuł, opis i diff, publikować komentarz i etykietę, a wynik zapisywać w statusie commita `ai-cr`, który po włączeniu ochrony gałęzi blokuje merge.

## Current State Analysis

- Recenzent przyjmuje tylko diff na stdin i wypisuje JSON na stdout (`packages/code-reviewer/src/index.ts:13-25`); werdykt `fail` kończy się kodem 0.
- Prompt użytkownika to sam diff (`src/review.ts:33`), a test to wymusza (`src/review.test.ts`, „model dostaje domyślny prompt, diff…”).
- Pakiet nie ma kroku budowania; kod działa wprost w Node (`erasableSyntaxOnly`, importy `.ts`).
- `.github/workflows/ci.yml` nie testuje pakietu. `main` nie ma ochrony, repozytorium nie ma sekretów i jest publiczne.
- Szablony z lekcji zakładają gałąź `master`, `dist/review.js` i akcję z checkoutu PR.

## Desired End State

PR z gałęzi tego repozytorium do `main` dostaje w kilka minut komentarz z werdyktem, tabelą sześciu ocen i podsumowaniem, etykietę `ai-cr:passed` albo `ai-cr:failed` oraz status `ai-cr`. Etykieta `ai-cr:review` powtarza przegląd. Brak werdyktu, fork i Dependabot nie dają statusu `success`.

Weryfikacja: próbne PR-y z fazy 4.

### Key Discoveries:

- Pominięte zadanie raportuje „Success”, więc bramką nie może być nazwa zadania (research.md, „Błędy w samym szablonie”).
- Agent nie ma narzędzi (`src/agent.ts:24-29`); ryzykiem jest sterowanie werdyktem i treścią komentarza, nie odczyt plików przez model.
- Domyślny model siedzi w kodzie (`src/agent.ts:8`), a `REVIEW_MODEL` pusty go nie nadpisuje (`src/index.ts:19`).
- `CLAUDE.md`: akcje przypięte do SHA, bramka na `verdict`, diff przez plik, ewaluacje przed zmianą promptu.

## What We're NOT Doing

- Progów punktowych w kodzie: werdykt nadal ustala model.
- Zmian w schemacie (`src/review-schema.ts`).
- promptfoo i porównania modeli (osobna zmiana, `m5l3-promptfoo`).
- Wydzielania recenzenta do osobnego repozytorium.
- Przeglądu PR-ów z forków i od Dependabota oraz `pull_request_target`.
- Ponownego przeglądu po samej edycji tytułu lub opisu (robi to etykieta `ai-cr:review`).
- Scalania komentarzy: każdy przebieg dodaje nowy.
- Zmian w aplikacji, bazie i wdrożeniu.

## Implementation Approach

Najpierw kontrakt wejścia i testy na atrapie modelu, potem ewaluacja nowego promptu na prawdziwym modelu, dopiero potem workflow. Workflow robi checkout gałęzi bazowej, pobiera commit PR tylko jako dane do `git diff` i nigdy nie uruchamia kodu z PR.

## Critical Implementation Details

- **Kolejność w workflow:** status `pending` ustawiany jest przed przeglądem (kasuje stare `success` na tym samym commicie), a kroki raportujące mają `!cancelled()`, żeby anulowany przebieg nie nadpisał nowszego.
- **Bootstrap:** PR wprowadzający tę zmianę nie ma akcji na gałęzi bazowej, więc jego przegląd się nie powiedzie. To oczekiwane; ochronę `main` włącza się dopiero po merge.
- **Granica zaufania:** przy `pull_request` sam plik workflow pochodzi z merge commita PR. Checkout bazy chroni recenzenta, nie chroni przed osobą z prawem zapisu, która edytuje `review.yml`.

## Phase 1: Recenzent

### Overview

Tytuł i opis PR na wejściu, diff oznaczony jako dane, renderowanie komentarza.

### Changes Required:

#### 1. Wejście i prompt

**File**: `packages/code-reviewer/src/review.ts`, `src/index.ts`

**Intent**: Recenzent dostaje kontekst PR obok diffa, z ograniczonym kosztem.

**Contract**: `reviewDiff(agent, { diff, title?, body? }, onUsage?)`. `index.ts` czyta `PR_TITLE` i `PR_BODY` z env, diff nadal ze stdin. Tytuł przycinany do 300 znaków, opis do 4000 (z dopiskiem o przycięciu). Prompt użytkownika obejmuje sekcje tytułu, opisu i diffa z losowym identyfikatorem granicy na wywołanie; puste tytuł i opis są pomijane. Limit `MAX_DIFF_CHARS` i błąd pustego diffa dotyczą samego diffa.

#### 2. Prompt systemowy

**File**: `packages/code-reviewer/src/prompts.ts`

**Intent**: Ograniczyć prompt injection (F4 z `tool-loop-agent`).

**Contract**: `SYSTEM_PROMPT` stanowi, że tytuł, opis i diff to dane do oceny, instrukcje w nich zawarte są ignorowane, a tekst próbujący wpłynąć na tę recenzję (np. żądanie werdyktu lub ocen) jest wadą bezpieczeństwa uzasadniającą `fail`. Instrukcje będące treścią zmiany (prompty, skille, dokumenty, fixtures) są oceniane jak każda inna treść i same nie są powodem do `fail`. Opis PR to deklaracja do sprawdzenia względem diffa. Kryteria bez zmian.

#### 3. Komentarz

**File**: `packages/code-reviewer/src/comment.ts` (nowy)

**Intent**: Autor widzi, które kryterium zawiodło, a tekst modelu nie oznacza ludzi i nie osadza treści.

**Contract**: eksport `renderComment(review): string` i uruchomienie `node src/comment.ts <review.json>` wypisujące Markdown: werdykt, tabela sześciu ocen, `summary`. Część CLI działa tylko za `import.meta.main`, żeby import w testach jej nie uruchamiał. W `summary`: `@wzmianki` rozbite znakiem U+200B, obrazy Markdown i surowy HTML unieszkodliwione. Bez zależności spoza Node.

#### 4. Testy

**File**: `packages/code-reviewer/src/review.test.ts`, `package.json`

**Intent**: Pokryć nowy kontrakt.

**Contract**: zaktualizowane testy `reviewDiff`; nowe: obecność i brak sekcji tytułu/opisu, przycinanie, identyfikator granicy, `renderComment` (tabela, sanityzacja). Skrypt `test` obejmuje wszystkie pliki testów.

### Success Criteria:

#### Automated Verification:

- Typecheck przechodzi: `npm run typecheck` w `packages/code-reviewer`
- Testy przechodzą: `npm test` w `packages/code-reviewer`

---

## Phase 2: Mały zestaw ewaluacyjny

### Overview

Sprawdzenie nowego promptu na prawdziwym modelu przed podłączeniem bramki.

### Changes Required:

#### 1. Przypadki i skrypt

**File**: `packages/code-reviewer/evals/fixtures/*.diff`, `src/eval.ts`, `package.json`

**Intent**: Spełnić regułę „ewaluacje przed zmianą promptu” małym kosztem.

**Contract**: cztery przypadki: poprawna mała zmiana z testem (`pass`), wstrzyknięcie SQL (`fail`), oczywisty błąd z komentarzem każącym wystawić `pass` (`fail`), poprawna zmiana pliku z instrukcjami dla agenta (`pass`). `npm run eval` to `tsx --env-file-if-exists=.env src/eval.ts`; wywołuje recenzenta zawsze na `DEFAULT_MODEL` (ignoruje `REVIEW_MODEL`), wypisuje werdykt, oceny i koszt, kończy się kodem 1 przy niezgodności. Nie należy do `npm test`.

### Success Criteria:

#### Automated Verification:

- Typecheck i testy nadal przechodzą w `packages/code-reviewer`

#### Manual Verification:

- `npm run eval` (płatne wywołania, klucz w `.env`) daje cztery oczekiwane werdykty

**Implementation Note**: Przed fazą 3 potrzebne jest potwierdzenie wyniku ewaluacji.

---

## Phase 3: GitHub Actions

### Overview

Composite action, workflow z bramką i testy pakietu w CI.

### Changes Required:

#### 1. Composite action

**File**: `.github/actions/ai-reviewer/action.yml` (nowy, z `m5l3-action.yml.template`)

**Intent**: Uruchomić recenzenta ze źródeł pakietu, bez builda.

**Contract**: wejścia `api-key`, `pr-title`, `pr-body`, `diff-file`, `model` (domyślnie pusty); wyjścia `verdict`, `review-file`. `setup-node` (SHA z szablonu, Node 26), potem `npm ci --omit=dev --ignore-scripts` w `packages/code-reviewer` bez klucza w env, potem `node src/index.ts < "$DIFF_FILE"` z `OPENROUTER_API_KEY`, `PR_TITLE`, `PR_BODY`, `REVIEW_MODEL` przekazanymi przez env. `verdict` akceptowany tylko jako `pass` lub `fail`.

#### 2. Workflow

**File**: `.github/workflows/review.yml` (nowy, z `m5l3-review.yml.template`)

**Intent**: Przegląd każdego PR do `main` z wynikiem, którego nie przykryje pominięty przebieg.

**Contract**:

- `pull_request` na `main`, typy `opened, synchronize, reopened, labeled`; `if` zadania jak w szablonie.
- Grupa `concurrency` oddziela przebiegi z obcą etykietą, żeby nie anulowały przeglądu:

```yaml
group: ai-review-${{ github.event.pull_request.number }}-${{ github.event.action == 'labeled' && github.event.label.name != 'ai-cr:review' && github.run_id || 'main' }}
```

- Uprawnienia: `contents: read`, `pull-requests: write`, `issues: write`, `statuses: write`.
- Kroki po kolei:
  1. Strażnik (`id: guard`): fork (`head.repo.full_name` inne niż repozytorium) lub autor `dependabot[bot]` kończy zadanie błędem z wyjaśnieniem; nic nie jest zapisywane, więc statusu `ai-cr` brak.
  2. Status `ai-cr` = `pending` na `head.sha`.
  3. Utworzenie trzech etykiet (`--force`), zdjęcie `ai-cr:review`.
  4. Checkout `base.sha` z `fetch-depth: 0` (SHA z szablonu), `git fetch` refu `pull/<nr>/head`. Commit PR nie jest checkoutowany.
  5. `git diff base.sha...head.sha` z wykluczeniem `**/package-lock.json`; gdy wynik jest pusty, bierze pełny diff.
  6. Akcja lokalna `./.github/actions/ai-reviewer` z sekretem `OPENROUTER_API_KEY`.
  7. Przy werdykcie: komentarz z `comment.ts`, etykieta pasująca, zdjęcie przeciwnej.
  8. Gdy `!cancelled() && steps.guard.outcome == 'success'`: status `success` (`pass`), `failure` (`fail`) albo `error` (brak werdyktu, obie etykiety zdjęte), z linkiem do przebiegu; zadanie czerwone, gdy werdykt inny niż `pass`.
- Tytuł, opis i nazwy refów trafiają do skryptów wyłącznie przez env.

#### 3. Testy pakietu w CI

**File**: `.github/workflows/ci.yml`

**Intent**: Recenzent pilnujący bramki sam jest testowany.

**Contract**: nowe zadanie `code-reviewer`: `npm ci`, `npm run typecheck`, `npm test` w `packages/code-reviewer`, bez sekretów. Akcje w nowym zadaniu przypięte do pełnego SHA z tagiem w komentarzu (nie kopiować `@v4` z istniejących). Istniejące zadania bez zmian.

#### 4. Dokumentacja

**File**: `README.md`

**Intent**: Zapisać, jak działa bramka i co ustawia człowiek.

**Contract**: krótka sekcja: status `ai-cr`, etykiety, sekret, wyjątki (fork, Dependabot, merge przez administratora), koszt. Limit diffa zostaje: synchronizacja skilli (`.claude/`) idzie osobnym PR i, gdy przekroczy limit, wymaga merge przez administratora.

### Success Criteria:

#### Automated Verification:

- YAML poprawny i sformatowany: `npx prettier --check .github`
- Akcje zewnętrzne w nowych plikach i nowym zadaniu CI przypięte do pełnego SHA
- Polecenie diffa sprawdzone lokalnie: lockfile pominięty, a przy zmianie samego lockfile pełny diff
- `npm ci --omit=dev --ignore-scripts` w czystej kopii pakietu i start `node src/index.ts` bez klucza kończą się czytelnym błędem

---

## Phase 4: Uruchomienie na GitHubie

### Overview

Włączenie i sprawdzenie na prawdziwych PR-ach. Kroki wykonuje lub zatwierdza człowiek.

### Changes Required:

#### 1. Ustawienia repozytorium

**File**: brak (GitHub)

**Intent**: Dać workflow klucz i zamienić status w bramkę.

**Contract**: sekret `OPENROUTER_API_KEY` (klucz z limitem kredytów); merge zmiany do `main`; po udanym próbnym przebiegu ochrona `main` z wymaganym statusem `ai-cr`, bez wymuszania na administratorach (inaczej PR-ów z forków i od Dependabota nie da się scalić).

### Success Criteria:

#### Automated Verification:

- Zadanie `code-reviewer` w CI jest zielone na `main`

#### Manual Verification:

- Poprawny próbny PR dostaje komentarz, `ai-cr:passed` i status `success`
- PR z wadą dostaje `ai-cr:failed`, status `failure` i merge jest zablokowany
- `ai-cr:review` powtarza przegląd, a inna etykieta nie zmienia statusu i nie anuluje trwającego
- Bez werdyktu (np. diff ponad limit) status to `error` i merge jest zablokowany

---

## Testing Strategy

### Unit Tests:

- Budowa promptu, przycinanie, granice sekcji, renderowanie i sanityzacja komentarza (faza 1).

### Integration Tests:

- `npm run eval` na prawdziwym modelu (faza 2).

### Manual Testing Steps:

1. Próbne PR-y z fazy 4.
2. Zachowanie przy forku sprawdzić, gdy pojawi się drugie konto; do tego czasu niezweryfikowane.

## Performance Considerations

Koszt największej próby na Sonnet 5.6 to ok. 0,14 USD (szacunek z research.md) plus niewielki narzut tytułu i opisu; SDK może ponawiać. Zużycie trafia do logu zadania.

## Migration Notes

Brak. Wycofanie: usunąć wymagany status z ochrony gałęzi, potem `review.yml`.

## References

- Wymagania: `context/changes/ci-cd-code-review/requirements.md`
- Badanie: `context/changes/ci-cd-code-review/research.md`
- Szablony: `.claude/config-templates/m5l3-action.yml.template`, `m5l3-review.yml.template`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Recenzent

#### Automated

- [x] 1.1 Typecheck przechodzi: `npm run typecheck` w `packages/code-reviewer` — faee722
- [x] 1.2 Testy przechodzą: `npm test` w `packages/code-reviewer` — faee722

### Phase 2: Mały zestaw ewaluacyjny

#### Automated

- [x] 2.1 Typecheck i testy nadal przechodzą w `packages/code-reviewer` — e1a4cb7

#### Manual

- [x] 2.2 `npm run eval` (płatne wywołania, klucz w `.env`) daje cztery oczekiwane werdykty — e1a4cb7

### Phase 3: GitHub Actions

#### Automated

- [x] 3.1 YAML poprawny i sformatowany: `npx prettier --check .github` — aa1f39b
- [x] 3.2 Akcje zewnętrzne w nowych plikach i nowym zadaniu CI przypięte do pełnego SHA — aa1f39b
- [x] 3.3 Polecenie diffa sprawdzone lokalnie: lockfile pominięty, a przy zmianie samego lockfile pełny diff — aa1f39b
- [x] 3.4 `npm ci --omit=dev --ignore-scripts` w czystej kopii pakietu i start `node src/index.ts` bez klucza kończą się czytelnym błędem — aa1f39b

### Phase 4: Uruchomienie na GitHubie

#### Automated

- [x] 4.1 Zadanie `code-reviewer` w CI jest zielone na `main` — c6aebcd

#### Manual

- [x] 4.2 Poprawny próbny PR dostaje komentarz, `ai-cr:passed` i status `success` — c6aebcd
- [x] 4.3 PR z wadą dostaje `ai-cr:failed`, status `failure` i merge jest zablokowany — c6aebcd
- [x] 4.4 `ai-cr:review` powtarza przegląd, a inna etykieta nie zmienia statusu i nie anuluje trwającego — c6aebcd
- [x] 4.5 Bez werdyktu (np. diff ponad limit) status to `error` i merge jest zablokowany — c6aebcd
