import test from 'node:test';
import assert from 'node:assert/strict';
import { nextReview, intervals } from '../server/schedule.js';

test('a new card comes back today, in 1, 3 or 7 days', () => {
  assert.deepEqual(intervals(1), { again: 0, hard: 1, good: 3, easy: 7 });
});
test('a card known well for longer waits longer', () => {
  assert.ok(intervals(3).good > intervals(2).good && intervals(2).good > intervals(1).good);
});
test('good moves a card up one box and sets the date', () => {
  assert.deepEqual(nextReview(1, 'good', '2026-12-30'), { box: 2, due: '2027-01-02' });
});
test('again sends a card back to box 1, due the same day', () => {
  assert.deepEqual(nextReview(4, 'again', '2026-12-27'), { box: 1, due: '2026-12-27' });
});
test('a card never leaves the five boxes', () => {
  assert.equal(nextReview(5, 'easy', '2026-12-27').box, 5);
  assert.equal(nextReview(1, 'hard', '2026-12-27').box, 1);
});
