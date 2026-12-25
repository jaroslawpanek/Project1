# Modularny recenzent kodu na `ToolLoopAgent` — plan implementacji

## Overview

Rozbijamy jednoplikowego recenzenta `packages/code-reviewer/src/index.ts` na moduły oparte na `ToolLoopAgent`, tak żeby tego samego agenta mogło wywołać CLI, a później evale. Zachowanie CLI się nie zmienia.

Ścieżki w tym planie są względne wobec `packages/code-reviewer/`.

## Current State Analysis

- `src/index.ts` (41 linii) łączy odczyt env i stdin, `process.exit`, budowę providera, `generateText` + `Output.object` oraz logowanie kosztu. Import tego pliku uruchamia recenzję, więc nie da się go użyć z evala.
- `src/review-schema.ts` zawiera `SYSTEM_PROMPT`, `REVIEW_SCHEMA`, `REVIEW_JSON_SCHEMA` i typ `Review`. Poniżej nagłówka jest identyczny z `.claude/config-templates/m5l2-review-schema.ts.template`.
- Pakiet nie ma testów; jest tylko `npm run typecheck`. ESLint z katalogu głównego pomija `packages/**`.
- Zainstalowane: `ai@7.1.20`, `@openrouter/ai-sdk-provider@^3.1.0`, Node `>=22`.

### Key Discoveries:

- `ToolLoopAgent` przyjmuje `instructions`, `output` i `maxOutputTokens`, a `generate({ prompt })` zwraca `GenerateTextResult` (`node_modules/ai/src/agent/tool-loop-agent.ts`), więc `result.output`, `result.usage` i `result.finalStep.providerMetadata` działają jak dziś.
- Domyślny limit pętli to 20 kroków; bez narzędzi agent kończy po jednym.
- `MockLanguageModelV4` z `ai/test` zapisuje wywołania w `doGenerateCalls`, więc da się sprawdzić prompt i parametry bez sieci.
- `tsconfig.json` ma `erasableSyntaxOnly`, `verbatimModuleSyntax` i `allowImportingTsExtensions`: importy z rozszerzeniem `.ts`, typy przez `import type`.

## Desired End State

`src/` zawiera `review-schema.ts`, `prompts.ts`, `agent.ts`, `review.ts`, `review.test.ts` i cienkie `index.ts`. Kod spoza CLI może zbudować agenta z dowolnym modelem i promptem i dostać werdykt, zużycie i koszt, bez env, stdin i `process.exit`. `git diff | npm run --silent review` działa jak przed zmianą, a `npm test` i `npm run typecheck` przechodzą.

## What We're NOT Doing

- Żadnej konfiguracji evali (promptfoo, datasety, asercje).
- Żadnych narzędzi agenta ani kroków wielokrotnych.
- Żadnych zmian w kryteriach, polach schematu, treści promptu, domyślnym modelu ani limicie 4000 tokenów.
- Żadnej bramki CI, streamingu, ponowień ani nowej obsługi błędów: błąd modelu nadal kończy proces wyjątkiem, a koszt nieudanego przebiegu nie jest logowany (tak jak dziś).
- Żadnych nowych zależności.

## Implementation Approach

Zależności idą w jedną stronę: `index.ts` → `review.ts` → `agent.ts` → `prompts.ts` + `review-schema.ts`. Tylko `index.ts` czyta `process.env` i stdin. Fabryka przyjmuje gotowy obiekt modelu, dzięki czemu test podaje atrapę, a przyszły eval dowolny model lub prompt.

## Phase 1: Moduły i `ToolLoopAgent`

### Overview

Wydzielenie modułów i przejście z `generateText` na `ToolLoopAgent` bez zmiany zachowania CLI.

### Changes Required:

#### 1. Prompty i schemat

**File**: `src/prompts.ts` (nowy), `src/review-schema.ts`

**Intent**: Prompt trafia do własnego modułu, a plik schematu zostaje czystym kontraktem wyjścia.

**Contract**: `prompts.ts` eksportuje `SYSTEM_PROMPT` z niezmienioną treścią. `review-schema.ts` traci `SYSTEM_PROMPT`, a zachowuje `REVIEW_SCHEMA`, `REVIEW_JSON_SCHEMA` i `Review`; komentarz nagłówkowy zaktualizować tak, by nie sugerował, że prompt nadal tam jest.

#### 2. Fabryka agenta

**File**: `src/agent.ts` (nowy)

**Intent**: Jedno miejsce konfiguracji recenzenta i modelu OpenRouter.

**Contract**: Moduł nie czyta env i nie ma efektów ubocznych przy imporcie. Parametr `model` wyklucza stringi, bo string skierowałby wywołanie przez Vercel AI Gateway zamiast OpenRouter.

```ts
export const DEFAULT_MODEL = "anthropic/claude-sonnet-5.6";
export function createReviewModel(apiKey: string, modelId?: string); // z usage: { include: true }
export function createReviewerAgent(options: {
  model: Exclude<LanguageModel, string>;
  instructions?: string; // domyślnie SYSTEM_PROMPT
}); // ToolLoopAgent: output = Output.object({ schema: REVIEW_SCHEMA }), maxOutputTokens 4000, bez narzędzi
export type ReviewerAgent = ReturnType<typeof createReviewerAgent>;
```

#### 3. Wywołanie recenzji

**File**: `src/review.ts` (nowy)

