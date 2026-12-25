---
project: "FlashGen"
context_type: brownfield
created: 2026-11-25
updated: 2026-11-25
product_type: web-app
target_scale:
  users: small
  qps: low
  data_volume: small
timeline_budget:
  delivery_weeks: 3
  hard_deadline: 2027-01-10
  after_hours_only: true
checkpoint:
  current_phase: 8
  phases_completed: [1, 2, 3, 4, 5, 6, 7]
  gray_areas_resolved:
    - topic: "rodzaj zmiany"
      decision: "nowa funkcja — sesja powtórek (spaced repetition) dla wcześniej wygenerowanych i zapisanych fiszek"
    - topic: "wariant algorytmu"
      decision: "prosty algorytm typu SM-2, własny interwał dla każdej fiszki"
    - topic: "skala oceny"
      decision: "cztery stopnie od 'nie pamiętam' do 'łatwe'"
    - topic: "zakres sesji"
      decision: "tylko fiszki, których termin powtórki już minął; bez dziennego limitu"
    - topic: "budżet czasowy"
      decision: "3 tygodnie pracy po godzinach"
    - topic: "kontrola dostępu"
      decision: "bez zmian — obecny model zachowany"
    - topic: "zachowane zachowanie"
      decision: "wszystkie obecne funkcje mają pozostać bez zmian"
    - topic: "runda Sokratesa dla FR-009..FR-012"
      decision: "FR-010 i FR-012 bez zmian; FR-009 (pusta kolejka) i FR-011 (przesunięcie harmonogramu po pominiętym dniu) zapisane jako nierozstrzygnięte w Open Questions"
  frs_drafted: 12
  quality_check_status: warned
---

## Seed idea

Rozszerzenie obecnej aplikacji o powtórki oparte o wcześniej wygenerowane fiszki, z użyciem algorytmu spaced repetition. Wszystkie obecne funkcje mają pozostać bez zmian.

## Current System

Opis przepisany z obecnego `context/foundation/prd.md` (bez ponownej analizy):

- **Cel systemu:** generator i menedżer fiszek — użytkownik wkleja tekst źródłowy, aplikacja proponuje fiszki (przód/tył), użytkownik wybiera i zapisuje.
- **Użytkownicy:** jeden nazwany użytkownik (twórca), mała skala, dane rozdzielone per konto.
- **Dziś działa:** logowanie, wklejanie tekstu, generowanie propozycji, przegląd i selekcja, zapis, widok "Moje fiszki", usuwanie fiszek.
- **Stack:** patrz `context/foundation/tech-stack.md`.

## Vision & Problem Statement

Użytkownik ma już zapisane fiszki wygenerowane z własnych materiałów, ale aplikacja nie pozwala ich systematycznie powtarzać — kończy się na przeglądaniu listy. Brakuje kroku, który zamienia zapisane fiszki w naukę metodą spaced repetition. Zmiana dodaje sesję powtórek, w której użytkownik widzi wcześniej wygenerowane fiszki w terminach wyznaczanych algorytmem.

## User & Persona

**Osoba ucząca się (ja sam/sama)** — ten sam jeden użytkownik co dotąd. Doświadczenie, które się zmienia: po zapisaniu fiszek może od razu przejść do nauki, zamiast tylko je przeglądać.

## Access Control

No changes planned — current model preserved. Logowanie, model płaski, każdy użytkownik widzi wyłącznie swoje fiszki.

## Success Criteria

### Primary
- Zalogowany użytkownik wchodzi w sesję powtórki, widzi swoje fiszki z terminem powtórki, który minął, odsłania odpowiedź, ocenia się w czterech stopniach i widzi tę fiszkę ponownie w terminie wynikającym z oceny.

### Secondary
- # TODO: kryteria dodatkowe — brak danych od użytkownika (patrz Open Questions)

### Guardrails
- Wszystkie obecne funkcje (logowanie, generowanie, przegląd, zapis, "Moje fiszki", usuwanie) działają bez zmian.
- Fiszki jednego użytkownika nigdy nie są widoczne ani dostępne dla innego użytkownika, także w sesji powtórki.

## Timeline acknowledgment

delivery_weeks = 3 (≤ 3), potwierdzenie kosztu stałego wysiłku nie jest wymagane.

## Functional Requirements

### Powtórki
- FR-009: Aktor może wejść w sesję powtórki i zobaczyć fiszki, których termin powtórki minął. Priority: must-have. Change: new
  > Socrates: Counter-argument considered: "pusta kolejka nie daje żadnej wartości — użytkownik widzi pusty ekran i nie wie, kiedy wrócić". Resolution: nierozstrzygnięte — zapisane w Open Questions.
