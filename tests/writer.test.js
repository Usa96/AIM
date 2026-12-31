import test from 'node:test';
import assert from 'node:assert/strict';
import { ENV, world } from './helpers.js';
import { copied, wrongSums } from '../server/checks.js';

const KEY = { ANTHROPIC_API_KEY: 'sk-test', CRON_SECRET: 'a-long-enough-secret' };
const DRAFT = {
  last_page: 20, title: 'Price is not value',
  steps: [
    { kind: 'idea', text: ['A price can hide a link between the parties.'], rows: [], invented: false, key: 'Ask who the parties were.', page_from: 19, page_to: 19 },
    { kind: 'rows', text: [], rows: [{ label: 'Whole', value: '1,000', amount: 1000 }, { label: 'Less repairs', value: '250', amount: 250 }, { label: 'Left', value: '750', amount: 750 }], invented: true, key: '1,000 − 250 = 750.', page_from: 19, page_to: 20 },
    { kind: 'work', text: ['Write the link beside the deal.'], rows: [], invented: false, key: 'Name the link.', page_from: 20, page_to: 20 },
  ],
  check: { question: 'Worth 400, repairs 100. What is left?', options: ['100', '300', '500'], answer: 1, explanation: '400 − 100 = 300.' },
  cards: [{ question: 'Q1?', answer: 'A1.' }, { question: 'Q2?', answer: 'A2.' }],
};
const reply = (value, more = {}) => Response.json({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(value) }], usage: { input_tokens: 100, output_tokens: 10 }, ...more });

/** Answers each call to Claude with the next item: a value, a Response or an Error. */
function claude(...answers) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const a = answers.shift();
    if (a instanceof Error) throw a;
    return a instanceof Response ? a : reply(a);
  };
  return { fetch, calls };
}
// The lessons already in the test library are done, so there is room for a new one.
async function ready(ai, { env = KEY, done = true } = {}) {
  const w = await world({ fetch: ai.fetch, env });
  if (done) await w.pg.exec("UPDATE lessons SET completed_at = '2026-12-20'");
  return w;
}
const lessons = async (w) => (await w.pg.query('SELECT *, publish_on::text AS day FROM lessons WHERE book_id = 1 ORDER BY seq')).rows;

