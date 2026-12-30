---
project: FlashGen
version: 1
status: locked
created: 2026-11-24
updated: 2026-12-30
prd_version: 2
main_goal: low-complexity
top_blocker: time
milestone_id: mvp-close-out
milestone_seq: 1
milestone_status: done
---

# Roadmap: FlashGen

> Wynika z `context/foundation/prd.md` (v1), `context/foundation/prd-v2.md` (v2, powtórki) oraz z automatycznie zbadanego punktu bazowego kodu.
> Edytuj w miejscu; następny kamień milowy kontynuuje ten plik. Archiwizuj dopiero, gdy niezależna roadmapa go zastąpi.
> Wycinki są w kolejności zależności. Tabela „At a glance” jest indeksem.

## Milestone

**M-01: Domknięcie MVP** — Status: done

- **Intent:** Pokazać, że pełny przepływ „wklej tekst → przejrzyj propozycje → zapisz → zobacz swoje fiszki” działa na produkcji i jest bezpieczny dla danych użytkownika, a po drodze dowieźć jedyny brakujący wymóg PRD (usuwanie fiszek). Zakres rozszerzony 2026-11-25 o powtórki: użytkownik może uczyć się zapisanych fiszek metodą spaced repetition (sesja powtórki, ocena w czterech stopniach, kolejny termin wynikający z oceny). Bez dat.
- **Source materials:** `context/foundation/prd.md` (v1), `context/foundation/prd-v2.md` (v2)
- **Done when:** każdy F-NN i S-NN poniżej ma status `done`.
- **Scope anchors:** FR-001…FR-008, US-01 (PRD v1); FR-009…FR-012, US-02 (PRD v2).

## Vision recap

Osoba uczy się do egzaminu i ma surowy tekst zamiast gotowych fiszek; ręczne dzielenie go na pytania i odpowiedzi blokuje start nauki. FlashGen przenosi ciężar z „jak to podzielić” na „czy ta propozycja jest dobra”: użytkownik wkleja tekst, dostaje propozycje fiszek od modelu AI, odznacza nietrafione i zapisuje resztę na swoim koncie.

## North star

**S-02: Użytkownik wkleja tekst i dostaje propozycje fiszek** — to najmniejszy przepływ od początku do końca, który dowodzi głównej hipotezy produktu (generowanie z własnego tekstu usuwa paraliż decyzyjny); jest już wdrożony i działa na produkcji, co zgadza się z celem `low-complexity`.

> „North star” oznacza tu najmniejszy kompletny przepływ, którego udane dostarczenie dowodzi, że produkt w ogóle ma sens; reszta ma znaczenie tylko wtedy, gdy on działa.

## At a glance

| ID   | Change ID                 | Outcome (user can …)                                              | Prerequisites | PRD refs                  | Status |
| ---- | ------------------------- | ----------------------------------------------------------------- | ------------- | ------------------------- | ------ |
| S-01 | sign-in-to-own-account    | zalogować się i być rozpoznanym jako właściciel swoich danych     | —             | FR-001                    | done   |
| S-02 | generate-card-proposals   | wkleić tekst źródłowy i dostać propozycje fiszek (przód/tył)      | S-01          | FR-002, FR-003, US-01     | done   |
| S-03 | review-and-save-cards     | przejrzeć propozycje, odznaczyć, poprawić i zapisać wybrane       | S-02          | FR-004, FR-005, FR-006, US-01 | done |
| S-04 | my-flashcards-view        | wejść w „Moje fiszki” i zobaczyć wszystkie swoje fiszki           | S-03          | FR-007                    | done   |
| S-05 | delete-flashcards         | skasować niechciane fiszki                                        | S-04          | FR-008                    | done |
| S-06 | verify-card-isolation     | mieć pewność, że jego fiszki są niewidoczne dla innego konta      | S-04          | US-01, FR-006, FR-007     | done |
| S-07 | review-due-cards          | otworzyć sesję powtórki, zobaczyć fiszki po terminie i odsłonić odpowiedź | S-04  | FR-009, US-02             | done |
| S-08 | rate-and-reschedule-cards | ocenić fiszkę w czterech stopniach i zobaczyć ją w terminie wynikającym z oceny | S-07 | FR-010, FR-011, US-02 | done |
| S-09 | review-newly-saved-cards  | powtarzać fiszkę od razu po jej zapisaniu                         | S-03, S-07    | FR-012, US-02             | done |

