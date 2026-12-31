# Valuation

A private daily study app: one short lesson, a few flashcards and the book pages behind them.

- **App:** React and Vite, in `src/`
- **Server:** one Vercel function, `api/app.js`, with its code in `server/`
- **Data:** Neon Postgres. `db/schema.sql` describes it. Book text and page images live only there.

## Run it

```
npm install
npm test
npm run dev      # needs .env.local, see .env.example
```

`npm test` uses an in-memory Postgres and an invented book, so it needs no secrets.

## Deploy

Import the repository in Vercel and set these environment variables:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Connection string for the `finance_app_web` role |
| `NEON_AUTH_URL` | Neon console, Better Auth, Auth URL |
| `ALLOWED_EMAIL` | The one Google address that may sign in |
| `ANTHROPIC_API_KEY` | A key from the Claude Console organization that holds the monthly API credit |
| `CRON_SECRET` | Any random text of 16 characters or more. Vercel sends it with the morning run |

The last two are only for the lesson writer. Vercel reads new values at the next deployment.

Then add the site's address to the trusted domains in Neon's Better Auth settings.

## How the day works

- The lesson is the first unfinished one for the chosen book whose `publish_on` date has come.
- Cards come back after 1, 3 or 7 days at first, and later as they are known better. About three in ten come from the books.
- Days change at midnight in Kuwait.
- Without a connection, today's lesson and cards still work. Ratings are sent once the phone is back online.

## How lessons get written

- `vercel.json` calls `/api/write` once a day at 03:00 UTC, between 06:00 and 07:00 in Kuwait on the Hobby plan.
- Each book is kept at three unread lessons. While that many wait, nothing is asked of Claude and nothing is spent.
- `server/writer.js` takes the pages after the last lesson, in lesson order, and asks Claude for one lesson in a fixed shape.
- `server/checks.js` then checks sizes, page references, sums and copied wording. After that Claude compares the lesson with the pages. A lesson with a fault is written once more, and dropped if it fails again.
- Every run leaves a row in `lesson_runs`, with the tokens it used. Settings shows the last one and has a button to write the next lesson now.
- At most six runs a day per book. `LESSON_MODEL` changes the model, `claude-opus-5-6` by default.
