# repo-map.md — FlashGen

> Mapa decyzyjna, nie dokumentacja. Stan: HEAD `0302320` (2026-12-07), 123 commity, 2026-11-17 → 2026-12-05.
> Każde twierdzenie ma dowód (komenda lub plik). Odśwież po większej zmianie architektury.

## 1. Czym to jest (30 s)

Astro 7 (SSR) + React 19 na Cloudflare Workers; Supabase (auth + Postgres z RLS); generowanie fiszek przez LLM; powtórki z własnym schedulerem. Dane są **per użytkownik**.
Dowód: `package.json`, `wrangler.jsonc`, `supabase/migrations/`, `CLAUDE.md`.

## 2. Mapa: gdzie co leży

| Obszar | Rola | Dowód |
| --- | --- | --- |
| `src/pages/*.astro` | Widoki (strony, layout). Chronione: tylko `/dashboard*` | `src/middleware.ts:5` |
| `src/pages/api/{auth,flashcards}/` | Jedyne endpointy zapisu: signin/signup/signout, generate, CRUD, rate | 7 plików |
| `src/lib/services/` | Logika biznesowa: `flashcard-generator.ts` (LLM), `review-scheduler.ts` | grafy importów |
| `src/lib/{supabase,report-error,read-error}.ts` | Wspólna infrastruktura: klient DB, raportowanie błędów | fan-in niżej |
| `src/components/` + `hooks/` | React tylko tam, gdzie interakcja; reszta Astro | `CLAUDE.md` |
| `src/types.ts` | Współdzielone encje i DTO | fan-in 17 |
| `supabase/migrations/` | 5 migracji = cały schemat (`flashcards`) | `git ls-files supabase` |
| `tests/{integration,e2e}`, `scripts/` | Vitest (RLS, autoryzacja, ochrona tras), Playwright, smoke | `package.json` |
| `context/` | System of record: PRD, plany zmian, archiwum, lekcje, audyty | `context/foundation/` |
| `.claude/` (128 z ok. 290 śledzonych plików) | Umiejętności 10x, nie kod produktu: **pomijaj przy czytaniu aplikacji** | `git ls-files` |

Kolejność czytania: `CLAUDE.md` → `context/foundation/prd-v2.md` → `src/middleware.ts` → `src/types.ts` → `src/pages/api/flashcards/*` → `src/lib/services/*` → `tests/integration/*`.

## 3. Graf zależności (dowód z importów `@/…`)

Najwyższy fan-in = największy promień rażenia zmiany:

| Moduł | Importów | Wniosek |
| --- | --- | --- |
| `@/types` | 17 | Zmiana kontraktu uderza w API, hooki i komponenty naraz |
| `@/lib/report-error` | 9 | Każdy endpoint i middleware zależy od niego; błąd w nim = ślepota produkcyjna |
| `@/lib/supabase` | 8 | Jedyny punkt tworzenia klienta DB/auth |
| `@/layouts/Layout.astro` | 8 | Wspólny layout wszystkich stron |

Kierunek zależności jest czysty: `pages/api → lib/services → (LLM / DB)`, komponenty nie importują `lib/services`. Brak cykli w tym, co zobaczyłem (nie uruchamiałem narzędzia do wykrywania cykli, tylko przejrzałem `grep` importów).

## 4. Historia i kontrybutorzy

- **Jedna osoba**: 122 z 123 commitów to Jarosław Panek (+1 commit pod drugim kontem tej samej osoby). Bus factor = 1; brak historii review międzyludzkiego. Wiedza o „dlaczego” jest w `context/archive/` i `lessons.md`, nie w głowach zespołu.
- **Charakter pracy**: `chore` 49, `feat` 22, `docs` 17, `fix` 4, `test` 3. Prawie wszystko to cykle plan → implementacja → archiwizacja (12 zarchiwizowanych zmian). Konwencja commitów: `typ(zmiana): opis`.
- **Tempo**: 123 commity w ~18 dni, więc kod jest młody i część decyzji nie była jeszcze sprawdzona czasem.
- Tylko 4 commity `fix`, z czego 3 to „triage fixes” po `impl-review`; poprawki to głównie przeglądy własne, nie błędy z produkcji. Wyjątek udokumentowany w `lessons.md` (brak `GRANT` na hostowanym Supabase).

### Hotspoty (zmiany w `src`, `scripts`, `supabase`)

