import { useState } from 'react';
import { Link } from '../router.jsx';
import { api, refresh, saveSettings, signOut, useApi } from '../store.js';
import { Go, Hero, Main, Nav, TopBar } from '../ui.jsx';

function Pick({ title, name, options, value, onPick }) {
  return <section className="front pad"><h2 className="h3">{title}</h2><div className="seg soft mt16" role="group" aria-label={title}>
    {options.map(([v, label, size]) => <button key={v} type="button" aria-pressed={v === value} style={{ fontSize: size }} onClick={() => onPick({ [name]: v })}>{label}</button>)}</div></section>;
}

const when = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const story = (l) => (!l ? 'None written yet' : l.status === 'running' ? 'Being written now' : `${l.status === 'written' ? 'Last one' : 'Last try failed'}, ${when(l.at)}: ${l.note}`);

// How many lessons are waiting, how the last run went, and a way to ask for one now.
function Lessons() {
  const { data, error, reload } = useApi('/writer');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const write = async () => {
    setBusy(true); setSaid('');
    try {
      const r = await api('/write', {});
      setSaid(r.status === 'written' ? `Ready: ${r.note}` : r.note);
      if (r.status === 'written') await refresh();
    } catch { setSaid("The writer didn't answer. Look here again in a few minutes."); }
    setBusy(false); reload();
  };
  if (error) return null;
  return <section className="front pad"><h2 className="h3">Lessons</h2>
    {data?.books.map((b) => <div key={b.id} className="line"><span className="two"><b>{b.title}</b><small>{story(b.last)}</small></span><span className="cap num">{b.waiting} waiting</span></div>)}
    {data && !data.on && <p className="mt16">No new lessons yet. The writer needs an API key in Vercel, named ANTHROPIC_API_KEY.</p>}
    {data?.on && !data.daily && <p className="mt16">The morning run is off. It needs CRON_SECRET in Vercel.</p>}
    {data?.on && <button type="button" className="btn quiet mt16" disabled={busy} onClick={write}>{busy ? 'Writing. This takes a few minutes' : 'Write the next lesson now'}</button>}
    <p role="status" className="cap" style={{ marginTop: said ? 16 : 0 }}>{said}</p></section>;
}

export function Settings({ today }) {
  const [draft, setDraft] = useState({});
  const [failed, setFailed] = useState(false);
  const s = { ...today.settings, ...draft };
  const pick = async (patch) => {
    setDraft({ ...draft, ...patch }); setFailed(false);
    try { await saveSettings(patch); } catch { setDraft({}); setFailed(true); }
  };
  return <div className="screen plain sided">
    <Hero><TopBar to="/" label="Back to Today" /><h1 className="h1 mt16">Settings</h1></Hero>
    <Main layout="even">
      <Pick title="Flashcards a day" name="cards_per_day" value={s.cards_per_day} options={[[5, '5', 20], [10, '10', 20], [20, '20', 20]]} onPick={pick} />
      <Pick title="Reading size" name="reading_size" value={s.reading_size} options={[['small', 'Small', 14], ['medium', 'Medium', 16], ['large', 'Large', 20]]} onPick={pick} />
      {failed && <p role="alert" className="b" style={{ margin: '0 8px' }}>That wasn't saved. Check your connection and try again.</p>}
      <Lessons key={s.book_id} />
      <section className="back pad-list">
        <a className="line" href="/reminder.ics"><span className="two"><b>Daily reminder</b><small>Adds 07:30 every day to your calendar</small></span><span className="cap">{Go}</span></a>
        <Link className="line" to="/add"><b className="grow">Add or replace a book</b><span className="cap">{Go}</span></Link>
      </section>
      <button type="button" className="btn quiet push" onClick={signOut}>Sign out</button>
    </Main><Nav on="Settings" />
  </div>;
}
