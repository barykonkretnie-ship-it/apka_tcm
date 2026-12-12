import { questions, patterns, shuffled, evaluate, symptomChoices, prepareQuestion } from './questions.js';
import { chain, chainLinks, chainModes, chainTasks, orderTask, checkOrder } from './chain.js';
import { herbs, herbPatterns, herbQuizzes, herbRound, herbQuestion, patternById, herbById, herbsOf } from './herbs.js';

const app = document.querySelector('#app');
const storageKey = 'korzenie-tcm-sources-v3';
let saved = { best: 0, sessions: 0 };
try {
  const value = JSON.parse(localStorage.getItem(storageKey));
  if (value && Number.isFinite(value.best) && Number.isInteger(value.sessions) && value.sessions >= 0) saved = { best: Math.max(0, value.best), sessions: value.sessions };
} catch { /* Rozgrywka działa również bez pamięci przeglądarki. */ }
let round = [], index = 0, points = 0, mistakes = [], answered = false, review = false;
let choices = [];

function home() {
  app.innerHTML = `<section class="start-screen"><div class="eyebrow">MODUŁ · WZORCE</div><h1>Jak chcesz ćwiczyć?</h1><p>Wybierz wzorzec i zaznacz pasujące do niego objawy.</p><div class="start-actions"><button type="button" class="start-action" id="random-pattern"><span class="action-number">01</span><span><strong>Losuj wzorzec</strong><small>Jeden losowy wzorzec z całej bazy</small></span><span aria-hidden="true">→</span></button><button type="button" class="start-action" id="catalog"><span class="action-number">02</span><span><strong>Sprawdź / ćwicz wzorzec</strong><small>Wyszukaj opis i wybierz konkretny wzorzec</small></span><span aria-hidden="true">→</span></button><button type="button" class="start-action" id="organ-groups"><span class="action-number">03</span><span><strong>Ćwicz wzorce dla narządu</strong><small>Wybierz grupę: Śledziona, Wątroba, Nerki…</small></span><span aria-hidden="true">→</span></button></div><p class="start-footnote">${patterns.length} pozycji w bazie · ${questions.length} dostępnych w ćwiczeniach<br>Kompendium + Me & Qi · źródła przy każdym wzorcu</p><div class="module-heading"><div class="eyebrow">MODUŁ · ZIOŁA</div><h2>Zioła TCM</h2><p>${herbPatterns.length} wzorców · ${herbs.length} ziół · przy każdym zielu nazwa pinyin, polska i łacińska.</p></div><div class="start-actions">${Object.entries(herbQuizzes).map(([kind, quiz], i) => `<button type="button" class="start-action herb-quiz" data-kind="${kind}"><span class="action-number">${String(i + 4).padStart(2, '0')}</span><span><strong>${quiz.title}</strong><small>${quiz.hint}</small></span><span aria-hidden="true">→</span></button>`).join('')}<button type="button" class="start-action" id="herb-catalog"><span class="action-number">07</span><span><strong>Baza ziół</strong><small>Wzorce i ich zioła według narządów · ★ zioła wiodące</small></span><span aria-hidden="true">→</span></button></div><p class="start-footnote">Opracowanie na podstawie Me & Qi · objawy z bazy wzorców (Kompendium + Me & Qi)</p><div class="module-heading"><div class="eyebrow">MODUŁ · ŁAŃCUCH</div><h2>Łańcuch przyczynowo-skutkowy</h2><p>${chainLinks.length} ogniw ze skryptu „Toksyny”: od „Mama i tata” do „Choroba”.</p></div><div class="start-actions">${Object.entries(chainModes).map(([mode, m], i) => `<button type="button" class="start-action chain-mode" data-mode="${mode}"><span class="action-number">${String(i + 8).padStart(2, '0')}</span><span><strong>${m.title}</strong><small>${m.hint}</small></span><span aria-hidden="true">→</span></button>`).join('')}<button type="button" class="start-action" id="chain-learn"><span class="action-number">11</span><span><strong>Zobacz łańcuch</strong><small>Wszystkie ogniwa po kolei, z podziałem na etapy</small></span><span aria-hidden="true">→</span></button></div></section>`;
  document.querySelector('#random-pattern').onclick = () => start([shuffled(questions)[0]], false);
  document.querySelector('#catalog').onclick = () => catalog();
  document.querySelector('#organ-groups').onclick = organGroups;
  document.querySelectorAll('.herb-quiz').forEach(b => b.onclick = () => startHerbs(b.dataset.kind));
  document.querySelector('#herb-catalog').onclick = herbCatalog;
  document.querySelectorAll('.chain-mode').forEach(b => b.onclick = () => startChain(b.dataset.mode));
  document.querySelector('#chain-learn').onclick = chainLearn;
}

