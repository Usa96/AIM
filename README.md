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

Import the repository in Vercel and set three environment variables:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Connection string for the `finance_app_web` role |
| `NEON_AUTH_URL` | Neon console, Better Auth, Auth URL |
| `ALLOWED_EMAIL` | The one Google address that may sign in |

Then add the site's address to the trusted domains in Neon's Better Auth settings.

## How the day works

- The lesson is the first unfinished one for the chosen book whose `publish_on` date has come.
- Cards come back after 1, 3 or 7 days at first, and later as they are known better. About three in ten come from the books.
- Days change at midnight in Kuwait.
- Without a connection, today's lesson and cards still work. Ratings are sent once the phone is back online.
