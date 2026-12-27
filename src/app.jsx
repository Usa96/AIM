import { useEffect } from 'react';
import { refresh, useStore } from './store.js';
import { Link, useRoute } from './router.jsx';
import { Loading, Moment } from './ui.jsx';
import { SignIn } from './screens/signin.jsx';
import { Done, Today } from './screens/today.jsx';
import { Lesson } from './screens/lesson.jsx';
import { DailyCards, Practice } from './screens/cards.jsx';
import { AddBook, Chapter, Library, SwitchBook } from './screens/library.jsx';
import { Reader } from './screens/reader.jsx';
import { Search } from './screens/search.jsx';
import { Settings } from './screens/settings.jsx';

const ROUTES = [
  [/^\/$/, (s) => <Today today={s.today} status={s.status} />],
  [/^\/done$/, (s) => <Done today={s.today} />],
  [/^\/lesson$/, (s) => <Lesson key="today" today={s.today} />],
  [/^\/lesson\/(\d+)$/, (s, [id]) => <Lesson key={id} id={id} today={s.today} />],
  [/^\/cards$/, (s) => <DailyCards today={s.today} />],
  [/^\/cards\/(\d+)\/(\d+)$/, (s, [b, c]) => <Practice key={`${b}-${c}`} book={b} chapter={c} />],
  [/^\/library$/, (s, _, q) => <Library today={s.today} query={q} />],
  [/^\/chapter\/(\d+)\/(\d+)$/, (s, [b, n]) => <Chapter key={`${b}-${n}`} book={b} number={n} />],
  [/^\/read\/(\d+)\/(\d+)\/(\d+)$/, (s, [b, n, p]) => <Reader book={+b} chapter={+n} page={+p} today={s.today} />],
  [/^\/search$/, (s, _, q) => <Search query={q} />],
  [/^\/switch$/, (s) => <SwitchBook today={s.today} />],
  [/^\/settings$/, (s) => <Settings today={s.today} />],
  [/^\/add$/, () => <AddBook />],
];

export default function App() {
  const s = useStore();
  const { path, query } = useRoute();
  const size = s.today?.settings.reading_size;
  useEffect(() => { refresh(); }, []);
  useEffect(() => { if (size) document.documentElement.dataset.size = size; }, [size]);

  if (s.status === 'signed-out') return <SignIn denied={query.has('denied')} />;
  if (!s.today) {
    if (s.status === 'loading') return <Loading />;
    return <Moment mood="unsure" title="Can't open your book" text="Check your connection, then try again."><button type="button" className="btn" onClick={refresh}>Try again</button></Moment>;
  }
  for (const [re, draw] of ROUTES) {
    const m = path.match(re);
    if (m) return draw(s, m.slice(1), query);
  }
  return <Moment nav="Today" mood="unsure" title="Nothing here" text="That page doesn't exist."><Link className="btn" to="/">Back to Today</Link></Moment>;
}
