# Test Plan

> Phased test rollout for this project. Strategy is frozen at the top
> (§1–§5); cookbook patterns at the bottom (§6) fill in as phases ship.
> Read before writing any new test.
>
> Refresh: re-run `/10x-test-plan --refresh` when stale (see §8).
>
> Last updated: 2026-12-02

## 1. Strategy

Tests follow three non-negotiable principles for this project:

1. **Cost × signal.** The cheapest test that gives a real signal for the
   risk wins. Do not promote to e2e because e2e "feels safer." Do not put a
   vision model on top of a deterministic visual diff that already catches
   the regression.
2. **User concerns are first-class evidence.** Risks anchored in "<the
   team is worried about X, and the failure would surface somewhere in
   <area>>" carry the same weight as PRD lines or hot-spot data.
3. **Risks are scenarios, not code locations.** This plan documents *what
   could fail* and *why we believe it's likely* — drawn from documents,
   interview, and codebase *signal* (churn, structure, test base). It does
   NOT claim to know which line owns the failure. That knowledge is
   produced by `/10x-research` during each rollout phase. If the plan and
   research disagree about where the failure lives, research is the
   ground truth.

Hot-spot scope used for likelihood weighting: `src/`, `supabase/migrations/`, `scripts/` (30 days, 30 commits; docs, archive, build output excluded).

## 2. Risk Map