- FR-010: Aktor może odsłonić odpowiedź fiszki i ocenić swoją znajomość w czterech stopniach. Priority: must-have. Change: new
  > Socrates: Counter-argument considered: "no counter-argument; it stands as written". Resolution: kept.
- FR-011: Aktor widzi daną fiszkę ponownie w terminie wyznaczonym na podstawie jego oceny. Priority: must-have. Change: new
  > Socrates: Counter-argument considered: "pominięty dzień przesuwa cały harmonogram". Resolution: nierozstrzygnięte — zapisane w Open Questions.
- FR-012: Aktor może powtarzać fiszkę od razu po jej zapisaniu. Priority: must-have. Change: new
  > Socrates: Counter-argument considered: "no counter-argument; it stands as written". Resolution: kept.

### Zachowane (bez zmian)
- FR-001..FR-008: obecne funkcje (logowanie, wklejanie tekstu, generowanie, przegląd i selekcja, edycja przed zapisem, zapis, widok "Moje fiszki", usuwanie). Priority: must-have / nice-to-have jak w obecnym PRD. Change: preserved

## User Stories

### US-02: Użytkownik powtarza zapisane fiszki

- **Given** zalogowany użytkownik, który ma zapisane fiszki z terminem powtórki, który minął
- **When** wejdzie w sesję powtórki, odsłoni odpowiedź fiszki i oceni swoją znajomość w czterech stopniach
- **Then** fiszka wraca do powtórki w terminie wyznaczonym na podstawie oceny

#### Acceptance Criteria
- Sesja zawiera wyłącznie fiszki, których termin powtórki minął
- Fiszki innych użytkowników nigdy nie pojawiają się w sesji
- Dotychczasowe fiszki i ich przegląd w "Moje fiszki" działają bez zmian

## Business Logic

Aplikacja wyznacza kolejny termin powtórki każdej fiszki metodą spaced repetition na podstawie oceny użytkownika, tak aby fiszki wracały wtedy, gdy użytkownik jest bliski ich zapomnienia.

Wejście: ocena znajomości fiszki w czterech stopniach, wystawiona przez użytkownika podczas powtórki. Wynik: termin następnej powtórki tej fiszki, własny dla każdej fiszki. Użytkownik spotyka regułę w sesji powtórki: po ocenie fiszka znika z bieżącej kolejki i wraca w wyznaczonym terminie.

Uwaga: jednozdaniowa reguła została zredagowana na podstawie wypowiedzi użytkownika ("korzystamy z algorytmu Spaced Repetition", wariant typu SM-2) — do potwierdzenia przez użytkownika.

## Constraints & Preserved Behavior

- Wszystkie obecne funkcje (FR-001..FR-008) muszą działać bez zmian.
- Separacja danych per użytkownik musi obejmować także sesję powtórek.
- Wcześniej zapisane fiszki muszą wejść do harmonogramu powtórek (sposób i pierwszy termin — Open Questions).

## Non-Functional Requirements

# TODO: wymagania niefunkcjonalne dla powtórek — nie omawiano (patrz Open Questions)

## Non-Goals

- Brak powiadomień i przypomnień o powtórkach — zmiana nie obejmuje maili ani push.
- Bez zmian w generowaniu i obecnych widokach — generowanie, przegląd, zapis, "Moje fiszki" i usuwanie działają jak dotąd.
- Usunięcie zapisu z obecnego PRD, który wyklucza spaced repetition ("Brak własnego algorytmu spaced repetition"), jest częścią tej zmiany, bo ją zastępuje.

## Forward: tech-stack

Informacyjne notatki dla dalszych kroków (nie część schematu PRD):
- Wariant algorytmu typu SM-2 wymaga zapamiętania per fiszka m.in. terminu następnej powtórki i parametrów interwału — decyzja modelu danych należy do planowania.

## Quality cross-check

Braki do przekazania dalej:
- Success Criteria (Secondary): nie podano — PRD będzie miał TODO.
- Non-Functional Requirements: nie omawiano — PRD będzie miał TODO.
- Business Logic: reguła zredagowana z wypowiedzi użytkownika, nie potwierdzona słowo w słowo.
- FR-009 (pusta kolejka) i FR-011 (przesunięcie harmonogramu po pominiętym dniu): kontrargumenty bez rozstrzygnięcia.
- Migracja: jak i kiedy istniejące fiszki wchodzą do harmonogramu — nie rozstrzygnięto.