## Baseline

Co już jest w kodzie na dzień `2026-11-24` (zbadane automatycznie i potwierdzone przez użytkownika). Foundations nie odtwarzają tych warstw.

- **Frontend:** present — ekrany logowania i rejestracji, dashboard, generator fiszek i widok „Moje fiszki” (`src/components/FlashcardGenerator.tsx`, `src/pages/dashboard/flashcards.astro`).
- **Backend / API:** present — trasy auth oraz generowanie i zapis fiszek (`src/pages/api/auth/*`, `src/pages/api/flashcards/`).
- **Data:** present — tabela fiszek z politykami dostępu per użytkownik i uprawnieniami, zastosowana na produkcji (`supabase/migrations/`).
- **Auth:** present — logowanie i ochrona tras (`src/middleware.ts`, `src/lib/supabase.ts`).
- **Deploy / infra:** present — produkcja działa (`context/deployment/deploy-plan.md`); w CI nie ma joba wdrożenia.
- **Observability:** partial — tylko `console.error` i `wrangler tail`, bez osobnego narzędzia.

Statusy `done` przy S-01…S-04 wynikają z tego punktu bazowego i z przejścia ścieżki na produkcji (deploy-plan, Etap 6); te wycinki nie przeszły przez `/10x-archive`, więc nie mają wpisów w `## Done` (jest tam tylko S-06).

Dla zakresu powtórek (S-07…S-09, dodany 2026-11-25) punkt bazowy nie był badany ponownie — obowiązuje powyższy, potwierdzony 2026-11-24.

## Foundations

Brak. Wszystkie warstwy istnieją, a żadna praca przekrojowa nie jest potrzebna, by zaplanować S-05…S-09. Nowe dane potrzebne powtórkom wchodzą w pierwszym wycinku, który ich używa (S-07), a nie jako osobne Foundation.

## Slices

### S-01: Logowanie do własnego konta

- **Outcome:** użytkownik może zalogować się i być rozpoznany jako właściciel swoich danych.
- **Change ID:** sign-in-to-own-account
- **PRD refs:** FR-001
- **Prerequisites:** —
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Pierwszy w kolejności, bo wszystko inne zależy od tożsamości; już wdrożony.
- **Status:** done

### S-02: Propozycje fiszek z wklejonego tekstu

- **Outcome:** użytkownik może wkleić tekst źródłowy i dostać propozycje fiszek jako pary przód/tył.
- **Change ID:** generate-card-proposals
- **PRD refs:** FR-002, FR-003, US-01
- **Prerequisites:** S-01
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Zależność od zewnętrznego modelu AI (przeciążenia, opóźnienia); złagodzona zachowaniem tekstu po błędzie i zapasowym modelem. Już wdrożony.
- **Status:** done

### S-03: Przegląd i zapis wybranych fiszek

- **Outcome:** użytkownik może przejrzeć propozycje, odznaczyć nietrafione, poprawić treść i zapisać wybrane na swoim koncie.
- **Change ID:** review-and-save-cards
- **PRD refs:** FR-004, FR-005, FR-006, US-01
- **Prerequisites:** S-02
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Zapis jest nieodwracalny z poziomu tego kroku; krok przeglądu pełni rolę podglądu. Już wdrożony.
- **Status:** done

### S-04: Widok „Moje fiszki”

- **Outcome:** użytkownik może wejść w „Moje fiszki” i zobaczyć listę wszystkich swoich fiszek.
- **Change ID:** my-flashcards-view
- **PRD refs:** FR-007
- **Prerequisites:** S-03
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Zamyka główne kryterium sukcesu PRD; już wdrożony.
- **Status:** done

### S-05: Usuwanie fiszek

