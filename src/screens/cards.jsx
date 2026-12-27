import { useEffect, useState } from 'react';
import { Link } from '../router.jsx';
import { rateCard, useApi } from '../store.js';
import { Buddy, Hero, Main, Moment, Nav, TopBar, Waiting, plural } from '../ui.jsx';
import { readTo } from './today.jsx';

const when = (d) => (d === 0 ? 'today' : plural(d, 'day'));

function Deck({ card, done, total, onRate, top }) {
  const [open, setOpen] = useState(null);
  const shown = open === card.id;
  const rate = (k) => { setOpen(null); onRate(k); scrollTo(0, 0); };
  useEffect(() => {
    const key = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const k = ['again', 'hard', 'good', 'easy'][Number(e.key) - 1];
      if (shown && k) { e.preventDefault(); rate(k); } else if (!shown && (e.key === ' ' || e.key === 'Enter') && !e.target.closest('a, button')) { e.preventDefault(); setOpen(card.id); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  return <div className="screen has-nav">
    <Hero narrow>{top}<div className="row between" style={{ minHeight: 48 }}><h1 className="h1">Flashcards</h1><span className="b num">{done + 1} of {total}</span></div>
      <div className="meter mt16" role="img" aria-label={`${done} of ${total} done`}><div style={{ width: `${(done / total) * 100}%` }} /></div></Hero>
    <Main layout="narrow">
      <div className="deck mt16"><section className="front pad card">
        <span className="cap b g">{card.source === 'book' ? `From ${card.book === 2 ? 'Corporate Finance' : 'Valuing a Business'}, chapter ${card.chapter}` : `Finance: ${card.category}`}</span>
        <p className={`q ${card.question.length > 110 ? 'long' : ''}`}>{card.question}</p>
        <div role="status">{shown && <p className="prose a">{card.answer}</p>}</div>
      </section></div>
      <div className="rate">{shown
        ? [['again', 'Again'], ['hard', 'Hard'], ['good', 'Good'], ['easy', 'Easy']].map(([k, t]) => <button key={k} type="button" className="back" onClick={() => rate(k)}>{t}<small>{when(card.days[k])}</small></button>)
        : <button type="button" className="btn" style={{ minHeight: 64, borderRadius: 32, background: 'var(--green)', fontSize: 20 }} onClick={() => setOpen(card.id)}>Show answer</button>}</div>
      <p className="cap keys">{shown ? 'Keys 1 to 4 rate the card' : 'Press Space to show the answer'}</p>
    </Main>
    <Nav on="Cards" />
  </div>;
}

function Finished({ title, text, children }) {
  return <div className="screen has-nav"><Hero narrow><h1 className="h1" style={{ minHeight: 48 }}>Flashcards</h1><div className="meter mt16"><div style={{ width: '100%' }} /></div></Hero>
    <Main layout="narrow"><section className="front pad center" style={{ flex: 1, minHeight: 440 }} role="status"><Buddy mood="happy" size={160} /><h2 className="h2" style={{ marginTop: 56 }}>{title}</h2><p>{text}</p></section>{children}</Main><Nav on="Cards" /></div>;
}

export function DailyCards({ today: t }) {
  const { cards, done } = t.deck;
  if (cards.length) return <Deck card={cards[0]} done={done} total={done + cards.length} onRate={(r) => rateCard(cards[0], r, true)} />;
  const reading = t.reading && !t.reading.done;
  if (!done) return <Moment nav="Cards" title="You're all caught up" text="No flashcards are due. Come back tomorrow, or read ahead.">
    {reading && <Link className="btn" to={readTo(t)}>Read today's pages</Link>}<Link className="btn quiet" to="/">Back to Today</Link></Moment>;
  const lesson = t.lesson && !t.lessonDone;
  return <Finished title={done === 1 ? 'Card done' : `All ${done} cards done`} text={lesson ? "Today's lesson is still open." : reading ? 'Only the reading is left.' : 'That was the last step today.'}>
    {lesson ? <Link className="btn" to="/lesson">Open today's lesson</Link> : reading ? <Link className="btn" to={readTo(t)}>Read today's pages</Link> : <Link className="btn" to="/done">See today's summary</Link>}
  </Finished>;
}

export function Practice({ book, chapter }) {
  const { data, error, reload } = useApi(`/cards?book=${book}&chapter=${chapter}`);
  const [queue, setQueue] = useState(null);
  const back = `/chapter/${book}/${chapter}`;
  if (!data) return <Waiting {...{ error, reload }} to={back} back="Back to chapter" what="the flashcards" nav="Cards" />;
  const left = queue || data.cards;
  if (!left.length) return <Finished title="Chapter cards done" text={`Chapter ${chapter}`}><Link className="btn" to={back}>Back to the chapter</Link></Finished>;
  const [card, ...rest] = left;
  return <Deck card={card} done={data.cards.length - left.length} total={data.cards.length} top={<TopBar to={back} label="Back to chapter" />}
    onRate={(r) => { rateCard(card, r, false); setQueue(r === 'again' ? [...rest, card] : rest); }} />;
}
