import type { Page } from '../components/HeaderNavigation';
import { MovieFilters } from '../types/Movie';
import { isProgrammeDate, validFilters } from './programmeFilters';
import { amsterdamDate, Screening } from './schedule';

const pages: Page[] = ['schedule', 'search', 'watchlist', 'lists', 'notifications', 'upcoming', 'now-showing', 'diary'];

export type ProgrammeLink = {
  page: Page;
  listId?: string;
  filmId?: string;
  screeningId?: string;
  screeningDate?: string;
  screeningCity?: string;
  filters?: MovieFilters;
  query?: string;
};

export function readProgrammeLink(hash = window.location.hash): ProgrammeLink {
  const [segment, search] = hash.slice(1).split('?');
  const page = pages.find(value => value === segment) ?? 'schedule';
  const params = new URLSearchParams(search);
  const current: ProgrammeLink = {page};
  const get = (key: string) => params.get(key) || undefined;
  if (page === 'lists') current.listId = get('list');
  if (current.listId === 'watched') return {page:'diary'};
  current.filmId = get('film');
  if (current.filmId) {
    current.screeningId = get('screening');
    const date = get('date');
    if (isProgrammeDate(date)) current.screeningDate = date;
    current.screeningCity = get('city');
  }
  if (page === 'schedule') {
    current.query = get('q');
    const encoded = get('filters');
    if (encoded) {
      try {
        const value: unknown = JSON.parse(encoded);
        if (validFilters(value)) current.filters = value;
      } catch { /* Ignore malformed filter data in a link. */ }
    }
  }
  return current;
}

export function programmeHref(link: ProgrammeLink) {
  const params = new URLSearchParams();
  for (const [key, value] of [
    ['list', link.listId], ['film', link.filmId], ['screening', link.screeningId], ['date', link.screeningDate],
    ['city', link.screeningCity], ['q', link.query], ['filters', link.filters && JSON.stringify(link.filters)],
  ] as const) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return `#${link.page}${query ? `?${query}` : ''}`;
}

export function detailsHref(filmId: string, screening?: Screening) {
  if (!screening) return programmeHref({page:'search', filmId});
  return programmeHref({page:'schedule', filmId, screeningId:screening.showtime.id,
    screeningDate:amsterdamDate(screening.showtime.startDate), screeningCity:screening.showtime.theaterCity});
}
