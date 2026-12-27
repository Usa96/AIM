import { useEffect, useState } from 'react';
import { Link, go } from '../router.jsx';
import { finishLesson, useApi } from '../store.js';
import { BuddyFace, Close, Dock, Hero, IconLink, Main, Moment, Waiting } from '../ui.jsx';
import { nextStep } from './today.jsx';

function Step({ step }) {
  const bars = step.rows?.every((r) => r.pct != null);
  return <section className="front pad" style={{ gap: 16 }}>
    {step.text?.map((x) => <p key={x} className="prose">{x}</p>)}
    {step.rows && (bars
      ? step.rows.map((r) => <div key={r.label}><div className="between"><span>{r.label}</span><span className="b num">{r.value}</span></div><div className="gauge"><div style={{ width: `${r.pct}%` }} /></div></div>)
      : <div>{step.rows.map((r) => <div key={r.label} className="between fact"><span>{r.label}</span><span>{r.value}</span></div>)}</div>)}
    {step.key && <div className="key">{step.key}</div>}
    {step.ref && <span className="cap">{step.ref}</span>}
  </section>;
}

function Check({ check, onRight }) {
  const [pick, setPick] = useState(null);
  const right = pick === check.answer;
  return <>
    <section className="front pad"><p className="prose b">{check.question}</p>
      <div className="stack mt24">{check.options.map((o) => <button key={o} type="button" aria-pressed={pick === o} className={`option ${pick === o ? (right ? 'right' : 'wrong') : ''}`}
        onClick={() => { setPick(o); if (o === check.answer) onRight(); }}>{o}</button>)}</div></section>
    <div role="status">{pick && <div className={`reply ${right ? 'yes' : 'back'}`}><BuddyFace mood={right ? 'happy' : 'unsure'} /><span>{right ? `That's it. ${check.explanation}` : 'Not quite. Have another go, or look back at the lesson.'}</span></div>}</div>
  </>;
}

export function Lesson({ id, today }) {
  const isToday = !id || String(today.lesson?.id) === id;
  const { data, error, reload } = useApi(isToday ? null : `/lessons/${id}`);
  const l = isToday ? today.lesson : data;
  const [at, setAt] = useState(0);
  const [passed, setPassed] = useState(false);
  useEffect(() => { scrollTo(0, 0); }, [at]);
  const home = isToday ? '/' : l ? `/chapter/${l.book}/${l.chapter}` : '/library';
  if (isToday && !l) return <Moment nav="Today" mood="asleep" title="Today's lesson isn't here yet" text="New lessons arrive after 07:00."><Link className="btn" to="/">Back to Today</Link></Moment>;
  if (!l) return <Waiting {...{ error, reload }} to="/library" back="Back to library" what="the lesson" />;

  const total = l.steps.length + (l.check ? 1 : 0);
  const checking = at === l.steps.length && l.check;
  const last = at === total - 1;
  const finish = () => { finishLesson(l.id); setPassed(true); };
  // Once the check is passed the store already counts the lesson as done, so this points at the next thing.
  const [to, label] = isToday ? nextStep(today) : [home, 'Back to the chapter'];
  return <div className="screen has-dock">
    <Hero narrow>
      <div className="bar"><IconLink to={home} label="Close lesson">{Close}</IconLink>
        <div className="steps" role="img" aria-label={`Step ${at + 1} of ${total}`}>{Array.from({ length: total }, (_, i) => <span key={i} className={i <= at ? 'on' : ''} />)}</div>
        <span className="cap num">{at + 1} of {total}</span></div>
      <h1 className="h1 mt16">{checking ? 'Check yourself' : l.title}</h1>
    </Hero>
    <Main layout="narrow">{checking ? <Check check={l.check} onRight={finish} /> : <Step step={l.steps[at]} />}</Main>
    <Dock><div className="pair">
      {at > 0 ? <button type="button" className="btn quiet" onClick={() => setAt(at - 1)}>{checking ? 'Back to the lesson' : 'Back'}</button>
        : <Link className="btn quiet" to={`/read/${l.book}/${l.chapter}/${l.from}${isToday ? '?today=1' : ''}`}>Read these pages</Link>}
      {!last && <button type="button" className="btn" onClick={() => setAt(at + 1)}>{at === l.steps.length - 1 ? 'Check yourself' : 'Continue'}</button>}
      {last && !l.check && <button type="button" className="btn" onClick={() => { finish(); go(isToday ? '/cards' : home); }}>Finish</button>}
      {checking && passed && <Link className="btn small" to={to}>{label}</Link>}
    </div></Dock>
  </div>;
}
