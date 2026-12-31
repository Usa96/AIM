import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { handle } from '../server/api.js';
import { makeSession } from '../server/session.js';

export const ENV = { DATABASE_URL: 'postgresql://test-secret', NEON_AUTH_URL: 'https://auth.example/neondb/auth', ALLOWED_EMAIL: 'reader@example.com' };
const schema = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');

// An invented two-book library, so no real book text is needed to test the app.
const SEED = `
INSERT INTO books (id, title, author) VALUES (1, 'Book One', 'A. Writer'), (2, 'Book Two', 'B. Writer');
INSERT INTO chapters VALUES
 (1,1,'First','I','Start',11,14,1,4,1), (1,2,'Second','I','Start',15,18,5,8,3), (1,3,'Third','II','End',19,20,9,10,2),
 (2,1,'Only',NULL,NULL,5,8,NULL,NULL,1);
INSERT INTO pages (book_id,pdf_page,book_page,chapter,kind,body,body_layout)
 SELECT c.book_id, p, CASE WHEN c.book_id=1 THEN p-10 END, c.number, 'chapter', repeat('filler text number '||p||' ', CASE WHEN c.book_id=1 THEN 20 ELSE 1 END)||CASE WHEN p IN (12,16,17,6) THEN ' terminal value' ELSE '' END, '' FROM chapters c, generate_series(c.pdf_start,c.pdf_end) p;
INSERT INTO page_images VALUES (1, 11, '\\x5249464600', '{100,50,900,1250,1000,1300}');
INSERT INTO page_text VALUES (1, 11, '[{"t":"h","l":1,"x":["First"]}]', '{1,2,3,4}'), (1, 12, '[{"t":"p","x":["Text"]}]', '{1,2,3,4}'), (1, 15, '[]', NULL);
INSERT INTO chapter_files VALUES (1, 1, '\\x255044462d');
INSERT INTO settings (id) VALUES (1);
INSERT INTO lessons (book_id,seq,chapter,title,pdf_start,pdf_end,body,steps,check_question,check_options,check_answer,check_explanation,publish_on) VALUES
 (1,1,1,'Lesson A',11,12,'','[{"text":["Idea"]}]','2+2?','["3","4"]','4','Because.','2026-12-01'),
 (1,2,1,'Lesson B',13,14,'','[]','?','["a"]','a','','2026-12-28'),
 (2,1,1,'Lesson Z',5,6,'','[]','?','["a"]','a','','2026-12-01');
INSERT INTO flashcards (source,lesson_id,book_id,chapter,question,answer,due_on) SELECT 'book',1,1,1,'book q'||i,'a','2026-12-01' FROM generate_series(1,6) i;
INSERT INTO flashcards (source,category,question,answer,due_on) SELECT 'notion','DCF','fin q'||i,'a','2026-12-01' FROM generate_series(1,20) i;`;

export async function world({ now = '2026-12-27T09:00:00Z', fetch, signedIn = true, env = {} } = {}) {
  const pg = new PGlite();
  await pg.exec(schema + SEED);
  const w = { pg, now: new Date(now) };
  const deps = { query: async (sql, params) => (await pg.query(sql, params)).rows, now: () => w.now, env: { ...ENV, ...env }, fetch, pause: async () => {} };
  w.call = async (method, path, body, headers = {}) => {
    const h = { ...headers };
    if (signedIn) h.cookie = `fa_session=${await makeSession(ENV, { email: ENV.ALLOWED_EMAIL, name: 'Umair' }, w.now)}`;
    if (body) h['content-type'] = 'application/json';
    return handle(new Request('https://app.example' + path, { method, headers: h, body: body && JSON.stringify(body) }), deps);
  };
  w.get = async (p) => (await w.call('GET', p)).json();
  w.post = async (p, b = {}) => (await w.call('POST', p, b)).json();
  return w;
}
