# Ocena fiszki i kolejny termin powtórki — Plan Brief

> Full plan: `context/changes/rate-and-reschedule-cards/plan.md`
> Research: `context/changes/rate-and-reschedule-cards/research.md`

## What & Why

Po odsłonięciu odpowiedzi użytkownik ocenia fiszkę w czterech stopniach (Nie pamiętam / Trudne / Dobre / Łatwe), a aplikacja wyznacza jej kolejny termin prostym SM-2 i usuwa ją z bieżącej kolejki. To rdzeń reguły biznesowej powtórek (FR-010, FR-011, US-02): dopiero ten wycinek pokazuje, czy powtórki mają sens.

## Starting Point

Po S-07 fiszka ma tylko `due_at` (migracja zastosowana i zwalidowana na produkcji), a sesja powtórki działa w pamięci i kończy się tekstem „ocenianie w kolejnym etapie”. Nic w `src/` nie aktualizuje fiszek, nie ma kolumn stanu algorytmu ani trasy zapisu oceny. `due_at` jest zapisywalny przez klienta dla własnych fiszek.

## Desired End State

Użytkownik odsłania odpowiedź, wybiera jeden z czterech stopni i widzi następną fiszkę; oceniona fiszka wraca do kolejki dopiero w wyznaczonym terminie, a pusta kolejka pokazuje najbliższą powtórkę. Stan SM-2 jest zapisany per fiszka, a reguła ma testy z dokładnymi wartościami.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Algorytm | Własny SM-2 w `src/lib/services/`; Again=1, Hard=3, Good=4, Easy=5 | Zgodny z decyzją „prosty SM-2” z PRD v2, bez zależności i bez wymogu Node ≥24. | Plan (opcje z Research) |
| Zapis harmonogramu | Zapisywalny przez klienta + CHECK-i na nowych kolumnach | Brak nowego sekretu i algorytmu w SQL; RLS ogranicza skutki do własnych fiszek. | Plan (F3 z impl-review S-07) |
| Termin | Chwila oceny + N dni; spóźnienie nie zmienia interwału | Klasyczny SM-2, pominięty dzień przesuwa tylko jedną fiszkę. | Plan (PRD v2 OQ 5) |
| „Nie pamiętam” | Zeruje powtórzenia, interwał 1 dzień, fiszka opuszcza sesję | Zgodne z PRD v2:85 i resetem SM-2. | Plan |
| Testy | `scripts/test-scheduler.mjs` + kroki smoke + sprawdzenia RLS | Bez nowej zależności; Node 26 importuje czysty `.ts`. | Plan |
| Trasa | `POST /api/flashcards/rate`, kontrola Origin i Content-Type, zapis warunkowy po `due_at` | Domyślne `checkOrigin` Astro nie obejmuje JSON; zapis warunkowy blokuje podwójną ocenę. | Research + Plan |
| Migracja produkcyjna `due_at` CHECK | Już zastosowana | Sprawdzone tylko do odczytu 2026-11-29. | Research |

## Scope

**In scope:** migracja `interval_days / ease_factor / repetitions` z CHECK-ami; funkcja `scheduleReview`; trasa oceny; cztery przyciski w sesji; testy (skrypt, smoke, RLS); lista kontrolna wydania.

**Out of scope:** `ts-fsrs` i `supermemo`; zapis tylko po stronie serwera; spóźnienie w interwale i wyrównanie do dnia; powtórka „Nie pamiętam” w tej samej sesji; zmiany w „Moje fiszki”, generowaniu, zapisie, usuwaniu; S-09; vitest i `test-rls` w CI; `db push` i wdrożenie przez agenta.

## Architecture / Approach

Czysta funkcja `scheduleReview(stan, ocena, teraz)` bez importów runtime liczy łatwość na liczbach całkowitych (setne), co omija dryf zmiennoprzecinkowy. Trasa czyta wiersz przez klienta użytkownika (RLS), sprawdza, że fiszka jest po terminie, liczy nowy stan i zapisuje warunkowo; hook `useReviewSession` wywołuje ją i przechodzi dalej po sukcesie (404 i 409 też przesuwają dalej).

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Reguła i model danych | Migracja, typy, `scheduleReview`, test-scheduler, CI, nowe checki RLS | Błąd zaokrąglenia lub kolejności łatwość/interwał w regule |
| 2. Trasa API oceny | `POST /api/flashcards/rate` + kroki smoke | Dopasowanie `due_at` w warunkowym zapisie (mikrosekundy) |
| 3. Ocena w sesji | Hook `rate`, cztery przyciski, komunikat końca sesji | Fokus i komunikaty dla czytników ekranu |
| 4. Wydanie (człowiek) | `db push` → deploy → odczytowy smoke → ocena na produkcji | Kolejność migracja → Worker, uprawnienia na hostowanej bazie |

**Prerequisites:** lokalny Supabase uruchomiony (Docker); S-07 wdrożone (jest).
**Estimated effort:** ~3–4 sesje (fazy 1–3 w kodzie, faza 4 po stronie człowieka).

## Open Risks & Assumptions

- Użytkownik może przez Data API przestawić terminy własnych fiszek (zaakceptowane); górne granice 36500 dni i łatwość 10 to zabezpieczenia, nie część SM-2.
- Kolejność „łatwość przed interwałem” i mapowanie czterech przycisków to konwencje tego planu, nie zapis kanonicznego SM-2.
- Wymagania niefunkcjonalne dla powtórek nie są określone w PRD v2; przyjęto zwykły czas odpowiedzi trasy API.
- Brak wpływu na S-09, o ile nie zmienia ono kolumn z tej migracji.

## Success Criteria (Summary)

- Fiszka oceniona w sesji znika z kolejki i wraca w terminie wynikającym z oceny (`due_at` = czas oceny + interwał SM-2).
- Test reguły, sprawdzenia RLS i smoke przechodzą lokalnie; dane innych kont pozostają niewidoczne i niezmienialne.
- Na produkcji migracja i Worker działają w tej kolejności, a jedna prawdziwa fiszka ma przesunięty termin.