function organGroups() {
  const groups = [...new Set(patterns.map(p => p.group))];
  app.innerHTML = `<section class="catalog organ-screen"><button class="text-button" id="groups-home">← Strona główna</button><div class="eyebrow">ĆWICZENIA WEDŁUG NARZĄDU</div><h1>Wybierz grupę</h1><p>Ćwicz wszystkie dostępne wzorce jednej grupy albo wybierz konkretny z jej listy.</p><div class="organ-grid">${groups.map((g,i) => { const available = questions.filter(q => q.group === g).length; return `<button type="button" class="organ-button" data-group="${i}"><strong>${g}</strong><span>${available} do ćwiczeń · ${patterns.filter(p => p.group === g).length} w bazie</span><span aria-hidden="true">→</span></button>`; }).join('')}</div></section>`;
  document.querySelector('#groups-home').onclick = home;
  document.querySelectorAll('.organ-button').forEach(b => b.onclick = () => catalog(groups[Number(b.dataset.group)]));
}

function start(pool, isReview) {
  round = shuffled(pool).map(q => prepareQuestion(questions.find(base => base.id === q.id) || q)); index = 0; points = 0; mistakes = []; review = isReview;
  showQuestion();
}

function showQuestion() {
  answered = false;
  const q = round[index];
  choices = symptomChoices(q);
  app.innerHTML = `<section class="quiz-shell"><div class="quiz-nav"><button class="text-button" id="back">← Strona główna</button><span>${review ? 'POWTÓRKA POMYŁEK' : 'WZORZEC → OBJAWY'}</span><strong>${points} pkt</strong></div><div class="question-progress"><span>Wzorzec ${index + 1} z ${round.length}</span><span>Zaznacz wszystkie pasujące objawy</span></div><div class="progress-track" role="progressbar" aria-label="Postęp quizu" aria-valuemin="0" aria-valuemax="${round.length}" aria-valuenow="${index}"><div style="width:${index / round.length * 100}%"></div></div><article class="pattern-heading"><span class="small-label">TWÓJ WZORZEC TCM</span><h1 tabindex="-1" id="question-heading">${q.name}</h1><p>Które objawy pasują do typowego obrazu tego wzorca? Zaznacz wszystkie właściwe.</p><span class="case-note">Ćwiczenie z opracowanego zestawu źródłowego. Objaw może należeć do kilku wzorców; to nie jest ocena kliniczna.</span></article><div id="symptom-form"><fieldset><legend>Wybierz objawy z poniższej listy</legend><div class="symptom-options">${choices.map((s, i) => `<button type="button" class="symptom-option" data-index="${i}" aria-pressed="false"><span class="symptom-text">${s}</span><span class="selection-status"></span></button>`).join('')}</div></fieldset><div class="check-bar"><span id="selection-count" aria-live="polite">Zaznaczono: 0</span><span>Do 100 pkt za wzorzec · błędne zaznaczenia obniżają wynik</span><button class="primary" id="check" type="button">Sprawdź odpowiedzi <span>→</span></button></div></div><div id="feedback" aria-live="polite"></div></section>`;
  document.querySelector('#back').onclick = home;
  document.querySelector('#check').onclick = answer;
  document.querySelectorAll('.symptom-option').forEach(button => button.onclick = () => {
    if (answered) return;
    button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
    const count = document.querySelectorAll('.symptom-option[aria-pressed="true"]').length;
    document.querySelector('#selection-count').textContent = `Zaznaczono: ${count}`;
    document.querySelector('#feedback').textContent = '';
  });
  document.querySelector('#question-heading').focus();
}

