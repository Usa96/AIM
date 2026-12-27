import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, go } from '../router.jsx';
import { readPage, useApi } from '../store.js';
import { chapterFile, draw } from '../pdf.js';
import { Back, Close, Go, Waiting, cap1, pageNo, pageRange } from '../ui.jsx';

const SIZES = [16, 18, 20, 22, 24, 28];
const THEMES = [['paper', 'Paper'], ['sepia', 'Sepia'], ['night', 'Night']];
// The size of the running text in each printed book, in points, so formulas match the words around them.
const PRINT = { 1: 11.3, 2: 14.7 };
const KEY = 'reader';
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

function useLook() {
  const [look, set] = useState(() => ({ view: 'text', theme: 'paper', size: innerWidth < 700 ? 18 : 20, ...saved() }));
  const change = useCallback((patch) => set((old) => {
    const next = { ...old, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* not kept in private mode */ }
    return next;
  }), []);
  return [look, change];
}

const plain = (x) => x.map((r) => (typeof r === 'string' ? r : r[0])).join('');

function Words({ x, find, size, at }) {
  return x.map((r, i) => {
    const [t, style, area] = typeof r === 'string' ? [r, ''] : r;
    if (area) return <Sign key={i} area={area} size={size} {...at} />;
    let out = find ? t.split(find).map((s, j) => (j % 2 ? <mark key={j}>{s}</mark> : s)) : t;
    if (style.includes('i')) out = <i>{out}</i>;
    if (style.includes('b')) out = <b>{out}</b>;
    if (style.includes('u')) out = <sup>{out}</sup>;
    if (style.includes('d')) out = <sub>{out}</sub>;
    return <span key={i}>{out}</span>;
  });
}

/** A small formula inside a sentence, drawn at the size of the words around it. */
function Sign({ book, chapter, first, page, area, size }) {
  const canvas = useRef(null);
  const [failed, setFailed] = useState(false);
  const [x0, y0, x1, y1] = area;
  const em = PRINT[book] || 11;
  const width = Math.round(((x1 - x0) / em) * size);
  useEffect(() => {
    const stop = new AbortController();
    chapterFile(book, chapter).then((doc) => draw(canvas.current, doc, page - first + 1, area, width, stop.signal))
      .then(() => {}, () => !stop.signal.aborted && setFailed(true));
    return () => stop.abort();
  }, [book, chapter, first, page, area, width]);
  if (failed) return <span className="soft">[formula, see Page view]</span>;
  return <canvas ref={canvas} className="sign" role="img" aria-label="formula, as printed" style={{ width: `${(x1 - x0) / em}em`, height: `${(y1 - y0) / em}em` }} />;
}

/** A table, formula, figure or whole page, exactly as printed. */
function Printed({ book, chapter, first, page, area, label, zoom = 1, natural, onFail }) {
  const box = useRef(null);
  const canvas = useRef(null);
  const [width, setWidth] = useState(0);
  const [state, setState] = useState('waiting');
  const [x0, y0, x1, y1] = area;
  const full = natural ? Math.min(width, (x1 - x0) * natural) : width;
  const shown = Math.round(full * zoom);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    o.observe(box.current);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!shown) return undefined;
    const stop = new AbortController();
    chapterFile(book, chapter).then((doc) => draw(canvas.current, doc, page - first + 1, area, shown, stop.signal))
      .then(() => !stop.signal.aborted && setState('ready'), () => { if (!stop.signal.aborted) { setState('failed'); onFail?.(); } });
    return () => stop.abort();
  }, [book, chapter, first, page, area, shown, onFail]);
  return <div ref={box} className="printed" role="img" aria-label={label}>
    <canvas ref={canvas} style={{ width: shown || '100%', aspectRatio: `${x1 - x0} / ${y1 - y0}` }} />
    {state === 'waiting' && <span className="ghost" />}
    {state === 'failed' && !onFail && <span className="oops">This part needs a connection</span>}
  </div>;
}

function Crop({ block, size, ...at }) {
  const [big, setBig] = useState(false);
  const wide = block.r[2] - block.r[0] > 200;
  const body = <Printed {...at} area={block.r} zoom={big ? 2 : 1} natural={size / (PRINT[at.book] || 11)} label={block.x || 'Figure from the book'} />;
  return wide ? <button type="button" className="crop" aria-label={big ? 'Shrink' : 'Enlarge'} onClick={() => setBig(!big)}>{body}</button> : <div className="crop">{body}</div>;
}

