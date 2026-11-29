---
description: Konfiguruje serwer Exa MCP i uczy Claude'a, jak z niego korzystać
argument-hint: [opcjonalnie: temat researchu]
allowed-tools: Bash(claude mcp list:*), Bash(claude mcp add:*), Bash(printf:*), Bash(test:*)
---

Skonfiguruj Exa MCP w tej sesji i przygotuj się do pracy z nim.

## Krok 1: sprawdź, czy Exa jest już podpięta

Uruchom `claude mcp list` i sprawdź, czy jest serwer o nazwie `exa`.

- Jeśli jest, przejdź do kroku 3.
- Jeśli nie ma, przejdź do kroku 2.

## Krok 2: dodaj serwer Exa MCP

Bez klucza API (wyszukiwanie i pobieranie stron działa z darmowym limitem):

```
claude mcp add --transport http exa https://mcp.exa.ai/mcp
```

Jeśli mam klucz API, sprawdź tylko, czy zmienna `EXA_API_KEY` jest ustawiona,
BEZ wypisywania jej wartości:

```
printf '%s\n' "${EXA_API_KEY:+env-set}"
```

Gdy jest ustawiona, dodaj serwer z nagłówkiem:

```
claude mcp add --transport http exa https://mcp.exa.ai/mcp --header "x-api-key: $EXA_API_KEY"
```

Nigdy nie proś mnie o wklejenie klucza do czatu. Jeśli klucza brakuje, a jest
potrzebny (np. do Exa Agent), powiedz, że mogę go utworzyć na
https://dashboard.exa.ai/api-keys i ustawić sam w terminalu jako `EXA_API_KEY`.

Po dodaniu serwera powiedz mi, że może być konieczny restart sesji Claude Code
(albo komenda `/mcp`), żeby narzędzia Exa się załadowały. Nie udawaj, że
narzędzia działają, jeśli ich nie widzisz.

## Krok 3: zasady korzystania z Exa

Od teraz w tej sesji:

1. Gdy pytanie dotyczy aktualnych informacji (nowe wersje bibliotek, ceny,
   wiadomości, rzeczy, które mogły się zmienić), najpierw użyj Exa, zamiast
   odpowiadać z pamięci.
2. Do pytań programistycznych używaj wyszukiwania kodu Exa i preferuj
   oficjalną dokumentację oraz repozytoria.
3. Gdy wyniki są zbyt krótkie, pobierz pełną treść najlepszej strony
   narzędziem do pobierania stron.
4. Zadawaj kilka różnych, konkretnych zapytań zamiast jednego ogólnego.
   Złożone tematy rozbijaj na podpytania.
5. Preferuj źródła pierwotne (dokumentacja, repozytoria, publikacje, strony
   oficjalne) nad agregatory i blogi.
6. Przy kluczowych twierdzeniach podawaj źródła (tytuł + URL). Jeśli źródła
   są sprzeczne albo czegoś nie znalazłeś, powiedz to wprost.
7. Odpowiadaj po polsku, chyba że poproszę inaczej.

## Krok 4: potwierdzenie

Jednym zdaniem potwierdź, które narzędzia Exa widzisz (wyszukiwanie, pobieranie
stron, wyszukiwanie kodu, Exa Agent), albo co jeszcze trzeba zrobić, żeby
zadziałały.

Temat researchu: $ARGUMENTS

Jeśli temat został podany, zacznij od krótkiego planu zapytań i wykonaj
pierwsze wyszukiwanie. Jeśli nie, zapytaj, nad czym chcę pracować.
