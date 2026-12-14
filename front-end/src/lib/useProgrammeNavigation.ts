import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Page } from '../components/HeaderNavigation';
import { ProgrammeLink, programmeHref, readProgrammeLink } from './programmeLinks';

export default function useProgrammeNavigation() {
  const [link, setLink] = useState(readProgrammeLink);
  const [visited, setVisited] = useState(() => new Set([link.page]));
  const active = useRef(link.page);
  const positions = useRef<Partial<Record<Page, number>>>({});

  const apply = useCallback((next: ProgrammeLink) => {
    if (active.current !== next.page) positions.current[active.current] = window.scrollY;
    active.current = next.page;
    setVisited(current => current.has(next.page) ? current : new Set([...Array.from(current), next.page]));
    setLink(next);
  }, []);

  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const read = () => apply(readProgrammeLink());
    window.addEventListener('popstate', read);
    window.addEventListener('hashchange', read);
    return () => {
      window.history.scrollRestoration = previous;
      window.removeEventListener('popstate', read);
      window.removeEventListener('hashchange', read);
    };
  }, [apply]);

  useLayoutEffect(() => {
    const top = positions.current[link.page];
    if (!top && window.scrollY === 0) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, top ?? 0));
    return () => cancelAnimationFrame(frame);
  }, [link.page]);

  return {link, visited, navigate: (next: ProgrammeLink, replace = false) => {
    const href = programmeHref(next);
    if (window.location.hash === href) {
      if (link.page !== next.page || link.filmId !== next.filmId) apply(next);
      return;
    }
    if (replace) window.history.replaceState(null, '', href);
    else window.history.pushState(null, '', href);
    apply(next);
  }};
}
