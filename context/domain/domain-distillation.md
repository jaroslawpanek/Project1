---
artifact: domain-distillation
created: 2026-12-11
repo_root: D:/GIT/10xdevs-exercise/m1l1
code_scope: . (cała aplikacja)
head: de62315
dirty: context/domain/ (nowe, nieśledzone pliki tej destylacji)
path_alias: archive/ = context/archive/
documents: 2 requirements, 12 narrative (13 przeczytanych w całości lub w większości), 1 reference, 6 engineering
previous: none
evidence: context/domain/evidence/
glossary: context/domain/glossary.md
---

# Domain distillation: FlashGen

## Summary

FlashGen to generator i menedżer fiszek: użytkownik wkleja tekst źródłowy, model proponuje pary przód/tył, użytkownik wybiera i zapisuje, a od PRD v2 powtarza zapisane fiszki w terminach wyznaczanych prostym SM-2. Domena ma dwa podobszary Core: **generowanie fiszek z tekstu** oraz **harmonogram powtórek**. Z 21 terminów Core i Supporting jeden brakuje w kodzie (`nowo zapisana fiszka`, T-19), a dwa istnieją tylko jako stan UI lub zapytanie (`sesja powtórki`, `kolejka`). Najsilniejsza rozbieżność (D-01): najnowszy test-plan zakłada, że „serwer odrzuca termin podany przez klienta", a właściciel może zapisać `due_at` i resztę stanu SM-2 wprost przez politykę UPDATE (świadoma decyzja z migracji, przypięta testem). **#1** to stan harmonogramu karty, bo to Core, reguła jest sprzeczna z najnowszym dokumentem i logika leży w trzech miejscach.
Rozbieżności według strony naprawy: kod 0 / dokumentacja 5 / decyzja 3. Otwarte pytania: 6.

## Ubiquitous language

Kolumna „w kodzie": miejsce w kodzie albo **missing in code** wraz z zakresem przeszukania. Terminy zachowano w języku źródeł.

