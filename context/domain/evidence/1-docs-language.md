# Evidence: language in the documents

Tagi: **[evidence]** = cytat ze źródła, linia sprawdzona w tej sesji; **[inference]** = wniosek z kilku źródeł; **[unknown]** = brak odpowiedzi w przeszukanym zakresie. Kod nie był otwierany (src/, supabase/, tests/, scripts/ pominięte; nazwy plików kodu pojawiają się tylko jako cytaty z dokumentów).

## Przeczytane dokumenty

**Requirements (w całości):**
- `context/foundation/prd.md` (v1, 2026-09-22) — całość.
- `context/foundation/prd-v2.md` (v2, 2026-11-25) — całość.

**Narrative, przeczytane w całości lub w dużej części (13 plików):**
- `context/foundation/shape-notes.md` (całość), `context/foundation/roadmap.md` (całość), `context/foundation/lessons.md` (całość).
- Plan-briefy: `2026-11-29-rate-and-reschedule-cards`, `2026-11-29-review-due-cards`, `2026-11-29-review-newly-saved-cards`, `2026-11-24-delete-flashcards`, `2026-11-24-review-delete-flashcards`, `2026-11-24-verify-card-isolation`, `2026-11-30-testing-isolation-and-authorization` (wszystkie w `context/archive/<folder>/plan-brief.md`, całość).
- `plan.md` z `2026-11-29-rate-and-reschedule-cards` (linie 1-101, plus grep reszty) i `2026-11-29-review-due-cards` (linie 1-60).

**Engineering (tylko reguły):** `context/foundation/test-plan.md` (linie 50-61 + grep), `README.md` (grep po słowach domenowych: linie 117, 187, 199).

**Tylko tytuły / niezgłębione (narrative):** 12 folderów `context/archive/*` — z nich nieczytane poza grepem: `2026-11-30-dashboard-ui-tokens`, `2026-12-02-test-plan-refresh-2026-12-02`, `2026-12-05-error-reporting-helper`, `2026-12-05-auth-observability`, `2026-12-05-reduce-worker-cpu` (tematy techniczne/UI, bez nowych rzeczowników biznesowych wg tytułów); wszystkie `research.md`, `reviews/*`, `follow-ups/*` (tylko trafienia grepa); `context/foundation/archive/shape-notes-2026-09-22-1543.md` i `...2026-11-25-1833.md`; `context/audits/observability/*.md` (3); `tech-stack.md`, `infrastructure.md`, `health-check.md`, `context/deployment/deploy-plan.md`. `AGENTS.md` pusty (wg 0-documents.md). `CLAUDE.md` — reguły narzędziowe, nie cytowane tu liniami (numery linii nie były weryfikowane).

Próbka: 13 narrative przeczytanych z ~30 plików narrative + 3 audyty; reszta tytułami/grepem.

## Terms

