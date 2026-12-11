# Sources: documents

- documents: 2 requirements (prd.md v1, prd-v2.md v2), 12 narrative change folders in context/archive (+ roadmap, 2 archived shape-notes, shape-notes), 1 reference (README.md; AGENTS.md is empty; CLAUDE.md is tooling rules), 6 engineering (test-plan, test-stack, tech-stack, infrastructure, health-check, lessons) + deploy-plan + 3 observability audits

## Domain documents
| path | kind | what it is about |
| --- | --- | --- |
| context/foundation/prd.md | requirements | PRD v1 (2026-09-22): paste text -> proposals -> select -> save -> list/delete |
| context/foundation/prd-v2.md | requirements | PRD v2 (2026-11-25, brownfield): adds a repeat session with scheduling by rating; supersedes a v1 non-goal |
| context/foundation/shape-notes.md | narrative | discovery notes for the change |
| context/foundation/archive/shape-notes-2026-09-22-1543.md, shape-notes-2026-11-25-1833.md | narrative | earlier shaping notes |
| context/foundation/roadmap.md | narrative | milestone and slices |
| context/archive/2026-11-24-delete-flashcards/ … 2026-12-05-reduce-worker-cpu/ (12 folders: change.md, plan-brief.md, plan.md, some research.md and reviews) | narrative | past changes: deleting cards, card isolation, reviewing due cards, rating and rescheduling, newly saved cards, tokens, tests, observability |
| context/audits/observability/*.md (3) | narrative | audit of generate / auth / save flows |
| README.md | reference | setup, scripts, structure |
| context/foundation/lessons.md | engineering | team lessons (rules) |
| context/foundation/test-plan.md, test-stack.md, tech-stack.md, infrastructure.md, health-check.md, context/deployment/deploy-plan.md | engineering | read for rules only |
| CLAUDE.md | reference (tooling rules) | project conventions; AGENTS.md is empty |

## Product goals
- context/foundation/prd.md:20 — "chce zacząć naukę metodą spaced repetition — ale ma przed sobą surowy tekst, a nie gotowe fiszki"
- context/foundation/prd.md:22 — "krok „wklej tekst źródłowy → dostań propozycje fiszek do przejrzenia” — a to właśnie ten krok usuwa paraliż decyzyjny"
- context/foundation/prd.md:31 — Primary success: loguje się, wkleja tekst, "Generuj fiszki", przegląda propozycje (przód/tył), odznacza nietrafione, "Zapisz do bazy", widzi fiszki w "Moje fiszki"
- context/foundation/prd.md:37-38 — Guardrails: "Fiszki jednego użytkownika nigdy nie są widoczne ani dostępne dla innego użytkownika." / tekst źródłowy nie ginie przy błędzie generowania
- context/foundation/prd.md:94 — Non-goal (v1, superseded): "Brak własnego algorytmu spaced repetition"

## Change goals
- context/foundation/prd-v2.md:29 — Problem: aplikacja nie pozwala systematycznie powtarzać; zmiana dodaje sesję powtórek z terminami wyznaczanymi algorytmem
- context/foundation/prd-v2.md:37-38 — Primary: sesja powtórki, fiszki z minionym terminem, odsłonięcie odpowiedzi, ocena w czterech stopniach, ponowne pojawienie się w terminie z oceny
- context/foundation/prd-v2.md:93-97 — Non-goals of v2 (no notifications; v1 spaced-repetition non-goal replaced)

## Limitations
- Product goals come from PRD v1 (product-level); PRD v2 states change goals only.
- The narrative sample is large (12 change folders); agent reads ~20 in full by recency.
