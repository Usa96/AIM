import { createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'fa_session';
export const MAX_AGE = 90 * 24 * 3600;

// Signed with a key derived from the database secret: changing that secret signs everyone out.
const sign = (env, text) => createHmac('sha256', `session:${env.DATABASE_URL}`).update(text).digest('base64url');
const same = (a, b) => (a || '').toLowerCase() === (b || '').trim().toLowerCase();

export const isAllowed = (env, email) => Boolean(env.ALLOWED_EMAIL) && same(email, env.ALLOWED_EMAIL);

export function cookies(headers) {
  return Object.fromEntries((headers.get('cookie') || '').split(/; */).filter(Boolean).map((c) => {
    const i = c.indexOf('=');
    return [c.slice(0, i), c.slice(i + 1)];
  }));
}

export async function makeSession(env, { email, name }, now) {
  const text = Buffer.from(JSON.stringify({ email, name, exp: +now + MAX_AGE * 1000 })).toString('base64url');
  return `${text}.${sign(env, text)}`;
}

export async function readSession(env, headers, now) {
  const [text, given = ''] = (cookies(headers)[COOKIE] || '').split('.');
  if (!text) return null;
  const want = Buffer.from(sign(env, text));
  const got = Buffer.from(given);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const s = JSON.parse(Buffer.from(text, 'base64url'));
  return s.exp > +now && isAllowed(env, s.email) ? s : null;
}

/** True if the request carries this secret as "Authorization: Bearer ...". Never true while the secret is missing or short. */
export function bearerIs(secret, headers) {
  if (!secret || secret.length < 16) return false;
  const h = (t) => createHmac('sha256', 'bearer').update(t).digest();
  return timingSafeEqual(h(`Bearer ${secret}`), h(headers.get('authorization') || ''));
}