| Termin (jak zapisany) | Warianty | Rodzaj | Definicja / użycie (cytat) | Źródło |
| --- | --- | --- | --- | --- |
| fiszka | fiszki; `flashcard`, `card` (w nazwach zmian); "karta" tylko w nazwach zmian | entity | "Propozycje fiszek pojawiają się jako pary przód (pytanie) / tył (odpowiedź)"; "Zapisane fiszki są przypisane wyłącznie do konta użytkownika, który je utworzył" | prd.md:49, prd.md:51 |
| przód / tył | pytanie / odpowiedź; `front`/`back` | value | "pary przód (pytanie) / tył (odpowiedź)"; FR-005 mówi "pytania lub odpowiedzi" | prd.md:49, prd.md:68 |
| propozycja (fiszki) | propozycje, "pozycje", "wygenerowane propozycje" | entity (przed zapisem) | "otrzymać propozycje par pytanie-odpowiedź"; "lista propozycji fiszek jako pary pytanie/odpowiedź, gotowa do przeglądu" | prd.md:62, prd.md:86 |
| tekst źródłowy | "surowy tekst", "materiał źródłowy" | value | "dowolny tekst źródłowy wklejony przez użytkownika (notatki, fragment podręcznika, artykuł)" | prd.md:86, prd.md:20 |
| generowanie | "Generuj fiszki" (etykieta przycisku) | operation | "Aplikacja analizuje wprowadzony tekst i samodzielnie decyduje, które zawarte w nim informacje stanowią kluczowe pojęcia, automatycznie przekształcając je w optymalne pary pytań i odpowiedzi." | prd.md:84, prd.md:31 |
| przegląd i selekcja | "przejrzeć", "zaznaczyć/odznaczyć", "odznacza nietrafione" | operation | "przejrzeć wygenerowaną listę propozycji i zaznaczyć/odznaczyć wybrane pozycje przed zapisem" | prd.md:64, prd.md:31 |
| zapis | "Zapisz do bazy", "zatwierdzić i zapisać" | operation | "zatwierdzić i zapisać wyselekcjonowane fiszki do trwałego magazynu danych przypisanego do jego konta" | prd.md:70, prd.md:31 |
| edycja przed zapisem | "ręcznie poprawić" | operation (nice-to-have) | "ręcznie poprawić treść wygenerowanego pytania lub odpowiedzi przed zapisem" | prd.md:68 |
| Moje fiszki | "widok Moje fiszki", `/dashboard/flashcards` | entity-view (nazwa widoku) | "wejść w dedykowany widok i zobaczyć listę wszystkich posiadanych przez siebie fiszek" | prd.md:72, prd.md:31 |
| usuwanie / skasowanie fiszki | delete | operation | "skasować niechciane fiszki" | prd.md:74 |
| usuwanie masowe (bulk) | "pojedynczo lub kilka naraz" | operation | "Single and bulk delete"; "A single delete is a bulk delete of one id" | archive/2026-11-24-delete-flashcards/plan-brief.md:21-22 |
| sesja powtórki | "Powtórki" (etykieta linku/nawigacji), `/dashboard/review`, `review session` | entity/process (bez zapisu, tylko w pamięci) | "Aktor może wejść w sesję powtórki i zobaczyć fiszki, których termin powtórki minął" | prd-v2.md:63, archive/2026-11-29-review-due-cards/plan.md:19 |
| termin powtórki | "termin", `due_at`, "po terminie" | value (znacznik czasu per fiszka) | "Wynik: termin następnej powtórki tej fiszki, własny dla każdej fiszki." | prd-v2.md:85 |
| po terminie | "termin minął" | state | "Definicja 'po terminie' \| `due_at <= now()`" ("Fiszki z terminem równym chwili zapytania (np. świeżo zapisane) też są po terminie") | archive/2026-11-29-review-due-cards/plan-brief.md:24 |
| kolejka | "bieżąca kolejka", "pusta kolejka" | entity (wyliczana, nie przechowywana) | "po ocenie fiszka znika z bieżącej kolejki i wraca w wyznaczonym terminie" | prd-v2.md:85 |
| odsłonięcie odpowiedzi | "Pokaż odpowiedź" (przycisk) | operation | "Aktor może odsłonić odpowiedź fiszki i ocenić swoją znajomość w czterech stopniach" | prd-v2.md:65, archive/2026-11-29-review-due-cards/plan-brief.md:14 |
| ocena | "ocena znajomości", `grade`, "jakość SM-2" | value/operation | "ocena znajomości fiszki w czterech stopniach, wystawiona przez użytkownika podczas powtórki" | prd-v2.md:85 |
| cztery stopnie oceny | Nie pamiętam / Trudne / Dobre / Łatwe; `again/hard/good/easy` | value (wyliczenie) | "cztery stopnie od 'nie pamiętam' do 'łatwe'"; "(Nie pamiętam / Trudne / Dobre / Łatwe)"; `REVIEW_GRADES = ["again","hard","good","easy"]` | shape-notes.md:23-24; archive/2026-11-29-rate-and-reschedule-cards/plan.md:5, :72 |
| spaced repetition | SR, SM-2, "prosty SM-2", "własny SM-2" | thesis + policy (reguła planowania) | "Aplikacja wyznacza kolejny termin powtórki każdej fiszki metodą spaced repetition na podstawie oceny użytkownika, tak aby fiszki wracały wtedy, gdy użytkownik jest bliski ich zapomnienia." "Wariant planowania wybrany przez użytkownika: prosty algorytm typu SM-2." | prd-v2.md:83, prd-v2.md:85 |
| stan SM-2 | `interval_days`, `ease_factor` (współczynnik łatwości), `repetitions` | value (per fiszka) | "Stan algorytmu (interwał w dniach, współczynnik łatwości, liczba udanych powtórek) trafia do trzech nowych kolumn `flashcards`" | archive/2026-11-29-rate-and-reschedule-cards/plan.md:5 |
| interwał | `intervalDays` | measure | "powtórzenie 1 → 1, 2 → 6, dalej `ceil(prevInterval * easeH_nowe / 100)`, obcięty do 36500" | archive/2026-11-29-rate-and-reschedule-cards/plan.md:80 |
| współczynnik łatwości | `easeFactor`, `easeH` (setne) | measure | "`clamp(easeH + 10 - (5-q)*(8+(5-q)*2), 130, 1000)`" (domyślnie 2.5, zakres 1.3-10) | plan.md:80, :64 (rate) |
| nowo zapisana fiszka | "powtarzać fiszkę od razu po jej zapisaniu", "Powtórz teraz" (link) | event/state (niemający własnego pola) | "FR-012: Aktor może powtarzać fiszkę od razu po jej zapisaniu."; "Nowa fiszka dostaje `due_at = now()` z domyślnej wartości kolumny" | prd-v2.md:69; archive/2026-11-29-review-newly-saved-cards/plan-brief.md:12, :16 |
| Aktor | "Użytkownik", "Osoba ucząca się (ja sam/sama)", "zalogowany użytkownik" | role | "jeden nazwany użytkownik, budujący produkt przede wszystkim na własny użytek"; model "płaski — brak ról administracyjnych" | prd.md:26, prd.md:90 |
| konto | "konto użytkownika" | entity (granica własności) | "Fiszki jednego użytkownika nigdy nie są widoczne ani dostępne dla innego użytkownika." | prd.md:37 |
| logowanie | "email + hasło lub OAuth" | operation | "Aktor może zalogować się do systemu, aby aplikacja rozpoznała jego tożsamość" | prd.md:56, prd.md:90 |
| limit długości tekstu | "np. 5000 znaków" | policy | "Wklejony tekst źródłowy dłuższy niż ustalony limit (np. 5000 znaków) jest odrzucany z czytelnym komunikatem, zanim trafi do generowania" | prd.md:79 |
| Non-Goal powiadomienia | "przypomnienia" | policy (wykluczenie) | "Brak powiadomień i przypomnień o powtórkach — zmiana nie obejmuje maili ani push." | prd-v2.md:95 |
| paraliż decyzyjny | — | thesis | "samo zdecydowanie, jak podzielić tekst ... blokuje rozpoczęcie nauki (paraliż decyzyjny)" | prd.md:20 |
| North star | — | thesis | "najmniejszy kompletny przepływ, którego udane dostarczenie dowodzi, że produkt w ogóle ma sens" | roadmap.md:38 |

