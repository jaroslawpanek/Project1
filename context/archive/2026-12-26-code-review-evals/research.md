---
date: 2026-12-26T12:10:36+01:00
researcher: Jarosław Panek
git_commit: b0a06d4
branch: main
repository: jaroslawpanek/Project1
topic: "Ewaluacje dla packages/code-reviewer: reużycie promptów, importowalność agenta, zgodność z promptfoo"
tags: [research, codebase, code-reviewer, evals, promptfoo]
status: complete
last_updated: 2026-12-26
last_updated_by: Jarosław Panek
---

# Research: ewaluacje recenzenta AI

## Pytanie badawcze

Jaki jest stan `packages/code-reviewer` pod kątem ewaluacji (reużycie promptów, importowalność agenta)? Czy stos jest zgodny z promptfoo, a jeśli nie, to jakie narzędzie OSS wybrać?

## Podsumowanie

- **promptfoo pasuje do tego stosu.** Sprawdzone lokalnie (promptfoo 0.128.0, Node 26.13, Windows 11): provider w TS importuje `agent.ts` i `review.ts` z rozszerzeniami `.ts`, a wynik obiektowy i koszt trafiają do raportu. Model był zaślepiony, więc nie było płatnych wywołań.
- **Agent i prompt nadają się do importu bez zmian w kodzie.** `agent.ts` przyjmuje `model` i `instructions` (`src/agent.ts:16-23`), a `reviewDiff` przyjmuje agenta (`src/review.ts:43-47`).
- **Rekomendacja: własny provider** wywołujący `createReviewerAgent` + `reviewDiff`, zamiast wbudowanego providera `openrouter:` z kopią promptu w pliku tekstowym, jak w szablonie lekcji.
- **Główna pułapka:** funkcja promptu, która wkleja diff do wiadomości, po cichu usuwa z niego fragmenty `{{ }}` i `{% %}`. Należy użyć `prompts: ['{{diff}}']`.

## Ustalenia

### Obecny stan pakietu

| Element | Stan | Źródło |
| --- | --- | --- |
| Agent | fabryka `ToolLoopAgent` bez narzędzi, bez odczytu env przy imporcie; limit 4000 tokenów wyjścia | `src/agent.ts:1-30` |
| Model domyślny | `anthropic/claude-sonnet-5.6` | `src/agent.ts:8` |
| Prompt systemowy | eksportowana stała `SYSTEM_PROMPT` | `src/prompts.ts:2` |
| Prompt użytkownika | `buildPrompt` (losowe granice sekcji, przycinanie tytułu i opisu); nieeksportowany | `src/review.ts:21-32` |
| Kontrakt wyjścia | `REVIEW_SCHEMA` i `REVIEW_JSON_SCHEMA`; oceny 1-10 sprawdzane przez `refine`, więc zakresu nie ma w JSON Schema | `src/review-schema.ts:11-51` |
| Wejście recenzji | `{ diff, title?, body? }`; pusty diff i diff powyżej 200 000 znaków rzucają błąd | `src/review.ts:8-55` |
| Punkty wejścia z efektami ubocznymi | `index.ts` i `eval.ts` działają przy załadowaniu, więc nie należy ich importować | `src/index.ts:7-35`, `src/eval.ts:24-70` |
| Obecne evale | 5 przypadków, 4 fixture'y, asercja tylko na werdykcie, zawsze model domyślny | `src/eval.ts:10-31` |

Przebieg `npm run eval` z tej sesji: 5/5 zgodnych, 0,0479 USD. Nie obejmuje on modelu z `.env` (`REVIEW_MODEL`), bo `eval.ts` go pomija (`src/eval.ts:30-31`).

Czego obecny `eval.ts` nie ma: porównania modeli i promptów w jednym przebiegu, oceny treści `summary`, powtórzeń i raportu.

### Reużycie promptów i importowalność

- Przez własny provider testowany jest ten sam `SYSTEM_PROMPT`, `buildPrompt` i schema co w CI.
- Warianty promptu można podawać przez `instructions` (`src/agent.ts:18`), a modele przez `createReviewModel(apiKey, modelId)` (`src/agent.ts:11`). Obie wartości provider może czytać ze swojego `config`.
- `buildPrompt` trzeba byłoby wyeksportować tylko przy teście wbudowanych providerów `openrouter:`. Ta ścieżka pomija jednak agenta, walidację schematu i limit tokenów.
- Model musi być obiektem, nie stringiem, inaczej wywołanie idzie przez Vercel AI Gateway (`src/agent.ts:20-21`).

### promptfoo: fakty istotne dla planu

