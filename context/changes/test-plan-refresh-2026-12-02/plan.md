# Odświeżenie test-plan.md (2026-12-02) Implementation Plan

## Overview

Odświeżamy `context/foundation/test-plan.md` (ostatnia aktualizacja 2026-11-30) na podstawie `research.md`: korygujemy dowody hot-spot w §1/§2, dzielimy Fazę 4 tak, by statyczna bramka parytetu uprawnień migracji (Risk #2) poszła przed regułą planowania (Risk #3), i aktualizujemy §3–§6 oraz rejestr świeżości §8. Zmiana dotyczy wyłącznie dokumentu; kodu, testów ani CI nie ruszamy.

## Current State Analysis

- §3 ma 4 fazy; Faza 1 jest `complete`, Fazy 2–4 `not started`. Faza 4 „Bramki jakości” łączy dwie rzeczy: bramkę parytetu (#2) i wpięcie testów faz 1–3 w CI.
- Risk #2 (High/High) nie ma żadnej ochrony: w `.github/workflows/ci.yml` nic nie czyta migracji pod kątem `GRANT`, a testy lokalne przypinają zachowanie lokalne (`tests/integration/rls-isolation.test.ts:169-170`). Faza 2 (Risk #3) ma bazę: 16 sprawdzeń w `scripts/test-scheduler.mjs`, wpiętych w CI.
- Wpięcie w CI jest już zrobione dla Fazy 1 (job `smoke`) i skryptu scheduler (job `ci`).
- §1 podaje 29 commitów/30d; research mierzy 30 w tym samym oknie i z tymi samymi flagami.
- §2 podpisuje liczby jako „commits/30d”, ale `src/components/` (17) i `src/components/auth/` (6) to liczby dotknięć plików; jako commity: 13 i 1. `scripts/` 16 commitów nie występuje w §2.
- §2 Risk #2 cytuje interview Q2; brief tej zmiany podaje Q1, Q3, Q4 z interview 2026-12-02.
- Repo ma jedną migrację z `create table` (`20261123120000_create_flashcards.sql:8`); `GRANT` jest w późniejszej migracji (`20261123180000_grant_flashcards_privileges.sql:9`).

## Desired End State

`test-plan.md` zawiera poprawione dowody hot-spot, nową kolejność faz (1 complete → 2 bramka parytetu → 3 reguła planowania → 4 granice generowania → 5 wpięcie testów w CI), spójne odwołania do numerów faz w §4/§5/§6 oraz zaktualizowany §8. Weryfikacja: w dokumencie nie ma przestarzałych odwołań „Phase 4”/„Faza 4” w znaczeniu starej bramki, a daty i liczby zgadzają się z `research.md`.

### Key Discoveries:

- Research potwierdza wspieranie reorderingu: Faza „bramka” ma zero ochrony, Faza „scheduler” ma 16 wpiętych sprawdzeń (`research.md`, sekcja Phase 2 baseline).
- Static check nie potrzebuje sekretów; catalog query na hostowanym projekcie wymaga tokenu i zatwierdzenia człowieka (`CLAUDE.md`, „Wdrożenie”).
- §6.6 Fazy 1 już nazywa rozbieżność lokalny/hostowany tematem bramki parytetu — odwołania do „§3 Phase 4” w §2, §5, §6.2, §6.5, §6.6 trzeba przenumerować.
- Wartości oczekiwane w `test:scheduler` to literały, ale ich niezależne źródło SM-2 nie jest potwierdzone (`research.md`, Open Question 5) — zadanie dla nowej Fazy 3.

## What We're NOT Doing

- Nie przepisujemy §1 poza liczbą commitów, nie zmieniamy ocen Impact/Likelihood ani kolejności ryzyk w §2 (poza korektą jednostek i źródła Risk #2).
- Nie zmieniamy §7 (negative space) — interview 2026-12-02 potwierdziło brak zmian.
- Nie implementujemy bramki, nie piszemy skryptu ani zmian w `ci.yml` — to osobna zmiana otwierana przez orkiestrator dla nowej Fazy 2.
- Nie dodajemy zapytania katalogowego do hostowanego projektu (`supabase db query --linked`): wymaga sekretów i zatwierdzenia człowieka. Rezydualna luka (dryf uprawnień poza migracjami) jest świadomie przyjęta i opisana w §5.
- Nie rozstrzygamy, czy grant w osobnej migracji ma być dozwolony — decyzja zapada w researchu nowej Fazy 2; plan tylko wymaga, by bramka dopuszczała grant w późniejszej migracji (stan repo).
- Nie weryfikujemy wersji Vitest w rejestrze — wpis z 2026-11-30 (2 dni) jest świeży; „checked” zostaje 2026-11-30.

## Implementation Approach

Trzy fazy edycyjne na jednym pliku, od najmniejszego blast radius do przeglądu spójności: najpierw dowody (§1/§2), potem struktura (§3 i zależne §4/§5/§6), na końcu rejestr i przegląd całości. Wszystkie decyzje użytkownika są ustalone (jednostka: commity; atrybucja: Q1, Q3, Q4; forma bramki: statyczna; kolejność: podział Fazy 4, bramka pierwsza).

## Faza 1: Dowody hot-spot i §2

### Overview

Korygujemy liczby i źródła w §1/§2 zgodnie z `research.md` i decyzjami użytkownika.

### Changes Required:

#### 1. §1 — zakres hot-spot

**File**: `context/foundation/test-plan.md`

**Intent**: Zaktualizować liczbę commitów w zdaniu o zakresie hot-spot, by odpowiadała ponownemu pomiarowi.

**Contract**: Zdanie „Hot-spot scope used for likelihood weighting…” — `29 commits` → `30 commits`; zachować okno 30 dni, listę katalogów i wyłączenia.

#### 2. §2 — kolumna Source (wiersze 2, 5, 7)

**File**: `context/foundation/test-plan.md`

**Intent**: Wszędzie, gdzie §2 podpisuje liczby jako „commits/30d”, użyć prawdziwych liczb commitów, i uaktualnić atrybucję interview dla Risk #2.

**Contract**: Wiersz 5: `src/components/` (17) → (13). Wiersz 7: `src/components/auth/` (6 commits/30d) → (1 commit/30d). Wiersz 2: `interview Q2` → `interview 2026-12-02 Q1, Q3, Q4`, zachowując `lessons.md` i hot-spot `supabase/migrations/` (5 commits/30d). Wiersze 1, 3, 4 (`supabase/migrations/` 5, `src/lib/services/` 6, `src/pages/api/flashcards/` 6) bez zmian — zgodne w obu metodach liczenia. Nie zmieniać Impact/Likelihood.

### Success Criteria:

#### Automated Verification:

- Liczba w §1 jest poprawna: `grep -c "30 commits" context/foundation/test-plan.md` zwraca ≥ 1, a `grep -c "29 commits" context/foundation/test-plan.md` zwraca 0
- Stare jednostki zniknęły z §2: `grep -nE "src/components/auth/\` \(6|src/components/\` \(17|\(17\)" context/foundation/test-plan.md` nie zwraca nic
- Atrybucja Risk #2: `grep -n "Q1, Q3, Q4" context/foundation/test-plan.md` zwraca wiersz 2 tabeli §2

#### Manual Verification:

- Przeczytać §2 w całości: Impact/Likelihood i kolejność ryzyk niezmienione, brak innych edycji niż wymienione

---

## Faza 2: Kolejność rolloutu i bramka parytetu

### Overview

Dzielimy starą Fazę 4 na „Bramka parytetu migracji” (nowa Faza 2) i „Wpięcie testów w CI” (nowa Faza 5), przenumerowujemy Fazy 2–3 na 3–4 i aktualizujemy wszystkie zależne odwołania.

### Changes Required:

#### 1. §3 — tabela Phased Rollout

**File**: `context/foundation/test-plan.md`

**Intent**: Wstawić statyczną bramkę parytetu jako Fazę 2, przesunąć regułę planowania i granice generowania, a „wpięcie w CI” zostawić jako ostatnią fazę.

**Contract**: Wiersze po zmianie (kolumny: #, nazwa, cel, ryzyka, typy testów, status, folder):
- 1 — bez zmian (`complete`).
- 2 „Bramka parytetu migracji” — cel: wymusić w CI, że każda tabela tworzona w `supabase/migrations/` ma `GRANT` dla ról aplikacji (grant w tej lub późniejszej migracji dozwolony); ryzyka #2; typ: gate (statyczna kontrola migracji, bez sekretów); `not started`; `—`.
- 3 „Reguła planowania powtórek” — treść dawnej Fazy 2 (#3, unit / property).
- 4 „Granice generowania” — treść dawnej Fazy 3 (#5, #6).
- 5 „Wpięcie testów w CI” — cel: podłączyć testy z faz 3–4 do CI (fazy 1 i scheduler są już wpięte); ryzyka: cross-cutting; typ: gates; `not started`.
Zdanie pod tabelą o warstwie AI-native bez zmian.

#### 2. §4, §5, §6 — odwołania do numerów faz

**File**: `context/foundation/test-plan.md`

**Intent**: Zachować spójność odwołań po przenumerowaniu oraz zapisać przyjętą formę bramki i jej rezydualną lukę.

**Contract**:
- §4 (wiersz unit + integration, wiersz Provider/platform): „Phase 2” (testy czystej logiki) → „Phase 3”; „Phase 4” (bramka parytetu) → „Phase 2”; wiersz „API mocking … see Phase 3” → „see Phase 4”.
- §5: wiersz „scheduler script” — „§3 Phase 2” → „§3 Phase 3”; wiersz „unit + integration” — „§3 Phase 2” → „§3 Phase 3”; wiersz „migration privilege parity”: Required = `required after §3 Phase 2`, a Catches rozszerzyć o zastrzeżenie: kontrola statyczna nie widzi dryfu uprawnień wprowadzonego poza migracjami; zapytanie katalogowe na hostowanym projekcie (`supabase db query --linked`) pozostaje ręcznym krokiem przed wdrożeniem, zatwierdzanym przez człowieka.
- §6.1: „§3 Phase 2” → „§3 Phase 3”. §6.4: „TBD — see §3 Phase 3” → „§3 Phase 4”. §6.5: „§3 Phase 4” → „§3 Phase 2”.
- §6.2 (akapit o guardzie) i §6.6 (Faza 1: „Parytet … to zakres §3 Phase 4”, „rozbieżność to temat ryzyka #2 / §3 Phase 4”): „§3 Phase 4” → „§3 Phase 2”. Pozostałe odwołania w §6.6 do Fazy 1 bez zmian.
- Nagłówek §7 „Phase 2 interview, Q5” odnosi się do historycznej rozmowy, nie do numeru fazy rolloutu — nie zmieniać.

### Success Criteria:

#### Automated Verification:

- Tabela §3 ma 5 wierszy faz: `grep -cE "^\| [1-5] \|" context/foundation/test-plan.md` zwraca 5
- Nie zostały nieaktualne odwołania do bramki jako Fazy 4: `grep -nE "§3 Phase 4|see Phase 4" context/foundation/test-plan.md` zwraca wyłącznie odwołania do granic generowania (§4 API mocking, §6.4)
- Bramka wskazuje Fazę 2: `grep -n "§3 Phase 2" context/foundation/test-plan.md` zwraca wiersz bramki w §5, §6.5, §6.6 i §4 Provider/platform
- Nowa nazwa fazy: `grep -n "Bramka parytetu migracji" context/foundation/test-plan.md` zwraca wiersz §3

#### Manual Verification:

- Przeczytać §3, §4, §5 razem: każde odwołanie do numeru fazy wskazuje właściwą fazę, a dawny zakres „wpięcia w CI” nie dubluje tego, co działa już w jobach `ci` i `smoke`
- Zastrzeżenie o rezydualnej luce w §5 jest jednoznaczne i nie obiecuje weryfikacji hostowanej

---

## Faza 3: Rejestr świeżości i spójność

### Overview

Aktualizujemy daty i notatkę o niezweryfikowanej wyroczni scheduler, po czym robimy końcowy przegląd spójności dokumentu.

### Changes Required:

#### 1. Nagłówek i §8

**File**: `context/foundation/test-plan.md`

**Intent**: Odnotować datę odświeżenia strategii i zachować prawdziwą datę weryfikacji stacku.

**Contract**: „Last updated” → 2026-12-02. §8: „Strategy (§1–§5) last reviewed” → 2026-12-02; „Stack versions last verified” zostaje 2026-11-30 (Vitest nie był ponownie sprawdzany w rejestrze); „AI-native … last verified” bez zmian. Wzmianka w `§3`/§2 nie jest potrzebna; zasady odświeżania (lista warunków) bez zmian.

#### 2. Notatka o wyroczni scheduler

**File**: `context/foundation/test-plan.md`

**Intent**: Zapisać, że niezależne źródło wartości oczekiwanych w `test:scheduler` nie jest potwierdzone, by nowa Faza 3 zaczęła od jego ustalenia.

**Contract**: Jedno zdanie w Risk Response Guidance, wiersz #3, kolumna „Context `/10x-research` must ground” (dopisek: „czy literały w `scripts/test-scheduler.mjs` pochodzą z niezależnego źródła SM-2 — niepotwierdzone w odświeżeniu 2026-12-02; pominięte dni nie mają przypadku”). Bez zmian Impact/Likelihood.

#### 3. Przegląd spójności

**File**: `context/foundation/test-plan.md`

**Intent**: Jednorazowo przeczytać cały dokument i sprawdzić zgodność liczb, dat i numerów faz z `research.md`.

**Contract**: Brak nowych edycji poza poprawkami znalezionych niespójności; §7 nietknięty.

### Success Criteria:

#### Automated Verification:

- Data nagłówka: `grep -n "Last updated: 2026-12-02" context/foundation/test-plan.md` zwraca 1 linię
- Rejestr: `grep -n "Strategy (§1–§5) last reviewed: 2026-12-02" context/foundation/test-plan.md` zwraca 1 linię; `grep -n "Stack versions last verified: 2026-11-30" context/foundation/test-plan.md` zwraca 1 linię
- Zmieniony jest wyłącznie `test-plan.md` oraz folder zmiany: `git status --short context/foundation` pokazuje tylko `test-plan.md`

#### Manual Verification:

- Pełne przeczytanie `test-plan.md`: brak sprzeczności między §2, §3, §5 i §6.6; §7 niezmieniony
- Zgodność z `research.md`: liczby 30 / 13 / 1 / 16, atrybucja Q1, Q3, Q4 i forma bramki (statyczna) pokrywają się z ustaleniami

---

## Testing Strategy

### Unit Tests:

- Nie dotyczy (zmiana dokumentacji).

### Integration Tests:

- Nie dotyczy.

### Manual Testing Steps:

1. Po Fazie 2 przejrzeć tabelę §3 i szukać „Phase N” w całym pliku (`grep -n "Phase [0-9]"`), sprawdzając każde trafienie względem nowej numeracji.
2. Po Fazie 3 przeczytać plik od góry do dołu pod kątem spójności z `research.md`.

## Performance Considerations

Brak.

## Migration Notes

Orkiestrator `/10x-test-plan` odczytuje statusy faz z §3; nowa Faza 2 ma status `not started` i pusty folder, więc kolejne uruchomienie otworzy dla niej nową zmianę. Istniejący folder Fazy 1 (`context/changes/testing-isolation-and-authorization/`, zarchiwizowany) pozostaje wskazany w wierszu 1.

## References

- Related research: `context/changes/test-plan-refresh-2026-12-02/research.md`
- Dokument edytowany: `context/foundation/test-plan.md` (§1, §2, §3, §4, §5, §6, §8)
- Reguła Data API grant: `context/foundation/lessons.md`
- Istniejąca baza fazy scheduler: `scripts/test-scheduler.mjs:19-55`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Dowody hot-spot i §2

#### Automated

- [x] 1.1 Liczba w §1 jest poprawna: `grep -c "30 commits" context/foundation/test-plan.md` zwraca ≥ 1, a `grep -c "29 commits" context/foundation/test-plan.md` zwraca 0 — d6901a2
- [x] 1.2 Stare jednostki zniknęły z §2: `grep -nE "src/components/auth/\` \(6|src/components/\` \(17|\(17\)" context/foundation/test-plan.md` nie zwraca nic — d6901a2
- [x] 1.3 Atrybucja Risk #2: `grep -n "Q1, Q3, Q4" context/foundation/test-plan.md` zwraca wiersz 2 tabeli §2 — d6901a2

#### Manual

- [x] 1.4 Przeczytać §2 w całości: Impact/Likelihood i kolejność ryzyk niezmienione, brak innych edycji niż wymienione — d6901a2

### Phase 2: Kolejność rolloutu i bramka parytetu

#### Automated

- [x] 2.1 Tabela §3 ma 5 wierszy faz: `grep -cE "^\| [1-5] \|" context/foundation/test-plan.md` zwraca 5 — 0394734
- [x] 2.2 Nie zostały nieaktualne odwołania do bramki jako Fazy 4: `grep -nE "§3 Phase 4|see Phase 4" context/foundation/test-plan.md` zwraca wyłącznie odwołania do granic generowania (§4 API mocking, §6.4) — 0394734
- [x] 2.3 Bramka wskazuje Fazę 2: `grep -n "§3 Phase 2" context/foundation/test-plan.md` zwraca wiersz bramki w §5, §6.5, §6.6 i §4 Provider/platform — 0394734
- [x] 2.4 Nowa nazwa fazy: `grep -n "Bramka parytetu migracji" context/foundation/test-plan.md` zwraca wiersz §3 — 0394734

#### Manual

- [x] 2.5 Przeczytać §3, §4, §5 razem: każde odwołanie do numeru fazy wskazuje właściwą fazę, a dawny zakres „wpięcia w CI” nie dubluje tego, co działa już w jobach `ci` i `smoke` — 0394734
- [x] 2.6 Zastrzeżenie o rezydualnej luce w §5 jest jednoznaczne i nie obiecuje weryfikacji hostowanej — 0394734

### Phase 3: Rejestr świeżości i spójność

#### Automated

- [x] 3.1 Data nagłówka: `grep -n "Last updated: 2026-12-02" context/foundation/test-plan.md` zwraca 1 linię — 186240a
- [x] 3.2 Rejestr: `grep -n "Strategy (§1–§5) last reviewed: 2026-12-02" context/foundation/test-plan.md` zwraca 1 linię; `grep -n "Stack versions last verified: 2026-11-30" context/foundation/test-plan.md` zwraca 1 linię — 186240a
- [x] 3.3 Zmieniony jest wyłącznie `test-plan.md` oraz folder zmiany: `git status --short context/foundation` pokazuje tylko `test-plan.md` — 186240a

#### Manual

- [x] 3.4 Pełne przeczytanie `test-plan.md`: brak sprzeczności między §2, §3, §5 i §6.6; §7 niezmieniony — 186240a
- [x] 3.5 Zgodność z `research.md`: liczby 30 / 13 / 1 / 16, atrybucja Q1, Q3, Q4 i forma bramki (statyczna) pokrywają się z ustaleniami — 186240a
