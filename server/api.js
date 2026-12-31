import { callback, signIn, signOut } from './auth.js';
import { intervals, nextReview } from './schedule.js';
import { bearerIs, readSession } from './session.js';
import { READY, writeAll, writeLesson, writerState } from './writer.js';

const TZ = 'Asia/Kuwait';
const dayOf = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const missing = () => json({ error: 'not found' }, 404);
const bad = (error) => json({ error }, 400);

const LESSON = `id::int, book_id AS book, seq, chapter, title, pdf_start AS "from", pdf_end AS "to", steps,
  check_question AS question, check_options AS options, check_answer AS answer, check_explanation AS explanation,
  (completed_at AT TIME ZONE '${TZ}')::date::text AS completed`;
const lessonOut = (l) => l && {
  id: l.id, book: l.book, seq: l.seq, chapter: l.chapter, title: l.title, from: l.from, to: l.to, steps: l.steps || [],
  completed: l.completed, check: l.question ? { question: l.question, options: l.options, answer: l.answer, explanation: l.explanation } : null,
};

// A card made for a lesson waits until that lesson is open.
const OPEN_CARD = 'NOT EXISTS (SELECT 1 FROM lessons o WHERE o.id = f.lesson_id AND o.publish_on > $3::date)';

const settings = async (c) => (await c.query('SELECT book_id, cards_per_day, reading_size FROM settings WHERE id = 1'))[0];

// Today's lesson is the one finished today or, before that, the first unfinished one whose day has come.
async function lessonOf(c, book) {
  const [l] = await c.query(`SELECT ${LESSON} FROM lessons
    WHERE book_id = $1 AND ((completed_at IS NULL AND (publish_on IS NULL OR publish_on <= $2::date))
      OR (completed_at AT TIME ZONE '${TZ}')::date = $2::date)
    ORDER BY (completed_at IS NULL), completed_at DESC, seq LIMIT 1`, [book, c.today]);
  return lessonOut(l);
}

async function library(c, current = {}) {
  const books = await c.query('SELECT id, title, author FROM books ORDER BY id');
  const chapters = await c.query(`SELECT c.book_id, c.number, c.title, c.part, c.part_title, c.pdf_start AS "from", c.pdf_end AS "to",
      c.book_start, c.book_end, c.lesson_order, (d.chapter IS NOT NULL) AS done,
      EXISTS (SELECT 1 FROM page_reads r WHERE r.book_id = c.book_id AND r.pdf_page BETWEEN c.pdf_start AND c.pdf_end) AS begun
    FROM chapters c LEFT JOIN chapters_done d ON d.book_id = c.book_id AND d.chapter = c.number
    ORDER BY c.book_id, c.lesson_order`);
  return books.map((b) => {
    const mine = chapters.filter((x) => x.book_id === b.id);
    const f = mine.find((x) => x.book_start != null);
    return {
      ...b, offset: f ? f.from - f.book_start : null,
      lastPage: Math.max(...mine.map((x) => x.book_end ?? x.to)), read: mine.filter((x) => x.done).length,
      chapters: mine.map((x) => ({
        number: x.number, title: x.title, part: x.part, partTitle: x.part_title, from: x.from, to: x.to,
        last: x.lesson_order > x.number, state: x.done ? 'read' : x.begun || current[b.id] === x.number ? 'reading' : '',
      })),
    };
  });
}

async function cards(c, perDay, only) {
  const cols = `f.id::int, f.source, f.book_id AS book, f.chapter, f.category, f.question, f.answer, f.box`;
  const out = (rows) => rows.map(({ last, seen, ...r }) => ({ ...r, days: intervals(r.box) }));
  if (only) return { done: 0, cards: out(await c.query(`SELECT ${cols} FROM flashcards f WHERE f.book_id = $1 AND f.chapter = $2 AND ${OPEN_CARD} ORDER BY f.id`, [...only, c.today])) };
  const day = `(r.reviewed_at AT TIME ZONE '${TZ}')::date = $1::date`;
  const [{ done }] = await c.query(`SELECT count(*)::int AS done FROM (
    SELECT DISTINCT ON (r.card_id) r.rating FROM reviews r WHERE ${day} ORDER BY r.card_id, r.id DESC) x WHERE rating <> 'again'`, [c.today]);
  const left = Math.max(0, perDay - done);
  // Cards already seen before come first, the longest overdue on top. New ones follow in a mixed order.
  const rows = await c.query(`SELECT ${cols}, l.rating AS last, (l.rating IS NOT NULL) AS seen FROM flashcards f
    LEFT JOIN LATERAL (SELECT r.rating, ${day} AS today, r.id FROM reviews r WHERE r.card_id = f.id ORDER BY r.id DESC LIMIT 1) l ON true
    WHERE f.due_on <= $1::date AND NOT (coalesce(l.today, false) AND l.rating <> 'again')
    ORDER BY (coalesce(l.today, false)), (l.rating IS NULL), CASE WHEN l.rating IS NOT NULL THEN f.due_on END, l.id, md5(f.id::text)`, [c.today]);
  const again = rows.filter((r) => r.last === 'again').slice(0, left);
  const fresh = rows.filter((r) => r.last !== 'again');
  const room = left - again.length;
  const book = fresh.filter((r) => r.source === 'book');
  const other = fresh.filter((r) => r.source !== 'book');
  const nBook = Math.min(book.length, Math.max(Math.round(room * 0.3), room - other.length));
  return { done, cards: out([...book.slice(0, nBook), ...other.slice(0, room - nBook), ...again]) };
}

