import test from 'node:test';
import assert from 'node:assert/strict';
import { world } from './helpers.js';

test('nothing is served without signing in', async () => {
  const w = await world({ signedIn: false });
  for (const p of ['/api/today', '/api/cards', '/api/library', '/api/pages/1/11', '/api/text/1/1', '/api/files/1/1', '/api/search?q=terminal', '/api/lessons/1'])
    assert.equal((await w.call('GET', p)).status, 401, p);
  assert.equal((await w.call('POST', '/api/settings', { cards_per_day: 5 })).status, 401);
});
test('today shows the first unfinished lesson of the chosen book, with its check', async () => {
  const t = await (await world()).get('/api/today');
  assert.equal(t.name, 'Umair');
  assert.equal(t.lesson.title, 'Lesson A');
  assert.deepEqual(t.lesson.check.options, ['3', '4']);
  assert.equal(t.lessonDone, false);
  assert.deepEqual([t.reading.from, t.reading.to, t.reading.done], [11, 12, false]);
  assert.equal(t.book.offset, 10);
});
test('a finished lesson stays as today\'s lesson, and the next one waits for its day', async () => {
  const w = await world();
  await w.post('/api/lessons/1/complete');
  const t = await w.get('/api/today');
  assert.equal(t.lesson.title, 'Lesson A'); assert.equal(t.lessonDone, true); assert.equal(t.next.title, 'Lesson B');
  w.now = new Date('2026-12-28T09:00:00Z');
  assert.equal((await w.get('/api/today')).lesson.title, 'Lesson B');
});
test('there is no lesson when the next one is not published yet', async () => {
  const w = await world();
  await w.pg.exec("UPDATE lessons SET completed_at='2026-12-20' WHERE id=1");
  assert.equal((await w.get('/api/today')).lesson, null);
});
test('the day changes at midnight in Kuwait, not in London', async () => {
  const w = await world({ now: '2026-12-27T21:30:00Z' });
  await w.pg.exec("UPDATE lessons SET completed_at='2026-12-27T10:00:00Z' WHERE id=1");
  assert.equal((await w.get('/api/today')).lesson.title, 'Lesson B');
});
test('switching book changes the lesson and keeps the place in the other book', async () => {
  const w = await world();
  await w.post('/api/settings', { book_id: 2 });
  const t = await w.get('/api/today');
  assert.equal(t.lesson.title, 'Lesson Z'); assert.equal(t.book.offset, null);
  await w.post('/api/settings', { book_id: 1 });
  assert.equal((await w.get('/api/today')).lesson.title, 'Lesson A');
});
test('settings refuse values the app does not offer', async () => {
  const w = await world();
  assert.equal((await w.call('POST', '/api/settings', { cards_per_day: 7 })).status, 400);
  assert.equal((await w.call('POST', '/api/settings', { reading_size: 'huge' })).status, 400);
  assert.equal((await w.call('POST', '/api/settings', { book_id: 9 })).status, 400);
});
test('ten cards a day: three from the book, seven finance', async () => {
  const c = (await (await world()).get('/api/cards')).cards;
  assert.equal(c.length, 10);
  assert.equal(c.filter((x) => x.source === 'book').length, 3);
});
test('a rated card leaves the day and the rest stay the same length', async () => {
  const w = await world();
  const first = (await w.get('/api/cards')).cards[0];
  await w.post(`/api/cards/${first.id}/review`, { rating: 'good', client_id: 'a1' });
  const d = await w.get('/api/cards');
  assert.equal(d.done, 1); assert.equal(d.cards.length, 9);
  assert.ok(!d.cards.some((x) => x.id === first.id));
});
test('a card rated again comes back at the end of the same day', async () => {
  const w = await world();
  const first = (await w.get('/api/cards')).cards[0];
  await w.post(`/api/cards/${first.id}/review`, { rating: 'again', client_id: 'a1' });
  const d = await w.get('/api/cards');
  assert.equal(d.done, 0); assert.equal(d.cards.length, 10); assert.equal(d.cards.at(-1).id, first.id);
});
test('a rating sent twice counts once', async () => {
  const w = await world();
  const { id } = (await w.get('/api/cards')).cards[0];
  await w.post(`/api/cards/${id}/review`, { rating: 'good', client_id: 'same' });
  await w.post(`/api/cards/${id}/review`, { rating: 'good', client_id: 'same' });
  const [card] = (await w.pg.query('SELECT box FROM flashcards WHERE id=$1', [id])).rows;
  assert.equal(card.box, 2);
  assert.equal((await w.pg.query('SELECT * FROM reviews')).rows.length, 1);
});
test('cards due for review come before new ones', async () => {
  const w = await world();
  await w.pg.exec("INSERT INTO reviews (card_id,rating,reviewed_at) VALUES (26,'good','2026-12-20'); UPDATE flashcards SET due_on='2026-12-26', box=2 WHERE id=26");
  assert.ok((await w.get('/api/cards')).cards.some((x) => x.id === 26));
});
test('when all ten are done nothing is left', async () => {
  const w = await world();
  for (const c of (await w.get('/api/cards')).cards) await w.post(`/api/cards/${c.id}/review`, { rating: 'easy', client_id: 'k' + c.id });
  const d = await w.get('/api/cards');
  assert.equal(d.cards.length, 0); assert.equal(d.done, 10);
});
test('cards can be practised by chapter', async () => {
  assert.equal((await (await world()).get('/api/cards?book=1&chapter=1')).cards.length, 6);
});
test('reading every page of a chapter marks it read', async () => {
  const w = await world();
  await w.post('/api/read', { book: 1, from: 11, to: 12 });
  assert.equal((await w.get('/api/today')).reading.done, true);
  const ch = async () => (await w.get('/api/library'))[0].chapters[0].state;
  assert.equal(await ch(), 'reading');
  await w.post('/api/read', { book: 1, from: 13, to: 14 });
  assert.equal(await ch(), 'read');
});
test('reading resumes at the first page not read yet', async () => {
  const w = await world();
  await w.post('/api/read', { book: 1, from: 11, to: 11 });
  assert.equal((await w.get('/api/today')).reading.next, 12);
  assert.equal((await w.get('/api/chapters/1/1')).next, 12);
  assert.equal((await w.get('/api/chapters/1/2')).next, 15);
});
test('reading outside the book is refused', async () => {
  const w = await world();
  assert.equal((await w.call('POST', '/api/read', { book: 1, from: 14, to: 9999 })).status, 400);
  assert.equal((await w.call('POST', '/api/read', { book: 1, from: 14, to: 12 })).status, 400);
});
test('the reader can mark a chapter read and undo it', async () => {
  const w = await world();
  await w.post('/api/chapters/1/3/done', { done: true });
  assert.equal((await w.get('/api/chapters/1/3')).done, true);
  await w.post('/api/chapters/1/3/done', { done: false });
  assert.equal((await w.get('/api/chapters/1/3')).done, false);
});
test('chapters come in lesson order', async () => {
  const [one] = await (await world()).get('/api/library');
  assert.deepEqual(one.chapters.map((c) => c.number), [1, 3, 2]);
  assert.equal(one.read, 0);
});
test('a chapter lists its lessons and what is still locked', async () => {
  const c = await (await world()).get('/api/chapters/1/1');
  assert.deepEqual(c.lessons.map((l) => l.state), ['today', 'locked']);
  assert.equal(c.cards, 6);
});
test('a lesson cannot be opened before its day', async () => {
  const w = await world();
  assert.equal((await w.call('GET', '/api/lessons/2')).status, 404);
  assert.equal((await w.call('POST', '/api/lessons/2/complete', {})).status, 404);
});
test('search groups pages by book and chapter, with a filter', async () => {
  const w = await world();
  const all = await w.get('/api/search?q=terminal%20value');
  assert.deepEqual(all.map((g) => [g.title, g.pages, g.chapters]), [['Book One', 3, 2], ['Book Two', 1, 1]]);
  assert.deepEqual(all[0].rows.find((r) => r.chapter === 2).pages, [16, 17]);
  assert.equal((await w.get('/api/search?q=terminal&book=2')).length, 1);
  assert.deepEqual(await w.get('/api/search?q=%20'), []);
});
test('a book page is a private picture', async () => {
  const w = await world();
  const r = await w.call('GET', '/api/pages/1/11');
  assert.equal(r.headers.get('content-type'), 'image/webp');
  assert.match(r.headers.get('cache-control'), /^private/);
  assert.equal(Buffer.from(await r.arrayBuffer()).toString('latin1').slice(0, 4), 'RIFF');
  assert.equal((await w.call('GET', '/api/pages/1/999')).status, 404);
});
test('unknown addresses and odd ids are refused, not crashed on', async () => {
  const w = await world();
  assert.equal((await w.call('GET', '/api/nope')).status, 404);
  assert.equal((await w.call('GET', '/api/lessons/abc')).status, 404);
  assert.equal((await w.call('POST', '/api/cards/1/review', { rating: 'maybe' })).status, 400);
});
test('a chapter says where the print sits on each page', async () => {
  assert.deepEqual((await (await world()).get('/api/chapters/1/1')).crops, { 11: [100, 50, 900, 1250, 1000, 1300] });
});
test('cards of a lesson that is not open yet stay out of practice', async () => {
  const w = await world();
  await w.pg.exec("INSERT INTO flashcards (source,lesson_id,book_id,chapter,question,answer,due_on) VALUES ('book',2,1,1,'later','a','2026-12-28')");
  assert.equal((await w.get('/api/cards?book=1&chapter=1')).cards.length, 6);
  assert.equal((await w.get('/api/chapters/1/1')).cards, 6);
});
test('the reading text of a chapter holds only its own pages', async () => {
  const r = await (await world()).get('/api/text/1/1');
  assert.deepEqual(Object.keys(r.pages), ['11', '12']);
  assert.deepEqual(r.pages[11], { blocks: [{ t: 'h', l: 1, x: ['First'] }], area: [1, 2, 3, 4] });
});
test('a chapter file is a private PDF', async () => {
  const w = await world();
  const r = await w.call('GET', '/api/files/1/1');
  assert.equal(r.headers.get('content-type'), 'application/pdf');
  assert.match(r.headers.get('cache-control'), /^private/);
  assert.equal(Buffer.from(await r.arrayBuffer()).toString(), '%PDF-');
  assert.equal((await w.call('GET', '/api/files/1/9')).status, 404);
  assert.equal((await w.call('GET', '/api/text/1/9')).status, 404);
});
