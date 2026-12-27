import { useEffect, useState } from 'react';
import { go } from '../router.jsx';
import { readPage, useApi } from '../store.js';
import { Back, Dock, Hero, Main, TopBar, Waiting, pageNo, pageRange } from '../ui.jsx';

const src = (b, p) => `/api/pages/${b}/${p}`;

export function Reader({ book, chapter, page, today }) {
  const { data, error, reload } = useApi(`/chapters/${book}/${chapter}`);
  const [big, setBig] = useState(false);
  const [state, setState] = useState({ page: 0 });
  const [tries, setTries] = useState(0);
  const back = `/chapter/${book}/${chapter}`;
  const r = new URLSearchParams(location.search).has('today') && today.reading && today.book.id === book && today.reading.chapter === chapter ? today.reading : null;
  const end = r ? r.to : data?.to;
  useEffect(() => { if (page < end) new Image().src = src(book, page + 1); }, [book, page, end]);
  if (!data) return <Waiting {...{ error, reload }} to={back} back="Back to chapter" what="the page" />;

  const start = r ? r.from : data.from;
  const now = state.page === page ? state.is : 'waiting';
  const move = (p) => go(`/read/${book}/${chapter}/${p}${location.search}`, { replace: true });
  // Shows the printed area only, so the text is as large as a phone allows.
  const [l, t, right, b, w, h] = data.crops[page] || [0, 0, 1000, 1294, 1000, 1294];
  const place = { width: `${(w / (right - l)) * 100}%`, left: `${(-l / (right - l)) * 100}%`, top: `${(-t / (b - t)) * 100}%` };
  const next = () => { readPage(book, page); if (page < end) move(page + 1); else go(r ? '/done' : back); };
  return <div className="screen has-dock tall">
    <Hero><TopBar to={r ? '/' : back} label={r ? 'Back to Today' : 'Back to chapter'} right={<span className="pill" style={{ background: 'var(--lamp)', color: 'var(--ink)', minHeight: 32, borderRadius: 16 }}>{r ? `Today: ${pageRange(data.book, start, end)}` : `Chapter ${chapter}`}</span>} />
      <h1 className="h1 sm mt16 num">Chapter {chapter}, {pageRange(data.book, page, page)}</h1></Hero>
    <Main>
      <button type="button" className={`page ${big ? 'big' : ''}`} aria-label={`${big ? 'Shrink' : 'Enlarge'} this page`} onClick={() => (now === 'failed' ? setTries(tries + 1) : setBig(!big))}>
        <span className="sheet" style={{ aspectRatio: `${right - l} / ${b - t}` }}>
          <img key={`${page}-${tries}`} src={src(book, page)} width={w} height={h} style={{ ...place, opacity: now === 'ready' ? 1 : 0 }} alt={`Scan of ${pageRange(data.book, page, page)}`}
            onLoad={() => setState({ page, is: 'ready' })} onError={() => setState({ page, is: 'failed' })} /></span>
        {now !== 'ready' && <span className="wait" role="status">{now === 'failed' ? <><span>Can't load this page</span><span className="link">Try again</span></> : 'Turning the page'}</span>}
      </button>
    </Main>
    <Dock>
      <div className="between cap num" style={{ padding: '0 8px' }}><span>{data.book.offset == null ? `Page ${page - start + 1} of ${end - start + 1}` : `Book page ${pageNo(data.book, page)}`}</span><span>{data.book.offset == null ? `PDF page ${page}` : `${page - start + 1} of ${end - start + 1}, PDF page ${page}`}</span></div>
      <div className="row" style={{ gap: 8 }}><button type="button" className="btn quiet" style={{ width: 56, padding: 0, flex: 'none' }} aria-label="Previous page" disabled={page <= start} onClick={() => move(page - 1)}>{Back}</button>
        <button type="button" className="btn grow" onClick={next}>{page < end ? 'Next page' : 'Finish reading'}</button></div>
    </Dock>
  </div>;
}