function Text({ blocks, find, size, ...at }) {
  return blocks.map((b, i) => {
    if (b.t === 'f') return <Crop key={i} block={b} size={size} {...at} />;
    const words = <Words x={b.x} find={find} size={size} at={at} />;
    if (b.t === 'h') { const H = `h${b.l + 1}`; return <H key={i}>{words}</H>; }
    if (b.t === 'l') return <p key={i} className="item"><span className="mark">{b.m || ''}</span><span>{words}</span></p>;
    return <p key={i} className={[b.t === 'c' && 'caption', b.k && 'tight', b.n && 'inset'].filter(Boolean).join(' ') || undefined}>{words}</p>;
  });
}

function Contents({ heads, page, book, onPick }) {
  let now = -1;
  heads.forEach((h, i) => { if (h.page <= page) now = i; });
  const list = useRef(null);
  // Keeps the current section in sight inside the list, without moving the page itself.
  useEffect(() => {
    const item = list.current?.querySelector('[aria-current]');
    const box = list.current?.parentElement;
    if (item && box) box.scrollTop += item.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2;
  }, [now]);
  return <nav ref={list} aria-label="In this chapter">{heads.map((h, i) => <button key={i} type="button" aria-current={i === now || undefined} className={h.l > 2 ? 'deep' : ''} onClick={() => onPick(h.page)}>
    <span className="grow">{h.text}</span><span className="num">{pageNo(book, h.page)}</span></button>)}</nav>;
}

function LookPanel({ look, change, onClose }) {
  const at = SIZES.indexOf(look.size);
  return <div className="sheet-panel look" role="dialog" aria-label="Reading options">
    <div className="between"><h2 className="h3">Reading options</h2><button type="button" className="tool" aria-label="Close" onClick={onClose}>{Close}</button></div>
    <div className="swatches" role="group" aria-label="Paper colour">{THEMES.map(([k, t]) => <button key={k} type="button" data-theme={k} aria-pressed={look.theme === k} onClick={() => change({ theme: k })}>{t}</button>)}</div>
    {look.view === 'text' && <div className="sizer" role="group" aria-label="Text size">
      <button type="button" aria-label="Smaller text" disabled={at <= 0} onClick={() => change({ size: SIZES[at - 1] })}><span style={{ fontSize: 16 }}>A</span></button>
      <span className="num" aria-live="polite">Text size {look.size}</span>
      <button type="button" aria-label="Larger text" disabled={at === SIZES.length - 1} onClick={() => change({ size: SIZES[at + 1] })}><span style={{ fontSize: 28 }}>A</span></button></div>}
    <p className="cap">Arrow keys turn the page. On a phone or tablet, swipe.</p>
  </div>;
}

