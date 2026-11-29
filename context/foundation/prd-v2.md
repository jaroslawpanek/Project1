---
project: "FlashGen"
version: 2
status: draft
created: 2026-11-25
context_type: brownfield
product_type: web-app
target_scale:
  users: small
  qps: low
  data_volume: small
timeline_budget:
  delivery_weeks: 3
  hard_deadline: 2027-01-10
  after_hours_only: true
---

## Current System Overview

Opis przepisany z obecnego `context/foundation/prd.md` (bez ponownej analizy):

- **Cel systemu:** generator i menedżer fiszek — użytkownik wkleja tekst źródłowy, aplikacja proponuje fiszki (przód/tył), użytkownik wybiera i zapisuje.
- **Użytkownicy:** jeden nazwany użytkownik (twórca), mała skala, dane rozdzielone per konto.
- **Dziś działa:** logowanie, wklejanie tekstu, generowanie propozycji, przegląd i selekcja, zapis, widok "Moje fiszki", usuwanie fiszek.
- **Stack:** patrz `context/foundation/tech-stack.md`.

## Problem Statement & Motivation

Użytkownik ma już zapisane fiszki wygenerowane z własnych materiałów, ale aplikacja nie pozwala ich systematycznie powtarzać — kończy się na przeglądaniu listy. Brakuje kroku, który zamienia zapisane fiszki w naukę metodą spaced repetition. Zmiana dodaje sesję powtórek, w której użytkownik widzi wcześniej wygenerowane fiszki w terminach wyznaczanych algorytmem.

## User & Persona

**Osoba ucząca się (ja sam/sama)** — ten sam jeden użytkownik co dotąd. Doświadczenie, które się zmienia: po zapisaniu fiszek może od razu przejść do nauki, zamiast tylko je przeglądać.

## Success Criteria

### Primary
- Zalogowany użytkownik wchodzi w sesję powtórki, widzi swoje fiszki z terminem powtórki, który minął, odsłania odpowiedź, ocenia się w czterech stopniach i widzi tę fiszkę ponownie w terminie wynikającym z oceny.

### Secondary
# TODO: kryteria dodatkowe — see Open Questions

### Guardrails
- Wszystkie obecne funkcje (logowanie, generowanie, przegląd, zapis, "Moje fiszki", usuwanie) działają bez zmian.
- Fiszki jednego użytkownika nigdy nie są widoczne ani dostępne dla innego użytkownika, także w sesji powtórki.

## User Stories

### US-02: Użytkownik powtarza zapisane fiszki

- **Given** zalogowany użytkownik, który ma zapisane fiszki z terminem powtórki, który minął
- **When** wejdzie w sesję powtórki, odsłoni odpowiedź fiszki i oceni swoją znajomość w czterech stopniach
- **Then** fiszka wraca do powtórki w terminie wyznaczonym na podstawie oceny

#### Acceptance Criteria
- Sesja zawiera wyłącznie fiszki, których termin powtórki minął
- Fiszki innych użytkowników nigdy nie pojawiają się w sesji
- Dotychczasowe fiszki i ich przegląd w "Moje fiszki" działają bez zmian

## Scope of Change

### Powtórki
- [new] FR-009: Aktor może wejść w sesję powtórki i zobaczyć fiszki, których termin powtórki minął. Priority: must-have
  > Socrates: Counter-argument considered: "pusta kolejka nie daje żadnej wartości — użytkownik widzi pusty ekran i nie wie, kiedy wrócić". Resolution: nierozstrzygnięte — zapisane w Open Questions.
- [new] FR-010: Aktor może odsłonić odpowiedź fiszki i ocenić swoją znajomość w czterech stopniach. Priority: must-have
  > Socrates: Counter-argument considered: "no counter-argument; it stands as written". Resolution: kept.
- [new] FR-011: Aktor widzi daną fiszkę ponownie w terminie wyznaczonym na podstawie jego oceny. Priority: must-have
  > Socrates: Counter-argument considered: "pominięty dzień przesuwa cały harmonogram". Resolution: nierozstrzygnięte — zapisane w Open Questions.
- [new] FR-012: Aktor może powtarzać fiszkę od razu po jej zapisaniu. Priority: must-have
  > Socrates: Counter-argument considered: "no counter-argument; it stands as written". Resolution: kept.

### Zachowane (bez zmian)
- [preserved] FR-001..FR-008: obecne funkcje (logowanie, wklejanie tekstu, generowanie, przegląd i selekcja, edycja przed zapisem, zapis, widok "Moje fiszki", usuwanie). Priority: must-have / nice-to-have jak w obecnym PRD.

## Constraints & Compatibility

- Wszystkie obecne funkcje (FR-001..FR-008) muszą działać bez zmian.
- Separacja danych per użytkownik musi obejmować także sesję powtórek.
- Wcześniej zapisane fiszki muszą wejść do harmonogramu powtórek (sposób i pierwszy termin — patrz Open Questions).

## Business Logic Changes

Aplikacja wyznacza kolejny termin powtórki każdej fiszki metodą spaced repetition na podstawie oceny użytkownika, tak aby fiszki wracały wtedy, gdy użytkownik jest bliski ich zapomnienia.

Wejście: ocena znajomości fiszki w czterech stopniach, wystawiona przez użytkownika podczas powtórki. Wynik: termin następnej powtórki tej fiszki, własny dla każdej fiszki. Użytkownik spotyka regułę w sesji powtórki: po ocenie fiszka znika z bieżącej kolejki i wraca w wyznaczonym terminie. Wariant planowania wybrany przez użytkownika: prosty algorytm typu SM-2.

Zmiana dodaje nową regułę domenową; obecna reguła generowania fiszek pozostaje bez zmian.

## Access Control Changes

No access control changes — current model preserved. Logowanie, model płaski, każdy użytkownik widzi wyłącznie swoje fiszki.

## Non-Goals

- Brak powiadomień i przypomnień o powtórkach — zmiana nie obejmuje maili ani push.
- Bez zmian w generowaniu i obecnych widokach — generowanie, przegląd, zapis, "Moje fiszki" i usuwanie działają jak dotąd.
- Zapis z obecnego PRD wykluczający spaced repetition ("Brak własnego algorytmu spaced repetition") jest zastąpiony tą zmianą i nie obowiązuje w tej wersji PRD.

## Open Questions

1. **Kryteria sukcesu Secondary** — nie podano w notatkach; sekcja `### Secondary` ma TODO. Owner: user.
2. **Wymagania niefunkcjonalne dla powtórek** — nie omawiano w notatkach; PRD nie zawiera sekcji NFR dla tej zmiany. Owner: user.
3. **Potwierdzenie reguły biznesowej** — jednozdaniowa reguła została zredagowana z wypowiedzi użytkownika ("korzystamy z algorytmu Spaced Repetition", wariant typu SM-2); do potwierdzenia sformułowania. Owner: user.
4. **FR-009: co użytkownik widzi, gdy nie ma fiszek do powtórki** — kontrargument nierozstrzygnięty. Owner: user.
5. **FR-011: co dzieje się z harmonogramem po pominiętych dniach** — kontrargument nierozstrzygnięty. Owner: user.
6. **Jak i kiedy wcześniej zapisane fiszki wchodzą do harmonogramu powtórek** (w tym ich pierwszy termin) — nie rozstrzygnięto. Owner: user.