| id | term | kind | definition (quoted) | source | in code (path:line) or **missing in code** | other names in code |
| --- | --- | --- | --- | --- | --- | --- |
| T-01 | fiszka | entity | „Zapisane fiszki są przypisane wyłącznie do konta użytkownika, który je utworzył" | context/foundation/prd.md:51 | tabela `flashcards` (supabase/migrations/20261123120000_create_flashcards.sql:8), `FlashcardDto` (src/types.ts:15) | `card`, `cards`, `dueCards` (src/pages/dashboard/review.astro:23) |
| T-02 | przód / tył | value | „pary przód (pytanie) / tył (odpowiedź)" | prd.md:49 | kolumny `front`, `back` (20261123120000_create_flashcards.sql:11-12) | pytanie/odpowiedź (komentarz tabeli, `:17`) |
| T-03 | propozycja | entity (przed zapisem) | „lista propozycji fiszek jako pary pytanie/odpowiedź, gotowa do przeglądu" | prd.md:86 | `FlashcardProposalDto` (src/types.ts:5), `ProposalItem` (src/components/hooks/useFlashcardGenerator.ts:5) | pole `flashcards` w odpowiedzi modelu (src/lib/services/flashcard-generator.ts:25) |
| T-04 | tekst źródłowy | value | „dowolny tekst źródłowy wklejony przez użytkownika (notatki, fragment podręcznika, artykuł)" | prd.md:86 | `MAX_SOURCE_TEXT_LENGTH` (src/types.ts:2), pole `text` (src/pages/api/flashcards/generate.ts:11) | `text`, `sourceText` |
| T-05 | generowanie | operation | „samodzielnie decyduje, które zawarte w nim informacje stanowią kluczowe pojęcia, automatycznie przekształcając je w optymalne pary pytań i odpowiedzi" | prd.md:84 | `generateFlashcards` (flashcard-generator.ts:119) | `generate` |
| T-06 | przegląd i selekcja | operation | „przejrzeć wygenerowaną listę propozycji i zaznaczyć/odznaczyć wybrane pozycje przed zapisem" | prd.md:64 | `selected` na propozycji (useFlashcardGenerator.ts:35) | `selection`, `selectedIds` |
| T-07 | zapis | operation | „zatwierdzić i zapisać wyselekcjonowane fiszki do trwałego magazynu danych przypisanego do jego konta" | prd.md:70 | `POST /api/flashcards` (src/pages/api/flashcards/index.ts:32) | `save`, `saved` |
| T-08 | edycja przed zapisem | operation (nice-to-have) | „ręcznie poprawić treść wygenerowanego pytania lub odpowiedzi przed zapisem" | prd.md:68 | pola `<Textarea>` propozycji (src/components/FlashcardGeneratorView.tsx:148,157), `updateProposal` (useFlashcardGenerator.ts:43) | — |
| T-09 | Moje fiszki | entity (widok) | „zobaczyć listę wszystkich posiadanych przez siebie fiszek" | prd.md:72 | `/dashboard/flashcards`, `FlashcardList` (src/components/FlashcardList.tsx:19), etykieta (src/components/DashboardPanel.astro:22) | — |
| T-10 | usuwanie (także masowe) | operation | „Aktor może skasować niechciane fiszki" | prd.md:74 | `DELETE` (index.ts:60), `MAX_DELETE_IDS` (src/types.ts:20) | `delete`, `Confirming` (useFlashcardList.ts:6) |
| T-11 | sesja powtórki | entity/process (tylko w pamięci) | „Aktor może wejść w sesję powtórki i zobaczyć fiszki, których termin powtórki minął" | context/foundation/prd-v2.md:63 | brak typu; `ReviewSession` (src/components/ReviewSession.tsx:26), `useReviewSession` (useReviewSession.ts:9) | `review` |
| T-12 | termin powtórki | value | „termin następnej powtórki tej fiszki, własny dla każdej fiszki" | prd-v2.md:85 | kolumna `due_at` (supabase/migrations/20261129120000_add_flashcards_due_at.sql:12) | `due`, `dueAt` (src/types.ts:43) |
| T-13 | po terminie | state (wyliczany) | „`due_at <= now()`" | archive/2026-11-29-review-due-cards/plan-brief.md:24 | zapytanie `.lte("due_at", nowIso)` (review.astro:19) | `due` |
| T-14 | kolejka | entity (wyliczana) | „po ocenie fiszka znika z bieżącej kolejki i wraca w wyznaczonym terminie" | prd-v2.md:85 | tylko zapytanie, bez typu (review.astro:15-22) | `dueCards` |
| T-15 | odsłonięcie odpowiedzi | operation | „Aktor może odsłonić odpowiedź fiszki i ocenić swoją znajomość w czterech stopniach" | prd-v2.md:65 | `revealed` (useReviewSession.ts:28), przycisk „Pokaż odpowiedź" (ReviewSession.tsx) | `reveal` |
| T-16 | ocena (cztery stopnie) | value/operation | „(Nie pamiętam / Trudne / Dobre / Łatwe)" | archive/2026-11-29-rate-and-reschedule-cards/plan.md:5 | `REVIEW_GRADES` (src/types.ts:31), `GRADE_BUTTONS` (ReviewSession.tsx:11-15) | `rate` (trasa), `grade` (typ), „ocena" (UI) |
| T-17 | stan SM-2 | value | „Stan algorytmu (interwał w dniach, współczynnik łatwości, liczba udanych powtórek) trafia do trzech nowych kolumn `flashcards`" | rate/plan.md:5 | `ReviewState` (src/types.ts:35-39), kolumny `interval_days`, `ease_factor`, `repetitions` (20261129140000_add_flashcards_review_state.sql:15,17,19) | `easeH` (setne, review-scheduler.ts) |
| T-18 | reguła planowania (SM-2) | policy | „Wariant planowania wybrany przez użytkownika: prosty algorytm typu SM-2." | prd-v2.md:85 | `scheduleReview` (src/lib/services/review-scheduler.ts:25) | `schedule` |
| T-19 | nowo zapisana fiszka | event/state | „FR-012: Aktor może powtarzać fiszkę od razu po jej zapisaniu." | prd-v2.md:69 | **missing in code** (przeszukano: migracje, src/types.ts, src/, tests/; jest tylko domyślne `due_at = now()` i link „Powtórz teraz", src/components/FlashcardGeneratorView.tsx:105) | — |
| T-20 | użytkownik (Aktor) / konto | role | „model płaski — brak ról administracyjnych; każdy zalogowany użytkownik widzi i zarządza wyłącznie swoimi fiszkami" | prd.md:90 | `user_id` (20261123120000_create_flashcards.sql:10), `locals.user` (src/env.d.ts:3) | `account`, `owner` (testy) |
| T-21 | limit długości tekstu | policy | „odrzucany z czytelnym komunikatem, zanim trafi do generowania" | prd.md:79 | `MAX_SOURCE_TEXT_LENGTH = 5000` (src/types.ts:2), generate.ts:12-16 | — |

