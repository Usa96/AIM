import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSession, readSession } from '../server/session.js';
const ENV = { DATABASE_URL: 'x', ALLOWED_EMAIL: 'Reader@Example.com' };
const now = new Date('2026-12-27T09:00:00Z');
const cookie = (v) => new Headers({ cookie: `other=1; fa_session=${v}` });

test('a session made here is accepted', async () => {
  const s = await makeSession(ENV, { email: 'reader@example.com', name: 'Umair' }, now);
  assert.equal((await readSession(ENV, cookie(s), now)).name, 'Umair');
});
test('a changed session is refused', async () => {
  const s = await makeSession(ENV, { email: 'reader@example.com', name: 'Umair' }, now);
  const [p, sig] = s.split('.');
  const forged = Buffer.from(JSON.stringify({ email: 'reader@example.com', name: 'X', exp: 9e12 })).toString('base64url');
  assert.equal(await readSession(ENV, cookie(`${forged}.${sig}`), now), null);
  assert.equal(await readSession(ENV, cookie(`${p}.`), now), null);
});
test('an old session is refused', async () => {
  const s = await makeSession(ENV, { email: 'reader@example.com' }, now);
  assert.equal(await readSession(ENV, cookie(s), new Date('2027-12-27T09:00:00Z')), null);
});
test('a session for an address that is no longer allowed is refused', async () => {
  const s = await makeSession(ENV, { email: 'reader@example.com' }, now);
  assert.equal(await readSession({ ...ENV, ALLOWED_EMAIL: 'new@example.com' }, cookie(s), now), null);
});
