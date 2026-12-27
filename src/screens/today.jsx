import { Link } from '../router.jsx';
import { refresh } from '../store.js';
import { Buddy, Hero, IconLink, Main, Moment, Nav, Strip, Tick, User, cap1, nameOf, pageNo, pageRange, pageWord, plural } from '../ui.jsx';

const hello = (h) => (h < 12 ? 'Good morning' : 'Hello');
export const readTo = (t) => `/read/${t.book.id}/${t.reading.chapter}/${t.reading.next}?today=1`;

/** What is left today, in the order the session goes. */
export function nextStep(t) {
  if (t.lesson && !t.lessonDone) return ['/lesson', "Start today's session"];
  if (t.deck.cards.length) return ['/cards', t.deck.done ? 'Carry on with flashcards' : 'Go to flashcards'];
  if (t.reading && !t.reading.done) return [readTo(t), "Read today's pages"];
  return ['/done', "See today's summary"];
}

function Place({ t, height, page }) {
  const at = t.book.chapters.find((c) => c.state === 'reading');
  return <div className="stack" style={{ position: 'relative' }}><Strip book={t.book} height={height} />
    <div className="between cap num"><span>{at ? `Chapter ${at.number} of ${t.book.chapters.length}` : `${t.book.read} of ${t.book.chapters.length} chapters read`}</span>
      {page != null && <span>{pageWord(t.book)} {pageNo(t.book, page).toLocaleString('en')} of {t.book.lastPage.toLocaleString('en')}</span>}</div></div>;
}

export function Today({ today: t, status }) {
  if (status === 'offline') {
    return <Moment nav="Today" mood="unsure" title="You're offline" text="Today's lesson and cards are saved on this phone, so you can keep going. Book pages need a connection.">
      {t.lesson && !t.lessonDone ? <Link className="btn" to="/lesson">Open today's lesson</Link> : t.deck.cards.length > 0 && <Link className="btn" to="/cards">Open today's flashcards</Link>}
      <button type="button" className="btn quiet" onClick={refresh}>Try again</button></Moment>;
  }
  if (!t.lesson) {
    const ch = t.book.chapters.find((c) => c.state === 'reading') || t.book.chapters.find((c) => !c.state);
    return <Moment nav="Today" mood="asleep" title="Today's lesson isn't here yet" text="New lessons arrive after 07:00. Your flashcards and chapters are ready now.">
      {t.deck.cards.length > 0 && <Link className="btn" to="/cards">Start with flashcards</Link>}
      {ch && <Link className="btn quiet" to={`/chapter/${t.book.id}/${ch.number}`}>Read a chapter</Link>}</Moment>;
  }
  const [to, label] = nextStep(t);
  const left = t.deck.cards.length;
  const book = t.deck.cards.filter((c) => c.source === 'book').length;
  const name = nameOf(t.book);
  return <div className="screen has-nav">
    <Hero>
      <div className="row hello" style={{ gap: 8, minHeight: 48 }}><span className="grow b">{hello(new Date().getHours())}, {t.name}</span>
        <Link to="/switch" className="glass pill not-wide">Switch book</Link><span className="not-wide"><IconLink to="/settings" label="Settings">{User}</IconLink></span></div>
      <div className="title"><h1 className={`h1 serif ${name.length < 20 ? 'xl' : ''}`} style={name.length < 20 ? undefined : { paddingRight: 88 }}>{name}{'\u00a0'}</h1><Buddy /></div>
      <p className="mt16">One short lesson, your due flashcards and the next chapter, every day.</p>
      <div className="mt16"><Place t={t} height={24} page={t.reading.done ? t.reading.to : t.reading.next} /></div>
    </Hero>
    <Main layout="split">
      <section className="front pad">
        <span className="row cap" style={{ gap: 8 }}><span className="b g">{t.lessonDone ? Tick : 1}</span>{t.lessonDone ? 'Lesson done' : `Lesson ${t.lesson.seq}, chapter ${t.lesson.chapter}. 5 min`}</span>
        <h2 className="h2">{t.lesson.title}</h2>
        <Link to={to} className="btn mt16">{label}</Link>
      </section>
      <div className="tiles">
        <Link to="/cards" className="back tile"><span>{left ? 2 : Tick}</span><span>{left ? plural(left, 'flashcard') : 'Flashcards done'}</span>
          <span>{left ? `${book} from the books, ${left - book} finance. ${Math.max(1, Math.round(left / 2))} min` : `${t.deck.done} today`}</span></Link>
        <Link to={readTo(t)} className="back tile"><span>{t.reading.done ? Tick : 3}</span><span>{t.reading.done ? 'Pages read' : `Read ${pageRange(t.book, t.reading.from, t.reading.to)}`}</span>
          <span>{t.reading.done ? cap1(pageRange(t.book, t.reading.from, t.reading.to)) : `The pages behind the lesson. ${Math.max(5, Math.round((t.reading.to - t.reading.next + 1) * 2.5))} min`}</span></Link>
      </div>
    </Main>
    <Nav on="Today" />
  </div>;
}

const Row = ({ done, title, note }) => <div className="line"><span className={`dot ${done ? 'on' : ''}`}>{done && Tick}</span><span className="two"><span className="b">{title}</span><small>{note}</small></span></div>;

export function Done({ today: t }) {
  if (!t.lesson) return <Today today={t} />;
  const all = t.lessonDone && !t.deck.cards.length && t.reading.done;
  const [to, label] = nextStep(t);
  return <div className="screen has-nav">
    <Hero className="done"><div className="title" style={{ paddingTop: 16 }}><h1 className="h1 xl">{all ? 'Done for today' : 'Nearly there'}</h1>
      <p className="mt16" style={{ fontSize: 20 }}>{all ? `Nice work, ${t.name}.` : 'One more step to go.'}</p><Buddy mood="happy" size={112} /></div>
      <div className="mt24"><Place t={t} page={t.reading.done ? t.reading.to : t.reading.next} /></div></Hero>
    <Main layout="split">
      <section className="front pad-list">
        <Row done={t.lessonDone} title={t.lesson.title} note={`Lesson ${t.lesson.seq}, chapter ${t.lesson.chapter}`} />
        <Row done={!t.deck.cards.length} title={plural(t.deck.done, 'flashcard')} note={t.deck.cards.length ? `${t.deck.cards.length} left` : 'Next review dates set'} />
        <Row done={t.reading.done} title={cap1(pageRange(t.book, t.reading.from, t.reading.to))} note={t.reading.done ? 'Marked as read' : 'Not finished yet'} />
      </section>
      <div className="side">{all && t.next && <section className="back pad" style={{ padding: '16px 24px' }}><h2 className="h3">Next lesson</h2><p>{t.next.title}. Chapter {t.next.chapter}, {pageRange(t.book, t.next.from, t.next.to)}.</p></section>}
      {all ? <Link to="/" className="btn push">Back to Today</Link> : <Link to={to} className="btn push">{label}</Link>}</div>
    </Main>
    <Nav on="Today" />
  </div>;
}
