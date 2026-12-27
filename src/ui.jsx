import { Link } from './router.jsx';

const svg = (d) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>{d}</svg>;
export const Back = svg(<path d="M15 6l-6 6 6 6" />);
export const Close = svg(<path d="M6 6l12 12M18 6L6 18" />);
export const Go = svg(<path d="M9 6l6 6-6 6" />);
export const Tick = svg(<path d="M5 12.5l4.5 4.5L19 7.5" />);
export const Glass = svg(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>);
export const Cards = svg(<><rect x="7" y="3" width="14" height="16" rx="2" /><path d="M3 7v12a2 2 0 0 0 2 2h10" /></>);
export const Lock = svg(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
const Cal = svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>);
const Shelf = svg(<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.500A2.5 2.5 0 0 0 4 5.500z" /><path d="M4 19.500A2.5 2.5 0 0 0 6.5 22H20v-5" /></>);
const Swap = svg(<path d="M4 8h13l-3-3M20 16H7l3 3" />);
export const User = svg(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>);

const FACE = { smile: 'M48 72 q9 9 18 0', unsure: 'M50 76 q6 -4 13 0' };
export function BuddyFace({ mood = 'smile' }) {
  const s = { fill: 'none', stroke: '#fff', strokeWidth: 3.5, strokeLinecap: 'round' };
  const d = mood === 'unsure' ? 2 : 0;
  return (
    <svg viewBox="0 0 116 128" aria-hidden="true">
      <path d="M20 66 L8 78 M92 66 L106 76 M42 106 v12 h-6 M70 106 v12 h6" fill="none" stroke="#17483a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="26" y="20" width="72" height="90" rx="12" fill="#fff" stroke="#b9c6c0" strokeWidth="2" /><path d="M92 34 v62" stroke="#d3dcd8" strokeWidth="2" />
      <rect x="18" y="14" width="72" height="92" rx="13" fill="#1f5c4a" /><path d="M28 14 v92" stroke="#17483a" strokeWidth="3" /><path d="M70 14 h13 v25 l-6.5 -6 l-6.5 6 z" fill="#ffe27a" />
      {mood === 'asleep' ? <path d="M38 58 q6 6 12 0 M64 58 q6 6 12 0 M52 74 h10" {...s} /> : <>
        <ellipse cx="44" cy="56" rx="7" ry="8" fill="#fff" /><ellipse cx="70" cy="56" rx="7" ry="8" fill="#fff" />
        <circle cx={45 + d} cy={57 - d} r="3.6" fill="#13201b" /><circle cx={71 + d} cy={57 - d} r="3.6" fill="#13201b" />
        {mood === 'happy' ? <path d="M46 71 q11 16 22 0 z" fill="#fff" /> : <path d={FACE[mood]} {...s} />}
      </>}
    </svg>
  );
}
export const Buddy = ({ mood, className = '', size }) => <div className={`buddy ${className}`} style={size && { width: size, height: size }}><BuddyFace mood={mood} /></div>;

export function Hero({ children, narrow, className = '' }) { return <header className={`hero ${className}`}><div className={`column ${narrow ? 'narrow' : ''}`}>{children}</div></header>; }
/** `layout` only matters on a tablet or a computer. On a phone every screen is one column. */
export function Main({ children, layout = '' }) { return <main><div className={`column ${layout}`}>{children}</div></main>; }
export const IconLink = ({ to, label, children }) => <Link to={to} aria-label={label} className="glass icon">{children}</Link>;
export const TopBar = ({ to, label, right }) => <div className="bar"><IconLink to={to} label={label}>{Back}</IconLink>{right}</div>;
export const Dock = ({ children }) => <div className="dock"><div className="column narrow">{children}</div></div>;
export function Nav({ on }) {
  const item = ([t, to, i], wide) => <Link key={t} to={to} className={wide ? 'only-wide' : undefined} aria-current={t === on ? 'page' : undefined} data-near={(on === 'Switch book' && t === 'Today') || (on === 'Search' && t === 'Library') || undefined}>{i}{t}</Link>;
  return <nav className={`nav ${on === 'Settings' ? 'only-wide' : ''}`} aria-label="Main">
    <span className="brand only-wide" aria-hidden="true"><Buddy size={40} />Valuation</span>
    {[['Today', '/', Cal], ['Cards', '/cards', Cards], ['Library', '/library', Shelf]].map((x) => item(x))}
    {[['Search', '/search', Glass], ['Switch book', '/switch', Swap], ['Settings', '/settings', User]].map((x) => item(x, true))}</nav>;
}
export function Strip({ book, height = 40 }) {
  const at = book.chapters.find((c) => c.state === 'reading');
  return <span className="strip" style={{ height }} role="img" aria-label={`Progress: ${book.read} of ${book.chapters.length} chapters read${at ? `, now in chapter ${at.number}` : ''}`}>
    {book.chapters.map((c) => <span key={c.number} className={c.state} style={{ flex: `${c.to - c.from + 1} 1 0` }} />)}</span>;
}
export function Moment({ mood, title, text, nav, children }) {
  return <div className={`screen ${nav ? 'has-nav' : 'plain'}`}>
    <header className="hero moment"><div className="stage"><Buddy mood={mood} /></div></header>
    <Main layout="narrow"><section className="front pad"><h1 className="h1">{title}</h1><p className="lead mt16">{text}</p><div className="stack mt24">{children}</div></section></Main>
    {nav && <Nav on={nav} />}
  </div>;
}
export function Loading() {
  return <div className="room-dark" role="status"><Buddy className="bob" /><h1 className="h1 xl serif">Opening your book</h1></div>;
}
export const Doing = ({ children, to, back, nav }) => <div className={`screen ${nav ? 'has-nav' : 'plain'}`}><Hero>{to ? <TopBar to={to} label={back} /> : null}</Hero><Main><section className="front pad" role="status">{children}</section></Main>{nav && <Nav on={nav} />}</div>;
/** Loading and error states shared by every screen that reads from the server. */
export function Waiting({ error, reload, to, back, nav, what }) {
  if (!error) return <Doing {...{ to, back, nav }}><p className="lead">Opening {what}</p></Doing>;
  return <Doing {...{ to, back, nav }}><h2 className="h2">{error.status === 404 ? 'Not found' : `Can't open ${what}`}</h2>
    <p className="mt8">{error.status === 404 ? 'It may have moved. Go back and try from the list.' : error.status ? 'Something went wrong on the server. Try again in a minute.' : 'Check your connection, then try again.'}</p>
    <button type="button" className="btn mt24" onClick={reload}>Try again</button></Doing>;
}

export const nameOf = (b) => b.title.replace(/ \(.*\)$/, '');
const BY = { 1: 'Shannon Pratt, 5th edition', 2: 'Paul Asquith and Lawrence Weiss, 2nd edition' };
export const byline = (b) => BY[b.id] || b.author;
export const pageNo = (b, pdf) => (b.offset == null ? pdf : pdf - b.offset);
export const pageWord = (b) => (b.offset == null ? 'PDF page' : 'Page');
export function pageRange(b, from, to) {
  const w = b.offset == null ? 'PDF page' : 'page';
  return from === to ? `${w} ${pageNo(b, from)}` : `${w}s ${pageNo(b, from)} to ${pageNo(b, to)}`;
}
export const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
