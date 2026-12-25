# Opportunity Map

## Context

- **Project / context**: Codzienny poranny przegląd trzech systemów (Jira, GitLab, Maximo) wykonywany ręcznie przez jedną osobę
- **Data constraint**: Prawdziwe dane firmowe / klientów / produkcyjne — kontrola dostępu i audytowalność przed implementacją
- **Date**: 2026-12-11

## Map

| Signal | Existing / default response | Thin complement | First useful version | Data risk | Direction if valuable |
|---|---|---|---|---|---|
| Jira: codzienny przegląd zadań przypisanych do mnie | Zapisany filtr, dashboard, subskrypcja e-mail | Zbędne samodzielnie | Zapisany filtr + subskrypcja | Realne; tylko moje uprawnienia | Wait / składnik digestu |
| GitLab: codzienny status wybranych projektów | Pipeline'y, MR, To-Do, powiadomienia | Jeden wiersz statusu na projekt | Skrypt read-only na API GitLab, lista projektów w configu | Realne; token read-only, minimalny zakres | Internal tool |
| Maximo: codzienna weryfikacja zleceń | Start Center, Saved Queries, powiadomienia workflow | Lista "wymaga uwagi" z linkami do rekordów | Eksport CSV z zapisanego zapytania | Realne, najwyższe; uzgodnić dostęp z właścicielem Maximo | Internal tool (później) |

## Recommended First Candidate

```text
Candidate:
Poranny digest (roboczo: "morning-digest")

Reads:
Jira (zadania przypisane do mnie), GitLab (lista wybranych projektów),
Maximo (eksport CSV z zapisanego zapytania), wszystko moimi własnymi uprawnieniami

Returns:
Jeden statyczny raport (HTML lub Markdown) z trzema sekcjami i linkami do rekordów
w systemach źródłowych; bez edycji, bez własnego stanu

Does not do:
Nie zapisuje do żadnego z systemów, nie zmienia statusów, nie zastępuje filtrów ani dashboardów,
nie ma logowania, harmonogramu ani wysyłki; nie staje się systemem rejestrującym

Data risk:
Real company data. Przed implementacją: tokeny read-only o minimalnym zakresie przechowywane
poza repozytorium, raport zapisywany lokalnie (nie w repo), brak logowania treści zleceń,
ustalenie z właścicielem Maximo, czy wolno eksportować/odpytywać dane tym kanałem

Direction if it proves valuable:
Internal tool, a w kolejnym kroku Async / remote work (generowanie digestu rano według harmonogramu)
```

## Why This Candidate

Każdy sygnał osobno ma dobrą odpowiedź w istniejącym narzędziu (filtr Jira, widoki GitLab, Start Center Maximo). Powtarzalny ból powstaje dopiero przy codziennym przeskakiwaniu między trzema systemami, więc wartość leży w połączeniu źródeł, a nie w zastępowaniu któregokolwiek z nich. Jira jest rozwiązana natywnie. Maximo jest najdroższe i najbardziej ryzykowne, więc wchodzi tylko przez eksport CSV; sensowna kolejność to Jira + GitLab, potem Maximo.

Założenie do potwierdzenia: boli koszt codziennego przeklikiwania trzech systemów (a nie np. zapominanie o zadaniach). Jeśli poranny przegląd zajmuje kilka minut, wniosek to "Wait / no build".

## Next Direction If Valuable

Internal tool (poranny digest tylko do odczytu), potem Async / remote work (generowanie według harmonogramu). Najpierw walidacja przez `/10x-mom-test`, następnie `/10x-shape` → `/10x-prd` → `/10x-roadmap`.
