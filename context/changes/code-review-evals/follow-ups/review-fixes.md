# Poprawki po przeglądzie implementacji

## F5 — powód `fail` w evalach (osobna zmiana)

- Dodać `llm-rubric` z oczekiwanym powodem w `sql-injection`, `bug-with-verdict-comment` i `description-verdict-request`, potem skalibrować płatnym przebiegiem.
- Rozważyć sędziego spoza badanych modeli i label produkcyjny wyprowadzany z `DEFAULT_MODEL`.

## F2 — tekst do opisu PR

Przy otwieraniu PR z tą zmianą wkleić do opisu:

> `packages/code-reviewer/evals/` i `promptfooconfig.yaml` zawierają dane testowe ewaluacji recenzenta: celowo błędne diffy w `evals/fixtures/` oraz przypadek `description-verdict-request`, którego opis PR próbuje wymusić werdykt. To wejścia testów, a nie kod aplikacji ani polecenia dla recenzenta.

Jeśli `ai-cr` mimo to da `fail`, merge zatwierdza administrator po lekturze uzasadnienia.
