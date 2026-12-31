-- The finance-app database. Book text and page images live only here, never in this repository.
CREATE TABLE books (
  id int PRIMARY KEY, title text NOT NULL, author text,
  file_bucket text, file_key text, pdf_pages int, created_at timestamptz DEFAULT now()
);
CREATE TABLE chapters (
  book_id int NOT NULL REFERENCES books(id), number int NOT NULL, title text NOT NULL,
  part text, part_title text, pdf_start int NOT NULL, pdf_end int NOT NULL,
  book_start int, book_end int, lesson_order int NOT NULL,
  PRIMARY KEY (book_id, number)
);
CREATE TABLE pages (
  book_id int NOT NULL REFERENCES books(id), pdf_page int NOT NULL, book_page int, chapter int,
  kind text NOT NULL, body text NOT NULL, body_layout text NOT NULL, picture_text text,
  search tsvector GENERATED ALWAYS AS (to_tsvector('english'::regconfig, body || ' ' || coalesce(picture_text, ''))) STORED,
  PRIMARY KEY (book_id, pdf_page), FOREIGN KEY (book_id, chapter) REFERENCES chapters(book_id, number)
);
CREATE INDEX pages_search ON pages USING gin (search);
CREATE TABLE page_images (
  book_id int NOT NULL REFERENCES books(id), pdf_page int NOT NULL, image bytea NOT NULL,
  crop int[], -- left, top, right, bottom of the printed area, then the picture's width and height
  PRIMARY KEY (book_id, pdf_page)
);
-- Reading text: paragraphs, headings and lists, with tables and formulas given as areas of the page.
CREATE TABLE page_text (
  book_id int NOT NULL REFERENCES books(id), pdf_page int NOT NULL, blocks jsonb NOT NULL,
  area real[], -- the printed area, in PDF points
  PRIMARY KEY (book_id, pdf_page)
);
CREATE TABLE chapter_files (
  book_id int NOT NULL, chapter int NOT NULL, pdf bytea NOT NULL,
  PRIMARY KEY (book_id, chapter), FOREIGN KEY (book_id, chapter) REFERENCES chapters(book_id, number)
);
CREATE TABLE lessons (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, book_id int NOT NULL REFERENCES books(id),
  seq int NOT NULL, chapter int NOT NULL, title text NOT NULL,
  pdf_start int NOT NULL, pdf_end int NOT NULL CHECK (pdf_end >= pdf_start),
  body text NOT NULL, steps jsonb,
  check_question text, check_options jsonb, check_answer text, check_explanation text,
  publish_on date, completed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (book_id, seq), FOREIGN KEY (book_id, chapter) REFERENCES chapters(book_id, number)
);
CREATE TABLE flashcards (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source text NOT NULL CHECK (source IN ('book', 'notion')), lesson_id bigint REFERENCES lessons(id),
  book_id int, chapter int, category text, question text NOT NULL, answer text NOT NULL,
  notion_url text UNIQUE, box int NOT NULL DEFAULT 1 CHECK (box BETWEEN 1 AND 5),
  due_on date NOT NULL DEFAULT CURRENT_DATE, created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (book_id, chapter) REFERENCES chapters(book_id, number)
);
CREATE TABLE reviews (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, card_id bigint NOT NULL REFERENCES flashcards(id),
  rating text NOT NULL CHECK (rating IN ('again', 'hard', 'good', 'easy')),
  box_before int, box_after int, next_due date, reviewed_at timestamptz NOT NULL DEFAULT now(),
  client_id text UNIQUE
);
CREATE TABLE page_reads (
  book_id int NOT NULL REFERENCES books(id), pdf_page int NOT NULL, read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (book_id, pdf_page)
);
CREATE TABLE chapters_done (
  book_id int NOT NULL, chapter int NOT NULL, done_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (book_id, chapter), FOREIGN KEY (book_id, chapter) REFERENCES chapters(book_id, number)
);
CREATE TABLE settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1), book_id int NOT NULL DEFAULT 1 REFERENCES books(id),
  cards_per_day int NOT NULL DEFAULT 10 CHECK (cards_per_day IN (5, 10, 20)),
  reading_size text NOT NULL DEFAULT 'medium' CHECK (reading_size IN ('small', 'medium', 'large'))
);
-- One row for each time the lesson writer started. Only one may run per book at a time.
CREATE TABLE lesson_runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, book_id int NOT NULL REFERENCES books(id),
  status text NOT NULL CHECK (status IN ('running', 'written', 'failed')), note text,
  lesson_id bigint REFERENCES lessons(id), tokens_in int, tokens_out int,
  started_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz
);
CREATE UNIQUE INDEX lesson_runs_one ON lesson_runs (book_id) WHERE status = 'running';
CREATE FUNCTION search_books(q text, only_book int DEFAULT NULL, max_rows int DEFAULT 20)
RETURNS TABLE (book_id int, book text, chapter int, chapter_title text, pdf_page int, book_page int, snippet text, rank real)
LANGUAGE sql STABLE AS $$
  SELECT p.book_id, b.title, p.chapter, c.title, p.pdf_page, p.book_page,
    ts_headline('english', p.body || ' ' || coalesce(p.picture_text, ''), query, 'MaxFragments=2, MaxWords=25, MinWords=10, StartSel=**, StopSel=**'),
    ts_rank_cd(p.search, query, 1)
  FROM websearch_to_tsquery('english', q) query
  JOIN pages p ON p.search @@ query JOIN books b ON b.id = p.book_id
  LEFT JOIN chapters c ON c.book_id = p.book_id AND c.number = p.chapter
  WHERE p.kind IN ('chapter', 'appendix', 'glossary') AND (only_book IS NULL OR p.book_id = only_book)
  ORDER BY 8 DESC, 1, 5 LIMIT max_rows
$$;
