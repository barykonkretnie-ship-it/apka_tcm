import test from 'node:test';
import assert from 'node:assert/strict';
import { chain, chainLinks, chainTasks, orderTask, checkOrder, nextQuestion } from '../public/chain.js';

const seeds = [0, .25, .5, .99].map(seed => () => seed);

test('łańcuch ze skryptu: 18 ogniw od „Mama i tata” do „Choroba”', () => {
  assert.equal(chainLinks.length, 18);
  assert.equal(new Set(chainLinks.map(l => l.id)).size, 18);
  assert.equal(chainLinks[0].label, 'Mama i tata');
  assert.equal(chainLinks.at(-1).label, 'Choroba');
  assert.deepEqual(chain.stages.map(s => chainLinks.filter(l => l.stage === s.id).length), [5, 8, 5]);
  const order = chainLinks.map(l => l.id);
  assert.ok(order.indexOf('alergie') + 1 === order.indexOf('odpornosciowy'));
  assert.ok(order.indexOf('odpornosciowy') + 1 === order.indexOf('zakazenia'));
});

test('zadania układania: początek i koniec stałe, pula nie jest gotowym rozwiązaniem', () => {
  for (const random of seeds) {
    const [full] = chainTasks('chain-full', random);
    assert.equal(full.start.id, 'rodzice');
    assert.equal(full.end.id, 'choroba');
    assert.equal(full.answer.length, 16);
    assert.notDeepEqual(full.pool, full.answer);
    assert.deepEqual([...full.pool].sort(), [...full.answer].sort());
    const stages = chainTasks('chain-stage', random);
    assert.deepEqual(stages.map(t => [t.start.id, t.end.id]), [['rodzice', 'toksyny'], ['psychika', 'zakazenia'], ['odpornosciowy', 'choroba']]);
    assert.deepEqual(stages.flatMap(t => t.answer), full.answer);
  }
});

test('ocena liczy poprawne połączenia, a nie pozycje', () => {
  const task = orderTask(chainLinks, 'Cały łańcuch');
  const perfect = checkOrder(task, task.answer);
  assert.deepEqual([perfect.correct, perfect.total, perfect.solved], [17, 17, true]);
  // Swapping the first two links breaks only three connections.
  const swapped = [task.answer[1], task.answer[0], ...task.answer.slice(2)];
  const result = checkOrder(task, swapped);
  assert.equal(result.solved, false);
  assert.equal(result.correct, 14);
});

test('„Co jest dalej?”: jedna poprawna odpowiedź, bez sąsiadów jako pułapek', () => {
  for (const [i, link] of chainLinks.slice(0, -1).entries()) for (const random of seeds) {
    const q = nextQuestion(link, random);
    assert.equal(q.answer, chainLinks[i + 1].id);
    assert.equal(new Set(q.options).size, 3);
    for (const id of q.options.filter(id => id !== q.answer)) {
      const j = chainLinks.findIndex(l => l.id === id);
      assert.ok(j !== i && Math.abs(j - (i + 1)) >= 2, `${link.id}: ${id}`);
    }
  }
  assert.equal(chainTasks('chain-next').length, 10);
});
