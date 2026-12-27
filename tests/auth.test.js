import test from 'node:test';
import assert from 'node:assert/strict';
import { world } from './helpers.js';

const CH = '__Secure-neon-auth.session_challange';
const json = (b, cookies = []) => { const h = new Headers({ 'content-type': 'application/json' }); cookies.forEach((c) => h.append('set-cookie', c)); return new Response(JSON.stringify(b), { headers: h }); };
function google(user) {
  const seen = [];
  return { seen, fetch: async (url, init = {}) => {
    seen.push([String(url), init]);
    if (String(url).includes('/sign-in/social')) return json({ url: 'https://accounts.google.com/x', redirect: true }, [`${CH}=c%3D1; Path=/; HttpOnly; Secure; SameSite=None; Partitioned`]);
    return json(user ? { user, session: {} } : null);
  } };
}
const back = (w) => w.call('GET', '/api/auth/callback?neon_auth_session_verifier=v1', null, { cookie: `${CH}=c%3D1` });

test('sign-in sends the reader to Google and remembers the challenge', async () => {
  const g = google(); const w = await world({ signedIn: false, fetch: g.fetch });
  const r = await w.call('POST', '/api/auth/sign-in', {});
  assert.equal((await r.json()).url, 'https://accounts.google.com/x');
  assert.match(r.headers.get('set-cookie'), /session_challange=c%3D1.*HttpOnly/);
  assert.equal(JSON.parse(g.seen[0][1].body).callbackURL, 'https://app.example/api/auth/callback');
});
test('the allowed address gets in', async () => {
  const g = google({ email: 'Reader@example.com', emailVerified: true, name: 'Umair Shahid' });
  const w = await world({ signedIn: false, fetch: g.fetch });
  const r = await back(w);
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/');
  const s = r.headers.getSetCookie().find((c) => c.startsWith('fa_session='));
  assert.match(s, /HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await w.call('GET', '/api/today', null, { cookie: s.split(';')[0] })).status, 200);
  assert.match(g.seen[0][0], /get-session\?neon_auth_session_verifier=v1/);
});
for (const [what, user] of [['another address', { email: 'someone@else.com', emailVerified: true }], ['an unverified address', { email: 'reader@example.com', emailVerified: false }], ['no session', null]])
  test(`${what} is turned away`, async () => {
    const r = await back(await world({ signedIn: false, fetch: google(user).fetch }));
    assert.equal(r.headers.get('location'), '/?denied=1');
    assert.ok(!r.headers.getSetCookie().some((c) => /^fa_session=[^;]/.test(c)));
  });
test('signing out clears the session', async () => {
  const r = await (await world()).call('POST', '/api/auth/sign-out', {});
  assert.match(r.headers.get('set-cookie'), /fa_session=; .*Max-Age=0/);
});