// The first page of a range that hasn't been read, or its first page once all of it has.
async function firstUnread(c, book, from, to) {
  const [{ p }] = await c.query(`SELECT min(p)::int AS p FROM generate_series($2::int, $3::int) p
    WHERE NOT EXISTS (SELECT 1 FROM page_reads r WHERE r.book_id = $1 AND r.pdf_page = p)`, [book, from, to]);
  return p;
}

async function today(c) {
  const s = await settings(c);
  const lesson = await lessonOf(c, s.book_id);
  const book = (await library(c, lesson ? { [s.book_id]: lesson.chapter } : {})).find((b) => b.id === s.book_id);
  const [next] = await c.query(`SELECT id::int, title, chapter, pdf_start AS "from", pdf_end AS "to" FROM lessons
    WHERE book_id = $1 AND completed_at IS NULL AND id <> $2 ORDER BY seq LIMIT 1`, [s.book_id, lesson?.id ?? 0]);
  const deck = await cards(c, s.cards_per_day);
  let reading = null;
  if (lesson) {
    const page = await firstUnread(c, s.book_id, lesson.from, lesson.to);
    reading = { from: lesson.from, to: lesson.to, chapter: lesson.chapter, next: page ?? lesson.from, done: page === null };
  }
  return { date: c.today, name: c.user.name, settings: s, book, lesson: lesson || null, lessonDone: Boolean(lesson?.completed), next: next || null, deck, reading };
}

async function review(c, id, body) {
  if (!['again', 'hard', 'good', 'easy'].includes(body.rating)) return bad('unknown rating');
  const [card] = await c.query('SELECT box FROM flashcards WHERE id = $1', [id]);
  if (!card) return missing();
  const n = nextReview(card.box, body.rating, c.today);
  // One statement, so a rating that arrives twice from a phone with a poor signal changes the card once.
  await c.query(`WITH r AS (INSERT INTO reviews (card_id, rating, box_before, box_after, next_due, reviewed_at, client_id)
      VALUES ($1, $2, $3, $4, $5::date, $6::timestamptz, $7) ON CONFLICT (client_id) DO NOTHING RETURNING card_id)
    UPDATE flashcards SET box = $4, due_on = $5::date WHERE id IN (SELECT card_id FROM r)`,
  [id, body.rating, card.box, n.box, n.due, c.now().toISOString(), String(body.client_id || crypto.randomUUID()).slice(0, 64)]);
  return json({ ok: true, ...n });
}

async function read(c, { book, from, to }) {
  if (![book, from, to].every(Number.isInteger) || to < from || to - from > 200) return bad('bad pages');
  const [{ n }] = await c.query('SELECT count(*)::int AS n FROM pages WHERE book_id = $1 AND pdf_page BETWEEN $2 AND $3', [book, from, to]);
  if (n !== to - from + 1) return bad('no such pages');
  await c.query('INSERT INTO page_reads (book_id, pdf_page) SELECT $1, p FROM generate_series($2::int, $3::int) p ON CONFLICT DO NOTHING', [book, from, to]);
  await c.query(`INSERT INTO chapters_done (book_id, chapter) SELECT c.book_id, c.number FROM chapters c
    WHERE c.book_id = $1 AND c.pdf_end >= $2 AND c.pdf_start <= $3 AND NOT EXISTS (
      SELECT 1 FROM generate_series(c.pdf_start, c.pdf_end) p WHERE NOT EXISTS (
        SELECT 1 FROM page_reads r WHERE r.book_id = c.book_id AND r.pdf_page = p)) ON CONFLICT DO NOTHING`, [book, from, to]);
  return json({ ok: true });
}