| Plik | Zmian | Uwaga |
| --- | --- | --- |
| `package.json` | 10 | Częste zmiany zależności → uruchamiaj `npm run smoke` |
| `scripts/smoke.mjs`, `scripts/test-rls.mjs` | 8 / 8 | Skrypty weryfikacyjne ewoluują razem z funkcjami |
| `src/types.ts` | 5 | Współzmienia się z `api/flashcards/index.ts`, `FlashcardList`, `useFlashcardList` |
| `astro.config.mjs` | 5 | Konfiguracja runtime/adaptera |
| `api/flashcards/index.ts`, `flashcard-generator.ts`, `ReviewSession.tsx`, `dashboard.astro` | 4 | Rdzeń funkcji |

## 5. Strefy ryzyka (decyzje)

| # | Strefa | Dlaczego ryzykowna | Dowód | Co robić |
| --- | --- | --- | --- | --- |
| R1 | **RLS i granty w migracjach** | Dane per użytkownik; lokalnie działa, na hoście brak uprawnień (42501) | `lessons.md`; migracja `…grant_flashcards_privileges.sql` | Każda nowa tabela: RLS osobno na operację i rolę + jawny `GRANT`; weryfikuj na hoście |
| R2 | **`src/middleware.ts` / `PROTECTED_ROUTES`** | Ochrona to lista prefiksów; nowa trasa poza `/dashboard` jest domyślnie publiczna | `middleware.ts:5,34` | Nowy chroniony widok dopisz do listy; test w `route-protection.test.ts` |
| R3 | **Endpointy API** | 7 endpointów to jedyna powierzchnia zapisu; autoryzacja sprawdzana per route | `tests/integration/api-authorization.test.ts` | Każdy nowy endpoint: `prerender = false`, zod, test autoryzacji |
| R4 | **`report-error.ts` (fan-in 9)** | Wspólny punkt obserwowalności; ciche połknięcie błędu ukryje awarie | 3 commity, `auth-observability` zarchiwizowane | Nie zmieniaj bez `npm run test:report-error` |
| R5 | **Generator LLM** | Zewnętrzna zależność, zmiana modelu w historii, klucz `LLM_API_KEY` | `flashcard-generator.ts`, commit „Try gemini-3.5-flash-lite first…” | Zmiany modelu i promptów tylko z testem; sekrety nie do repo |
| R6 | **Kontrakt `types.ts`** | Fan-in 17, współzmienia się z UI i API | tabela wyżej | Zmiana kształtu DTO = przejrzyj wszystkich importujących |
| R7 | **Zależności** | `health-check.md`: 0 critical, **18 high** (audyt), potrzeba aktualizacji Astro i lint | `context/foundation/health-check.md` | `npm run smoke` po każdej aktualizacji |
| R8 | **Wdrożenie** | Produkcja zatwierdza człowiek; tylko `npx wrangler deploy`, nie Pages | `CLAUDE.md`, `context/deployment/deploy-plan.md` | Nie wdrażaj bez zgody |

## 6. Czego ta mapa NIE wie (luki)

- Brak CI w repozytorium, jeśli `health-check.md` nadal jest aktualny (zaznaczył problem z gałęzią wyzwalającą). Sprawdź przed zaufaniem „zielonych” testów.
- Pokrycie testów nie zostało zmierzone; wiem tylko, jakie pliki testowe istnieją (3 integracyjne, 2 E2E, 5 skryptów).
- Cykle importów i martwy kod nie były sprawdzane narzędziem (np. `madge`, `knip`).
- Jeden autor: nie da się z historii ocenić, które obszary są „czyjeś”.

## 7. Jak odtworzyć tę mapę (ściąga)

```bash
git rev-list --count HEAD; git shortlog -sn          # skala i ludzie
git ls-files | awk -F/ '{print $1}' | sort | uniq -c | sort -rn   # kształt repo
git log --format= --name-only -- src | sort | uniq -c | sort -rn | head   # hotspoty
git log --grep='^fix' --format='%h %ad %s' --date=short            # gdzie bolało
grep -rhoE "from ['\"]@/[^'\"]+" src | sort | uniq -c | sort -rn   # fan-in
```

Zasada: **historia mówi, co się zmienia i gdzie bolało; graf mówi, co się zepsuje razem; kontrybutorzy mówią, kto wie dlaczego.** Ryzyko = wysoka zmienność × wysoki fan-in × brak testu.
