import { useEffect, useState } from 'react';
import { Link } from '../router.jsx';
import { useApi } from '../store.js';
import { Back, Close, Glass, Hero, IconLink, Main, Nav, nameOf, plural } from '../ui.jsx';

const TRY = ['Terminal value', 'Control premium', 'Levered beta', 'Leveraged buyout', 'WACC'];

function Hit({ row, group, offset, term }) {
  const [all, setAll] = useState(false);
  const pages = (all ? [...row.pages] : row.pages.slice(0, 4)).sort((a, b) => a - b);
  return <div className="hit"><div className="row" style={{ gap: 8, alignItems: 'flex-start' }}><span className="n">{row.chapter ?? ''}</span><span className="grow b">{row.title}</span></div>
    <div className="chips">{pages.map((p) => {
      const label = offset == null ? `PDF ${p}` : `p. ${p - offset}`;
      return row.chapter ? <Link key={p} className="chip" to={`/read/${group.book}/${row.chapter}/${p}?q=${encodeURIComponent(term)}`} aria-label={`${nameOf(group)}, ${offset == null ? 'PDF page' : 'page'} ${offset == null ? p : p - offset}`}>{label}</Link> : <span key={p} className="chip">{label}</span>;
    })}</div>
    {row.pages.length > 4 && !all && <button type="button" className="link" onClick={() => setAll(true)}>Show all {row.pages.length} pages</button>}</div>;
}
function Group({ group, offset, term }) {
  const [all, setAll] = useState(false);
  return <section className="front" style={{ padding: '24px 24px 8px' }}><h2 className="h2 serif">{nameOf(group)}</h2><p className="cap" style={{ marginBottom: 8 }}>{plural(group.pages, 'page')} in {plural(group.chapters, 'chapter')}, best first</p>
    {(all ? group.rows : group.rows.slice(0, 3)).map((r) => <Hit key={r.chapter ?? 0} row={r} group={group} offset={offset} term={term} />)}
    {group.rows.length > 3 && !all && <button type="button" className="link" onClick={() => setAll(true)}>Show all {group.chapters} chapters</button>}</section>;
}

export function Search({ query }) {
  const [text, setText] = useState(query.get('q') || '');
  const [only, setOnly] = useState(query.get('book') || '');
  const [term, setTerm] = useState(text.trim());
  const lib = useApi('/library');
  useEffect(() => { const t = setTimeout(() => setTerm(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  // Kept in the address, so coming back from a page shows the same results.
  useEffect(() => { history.replaceState(null, '', term ? `/search?${new URLSearchParams({ q: term, ...(only && { book: only }) })}` : '/search'); }, [term, only]);
  const ready = term.length > 1;
  const { data, error, reload } = useApi(ready ? `/search?${new URLSearchParams({ q: term, ...(only && { book: only }) })}` : null);
  const books = lib.data || [];
  const offset = (id) => books.find((b) => b.id === id)?.offset;
  return <div className="screen has-nav">
    <Hero>
      <div className="row" style={{ minHeight: 48, margin: '0 -8px' }}><IconLink to="/library" label="Back to Library">{Back}</IconLink><h1 className="h1">Search</h1></div>
      <form className="front find mt16" role="search" onSubmit={(e) => { e.preventDefault(); setTerm(text.trim()); document.activeElement.blur(); }}><span className="g row">{Glass}</span><label htmlFor="q" className="sr">Search your books</label>
        <input id="q" type="search" enterKeyHint="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Try control premium" autoComplete="off" autoFocus={!text} />
        {text && <button type="button" aria-label="Clear search" onClick={() => { setText(''); setTerm(''); }}>{Close}</button>}</form>
      <div className="filters" role="group" aria-label="Which book">{[['', 'Both books'], ['1', 'Valuing a Business'], ['2', 'Corporate Finance']].map(([k, t]) => <button key={k} type="button" className="glass pill" aria-pressed={only === k} onClick={() => setOnly(k)}>{t}</button>)}</div>
    </Hero>
    <Main>
      {!ready && <section className="front pad"><h2 className="h3">Try one of these</h2><div className="mt16" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{TRY.map((t) => <button key={t} type="button" className="chip" style={{ padding: '0 16px' }} onClick={() => { setText(t); setTerm(t); }}>{t}</button>)}</div></section>}
      {ready && error && <section className="front pad" role="alert"><h2 className="h2">Can't search right now</h2><p className="mt8">Check your connection, then try again.</p><button type="button" className="btn mt24" onClick={reload}>Try again</button></section>}
      {ready && !error && (!data || !lib.data) && <section className="front pad" role="status"><p className="lead">Searching</p></section>}
      {ready && data && lib.data && !data.length && <section className="front pad" role="status"><h2 className="h2">No pages found</h2><p className="mt8">Try fewer words{only ? ', or search both books' : ''}.</p></section>}
      <div className={`results ${data?.length > 1 ? 'both' : ''}`}>{ready && lib.data && data?.map((g) => <Group key={`${g.book}-${term}`} group={g} offset={offset(g.book)} term={term} />)}</div>
    </Main><Nav on="Search" />
  </div>;
}