- Wersja 0.128.0, MIT; `engines.node`: `^22.22.2 || ^24.15.0 || >=26` (`npm view`). Pakiet deklaruje `>=22` (`package.json:7`), a CI używa Node 26.
- OpenAI ogłosiło przejęcie promptfoo; projekt deklaruje pozostanie open source ([ogłoszenie](https://www.promptfoo.dev/blog/promptfoo-joining-openai/)).
- [Własny provider](https://www.promptfoo.dev/docs/providers/custom-api/): klasa z `id()` i `callApi()`, zwraca `{ output, cost, tokenUsage, error }`. Koszt trzeba zmapować z `openrouter.cost`.
- Wyniki własnych providerów nie są domyślnie [cache'owane](https://www.promptfoo.dev/docs/configuration/caching/), więc każde uruchomienie jest płatne.
- Przy wyniku obiektowym asercja to `output.verdict === "fail"`, nie `JSON.parse(output)`. `is-json` powiela walidację, którą `reviewDiff` już robi schematem zod.
- [`llm-rubric`](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/llm-rubric/): model-sędzię należy przypiąć w `defaultTest.options.provider`.
- [Kody wyjścia](https://www.promptfoo.dev/docs/usage/command-line/): 100 przy nieudanej asercji (sprawdzone), próg przez `PROMPTFOO_PASS_RATE_THRESHOLD`.
- [Telemetria](https://www.promptfoo.dev/docs/configuration/telemetry/) jest domyślnie włączona: `PROMPTFOO_DISABLE_TELEMETRY=1`, `PROMPTFOO_DISABLE_UPDATE=1`, `PROMPTFOO_DISABLE_SHARING=1`.
- Instalacja jest ciężka: w katalogu testowym `node_modules` zajął ok. 657 MB. promptfoo przynosi też własne `ai@^6`, obok `ai@^7` pakietu.

### Pułapka z szablonami (sprawdzona)

Diff z `${{ secrets.KEY }}`, `{{ not_a_var }}` i `{% raw %}`:

| Sposób przekazania | Wynik |
| --- | --- |
| `prompts: ['{{diff}}']` + `diff: file://…` | treść zachowana w `vars.diff` i `prompt` |
| funkcja promptu zwracająca wiadomości z `vars.diff` | `prompt` po cichu okrojony: `echo $`, `<p></p>`, `x`; `vars.diff` nienaruszone |

Provider powinien czytać `context.vars.diff`. Według badania dokumentacji pomaga też `PROMPTFOO_DISABLE_TEMPLATING=true` (tego sam nie powtórzyłem).

### Szablon lekcji kontra ten pakiet

`.claude/config-templates/m5l3-promptfooconfig.yaml.template`:

- wymaga `prompts/review.txt`, czyli ręcznej kopii promptu, która może się rozjechać z `src/prompts.ts` (linie 11-13, 21-22);
- korzysta z wbudowanych providerów, więc omija `buildPrompt` i agenta (linie 16-19);
- używa `JSON.parse(output)` (linie 41, 51).

`.claude/prompts/m5l3-promptfoo.md:9` wymaga: modeli `z-ai/glm-5.3`, `deepseek/deepseek-v4.1-flash`, `openai/gpt-5.6-luna`, diffa migracji React 16→19 z trzema błędami, sędziego LLM i asercji `verdict === "fail"`. Ta lista nie zawiera modelu produkcyjnego. Proponuję dodać `claude-sonnet-5.6` jako punkt odniesienia.

### CI i ograniczenia

- Job `code-reviewer` robi pełne `npm ci` bez sekretów (`.github/workflows/ci.yml:28-43`), więc promptfoo w `devDependencies` instalowałby się przy każdym PR i pushu do main.
- Akcja recenzji instaluje z `--omit=dev` (`.github/actions/ai-reviewer/action.yml`), więc kod runtime nie może importować promptfoo.
- Żaden z workflow w `ci.yml` i `review.yml` nie uruchamia evali; reguła „eval przed zmianą promptu lub modelu” (`CLAUDE.md`) jest egzekwowana ręcznie.
- `tsconfig.json` pakietu obejmuje tylko `src` (`tsconfig.json:14`); provider w `evals/` wymaga dopisania do `include`.
- `.gitignore` nie ma wpisu na wyniki promptfoo (przeszukane przez agenta pomocniczego).
- Recenzja w CI wyklucza z diffa `package-lock.json`, ale fixture z celowymi błędami trafi do bramki AI. Wniosek niesprawdzony: może dostać `fail`.

## Proponowany kształt (do decyzji w planie)

```
packages/code-reviewer/
  promptfooconfig.yaml          # prompts: ['{{diff}}'], provider × 3-4 modele
  evals/provider.ts             # createReviewerAgent + reviewDiff, config.modelId
  evals/fixtures/*.diff         # istniejące 4 + react19-migration.diff
```

Provider powinien zwracać `{ error }` bez całego obiektu błędu, bo `APICallError` niesie treść żądania (`src/index.ts:29-33`).

## Narzędzia alternatywne

Nie są potrzebne. Dla porządku: Evalite jest zarchiwizowane; DeepEval (TS), autoevals, `@mastra/evals` i Langfuse są aktywne, ale każde wymaga więcej własnego spięcia albo serwera (przegląd pobieżny).

## Kontekst historyczny

- promptfoo odłożono do osobnej zmiany (`context/archive/2026-12-25-ci-cd-code-review/plan.md:32`).
- Szew `createReviewerAgent` + `reviewDiff` powstał z myślą o evalach (`context/changes/tool-loop-agent/plan-brief.md:33`).
- Modelu nie zmienia się bez porównawczego evalu (`context/archive/2026-12-25-ci-cd-code-review/plan-brief.md:23`).
- Próby wstrzyknięcia werdyktu mają kończyć się `fail`, a zwykłe zmiany promptów i fixture'ów nie (`context/archive/2026-12-25-ci-cd-code-review/plan.md:206`).

## Otwarte pytania

1. **`eval.ts`:** zastąpić go promptfoo (przenosząc 5 przypadków, w tym `body`) czy zostawić obok? Rekomendacja: zastąpić, żeby przypadki były w jednym miejscu.
2. **Instalacja:** `devDependency` (wersja w lockfile, cięższe CI) czy przypięte `npx promptfoo@0.128.0` (lżej, bez lockfile dla zależności)?
3. **Evale w CI:** tylko lokalnie czy workflow przy zmianach promptu i modelu (płatne, wymaga sekretu)?

Niezweryfikowane: rzeczywisty structured output trzech modeli z lekcji, wystarczalność 4000 tokenów dla modeli rozumujących, instalacja promptfoo w drzewie razem z `ai@^7`, działanie na Linuksie i Node 22/24.
