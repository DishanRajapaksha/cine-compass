import { useEffect, useState } from 'react';
import { movieService } from '../services/movieService';
import { Movie, SavedFilm } from '../types/Movie';
import { getCurrentDateInAmsterdam } from './utils';

type Availability = {
  next: Record<string, string | null>;
  upcoming: Movie[];
};

const oneWeek = 7 * 24 * 60 * 60 * 1000;

export function groupWatchlist(films: SavedFilm[], availability: Availability, now = Date.now()) {
  const groups = [
    {label:'Playing now', films:[] as SavedFilm[]},
    {label:'Upcoming', films:[] as SavedFilm[]},
    {label:'No published screenings', films:[] as SavedFilm[]},
    {label:'Availability unknown', films:[] as SavedFilm[]},
  ];
  const upcoming = new Set(availability.upcoming.map(movie => movie.id));
  for (const film of films) {
    const next = availability.next[film.id];
    const anyUpcoming = upcoming.has(film.id) || Boolean(next);
    const playing = Boolean(next && Date.parse(next) < now + oneWeek);
    const checked = Object.prototype.hasOwnProperty.call(availability.next, film.id);
    groups[playing ? 0 : anyUpcoming ? 1 : checked ? 2 : 3].films.push(film);
  }
  return groups.filter(group => group.films.length);
}

export default function useWatchlistAvailability(films: SavedFilm[], city: string | null) {
  const key = JSON.stringify(films.map(film => film.id).sort());
  const date = getCurrentDateInAmsterdam();
  const [result, setResult] = useState<{key: string; city: string | null; date: string; data?: Availability; error?: boolean}>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const ids: string[] = JSON.parse(key);
    if (!ids.length) return;
    const controller = new AbortController();
    async function load() {
      try {
        const [next, upcoming] = await Promise.all([
          movieService.getWatchlistAvailability(ids, city, controller.signal),
          movieService.getUpcomingMovies(),
        ]);
        if (!controller.signal.aborted) setResult({key, city, date, data: {next, upcoming}});
      } catch {
        if (!controller.signal.aborted) setResult({key, city, date, error: true});
      }
    }
    void load();
    return () => controller.abort();
  }, [key, city, date, retry]);
  const current = result?.key === key && result.city === city && result.date === date ? result : undefined;
  const tryAgain = () => { setResult(undefined); setRetry(value => value + 1); };
  return {data: current?.data, error: current?.error, tryAgain};
}
