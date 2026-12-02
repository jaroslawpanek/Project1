# Odświeżenie test-plan.md (2026-12-02) — Plan Brief

> Full plan: `context/changes/test-plan-refresh-2026-12-02/plan.md`
> Research: `context/changes/test-plan-refresh-2026-12-02/research.md`

## What & Why

Odświeżamy `context/foundation/test-plan.md`: poprawiamy dowody hot-spot, przestawiamy kolejność rolloutu tak, by bramka parytetu uprawnień migracji (Risk #2, `permission denied` na hostowanym Supabase) była przed regułą planowania powtórek (Risk #3), i aktualizujemy rejestr świeżości. Powód: Risk #2 ma realny incydent i zero ochrony, a Risk #3 ma już 16 wpiętych sprawdzeń.

## Starting Point

`test-plan.md` z 2026-11-30 ma 4 fazy (1 complete). Faza 4 łączy bramkę parytetu z wpięciem testów w CI; w CI nic nie sprawdza `GRANT` w migracjach. §2 podpisuje liczby dotknięć plików jako „commits/30d” (`src/components/` 17 zamiast 13, `auth` 6 zamiast 1), a Risk #2 cytuje interview Q2 zamiast Q1, Q3, Q4.

## Desired End State

Dokument ma poprawione liczby i źródła, 5 faz w kolejności: 1 complete → 2 bramka parytetu → 3 reguła planowania → 4 granice generowania → 5 wpięcie testów w CI. Wszystkie odwołania do numerów faz w §4/§5/§6 są spójne, a §8 pokazuje datę odświeżenia 2026-12-02.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| -------- | ------ | ---------------- | ------ |
| Jednostka liczb w §2 | Commity (13, 1) | Zgodność z „commits” w §1 i pomiarem 30 commitów | Plan (research: OQ 1) |
| Atrybucja Risk #2 | interview 2026-12-02 Q1, Q3, Q4 | Najnowsze potwierdzenie z `change.md`; transkrypt nie jest na dysku | Plan (research: OQ 2) |
| Forma bramki parytetu | Statyczna kontrola migracji | Nie wymaga sekretów ani dostępu do produkcji i łapie dokładnie błąd z historii repo | Plan (research: OQ 3) |
| Kolejność | Podział Fazy 4, bramka jako Faza 2 | Faza bramki nie ma żadnej ochrony; „wpięcie w CI” zostaje na końcu | Plan (research: OQ 4) |
| Luka rezydualna | Dryf uprawnień poza migracjami przyjęty, opisany w §5 | Zapytanie katalogowe wymaga sekretów i zatwierdzenia człowieka | Plan |

## Scope

**In scope:** §1 (liczba commitów), §2 (jednostki, źródło Risk #2), §3 (podział i przenumerowanie faz), §4/§5/§6 (odwołania do faz, zastrzeżenie w §5), §8 i nagłówek (daty), notatka o wyroczni scheduler.

**Out of scope:** Zmiany §7, ocen Impact/Likelihood, implementacja bramki i CI, zapytanie do hostowanego projektu, ponowna weryfikacja wersji Vitest, rozstrzygnięcie reguły „grant w tej samej migracji”.

## Architecture / Approach

Trzy fazy edycyjne na jednym pliku: dowody (§1/§2), struktura (§3 plus zależne §4/§5/§6), rejestr i przegląd spójności. Weryfikacja przez `grep` i ręczne przeczytanie dokumentu.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| ----- | ---------------- | -------- |
| 1. Dowody hot-spot i §2 | Poprawione liczby i źródło Risk #2 | Przypadkowa zmiana ocen w §2 |
| 2. Kolejność rolloutu i bramka parytetu | 5-fazowy §3 i spójne odwołania w §4/§5/§6 | Przeoczone odwołanie do starej numeracji |
| 3. Rejestr świeżości i spójność | Daty §8, notatka o wyroczni scheduler, przegląd całości | Data weryfikacji stacku bez ponownego sprawdzenia |

**Prerequisites:** research ukończony (`research.md`), decyzje użytkownika zebrane.
**Estimated effort:** ~1 sesja, 3 małe fazy edycyjne.

## Open Risks & Assumptions

- Transkrypt interview 2026-12-02 nie jest w repo; numeracja Q1, Q3, Q4 opiera się na briefie.
- Niepotwierdzone, czy wartości w `test:scheduler` pochodzą z niezależnego źródła SM-2 — sprawdzi je research nowej Fazy 3.
- Statyczna bramka nie wykryje dryfu uprawnień na hostowanym projekcie; rezydualna luka jest udokumentowana w §5.

## Success Criteria (Summary)

- `test-plan.md` ma poprawione liczby 30/13/1 i źródło Risk #2.
- §3 ma 5 faz z bramką parytetu jako Fazą 2, a żadne odwołanie w dokumencie nie wskazuje błędnej fazy.
- §8 pokazuje 2026-12-02 dla strategii i 2026-11-30 dla stacku.
