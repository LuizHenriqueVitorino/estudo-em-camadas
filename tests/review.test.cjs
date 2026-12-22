const { test } = require('node:test');
const assert = require('node:assert/strict');
const { queue, schedule } = require('../src/shared/review.js');

const cards = [
  { id: 'future', kind: 'card', due: 200 },
  { id: 'due', kind: 'card', due: 50 },
  { id: 'note', kind: 'note', due: 10 }
];
test('lista cartões vencidos e permite revisão antecipada', () => {
  assert.deepEqual(queue(cards, {}, 100).map(x => x.id), ['due']);
  assert.deepEqual(queue(cards, { practiceId: 'future' }, 100).map(x => x.id), ['due', 'future']);
  assert.equal(cards[0].id, 'future');
});
test('revisar todos mantém apenas os ainda não avaliados', () => {
  const state = { all: true, reviewedIds: new Set(['due']) };
  assert.deepEqual(queue(cards, state, 100).map(x => x.id), ['future']);
  assert.deepEqual(queue(cards, state, 300).map(x => x.id), ['future']);
});
test('agenda cada avaliação sem alterar o cartão original', () => {
  const intervals = { again: 600000, hard: 86400000, good: 259200000, easy: 604800000 };
  for (const [rating, interval] of Object.entries(intervals)) {
    const result = schedule(cards[1], rating, 100);
    assert.equal(result.due, 100 + interval);
    assert.equal(result.reviews, 1);
    assert.equal(result.lastReviewed, 100);
  }
  assert.equal(cards[1].due, 50);
  assert.throws(() => schedule(cards[1], 'unknown', 100));
});
