// Five boxes. The higher the box, the longer a card waits before it comes back.
const GOOD = [3, 7, 14, 30, 60];
const EASY = [7, 14, 30, 60, 120];

export const intervals = (box) => ({ again: 0, hard: 1, good: GOOD[box - 1], easy: EASY[box - 1] });

export function nextReview(box, rating, today) {
  const due = new Date(`${today}T00:00:00Z`);
  due.setUTCDate(due.getUTCDate() + intervals(box)[rating]);
  const to = { again: 1, hard: box, good: Math.min(5, box + 1), easy: Math.min(5, box + 2) }[rating];
  return { box: to, due: due.toISOString().slice(0, 10) };
}
