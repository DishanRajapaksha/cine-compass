import React, { useEffect, useRef, useState } from 'react';
import { getRecentFilms, clearRecentFilms } from '../lib/recentFilms';
import { recentFilmsKey, settingsEvent } from '../lib/accountStorage';
import { movieService } from '../services/movieService';
import { Movie } from '../types/Movie';

export default function RecentFilms({ onOpen }: {onOpen: (movie: Movie) => void}) {
  const [recent, setRecent] = useState(getRecentFilms);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    const refresh = () => setRecent(getRecentFilms());
    const sync = (event: StorageEvent) => {
      if (event.key === recentFilmsKey || event.key === null) refresh();
    };
    window.addEventListener(settingsEvent, refresh);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(settingsEvent, refresh);
      window.removeEventListener('storage', sync);
      pending.current?.abort();
    };
  }, []);

  async function open(id: string) {
    pending.current?.abort();
    const request = new AbortController();
    pending.current = request;
    setLoading(true);
    setError('');
    try {
      const movie = await movieService.getFilm(id, request.signal);
      if (!request.signal.aborted) onOpen(movie);
    } catch {
      if (!request.signal.aborted) setError('Film details could not be loaded. Try again.');
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }

  if (!recent.length) return null;
  return <section className="cc-recent-films" aria-label="Recently viewed films">
    <h3>Recently viewed</h3>
    <ul>{recent.map(film => <li key={film.id}>
      <button className="cc-text-button" disabled={loading} onClick={() => void open(film.id)}>{film.title}</button>
      {film.year ? <small> · {film.year}</small> : null}
    </li>)}</ul>
    {loading && <p role="status">Loading film details…</p>}
    {error && <p role="alert">{error}</p>}
    <button className="cc-text-button" onClick={() => {
      try {clearRecentFilms();setError('');}
      catch {setError('Your browser could not clear the recent films.');}
    }}>Clear recent films</button>
  </section>;
}
