import { useEffect, useState } from 'react';

export function go(to, { replace } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  dispatchEvent(new Event('route'));
}
export function useRoute() {
  const read = () => ({ path: location.pathname, query: new URLSearchParams(location.search) });
  const [r, on] = useState(read);
  useEffect(() => {
    const move = () => { on(read()); scrollTo(0, 0); };
    const back = () => on(read());
    addEventListener('route', move); addEventListener('popstate', back);
    return () => { removeEventListener('route', move); removeEventListener('popstate', back); };
  }, []);
  return r;
}
export function Link({ to, onClick, ...p }) {
  return <a href={to} {...p} onClick={(e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); onClick?.(); go(to);
  }} />;
}
