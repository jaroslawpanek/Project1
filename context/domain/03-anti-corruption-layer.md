---
title: "Plan refaktoru: Anti-Corruption Layer wokół Supabase (tożsamość + magazyn fiszek)"
created: 2026-12-11
type: refactor-plan
---

# Plan refaktoru: ACL wokół Supabase

Produkt tego dokumentu to plan. Kod produkcyjny nie jest zmieniany; zmiana przejdzie później przez `/10x-plan` → `/10x-implement`. Cytaty `plik:linia` zweryfikowano w kodzie 2026-12-11 (HEAD `de62315`). Terminy pochodzą z `context/domain/glossary.md`. Dokument uzupełnia `02-invariant-aggregate-refactor.md` (agregat `CardSchedule`): tam reguła, tu granica z zewnętrzną zależnością.

## Krok 0. Kontekst

**Dokumenty.** `README.md`, `context/foundation/tech-stack.md`, `prd.md`, `prd-v2.md`, `deploy-plan.md`, `domain-distillation.md`, `02-invariant-aggregate-refactor.md`. Żaden z nich nie deklaruje wprost wymienialności Supabase ani dostawcy LLM (przeszukano grepem: `wymienial`, `swap`, `provider-agnostic`, `abstract`, `decoupl`, `adapter` w `context/` i `README.md`; trafienia dotyczyły tylko zarchiwizowanego planu usuwania i komentarza w generatorze). Najbliższe deklaracje to:

