# Mom Test Validation Plan

## Input Idea

Poranny digest tylko do odczytu, łączący Jira (moje zadania), GitLab (status wybranych projektów) i Maximo (zlecenia do weryfikacji, przez eksport CSV) w jeden raport z linkami do systemów źródłowych. Źródło: `context/team/opportunity-map.md` (2026-12-11).

## Hypotheses

- **User/role**: osoba, która codziennie rano przegląda te trzy systemy (dziś: autor mapy). Nie wiadomo, czy ktokolwiek inny w zespole ma ten sam rytuał.
- **Friction**: codzienny ręczny przegląd trzech systemów. Nie wiadomo, co dokładnie boli: czas, przełączanie kontekstu, ryzyko pominięcia czegoś pilnego, czy samo to, że trzeba o tym pamiętać.
- **Current workaround**: ręczne klikanie po Jira, GitLab i Maximo; potencjalnie niewykorzystane natywne narzędzia (filtr + subskrypcja Jira, To-Do/pipeline'y GitLab, Start Center / Saved Queries Maximo).
- **Risky assumptions**:
  1. Przegląd zajmuje na tyle dużo czasu, że warto go skrócić (może to 5 minut).
  2. Ból tkwi w *łączeniu* źródeł, a nie w którymś pojedynczym (np. tylko Maximo).
  3. Digest zastąpi przegląd, a nie stanie się czwartym miejscem do sprawdzenia.
  4. Do Maximo da się legalnie i regularnie dostarczać dane (eksport CSV lub API).
  5. Natywne narzędzia (filtry, subskrypcje, Start Center) nie wystarczą.
  6. Problem dotyczy więcej niż jednej osoby.
- **Evidence already present**: tylko deklaracja własna: trzy codzienne czynności poranne. Brak pomiaru czasu, brak przykładów pominiętych rzeczy, brak wywiadów, brak sprawdzenia natywnych narzędzi.

## Critique

- **Rozwiązanie wyprzedza problem.** Mapa kończy się konkretnym kandydatem (digest), a dowód to trzy zdania o rutynie. "Sprawdzam codziennie" opisuje nawyk, nie koszt. Nawyk bywa też użyteczny: poranny przegląd może pomagać w planowaniu dnia, a wtedy automatyzacja odbierze wartość.
- **Każde źródło osobno ma już odpowiedź.** Zapisany filtr Jira z subskrypcją, widok pipeline'ów i MR w GitLab, Saved Queries w Maximo. Dopóki nie wiadomo, czy próbowano ich i dlaczego nie wystarczyły, "połączenie" to hipoteza.
- **Przyszłe intencje kontra przeszłość.** "Digest by mi pomógł" to przewidywanie. Mocny dowód to konkretny dzień: ile minut, które kroki, co znalazłem, co przeoczyłem.
- **Prawdopodobnie jeden użytkownik.** Problem jednej osoby może być wystarczający do skryptu na własny użytek, ale nie do produktu. Warto to nazwać wprost, żeby nie planować narzędzia zespołowego na podstawie jednego rytuału.
- **Maximo to ryzyko dostępu, nie tylko trudność techniczna.** Jeśli nie wolno eksportować danych poza system, pomysł nie dojdzie do skutku niezależnie od wartości.
- **Co udowodniłoby, że nie warto budować:** przegląd trwa łącznie kilka minut, nigdy nie przeoczyłem niczego istotnego, a filtr Jira + To-Do GitLab + Saved Query Maximo pokrywają to, czego szukam.
- **Mocny dowód na kontynuację:** zmierzony łączny czas wyraźnie powyżej kilku minut dziennie, powtarzające się konkretne pominięcia lub opóźnienia z powodu przeglądu, oraz wyjaśnienie, dlaczego natywne narzędzia nie wystarczają.

## Interview Guide

Uwaga: głównym "rozmówcą" jesteś Ty. Zrób najpierw **7-dniowy dziennik** (patrz niżej), potem przeprowadź wywiady z 2-4 osobami, które mają podobny poranny rytuał, lub z przełożonym/właścicielem Maximo (dostęp).

**Dziennik (przez 5-7 dni roboczych, 1 minuta dziennie):** godzina rozpoczęcia i zakończenia przeglądu każdego z trzech systemów; co znalazłem, co wymagało działania; czy coś mnie zaskoczyło; czy coś odkryłem za późno.

**Pytania (20-30 min), neutralne, o przeszłość:**

1. *(Rozgrzewka)* Jaka jest Twoja rola i jak wygląda początek dnia pracy? Które z tych systemów otwierasz i w jakiej kolejności?
2. *(Niedawna historia)* Opowiedz o dzisiejszym / wczorajszym poranku krok po kroku: co dokładnie otwierałeś, na co patrzyłeś, co z tego wynikło?
3. *(Niedawna historia)* Kiedy ostatnio ten przegląd ujawnił coś, co wymagało pilnej reakcji? Co się stało?
4. *(Niedawna historia)* Kiedy ostatnio coś przeoczyłeś lub zauważyłeś za późno? Jak do tego doszło i co to kosztowało?
5. *(Obecne obejście)* Z jakich filtrów, zapisanych zapytań, powiadomień lub dashboardów już korzystasz? Co z nich działa, a co zarzuciłeś i dlaczego?
6. *(Koszt)* Ile czasu łącznie zajmuje taki przegląd w typowy dzień? Ile w najgorszy? Co odkładasz, gdy trwa dłużej?
7. *(Koszt)* Czy ktoś inny (zespół, przełożony) pyta Cię o te statusy albo czeka na Twój przegląd? Jak często?
8. *(Alternatywy)* Co próbowałeś zrobić, żeby ten przegląd skrócić? Dlaczego to się (nie) przyjęło?
9. *(Maximo, dostęp)* Jak dziś wyciągasz dane z Maximo poza sam system? Czy ktoś już robi eksporty lub raporty? Kto decyduje, czy dane mogą wychodzić?
10. *(Sygnał decyzyjny)* Co musiałoby się zmienić, żebyś przestał robić ten przegląd ręcznie? Co by Cię zatrzymało przed rezygnacją z niego?
11. *(Zakończenie)* Czy mogę wrócić za tydzień z pytaniem o ten sam temat? Czy mogę zobaczyć (zanonimizowany) przykład Twojego filtra, zapytania lub raportu?

**Pogłębienia:** "Co dokładnie wtedy zrobiłeś?", "Kiedy to się ostatnio zdarzyło?", "Ile to zajęło?", "Co zrobiłeś potem?", "Dlaczego akurat tak?".

## Survey

Ankieta do kilku–kilkunastu osób z zespołu (tylko jeśli wywiady pokażą, że problem może być współdzielony):

1. *(Filtr)* Czy w ostatnim tygodniu sprawdzałeś/aś ręcznie status pracy w co najmniej dwóch z systemów: Jira, GitLab, Maximo? (tak / nie → koniec)
2. Które z nich sprawdzałeś/aś w ostatnim tygodniu? (wielokrotny wybór: Jira / GitLab / Maximo / inne)
3. Jak często robisz taki przegląd? (codziennie / kilka razy w tygodniu / raz w tygodniu / rzadziej)
4. Ile czasu zajmuje Ci łącznie taki przegląd w typowy dzień? (<5 min / 5-15 / 15-30 / >30)
5. Z jakich funkcji już korzystasz do tego celu? (wielokrotny wybór: zapisane filtry, powiadomienia e-mail, dashboard, Start Center, własny skrypt, żadne)
6. W ciągu ostatniego miesiąca: ile razy zauważyłeś/aś coś pilnego dopiero po czasie, bo wcześniej tego nie sprawdziłeś/aś? (0 / 1-2 / 3-5 / >5)
7. *(Otwarte)* Opisz ostatni raz, gdy przegląd tych systemów zajął więcej czasu, niż powinien. Co się wtedy stało?
8. *(Otwarte)* Opisz ostatni raz, gdy coś przeoczyłeś/aś w którymś z tych systemów. Co było tego skutkiem?
9. Czy próbowałeś/aś skrócić ten przegląd (skrypt, filtr, dashboard, powiadomienia)? (tak, działa / tak, porzuciłem/am / nie)

## Decision Criteria

- **Proceed (kontynuuj)** jeśli: dziennik pokazuje co najmniej ~20 minut dziennie na przegląd trzech systemów łącznie, **oraz** co najmniej 2 konkretne przypadki w miesiącu, w których przegląd był spóźniony lub coś przeoczono, **oraz** nie potrafisz wskazać natywnego filtru/subskrypcji, który to pokrywa, **oraz** właściciel Maximo potwierdza dopuszczalny kanał danych.
- **Narrow scope (zawęź)** jeśli: ból jest wyraźny tylko dla jednego lub dwóch źródeł (np. GitLab + Maximo, a Jira jest ok), lub tylko Ty masz ten problem. Wtedy zbuduj lokalny skrypt dla tych źródeł, bez planowania narzędzia zespołowego.
- **Do not build yet (nie buduj jeszcze)** jeśli: łączny przegląd trwa kilka minut i nie ma ani jednego pominięcia w dzienniku; albo dostęp do danych z Maximo nie jest uzgodniony, a to źródło jest głównym bólem.
- **Try existing tool/process first (najpierw istniejące narzędzie)** jeśli: nie próbowałeś jeszcze filtra Jira z subskrypcją e-mail, Saved Query / Start Center w Maximo i widoków GitLab (To-Do, pipeline'y). Spróbuj ich przez tydzień i dopiero wtedy wróć z pomiarem tego, czego nadal brakuje.

**Progi dla wywiadów (jeśli je robisz):** co najmniej 2 z 3-4 rozmówców opisuje bez podpowiedzi podobny poranny rytuał i konkretny niedawny koszt.