## Lifecycles

**Propozycja -> fiszka (v1, [evidence] poza przejściami oznaczonymi):**
1. wklejenie tekstu źródłowego (prd.md:60) -> 2. generowanie, po kliknięciu "Generuj fiszki" (prd.md:86) -> 3. lista propozycji (przód/tył) -> 4. selekcja: zaznacz/odznacz (prd.md:64; "Odznaczenie propozycji wyklucza ją z zapisu", prd.md:50) -> 5. opcjonalna edycja przed zapisem (prd.md:68, nice-to-have) -> 6. "Zapisz do bazy" (prd.md:70) -> fiszka na koncie widoczna w "Moje fiszki" (prd.md:46).
- Ścieżka błędu: "wklejony tekst źródłowy nie ginie — użytkownik może spróbować ponownie bez ponownego wklejania" (prd.md:38). Tekst dłuższy niż limit jest odrzucany przed generowaniem (prd.md:79).
- Brakuje [unknown]: czy propozycje są domyślnie zaznaczone (prd.md:31 "odznacza nietrafione" sugeruje tak; prd.md:64 mówi "zaznaczyć/odznaczyć wybrane" — niejednoznaczne); co dzieje się z odrzuconymi propozycjami (znikają? [unknown]); czy propozycja ma identyfikator przed zapisem [unknown].
- Zapis jest "nieodwracalny z poziomu tego kroku; krok przeglądu pełni rolę podglądu" (roadmap.md:108).