- `tech-stack.md:24`: „Supabase row-level security maps directly onto the guardrail that one user's flashcards are never visible to another" (Supabase jest świadomym wyborem, nie tymczasowym).
- `astro.config.mjs:36`: klucz dostawcy LLM nazwany generycznie `LLM_API_KEY`, choć kod jest na stałe związany z Gemini (patrz kandydat #2).

**Stack.** Astro 7 + React 19 na Cloudflare Workers, TypeScript, zod 4, Supabase (Postgres + RLS + GoTrue), Gemini przez `fetch`.

**Zależności zewnętrzne (`package.json`) i czy przeciekają:**

| Zależność | Gdzie importowana | Przecieka? |
| --- | --- | --- |
| `@supabase/ssr`, `@supabase/supabase-js` | `src/lib/supabase.ts:1`, `src/env.d.ts:3`; w testach `tests/integration/helpers/accounts.ts:1`, `rls-isolation.test.ts:1` | **tak** (kandydat #1) |
| Gemini (REST, bez pakietu) | `src/lib/services/flashcard-generator.ts` | częściowo (kandydat #2) |
| `zod` | handlery, serwis generatora | nie: biblioteka walidacji, nie granica systemowa |
| `lucide-react`, `@radix-ui/*`, `clsx`, `tailwind-merge`, `class-variance-authority` | tylko `src/components/**`, `src/lib/utils.ts` | nie: jedna warstwa (UI) |
| `@astrojs/*`, `astro` | framework, to „ramy", nie zależność domenowa | poza zakresem |

**Warstwy:** UI (`src/components/**`), strony SSR (`src/pages/**/*.astro`), API (`src/pages/api/**`), middleware (`src/middleware.ts`), serwisy (`src/lib/services/`), helpery (`src/lib/*.ts`), typy (`src/types.ts`), baza (`supabase/migrations/`).

## Krok 1. Przeciekające zależności i kto je zna

### Kandydat #1: Supabase

Lista wszystkich plików, które dziś znają Supabase (pakiet, jego obiekty, jego kontrakt błędów albo jego konwencje):

| # | Plik:linia | Co zna | Warstwa |
| --- | --- | --- | --- |
| 1 | `src/lib/supabase.ts:1` | `createServerClient`, `parseCookieHeader` z `@supabase/ssr`; zmienne `SUPABASE_URL/KEY` (`:3`) | helper |
| 2 | `src/env.d.ts:3` | typ `User` z `@supabase/supabase-js` w kontrakcie `App.Locals` | typy globalne |
| 3 | `src/middleware.ts:3,12,18,27` | `createClient`, `supabase.auth.getUser()`, kształt `{data:{user},error}` | middleware |
| 4 | `src/pages/api/auth/signin.ts:3,16,20,24` | `auth.signInWithPassword`, `error.message` | API |
| 5 | `src/pages/api/auth/signup.ts:3,16,20,24` | `auth.signUp`, `error.message` | API |
| 6 | `src/pages/api/auth/signout.ts:2,5,7` | `auth.signOut` | API |
| 7 | `src/pages/api/flashcards/index.ts:4,42,48,79,86` | `.from("flashcards").insert/.delete().in().select()` | API |
| 8 | `src/pages/api/flashcards/rate.ts:4,16-27,54,60-64,98-108` | `.from().select().maybeSingle()`, `.update().eq().eq().select()`, kolumny snake_case, `numeric` jako number lub string | API |
| 9 | `src/pages/dashboard/flashcards.astro:5,8-11,13` | `.from().select().order()`, sztuczny obiekt błędu | SSR |
| 10 | `src/pages/dashboard/review.astro:5,9,13,15-22,28-37,42` | `.lte/.gt/.order/.limit`, kolumna `due_at`, sztuczny obiekt błędu, zawężanie wyniku | SSR |
| 11 | `src/lib/config-status.ts:1,13-16` | `SUPABASE_URL/KEY`, nazwa „Supabase" w komunikacie dla użytkownika | helper → Layout |
| 12 | `src/lib/report-error.ts:5,86-99` | wiedza o błędach PostgREST (`details`, `hint`) i GoTrue (`AuthSessionMissingError`, `invalid_api_key`, `no_api_key`) | helper |
| 13 | `src/components/Topbar.astro:2,8`, `src/pages/dashboard.astro:6,10` | czytają `Astro.locals.user.email`, czyli pole obiektu `User` Supabase | UI/SSR |
| 14 | `astro.config.mjs:34-35`, `.env.example:1-2` | nazwy sekretów | konfiguracja |
| 15 | `tests/integration/helpers/accounts.ts:1,23`, `rls-isolation.test.ts:1,28`, `api-authorization.test.ts:27,37,202`, `global-setup.ts`, `helpers/env.ts` | klient `supabase-js` jako czarna skrzynka | testy |

Sygnały z listy zadania:

- **Ten sam pakiet w wielu warstwach:** middleware, API, SSR, typy globalne, helper błędów (poz. 1-12).
- **Zduplikowana rekonstrukcja:** sztuczny obiekt błędu `{ data: null, error: { message: "Supabase is not configured" } }` w dwóch miejscach (`review.astro:13`, `flashcards.astro:11`); trzy kopie komunikatu „not configured" w auth (`signin.ts:18`, `signup.ts:18`) i store; zawężanie wiersza harmonogramu osobno w `rate.ts:17-27` i `review.astro:36-37`.
- **Typy biblioteki w kontrakcie:** `App.Locals.user: User` (`env.d.ts:3`), czytany przez UI (`Topbar.astro:8`).
- **Wołanie SDK po obu stronach granicy klient/serwer:** brak. W `src/components/**` nie ma importu `@supabase/*` (grep po `src/components` pusty), a w `dist/client` nie znaleziono słowa „supabase" (stan buildu z dnia analizy; źródła komponentów potwierdzają to niezależnie od buildu). Przeciek do bundla klienta **nie występuje**.
- **Przeciek kontraktu błędu do UI:** `error.message` z GoTrue trafia do query stringa (`signin.ts:24`, `signup.ts:24`), a `signin.astro:5` czyta go do `SignInForm serverError` (`SignInForm.tsx:9`). To obcy, angielski tekst, który nie jest stabilny (patrz krok 5).

Liczba: **9 punktów wywołania `createClient` w 8 plikach** (`middleware.ts:12`, `signin.ts:16`, `signup.ts:16`, `signout.ts:5`, `index.ts:42`, `index.ts:79`, `rate.ts:54`, `flashcards.astro:8`, `review.astro:9`); nazwa tabeli `"flashcards"` jako literał w 7 miejscach (`index.ts:48,86`, `rate.ts:61,99`, `flashcards.astro:10`, `review.astro:17,30`).

### Kandydat #2: Gemini

| Plik:linia | Co zna |
| --- | --- |
| `src/lib/services/flashcard-generator.ts:8-12` | nazwy modeli, URL `generativelanguage.googleapis.com` |
| `flashcard-generator.ts:63-84` | nagłówek `x-goog-api-key`, `systemInstruction`, `generationConfig.responseSchema` z typami `"OBJECT"/"STRING"` |
| `flashcard-generator.ts:35-39, 99-100` | kształt odpowiedzi `candidates[].content.parts[].text` |
| `flashcard-generator.ts:14-15, 96` | semantyka statusów 429/5xx jako „spróbuj następny model" |
| `src/pages/api/flashcards/generate.ts:2,26,37` | tylko klucz `LLM_API_KEY` i `GenerationError`; **nie** zna kształtu Gemini |
| `context/deployment/deploy-plan.md:26,53` | dokument operacyjny |

Zależność jest zamknięta w jednym pliku serwisu; handler zna tylko port de facto (`generateFlashcards(text, key)` + `GenerationError`). Brakuje jedynie formalnego interfejsu.

## Krok 2. Klasyfikacja i wybór #1

Skala 1-3 (3 = najgorzej).

| Zależność | (a) warstwy/pliki | (b) ryzyko/koszt wymiany dziś | (c) rozjazd intencja-vs-kod | Suma |
| --- | --- | --- | --- | --- |
| **Supabase** | **3**: 5 warstw, 8 plików runtime z `createClient`, plus typ globalny i UI | **3**: wymiana klienta lub dostawcy tożsamości dotyka każdej trasy, obu stron SSR, middleware i typu `User` czytanego przez UI; zapytania i nazwy kolumn są w handlerach | **2**: brak deklaracji „wymienialne", ale `02-invariant-aggregate-refactor.md:176-184` już zakłada `CardScheduleRepository`, a `rate.ts:16` sam przyznaje „The Supabase client is untyped" (kod wie, że granica jest dziurawa) | **8** |
| Gemini | 1: jeden plik serwisu (+ klucz w handlerze) | 1: wymiana = przepisanie jednego pliku z testem kontraktu | **2**: nazwa `LLM_API_KEY` (`astro.config.mjs:36`) obiecuje neutralność, kod jest na sztywno Gemini; `deploy-plan.md:53` zapisuje to jako wybór dostawcy | 4 |

**Wybór #1: Supabase.** Uzasadnienie: największa liczba warstw (a) i największy koszt wymiany (b); oś (c) jest umiarkowana, bo dokumenty nie deklarują wymienialności (zapisuję to wprost, bez naciągania). Gemini jest już prawie warstwą ACL (jeden plik, brak przecieku do handlera), więc dostaje tylko drobne domknięcie w fazie 6.

Zastrzeżenie, które zmienia obietnicę refaktoru: Supabase to nie tylko biblioteka, ale też **granica bezpieczeństwa** (RLS jest strażnikiem własności danych, `domain-distillation.md` R-08; `tech-stack.md:24`). ACL izoluje **klienta i kształt API**, nie semantykę Postgresa. Wymiana klienta `@supabase/*` albo hostingu Postgresa zmienia tylko adapter. Wymiana dostawcy tożsamości wymaga dodatkowo migracji danych, bo kolumna `user_id` ma `default auth.uid()` (`supabase/migrations/20261123120000_create_flashcards.sql:10`): to poza zakresem ACL.

## Krok 3. Diagnoza

### Duplikacja (cytaty)

1. **Gate „klient istnieje" ×9**, za każdym razem inaczej:
   - 500 z komunikatem po polsku: `index.ts:43-45`, `index.ts:80-82`, `rate.ts:55-57`.
   - Redirect z angielskim tekstem: `signin.ts:17-18`, `signup.ts:17-18`.
   - Pomięcie wywołania: `signout.ts:6`, `middleware.ts:14`.
   - Sztuczny obiekt błędu: `flashcards.astro:11`, `review.astro:13`.
2. **Dwa niezależne zawężenia tego samego wiersza:** `rate.ts:17-27` (zod, z obsługą `ease_factor` jako number lub string) i `review.astro:36-37` (`typeof firstDue === "string"`). Doc 02 przenosi pierwsze do `CardSchedule.rehydrate` (`02-...md:151`), ale sygnatura `rehydrate(row: { due_at: string; interval_days: number; … })` **wciąga snake_case kolumn Supabase do domeny**. To jest przeciek, który ten plan zamyka (patrz krok 4).
3. **Wiedza o błędach dostawcy w „generycznym" helperze:** `report-error.ts:86-99` zna `AuthSessionMissingError`, statusy 401/403 i kody `invalid_api_key`/`no_api_key` GoTrue; `report-error.ts:5` zna pola `details`/`hint` PostgREST. Plik deklaruje, że jest wolny od importów (`report-error.ts:1-3`), ale wiedza o Supabase jest w nim zaszyta.
4. **Kontrakt wire przecieka tekstem dostawcy:** `signin.ts:24`, `signup.ts:24` (`error.message` → URL → `SignInForm`).
5. **Typ biblioteki w kontrakcie globalnym:** `env.d.ts:3` (`User`); UI czyta `user.email` (`Topbar.astro:8`, `dashboard.astro:10`), `report-error.ts:149` czyta `user.id`. Faktycznie używane są dwa pola, a kontrakt obiecuje cały `User`.

### Intencja a kod

Nie ma cytatu deklarującego wymienialność Supabase, więc **nie twierdzę rozjazdu dokument-kod**. Rozjazd jest wewnętrzny, między kodem a własnymi komentarzami: `rate.ts:16` („The Supabase client is untyped, so the scheduling columns are narrowed at runtime") oraz `review.astro:36` („The client is untyped (no generated Database types), so narrow the selected column at runtime") pokazują, że autorzy kompensują brak typów w trzech miejscach zamiast w jednym. Drugi rozjazd (Gemini): `LLM_API_KEY` neutralne, `flashcard-generator.ts:12,63` na stałe Gemini.

### Co jest groźne, a czego nie ma

- Biblioteka serwerowa w bundlu klienta: **nie** (zweryfikowane wyżej).
- Zależność od sekretu po stronie serwera: tak, `astro:env/server` (`supabase.ts:3`, `config-status.ts:1`); klucz jest anon (README.md:126), RLS jest granicą. To jest właściwe i nie jest przeciekiem.
- Najgroźniejszy realny skutek dzisiejszej struktury: handler `rate.ts` jednocześnie realizuje regułę domeny, zna kolumny i obsługuje błędy dostawcy, więc każda zmiana któregokolwiek z trzech tych aspektów dotyka tego samego pliku. To ten sam węzeł co `02-...md`.

## Krok 4. Projekt ACL

### Układ katalogów (konwencja: serwisy i helpery w `src/lib/`, typy w `src/types.ts`)

```
src/types.ts                      + AuthenticatedUser (domenowe DTO, bez typów Supabase)
src/lib/ports/                    interfejsy domenowe: tylko TypeScript, zero importów runtime
  identity.ts                     IdentityPort
  flashcard-store.ts              FlashcardStore, CardScheduleRepository (z doc 02)
  errors.ts                       PortError i podklasy (NotConfigured, Unavailable, Conflict)
src/lib/adapters/supabase/        JEDYNE miejsce znające @supabase/* i SUPABASE_*
  client.ts                       dawne src/lib/supabase.ts
  flashcard-row.ts                value object FlashcardRow: mapowanie wiersz <-> domena
  supabase-identity.ts            implementacja IdentityPort
  supabase-store.ts               implementacja FlashcardStore + CardScheduleRepository
  error-map.ts                    PostgrestError/AuthError -> PortError (+ „incydent?")
  index.ts                        createPorts(headers, cookies), isConfigured()
```

### Value object: `FlashcardRow` (jedyne miejsce wiedzy o kształcie danych dostawcy)

Pozostaje wewnątrz adaptera (nie eksportowany do domeny). Zamyka przeciek z doc 02:151.

```ts
// src/lib/adapters/supabase/flashcard-row.ts
export type FlashcardRow = {            // kształt tabeli public.flashcards, snake_case
  id: string; front: string; back: string;
  due_at: string; interval_days: number;
  ease_factor: number | string;         // numeric(4,2): number lub string, decyzja niżej
  repetitions: number; created_at: string;
};

export const FlashcardRow = {
  columns: { card: "id, front, back", schedule: "id, due_at, interval_days, ease_factor, repetitions" },
  toDto(row): FlashcardDto                              // { id, front, back }
  toScheduleSnapshot(row: unknown): ScheduleSnapshot    // zod: rzuca ScheduleStateInvalid (PortError)
  toSchedulePatch(next: ScheduleSnapshot): Record<string, unknown>
  toDueDate(value: unknown): Date | null                // dawne review.astro:36-37; 'infinity' -> null
}
// ScheduleSnapshot = { cardId: string; dueAt: Date; state: ReviewState }  (ReviewState: src/types.ts:35-39)
```

Pseudokod `toScheduleSnapshot`: `parse row zod (dawne rate.ts:17-27) → { cardId: row.id, dueAt: new Date(row.due_at), state: { intervalDays: row.interval_days, easeFactor: Number(row.ease_factor), repetitions: row.repetitions } }`; błąd zod → `ScheduleStateInvalid` z samymi ścieżkami pól (zachowanie `rate.ts:73-78`: bez wartości, bo to dane użytkownika).

`CardSchedule.rehydrate` z doc 02 przyjmuje wtedy **`ScheduleSnapshot`** (typy domenowe), nie wiersz. To jedyna zmiana wymagana w doc 02.

### Porty (wąskie)

```ts
// src/lib/ports/identity.ts
export interface AuthenticatedUser { readonly id: string; readonly email: string | null }   // w src/types.ts

export type AuthFailureReason = "invalid_credentials" | "email_taken" | "weak_password" | "rate_limited" | "unavailable" | "unknown";
export type AuthResult = { ok: true } | { ok: false; reason: AuthFailureReason; incident: boolean };

export interface IdentityPort {
  currentUser(): Promise<{ user: AuthenticatedUser | null; incident?: PortFailure }>;
  signIn(credentials: { email: string; password: string }): Promise<AuthResult>;
  signUp(credentials: { email: string; password: string }): Promise<AuthResult>;
  signOut(): Promise<void>;
}

// src/lib/ports/flashcard-store.ts
export interface FlashcardStore {
  listAll(): Promise<FlashcardDto[]>;                       // „Moje fiszki", od najnowszej
  listDue(now: Date): Promise<FlashcardDto[]>;              // kolejka (glosariusz: „po terminie")
  nextDueAfter(now: Date): Promise<Date | null>;            // komunikat pustej kolejki
  saveMany(cards: FlashcardProposalDto[]): Promise<number>; // zapis; user_id ustala adapter
  deleteMany(ids: string[]): Promise<number>;               // zwraca liczbę faktycznie usuniętych
}
export interface CardScheduleRepository {                   // doc 02:176-184
  load(cardId: string): Promise<ScheduleSnapshot>;          // brak wiersza -> CardNotFoundError
  commitRating(t: { previous: ScheduleSnapshot; next: ScheduleSnapshot }): Promise<void>; // ConcurrentRatingError
}
```

Ograniczenia projektowe portów: żadnych typów z `@supabase/*`; żadnego `error: { message }` w wyniku (błędy to wyjątki `PortError` z polem `code` należącym do nas); `now` zawsze przekazywany z zewnątrz (jeden znacznik czasu na żądanie, jak w `review.astro:10` i `rate.ts:81`).

### Adapter (jedyny, który importuje bibliotekę)

```ts
// src/lib/adapters/supabase/index.ts
export function createPorts(headers: Headers, cookies: AstroCookies): {
  identity: IdentityPort; store: FlashcardStore; schedules: CardScheduleRepository;
}
export function isConfigured(): boolean            // zastępuje bezpośrednie SUPABASE_* w config-status.ts:1
```

Zachowanie przy braku konfiguracji: dziś `createClient` zwraca `null` i każdy wołający sam decyduje (9 wariantów, patrz krok 3). Po refaktorze `createPorts` zawsze zwraca porty, a metody rzucają `NotConfiguredError` (jedno miejsce, `reportErrorOnce("supabase.not_configured")` zostaje w `client.ts` jak w `supabase.ts:8`). Handlery mapują ten wyjątek na to, co dziś robią (500 „Baza danych nie jest skonfigurowana.", redirect z komunikatem), ale w jednej funkcji pomocniczej API, nie w każdym pliku osobno. Strony SSR traktują go jak dawne „brak klienta": baner błędu bez `reportError` (zachowanie komentarza `flashcards.astro:13`).

`supabase-store.ts` pseudokod (kluczowe metody):

```ts
listDue(now): client.from("flashcards").select(FlashcardRow.columns.card)
                    .lte("due_at", now.toISOString()).order("due_at").order("created_at")   // review.astro:15-22
              → map(FlashcardRow.toDto); błąd → mapStoreError()
nextDueAfter(now): ...gt("due_at", iso).order("due_at").limit(1) → FlashcardRow.toDueDate(row?.due_at)
commitRating({previous, next}): update(FlashcardRow.toSchedulePatch(next))
              .eq("id", previous.cardId).eq("due_at", previous.dueAt.toISOString()).select("id")
              → 0 wierszy => ConcurrentRatingError                                        // rate.ts:96-113
```

Uwaga o `.eq("due_at", …)`: blokada optymistyczna porównuje tekst terminu. Adapter musi przekazać dokładnie ten ciąg, który odczytał (`rate.ts:96-97` robi to dziś świadomie), więc `ScheduleSnapshot` zachowuje oryginalny ciąg `dueAtRaw` jako prywatny token adaptera (nie część domeny). Szczegół do zakodowania w fazie 3 i pokryty istniejącym testem współbieżności, o ile istnieje; do potwierdzenia w `/10x-research` (nie sprawdzono, czy test `rate` pokrywa podwójną ocenę).

`error-map.ts` pseudokod:

```ts
mapAuthError(e): AuthResult   // switch po e.code (stabilne), nigdy po e.message
  "invalid_credentials"       -> { reason: "invalid_credentials", incident: false }
  "user_already_exists"       -> "email_taken"
  "weak_password"             -> "weak_password"
  status 429 / 0 / >=500      -> incident: true   (dawne report-error.ts:86-99 przenosi się TU)
  brak code                   -> "unknown", incident: true
mapStoreError(e): PortError   // code PostgREST -> NotFound | Conflict | Unavailable; bez details/hint (jak report-error.ts:5)
```

Wartości kodów GoTrue w pseudokodzie to hipotezy robocze; faza 1 ma je zweryfikować w kodzie biblioteki i dokumentacji, zanim trafią do `switch` (nie zostały tu sprawdzone).

## Krok 5. Dowód izolacji i before/after

### Co dotyka wymiana biblioteki po refaktorze

Wymiana `@supabase/ssr`/`supabase-js` na inny klient (albo zmiana sposobu auth z `getUser` na `getClaims`) zmienia tylko:

- `src/lib/adapters/supabase/*` (adapter, jedyny katalog z importem);
- `astro.config.mjs:34-35` i `.env.example:1-2` (nazwy sekretów, jeśli zmienia się dostawca);
- testy kontraktowe adaptera (krok 6).

**Nie** dotyka: tabel i migracji (`supabase/migrations/` zostają, to Postgres), tras API (`src/pages/api/**`), stron SSR, komponentów React, `Topbar.astro`/`dashboard.astro` (dostają `AuthenticatedUser`), `report-error.ts` (traci wiedzę o GoTrue/PostgREST), `src/env.d.ts` (typ `AuthenticatedUser` zamiast `User`).

### Before/after: zduplikowane miejsca

| Miejsce dziś | Po refaktorze |
| --- | --- |
| `index.ts:42-48` + `rate.ts:54-64` + `index.ts:79-86` + `flashcards.astro:8-11` + `review.astro:9-22,28-35` (9 punktów `createClient`, 7 literałów `"flashcards"`) | `const { store } = createPorts(...)`; `store.saveMany / deleteMany / listAll / listDue / nextDueAfter`; literał tabeli tylko w `supabase-store.ts` |
| `flashcards.astro:11`, `review.astro:13` sztuczny `{ error: { message } }` | wyjątek `NotConfiguredError` z portu; strona ma `try/catch` w jednym miejscu |
| `rate.ts:17-27` + `review.astro:36-37` dwa zawężenia | `FlashcardRow.toScheduleSnapshot` / `toDueDate` w adapterze |
| `signin.ts:20-24`, `signup.ts:20-24` (`error.message` w URL) | `identity.signIn()` → `AuthResult`; handler wybiera polski komunikat z mapy `reason → tekst` (jedno miejsce, np. `src/lib/services/auth-messages.ts`) |
| `middleware.ts:12-27` | `identity.currentUser()`; `locals.user = user` (`AuthenticatedUser`), incydent → `reportAuthErrorThrottled` jak dziś (`middleware.ts:19-26`) |
| `env.d.ts:3` `User` z supabase-js | `user: import("@/types").AuthenticatedUser \| null` |
| `report-error.ts:86-99` `isAuthIncident` zna GoTrue | `AuthResult.incident` ustala adapter; `report-error.ts` przyjmuje gotowy boolean |

Fragment `rate.ts` po zmianie (skrót, zgodny z doc 02): handler parsuje body (zod), woła `schedules.load(id)`, `snapshot.rate(grade, now)` (agregat), `schedules.commitRating(...)` i mapuje `CardNotFoundError → 404`, `CardNotDueError → 409`, `ConcurrentRatingError → 409`, `ScheduleStateInvalidError → 500 + reportError`. Handler nie zna kolumn ani PostgREST. **Warstwa UI dostaje gotowe dane domenowe:** `FlashcardDto[]` z `listDue(now)` do `<ReviewSession initialCards=…>` (dziś też tak, ale `review.astro:15-22` robi to przez surowe zapytanie biblioteki), `AuthenticatedUser` do `Topbar`.

### Otwarte pytania zależne od kontraktu biblioteki: rozstrzygnięcie i miejsce kodowania

Źródło: dokumentacja Supabase pobrana przez Context7 (`/supabase/supabase`) 2026-12-11.

| # | Pytanie | Rozstrzygnięcie na podstawie dokumentacji | Gdzie zakodować |
| --- | --- | --- | --- |
| K-1 | `getUser()` czy `getClaims()` w middleware? | Dokumentacja: `getUser` robi wywołanie sieciowe do Auth i wykrywa unieważnioną sesję; `getClaims` weryfikuje JWT lokalnie (podpis i ważność), ale „an unexpired token stays valid even when the session behind it was revoked". **Decyzja w tym refaktorze: zachować `getUser` (zachowanie bez zmian).** Przejście na `getClaims` to osobna decyzja produktowo-wydajnościowa i po refaktorze zmiana jednego pliku. | `supabase-identity.ts` (`currentUser`), komentarz z powodem |
| K-2 | Po którym polu błędu rozgałęziać? | Dokumentacja PostgREST: „`code` … Codes are stable across versions; `message` text isn't". Wniosek: mapować po `code`, nigdy po `message`. Dziś `message` trafia do UI (`signin.ts:24`), więc UI zależy od niestabilnego tekstu. | `error-map.ts`; handler dostaje `reason`, nie tekst |
| K-3 | Czy `details` błędów można logować? | Dokumentacja: `details` „often contains the offending value, key, or row". Potwierdza polityka prywatności `report-error.ts:5-7`. | `mapStoreError` nigdy nie kopiuje `details`/`hint` do `PortError` |
| K-4 | Czy `update()` zwraca wiersze? | Dokumentacja v2: `insert/update/upsert` zwracają dane tylko po jawnym `.select()`; bez niego `data` to pusty obiekt. Kod robi to poprawnie (`rate.ts:108`, `index.ts:86`). Że RLS-odfiltrowany `update` daje pustą tablicę, a nie błąd, jest założeniem kodu (`rate.ts:113`) i **nie wynika z pobranych fragmentów dokumentacji**. | `supabase-store.ts` (`commitRating`, `deleteMany`) + test kontraktowy z lokalnym Supabase (istniejący pakiet `tests/integration`) |
| K-5 | `maybeSingle()` przy braku wiersza | Dokumentacja podaje PGRST116 dla *singular response* przy zerze wierszy; zachowanie samego `maybeSingle` (zwraca `data: null` bez błędu) nie wynika z pobranych fragmentów. Kod na nim polega (`rate.ts:60-64`, 404 przy braku). | `supabase-store.ts` (`load`) + test kontraktowy |
| K-6 | `numeric(4,2)` jako number czy string | Pobrane fragmenty dokumentacji tego nie rozstrzygają. Zostaje obecna, defensywna decyzja kodu (`rate.ts:17-19`): przyjąć oba, odrzucić pusty string i NaN. | `FlashcardRow.toScheduleSnapshot`; test kontraktowy na wartości granicznej |

K-4, K-5, K-6 są świadomie oznaczone jako nierozstrzygnięte dokumentacją, a zabezpieczone testem kontraktowym adaptera (krok 6), bo to jedyny sposób, żeby wymiana klienta nie zmieniła ich po cichu.

## Krok 6. Weryfikacja i plan

### Kryterium sukcesu (komenda)

```
rg -n "@supabase|SUPABASE_" src
→ wyłącznie pliki w src/lib/adapters/supabase/
```

Dozwolone poza tym katalogiem (świadoma lista wyjątków): `astro.config.mjs:34-35`, `.env.example`, `README.md`, `supabase/**`, `tests/integration/**` (klient `supabase-js` jako czarna skrzynka do weryfikacji RLS przez Data API, `accounts.ts:1`, `rls-isolation.test.ts:1`).
Dodatkowo: `rg -n "createClient|\.from\(\"flashcards\"\)" src` poza adapterem = 0; `rg -n "error\.message" src/pages/api/auth` = 0.

### Pliki, które znają zależność dziś i po refaktorze

| Plik | Dziś | Po refaktorze |
| --- | --- | --- |
| `src/lib/supabase.ts` | zna | przeniesiony do adaptera (`client.ts`) |
| `src/env.d.ts` | zna (`User`) | **nie zna** |
| `src/middleware.ts` | zna | **nie zna** (port tożsamości) |
| `src/pages/api/auth/signin.ts`, `signup.ts`, `signout.ts` | znają | **nie znają** |
| `src/pages/api/flashcards/index.ts`, `rate.ts` | znają | **nie znają** |
| `src/pages/dashboard/flashcards.astro`, `review.astro` | znają | **nie znają** |
| `src/lib/config-status.ts` | zna `SUPABASE_*` | wywołuje `isConfigured()` z adaptera (zna nazwę „Supabase" tylko w komunikacie UI; do rozważenia: komunikat neutralny) |
| `src/lib/report-error.ts` | zna błędy GoTrue/PostgREST | **nie zna** (przyjmuje `incident` i `PortError`) |
| `Topbar.astro`, `dashboard.astro` | czytają `User.email` | czytają `AuthenticatedUser.email` |
| `src/lib/adapters/supabase/*` | — | **jedyne** |
| `tests/integration/**` | znają | bez zmian (wyjątek) |

### Fazy (zgodne z konwencją projektu: każda to osobny przebieg `/10x-plan` → `/10x-implement`, po fazie `npm run lint` i `npm run test:integration`)

| Faza | Zakres | Tryb | Warunek zakończenia |
| --- | --- | --- | --- |
| 0 | Dokumentacja: dopisać K-1..K-6 do `context/foundation/lessons.md` jako jedną regułę („nie rozgałęziaj po `error.message`; błąd dostawcy mapuj po `code` w adapterze"), potwierdzić z właścicielem decyzję o polskich komunikatach auth (poniżej, Q-ACL-1) | docs | decyzje zapisane |
| 1 | Szkielet: `src/lib/ports/**`, `AuthenticatedUser` w `src/types.ts`, przeniesienie `src/lib/supabase.ts` → `adapters/supabase/client.ts` z re-eksportem; **zero zmian zachowania** | refactor | `npm run build` i `npm run test:integration` zielone |
| 2 | Tożsamość: `SupabaseIdentity` + `error-map.ts`; przepięcie `middleware.ts`, `signin/signup/signout.ts`, `env.d.ts`, `Topbar.astro`, `dashboard.astro`; `isAuthIncident` przeniesiony z `report-error.ts`. Komunikaty auth: mapa `reason → tekst` | refactor + test | `rg "error\.message" src/pages/api/auth` = 0; `npm run smoke` zielony (przepływ rejestracja/logowanie) |
| 3 | Magazyn: `FlashcardStore` + `FlashcardRow`; przepięcie `index.ts`, `flashcards.astro`, `review.astro`; sztuczne obiekty błędów usunięte | refactor + test | brak literału `"flashcards"` poza adapterem w `src/pages` |
| 4 | Harmonogram: `CardScheduleRepository`; połączyć z fazą implementacji `CardSchedule` z doc 02 (wspólny przebieg, żeby nie przepisywać `rate.ts` dwa razy); `rehydrate` przyjmuje `ScheduleSnapshot` | refactor | `rate.ts` bez `createClient` i bez schematu wiersza; test podwójnej oceny przechodzi |
| 5 | Testy kontraktowe adaptera: K-4, K-5, K-6 jako testy `tests/integration` na lokalnym Supabase (opisują zachowanie biblioteki, nie handlerów) | test | trzy nowe testy przechodzą, zmiana wersji `supabase-js` je uruchamia (`npm run smoke` po aktualizacji zależności, wg CLAUDE.md) |
| 6 | Domknięcie Gemini (kandydat #2): port `GenerationPort` (`generate(text): Promise<FlashcardProposalDto[]>`), `flashcard-generator.ts` → `adapters/gemini/`, klucz i lista modeli za adapterem; `generate.ts` zna tylko port i `GenerationError` | refactor (opcjonalnie) | `rg "googleapis|x-goog-api-key" src` → tylko adapter |
| 7 | Weryfikacja końcowa: komendy z kryterium sukcesu, `npm run lint`, `npm run build`, `rg` po `dist/client` bez „supabase" | gate | wszystkie trzy zielone |

Faza 6 jest niezależna od 1-5 i może wylecieć z zakresu bez utraty głównej wartości.

### Ryzyka

- **Zmiana komunikatów auth** (faza 2): dziś użytkownik widzi tekst GoTrue (`signin.ts:24`), po zmianie polski komunikat z mapy. To zmiana widoczna dla użytkownika; zakres do akceptacji (Q-ACL-1). Fallback dla nieznanego `code`: komunikat ogólny.
- **Wydajność:** dodatkowa warstwa nie dodaje wywołań sieciowych; `createPorts` tworzy tego samego klienta co dziś, raz na żądanie. Middleware nadal woła `getUser` na każde żądanie (K-1); to koszt istniejący, nie wprowadzany tu.
- **Zbyt szeroki port:** pokusa, by `FlashcardStore` rósł o każde nowe zapytanie. Reguła: nowa metoda wchodzi tylko z nazwą ze słownika (`glossary.md`).
- **Kolizja z doc 02:** faza 4 musi iść razem z implementacją `CardSchedule`; jeśli doc 02 będzie realizowany wcześniej, `rehydrate` trzeba będzie później przerobić (tańsze: uwzględnić `ScheduleSnapshot` od razu).

### Pytania do właściciela

| id | pytanie | odblokowuje |
| --- | --- | --- |
| Q-ACL-1 | Czy komunikaty błędów logowania/rejestracji mają być po polsku z naszej mapy (zalecane), czy zachować tekst dostawcy? | faza 2 |
| Q-ACL-2 | Czy faza 6 (Gemini) wchodzi do tego samego zakresu, czy osobno? | faza 6 |
| Q-ACL-3 | Czy komunikat w `config-status.ts:15` ma nadal wymieniać „Supabase" (to jest tekst dla operatora, nie dla użytkownika końcowego)? | faza 2 |

## Rejestr nowych nazw (do glosariusza)

| nazwa | rodzaj | znaczenie |
| --- | --- | --- |
| `AuthenticatedUser` | DTO | zalogowany użytkownik: `id`, `email` (glosariusz: „użytkownik / konto") |
| `IdentityPort` | port | tożsamość: bieżący użytkownik, logowanie, rejestracja, wylogowanie |
| `FlashcardStore` | port | odczyt i zapis fiszek („Moje fiszki", kolejka, zapis, usuwanie) |
| `CardScheduleRepository` | port | jedyny dostęp do harmonogramu karty (z doc 02) |
| `ScheduleSnapshot` | value object | `cardId` + termin powtórki + stan SM-2, typy domenowe |
| `FlashcardRow` | value object (prywatny adaptera) | kształt wiersza dostawcy i mapowanie do domeny |
| `PortError` | błąd | rodzina błędów portów, z własnym `code`; zastępuje błędy dostawcy |