Terminy w dowodach: około 30 wierszy w `evidence/1-docs-language.md`, w tabeli 21 (Core i Supporting). Pominięte jako Generic/thesis: logowanie, `spaced repetition` (thesis, wyjaśnia T-18), `paraliż decyzyjny` (thesis), `North star` (thesis), `Non-Goal powiadomienia`, `interwał` i `współczynnik łatwości` (wchodzą do T-17). Brakujące w kodzie według rodzaju: 1 event/state (T-19). Dwa pojęcia istnieją tylko niejawnie (T-11 bez typu, T-14 jako zapytanie); to nie są braki.

Pojęcia tylko w kodzie: *historia ocen* (nie istnieje, *not in the docs sample*; zdarzenie oceny nie jest utrwalane, rate.ts:98-108), *źródło fiszki* (brak pola; *searched in docs*: nie wymagane), *potwierdzenie usunięcia* (`Confirming`, useFlashcardList.ts:6; *searched in docs*: delete-flashcards/plan-brief.md:23).

## Multiple meanings and context boundaries

| id | word | meaning A (context, source) | meaning B (context, source) | suggested names |
| --- | --- | --- | --- | --- |
| B-01 | „review" / „przegląd" | przegląd propozycji przed zapisem (Generowanie; prd.md:64) | powtórka spaced repetition (Powtórki; roadmap.md:149-150, kod `/dashboard/review`) | „przegląd propozycji" vs „powtórka" |
| B-02 | `flashcards` | zapisane fiszki (tabela, index.ts:48) | niezapisane propozycje modelu (flashcard-generator.ts:25) | `proposals` dla niezapisanych |
| B-03 | „session" | sesja powtórek (ReviewSession.tsx:26) | sesja uwierzytelnienia (tests/integration/helpers/accounts.ts:30, tests/e2e/auth.setup.ts:5) | „sesja powtórki" vs „sesja logowania" |
| B-04 | „ocena" | ocena użytkownika, 4 stopnie (prd-v2.md:85) | jakość SM-2 1/3/4/5 w algorytmie (rate/plan.md:7, review-scheduler.ts:15) | „ocena" (UI), „jakość" (algorytm) |
| B-05 | „termin"/`due` | termin powtórki (`due_at`) | stan „po terminie" (rate.ts:83) | „termin powtórki" vs „po terminie" |

Granice kontekstów: **Generowanie** (T-03..T-08), **Powtórki** (T-11..T-19), **Fiszki** (T-01, T-02, T-09, T-10, własność) i generyczne **Dostęp**.

## Subdomains

| subdomain | class | concepts | why (goal quote, or description and usage) |
| --- | --- | --- | --- |
| Generowanie fiszek z tekstu | Core | T-03..T-08, T-21 | prd.md:22: „krok „wklej tekst źródłowy → dostań propozycje fiszek do przejrzenia" — a to właśnie ten krok usuwa paraliż decyzyjny" |
| Harmonogram powtórek | Core | T-11..T-19 | prd.md:20: „chce zacząć naukę metodą spaced repetition"; prd-v2.md:29: aplikacja „kończy się na przeglądaniu listy", zmiana dodaje sesję powtórek (cel zmiany, nie produktu: rozstrzygnięcie na podstawie opisu i użycia) |
| Zarządzanie fiszkami i własność danych | Supporting | T-01, T-02, T-09, T-10, T-20 | prd.md:37: „Fiszki jednego użytkownika nigdy nie są widoczne ani dostępne dla innego użytkownika." |
| Logowanie i dostęp | Generic | konto, sesja uwierzytelnienia | prd.md:90: „Logowanie (email + hasło lub OAuth)": rozwiązanie dostawcy |
| Raportowanie błędów i konfiguracja | Generic | `reportError`, `config-status` | dowody tylko w kodzie (src/lib/report-error.ts, src/lib/config-status.ts), brak w dokumentach domenowych |

