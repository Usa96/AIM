import { useState } from 'react';
import { api } from '../store.js';
import { Moment } from '../ui.jsx';

export function SignIn({ denied }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const start = async () => {
    setBusy(true); setFailed(false);
    try { location.href = (await api('/auth/sign-in', {})).url; } catch { setBusy(false); setFailed(true); }
  };
  return <Moment title="Learn valuation a few pages a day" text="One lesson, a few flashcards and the pages behind them. About 20 minutes.">
    {(denied || failed) && <p role="alert" className="b">{failed ? "Can't reach Google sign-in. Try again in a minute." : "That Google account can't open this app. Try the other one."}</p>}
    <button type="button" className="btn" disabled={busy} onClick={start}>{busy ? 'Opening Google' : 'Sign in with Google'}</button>
    <p className="cap" style={{ textAlign: 'center', textWrap: 'balance' }}>This app is private. Only your account can open it.</p>
  </Moment>;
}