function answer() {
  if (answered) return;
  const q = round[index];
  const selected = [...document.querySelectorAll('.symptom-option[aria-pressed="true"]')].map(input => choices[Number(input.dataset.index)]);
  if (selected.length === 0) {
    document.querySelector('#feedback').innerHTML = '<p class="selection-hint">Najpierw zaznacz co najmniej jeden objaw na liście powyżej, a potem kliknij „Sprawdź odpowiedzi”.</p>';
    document.querySelector('.symptom-option').focus();
    return;
  }
  answered = true;
  const result = evaluate(q, selected);
  points += result.points;
  if (!result.correct) mistakes.push(q);
  document.querySelector('.quiz-nav strong').textContent = `${points} pkt`;
  document.querySelector('#check').disabled = true;
  document.querySelectorAll('.symptom-option').forEach(input => {
    input.disabled = true;
    const text = choices[Number(input.dataset.index)];
    const label = input;
    const checked = input.getAttribute('aria-pressed') === 'true';
    const status = label.querySelector('.selection-status');
    if (q.symptoms.includes(text)) {
      label.classList.add(checked ? 'hit' : 'missed');
      const origins = q.evidence.find(s => s.text === text)?.sources || [];
      status.textContent = (checked ? 'Trafienie' : 'Pominięty — pasuje') + ' · ' + origins.map(s => s === 'kompendium' ? 'Kompendium' : 'Me & Qi').join(' + ');
    } else if (checked) {
      label.classList.add('wrong'); status.textContent = 'Nie pasuje do tego zestawu';
    } else {
      status.textContent = 'Prawidłowo pominięty';
    }
  });
  document.querySelector('#feedback').innerHTML = `<div class="feedback ${result.correct ? '' : 'retry'}"><strong>${result.correct ? 'Wszystkie objawy dobrane poprawnie!' : 'Sprawdź oznaczenia przy objawach.'} +${result.points} pkt</strong><p>Trafienia: ${result.hits.length} · Pominięte pasujące: ${result.missed.length} · Błędnie zaznaczone: ${result.wrong.length}</p><p>${q.explanation}</p><div class="memory-clue"><span>ZAPAMIĘTAJ</span>${q.clue}</div>${sourcesMarkup(q)}</div><button class="primary" id="next">${index + 1 === round.length ? 'Zobacz wynik' : 'Następny wzorzec'} <span>→</span></button>`;
  document.querySelector('#next').onclick = () => { index++; index < round.length ? showQuestion() : finish(); };
  document.querySelector('#feedback').scrollIntoView({block: 'nearest'});
}

function finish() {
  const correct = round.length - mistakes.length;
  let persisted = true;
  if (!review && round.length === 8) {
    saved.sessions++; saved.best = Math.max(saved.best, points);
    try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch { persisted = false; }
  }
  app.innerHTML = `<section class="result"><div class="result-leaf">❧</div><div class="eyebrow">${review ? 'POWTÓRKA ZAKOŃCZONA' : 'KOLEJNY KROK ZA TOBĄ'}</div><h1>${mistakes.length ? 'Wiedza rośnie z powtórką.' : 'Pięknie łączysz kropki.'}</h1><p>Wzorce bez pomyłek: <strong>${correct} z ${round.length}</strong>. ${mistakes.length ? 'Wróć do trudniejszych wzorców i utrwal połączenia.' : 'Wszystkie wzorce rozpoznane. Wróć za jakiś czas, aby je utrwalić.'}</p><div class="result-score">${points}<span> / ${round.length * 100} pkt</span></div>${mistakes.length ? `<button class="primary" id="review">Powtórz pomyłki (${mistakes.length}) <span>↻</span></button>` : ''}<button class="${mistakes.length ? 'secondary' : 'primary'}" id="again">Losuj kolejny wzorzec <span>→</span></button><button class="text-button" id="home">Wróć na stronę główną</button>${!persisted ? '<p class="local-note">Przeglądarka nie pozwoliła zapisać wyniku. Możesz dalej grać.</p>' : ''}</section>`;
  const retry = document.querySelector('#review');
  if (retry) retry.onclick = () => start(mistakes, true);
  document.querySelector('#again').onclick = () => start([shuffled(questions)[0]], false);
  document.querySelector('#home').onclick = home;
}

function sourcesMarkup(pattern) {
  const status = pattern.sourceStatus === 'matched' ? 'Porównano odpowiadające sobie opisy.' : pattern.sourceStatus === 'related-only' ? 'Me & Qi: opis powiązany, bez automatycznego scalania.' : 'Brak dokładnego odpowiednika Me & Qi — opis z Kompendium.';
  return `<details class="sources"><summary>Źródła i uwagi do opracowania</summary><p>Kompendium TCM (1).pdf · strona ${pattern.page} PDF · pozycja ${pattern.number}.</p>${pattern.meandqi ? `<p><a href="${pattern.meandqi.url}" target="_blank" rel="noopener noreferrer">Me & Qi — ${pattern.meandqi.title.split(':')[0]} ↗</a> · odczyt: 25.10.2026</p>` : ''}<p>${status}</p>${pattern.note ? `<p class="source-note">${pattern.note}</p>` : ''}<p>Robocze opracowanie edukacyjne; nie zastępuje przeglądu przez nauczyciela TCM.</p></details>`;
}