Cele produktu pochodzą z PRD v1 (poziom produktu); PRD v2 podaje wyłącznie cele zmiany.

## Invariants and policies

### Stan harmonogramu karty (kandydat na agregat, niejawny)

Karta + `due_at`, `interval_days`, `ease_factor`, `repetitions`; niejawny, bo brak typu z zachowaniem.

| id | candidate | invariant (quoted) | source | status | guarded at | gap |
| --- | --- | --- | --- | --- | --- | --- |
| R-01 | stan harmonogramu | „termin = chwila oceny + `interval_days` dni"; wynik „własny dla każdej fiszki" | rate/plan.md:7; prd-v2.md:85 | **contradicted** | hard (app): rate.ts:98-108, review-scheduler.ts:42 | właściciel może zapisać stan bezpośrednio: polityka UPDATE (20261123120000_create_flashcards.sql:57-63), grant (20261123180000_grant_flashcards_privileges.sql:9), „writable by the owner … (documented decision)" (20261129140000_add_flashcards_review_state.sql:8), test pinuje (tests/integration/api-authorization.test.ts:195); najnowszy dokument mówi inaczej (test-plan.md:57). D-01 |
| R-02 | stan harmonogramu | „Sesja zawiera wyłącznie fiszki, których termin powtórki minął" | prd-v2.md:56 | enforced | hard (app): review.astro:19 (jedyna ścieżka odczytu kolejki) | brak guardu w bazie (nie dotyczy: kolejka to zapytanie) |
| R-03 | stan harmonogramu | ocena tylko dla fiszki po terminie (decyzja planu: `due_at <= now()`) | review-due-cards/plan-brief.md:24 | declared | hard (app): rate.ts:82-84; client-only: useReviewSession.ts:28 (odsłonięcie) | obejście bezpośrednim UPDATE (patrz R-01) |
| R-04 | stan harmonogramu | brak podwójnej oceny („zapis warunkowy blokuje podwójną ocenę") | archive/2026-11-29-rate-and-reschedule-cards/plan-brief.md:27 | enforced | hard (app): rate.ts:96-115 (blokada optymistyczna na `due_at`, 409) | brak transakcji i historii ocen |
| R-05 | stan harmonogramu | „Wcześniej zapisane fiszki muszą wejść do harmonogramu powtórek" | prd-v2.md:79 | enforced | hard (data): `due_at ... default now()` (20261129120000_add_flashcards_due_at.sql:12) | — |
| R-06 | stan harmonogramu | granice: interwał ≤ 36500, łatwość 1.3-10, `repetitions ≥ 0` (zabezpieczenie, nie część SM-2) | rate/plan.md:64 | enforced | hard (data): CHECK (20261129140000_add_flashcards_review_state.sql:16,18,20) | scheduler po cichu przycina wartości w aplikacji (review-scheduler.ts:33-37) |
| R-07 | stan harmonogramu | odpowiedź odsłonięta przed oceną | prd-v2.md:65 | declared | client-only: useReviewSession.ts:28 | `POST /api/flashcards/rate` nie wymaga odsłonięcia |

### Własność fiszki (polityka)

| id | candidate | invariant (quoted) | source | status | guarded at | gap |
| --- | --- | --- | --- | --- | --- | --- |
| R-08 | własność | „Fiszki jednego użytkownika nigdy nie są widoczne ani dostępne dla innego użytkownika." | prd.md:37; prd-v2.md:45 | enforced | hard (data): RLS (20261123120000_create_flashcards.sql:40-70), `user_id default auth.uid()` (`:10`) | nie ustalono typu `SUPABASE_KEY` (Q-04) |
| R-09 | własność | „Foreign id = 404 (same as missing); mixed DELETE removes only owned ids" | archive/2026-11-30-testing-isolation-and-authorization/plan-brief.md:27 | enforced | hard (data) + rate.ts:69-71, index.ts:95-97 | — |
| R-10 | własność | „Brak sesji daje przekierowanie lub 401 na każdej chronionej trasie i endpoincie" | test-plan.md:60 | enforced | hard (app) per handler: generate.ts:22-24, index.ts:33-35, index.ts:61-63, rate.ts:34-36; middleware.ts:5,34-38 | brak wspólnego guardu: `PROTECTED_ROUTES` obejmuje tylko `/dashboard` |

### Generowanie i zapis

| id | candidate | invariant (quoted) | source | status | guarded at | gap |
| --- | --- | --- | --- | --- | --- | --- |
| R-11 | generowanie | „Wklejony tekst źródłowy dłuższy niż ustalony limit (np. 5000 znaków) jest odrzucany … zanim trafi do generowania" | prd.md:79 | enforced | hard (app): generate.ts:12-16, src/types.ts:2 | brak limitu częstości (R-14) |
| R-12 | generowanie | „wklejony tekst źródłowy nie ginie — użytkownik może spróbować ponownie bez ponownego wklejania" | prd.md:38 | enforced | client-only z założenia (stan na kliencie): useFlashcardGenerator.ts:29-32,37-39 (błąd nie czyści `text`), `setText("")` tylko po zapisie (`:64`) | — |
| R-13 | zapis | „Odznaczenie propozycji wyklucza ją z zapisu" | prd.md:50 | declared | client-only: `selected` (useFlashcardGenerator.ts:35); serwer zapisuje to, co dostanie (index.ts:10-20) | zapis spoza UI nie zna selekcji |

### Polityki bez dokumentu (undocumented)

| id | candidate | invariant | source | status | guarded at | gap |
| --- | --- | --- | --- | --- | --- | --- |
| R-14 | koszt generowania | brak limitu wywołań `/api/flashcards/generate` na użytkownika | prd.md:79 (limit tekstu „chroni … przed … nadmiernym zużyciem budżetu wywołań modelu AI"); test-plan.md:59 pyta o „limit częstości" | **undocumented** | brak (przeszukano: trasy API i migracje, evidence/3-code-rules.md) | każde zalogowane żądanie woła zewnętrzne API modelu; limity po stronie dostawcy poza repo (Q-03) |
| R-15 | mutacje | sprawdzenie Origin i Content-Type | — | **undocumented** | soft: tylko DELETE `/api/flashcards` (index.ts:66-72) i rate (rate.ts:39-45) | brak na `POST /api/flashcards` (index.ts:32-58) i `POST /generate` (generate.ts:21-47) (Q-05) |

Reguły tylko w kodzie: długości `front` ≤ 1000 i `back` ≤ 2000 (hard (data), 20261123120000_create_flashcards.sql:11-12; zduplikowane w flashcard-generator.ts:28-29 i index.ts:14-15; UI bez `maxLength`, FlashcardGeneratorView.tsx:148-163); zapis 1-50 fiszek (index.ts:18-19) i usunięcie 1-50 id (index.ts:22-27, types.ts:20; to ostatnie jest w planie: delete-flashcards/plan-brief.md:22); maks. 20 propozycji (flashcard-generator.ts:13); minimalne hasło 6 znaków (client-only: SignUpForm.tsx:8; backend: supabase/config.toml:175, tylko konfiguracja lokalna); UI po cichu przechodzi dalej przy 404/409 przy ocenie (useReviewSession.ts:37-45); `DELETE` z mieszanymi id pomija cudze bez sygnału (index.ts:99).

## Model vs code drift

| id | the documents say (newest) | the code does | evidence (path:line) | consequence | fix: code / docs / decision |
| --- | --- | --- | --- | --- | --- |
| D-01 | „Serwer odrzuca termin podany przez klienta" (test-plan.md:57, 2026-12-02) | endpoint `rate` przyjmuje tylko `id` i `grade`, ale właściciel zapisuje `due_at` i stan SM-2 przez Data API | rate.ts:98-108; 20261129140000_add_flashcards_review_state.sql:8; tests/integration/api-authorization.test.ts:195 | harmonogram nie jest zabezpieczony przed obejściem; test-plan opisuje inną gwarancję niż kod | decision (Q-01) |
| D-02 | FR-012: „powtarzać fiszkę od razu po jej zapisaniu" (prd-v2.md:69), bez definicji „nowej" | brak stanu „nowa"; link „Powtórz teraz" otwiera pełną kolejkę | FlashcardGeneratorView.tsx:105; review.astro:19 | wymaganie bez pojęcia w kodzie; „od razu" nie znaczy „nowe pierwsze" | docs (archive/2026-11-29-review-newly-saved-cards/plan-brief.md:49) |
| D-03 | PRD v2: pominięte dni „nierozstrzygnięte" (prd-v2.md:105); roadmap.md:169 nadal Unknown | termin = chwila oceny + interwał, spóźnienie nie zmienia interwału | review-scheduler.ts:42 | czytelnik dokumentów widzi otwartą kwestię, która jest już rozstrzygnięta | docs (archive/2026-11-29-rate-and-reschedule-cards/plan.md:33) |
| D-04 | PRD v2: pusta kolejka „nierozstrzygnięte" (prd-v2.md:104) | „Brak fiszek do powtórki" i „Najbliższa powtórka: …" | review.astro:82-83 | jw. | docs (archive/2026-11-29-review-due-cards/plan.md:19) |
| D-05 | PRD v2: „czterech stopniach" bez nazw (prd-v2.md:65, :85) | nazwy i mapowanie 1/3/4/5 istnieją tylko w planie i kodzie | review-scheduler.ts:15; src/types.ts:31 | skala oceny nie ma kanonicznej definicji w PRD | docs (archive/2026-11-29-rate-and-reschedule-cards/plan.md:5,7) |
| D-06 | FR-008: „skasować niechciane fiszki", nice-to-have (prd.md:74) | usuwanie masowe 1-50 z potwierdzeniem | index.ts:22-27, :60; useFlashcardList.ts:39-41 | zakres usuwania szerszy niż w PRD | docs (archive/2026-11-24-delete-flashcards/plan-brief.md:21-22) |
| D-07 | jedno pojęcie oceny (prd-v2.md:85: „ocena") | trzy nazwy: trasa `rate`, typ `grade`, UI „ocena" | rate.ts (trasa `/api/flashcards/rate`); src/types.ts:31; ReviewSession.tsx:99 | agenci i ludzie mylą nazwy | decision (Q-02) |
| D-08 | prd.md:31 „odznacza nietrafione" vs prd.md:64 „zaznaczyć/odznaczyć wybrane": domyślny stan niejasny | propozycje domyślnie zaznaczone | useFlashcardGenerator.ts:35 | domyślny wybór w kodzie nie jest decyzją udokumentowaną | decision (Q-06) |

Wiersz D-01 odpowiada regule R-01 (*contradicted*).

## Stale documents

- `context/foundation/prd.md:94` („Brak własnego algorytmu spaced repetition") i `:73` („tryb nauki … trafia do Non-Goals") zastąpione przez `context/foundation/prd-v2.md:97`. Plik v1 nadal ma `status: draft` (prd.md:4).
- `context/foundation/prd-v2.md:104-106` (pusta kolejka, pominięte dni, pierwszy termin starych fiszek): rozstrzygnięte w planach (D-03, D-04) i w `roadmap.md:157` (pierwszy termin „teraz").
- `context/foundation/roadmap.md:169` (pominięte dni jako Unknown) mimo statusu done.
- `archive/2026-11-29-rate-and-reschedule-cards/plan.md:14` odwołuje się do `scripts/test-rls.mjs`, który „no longer exists" (README.md:187); zarchiwizowane plany są niezmienne, więc nie edytować.

## Ranking

| # | candidate | kind | subdomain | status | related IDs | reason | done when |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | stan harmonogramu karty | aggregate candidate | Harmonogram powtórek (Core) | contradicted | R-01, R-03, R-07, D-01, Q-01 | Core; najnowszy dokument i kod mówią co innego; logika terminu leży w trzech miejscach (handler, serwis, baza) | w dokumentach jest jedna, potwierdzona decyzja, kto może ustawić `due_at`/stan SM-2, a test w tests/integration/api-authorization.test.ts:195 i test-plan.md:57 jej nie przeczą |
| 2 | koszt generowania | policy | Generowanie (Core) | undocumented | R-14, Q-03 | każde zalogowane żądanie uruchamia płatne wywołanie modelu bez limitu częstości; ekspozycja kosztu | żądanie ponad ustalony limit na użytkownika dostaje 429 (lub zdefiniowano limit u dostawcy i zapisano go w dokumentach) |
| 3 | mutacje bez Origin | undocumented exposure | Dostęp (Generic) | undocumented | R-15, Q-05 | dwie z czterech mutacji nie sprawdzają Origin/Content-Type | `rg "context.url.origin" src/pages/api` zwraca wszystkie handlery POST/DELETE lub decyzja o poleganiu na ochronie frameworka jest zapisana |
| 4 | odsłonięcie przed oceną | policy | Harmonogram powtórek (Core) | declared | R-07 | reguła tylko po stronie klienta | decyzja, że reguła jest czysto UX (zapisana) albo `POST /api/flashcards/rate` odrzuca ocenę bez odsłonięcia |
| 5 | selekcja propozycji | aggregate candidate | Generowanie (Core) | declared | R-13, D-08, Q-06 | wykluczenie propozycji to wyłącznie stan klienta; domyślne zaznaczenie nieudokumentowane | decyzja o domyślnym zaznaczeniu jest w PRD, a `POST /api/flashcards` zapisuje tylko to, co przyszło (zapisane jako reguła) |

**#1:** Stan harmonogramu karty jest Core i dotyka wprost wartości produktu (powtórki). Wymóg z test-planu (2026-12-02) mówi „serwer odrzuca termin klienta", a migracja z 2026-11-29 świadomie zostawia stan zapisywalny przez właściciela i test to utrwala (D-01). Zanim ktokolwiek zmieni kod, trzeba rozstrzygnąć, która strona jest zamierzona (Q-01).

## Questions

| id | question | who can answer | unblocks |
| --- | --- | --- | --- |
| Q-01 | Czy właściciel ma mieć możliwość ustawiania `due_at`, `interval_days`, `ease_factor`, `repetitions` bezpośrednio przez Data API (migracja: „documented decision"), czy obowiązuje test-plan.md:57 („serwer odrzuca termin podany przez klienta")? | product owner | D-01, R-01, R-03, ranking #1 |
| Q-02 | Jakiej nazwy używamy dla oceny w kodzie: `rate`, `grade` czy „ocena"? | product owner | D-07 |
| Q-03 | Czy dostawca modelu lub Cloudflare ma limit wywołań, który chroni `/api/flashcards/generate`? | operator | R-14, ranking #2 |
| Q-04 | Jaki to klucz (`SUPABASE_KEY`) i jaka jest produkcyjna konfiguracja Supabase (min. hasło, potwierdzenie e-maila)? | operator / właściciel infrastruktury | R-08, reguła hasła |
| Q-05 | Czy ochrona frameworka przed CSRF obejmuje `POST /api/flashcards` i `POST /generate`? | właściciel aplikacji | R-15, ranking #3 |
| Q-06 | Czy propozycje mają być domyślnie zaznaczone (kod: tak)? | product owner | D-08, R-13 |

## Unknowns and limitations

- Cele produktu pochodzą z PRD v1; PRD v2 ma tylko cele zmiany; kryteria Secondary i NFR powtórek to `# TODO` (prd-v2.md:41, :101-102).
- Z 12 folderów `archive/` w całości przeczytano 7 plan-briefów i fragmenty 2 planów; pozostałe pięć (ui-tokens, test-plan-refresh, error-reporting-helper, auth-observability, reduce-worker-cpu), wszystkie `research.md`/`reviews/`, 3 audyty observability i dokumenty stosu (tech-stack, infrastructure, health-check, deploy-plan) tylko po tytułach lub grepem.
- Kod: `signin.ts`, `signout.ts`, `SignUpForm.tsx`, `FlashcardList.tsx`, `FlashcardGeneratorView.tsx` przejrzane głównie grepem po etykietach; `tests/e2e/*`, `scripts/smoke.mjs` i pełne treści testów integracyjnych nieczytane.
- Czy zapisane fiszki da się edytować: w trasach brak `PATCH`/`PUT`, dokumenty: „editing saved cards" jest poza zakresem (archive/2026-11-24-delete-flashcards/plan-brief.md:30). Nie jest to wymóg, więc nie ma wiersza drift.
- Strefa czasowa „dnia" powtórki nie jest decyzją produktową (terminy „co do sekundy", rate/plan.md:33).
- Konfiguracja produkcyjna Supabase i limity po stronie dostawców leżą poza repozytorium (Q-03, Q-04).