async function chapter(c, book, number) {
  const lesson = await lessonOf(c, book);
  const b = (await library(c, lesson ? { [book]: lesson.chapter } : {})).find((x) => x.id === book);
  const ch = b?.chapters.find((x) => x.number === number);
  if (!ch) return missing();
  const rows = await c.query(`SELECT id::int, title, pdf_start AS "from", pdf_end AS "to", (completed_at IS NOT NULL) AS done,
    (publish_on IS NULL OR publish_on <= $3::date) AS open FROM lessons WHERE book_id = $1 AND chapter = $2 ORDER BY seq`, [book, number, c.today]);
  const [{ n }] = await c.query(`SELECT count(*)::int AS n FROM flashcards f WHERE f.book_id = $1 AND f.chapter = $2 AND ${OPEN_CARD}`, [book, number, c.today]);
  const crops = await c.query('SELECT pdf_page, crop FROM page_images WHERE book_id = $1 AND pdf_page BETWEEN $2 AND $3 AND crop IS NOT NULL', [book, ch.from, ch.to]);
  return json({
    book: { id: b.id, title: b.title, offset: b.offset }, ...ch, done: ch.state === 'read', cards: n, crops: Object.fromEntries(crops.map((x) => [x.pdf_page, x.crop])), next: (await firstUnread(c, book, ch.from, ch.to)) ?? ch.from,
    lessons: rows.map(({ done, open, ...l }) => ({ ...l, state: l.id === lesson?.id ? 'today' : done ? 'done' : open ? 'open' : 'locked' })),
  });
}

async function search(c, q, book) {
  if (!q.trim()) return json([]);
  const rows = await c.query('SELECT book_id, book, chapter, chapter_title, pdf_page FROM search_books($1, $2::int, 300)', [q.slice(0, 200), book]);
  const groups = new Map();
  for (const r of rows) {
    const g = groups.get(r.book_id) || groups.set(r.book_id, { book: r.book_id, title: r.book, pages: 0, rows: new Map() }).get(r.book_id);
    const key = r.chapter ?? 0;
    const row = g.rows.get(key) || g.rows.set(key, { chapter: r.chapter, title: r.chapter_title || 'Back of the book', pages: [] }).get(key);
    g.pages += 1;
    row.pages.push(r.pdf_page);
  }
  return json([...groups.values()].sort((a, b) => a.book - b.book).map((g) => ({
    ...g, chapters: [...g.rows.keys()].filter(Boolean).length, rows: [...g.rows.values()],
  })));
}

async function saveSettings(c, body) {
  const ok = { cards_per_day: [5, 10, 20], reading_size: ['small', 'medium', 'large'], book_id: (await c.query('SELECT id FROM books')).map((b) => b.id) };
  for (const [k, v] of Object.entries(body)) {
    if (!ok[k]?.includes(v)) return bad(`bad ${k}`);
  }
  for (const [k, v] of Object.entries(body)) await c.query(`UPDATE settings SET ${k} = $1 WHERE id = 1`, [v]);
  return json(await settings(c));
}

async function picture(c, book, page) {
  const [r] = await c.query("SELECT encode(image, 'base64') AS b FROM page_images WHERE book_id = $1 AND pdf_page = $2", [book, page]);
  if (!r) return missing();
  return new Response(Buffer.from(r.b, 'base64'), { headers: { 'content-type': 'image/webp', 'cache-control': 'private, max-age=31536000, immutable' } });
}

const PRIVATE = 'private, max-age=';

async function text(c, book, number) {
  const rows = await c.query(`SELECT t.pdf_page, t.blocks, t.area FROM chapters c
    JOIN page_text t ON t.book_id = c.book_id AND t.pdf_page BETWEEN c.pdf_start AND c.pdf_end
    WHERE c.book_id = $1 AND c.number = $2 ORDER BY t.pdf_page`, [book, number]);
  if (!rows.length) return missing();
  const pages = Object.fromEntries(rows.map((r) => [r.pdf_page, { blocks: r.blocks, area: r.area }]));
  return Response.json({ pages }, { headers: { 'cache-control': `${PRIVATE}3600` } });
}

async function file(c, book, number) {
  const [r] = await c.query("SELECT encode(pdf, 'base64') AS b FROM chapter_files WHERE book_id = $1 AND chapter = $2", [book, number]);
  if (!r) return missing();
  return new Response(Buffer.from(r.b, 'base64'), { headers: { 'content-type': 'application/pdf', 'cache-control': `${PRIVATE}604800` } });
}