function catalog(initialGroup = '') {
  app.innerHTML = `<section class="catalog"><button class="text-button" id="catalog-home">← Strona główna</button><div class="eyebrow">KOMPENDIUM + ME & QI</div><h1>${initialGroup || 'Baza wzorców'}</h1><p>Wszystkie 80 pozycji tabel z Kompendium (okładka podaje 79). Powtórzeń i wariantów nie usunięto. ${questions.length} pozycji jest dostępnych w ćwiczeniach; ${patterns.length - questions.length} czeka na wyjaśnienie rozbieżności.</p>${initialGroup ? `<div class="group-actions"><button class="primary" id="practice-group">Ćwicz wszystkie z grupy: ${initialGroup} <span>→</span></button><button class="secondary" id="random-group">Losuj z tej grupy <span>→</span></button><button class="text-button" id="change-group">← Wybierz inną grupę</button></div>` : ''}<div class="catalog-filters"><label>Szukaj wzorca lub objawu<input type="search" id="pattern-search" placeholder="np. Nerki, nocne poty, kaszel"></label><label>Dział<select id="pattern-group"><option value="">Wszystkie działy</option>${[...new Set(patterns.map(p => p.group))].map(g => `<option>${g}</option>`).join('')}</select></label></div><p id="catalog-count" aria-live="polite"></p><div id="pattern-list"></div></section>`;
  document.querySelector('#catalog-home').onclick = home;
  if (initialGroup) {
    const groupPool = questions.filter(q => q.group === initialGroup);
    document.querySelector('#pattern-group').value = initialGroup;
    document.querySelector('#practice-group').onclick = () => start(groupPool, false);
    document.querySelector('#random-group').onclick = () => start([shuffled(groupPool)[0]], false);
    document.querySelector('#change-group').onclick = organGroups;
  }
  const refresh = () => {
    const query = document.querySelector('#pattern-search').value.trim().toLocaleLowerCase('pl');
    const group = document.querySelector('#pattern-group').value;
    const found = patterns.filter(p => (!group || p.group === group) && `${p.name} ${p.symptoms.map(s => s.text).join(' ')}`.toLocaleLowerCase('pl').includes(query));
    document.querySelector('#catalog-count').textContent = `Wyniki: ${found.length} z ${patterns.length}`;
    document.querySelector('#pattern-list').innerHTML = found.length ? found.map(p => `<article class="pattern-entry"><div class="pattern-entry-top"><span>${String(p.number).padStart(2, '0')} · ${p.group}</span><span class="source-badge">${!p.quizEnabled ? 'Do wyjaśnienia' : p.sourceStatus === 'matched' ? 'Porównano 2 źródła' : 'Kompendium'}</span></div><h2>${p.name}</h2><ul>${p.symptoms.map(s => `<li>${s.text}<small>${s.sources.map(source => source === 'kompendium' ? 'Kompendium' : 'Me & Qi').join(' + ')}</small></li>`).join('')}</ul>${p.observations?.length ? `<div class="observations"><strong>Język i puls — opis z Kompendium</strong>${p.observations.map(o => `<p>${o.text}</p>`).join('')}</div>` : ''}${sourcesMarkup(p)}${p.quizEnabled ? `<button class="secondary practice-pattern" data-id="${p.id}">Ćwicz ten wzorzec <span>→</span></button>` : '<p class="source-note">Do czytania. Pozycja nie wchodzi do punktowanego quizu do czasu wyjaśnienia opisu.</p>'}</article>`).join('') : '<p>Brak wzorców dla wybranych filtrów.</p>';
    document.querySelectorAll('.practice-pattern').forEach(b => b.onclick = () => start([questions.find(q => q.id === b.dataset.id)], true));
  };
  document.querySelector('#pattern-search').oninput = refresh;
  document.querySelector('#pattern-group').onchange = () => {
    if (initialGroup) catalog(document.querySelector('#pattern-group').value);
    else refresh();
  };
  refresh();
}

let herbState = null;

function herbName(h, size = '', star = false) {
  return `<span class="herb-name ${size}"><span class="herb-pinyin">${h.pinyin}${star && h.leading ? ' <span class="leading-badge" title="Zioło wiodące — zapamiętaj jako pierwsze">★</span>' : ''}</span><span class="herb-polish">${h.polish}</span><span class="herb-latin">${h.latin}</span></span>`;
}

