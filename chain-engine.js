// Causal chain exercises. The order of `chain.links` is the answer key.
export const chainLinks = chain.links;
export const chainModes = {
  'chain-full': { title: 'Ułóż cały łańcuch', label: 'CAŁY ŁAŃCUCH', hint: 'Wszystkie ogniwa od „Mama i tata” do „Choroba”' },
  'chain-stage': { title: 'Ułóż etap łańcucha', label: 'ETAPY ŁAŃCUCHA', hint: 'Trzy krótsze odcinki, jeden po drugim' },
  'chain-next': { title: 'Co jest dalej?', label: 'NASTĘPNE OGNIWO', hint: 'Ogniwo → wybierz kolejne z 3 propozycji' },
};

export function mixChain(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const indexOf = id => chainLinks.findIndex(l => l.id === id);

// An ordering task: `answer` is the correct order of the movable links, `start`/`end` are shown fixed.
export function orderTask(links, title, random = Math.random) {
  const first = indexOf(links[0].id), last = indexOf(links.at(-1).id);
  const start = chainLinks[first].fixed === 'start' ? chainLinks[first] : chainLinks[first - 1];
  const end = chainLinks[last].fixed === 'end' ? chainLinks[last] : chainLinks[last + 1];
  const answer = links.filter(l => l !== start && l !== end).map(l => l.id);
  let pool = mixChain(answer, random);
  // Never hand out the pool already solved.
  if (pool.join() === answer.join()) pool = [...pool.slice(1), pool[0]];
  return { title, start, end, answer, pool };
}

export function chainTasks(mode, random = Math.random) {
  if (mode === 'chain-full') return [orderTask(chainLinks, 'Cały łańcuch', random)];
  if (mode === 'chain-stage') return chain.stages.map(s => orderTask(chainLinks.filter(l => l.stage === s.id), s.title, random));
  return mixChain(chainLinks.slice(0, -1), random).slice(0, 10).map(link => nextQuestion(link, random));
}

export function nextQuestion(link, random = Math.random) {
  const i = indexOf(link.id);
  const answer = chainLinks[i + 1].id;
  // Wrong options sit at least two links away, so neither neighbour is offered as a trap.
  const wrong = mixChain(chainLinks.filter((_, j) => j !== i && Math.abs(j - (i + 1)) >= 2), random).slice(0, 2).map(l => l.id);
  return { link, answer, options: mixChain([answer, ...wrong], random) };
}

// Places a link only if it is the next one in the chain. A miss marks the current step,
// so the score counts links placed on the first try.
export function tryPlace(task, id) {
  task.placed ??= [];
  task.missed ??= new Set();
  if (id === task.answer[task.placed.length]) {
    task.placed.push(id);
    return true;
  }
  task.missed.add(task.placed.length);
  return false;
}

export function taskScore(task) {
  return { firstTry: task.answer.length - (task.missed?.size ?? 0), total: task.answer.length, mistakes: task.missed?.size ?? 0 };
}