test('a lesson is written from the next pages, checked, and saved with its cards', async () => {
  const ai = claude(DRAFT, { problems: [] });
  const w = await ready(ai);
  const r = await w.post('/api/write');
  assert.deepEqual([r.status, r.note], ['written', 'Price is not value']);
  const l = (await lessons(w)).at(-1);
  // Lesson B ended on page 14, the last of chapter 1. This book is taught out of order: chapter 3 comes before chapter 2.
  assert.deepEqual([l.seq, l.chapter, l.pdf_start, l.pdf_end, l.check_answer, l.day], [3, 3, 19, 20, '300', '2026-12-29']);
  assert.deepEqual(l.steps.map((s) => s.ref), ['Page 9', 'Example figures, not from the book', 'For your own reports, with page 10']);
  assert.deepEqual(l.steps[1].rows.map((x) => x.pct), [100, 25, 75]);
  assert.equal((await w.pg.query('SELECT * FROM flashcards WHERE lesson_id = $1', [l.id])).rows.length, 2);
  const [run] = (await w.pg.query('SELECT * FROM lesson_runs')).rows;
  assert.deepEqual([run.status, run.tokens_in, run.tokens_out, Number(run.lesson_id)], ['written', 200, 20, Number(l.id)]);
});
test('the question to Claude follows the API rules and holds only the pages of this lesson', async () => {
  const ai = claude(DRAFT, { problems: [] });
  await (await ready(ai)).post('/api/write');
  const { url, headers, body } = ai.calls[0];
  assert.equal(url, 'https://api.anthropic.com/v1/messages');
  assert.equal(headers['x-api-key'], 'sk-test'); assert.equal(headers['anthropic-version'], '2026-10-21');
  assert.equal(body.model, 'claude-opus-5-6');
  for (const k of ['temperature', 'thinking', 'tool_choice']) assert.equal(body[k], undefined);
  assert.match(body.messages[0].content, /pdf="19"[\s\S]*pdf="20"/); assert.doesNotMatch(body.messages[0].content, /pdf="(14|15|18)"/);
  const walk = (s) => { if (s?.type === 'object') { assert.equal(s.additionalProperties, false); assert.deepEqual(s.required, Object.keys(s.properties)); }
    for (const k of ['minItems', 'maxItems', 'minimum', 'maximum']) assert.ok(!(k in s), k);
    Object.values(s.properties || {}).forEach(walk); if (s.items) walk(s.items); };
  ai.calls.forEach((x) => walk(x.body.output_config.format.schema));
});
test('a lesson with a fault is written once more, with the fault named', async () => {
  const ai = claude({ ...DRAFT, check: { ...DRAFT.check, explanation: '400 − 100 = 200.' } }, DRAFT, { problems: [] });
  const w = await ready(ai);
  assert.equal((await w.post('/api/write')).status, 'written');
  assert.match(ai.calls[1].body.messages[0].content, /this sum is wrong: 400 - 100 = 200/);
});
test('a lesson that fails its checks twice is not saved', async () => {
  const ai = claude(DRAFT, { problems: ['Page 19 says the opposite.'] }, DRAFT, { problems: ['Page 19 still says the opposite.'] });
  const w = await ready(ai);
  const r = await w.post('/api/write');
  assert.equal(r.status, 'failed'); assert.match(r.note, /still says the opposite/);
  assert.equal((await lessons(w)).length, 2);
  const s = await w.get('/api/writer');
  assert.deepEqual([s.on, s.books[0].waiting, s.books[0].last.status], [true, 0, 'failed']);
});
test('nothing is asked or paid for while enough lessons wait', async () => {
  const ai = claude();
  const w = await ready(ai, { done: false });
  await w.pg.exec("INSERT INTO lessons (book_id,seq,chapter,title,pdf_start,pdf_end,body) VALUES (1,3,2,'C',15,15,''),(1,4,2,'D',16,16,'')");
  assert.equal((await w.post('/api/write')).status, 'enough');
  assert.equal(ai.calls.length, 0);
});
test('without an API key the app works and the writer says what is missing', async () => {
  const w = await ready(claude(), { env: {} });
  const r = await w.post('/api/write');
  assert.equal(r.status, 'off'); assert.match(r.note, /ANTHROPIC_API_KEY/);
  assert.equal((await w.get('/api/writer')).on, false);
  assert.equal((await w.call('GET', '/api/today')).status, 200);
});
test('the timer needs its secret, and a missing or short one opens nothing', async () => {
  const get = async (env, authorization) => (await (await world({ signedIn: false, env, fetch: claude().fetch })).call('GET', '/api/write', null, authorization ? { authorization } : {})).status;
  assert.equal(await get(KEY), 401);
  assert.equal(await get(KEY, 'Bearer wrong'), 401);
  assert.equal(await get({ ...KEY, CRON_SECRET: undefined }, 'Bearer undefined'), 401);
  assert.equal(await get({ ...KEY, CRON_SECRET: '' }, 'Bearer '), 401);
  assert.equal(await get({ ...KEY, CRON_SECRET: 'short' }, 'Bearer short'), 401);
  assert.equal((await (await world({ signedIn: false, env: KEY })).call('POST', '/api/write', {})).status, 401);
});
test('the timer writes for every book and reports a failure as one', async () => {
  const w = await world({ signedIn: false, env: KEY, fetch: claude(new Error('no network'), new Error('no network')).fetch });
  await w.pg.exec("UPDATE lessons SET completed_at = '2026-12-20'");
  const r = await w.call('GET', '/api/write', null, { authorization: `Bearer ${KEY.CRON_SECRET}` });
  assert.equal(r.status, 500);
  // Book 2 has two pages left in its only chapter, too little text for a lesson.
  assert.deepEqual((await r.json()).map((x) => x.status), ['failed', 'finished']);
});
test('two runs at the same time write one lesson', async () => {
  const ai = claude(DRAFT, { problems: [] });
  const w = await ready(ai);
  const r = await Promise.all([w.post('/api/write'), w.post('/api/write')]);
  assert.deepEqual(r.map((x) => x.status).sort(), ['busy', 'written']);
});
test('a run that was cut off blocks the next one for six minutes only', async () => {
  const w = await ready(claude(DRAFT, { problems: [] }));
  await w.pg.exec("INSERT INTO lesson_runs (book_id, status, started_at) VALUES (1, 'running', '2026-12-27T08:58:00Z')");
  assert.equal((await w.post('/api/write')).status, 'busy');
  w.now = new Date('2026-12-27T09:05:00Z');
  assert.equal((await w.post('/api/write')).status, 'written');
});
test('six runs a day is the most a book can cost', async () => {
  const ai = claude();
  const w = await ready(ai);
  await w.pg.exec("INSERT INTO lesson_runs (book_id, status, started_at) SELECT 1, 'failed', '2026-12-27T08:00:00Z' FROM generate_series(1,6)");
  assert.equal((await w.post('/api/write')).status, 'busy'); assert.equal(ai.calls.length, 0);
});
test('problems with the key or the credit are named, and the key is never repeated', async () => {
  const bad = (status, message) => Response.json({ error: { message } }, { status });
  const say = async (r) => (await (await ready(claude(r))).post('/api/write')).note;
  const a = await say(bad(401, 'invalid x-api-key sk-test'));
  assert.match(a, /refused the API key/); assert.doesNotMatch(a, /sk-test/);
  assert.match(await say(bad(400, 'Your credit balance is too low')), /No API credit left/);
  assert.match(await say(reply(DRAFT, { stop_reason: 'max_tokens' })), /stopped early/);
});
test('sums are worked out, with percentages, rounding and order', () => {
  for (const ok of ['100 + 84 − 72 = 112', '1,000 − 60 − 90 = 850', '600 ÷ 50 = 12 months', '83 ÷ 2,200 = 3.8%', '2 + 3 × 4 = 14', '100 × 5% = 5', '(5 + 10) × 2 + 3 = 33', 'in 2013 = nothing', '10 ÷ 3 = 3.33', 'EV 400 = 100 + 300']) assert.deepEqual(wrongSums(ok), [], ok);
  for (const no of ['100 + 84 − 72 = 113', '83 ÷ 2,200 = 4.8%', '2 + 3 × 4 = 20', '10 ÷ 3 = 3.4', '500\n400 − 100 = 200']) assert.equal(wrongSums(no).length, 1, no);
});
test('ten words in a row from the book are caught, whatever the punctuation', () => {
  const book = 'It is usually best to visit company facilities and interview\nmanagement fairly early in the process.';
  assert.equal(copied(['Best to visit company facilities, and interview management fairly early.'], book).length, 1);
  assert.equal(copied(['Visit the company early, once you know enough to ask good questions of management.'], book).length, 0);
});
