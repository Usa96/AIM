import { useState } from 'react';
import { Link } from '../router.jsx';
import { saveSettings, signOut } from '../store.js';
import { Go, Hero, Main, Nav, TopBar } from '../ui.jsx';

function Pick({ title, name, options, value, onPick }) {
  return <section className="front pad"><h2 className="h3">{title}</h2><div className="seg soft mt16" role="group" aria-label={title}>
    {options.map(([v, label, size]) => <button key={v} type="button" aria-pressed={v === value} style={{ fontSize: size }} onClick={() => onPick({ [name]: v })}>{label}</button>)}</div></section>;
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
      <section className="back pad-list">
        <a className="line" href="/reminder.ics"><span className="two"><b>Daily reminder</b><small>Adds 07:30 every day to your calendar</small></span><span className="cap">{Go}</span></a>
        <Link className="line" to="/add"><b className="grow">Add or replace a book</b><span className="cap">{Go}</span></Link>
      </section>
      <button type="button" className="btn quiet push" onClick={signOut}>Sign out</button>
    </Main><Nav on="Settings" />
  </div>;
}
