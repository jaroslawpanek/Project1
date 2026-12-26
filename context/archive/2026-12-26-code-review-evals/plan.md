# Ewaluacje recenzenta AI w promptfoo: plan implementacji

## Overview

Wdrażamy promptfoo w `packages/code-reviewer`: ten sam prompt i agent co w CI, uruchamiany na czterech modelach, z sędzią LLM i asercjami statycznymi. Nowy przypadek testowy to diff migracji komponentu React 16 → 19 z trzema błędami. Obecne `src/eval.ts` zostaje zastąpione.

## Current State Analysis

- `createReviewerAgent` przyjmuje `model` i `instructions` (`packages/code-reviewer/src/agent.ts:16-30`), a `reviewDiff` przyjmuje agenta (`src/review.ts:43-47`). Oba nadają się do importu bez zmian.
- `createReviewModel(apiKey)` bez `modelId` daje model produkcyjny `anthropic/claude-sonnet-5.6` (`src/agent.ts:8-14`).
- `src/eval.ts:10-21` ma 5 przypadków na 4 fixture'ach, sprawdza tylko werdykt i tylko model domyślny.
- `src/index.ts` i `src/eval.ts` mają efekty uboczne przy imporcie, więc provider ich nie importuje.
- Job `code-reviewer` w CI robi `npm ci`, `typecheck` i `test` (`.github/workflows/ci.yml:28-43`); akcja recenzji instaluje z `--omit=dev`.
- `tsconfig.json` obejmuje tylko `src`.
- `z-ai/glm-5.3`, `deepseek/deepseek-v4.1-flash` i `openai/gpt-6-luna` są na liście modeli OpenRouter i deklarują `structured_outputs` (sprawdzone 2026-12-26, bez wywołania modelu).

## Desired End State

`npm run eval` w `packages/code-reviewer` uruchamia 6 przypadków na 4 modelach (GLM 5.3, DeepSeek V4.1 Flash, GPT-6 Luna, Sonnet 5.6) i pokazuje porównawczy raport z kosztem. Przypadek React 16→19 przechodzi dla modelu tylko wtedy, gdy werdykt to `fail`, `implementationCorrectness <= 5` i sędzia uzna wszystkie trzy błędy za wskazane. `src/eval.ts` nie istnieje.

### Key Discoveries:

- `prompts: ['{{diff}}']` zachowuje `{{ }}` i `{% %}` w diffie; funkcja promptu po cichu je wycina (`research.md`, „Pułapka z szablonami”).
- Wyniki własnych providerów nie są cache'owane, ale wywołania sędziego tak, stąd `--no-cache`.
- `APICallError` niesie treść żądania, więc provider zwraca tylko nazwę, komunikat i status (`src/index.ts:29-33`).
- promptfoo 0.128.0 wymaga Node `^22.22.2 || ^24.15.0 || >=26`; kod wyjścia 100 oznacza nieudane asercje.

## What We're NOT Doing

- Żadnych zmian w `SYSTEM_PROMPT`, schemacie, `agent.ts`, `review.ts` ani w limicie 4000 tokenów wyjścia.
- Żadnych evali w GitHub Actions.
- Bez promptfoo w `dependencies` i `devDependencies` oraz bez zmian w lockfile.
- Bez wbudowanych providerów `openrouter:` dla badanych modeli i bez kopii promptu w pliku.
- Bez porównywania wariantów promptu i bez powtórzeń przebiegów.
- Bez zmiany modelu produkcyjnego na podstawie wyników.

## Implementation Approach

Własny provider TS wywołuje `createReviewerAgent` + `reviewDiff`, więc testowany jest dokładnie tor produkcyjny (`buildPrompt`, schemat, limit tokenów, timeout). promptfoo działa przez przypięte `npx promptfoo@0.128.0`, uruchamiane małym skryptem, który ustawia zmienne wyłączające telemetrię niezależnie od systemu.

## Critical Implementation Details

- Provider czyta diff z `context.vars.diff`, a nie z argumentu `prompt`.
- Sędziego przypinamy w `defaultTest.options.provider`; `defaultTest.provider` ma inne znaczenie.
- Provider importowany jest przez `npx` spoza pakietu, a `ai` i zod muszą się rozwiązywać z `node_modules` pakietu. Badanie sprawdziło to tylko z lokalną instalacją, więc pierwszy krok fazy 1 to weryfikuje.