The top failure scenarios this project must protect against, ordered by
risk = impact × likelihood. Risks are failure scenarios in user / business
terms, not test names. The Source column cites the *evidence that surfaced
this risk* — never a specific file as "where the failure lives" (that is
research's job, see §1 principle #3).

| # | Risk (failure scenario) | Impact | Likelihood | Source (evidence — not anchor) |
|---|-------------------------|--------|------------|--------------------------------|
| 1 | Po zmianie RLS lub migracji użytkownik widzi albo modyfikuje fiszki innego konta | High | Medium | PRD Guardrails (izolacja danych); interview Q1; hot-spot dir `supabase/migrations/` (5 commits/30d) |
| 2 | Migracja działa lokalnie, a na hostowanym Supabase zapis lub lista fiszek kończy się `permission denied` | High | High | interview 2026-12-02 Q1, Q3, Q4; `lessons.md` (incydent na produkcji); hot-spot dir `supabase/migrations/` (5 commits/30d) |
| 3 | Ocena fiszki daje błędny termin następnej powtórki: fiszka znika na tygodnie albo wraca w kółko | High | High | interview Q3; prd-v2 (reguła SM-2, FR-011); roadmap S-08 Unknowns (pominięte dni, algorytm); hot-spot dir `src/lib/services/` (6 commits/30d) |
| 4 | Klient ustawia termin powtórki lub ocenia i kasuje fiszkę cudzego konta (autoryzacja własności, IDOR) | High | Medium | roadmap S-08 Unknowns (termin zapisywalny przez klienta); roadmap S-07 Risk; hot-spot dir `src/pages/api/flashcards/` (6 commits/30d) |
| 5 | Błąd modelu AI (503 obu modeli, śmieciowa odpowiedź) gubi wklejony tekst albo UI pokazuje to jako sukces | Medium | Medium | PRD Guardrails (tekst nie ginie); roadmap S-02 Risk; tech-stack.md (pojedynczy krótki request na edge); hot-spot dirs `src/lib/services/` (6), `src/components/` (13) |
| 6 | Tekst ponad limit 5000 znaków albo masowe wywołania generowania wyczerpują budżet modelu, bo serwer ufa klientowi | Medium | Medium | PRD NFR (limit długości, ochrona budżetu); abuse lens (zasób kosztowny) |
| 7 | Wylogowany użytkownik wchodzi na chronione widoki lub endpointy po zmianie auth/middleware | High | Low | PRD FR-001 i Access Control; hot-spot dir `src/components/auth/` (1 commit/30d) |

### Risk Response Guidance

| Risk | What would prove protection | Must challenge | Context `/10x-research` must ground | Likely cheapest layer | Anti-pattern to avoid |
|------|-----------------------------|----------------|--------------------------------------|-----------------------|-----------------------|
| #1 | Konto B nie widzi, nie zmienia i nie kasuje fiszek konta A żadną ścieżką (lista, zapis, ocena, usuwanie) | „Polityka RLS istnieje, więc izolacja działa" | tabele i polityki per operacja i rola; jak tworzyć dwie tożsamości testowe lokalnie | integration na lokalnym Supabase z dwoma kontami | test z jednym kontem; asercja skopiowana z definicji polityki |
| #2 | Każda tabela ma uprawnienia potrzebne rolom aplikacji także na hostowanym projekcie | „Zielone lokalnie znaczy zielone na produkcji" | jak odczytać uprawnienia hostowanego projektu bez ruszania danych; różnice domyślnych uprawnień lokalnego i hostowanego Supabase | kontrola w bramce: migracje vs katalog uprawnień | zakładanie, że domyślne uprawnienia lokalne są takie same jak hostowane |
| #3 | Dla każdej oceny termin jest zgodny z regułą SM-2 z niezależnego źródła, także na granicach (pierwsza ocena, najniższa ocena, długi odstęp, pominięte dni) | „Test odtwarza wzór z kodu" (problem wyroczni) | gdzie liczony jest termin; co jest zapisywane; istniejące pokrycie w `test:scheduler` i jego źródło wyroczni (czy literały w `scripts/test-scheduler.mjs` pochodzą z niezależnego źródła SM-2 — niepotwierdzone w odświeżeniu 2026-12-02; pominięte dni nie mają przypadku) | unit / property na czystej logice planowania | oczekiwana wartość policzona tym samym kodem; tylko happy path |
| #4 | Serwer odrzuca termin podany przez klienta oraz oceny i kasowania cudzych fiszek | „Zalogowany znaczy uprawniony do tego zasobu" | co przyjmuje endpoint oceny; kto ustala termin; sprawdzanie własności | integration endpointu z dwoma kontami | testowanie wyłącznie z własnym kontem |
| #5 | Po błędzie modelu tekst źródłowy zostaje i można ponowić; błąd jest widoczny i nie udaje sukcesu | „Status 200 znaczy sukces" | granica wywołania LLM; mapowanie błędów; kształt odpowiedzi; zachowanie przy 503 obu modeli | integration z podstawionym dostawcą modelu | mockowanie wnętrzności zamiast granicy zewnętrznej |
| #6 | Serwer odrzuca za długi tekst, zanim dojdzie do modelu, niezależnie od klienta | „Walidacja w formularzu wystarcza" | gdzie serwer waliduje wejście; czy istnieje jakikolwiek limit częstości | integration endpointu | test tylko z pozycji UI |
| #7 | Brak sesji daje przekierowanie lub 401 na każdej chronionej trasie i endpoincie | „Logowanie działa, więc trasy są chronione" | lista tras chronionych; zachowanie middleware dla stron i API | integration lub smoke na liście tras | e2e tam, gdzie wystarczy integration |

## 3. Phased Rollout

Each row is a discrete rollout phase that will open its own change folder
via `/10x-new`. Status moves left-to-right through the values below; the
orchestrator updates Status as artifacts appear on disk.

| # | Phase name | Goal (one line) | Risks covered | Test types | Status | Change folder |
|---|------------|-----------------|---------------|------------|--------|---------------|
| 1 | Runner + izolacja i autoryzacja | Zainicjować runner i udowodnić, że konto B nie dotyka danych konta A, a brak sesji nie daje dostępu | #1, #4, #7 | integration (lokalny Supabase, dwa konta) | complete | context/archive/2026-11-30-testing-isolation-and-authorization/ |
| 2 | Bramka parytetu migracji | Wymusić w CI, że każda tabela tworzona w `supabase/migrations/` ma `GRANT` dla ról aplikacji (grant w tej lub późniejszej migracji dozwolony) | #2 | gate (statyczna kontrola migracji, bez sekretów) | not started | — |
| 3 | Reguła planowania powtórek | Udowodnić poprawny termin po każdej ocenie z niezależnej wyroczni, także na granicach | #3 | unit / property | not started | — |
| 4 | Granice generowania | Udowodnić, że po błędzie modelu tekst nie ginie, a za długie wejście jest odrzucane po stronie serwera | #5, #6 | integration (podstawiony dostawca modelu) | not started | — |
| 5 | Wpięcie testów w CI | Podłączyć testy z faz 3–4 do CI (faza 1 i skrypt scheduler są już wpięte) | cross-cutting | gates | not started | — |

Faza 3 — stan na 2026-12-30: ryzyko #3 jest pokryte częściowo. `npm run test:scheduler` (`scripts/test-scheduler.mjs`, wpięty w CI) sprawdza terminy dla czterech ocen, pierwszą powtórkę, dolny i górny limit łatwości oraz limit odstępu. Fazy nie uruchomiono: brakuje przypadku pominiętych dni i potwierdzenia, że oczekiwane wartości pochodzą z niezależnego źródła SM-2.

AI-native layer is not included: deterministic tests cover every top risk, and LLM-based card-quality review has no cost × signal justification yet.

## 4. Stack

Test base profile: **Vitest (integration) + własne skrypty Node** — runner Vitest skonfigurowany w `vitest.config.ts` obejmuje wyłącznie `tests/integration/`; poza nim istnieją własne skrypty Node (`smoke`, `test-scheduler`). Dawny skrypt `test-rls` został zastąpiony zestawem Vitest (`npm run test:integration`).

| Layer | Tool | Version | Notes |
|-------|------|---------|-------|
| unit + integration | Vitest (środowisko node, testy HTTP + Data API), `npm run test:integration` | 5.1.2 (checked: 2026-11-30) | działa na Node 26 / Vite 8 / TS 6; zestaw w `tests/integration/`, wymaga lokalnego Supabase i działającego serwera; testy jednostkowe czystej logiki (Phase 3) dołączą do tego runnera lub zostaną w `test:scheduler` |
| API mocking | none yet — see Phase 4 | — | mockować tylko granicę zewnętrzną (dostawca LLM) |
| e2e | none yet | — | awansować tylko, gdy żadna tańsza warstwa nie pokrywa ryzyka |
| smoke | custom Node script, run in CI against local Supabase | — | istnieje; zostaje jako bramka środowiskowa |
| RLS check | Vitest (`tests/integration/rls-isolation.test.ts`), `npm run test:integration` | Vitest 5.1.2 | przeniesiony ze skryptu `test-rls` do zestawu Vitest (Phase 1) |

**Stack grounding tools (current session):**
- Docs: Context7 — dostępny, niewykorzystany na etapie strategii; użyć w Phase 1 dla runnera; checked: 2026-11-30
- Search: Exa — dostępna, niewykorzystana; checked: 2026-11-30
- Runtime/browser: Playwright MCP — not available in current session; `claude-in-chrome` dostępne, not used; checked: 2026-11-30
- Provider/platform: Supabase (CLI) i Cloudflare (wymaga uwierzytelnienia) — istotne dla bramki parytetu uprawnień (Phase 2); not used; checked: 2026-11-30

## 5. Quality Gates

| Gate | Where | Required? | Catches |
|------|-------|-----------|---------|
| lint + typecheck | local + CI | required (wired) | syntactic / type drift |
| scheduler script | CI | required (wired) | podstawowe regresje terminów; zakres do oceny w §3 Phase 3 |
| smoke against local Supabase | CI | required (wired) | zepsuty build i podstawowe ścieżki |
| unit + integration | local + CI (job `smoke`, po `npm run smoke`) | required (wired, §3 Phase 1) | isolation and authorization regressions (ryzyka #1, #4, #7); logika planowania zostaje w `test:scheduler` do §3 Phase 3 |
| migration privilege parity | CI before deploy | required after §3 Phase 2 | `permission denied` na hostowanym Supabase; kontrola statyczna nie widzi dryfu uprawnień wprowadzonego poza migracjami — zapytanie katalogowe (`supabase db query --linked`) zostaje ręcznym krokiem przed wdrożeniem, zatwierdzanym przez człowieka |
| e2e on critical flows | CI on PR | optional | tylko gdy integration nie pokrywa ryzyka |

## 6. Cookbook Patterns

How to add new tests in this project. Each sub-section is filled in once
the relevant rollout phase ships; before that, the sub-section reads
"TBD — see §3 Phase <N>."

### 6.1 Adding a unit test

- TBD — see §3 Phase 3 (wzorzec: test reguły planowania z niezależną wyrocznią).

### 6.2 Adding an integration test

Wzorzec: test integracyjny, który działa na prawdziwym lokalnym Supabase i
prawdziwym serwerze aplikacji (bez mockowania), z dwoma kontami testowymi.

- **Gdzie**: `tests/integration/<temat>.test.ts` (Vitest zbiera tylko
  `tests/integration/**/*.test.ts`). Wspólny kod w `tests/integration/helpers/`:
  `env.ts` (konfiguracja i guard lokalności), `http.ts` (`createHttpClient`),
  `accounts.ts` (`createAccount`). `global-setup.ts` przerywa cały przebieg
  z czytelnym komunikatem, gdy Supabase albo `BASE_URL` jest nieosiągalny.
- **Uruchomienie**: `npm run test:integration` (jeden plik:
  `npx vitest run tests/integration/<plik>.test.ts`). Wymaga lokalnego Supabase
  (`npx supabase start`), działającego serwera aplikacji
  (`npm run dev` albo `npm run preview`) i `SUPABASE_URL` / `SUPABASE_KEY`
  w środowisku lub w `.dev.vars`; `BASE_URL` (absolutny URL) domyślnie
  `http://localhost:4321`. Szczegóły i uwagi o `.dev.vars` wskazującym na
  hostowany projekt: sekcja „Integration tests" w `README.md`.
- **Dwa konta**: w `beforeAll` utwórz `a` i `b` przez
  `createAccount("<etykieta>")`. Każde konto ma `http` (klient z cookie jar,
  zalogowany przez `/api/auth/signin`) do wywołań endpointów oraz `db`
  (zalogowany klient supabase-js, podlega RLS) do asercji bezpośrednio na
  bazie. Konta mają unikalne e-maile; nie zakładaj świeżej bazy ani kolejności
  wierszy. Trzymaj kilka kont na plik (tworzenie konta kosztuje wywołanie
  auth).
- **Dane i sprzątanie**: karty twórz jako właściciel przez `db`, oznacz
  unikalnym markerem w `front` (np. `` `[moj-test ${Date.now()}]` ``), od razu
  zarejestruj `owner.trackCards(id)` i w `afterAll` wywołaj `cleanup()` na obu
  kontach (usuwa śledzone karty jako właściciel). Konta nie są usuwane
  (lokalna baza jest jednorazowa). Nie używaj klucza service-role.
- **Asercje**: tylko obserwowalne wyniki (kod błędu albo zero zmienionych
  wierszy), a po operacji odczytaj wiersz ponownie jako jego właściciel
  (`db`) zamiast ufać odpowiedzi API ani tekstowi polityki RLS. Dla każdego
  testu „odmowy" dodaj kontrolę pozytywną (właściciel może), żeby test nie
  był pusty.
- **Guard lokalności**: zestaw tworzy konta i dane, więc `env.ts` odmawia
  uruchomienia, gdy host `SUPABASE_URL` lub `BASE_URL` nie jest `localhost`,
  `127.0.0.1` ani `[::1]`. Nie obchodź tego guardu.
- **Testy odniesienia**: `tests/integration/rls-isolation.test.ts` (izolacja
  na poziomie bazy, Data API: konto B kontra wiersz konta A, anon);
  `tests/integration/route-protection.test.ts` (wzorzec bez kont: anonimowy
  klient HTTP i tabele `it.each`, plus kontrola pozytywna z kontem).

### 6.3 Adding an e2e test

- TBD — not scheduled; promote only if no cheaper layer covers the risk.

### 6.4 Adding a test for a new API endpoint

**Autoryzacja własności zasobu (gotowe, §3 Phase 1)** — wzorzec dla każdego
nowego endpointu, który przyjmuje identyfikator zasobu. Test technicznie
opiera się na §6.2 (te same helpery, dwa konta, cleanup, polecenie
`npm run test:integration`). Błąd modelu i walidacja wejścia: TBD — see §3
Phase 4.

Dla nowego endpointu dodaj w `tests/integration/` (np. w nowym `describe`
w pliku odniesienia):

1. **Brak sesji**: anonimowy klient dostaje 401 (API) albo 302 na
   `/auth/signin` (strona). Dopisz trasę do tabel w
   `tests/integration/route-protection.test.ts`.
2. **Obcy zasób**: konto A tworzy zasób przez `a.db`, konto B woła endpoint
   z identyfikatorem A przez `b.http.request(...)`. Oczekiwane: ten sam status
   i to samo ciało co dla losowego, nieistniejącego identyfikatora (obcy i
   brakujący są nie do odróżnienia; asercja porównuje te dwie odpowiedzi
   między sobą, a nie tylko z literałem), a następnie odczyt zasobu przez
   `a.db` pokazuje go bez zmian.
3. **Operacje mieszane**: dla endpointów wsadowych wywołaj z listą
   `[zasób B, zasób A]` i sprawdź, że zmieniono wyłącznie zasób B
   (odczyt kontrolny jako każdy z właścicieli).
4. **Pola od klienta**: wyślij dodatkowe klucze (`user_id` innego konta,
   terminy, liczniki) i sprawdź odczytem jako właściciel, że zapisane są
   wartości serwera/domyślne, a nic nie trafiło do drugiego konta.
5. **Kontrole pozytywne**: właściciel może wykonać tę samą operację
   (rate, delete), więc testy odmowy nie są puste.

Testy odniesienia: `tests/integration/api-authorization.test.ts` (rate,
DELETE pojedynczy i mieszany, pola od klienta, kontrakt zapisu przez
właściciela) oraz `tests/integration/route-protection.test.ts` (brak sesji,
warianty URL). Jeśli nowy endpoint zwraca różne odpowiedzi dla obcego i
brakującego zasobu, to jest wyciek istnienia zasobu — zgłoś to, nie koduj
w teście.

### 6.5 Adding a test for a new migration

- TBD — see §3 Phase 2 (wzorzec: parytet uprawnień migracji).

### 6.6 Per-rollout-phase notes

(Appended after each phase lands.)

#### §3 Phase 1 — Runner + izolacja i autoryzacja (complete, 2026-11-30)

- **Zakres lokalny**: zestaw działa wyłącznie na lokalnym stosie (lokalny
  Supabase + serwer aplikacji); guard odrzuca hosta innego niż
  `localhost` / `127.0.0.1` / `[::1]` zarówno dla `SUPABASE_URL`, jak i
  `BASE_URL`. Tryb zdalny świadomie nie istnieje. Parytet z hostowanym
  projektem to zakres §3 Phase 2 (ryzyko #2). W CI zestaw działa w jobie
  `smoke` po `npm run smoke`, na tym samym lokalnym Supabase i podglądzie
  produkcyjnym.
- **Przypięte kontrakty** (zmiana któregokolwiek ma być świadomą decyzją):
  - Właściciel może zapisać `due_at` i `interval_days` bezpośrednio przez
    Data API (udokumentowana decyzja migracji review-state); testowany jako
    `CONTRACT` w `api-authorization.test.ts`. Klient nie ustawia `user_id`
    ani `due_at` przez endpointy (nadmiarowe klucze są ignorowane).
  - Obcy i nieistniejący identyfikator dają 404 z identycznym ciałem
    (`Nie znaleziono fiszki.`); DELETE z listą mieszaną zwraca 200 i usuwa
    tylko własne karty.
  - Wyniki anon (SELECT/UPDATE/DELETE/INSERT na `public.flashcards`):
    lokalnie SELECT, UPDATE i DELETE zwracają pustą odpowiedź / 200 bez
    zmienionych wierszy, a INSERT kończy się błędem 42501; na hostowanym
    projekcie oczekiwane jest 42501 dla wszystkich czterech. Testy
    przypinają zachowanie lokalne; rozbieżność to temat ryzyka #2 /
    §3 Phase 2.
- **Cookbook**: wypełnione §6.2 i §6.4 (część autoryzacji własności).

## 7. What We Deliberately Don't Test

Exclusions agreed during the rollout (Phase 2 interview, Q5). Future
contributors should respect these unless the underlying assumption changes.

- **Style i wygląd UI** — `check:ui` już pilnuje tokenów. Re-evaluate if the check is removed or the token system changes. (Source: Phase 2 interview Q5.)
- **Komponenty shadcn w `src/components/ui/`** — kod zewnętrzny, wygenerowany przez CLI. Re-evaluate if komponenty są modyfikowane lokalnie z logiką. (Source: derived from interview Q5 and CLAUDE.md conventions.)

## 8. Freshness Ledger

- Strategy (§1–§5) last reviewed: 2026-12-02
- Stack versions last verified: 2026-11-30 (Vitest 5.1.2, checked: 2026-11-30)
- AI-native tool references last verified: 2026-11-30 (brak)

Refresh (`/10x-test-plan --refresh`) when:

- a new top-3 risk surfaces from the roadmap or archive,
- a recommended tool's `checked:` date is older than three months,
- the project's tech stack changes (new framework, new test runner),
- §7 negative-space no longer matches what the team believes.
