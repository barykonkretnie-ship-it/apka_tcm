// Deeptech Akcelerator — „Światło na zakręcie”.
// Wszystkie parametry, które warto stroić ręcznie, są w tym jednym pliku.

export const CONFIG = {
  // Kadr projektowy. Geometria i typografia liczone są w pikselach Full HD.
  width: 1920,
  height: 1080,

  // Czas jednej pętli animacji w sekundach. Fazy refleksów są okresowe
  // względem tej wartości, więc pętla pozostaje płynna dla każdego czasu.
  loopSeconds: 8,

  // Stałe ziarno losowe geometrii włókien. Ta sama wartość daje zawsze ten sam splot.
  seed: 20251202,

  // Jasność biegnącego refleksu (1 = wartość wyjściowa, 0 = brak refleksu).
  reflexIntensity: 1.0,
  // Jasność nieruchomego światła na zakręcie i drobnych błysków na włóknach.
  bendIntensity: 1.0,
  // Siła poświaty (bloom) wokół najjaśniejszych refleksów i próg, od którego się pojawia.
  glowStrength: 0.55,
  glowThreshold: 0.62,
  // Ekspozycja końcowego tone mappingu.
  exposure: 1.35,

  // Widoczność warstwy tytułu na starcie. Przełączanie w podglądzie: klawisz T lub ?title=0 / ?title=1.
  showTitle: true,

  // Najjaśniejszy punkt zakrętu (ok. 70% szerokości, 68% wysokości kadru).
  hotspot: [1312, 736],
  // Błękitna poświata nad zakrętem, na wznoszących się włóknach (jak w referencji).
  blueGlow: [1585, 430],

  // Paleta odczytana z referencji image.webp (granat w lewym górnym rogu, kobalt
  // i błękit wznoszących się włókien, turkusowo-zielony refleks w zakręcie).
  // Nakładka porównawcza: zapisz obraz jako public/akcelerator/reference.webp i naciśnij R.
  palette: {
    navyDeep: '#03072a',   // lewy górny róg, spokojne pole pod tytuł
    navy: '#06155a',       // tło wokół wiązki
    cobalt: '#1238c4',     // zewnętrzny łuk i wyjście włókien przy prawej krawędzi
    blue: '#1f6dff',       // główny błękit wznoszącej się części
    sky: '#4fa6ff',        // przejście z turkusu w błękit
    teal: '#15a9a6',       // wpływ wachlarza od dołu
    turquoise: '#3fe8b4',  // refleks na wewnętrznym łuku
    ice: '#e6fff6',        // rdzeń najmocniejszego błysku
  },
};