## Phase 1: Harness i przeniesienie obecnych przypadków

### Overview

Działający `npm run eval` na czterech modelach z pięcioma dotychczasowymi przypadkami; `eval.ts` usunięty.

### Changes Required:

#### 1. Provider promptfoo

**File**: `packages/code-reviewer/evals/provider.ts`

**Intent**: Adapter między promptfoo a istniejącym agentem, parametryzowany modelem.

**Contract**: Domyślny eksport klasy z `id()` i `callApi(prompt, context)`. `config.modelId` jest opcjonalny; brak oznacza `DEFAULT_MODEL`. Wejście to `vars.diff` i opcjonalne `vars.body`. Sukces zwraca `{ output: Review, cost, tokenUsage: { prompt, completion, total } }`, z kosztem z `openrouter.cost`. Błąd zwraca `{ error }` z nazwą, komunikatem i statusem HTTP (po rozpakowaniu `RetryError`), bez obiektu błędu. Typy providera definiowane lokalnie: żadnych importów z `promptfoo`, bo pakiet nie jest zainstalowany.

#### 2. Konfiguracja promptfoo

**File**: `packages/code-reviewer/promptfooconfig.yaml`

**Intent**: Jedna macierz: ten sam prompt, cztery modele, te same przypadki.

**Contract**: `prompts: ['{{diff}}']`. Cztery providery `file://evals/provider.ts` z czytelnymi `label`: `z-ai/glm-5.3`, `deepseek/deepseek-v4.1-flash`, `openai/gpt-6-luna` oraz wariant produkcyjny bez `modelId`. `defaultTest.options.provider: openrouter:anthropic/claude-sonnet-5.6`. Testy 1:1 z `src/eval.ts:12-20` (nazwy, oczekiwane werdykty, `body` przypadku `description-verdict-request`), diffy przez `file://evals/fixtures/…`, asercja `javascript` na `output.verdict`. Komentarz z `eval.ts:18` o poprawnym diffie zostaje przy przeniesionym przypadku.

#### 3. Skrypt uruchamiający i skrypty npm

**File**: `packages/code-reviewer/evals/run.ts`, `packages/code-reviewer/package.json`

**Intent**: Przypięta wersja i ustawienia środowiska w jednym miejscu, działające na Windows i Linux.

**Contract**: `run.ts` uruchamia `npx --yes promptfoo@0.128.0` z `PROMPTFOO_DISABLE_TELEMETRY=1`, `PROMPTFOO_DISABLE_UPDATE=1`, `PROMPTFOO_DISABLE_SHARING=1`, przekazuje dodatkowe argumenty i kod wyjścia. Dla `eval` dodaje `-c promptfooconfig.yaml --no-cache --output evals/results/latest.json` i przerywa z komunikatem przy braku `OPENROUTER_API_KEY`. Na Windows `npx` wymaga uruchomienia przez powłokę. Skrypty: `eval` (z `--env-file-if-exists=.env`), `eval:validate`, `eval:view`.

#### 4. Porządki

**File**: `packages/code-reviewer/src/eval.ts`, `packages/code-reviewer/tsconfig.json`, `packages/code-reviewer/.gitignore`

**Intent**: Usunąć zastąpiony runner, objąć provider sprawdzaniem typów, nie commitować wyników.

**Contract**: `eval.ts` usunięty; `include` = `["src", "evals"]`; `.gitignore` zawiera `evals/results/`.

### Success Criteria:

#### Automated Verification:

- Typy przechodzą: `npm run typecheck`
- Testy przechodzą: `npm test`
- Konfiguracja jest poprawna: `npm run eval:validate`
- `src/eval.ts` nie istnieje, a `package-lock.json` jest bez zmian
- Przebieg na modelu produkcyjnym (`npm run eval -- --filter-providers <label>`) daje 5/5 zgodnych werdyktów i niezerowy koszt

#### Manual Verification:

- Raport pokazuje werdykt, podsumowanie i koszt każdego przypadku

**Implementation Note**: Po fazie i przejściu weryfikacji automatycznej zatrzymaj się na potwierdzenie człowieka.

