import { neon } from '@neondatabase/serverless';

export function makeDeps(env = process.env) {
  for (const k of ['DATABASE_URL', 'NEON_AUTH_URL', 'ALLOWED_EMAIL']) if (!env[k]) throw new Error(`${k} is not set`);
  const sql = neon(env.DATABASE_URL);
  return { env, now: () => new Date(), fetch: globalThis.fetch, query: (text, params) => sql.query(text, params) };
}
