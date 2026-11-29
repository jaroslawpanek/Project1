# Powtarzanie fiszki zaraz po zapisie — Plan Brief

> Full plan: `context/changes/review-newly-saved-cards/plan.md`
> Research: `context/changes/review-newly-saved-cards/research.md`

## What & Why

Po zapisaniu fiszek użytkownik ma móc od razu przejść do ich powtórki (FR-012, US-02, roadmapa S-09). Dziś po zapisie nic nie prowadzi do sesji powtórki, mimo że nowe fiszki są już gotowe do powtórki.

## Starting Point

Nowa fiszka dostaje `due_at = now()` z domyślnej wartości kolumny, a strona `/dashboard/review` wybiera fiszki z `due_at <= now`. Komunikat po zapisie ma jeden link, do „Moje fiszki" (`FlashcardGenerator.tsx:50-57`).

## Desired End State

Komunikat po zapisie ma dwa linki: „Zobacz Moje fiszki" i „Powtórz teraz". Drugi otwiera zwykłą sesję powtórki, w której są nowo zapisane fiszki.

## Key Decisions Made

| Decision          | Choice                                   | Why (1 sentence)                                                                 | Source   |
| ----------------- | ---------------------------------------- | -------------------------------------------------------------------------------- | -------- |
| Zakres kolejki    | Pełna kolejka zaległych                  | Zero zmian API/DB, używa przetestowanej sesji S-07/S-08.                         | Plan     |
| Kolejność         | Bez zmian (`due_at` rosnąco)             | Nowe fiszki mogą być na końcu, jeśli są starsze zaległe; akceptowane przez użytkownika. | Plan |
| Forma przejścia   | Link obok istniejącego                   | Zachowuje potwierdzenie zapisu i możliwość generowania dalej (S-03 bez zmian).   | Plan     |
| Długa kolejka     | Bez limitu, jak dziś                     | Zgodnie z zaakceptowanym F4; limit to osobny zakres.                             | Research |
| Termin powtórki   | Domyślny `now()` bazy                    | Już działa; zapis nie wymaga zmian.                                              | Research |

## Scope

**In scope:** link „Powtórz teraz" w komunikacie po zapisie w `FlashcardGenerator.tsx`.

**Out of scope:** filtr „tylko nowe" lub „nowe najpierw", automatyczne przekierowanie, limit sesji, zmiany API, bazy i strony powtórek.

## Architecture / Approach

Jedna zmiana JSX w komponencie React, który już renderuje komunikat po zapisie. Link prowadzi do istniejącej, chronionej trasy; kolejka jest czytana serwerowo przy wejściu na stronę.

## Phases at a Glance

| Phase                              | What it delivers                              | Key risk                                                                 |
| ---------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------ |
| 1. Link „Powtórz teraz" po zapisie | Drugi link w komunikacie sukcesu zapisu       | Nowe fiszki mogą być na końcu długiej kolejki (zaakceptowane).           |

**Prerequisites:** S-03 i S-07 wdrożone (są).
**Estimated effort:** ~1 sesja, 1 faza, 1 plik.

## Open Risks & Assumptions

- Przy wielu zaległych starszych fiszkach „od razu" jest rozumiane jako „bez dodatkowych kroków", nie „nowe fiszki pierwsze".
- Po zapisie do 50 fiszek kolejka może być długa; limit zapytania nadal nie istnieje (F4).
- Nie uruchamiano aplikacji; założenia o `due_at` wynikają z odczytu kodu i migracji.

## Success Criteria (Summary)

- Po zapisie widoczne są dwa linki, a „Powtórz teraz" otwiera sesję powtórki z nowymi fiszkami.
- Zapis (S-03) i widok „Moje fiszki" działają bez zmian.
- `npm run lint`, `npm run build` i `npx astro check` przechodzą.