export function Reader({ book, chapter, page, today }) {
  const { data, error, reload } = useApi(`/chapters/${book}/${chapter}`);
  const text = useApi(`/text/${book}/${chapter}`);
  const [look, change] = useLook();
  const [panel, setPanel] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [noPdf, setNoPdf] = useState(false);
  const query = new URLSearchParams(location.search);
  const back = `/chapter/${book}/${chapter}`;
  const r = query.has('today') && today.reading && today.book.id === book && today.reading.chapter === chapter ? today.reading : null;
  const start = r ? r.from : data?.from;
  const end = r ? r.to : data?.to;
  const q = query.get('q') || '';
  // Marks the whole phrase where the page has it, and its single words only where it doesn't.
  const find = useMemo(() => {
    const w = q.match(/[\p{L}\p{N}]{3,}/gu);
    if (!w) return null;
    const phrase = `\\b${w.join('[\\s-]+')}[a-z]*`;
    const all = (text.data?.pages[page]?.blocks || []).map((b) => (b.t === 'f' ? '' : plain(b.x))).join('\n');
    return new RegExp(`(${new RegExp(phrase, 'i').test(all) ? phrase : `\\b(?:${w.join('|')})[a-z]*`})`, 'gi');
  }, [q, page, text.data]);
  const heads = useMemo(() => Object.entries(text.data?.pages || {}).flatMap(([p, v]) => v.blocks.filter((b) => b.t === 'h' && b.l > 1).map((b) => ({ page: +p, l: b.l, text: plain(b.x) }))), [text.data]);

  const move = useCallback((p) => { go(`/read/${book}/${chapter}/${p}${location.search}`, { replace: true }); }, [book, chapter]);
  const prev = useCallback(() => { if (page > start) move(page - 1); }, [page, start, move]);
  const next = useCallback(() => { if (page < end) { readPage(book, page); move(page + 1); } }, [book, page, end, move]);
  const finish = () => { readPage(book, page); go(r ? '/done' : back); };

  useEffect(() => {
    const key = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'Escape') setPanel(null);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [next, prev]);

  // A sideways swipe turns the page, unless it scrolls a wide table, zooms or selects text.
  const touch = useRef(null);
  const onTouchStart = (e) => { const t = e.touches[0]; touch.current = e.touches.length === 1 && !e.target.closest('.crop, .zoomed') ? [t.clientX, t.clientY, Date.now()] : null; };
  const onTouchEnd = (e) => {
    if (!touch.current || (window.visualViewport?.scale || 1) > 1.05 || String(getSelection())) return;
    const [x, y, at] = touch.current;
    const dx = e.changedTouches[0].clientX - x;
    if (Math.abs(dx) > 64 && Math.abs(e.changedTouches[0].clientY - y) < 48 && Date.now() - at < 700) (dx < 0 ? next : prev)();
  };
  const fail = useCallback(() => setNoPdf(true), []);

  if (!data) return <Waiting {...{ error, reload }} to={back} back="Back to chapter" what="the page" />;
  const here = text.data?.pages[page];
  const at = { book, chapter, first: data.from, page };
  const title = cap1(pageRange(data.book, page, page));
  const body = look.view === 'text' && !text.error
    ? <article className="leaf" key={page} style={{ fontSize: look.size }}>{here ? (here.blocks.length ? <Text blocks={here.blocks} find={find} size={look.size} {...at} /> : <p>This page is blank in the book.</p>) : <p role="status" className="soft">Opening the page</p>}</article>
    : <div className={`plate ${zoom > 1 ? 'zoomed' : ''}`}>{noPdf || !here?.area
      ? <img src={`/api/pages/${book}/${page}`} alt={`Scan of ${title}`} style={{ width: `${zoom * 100}%` }} />
      : <Printed key={page} {...at} area={here.area} zoom={zoom} label={`${title}, as printed`} onFail={fail} />}</div>;

  return <div className="reader" data-theme={look.theme} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
    <header className="reader-top">
      <Link to={r ? '/' : back} className="tool" aria-label={r ? 'Back to Today' : 'Back to chapter'}>{Back}</Link>
      <h1 className="grow"><span>{data.title}</span><small className="num"><span className="not-small">Chapter {chapter}, {pageRange(data.book, page, page)}</span><span className="only-phone">{title.replace('PDF page', 'PDF')}</span></small></h1>
      <div className="switch" role="group" aria-label="View">{[['text', 'Text'], ['page', 'Page']].map(([k, t]) => <button key={k} type="button" aria-pressed={look.view === k} onClick={() => { change({ view: k }); setZoom(1); }}>{t}</button>)}</div>
      <button type="button" className="tool only-small" aria-label="In this chapter" aria-expanded={panel === 'contents'} onClick={() => setPanel(panel === 'contents' ? null : 'contents')}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg></button>
      <button type="button" className="tool aa" aria-label="Reading options" aria-expanded={panel === 'look'} onClick={() => setPanel(panel === 'look' ? null : 'look')}>Aa</button>
    </header>
    <div className="reader-body">
      <aside className="outline"><h2>In this chapter</h2><Contents heads={heads} page={page} book={data.book} onPick={move} /></aside>
      <main className="leaves" aria-label={title}>{body}
        {look.view === 'page' && <div className="zoomer" role="group" aria-label="Zoom"><button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}>−</button><span className="num">{zoom * 100}%</span><button type="button" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.5)}>+</button></div>}
      </main>
    </div>
    <footer className="reader-foot">
      <button type="button" className="tool ring" aria-label="Previous page" disabled={page <= start} onClick={prev}>{Back}</button>
      <div className="grow place"><div className="track"><div style={{ width: `${((page - start + 1) / (end - start + 1)) * 100}%` }} /></div>
        <span className="num">{page - start + 1} of {end - start + 1}{r ? ' today' : ''}</span></div>
      {page < end ? <button type="button" className="turn" onClick={next}>Next page {Go}</button> : <button type="button" className="turn" onClick={finish}>Finish reading</button>}
    </footer>
    {panel && <button type="button" className="scrim" aria-label="Close panel" onClick={() => setPanel(null)} />}
    {panel === 'look' && <LookPanel look={look} change={change} onClose={() => setPanel(null)} />}
    {panel === 'contents' && <div className="sheet-panel contents" role="dialog" aria-label="In this chapter"><div className="between"><h2 className="h3">In this chapter</h2><button type="button" className="tool" aria-label="Close" onClick={() => setPanel(null)}>{Close}</button></div>
      <Contents heads={heads} page={page} book={data.book} onPick={(p) => { setPanel(null); move(p); }} />
      {!heads.length && <p>{text.error ? "Can't load the list. Check your connection." : 'This chapter has no sections.'}</p>}</div>}
  </div>;
}