function patternCard(p, highlight = '') {
  return `<div class="herb-pattern-card"><span class="small-label">${p.organ.toLocaleUpperCase('pl')}</span><strong>${p.name}</strong>${p.association ? `<p>Skojarzenie: ${p.association}</p>` : ''}<div class="herb-pair">${herbsOf(p).map(h => `<div class="${h.id === highlight ? 'is-answer' : ''}">${herbName(h, '', true)}</div>`).join('')}</div>${herbsOf(p).some(h => p.note.includes(h.pinyin)) ? `<p class="source-note">${p.note}</p>` : ''}</div>`;
}

function startHerbs(kind, pool = null) {
  const round = pool ? shuffled(pool).map(q => herbQuestion(kind, q.herb || q.pattern)) : herbRound(kind);
  herbState = { kind, round, index: 0, correct: 0, mistakes: [], review: Boolean(pool) };
  showHerbQuestion();
}

function showHerbQuestion() {
  const { kind, round, index, correct, review } = herbState;
  const q = round[index];
  const quiz = herbQuizzes[kind];
  let subject;
  if (kind === 'pattern-herb') subject = `<span class="small-label">WZORZEC · ${q.pattern.organ.toLocaleUpperCase('pl')}</span><h1 tabindex="-1" id="question-heading">${q.pattern.name}</h1><p>Które zioło pasuje do tego wzorca? Wybierz jedno.</p>`;
  else if (kind === 'herb-pattern') subject = `<span class="small-label">ZIOŁO</span><h1 tabindex="-1" id="question-heading">${herbName(q.herb, 'large')}</h1><p>Do którego wzorca pasuje to zioło? Wybierz jeden.</p>`;
  else subject = `<span class="small-label">OBJAWY WZORCA</span><h1 tabindex="-1" id="question-heading" class="symptom-heading">Jakie zioło pasuje do tych objawów?</h1><ul class="symptom-list">${q.symptoms.map(s => `<li>${s}</li>`).join('')}</ul><p>Objawy jednego wzorca z bazy. Wybierz jedno zioło.</p>`;
  const option = id => kind === 'herb-pattern' ? `<span class="symptom-text"><strong class="option-title">${patternById(id).name}</strong></span>` : herbName(herbById(id));
  app.innerHTML = `<section class="quiz-shell herb-shell"><div class="quiz-nav"><button class="text-button" id="back">← Strona główna</button><span>${review ? 'POWTÓRKA POMYŁEK' : quiz.label}</span><strong>${correct} / ${round.length}</strong></div><div class="question-progress"><span>Pytanie ${index + 1} z ${round.length}</span><span>${quiz.title}</span></div><div class="progress-track" role="progressbar" aria-label="Postęp quizu" aria-valuemin="0" aria-valuemax="${round.length}" aria-valuenow="${index}"><div style="width:${index / round.length * 100}%"></div></div><article class="pattern-heading">${subject}</article><div class="single-options">${q.options.map(id => `<button type="button" class="symptom-option single-option" data-id="${id}">${option(id)}<span class="selection-status"></span></button>`).join('')}</div><div id="feedback" aria-live="polite"></div></section>`;
  document.querySelector('#back').onclick = home;
  document.querySelectorAll('.single-option').forEach(button => button.onclick = () => answerHerb(button.dataset.id));
  document.querySelector('#question-heading').focus();
}

function answerHerb(chosen) {
  const { kind, round, index } = herbState;
  const q = round[index];
  if (q.chosen) return;
  q.chosen = chosen;
  const ok = chosen === q.answer;
  if (ok) herbState.correct++; else herbState.mistakes.push(q);
  document.querySelector('.quiz-nav strong').textContent = `${herbState.correct} / ${round.length}`;
  document.querySelectorAll('.single-option').forEach(button => {
    button.disabled = true;
    const id = button.dataset.id;
    const status = button.querySelector('.selection-status');
    if (id === q.answer) { button.classList.add(ok ? 'hit' : 'missed'); status.textContent = ok ? 'Dobrze!' : 'Poprawna odpowiedź'; }
    else if (id === chosen) {
      button.classList.add('wrong');
      status.textContent = kind === 'herb-pattern' ? 'Ten wzorzec ma inne zioła' : `To zioło: ${patternById(herbById(id).pattern).name}`;
    }
  });
  const pattern = q.pattern || patternById(q.herb.pattern);
  const last = index + 1 === round.length;
  document.querySelector('#feedback').innerHTML = `<div class="feedback ${ok ? '' : 'retry'}"><strong>${ok ? 'Dobrze!' : 'Nie tym razem.'}</strong>${kind === 'symptoms-herb' ? `<p>Te objawy opisują wzorzec: <strong>${pattern.name}</strong>.</p>` : ''}${patternCard(pattern, kind === 'herb-pattern' ? q.herb.id : q.answer)}</div><button class="primary" id="next">${last ? 'Zobacz wynik' : 'Następne pytanie'} <span>→</span></button>`;
  document.querySelector('#next').onclick = () => { herbState.index++; herbState.index < round.length ? showHerbQuestion() : finishHerbs(); };
  document.querySelector('#feedback').scrollIntoView({ block: 'nearest' });
}

