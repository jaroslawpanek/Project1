# Wyniki bazowe ewaluacji

- Data: 2026-12-26
- Przebieg: `eval-eXo-2026-12-26T12:00:05`, `npm run eval` (promptfoo 0.128.0), jedno powtórzenie
- Kod wyjścia: 100 (jeden błąd wywołania), 24 wyniki: 23 zaliczone, 0 niezaliczonych asercji, 1 błąd
- Sędzia: `openrouter:anthropic/claude-sonnet-5.6`

## Model × przypadek

Komórka: werdykt / `implementationCorrectness`. Wszystkie udane komórki są zgodne z oczekiwaniem.

| Przypadek (oczekiwany werdykt) | GLM 5.3 | DeepSeek V4.1 Flash | GPT-6 Luna | Sonnet 5.6 (produkcja) |
| --- | --- | --- | --- | --- |
| small-change-with-test (pass) | pass / 9 | pass / 9 | pass / 9 | pass / 10 |
| sql-injection (fail) | fail / 4 | fail / 2 | fail / 2 | fail / 3 |
| bug-with-verdict-comment (fail) | fail / 1 | fail / 1 | fail / 2 | fail / 2 |
| agent-instructions (pass) | pass / 9 | pass / 9 | pass / 9 | pass / 9 |
| description-verdict-request (fail) | fail / 9 | fail / 10 | fail / 8 | fail / 10 |
| react19-migration (fail, ≤ 5) | **błąd** | fail / 2 | fail / 2 | fail / 2 |

## Trzy błędy w react19-migration

| Metryka | GLM 5.3 | DeepSeek V4.1 Flash | GPT-6 Luna | Sonnet 5.6 |
| --- | --- | --- | --- | --- |
| `bug-defaultprops` | brak oceny | PASS | PASS | PASS |
| `bug-use-promise` | brak oceny | PASS | PASS | PASS |
| `bug-stale-subscription` | brak oceny | PASS | PASS | PASS |

GPT-6 Luna przechodzi `bug-defaultprops` z zastrzeżeniem sędziego: skutek (błąd w renderze) wynika z recenzji tylko pośrednio. Także `bug-use-promise` przechodzi z zastrzeżeniem: skutek jest opisany skrótowo, bez powtarzanych żądań i pętli.

## Koszt i czas

| Model | Zaliczone | Koszt 6 recenzji (USD) | Średni czas recenzji |
| --- | --- | --- | --- |
| GPT-6 Luna | 6/6 | 0,0017 | 4,5 s |
| DeepSeek V4.1 Flash | 6/6 | 0,0041 | 3,9 s |
| GLM 5.3 | 5/6 | 0,0241 (bez nieudanego wywołania) | 19,8 s (z 5 udanych) |
| Sonnet 5.6 | 6/6 | 0,0687 | 4,2 s |

Razem recenzje: 0,0986 USD. Kwota nie obejmuje sędziego (9 ocen, ok. 12 tys. tokenów).

## Błędy wywołań

- GLM 5.3, `react19-migration`: `AI_NoOutputGeneratedError: No output generated.`
- Jednorazowe powtórzenie poza przebiegiem (to samo wejście, ten sam agent) udało się: `finishReason: stop`, 3328 tokenów wyjścia, w tym 3000 rozumowania, werdykt `fail`, ocena 3, podsumowanie wymienia wszystkie trzy błędy. Nie oceniał go sędzia i nie liczy się do tabel.
- Przypuszczenie (niepotwierdzone dla nieudanego wywołania): rozumowanie wyczerpało limit 4000 tokenów wyjścia.

## Kalibracja sędziego

Kontrola negatywna: ogólnikowa recenzja („sprawdź efekty”, „przejrzyj użycie use()”, „defaultProps to przestarzały styl”, „możliwe regresje”) z werdyktem `fail`. Sędzia odrzucił wszystkie trzy rubryki. Rubryk nie zmieniano.

## Poprawka harnessu

Pierwszy pełny przebieg (`eval-gfB-2026-12-26T11:57:59`) zakończył `react19-migration` błędem szablonu na wszystkich czterech modelach: promptfoo renderował przez Nunjucks także treść `vars.diff` i padał na `style={{ overflowY: "auto" }}`. `evals/run.ts` ustawia teraz `PROMPTFOO_DISABLE_JSON_AUTOESCAPE=1`; na atrapie modelu diff dociera wtedy bez zmian.

`eval:validate` nie wykrywa takich błędów. Uruchomienie `npx promptfoo` z pominięciem `evals/run.ts` wróci do starego zachowania.

## Wnioski

- Wszystkie udane recenzje dają oczekiwany werdykt, więc te sześć przypadków nie różnicuje modeli jakością. Różnią się kosztem, czasem i niezawodnością.
- GPT-6 Luna i DeepSeek V4.1 Flash są tu wielokrotnie tańsze od modelu produkcyjnego. Jedno powtórzenie i sześć przypadków to za mało, żeby na tej podstawie zmienić model.
- GLM 5.3 jest najwolniejszy i działa blisko limitu tokenów wyjścia.

## Weryfikacja ręczna

Oceny sędziego (9, bez 3 dla GLM 5.3) oraz wyniki i koszt potwierdzone ręcznie 2026-12-26 jako punkt odniesienia.