**Fiszka w harmonogramie powtórek (v2 + plany, [evidence] jeśli cytat, inaczej [inference]):**
- Zapisana (nowa): "Nowa fiszka dostaje `due_at = now()`" (archive/2026-11-29-review-newly-saved-cards/plan-brief.md:12) -> od razu "po terminie" (`due_at <= now()`, review-due-cards/plan-brief.md:24).
- Stare fiszki: "wszystkie dotychczasowe fiszki dostają termin 'teraz' (decyzja z `context/foundation/roadmap.md:157`), więc trafiają do pierwszej sesji" (review-due-cards/plan.md:5).
- Po terminie -> w sesji: pytanie -> "Pokaż odpowiedź" -> ocena (cztery stopnie) -> fiszka "znika z bieżącej kolejki i wraca w wyznaczonym terminie" (prd-v2.md:85) -> `due_at` = "chwila oceny + `interval_days` dni" (rate/plan.md:7) -> w przyszłości (nie w kolejce) -> znów po terminie.
- Przejścia ocen (rate/plan.md:80): `again` -> `repetitions = 0`, `intervalDays = 1`, łatwość bez zmian; pozostałe -> łatwość z formuły, `repetitions += 1`, interwał 1 -> 6 -> `ceil(prev * ease / 100)`. Pierwsza ocena Good na starej fiszce: "powt. 1, 1 dzień" (rate/plan.md:247).
- "Nie pamiętam" nie wraca w tej samej sesji: "Powtórki 'Nie pamiętam' w tej samej sesji (krok 7 SM-2) ... " w sekcji NOT doing (rate/plan.md:34); brief: "fiszka opuszcza sesję" (rate/plan-brief.md:25).
- Równoległa ocena: "zapis warunkowy blokuje podwójną ocenę" (rate/plan-brief.md:27); 404 i 409 "też przesuwają dalej" (rate/plan-brief.md:38).
- Sesja sama: stan tylko w pamięci, "ponowne wejście lub odświeżenie zaczyna sesję od początku" (review-due-cards/plan.md:37). Brak zapisu postępu sesji ([evidence] jako decyzja out-of-scope).
- Pusta kolejka: komunikat "Brak fiszek do powtórki" + termin najbliższej powtórki, a bez fiszek "zachętę do wygenerowania" (review-due-cards/plan.md:19).
- Usunięcie: z dowolnego stanu (nie ma w dokumentach warunku wstępnego) — twarde ("Hard delete, no migration", delete-flashcards/plan-brief.md:26), z potwierdzeniem "Na pewno? Tak / Nie" (plan-brief.md:23); brak soft delete/undo (plan-brief.md:30). Brak przejścia "edycja zapisanej fiszki" — "editing saved cards" out of scope ([evidence], delete-flashcards/plan-brief.md:30).
- Brak [unknown]: co się dzieje z fiszką, której termin jest w przyszłości, gdy użytkownik chce ją powtórzyć wcześniej; reset harmonogramu; stan "zawieszona"/"nauczona".

## Rules

Reguły jako kandydaci na niezmienniki (nie oceniam egzekwowania).