function finishHerbs() {
  const { kind, round, correct, mistakes, review } = herbState;
  app.innerHTML = `<section class="result"><div class="result-leaf">✿</div><div class="eyebrow">${review ? 'POWTÓRKA ZAKOŃCZONA' : herbQuizzes[kind].label}</div><h1>${mistakes.length ? 'Wiedza rośnie z powtórką.' : 'Pięknie łączysz kropki.'}</h1><p>Zioła i wzorce łącz najpierw przez zioło wiodące (★), potem dokładaj drugie.</p><div class="result-score">${correct}<span> / ${round.length} poprawnych</span></div>${mistakes.length ? `<button class="primary" id="review">Powtórz pomyłki (${mistakes.length}) <span>↻</span></button>` : ''}<button class="${mistakes.length ? 'secondary' : 'primary'}" id="again">Nowa runda: ${herbQuizzes[kind].title} <span>→</span></button><button class="text-button" id="home">Wróć na stronę główną</button></section>`;
  const retry = document.querySelector('#review');
  if (retry) retry.onclick = () => startHerbs(kind, mistakes);
  document.querySelector('#again').onclick = () => startHerbs(kind);
  document.querySelector('#home').onclick = home;
}

function herbCatalog() {
  const sections = [...new Set(herbPatterns.map(p => p.section))];
  app.innerHTML = `<section class="catalog"><button class="text-button" id="catalog-home">← Strona główna</button><div class="eyebrow">MODUŁ · ZIOŁA</div><h1>Zioła do wzorców</h1><p>${herbPatterns.length} wzorców, po dwa zioła do każdego. ★ — zioło wiodące: zapamiętaj je jako pierwsze, drugie jako uzupełnienie skojarzenia. Opracowanie na podstawie Me & Qi; materiał edukacyjny, nie porada ani receptura.</p>${sections.map(section => `<h2 class="herb-section-title">${section}</h2><div class="herb-catalog-grid">${herbPatterns.filter(p => p.section === section).map(p => patternCard(p)).join('')}</div>`).join('')}</section>`;
  document.querySelector('#catalog-home').onclick = home;
}

let chainState = null;
const chainLabel = id => chainLinks.find(l => l.id === id).label;

function chainLearn() {
  app.innerHTML = `<section class="catalog"><button class="text-button" id="chain-home">← Strona główna</button><div class="eyebrow">MODUŁ · ŁAŃCUCH</div><h1>${chain.title}</h1><p>${chain.note}</p>${chain.stages.map(stage => `<h2 class="herb-section-title">${stage.title}</h2><ol class="chain-view" start="${chainLinks.findIndex(l => l.stage === stage.id) + 1}">${chainLinks.filter(l => l.stage === stage.id).map(l => `<li class="${l.fixed ? 'is-fixed' : ''}">${l.label}</li>`).join('')}</ol>`).join('')}<p class="source-note">Źródło: ${chain.source}</p><button class="primary" id="chain-start">Ułóż cały łańcuch <span>→</span></button></section>`;
  document.querySelector('#chain-home').onclick = home;
  document.querySelector('#chain-start').onclick = () => startChain('chain-full');
}

function startChain(mode) {
  chainState = { mode, tasks: chainTasks(mode), index: 0, correct: 0, total: 0, mistakes: 0 };
  mode === 'chain-next' ? showNextQuestion() : showOrderTask();
}

