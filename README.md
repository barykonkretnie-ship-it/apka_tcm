# Fiszki TCM — nauka wzorców TCM

Polska mini gra **wzorzec → objawy** z białym tłem i tekstowymi kafelkami. Wybrany kafelek ciemnieje; po sprawdzeniu zielony oznacza trafienie, czerwony błędny wybór, żółty pominięty pasujący objaw.

## Uruchomienie

Node.js >=22; brak zależności npm i kluczy API.

```sh
cd /workspace/apka_tcm
npm start
```

Domyślny port 3000 można zmienić zmienną PORT. Serwer udostępnia wyłącznie katalog public. Wersja samodzielna `/workspace/korzenie-baza.html` zawiera skrypty i style; nie wymaga serwera ani dostępu do internetu do rozgrywki.

## Materiał

W katalogu są wszystkie **80 pozycji z tabel Kompendium** (okładka podaje 79), podzielone na działy i dostępne przez wyszukiwarkę. 65 pozycji ma odpowiadający opis Me & Qi; 9 tylko powiązany; 6 bez znalezionego dokładnego odpowiednika. Pięć rozbieżnych opisów jest dostępnych do czytania, poza punktowanym quizem. Nie użyto trzeciego źródła (skryptów), którego jeszcze nie dostarczono.

Na początku są trzy przyciski: Losuj wzorzec (jeden z 75 dostępnych), Sprawdź / ćwicz wzorzec (wybór z katalogu) i Ćwicz wzorce dla narządu (11 grup). W grupie można losować jeden wzorzec lub ćwiczyć wszystkie dostępne. Każdy wzorzec ma 12 propozycji objawów. Maksymalnie 100 pkt za wzorzec; proporcjonalnie za trafienia, z potrąceniem za błędne zaznaczenia, minimum 0. Powtórki dotyczą pomylonych wzorców i nie zwiększają rekordu pełnej sesji. Zapis tylko w tej przeglądarce, bez kont i synchronizacji; bieżący klucz postępów: korzenie-tcm-sources-v3.

**Robocze opracowanie edukacyjne**, bez klinicznej walidacji i bez zaleceń leczenia. Nazwy narządów oznaczają pojęcia TCM. Przed szerszym udostępnieniem materiał wymaga przeglądu przez nauczyciela. Szczegóły, adresy źródeł, numery stron i rozbieżności: [content/README.md](content/README.md).

## Rozwój i weryfikacja

Źródło opracowanej bazy: content/patterns.json. Logika losowania i punktacji: quiz-engine.js. Po świadomej zmianie kodu lub bazy:

```sh
npm run build
npm test
```

Build generuje public/questions.js i samodzielne pliki HTML w /workspace. Zależności ani narzędzia przeglądarkowe nie są wymagane do uruchomienia. Testy pokrywają kompletność wpisów, atrybucje, oddzielenie niejasnych pozycji, pule pytań i punktację; nie stanowią merytorycznej walidacji medycznej.

## Wdrożenie na Vercel

Projekt jest stroną statyczną. Konfiguracja vercel.json ustawia preset Other, instalację `npm ci --ignore-scripts --no-audit --no-fund`, build `npm run build -- --web-only` i katalog wyjściowy `public`. Nie uruchamia się server.js ani npm start na Vercel. Zmienne środowiskowe nie są wymagane.

Zaimportuj repozytorium `barykonkretnie-ship-it/apka_tcm` w Vercel, wybierz katalog główny repozytorium i Deploy. Przy połączeniu z GitHub kolejne wdrożenia mogą uruchamiać się po pushu.

Flaga --web-only nie tworzy pobieralnych plików w katalogu nadrzędnym. Katalogi źródłowych ekstrakcji nie są publicznymi zasobami witryny. Gra i katalog wzorców są publiczne po wdrożeniu; postępy nadal pozostają wyłącznie w przeglądarce użytkownika.

## Moduł: Zioła

Trzy quizy jednokrotnego wyboru (1 z 3, runda 10 pytań, powtórka pomyłek):

- **Dobierz zioło do wzorca** — np. „Niedobór Yin Serca” → jedno z trzech ziół.
- **Dobierz wzorzec do zioła** — zioło → jeden z trzech wzorców.
- **Dobierz zioło do objawów** — objawy wzorca → jedno z trzech ziół.

Do tego **Baza ziół**: 21 wzorców po dwa zioła, ★ oznacza zioło wiodące. Każde zioło jest pokazywane z nazwą pinyin, polską i łacińską (mniejszą czcionką).

- `content/ziola-wzorce.md` — źródłowa wiedza: tabele wzorzec → 2 zioła, skojarzenia, uwagi, zioła wiodące (opracowanie na podstawie Me & Qi).
- `content/herbs.json` — te same dane w formie do quizu; każdy wzorzec wskazuje (`patternRef`) odpowiadającą pozycję w `content/patterns.json`, z której quiz bierze objawy.
- `herb-engine.js` — logika quizów; `npm run build` łączy ją z danymi w `public/herbs.js`.

Błędne odpowiedzi pochodzą wyłącznie z wzorców innego narządu i innej rodziny (Qi/Yang, Yin/Krew/Jing, Wilgoć, Zastój, Yang w górę), więc np. Shu Di Huang nigdy nie jest „błędną” odpowiedzią dla Niedoboru Yin Serca. W quizie objawów pokazywane są tylko objawy, których nie mają wzorce stojące za błędnymi odpowiedziami.

## Moduł: Łańcuch przyczynowo-skutkowy

18 ogniw ze skryptu „Toksyny” (rozdz. 01, rycina „Łańcuchy przyczynowo-skutkowe”, Ryszard Grzebyk / Naturopath Opinion): od „Mama i tata” do „Choroba”, w trzech etapach. Kolejność odtwarza koncepcję autora skryptu; ćwiczenie służy zapamiętaniu jego treści.

- **Ułóż cały łańcuch** — 16 ogniw między stałym początkiem a końcem; klikasz je po kolei, z natychmiastową oceną.
- **Ułóż etap łańcucha** — te same ogniwa w trzech krótszych odcinkach.
- **Co jest dalej?** — ogniwo → wybór następnego z 3 propozycji (bez sąsiednich ogniw jako pułapek).
- **Zobacz łańcuch** — cała kolejność do nauki.

Każde kliknięcie jest sprawdzane od razu: poprawne ogniwo trafia do łańcucha, błędne mruga na czerwono i zostaje na liście. Wynik to liczba ogniw ułożonych za pierwszym razem; te, które wymagały kilku prób, są w łańcuchu zaznaczone na żółto. Dane: `content/chain.json`, logika: `chain-engine.js` (build generuje `public/chain.js`).