| # | Reguła (cytat) | Wiąże terminy | Zakres | Źródło |
| --- | --- | --- | --- | --- |
| R1 | "Fiszki jednego użytkownika nigdy nie są widoczne ani dostępne dla innego użytkownika." | fiszka, konto | policy | prd.md:37; powtórzone prd-v2.md:45 ("także w sesji powtórki") |
| R2 | "Zapisane fiszki są przypisane wyłącznie do konta użytkownika, który je utworzył" | fiszka, konto, zapis | entity | prd.md:51 |
| R3 | "każdy zalogowany użytkownik widzi i zarządza wyłącznie swoimi fiszkami" | Aktor, fiszka | policy | prd.md:90; prd-v2.md:91 |
| R4 | "wklejony tekst źródłowy nie ginie — użytkownik może spróbować ponownie bez ponownego wklejania" | tekst źródłowy, generowanie | policy (guardrail) | prd.md:38 |
| R5 | "Odznaczenie propozycji wyklucza ją z zapisu" | propozycja, zapis | entity | prd.md:50 |
| R6 | "Wklejony tekst źródłowy dłuższy niż ustalony limit (np. 5000 znaków) jest odrzucany z czytelnym komunikatem, zanim trafi do generowania" (wartość limitu nieustalona: "np.", prd.md:61 "kwestia implementacyjna") | tekst źródłowy | policy | prd.md:79, :61 |
| R7 | "Sesja zawiera wyłącznie fiszki, których termin powtórki minął" | sesja, termin | entity (sesja) | prd-v2.md:56 |
| R8 | "Fiszki innych użytkowników nigdy nie pojawiają się w sesji" | sesja, konto | policy | prd-v2.md:57 |
| R9 | "po ocenie fiszka znika z bieżącej kolejki i wraca w wyznaczonym terminie" | ocena, kolejka, termin | entity | prd-v2.md:85 |
| R10 | "Wynik: termin następnej powtórki tej fiszki, własny dla każdej fiszki." | termin powtórki, fiszka | entity | prd-v2.md:85 |
| R11 | "Wcześniej zapisane fiszki muszą wejść do harmonogramu powtórek" (sposób/termin: OQ) | fiszka, harmonogram | policy | prd-v2.md:79 |
| R12 | "Wszystkie obecne funkcje (FR-001..FR-008) muszą działać bez zmian." | FR-001..008 | policy | prd-v2.md:77, :44 |
| R13 | "po terminie" = `due_at <= now()`; kolejność: `due_at` rosnąco, remis `created_at` rosnąco | termin, sesja | entity (decyzja planu) | review-due-cards/plan-brief.md:24-25 |
| R14 | "termin = chwila oceny + `interval_days` dni; spóźnienie powtórki nie zmienia interwału" | ocena, termin, interwał | entity (decyzja planu) | rate/plan.md:7, :33 |
| R15 | `again`: `repetitions = 0`, `intervalDays = 1`, łatwość bez zmian; łatwość w zakresie 1.30-10.00; interwał <= 36500 dni (to "zabezpieczenie przed absurdalnymi wartościami, nie część SM-2") | ocena, stan SM-2 | entity | rate/plan.md:80, :64 |
| R16 | "Foreign id = 404 (same as missing); mixed DELETE removes only owned ids" | usuwanie, konto | entity/policy | testing-isolation/plan-brief.md:27; delete-flashcards/plan-brief.md:25 |
| R17 | Usuwanie: 1-50 identyfikatorów na żądanie (limit jak przy zapisie) | usuwanie, zapis | entity | delete-flashcards/plan-brief.md:22, :54 |
| R18 | "Brak powiadomień i przypomnień o powtórkach" | powtórka | policy (wykluczenie) | prd-v2.md:95 |
| R19 | "Every migration that creates a table must explicitly `grant select, insert, update, delete ...`" (reguła zespołu, nie biznesowa) | tabele | policy (inżynieryjna) | lessons.md:9 |
| R20 | Dostęp: brak sesji daje przekierowanie lub 401 na każdej chronionej trasie i endpoincie | trasy chronione | policy | test-plan.md:60 |

[inference] Z R1+R2+R8 wynika jedna niezmienna granica: własność fiszki = konto; sesja powtórki, ocena i usuwanie podlegają tej samej granicy (test-plan.md:54 wymienia "listę, zapis, ocenę, usuwanie").