- **Outcome:** użytkownik może skasować niechciane fiszki ze swojej listy.
- **Change ID:** delete-flashcards
- **PRD refs:** FR-008
- **Prerequisites:** S-04
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Jedyny niezaimplementowany wymóg PRD; dotyka danych użytkownika, więc usuwanie musi działać tylko na własnych fiszkach.
- **Status:** done

### S-06: Potwierdzona izolacja fiszek między kontami

- **Outcome:** użytkownik może polegać na tym, że jego fiszki nie są widoczne ani dostępne dla żadnego innego konta (sprawdzone dwoma kontami na produkcji, plus smoke na produkcji).
- **Change ID:** verify-card-isolation
- **PRD refs:** US-01, FR-006, FR-007
- **Prerequisites:** S-04
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Guardrail PRD sprawdzony dotąd tylko lokalnie; weryfikacja na produkcji domyka to ryzyko przed zamknięciem kamienia milowego.
- **Status:** done

### S-07: Sesja powtórki z fiszkami po terminie

- **Outcome:** użytkownik może otworzyć sesję powtórki, zobaczyć swoje fiszki, których termin powtórki minął, i odsłonić odpowiedź.
- **Change ID:** review-due-cards
- **PRD refs:** FR-009, US-02
- **Prerequisites:** S-04
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:**
  - Co użytkownik widzi, gdy nie ma fiszek do powtórki (pusta kolejka)? — Owner: user. Block: no (do ustalenia w `/10x-plan`).
- **Risk:** Pierwszy wycinek powtórek, więc obejmuje też to, że każda fiszka ma termin powtórki. Decyzja użytkownika z 2026-11-25: wszystkie wcześniej zapisane fiszki mają pierwszy termin „teraz” i trafiają do pierwszej sesji. Sesja nie może pokazać fiszek innego konta ani zmienić obecnego widoku „Moje fiszki”.
- **Status:** done

### S-08: Ocena fiszki i kolejny termin powtórki

- **Outcome:** użytkownik może ocenić swoją znajomość fiszki w czterech stopniach i zobaczyć ją ponownie w terminie wynikającym z oceny.
- **Change ID:** rate-and-reschedule-cards
- **PRD refs:** FR-010, FR-011, US-02
- **Prerequisites:** S-07
- **Parallel with:** S-09
- **Blockers:** —
- **Unknowns:**
  - Co dzieje się z harmonogramem po pominiętych dniach? — Owner: user. Block: no (do ustalenia w `/10x-plan`).
  - Czy sformułowanie reguły biznesowej (prd-v2, wariant typu SM-2) jest potwierdzone? — Owner: user. Block: no.
  - Czy algorytm to własny prosty SM-2, czy biblioteka (np. `ts-fsrs`), i czy termin powtórki (`due_at`, dziś zapisywalny przez klienta) ma być zapisywany tylko po stronie serwera? — Owner: user. Block: no (do ustalenia w `/10x-plan`; patrz `context/archive/2026-11-29-review-due-cards/research.md` i `reviews/impl-review.md`, F3).
- **Risk:** Rdzeń reguły biznesowej zmiany; dopiero ten wycinek pokazuje, czy powtórki mają sens. Wymagania niefunkcjonalne dla powtórek nie zostały określone.
- **Status:** done

### S-09: Powtarzanie fiszki zaraz po zapisie

- **Outcome:** użytkownik może powtarzać fiszkę od razu po jej zapisaniu.
- **Change ID:** review-newly-saved-cards
- **PRD refs:** FR-012, US-02
- **Prerequisites:** S-03, S-07
- **Parallel with:** S-08
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Po zapisie wielu fiszek naraz kolejka może być bardzo długa; krok przeglądu przed zapisem jest dziś jedynym filtrem jakości. Zmiana dotyka przepływu zapisu, więc nie może zepsuć S-03.
- **Status:** done

## Backlog Handoff

