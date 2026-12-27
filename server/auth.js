import { COOKIE, MAX_AGE, cookies, isAllowed, makeSession } from './session.js';

const FLAGS = 'Path=/; HttpOnly; Secure; SameSite=Lax';
const PREFIX = '__Secure-neon-auth.';
const PROXY = { 'x-neon-auth-middleware': 'true' };
const go = (to, set = []) => {
  const headers = new Headers({ location: to, 'cache-control': 'no-store' });
  set.forEach((c) => headers.append('set-cookie', c));
  return new Response(null, { status: 302, headers });
};

// Neon Auth runs the Google sign-in. Its cookies are passed on from this address, because
// Safari drops cookies that belong to another site.
export async function signIn(request, { env, fetch }) {
  const { origin } = new URL(request.url);
  const r = await fetch(`${env.NEON_AUTH_URL}/sign-in/social`, {
    method: 'POST', headers: { ...PROXY, 'content-type': 'application/json', origin },
    body: JSON.stringify({ provider: 'google', callbackURL: `${origin}/api/auth/callback`, errorCallbackURL: `${origin}/?denied=1` }),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data?.url) return Response.json({ error: 'sign-in is not available' }, { status: 502 });
  const headers = new Headers({ 'cache-control': 'no-store' });
  for (const c of r.headers.getSetCookie()) {
    const pair = c.split(';')[0];
    if (pair.startsWith(PREFIX)) headers.append('set-cookie', `${pair}; ${FLAGS}; Max-Age=600`);
  }
  return Response.json({ url: data.url }, { headers });
}

export async function callback(request, { env, fetch, now }) {
  const url = new URL(request.url);
  const mine = Object.entries(cookies(request.headers)).filter(([k]) => k.startsWith(PREFIX));
  const clear = mine.map(([k]) => `${k}=; ${FLAGS}; Max-Age=0`);
  const verifier = url.searchParams.get('neon_auth_session_verifier');
  if (!verifier || !mine.length) return go('/?denied=1', clear);
  const r = await fetch(`${env.NEON_AUTH_URL}/get-session?neon_auth_session_verifier=${encodeURIComponent(verifier)}`, {
    headers: { ...PROXY, origin: url.origin, cookie: mine.map(([k, v]) => `${k}=${v}`).join('; ') },
  });
  const user = r.ok ? (await r.json().catch(() => null))?.user : null;
  if (!user?.emailVerified || !isAllowed(env, user.email)) return go('/?denied=1', clear);
  const name = (user.name || 'Umair').split(' ')[0];
  const session = await makeSession(env, { email: user.email, name }, now());
  return go('/', [...clear, `${COOKIE}=${session}; ${FLAGS}; Max-Age=${MAX_AGE}`]);
}

export const signOut = () => Response.json({ ok: true }, { headers: { 'set-cookie': `${COOKIE}=; ${FLAGS}; Max-Age=0` } });