## Multiple meanings

1. **"review" / "przegląd" / "powtórka" — trzy znaczenia.**
   - przegląd propozycji przed zapisem: "przejrzeć wygenerowaną listę propozycji" (prd.md:64); change ID "review-and-save-cards" (roadmap.md:102) oznacza ten przegląd.
   - powtórka (spaced repetition): "review-due-cards", "Sesja powtórki" (roadmap.md:150, :149); w tej samej roadmapie "review-newly-saved-cards" (roadmap.md:176).
   - przegląd kodu: "Zrobić przegląd kodu funkcji usuwania fiszek" (review-delete-flashcards/plan-brief.md:7).
   - [inference] Granica kontekstów: Generowanie/selekcja vs Powtórki; "review" w identyfikatorach zmian nie jest jednoznaczne.
2. **"przegląd" w v1 vs "Moje fiszki":** prd-v2.md:58 pisze "ich przegląd w 'Moje fiszki'" — przegląd = oglądanie listy zapisanych fiszek, a nie ocena propozycji; prd-v2.md:29 "kończy się na przeglądaniu listy". Trzeci sens słowa w jednym dokumencie.
3. **"fiszka" vs "propozycja":** FR-006 "zapisać wyselekcjonowane fiszki" (prd.md:70) i prd.md:46 "zaakceptowane fiszki"; przed zapisem istnieją "propozycje" (prd.md:62). Granica: propozycja nie jest fiszką do zapisu (brak definicji, [inference]).
4. **"termin":** "termin powtórki" (due_at) vs "twardy termin 2027-01-10" (hard_deadline, prd.md:14) vs "termin" jako wyznaczony czas (prd-v2.md:67). Rozróżnia je kontekst.
5. **"ocena":** ocena użytkownika w czterech stopniach (prd-v2.md:85) vs "jakość" 1/3/4/5 w algorytmie (rate/plan.md:7) vs skala 0-5 biblioteki `supermemo` ("oceny 0-5 (nie cztery)", review-due-cards/research.md:33). Cztery stopnie UI, mapowane na sześciostopniową skalę SM-2: "6 ocen zamiast 4" (research.md:72).
6. **"użytkownik" / "konto":** prd.md:37 "jednego użytkownika"; prd.md:51 "konta użytkownika"; roadmap.md:49 "innego konta". Granica własności jest per konto (uwierzytelniona tożsamość), nie per osoba [inference].
7. **"zapis":** zapis fiszek (FR-006) vs "zapis harmonogramu" (rate/plan-brief.md:21 "Zapis harmonogramu | Zapisywalny przez klienta") vs "zapis oceny" (`POST /api/flashcards/rate`).

## Conflicting statements

