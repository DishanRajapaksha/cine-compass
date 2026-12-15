import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { movieService } from '../services/movieService';
import { SavedFilm, SavedShowtime } from '../types/Movie';
import { Viewing } from './viewingDiary';

export default function useDiaryPosters(saved: SavedShowtime[], library: SavedFilm[]) {
  const [resolved, setResolved] = useState<Record<string, string>>({});
  const queued = useRef(new Map<string, Viewing>());
  const attempted = useRef(new Set<string>());
  const request = useRef<AbortController | undefined>(undefined);
  const known = useMemo(() => {
    const posters = new Map<string, string>();
    for (const film of library) if (film.posterPath) posters.set(film.id, film.posterPath);
    for (const screening of saved) if (screening.posterPath) posters.set(screening.movieId, screening.posterPath);
    return posters;
  }, [saved, library]);

  useEffect(() => () => {
    request.current?.abort();
    request.current = undefined;
    attempted.current.clear();
    queued.current.clear();
  }, []);

  const lookup = useCallback((viewing: Viewing) => {
    const id = viewing.filmId;
    if (!id || id.length > 128 || attempted.current.has(id) || queued.current.has(id)) return;
    queued.current.set(id, viewing);
    if (request.current) return;

    const controller = new AbortController();
    request.current = controller;
    const drain = async () => {
      while (queued.current.size && !controller.signal.aborted) {
        const batch = Array.from(queued.current.values()).slice(0, 4);
        const results = await Promise.allSettled(batch.map(async film => {
          queued.current.delete(film.filmId);
          attempted.current.add(film.filmId);
          return movieService.getFilmPoster(film.filmId, film.title, film.releaseYear, controller.signal);
        }));
        if (controller.signal.aborted) return;
        const posters: Record<string, string> = {};
        results.forEach((result, index) => {
          if (result.status === 'fulfilled' && result.value?.posterPath)
            posters[batch[index].filmId] = result.value.posterPath;
        });
        if (Object.keys(posters).length) setResolved(current => ({...current, ...posters}));
      }
      if (!controller.signal.aborted) request.current = undefined;
    };
    void drain();
  }, []);

  const posterFor = (viewing: Viewing) => resolved[viewing.filmId] || viewing.posterPath || known.get(viewing.filmId);
  return {posterFor, lookup};
}
