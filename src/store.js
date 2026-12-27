import { useCallback, useEffect, useState } from 'react';

// What the phone keeps: today's lesson and cards, and anything done without a connection.
const TODAY = 'today';
const QUEUE = 'queue';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: nothing is kept */ } };

const listeners = new Set();
let state = { today: load(TODAY, null), status: 'loading' };
const set = (patch) => { state = { ...state, ...patch }; if (patch.today) save(TODAY, patch.today); listeners.forEach((f) => f(state)); };

export class ApiError extends Error {
  constructor(status) { super(`request failed: ${status}`); this.status = status; }
}

export async function api(path, body) {
  const r = await fetch(`/api${path}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 401) set({ status: 'signed-out' });
  if (!r.ok) throw new ApiError(r.status);
  return r.json();
}

let sending = null;
function flush() {
  sending ||= (async () => {
    for (let q = load(QUEUE, []); q.length; q = load(QUEUE, [])) {
      try { await api(q[0].path, q[0].body); }
      catch (e) {
        // Only a refused request is dropped. No connection, a server fault or a sign-in keeps it for later.
        if (!(e instanceof ApiError) || e.status === 401 || e.status >= 500) throw e;
      }
      save(QUEUE, load(QUEUE, []).slice(1));
    }
  })().finally(() => { sending = null; });
  return sending;
}
function send(path, body) {
  save(QUEUE, [...load(QUEUE, []), { path, body }]);
  return flush().catch(() => {});
}

export async function refresh() {
  try {
    await flush();
    set({ today: await api('/today'), status: 'ready' });
  } catch (e) {
    if (e.status === 401) return;
    set({ status: state.today && !e.status ? 'offline' : 'failed' });
  }
}
addEventListener('online', refresh);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });

export function useStore() {
  const [s, on] = useState(state);
  useEffect(() => { listeners.add(on); on(state); return () => listeners.delete(on); }, []);
  return s;
}

export const finishLesson = (id) => {
  const t = state.today;
  if (t?.lesson?.id === id) set({ today: { ...t, lessonDone: true } });
  return send(`/lessons/${id}/complete`, {});
};

export const rateCard = (card, rating, daily) => {
  const t = state.today;
  if (daily && t) {
    const rest = t.deck.cards.filter((c) => c.id !== card.id);
    const deck = rating === 'again' ? { ...t.deck, cards: [...rest, card] } : { done: t.deck.done + 1, cards: rest };
    set({ today: { ...t, deck } });
  }
  return send(`/cards/${card.id}/review`, { rating, client_id: crypto.randomUUID() });
};

export const readPage = (book, page) => {
  const t = state.today;
  const r = t?.reading;
  if (r && t.book.id === book && page === r.next) set({ today: { ...t, reading: page === r.to ? { ...r, done: true } : { ...r, next: page + 1 } } });
  return send('/read', { book, from: page, to: page });
};

export async function saveSettings(patch) {
  const settings = await api('/settings', patch);
  if (state.today) set({ today: { ...state.today, settings } });
  await refresh();
}

export async function signOut() {
  await api('/auth/sign-out', {}).catch(() => {});
  [TODAY, QUEUE].forEach((k) => localStorage.removeItem(k));
  state = { today: null, status: 'signed-out' };
  listeners.forEach((f) => f(state));
}

export function useApi(path) {
  const [s, on] = useState({ path, data: null, error: null });
  const [n, again] = useState(0);
  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    flush().catch(() => {}).then(() => api(path)).then((data) => live && on({ path, data, error: null }), (error) => live && on({ path, data: null, error }));
    return () => { live = false; };
  }, [path, n]);
  return { ...(s.path === path ? s : { data: null, error: null }), reload: useCallback(() => again((x) => x + 1), []) };
}