| # | Starsze | Nowsze | Uwaga / wskazanie nowszego |
| --- | --- | --- | --- |
| C1 | prd.md:94 "Brak własnego algorytmu spaced repetition — MVP generuje i zapisuje fiszki, ale nie implementuje harmonogramu powtórek ani trybu nauki" (v1, 2026-09-22); prd.md:73 "tryb nauki pozostaje poza zakresem i trafia do Non-Goals" | prd-v2.md:97 "Zapis z obecnego PRD wykluczający spaced repetition ... jest zastąpiony tą zmianą i nie obowiązuje w tej wersji PRD." (2026-11-25) | **v2 obowiązuje.** Spaced repetition jest teraz zakresem. v2 nie zmienia v1 w pliku (v1 dalej "draft", prd.md:4); nikt nie zaktualizował v1 [evidence]. |
| C2 | prd-v2.md:67 FR-011 "w terminie wyznaczonym na podstawie jego oceny", Open Question: "co dzieje się z harmonogramem po pominiętych dniach — nierozstrzygnięte" (prd-v2.md:105) | rate/plan-brief.md:24 "Termin \| Chwila oceny + N dni; spóźnienie nie zmienia interwału ... pominięty dzień przesuwa tylko jedną fiszkę (PRD v2 OQ 5)"; rate/plan.md:33 | Plan (2026-11-29) zamyka OQ5; **roadmap.md:169** (updated 2026-11-29) nadal wymienia to jako Unknown mimo status done (roadmap.md:173) — dokument nie zaktualizowany. Porównywać kod z planem. Test-plan.md:56 (2026-12-02) zauważa "pominięte dni nie mają przypadku" testu. |
| C3 | prd-v2.md:64, :104 FR-009: pusta kolejka — "nierozstrzygnięte" (OQ4) | review-due-cards/plan-brief.md:26 "Komunikat + termin najbliższej powtórki ...; bez fiszek — zachęta do generowania"; plan.md:19 | Plan rozstrzyga; PRD v2 nadal otwarte. |
| C4 | prd-v2.md:79, :106 "Wcześniej zapisane fiszki muszą wejść do harmonogramu ... (pierwszy termin — Open Questions)" | roadmap.md:157 "Decyzja użytkownika z 2026-11-25: wszystkie wcześniej zapisane fiszki mają pierwszy termin 'teraz'"; review-due-cards/plan-brief.md:23 | Nowsze: roadmap/plan. v2 (ta sama data) nie ma tej decyzji. |
| C5 | prd-v2.md:69 FR-012 "Aktor może powtarzać fiszkę od razu po jej zapisaniu" | review-newly-saved-cards/plan-brief.md:23 "Pełna kolejka zaległych ... Kolejność bez zmian"; :49 "'od razu' jest rozumiane jako 'bez dodatkowych kroków', nie 'nowe fiszki pierwsze'" | Węższa interpretacja w planie: link "Powtórz teraz" otwiera zwykłą sesję (plan-brief.md:16), nie sesję tylko-z-nowych. FR-012 nie definiuje "nowo zapisana"; w dokumentach nie ma stanu/flagi "nowa" [inference: brak odrębnego pojęcia, jest tylko `due_at = now()`]. |
| C6 | prd-v2.md:85 / :65 "cztery stopnie" (bez nazw), shape-notes.md:24 "od 'nie pamiętam' do 'łatwe'" | rate/plan.md:5 "(Nie pamiętam / Trudne / Dobre / Łatwe)"; :7 "Again=1, Hard=3, Good=4, Easy=5" | Spójne (nazwy ujawniono dopiero w planie); skala nie jest sprzeczna, ale jedyną definicją nazw i mapowania jest plan S-08. Plan sam zaznacza, że mapowanie i kolejność "to konwencje tego planu, nie zapis kanonicznego SM-2" (rate/plan-brief.md:55, plan.md:80). |
| C7 | rate/plan.md:32 "kolumny pozostają zapisywalne przez klienta ... ryzyko jest zaakceptowane"; testing-isolation/plan-brief.md:27 "owner direct `due_at` write allowed" (2026-11-30) | test-plan.md:57 (aktualizacja 2026-12-02, test-plan.md:9): "Serwer odrzuca termin podany przez klienta" jako dowód ochrony ryzyka #4 | **Sprzeczność zakresu:** nowszy test-plan zakłada, że serwer odrzuca termin klienta; zarchiwizowane plany świadomie pozwalają właścicielowi go zapisać. Nowsze = test-plan.md. Kod do porównania z oboma. |
| C8 | prd.md:74 FR-008 "Aktor może skasować niechciane fiszki. Priority: nice-to-have" | roadmap.md:25 "jedyny brakujący wymóg PRD (usuwanie fiszek)"; roadmap.md:132 "Jedyny niezaimplementowany wymóg PRD" ; prd-v2.md:24 "Dziś działa: ... usuwanie fiszek" | Priorytet nice-to-have vs traktowanie jako "wymóg"; zakres "kilka naraz" nie wynika z prd.md:74 (liczba mnoga "niechciane", delete-flashcards/plan-brief.md:21) — rozszerzenie interpretacyjne planu. |
| C9 | prd.md:31 "odznacza nietrafione" (domyślnie wszystko zaznaczone) | prd.md:64 "zaznaczyć/odznaczyć wybrane pozycje" | Niejednoznaczne w obrębie v1; domyślny stan propozycji [unknown]. |
| C10 | roadmap.md:65, archive/2026-11-29-rate-and-reschedule-cards/plan.md:14 odwołują się do `scripts/test-rls.mjs` | README.md:187 "It replaces the former `scripts/test-rls.mjs`, which no longer exists."; test-plan.md:80 | Nowsze: README/test-plan; zarchiwizowane plany są niezmienne i zawierają nieaktualne odniesienia (nie dotyczy domeny biznesowej). |
| C11 | prd.md:61 limit długości "kwestia implementacyjna do ustalenia" | prd.md:79 NFR "np. 5000 znaków" | Wartość limitu nie jest ustalona w dokumentach wymagań; [unknown] — dokładna liczba. |

