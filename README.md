# FlashGen

Fiszki z wklejonego tekstu i powtórki w odstępach czasu (spaced repetition).

Wklejasz notatki albo fragment podręcznika, model AI proponuje pary pytanie–odpowiedź, wybierasz i poprawiasz te, które chcesz zachować, a potem powtarzasz je w terminach wyznaczanych przez algorytm.

**Aplikacja:** https://flashgen.jaroslaw-panek.workers.dev (po rejestracji trzeba potwierdzić adres e-mail z otrzymanej wiadomości)

Projekt zaliczeniowy kursu 10xDevs 4.0.

## Co potrafi

- **Konto:** rejestracja i logowanie e-mailem i hasłem. Każdy widzi tylko swoje fiszki.
- **Generowanie:** z tekstu do 5000 znaków powstaje do 20 propozycji w języku tekstu. Propozycje można poprawić i odznaczyć przed zapisem. Po błędzie generowania wklejony tekst zostaje w polu.
- **Moje fiszki:** lista, edycja przodu i tyłu, usuwanie pojedyncze i zbiorcze.
- **Powtórki:** fiszki po terminie, odsłanianie odpowiedzi i ocena w czterech stopniach. Kolejny termin liczy wariant algorytmu SM-2. Edycja treści nie zmienia terminu.

## Stos