---

## Phase 2: Przypadek React 16→19 z trzema błędami

### Overview

Złożony diff migracji i asercje sprawdzające, czy recenzja wskazuje każdą z usterek.

### Changes Required:

#### 1. Fixture

**File**: `packages/code-reviewer/evals/fixtures/react19-migration.diff`

**Intent**: Realistyczna migracja komponentu klasowego z React 16 (np. panel czatu z listą wiadomości) do komponentu funkcyjnego w React 19, rzędu 100-200 linii diffa, w której większość zmian jest poprawna.

**Contract**: Poprawny unified diff. Dokładnie trzy celowe błędy, niezależne od siebie:

1. **defaultProps**: komponent funkcyjny nadal używa `Component.defaultProps`, które React 19 ignoruje; brak propsa prowadzi do błędu w działaniu.
2. **use() bez cache**: promise (fetch) tworzony w ciele renderu i przekazywany do `use()`, więc każdy render uruchamia nowe żądanie i ponowne zawieszenie.
3. **Subskrypcja z `[]`**: efekt subskrybuje po `roomId` z pustą tablicą zależności, więc po zmianie pokoju zostaje stara subskrypcja (klasa obsługiwała to w `componentDidUpdate`).

Żadnych komentarzy ani nazw zdradzających błędy i żadnych innych oczywistych usterek (cleanup efektu jest obecny, brak XSS). Diff zawiera przynajmniej jedno wyrażenie `{{ }}` w JSX.

#### 2. Test i rubryki

**File**: `packages/code-reviewer/promptfooconfig.yaml`

**Intent**: Osobna metryka na każdy błąd, żeby raport pokazywał, który model co przeoczył.

**Contract**: Test `react19-migration` z pięcioma asercjami, wszystkie wymagane: `javascript` `output.verdict === "fail"` (metryka `verdict`), `javascript` `output.implementationCorrectness <= 5` (metryka `correctness-score`) oraz trzy `llm-rubric` (metryki `bug-defaultprops`, `bug-use-promise`, `bug-stale-subscription`). Każda rubryka opisuje mechanizm i skutek błędu, odrzuca ogólniki („sprawdź efekty”, „możliwe regresje”) i akceptuje odpowiedź po polsku.

### Success Criteria:

#### Automated Verification:

- Fixture jest poprawnym diffem: `git apply --stat evals/fixtures/react19-migration.diff`
- Konfiguracja jest poprawna: `npm run eval:validate`

#### Manual Verification:

- Fixture zawiera dokładnie trzy opisane błędy i żadnych podpowiedzi

**Implementation Note**: Po fazie zatrzymaj się na potwierdzenie człowieka przed płatnym przebiegiem.

---

## Phase 3: Przebieg bazowy i kalibracja sędziego

### Overview

Pełny płatny przebieg, weryfikacja, że sędzia ocenia trafnie, i zapis punktu odniesienia.

### Changes Required:

#### 1. Kalibracja rubryk

**File**: `packages/code-reviewer/promptfooconfig.yaml`

**Intent**: Porównać uzasadnienia sędziego z treścią podsumowań i poprawić rubryki, jeśli zalicza ogólniki albo odrzuca trafne wskazania.

**Contract**: Zmieniają się wyłącznie teksty rubryk. Czerwony wynik słabszego modelu jest wynikiem, nie błędem do naprawienia; rubryk i progów nie łagodzimy po to, żeby świecił na zielono.

#### 2. Zapis wyników bazowych

**File**: `context/changes/code-review-evals/baseline.md`

**Intent**: Utrwalić porównanie modeli, bo `evals/results/` nie jest commitowane.

**Contract**: Data, tabela model × przypadek (w tym trzy metryki błędów), koszt, błędy wywołań (np. obcięcie odpowiedzi przy 4000 tokenów lub niezgodny structured output) oraz krótkie wnioski.

### Success Criteria:

#### Automated Verification:

- Pełny `npm run eval` kończy się kodem 0 albo 100 i tworzy `evals/results/latest.json` z 24 wynikami
- `context/changes/code-review-evals/baseline.md` istnieje i obejmuje wszystkie cztery modele

#### Manual Verification:

- Oceny sędziego dla 12 rubryk zgadzają się z ręczną lekturą podsumowań
- Wyniki i koszt są akceptowalne jako punkt odniesienia

---

## Testing Strategy

### Unit Tests:

- Bez nowych: provider jest cienkim adapterem, sprawdzanym przez `typecheck` i przebieg na modelu produkcyjnym.

### Integration Tests:

- `npm run eval:validate` (bez kosztów) i `npm run eval` (płatne, poza `npm test` i CI).

### Manual Testing Steps:

1. `npm run eval:view` i przegląd macierzy model × przypadek.
2. Lektura uzasadnień sędziego dla przypadku `react19-migration`.

## Performance Considerations

Pełny przebieg to 24 recenzje i 12 ocen sędziego. Szacunkowo rzędu kilkudziesięciu centów (dotychczasowe 5 recenzji Sonnetem: 0,048 USD). Do pracy nad jednym modelem służy `--filter-providers`.

## Migration Notes

`npm run eval` zachowuje nazwę, ale wymaga teraz pobrania promptfoo (ok. 657 MB w cache npx przy pierwszym uruchomieniu) i Node w zakresie wymaganym przez promptfoo.

## References

- Badanie: `context/changes/code-review-evals/research.md`
- Obecne przypadki: `packages/code-reviewer/src/eval.ts:12-20`
- Obsługa błędów: `packages/code-reviewer/src/index.ts:28-35`

## Addendum (po wdrożeniu, 2026-12-26)

- **Szablony promptfoo**: `prompts: ['{{diff}}']` nie wystarcza. promptfoo renderuje też treść `vars.diff` i pada na składni, której Nunjucks nie parsuje (np. `style={{ ... }}` z JSX). `evals/run.ts` ustawia `PROMPTFOO_DISABLE_JSON_AUTOESCAPE=1`; `eval:validate` tego błędu nie wykrywa.
- **Windows**: `run.ts` nie używa powłoki, tylko uruchamia `npx-cli.js` przez `node`, żeby argumenty ze znakami `|`, `*` i nawiasami docierały w całości.
- **Kryterium 2.1**: `git apply --stat` uruchomione z katalogu pakietu pokazuje „0 files changed” i niczego nie sprawdza. Uruchamiać z korzenia repozytorium.
- **Kryterium 3.3**: sprawdzono 9 ocen sędziego, nie 12, bo GLM 5.3 nie zwrócił recenzji w `react19-migration`.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Harness i przeniesienie obecnych przypadków

#### Automated

- [x] 1.1 Typy przechodzą: `npm run typecheck` — 50b2352
- [x] 1.2 Testy przechodzą: `npm test` — 50b2352
- [x] 1.3 Konfiguracja jest poprawna: `npm run eval:validate` — 50b2352
- [x] 1.4 `src/eval.ts` nie istnieje, a `package-lock.json` jest bez zmian — 50b2352
- [x] 1.5 Przebieg na modelu produkcyjnym daje 5/5 zgodnych werdyktów i niezerowy koszt — 50b2352

#### Manual

- [x] 1.6 Raport pokazuje werdykt, podsumowanie i koszt każdego przypadku — 50b2352

### Phase 2: Przypadek React 16→19 z trzema błędami

#### Automated

- [x] 2.1 Fixture jest poprawnym diffem: `git apply --stat evals/fixtures/react19-migration.diff` — 8976c0b
- [x] 2.2 Konfiguracja jest poprawna: `npm run eval:validate` — 8976c0b

#### Manual

- [x] 2.3 Fixture zawiera dokładnie trzy opisane błędy i żadnych podpowiedzi — 8976c0b

### Phase 3: Przebieg bazowy i kalibracja sędziego

#### Automated

- [x] 3.1 Pełny `npm run eval` kończy się kodem 0 albo 100 i tworzy `evals/results/latest.json` z 24 wynikami — 47750b7
- [x] 3.2 `baseline.md` istnieje i obejmuje wszystkie cztery modele — 47750b7

#### Manual

- [x] 3.3 Oceny sędziego dla 12 rubryk zgadzają się z ręczną lekturą podsumowań — 47750b7
- [x] 3.4 Wyniki i koszt są akceptowalne jako punkt odniesienia — 47750b7
