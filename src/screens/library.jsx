import { useState } from 'react';
import { Link, go } from '../router.jsx';
import { api, refresh, saveSettings, useApi } from '../store.js';
import { Cards, Glass, Go, Hero, Lock, Main, Nav, Strip, Tick, TopBar, Waiting, byline, cap1, nameOf, pageRange, plural } from '../ui.jsx';

function partsOf(chapters) {
  const out = [];
  for (const c of chapters) {
    const key = c.last ? 'last' : c.part || `c${c.number}`;
    if (out.at(-1)?.key !== key) out.push({ key, rows: [], name: c.last ? 'Saved for last' : c.part ? `Part ${c.part}` : 'Opening', note: c.last ? 'US tax rules and court cases' : c.partTitle });
    out.at(-1).rows.push(c);
  }
  return out;
}
const span = (rows) => { const n = rows.map((r) => r.number); const [a, z] = [Math.min(...n), Math.max(...n)]; return a === z ? `, chapter ${a}` : `, chapters ${a} to ${z}`; };

export function Library({ today, query }) {
  const { data, error, reload } = useApi('/library');
  const on = Number(query.get('book')) || today.book.id;
  if (!data) return <Waiting {...{ error, reload }} nav="Library" what="your library" />;
  const b = data.find((x) => x.id === on) || data[0];
  return <div className="screen has-nav">
    <Hero><h1 className="h1 mt8">Library</h1>
      <Link to="/search" className="glass row mt16" style={{ gap: 8, minHeight: 56, padding: '0 16px', borderRadius: 28, fontWeight: 600 }}>{Glass}Search both books</Link>
      <div className="glass seg mt16" role="group" aria-label="Book">{data.map((x) => <button key={x.id} type="button" aria-pressed={x.id === b.id} onClick={() => go(`/library?book=${x.id}`, { replace: true })}>{nameOf(x)}</button>)}</div></Hero>
    <Main>
      <section className="front pad"><h2 className="h2 serif">{nameOf(b)}</h2><span className="cap">{byline(b)}</span><div className="mt16"><Strip book={b} /></div>
        <div className="between" style={{ alignItems: 'center', marginBottom: -16 }}><span className="cap">{b.read} of {b.chapters.length} chapters read</span><Link className="link" to="/add">Add or replace PDF</Link></div></section>
      <div className="parts">{partsOf(b.chapters).map((p) => <section key={p.key} className="back" style={{ padding: '16px 24px 8px' }}>
        <h2 className="h3">{p.name}<span className="cap" style={{ fontWeight: 400 }}>{span(p.rows)}</span></h2>{p.note && <p className="cap" style={{ lineHeight: '20px' }}>{p.note}</p>}
        {p.rows.map((c) => <Link key={c.number} to={`/chapter/${b.id}/${c.number}`} className={`line ${c.state === 'reading' ? 'now' : ''}`} style={{ gap: 8 }}><span className="n">{c.number}</span><span className="grow" style={{ fontWeight: c.state === 'reading' ? 800 : 600 }}>{c.title}</span>
          <span className={`cap ${c.state ? 'b' : ''} ${c.state === 'read' ? 'g' : ''}`} style={{ whiteSpace: 'nowrap', color: c.state === 'reading' ? 'var(--ink)' : undefined }}>{c.state ? cap1(c.state) : plural(c.to - c.from + 1, 'page')}</span></Link>)}
      </section>)}</div>
    </Main><Nav on="Library" />
  </div>;
}

const MARK = { done: 'Done', today: 'Today', open: 'Ready', locked: 'Not open yet' };