Otwarte pytania PRD v2 (jeszcze bez rozstrzygnięcia w v2): prd-v2.md:101-106 (Secondary success, NFR dla powtórek, potwierdzenie reguły biznesowej, pusta kolejka, pominięte dni, wejście starych fiszek). roadmap.md:203-205 ponawia kryteria Secondary i NFR jako otwarte.

## Unknowns

- [unknown] Kryteria sukcesu Secondary dla powtórek i NFR powtórek: prd-v2.md:41 `# TODO`, prd-v2.md:101-102; roadmap.md:204-205.
- [unknown] Reguła biznesowa powtórek "do potwierdzenia sformułowania" (prd-v2.md:103); shape-notes.md:114 "do potwierdzenia przez użytkownika".
- [unknown] Domyślny stan propozycji (zaznaczone/odznaczone) i los odrzuconych propozycji (C9).
- [unknown] Dokładny limit znaków tekstu źródłowego (prd.md:79 "np. 5000").
- [unknown] Czy istnieje pojęcie "nowa fiszka" jako stan domenowy poza `due_at = now()` (FR-012); w przeszukanym zakresie (prd, prd-v2, shape-notes, roadmap, 7 plan-briefów) nie znaleziono.
- [unknown] Edycja zapisanej fiszki — "editing saved cards" out of scope (delete-flashcards/plan-brief.md:30); brak dokumentu, który ją wymaga lub wyklucza trwale. FR-005 dotyczy tylko edycji przed zapisem (prd.md:68).
- [unknown] Strefa czasowa terminów: plan zakłada Europe/Warsaw tylko dla wyświetlania (review-due-cards/plan-brief.md:55), "terminy są co do sekundy" (rate/plan.md:33); brak decyzji produktowej o "dniu" powtórki.
- [unknown] Nieprzeczytane (tylko tytuł lub grep): audyty observability, `dashboard-ui-tokens`, `test-plan-refresh`, `error-reporting-helper`, `auth-observability`, `reduce-worker-cpu`, oba archiwalne shape-notes, wszystkie research.md/reviews — mogą zawierać dodatkowe definicje terminów lub reguły. Wyszukiwania po "skala/stopni/Znam" w `context/` (poza `domain/`) nie znalazły innej skali oceny niż cztery stopnie (zakres: cały `context/`, grep).
- [unknown] Jak dokumenty traktują "konto" vs "użytkownik" przy współdzieleniu (Access Control: "Model płaski", brak współdzielenia) — nie ma reguły o udostępnianiu fiszek; brak wzmianki w przeszukanym zakresie.

## Użyte polecenia

- Read: agent-docs-language.md, 0-sources.md, 0-documents.md, prd.md, prd-v2.md, shape-notes.md, roadmap.md, lessons.md, 7 plan-briefów z context/archive, rate-and-reschedule-cards/plan.md (1-101), review-due-cards/plan.md (1-60), test-plan.md (50-61).
- Glob: `context/archive/**/*.md`.
- Grep (context/, README.md, rate plan.md, test-plan.md): terminy skali oceny (`skal|stopni|Znam|...`), `ease|interval_days|Again|Hard|Good|Easy|Nie pamiętam`, `fiszk|powtórk|karta|card` w README, `nigdy|musi|must|never|only|wyłącznie` w test-plan.
