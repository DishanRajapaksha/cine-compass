import { Movie } from '../types/Movie';
import { recentFilmsKey, setPreference } from './accountStorage';
import { readStorage } from './schedule';

type RecentFilm = {id: string; title: string; year?: number};
const validRecent = (value: unknown): value is RecentFilm[] => Array.isArray(value) &&
  value.every(film => typeof film?.id === 'string' && typeof film.title === 'string' &&
    (film.year === undefined || typeof film.year === 'number'));

export const getRecentFilms = () => readStorage(recentFilmsKey, [], validRecent);

export function recordFilmView(movie: Movie) {
  const recent = [{id:movie.id, title:movie.title, year:movie.releaseYear},
    ...getRecentFilms().filter(film => film.id !== movie.id)].slice(0, 15);
  try { setPreference(recentFilmsKey, JSON.stringify(recent)); }
  catch { /* Browsing remains available when browser storage is disabled. */ }
}

export function clearRecentFilms() {
  setPreference(recentFilmsKey, '[]');
}