export async function handle(request, deps) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '').replace(/\/$/, '');
  const route = `${request.method} ${path}`;
  if (route === 'POST /auth/sign-in') return signIn(request, deps);
  if (route === 'GET /auth/callback') return callback(request, deps);
  if (route === 'POST /auth/sign-out') return signOut();

  // Vercel's daily timer. It has no session, so it proves itself with a shared secret.
  if (route === 'GET /write') {
    if (!bearerIs(deps.env.CRON_SECRET, request.headers)) return json({ error: 'not allowed' }, 401);
    const done = await writeAll({ ...deps, today: dayOf(deps.now()) });
    // A failed run answers with an error, so it shows up red in Vercel's log.
    return json(done, done.some((d) => ['failed', 'off'].includes(d.status)) ? 500 : 200);
  }

  const user = await readSession(deps.env, request.headers, deps.now());
  if (!user) return json({ error: 'sign in' }, 401);
  const c = { ...deps, user, today: dayOf(deps.now()) };
  const p = url.searchParams;
  let body = {};
  if (request.method === 'POST') {
    // A form on another site cannot send JSON, so this also blocks forged requests.
    if (!(request.headers.get('content-type') || '').startsWith('application/json')) return bad('send JSON');
    body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('send JSON');
  }

  if (route === 'GET /today') return json(await today(c));
  if (route === 'GET /cards') {
    const only = p.has('book') ? [Number(p.get('book')), Number(p.get('chapter'))] : null;
    if (only && !only.every(Number.isInteger)) return bad('bad chapter');
    return json(await cards(c, (await settings(c)).cards_per_day, only));
  }
  if (route === 'GET /library') {
    const now = {};
    for (const b of await c.query('SELECT id FROM books')) now[b.id] = (await lessonOf(c, b.id))?.chapter;
    return json(await library(c, now));
  }
  if (route === 'GET /search') return search(c, p.get('q') || '', p.get('book') ? Number(p.get('book')) || 0 : null);
  if (route === 'POST /settings') return saveSettings(c, body);
  if (route === 'GET /writer') return json(await writerState(c));
  // Asking by hand may go one past the usual number, so the button always has something to do.
  if (route === 'POST /write') return json(await writeLesson(c, (await settings(c)).book_id, READY + 1));
  if (route === 'POST /read') return read(c, body);

  let m;
  if ((m = route.match(/^GET \/pages\/(\d{1,4})\/(\d{1,5})$/))) return picture(c, +m[1], +m[2]);
  if ((m = route.match(/^GET \/(text|files)\/(\d{1,4})\/(\d{1,4})$/))) return (m[1] === 'text' ? text : file)(c, +m[2], +m[3]);
  if ((m = route.match(/^GET \/chapters\/(\d{1,4})\/(\d{1,4})$/))) return chapter(c, +m[1], +m[2]);
  if ((m = route.match(/^POST \/chapters\/(\d{1,4})\/(\d{1,4})\/done$/))) {
    if (!(await c.query('SELECT 1 FROM chapters WHERE book_id = $1 AND number = $2', [+m[1], +m[2]])).length) return missing();
    await c.query(body.done ? 'INSERT INTO chapters_done (book_id, chapter) VALUES ($1, $2) ON CONFLICT DO NOTHING' : 'DELETE FROM chapters_done WHERE book_id = $1 AND chapter = $2', [+m[1], +m[2]]);
    return json({ ok: true });
  }
  if ((m = route.match(/^POST \/cards\/(\d{1,9})\/review$/))) return review(c, +m[1], body);
  if ((m = route.match(/^(GET|POST) \/lessons\/(\d{1,9})(\/complete)?$/)) && (m[1] === 'POST') === Boolean(m[3])) {
    const open = 'id = $1 AND (publish_on IS NULL OR publish_on <= $2::date)';
    if (m[3]) await c.query(`UPDATE lessons SET completed_at = coalesce(completed_at, $3::timestamptz) WHERE ${open}`, [+m[2], c.today, c.now().toISOString()]);
    const [l] = await c.query(`SELECT ${LESSON} FROM lessons WHERE ${open}`, [+m[2], c.today]);
    if (!l) return missing();
    const [b] = await c.query('SELECT title, (SELECT pdf_start - book_start FROM chapters WHERE book_id = books.id AND book_start IS NOT NULL LIMIT 1) AS offset FROM books WHERE id = $1', [l.book]);
    return json({ ...lessonOut(l), bookTitle: b.title, offset: b.offset });
  }
  return missing();
}