function chainNav(subtitle) {
  const { mode, tasks, index, correct, total } = chainState;
  return `<div class="quiz-nav"><button class="text-button" id="back">← Strona główna</button><span>${chainModes[mode].label}</span><strong>${correct} / ${total}</strong></div><div class="question-progress"><span>${mode === 'chain-next' ? 'Pytanie' : 'Zadanie'} ${index + 1} z ${tasks.length}</span><span>${subtitle}</span></div><div class="progress-track" role="progressbar" aria-label="Postęp" aria-valuemin="0" aria-valuemax="${tasks.length}" aria-valuenow="${index}"><div style="width:${index / tasks.length * 100}%"></div></div>`;
}

function showOrderTask() {
  const task = chainState.tasks[chainState.index];
  task.placed = [];
  task.checked = false;
  app.innerHTML = `<section class="quiz-shell chain-shell">${chainNav(task.title)}<article class="pattern-heading"><span class="small-label">${chainModes[chainState.mode].title.toLocaleUpperCase('pl')}</span><h1 tabindex="-1" id="question-heading">${task.title}</h1><p>Klikaj ogniwa w kolejności, od pierwszego po „${task.start.label}”. Kliknięte ogniwo w łańcuchu wraca na listę.</p></article><div class="chain-board"><ol class="chain-track" id="chain-track"></ol><div class="chain-pool-wrap"><span class="small-label">OGNIWA DO UŁOŻENIA</span><div class="chain-pool" id="chain-pool"></div></div></div><div class="check-bar"><span id="chain-count" aria-live="polite"></span><button class="primary" id="check" type="button" disabled>Sprawdź łańcuch <span>→</span></button></div><div id="feedback" aria-live="polite"></div></section>`;
  document.querySelector('#back').onclick = home;
  document.querySelector('#check').onclick = checkChain;
  renderOrder(task);
  document.querySelector('#question-heading').focus();
}

function renderOrder(task, result = null) {
  const step = (id, i) => {
    const mark = result ? (result.marks[i] ? 'hit' : 'wrong') : '';
    return `<li><button type="button" class="chain-link placed ${mark}" data-id="${id}" ${task.checked ? 'disabled' : ''}><span class="chain-number">${i + 1}</span><span class="chain-text">${chainLabel(id)}</span>${result ? `<span class="selection-status">${result.marks[i] ? 'Dobre połączenie' : 'Złe połączenie z poprzednim ogniwem'}</span>` : ''}</button></li>`;
  };
  const empty = task.answer.length - task.placed.length;
  document.querySelector('#chain-track').innerHTML = `<li><div class="chain-link fixed">${task.start.label}</div></li>${task.placed.map(step).join('')}${Array.from({ length: empty }, () => '<li><div class="chain-link slot">…</div></li>').join('')}<li><div class="chain-link fixed ${result ? (result.endOk ? 'hit' : 'wrong') : ''}">${task.end.label}</div></li>`;
  const pool = task.pool.filter(id => !task.placed.includes(id));
  document.querySelector('#chain-pool').innerHTML = pool.length ? pool.map(id => `<button type="button" class="chain-link loose" data-id="${id}">${chainLabel(id)}</button>`).join('') : `<p class="source-note">${task.checked ? 'Łańcuch sprawdzony.' : 'Wszystkie ogniwa ułożone — sprawdź łańcuch.'}</p>`;
  document.querySelector('#chain-count').textContent = `Ułożono: ${task.placed.length} z ${task.answer.length}`;
  document.querySelector('#check').disabled = task.checked || empty > 0;
  if (task.checked) return;
  document.querySelectorAll('.chain-link.loose').forEach(b => b.onclick = () => { task.placed.push(b.dataset.id); renderOrder(task); });
  document.querySelectorAll('.chain-link.placed').forEach(b => b.onclick = () => { task.placed = task.placed.filter(id => id !== b.dataset.id); renderOrder(task); });
}

