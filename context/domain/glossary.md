---
artifact: domain-glossary
created: 2026-12-11
source: context/domain/domain-distillation.md
---

# Glossary: FlashGen

Używaj tych słów w kodzie, testach, commitach i rozmowach. Gdy nazwa w kodzie różni się od terminu, w nowym kodzie wygrywa termin; zmiana nazw w starym kodzie to osobna decyzja.

## Generowanie

| term | means | name in code | don't call it |
| --- | --- | --- | --- |
| fiszka | zapisana para przód/tył należąca do jednego konta | `flashcards` (tabela), `FlashcardDto` | `card` (w nowym kodzie) |
| przód / tył | pytanie i odpowiedź fiszki | `front`, `back` | `question`/`answer` w kodzie |
| propozycja | para przód/tył zwrócona przez model, jeszcze niezapisana | `FlashcardProposalDto`, `proposals` | `flashcards` jako nazwa listy propozycji (to jest zapisana fiszka) |
| tekst źródłowy | tekst wklejony przez użytkownika, z którego powstają propozycje | `text`, `MAX_SOURCE_TEXT_LENGTH` | — |
| generowanie | zamiana tekstu źródłowego na propozycje | `generateFlashcards` | — |
| przegląd propozycji | oglądanie i zaznaczanie propozycji przed zapisem | `selected` | „review" (to jest powtórka) |
| zapis | trwałe zapisanie wybranych propozycji na koncie | `POST /api/flashcards` | — |

## Powtórki

| term | means | name in code | don't call it |
| --- | --- | --- | --- |
| powtórka | ponowne przejrzenie fiszki w wyznaczonym terminie | `review` (trasa `/dashboard/review`) | „przegląd" (to jest przegląd propozycji) |
| sesja powtórki | jedno przejście przez fiszki po terminie, tylko w pamięci | `ReviewSession`, `useReviewSession` | „session" bez przymiotnika (sesja logowania to inne pojęcie) |
| termin powtórki | kiedy fiszka ma wrócić do powtórek | `due_at` | `due date` |
| po terminie | termin powtórki ≤ teraz | `due_at <= now()` | — |
| kolejka | fiszki po terminie, wyliczane zapytaniem, bez własnej tabeli | *missing in code* (zapytanie w `review.astro`) | — |
| ocena | jeden z czterech stopni znajomości: Nie pamiętam / Trudne / Dobre / Łatwe | `ReviewGrade`, `REVIEW_GRADES` | `rating` w nowych nazwach, `quality` (to jakość SM-2 1/3/4/5) |
| stan SM-2 | interwał w dniach, współczynnik łatwości i liczba powtórzeń fiszki | `ReviewState`, `interval_days`, `ease_factor`, `repetitions` | — |
| reguła planowania | prosty SM-2 wyznaczający następny termin z oceny | `scheduleReview` | — |
| nowo zapisana fiszka | fiszka z terminem „teraz", od razu w kolejce | *missing in code* (tylko `due_at = now()`) | „nowa fiszka" jako flaga |

## Fiszki i dostęp

| term | means | name in code | don't call it |
| --- | --- | --- | --- |
| Moje fiszki | widok listy własnych fiszek z usuwaniem | `/dashboard/flashcards`, `FlashcardList` | — |
| usuwanie | trwałe usunięcie jednej lub wielu fiszek (1-50), z potwierdzeniem | `DELETE /api/flashcards`, `MAX_DELETE_IDS` | — |
| użytkownik / konto | uwierzytelniona tożsamość, granica własności fiszek | `user_id`, `locals.user` | `account` poza testami |
| limit tekstu | maksymalna długość tekstu źródłowego (5000 znaków) | `MAX_SOURCE_TEXT_LENGTH` | — |