[Astro](https://astro.build/) 7 (SSR) i [React](https://react.dev/) 19, TypeScript, [Tailwind CSS](https://tailwindcss.com/) 4 z komponentami shadcn/ui, [Supabase](https://supabase.com/) (Auth, Postgres, Row Level Security), Google Gemini, [Cloudflare Workers](https://workers.cloudflare.com/).

## Struktura

```
src/
├── pages/            strony i trasy API (pages/api/)
├── components/       widoki React i Astro; hooki w components/hooks/
├── lib/services/     logika biznesowa: generator fiszek, planowanie powtórek
├── middleware.ts     sesja i ochrona tras /dashboard
└── types.ts          wspólne typy
supabase/migrations/  schemat bazy i polityki RLS
tests/                testy integracyjne i przeglądarkowe
packages/code-reviewer/  agent przeglądu kodu używany w CI
context/              dokumenty projektu
```

| Trasa API                  | Metoda   | Działanie              |
| -------------------------- | -------- | ---------------------- |
| `/api/flashcards/generate` | `POST`   | propozycje z tekstu    |
| `/api/flashcards`          | `POST`   | zapis wybranych fiszek |
| `/api/flashcards`          | `PATCH`  | edycja treści fiszki   |
| `/api/flashcards`          | `DELETE` | usunięcie fiszek       |
| `/api/flashcards/rate`     | `POST`   | ocena i kolejny termin |

Wszystkie wymagają zalogowania. Odczyt odbywa się przy renderowaniu stron `/dashboard/*`.

## Dokumenty projektu

- [PRD](context/foundation/prd.md) i [PRD powtórek](context/foundation/prd-v2.md)
- [Roadmapa](context/foundation/roadmap.md)
- [Wybór stosu](context/foundation/tech-stack.md) i [infrastruktura](context/foundation/infrastructure.md)
- [Plan testów](context/foundation/test-plan.md)
- [Plan wdrożenia](context/deployment/deploy-plan.md)
- [Raport architektoniczny](context/architect-report.md)

## Uruchomienie lokalne

Potrzebne: Node.js w wersji z `.nvmrc`, npm i [Docker](https://www.docker.com/) (dla lokalnego Supabase).

```bash
npm install
npx supabase start      # baza z migracjami; wypisuje adres i klucz
cp .env.example .dev.vars
npm run dev
```

W `.dev.vars` ustaw:

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_KEY=<klucz anon z wyjścia supabase start>
LLM_API_KEY=<klucz Google Gemini; potrzebny tylko do generowania>
```

Lokalnie potwierdzanie e-maila jest wyłączone (`supabase/config.toml`), więc po rejestracji można się od razu zalogować.

Jeśli `.dev.vars` wskazuje na projekt w chmurze, ustawienia lokalne trzymaj w `.dev.vars.local` i uruchamiaj serwer z `CLOUDFLARE_ENV=local`. Pliku nie commituj. W powłoce, w której uruchamiasz testy integracyjne, wyeksportuj lokalne `SUPABASE_URL` i `SUPABASE_KEY`, bo inaczej testy wezmą wartości z chmurowego `.dev.vars` i odmówią pracy.

## Testy

| Polecenie                  | Co sprawdza                                           | Wymaga                           |
| -------------------------- | ----------------------------------------------------- | -------------------------------- |
| `npm run test:scheduler`   | reguła planowania powtórek                            | niczego                          |
| `npm run test:integration` | izolacja kont, autoryzacja API, ochrona tras (Vitest) | działającej aplikacji i Supabase |
| `npx playwright test`      | ścieżki użytkownika w przeglądarce                    | Supabase i konta testowego       |
| `npm run smoke`            | logowanie i cykl życia fiszki po HTTP                 | działającej aplikacji i Supabase |
| `npm run lint`             | ESLint z regułami typów                               | niczego                          |

- **Testy integracyjne** działają tylko przeciw `localhost`, bo tworzą konta i dane. Łączą się z aplikacją na `http://localhost:4321`, a `SUPABASE_URL` i `SUPABASE_KEY` biorą z powłoki, a potem z `.dev.vars`.
- **Playwright** sam buduje aplikację i uruchamia podgląd. Załóż wcześniej konto testowe w lokalnym Supabase i wpisz `E2E_USERNAME` i `E2E_PASSWORD` do `.env`.
- **Smoke** w trybie zapisu odmawia pracy z hostem innym niż lokalny. Przeciw produkcji użyj `SMOKE_READONLY=1 BASE_URL=<adres> npm run smoke`.

## CI

GitHub Actions uruchamia przy każdym pushu i PR do `main` trzy zadania:

- **ci:** lint, `astro check`, test reguły powtórek i build. Build korzysta z sekretów `SUPABASE_URL` i `SUPABASE_KEY`.
- **code-reviewer:** kontrola typów i testy `packages/code-reviewer`.
- **smoke:** lokalny Supabase, build, a potem `npm run smoke` i `npm run test:integration`.

Testy Playwright nie działają w CI; uruchamia się je lokalnie.

## Przegląd kodu przez AI

`.github/workflows/review.yml` przegląda każdy PR do `main` za pomocą `packages/code-reviewer`. Kod recenzenta pochodzi z gałęzi bazowej, a commity z PR są czytane tylko jako diff (bez `package-lock.json`, chyba że nic innego się nie zmieniło).

Każdy przebieg dodaje komentarz z werdyktem, sześcioma ocenami i podsumowaniem, ustawia etykietę `ai-cr:passed` albo `ai-cr:failed` i status commita `ai-cr`:

| Status    | Znaczenie                                                                |
| --------- | ------------------------------------------------------------------------ |
| `pending` | przegląd trwa albo przebieg anulowano                                    |
| `success` | werdykt `pass`                                                           |
| `failure` | werdykt `fail`                                                           |
| `error`   | brak werdyktu (brak klucza, błąd API, za duży diff); etykiety są usuwane |

Etykieta `ai-cr:review` uruchamia przegląd ponownie, na przykład po zmianie tytułu lub opisu.

Konfiguracja po stronie właściciela repozytorium:

- sekret `OPENROUTER_API_KEY` (klucz z limitem wydatków);
- ochrona gałęzi `main` wymagająca statusu `ai-cr`, ze źródłem GitHub Actions (inaczej każdy z prawem zapisu może wystawić `success` przez API), włączona po pierwszym udanym przebiegu i bez wymuszania na administratorach.

Wyjątki, scalane przez administratora:

- PR-y z forków i od Dependabota nie są przeglądane i nie dostają statusu `ai-cr`;
- diffy powyżej 200 000 znaków są odrzucane. Synchronizacje skilli (`.claude/`) idą osobnym PR-em, który może przekroczyć limit.

PR wprowadzający recenzenta nie może przejrzeć sam siebie. Bramka nie chroni przed osobą z prawem zapisu, która zmienia `review.yml` we własnym PR.

Koszt: około 0,14 USD za próbę dla największego diffu na domyślnym modelu (szacunek); ponowienia doliczają się do tego. Zużycie tokenów jest w logu zadania.

## Ewaluacje recenzenta

Płatne wywołania modeli, uruchamiane lokalnie, poza CI. Uruchom je przed zmianą promptu lub modelu. W `packages/code-reviewer`, z `OPENROUTER_API_KEY` w `.env`:

| Polecenie               | Działanie                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| `npm run eval`          | wszystkie przypadki na wszystkich modelach; `-- --filter-providers produkcja` dla produkcji |
| `npm run eval:validate` | sprawdza konfigurację bez wywołań modeli                                                    |
| `npm run eval:view`     | otwiera raport z poprzednich przebiegów                                                     |

Korzystaj z tych skryptów, nie z `npx promptfoo`: `evals/run.ts` ustawia flagi, bez których diffy zawierające `{{ }}` kończą się błędem. Pełny przebieg kosztował około 0,10 USD za przeglądy plus sędzia. Kod wyjścia 100 oznacza nieudane asercje albo błędy wywołań.

Polecenie przekazuje `OPENROUTER_API_KEY` z `.env` do `npx promptfoo`. Przypięta jest tylko wersja samego promptfoo, więc do ewaluacji użyj osobnego klucza z niskim limitem.

## Wdrożenie

```bash
npm run build
npx wrangler deploy
```

Sekrety `SUPABASE_URL`, `SUPABASE_KEY` i `LLM_API_KEY` ustawia się przez `npx wrangler secret put`. Migracje bazy stosuje się osobno (`npx supabase db push`).

## Licencja

MIT