function checkChain() {
  const task = chainState.tasks[chainState.index];
  if (task.checked) return;
  task.checked = true;
  const result = checkOrder(task, task.placed);
  chainState.correct += result.correct;
  chainState.total += result.total;
  if (!result.solved) chainState.mistakes++;
  document.querySelector('.quiz-nav strong').textContent = `${chainState.correct} / ${chainState.total}`;
  renderOrder(task, result);
  const last = chainState.index + 1 === chainState.tasks.length;
  document.querySelector('#feedback').innerHTML = `<div class="feedback ${result.solved ? '' : 'retry'}"><strong>${result.solved ? 'Cały odcinek ułożony poprawnie!' : `Poprawne połączenia: ${result.correct} z ${result.total}.`}</strong>${result.solved ? '' : `<p>Prawidłowa kolejność:</p><ol class="chain-view compact">${[task.start.id, ...task.answer, task.end.id].map(id => `<li>${chainLabel(id)}</li>`).join('')}</ol>`}</div>${result.solved ? '' : '<button class="secondary" id="retry">Ułóż ten odcinek jeszcze raz <span>↻</span></button>'}<button class="primary" id="next">${last ? 'Zobacz wynik' : 'Następny odcinek'} <span>→</span></button>`;
  const retry = document.querySelector('#retry');
  if (retry) retry.onclick = () => { chainState.tasks[chainState.index] = orderTask(chainLinks.filter(l => [task.start.id, ...task.answer, task.end.id].includes(l.id)), task.title); showOrderTask(); };
  document.querySelector('#next').onclick = () => { chainState.index++; chainState.index < chainState.tasks.length ? showOrderTask() : finishChain(); };
  document.querySelector('#feedback').scrollIntoView({ block: 'nearest' });
}

function showNextQuestion() {
  const q = chainState.tasks[chainState.index];
  app.innerHTML = `<section class="quiz-shell chain-shell">${chainNav(chainModes['chain-next'].title)}<article class="pattern-heading"><span class="small-label">OGNIWO ŁAŃCUCHA</span><h1 tabindex="-1" id="question-heading">${q.link.label}</h1><p>Co jest następnym ogniwem? Wybierz jedno.</p></article><div class="single-options">${q.options.map(id => `<button type="button" class="symptom-option single-option" data-id="${id}"><span class="symptom-text"><strong class="option-title">${chainLabel(id)}</strong></span><span class="selection-status"></span></button>`).join('')}</div><div id="feedback" aria-live="polite"></div></section>`;
  document.querySelector('#back').onclick = home;
  document.querySelectorAll('.single-option').forEach(button => button.onclick = () => {
    if (q.chosen) return;
    q.chosen = button.dataset.id;
    const ok = q.chosen === q.answer;
    chainState.total++;
    if (ok) chainState.correct++; else chainState.mistakes++;
    document.querySelector('.quiz-nav strong').textContent = `${chainState.correct} / ${chainState.total}`;
    document.querySelectorAll('.single-option').forEach(b => {
      b.disabled = true;
      if (b.dataset.id === q.answer) { b.classList.add(ok ? 'hit' : 'missed'); b.querySelector('.selection-status').textContent = ok ? 'Dobrze!' : 'Poprawna odpowiedź'; }
      else if (b.dataset.id === q.chosen) b.classList.add('wrong');
    });
    const i = chainLinks.findIndex(l => l.id === q.link.id);
    const last = chainState.index + 1 === chainState.tasks.length;
    document.querySelector('#feedback').innerHTML = `<div class="feedback ${ok ? '' : 'retry'}"><strong>${ok ? 'Dobrze!' : 'Nie tym razem.'}</strong><ol class="chain-view compact" start="${Math.max(1, i)}">${chainLinks.slice(Math.max(0, i - 1), i + 3).map(l => `<li class="${l.id === q.link.id || l.id === q.answer ? 'is-fixed' : ''}">${l.label}</li>`).join('')}</ol></div><button class="primary" id="next">${last ? 'Zobacz wynik' : 'Następne pytanie'} <span>→</span></button>`;
    document.querySelector('#next').onclick = () => { chainState.index++; chainState.index < chainState.tasks.length ? showNextQuestion() : finishChain(); };
    document.querySelector('#feedback').scrollIntoView({ block: 'nearest' });
  });
  document.querySelector('#question-heading').focus();
}

function finishChain() {
  const { mode, correct, total, mistakes } = chainState;
  app.innerHTML = `<section class="result"><div class="result-leaf">⛓</div><div class="eyebrow">${chainModes[mode].label}</div><h1>${mistakes ? 'Wiedza rośnie z powtórką.' : 'Pięknie łączysz ogniwa.'}</h1><p>${mode === 'chain-next' ? 'Poprawne odpowiedzi' : 'Poprawne połączenia między ogniwami'}.</p><div class="result-score">${correct}<span> / ${total}</span></div><button class="primary" id="again">Jeszcze raz: ${chainModes[mode].title} <span>→</span></button><button class="secondary" id="learn">Zobacz cały łańcuch <span>→</span></button><button class="text-button" id="home">Wróć na stronę główną</button></section>`;
  document.querySelector('#again').onclick = () => startChain(mode);
  document.querySelector('#learn').onclick = chainLearn;
  document.querySelector('#home').onclick = home;
}

home();