**Intent**: Funkcja wielokrotnego użytku, która dla diffa zwraca werdykt razem z danymi o koszcie, żeby każdy wywołujący mógł je logować.

**Contract**: `reviewDiff(agent: ReviewerAgent, diff: string)` zwraca `{ review: Review, inputTokens, outputTokens, openrouter }`, gdzie `openrouter` to `finalStep.providerMetadata?.openrouter?.usage`. Dla pustego lub białego diffa rzuca błąd przed wywołaniem modelu. Niczego nie wypisuje. Dane kosztu z `finalStep` są pełne tylko przy jednym kroku; dodanie narzędzi będzie wymagało sumowania po krokach (zaznaczyć komentarzem).

#### 4. Cienkie CLI

**File**: `src/index.ts`

**Intent**: Zostaje wyłącznie obsługa procesu: env, stdin, komunikaty, wyjście.

**Contract**: Bez zmian w obserwowalnym zachowaniu: kolejność kontroli (klucz, potem diff), te same komunikaty i kod wyjścia 1, `REVIEW_MODEL` z fallbackiem na `DEFAULT_MODEL`, na stderr JSON `{ model, inputTokens, outputTokens, openrouter }`, na stdout sformatowany werdykt.

### Success Criteria:

#### Automated Verification:

- Typy przechodzą: `npm run typecheck`
- Brak klucza kończy proces kodem 1 z komunikatem o braku klucza
- Pusty stdin kończy proces kodem 1 z komunikatem o braku diffa
- `process.env` i `process.stdin` występują w `src/` tylko w `index.ts`

#### Manual Verification:

- Podział na moduły czytelny, treść promptu i schematu niezmieniona

**Implementation Note**: Po weryfikacji automatycznej poczekaj na ręczne potwierdzenie przed fazą 2.

---

## Phase 2: Testy z atrapą modelu

### Overview

Dowód, że agent działa poza CLI, bez płatnych wywołań.

### Changes Required:

#### 1. Testy

**File**: `src/review.test.ts` (nowy)

**Intent**: Sprawdzić kontrakt `createReviewerAgent` + `reviewDiff` na `MockLanguageModelV4`, przy użyciu `node:test` i `node:assert/strict`.

**Contract**: Przypadki: (1) poprawna odpowiedź JSON daje sparsowany `Review`, tokeny i `openrouter` z `providerMetadata`; (2) model dostaje domyślny `SYSTEM_PROMPT`, diff jako wiadomość użytkownika, `maxOutputTokens` 4000 i format JSON; (3) nadpisane `instructions` trafiają do modelu; (4) pusty diff rzuca błąd, a `doGenerateCalls` jest puste; (5) odpowiedź niezgodna ze schematem kończy się błędem.

#### 2. Skrypt testów

**File**: `package.json`

**Intent**: Uruchamianie testów jedną komendą.

**Contract**: `"test": "tsx --test src/review.test.ts"`, bez `--env-file`.

### Success Criteria:

#### Automated Verification:

- Testy przechodzą bez `OPENROUTER_API_KEY`: `npm test`
- Typy przechodzą razem z plikiem testów: `npm run typecheck`

#### Manual Verification:

- Płatny przebieg zwraca werdykt na stdout i zużycie z kosztem na stderr

---

## Testing Strategy

### Unit Tests:

- Pięć przypadków z fazy 2.

### Manual Testing Steps:

0. Kontrole z fazy 1: `npx tsx src/index.ts` z pustym `OPENROUTER_API_KEY`, a potem z atrapowym kluczem i pustym stdin; oba przebiegi kończą się kodem 1. Płatny przebieg z fazy 2 to `git diff HEAD~1 | npm run --silent review`, a zużycie na stderr ma zawierać pole `openrouter` z kosztem.
1. Uruchom przegląd na niepustym diffie i sprawdź stdout oraz stderr.
2. Przekieruj stdout do pliku i sprawdź, że zawiera wyłącznie JSON.

## References

- Punkt wyjścia: `packages/code-reviewer/src/index.ts`
- Kontrakt: `packages/code-reviewer/src/review-schema.ts`
- Polecenie lekcji: `.claude/prompts/m5l2-agent.md`
- API: `packages/code-reviewer/node_modules/ai/docs/03-agents/02-building-agents.mdx`, `node_modules/ai/docs/03-ai-sdk-core/55-testing.mdx`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Moduły i `ToolLoopAgent`

#### Automated

- [x] 1.1 Typy przechodzą: `npm run typecheck` — 5606fda
- [x] 1.2 Brak klucza kończy proces kodem 1 z komunikatem o braku klucza — 5606fda
- [x] 1.3 Pusty stdin kończy proces kodem 1 z komunikatem o braku diffa — 5606fda
- [x] 1.4 `process.env` i `process.stdin` występują w `src/` tylko w `index.ts` — 5606fda

#### Manual

- [x] 1.5 Podział na moduły czytelny, treść promptu i schematu niezmieniona — 5606fda

### Phase 2: Testy z atrapą modelu

#### Automated

- [x] 2.1 Testy przechodzą bez `OPENROUTER_API_KEY`: `npm test` — 8b52942
- [x] 2.2 Typy przechodzą razem z plikiem testów: `npm run typecheck` — 8b52942

#### Manual

- [x] 2.3 Płatny przebieg zwraca werdykt na stdout i zużycie z kosztem na stderr — 8b52942