export function Chapter({ book, number }) {
  const { data: c, error, reload } = useApi(`/chapters/${book}/${number}`);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const back = `/library?book=${book}`;
  if (!c) return <Waiting {...{ error, reload }} to={back} back="Back to library" what="the chapter" nav="Library" />;
  const pages = c.to - c.from + 1;
  const mark = async () => {
    setBusy(true); setFailed(false);
    try { await api(`/chapters/${book}/${number}/done`, { done: !c.done }); reload(); refresh(); } catch { setFailed(true); }
    setBusy(false);
  };
  return <div className="screen has-nav">
    <Hero><TopBar to={back} label="Back to library" right={<span className="cap b" style={{ paddingRight: 8 }}>{c.part ? `Part ${c.part}, chapter` : 'Chapter'} {c.number}</span>} />
      <h1 className="h1 serif mt16">{c.title}</h1></Hero>
    <Main layout="split">
      <section className="front" style={{ padding: '16px 24px 8px' }}><h2 className="h3">Lessons</h2>
        {c.lessons.map((l, i) => {
          const inside = <><span className={`dot ${l.state === 'done' ? 'on' : ''}`}>{l.state === 'done' ? Tick : l.state === 'locked' ? Lock : i + 1}</span><span className="two"><span className="b">{l.title}</span><small>{cap1(pageRange(c.book, l.from, l.to))}. {MARK[l.state]}</small></span></>;
          return l.state === 'locked' ? <div key={l.id} className="line">{inside}</div> : <Link key={l.id} to={`/lesson/${l.id}`} className={`line ${l.state === 'today' ? 'now' : ''}`}>{inside}</Link>;
        })}
        {!c.lessons.length && <p style={{ padding: '8px 0 16px' }}>Lessons for this chapter are written when you reach it.</p>}</section>
      <div className="side"><section className="back pad-list">
        {c.cards > 0 && <Link to={`/cards/${book}/${number}`} className="line b"><span className="g">{Cards}</span><span className="grow">Flashcards from this chapter</span><span className="cap num">{c.cards}</span>{Go}</Link>}
        <button type="button" className="line b" disabled={busy} aria-pressed={c.done} onClick={mark}><span className={`dot ${c.done ? 'on' : 'empty'}`} style={{ width: 24, height: 24 }}>{c.done && Tick}</span><span className="grow">{c.done ? 'Read. Tap to undo' : 'Mark chapter as read'}</span></button>
        {failed && <p role="alert" className="b" style={{ padding: '8px 0' }}>That wasn't saved. Try again.</p>}
      </section>
      <Link className="btn small push" to={`/read/${book}/${number}/${c.done ? c.from : c.next}`}>{c.next > c.from && !c.done ? `Carry on reading, ${pageRange(c.book, c.next, c.next)}` : `Read the full chapter, ${plural(pages, 'page')}`}</Link></div>
    </Main><Nav on="Library" />
  </div>;
}

export function SwitchBook({ today }) {
  const { data, error, reload } = useApi('/library');
  const [pick, setPick] = useState(today.book.id);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!data) return <Waiting {...{ error, reload }} to="/" back="Back to Today" what="your books" nav="Today" />;
  const save = async () => {
    if (pick === today.book.id) return go('/');
    setBusy(true); setFailed(false);
    try { await saveSettings({ book_id: pick }); return go('/'); } catch { setFailed(true); return setBusy(false); }
  };
  return <div className="screen has-nav">
    <Hero><TopBar to="/" label="Back to Today" /><h1 className="h1 mt16">Switch book</h1><p className="mt8">Your lesson and reading follow the book you pick. Flashcards come from both.</p></Hero>
    <Main>
      <div role="radiogroup" aria-label="Book" className="stack choices" style={{ gap: 16 }}>{data.map((b) => <button key={b.id} type="button" role="radio" aria-checked={pick === b.id} className="front choice" onClick={() => setPick(b.id)}>
        <span className="row" style={{ alignItems: 'flex-start' }}><span className="grow h2 serif">{nameOf(b)}</span><span className="radio" /></span><span className="cap">{byline(b)}</span><Strip book={b} /><span className="cap">{b.read} of {b.chapters.length} chapters read</span></button>)}</div>
      <p className="cap" style={{ margin: '0 8px' }}>Your place is kept in both books.</p>
      {failed && <p role="alert" className="b" style={{ margin: '0 8px' }}>That wasn't saved. Check your connection and try again.</p>}
      <button type="button" className="btn push" disabled={busy} onClick={save}>{busy ? 'Opening' : 'Study this book'}</button>
    </Main><Nav on="Switch book" />
  </div>;
}

export function AddBook() {
  const { data } = useApi('/library');
  return <div className="screen has-nav">
    <Hero><TopBar to="/library" label="Back to library" /><h1 className="h1 mt16">Add a book</h1><p className="mt8">Both of your books are in. Another one takes a short setup with Claude.</p></Hero>
    <Main layout="even">
      <section className="front pad-list">{(data || []).map((b) => <div key={b.id} className="line"><span className="dot on">{Tick}</span><span className="two"><span className="b">{nameOf(b)}</span><small>{b.chapters.length} chapters, searchable</small></span></div>)}</section>
      <section className="back pad"><h2 className="h3">To add or replace one</h2><p className="mt8">Send the PDF to Claude in Project AIM and say it's for this app. Claude stores it privately, splits it into chapters and starts the lessons.</p></section>
    </Main><Nav on="Library" />
  </div>;
}