| Roadmap ID | Change ID               | Suggested issue title                                       | Ready for `/10x-plan` | Notes                                  |
| ---------- | ----------------------- | ----------------------------------------------------------- | --------------------- | -------------------------------------- |
| S-01       | sign-in-to-own-account  | Logowanie do własnego konta                                 | no                    | done, wdrożone                         |
| S-02       | generate-card-proposals | Propozycje fiszek z wklejonego tekstu                       | no                    | done, wdrożone                         |
| S-03       | review-and-save-cards   | Przegląd i zapis wybranych fiszek                           | no                    | done, wdrożone                         |
| S-04       | my-flashcards-view      | Widok „Moje fiszki”                                         | no                    | done, wdrożone                         |
| S-05       | delete-flashcards       | Usuwanie fiszek                                             | no                    | done, zarchiwizowane                   |
| S-06       | verify-card-isolation   | Potwierdzenie izolacji fiszek między kontami na produkcji   | no                    | done, zarchiwizowane                   |
| S-07       | review-due-cards        | Sesja powtórki z fiszkami po terminie                       | no                    | done, zarchiwizowane, wdrożone         |
| S-08       | rate-and-reschedule-cards | Ocena fiszki i kolejny termin powtórki                    | no                    | done, zarchiwizowane, wdrożone         |
| S-09       | review-newly-saved-cards | Powtarzanie fiszki zaraz po zapisie                        | no                    | done, zarchiwizowane                   |

## Open Roadmap Questions

1. **Czy limit CPU obowiązujący na koncie Cloudflare wystarcza (pomiary 8–79 ms przy planie Free)?** — Owner: user. Block: nie blokuje żadnego wycinka; do sprawdzenia w panelu.
2. **Kryteria sukcesu Secondary dla powtórek** — nie podano w PRD v2. Owner: user. Block: nie blokuje żadnego wycinka.
3. **Wymagania niefunkcjonalne dla powtórek** — nie określono w PRD v2. Owner: user. Block: S-08 (nie blokuje planowania).

## Parked

- **Powiadomienia i przypomnienia o powtórkach** — Why parked: PRD v2 §Non-Goals.
- **Job deploy w CI** — Why parked: niska złożoność; wdrożenie ręczne działa, a deploy produkcyjny zatwierdza człowiek.
- **Obserwowalność poza `wrangler tail`** — Why parked: niska złożoność; mała skala (PRD: garstka użytkowników).
- **`emailRedirectTo` i trasa `/auth/callback`** — Why parked: akceptowalne w MVP (deploy-plan, Etap 2).
- **Ograniczenie `getUser()` do tras chronionych** — Why parked: optymalizacja, nie wymóg PRD.
- **Trzecia próba lub inny dostawca LLM przy 503 obu modeli** — Why parked: użytkownik ponawia ręcznie, a tekst nie ginie (guardrail PRD spełniony).

## Milestone History

- **M-01: Domknięcie MVP** (`mvp-close-out`) — closed 2026-12-30. Generowanie, zapis, lista, usuwanie i powtórki fiszek (S-01…S-09) ukończone.

## Done

- **S-09: użytkownik może powtarzać fiszkę od razu po jej zapisaniu.** — Archived 2026-11-29 → `context/archive/2026-11-29-review-newly-saved-cards/`. Lesson: —.

- **S-08: użytkownik może ocenić swoją znajomość fiszki w czterech stopniach i zobaczyć ją ponownie w terminie wynikającym z oceny.** — Archived 2026-11-29 → `context/archive/2026-11-29-rate-and-reschedule-cards/`. Lesson: —.

- **S-07: użytkownik może otworzyć sesję powtórki, zobaczyć swoje fiszki, których termin powtórki minął, i odsłonić odpowiedź.** — Archived 2026-11-29 → `context/archive/2026-11-29-review-due-cards/`. Lesson: —.

- **S-06: użytkownik może polegać na tym, że jego fiszki nie są widoczne ani dostępne dla żadnego innego konta** — Archived 2026-11-24 → `context/archive/2026-11-24-verify-card-isolation/`. Lesson: —.

- **S-05: użytkownik może skasować niechciane fiszki ze swojej listy** — Archived 2026-11-24 → `context/archive/2026-11-24-delete-flashcards/`. Lesson: —.
