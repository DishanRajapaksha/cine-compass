import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { movieService } from '../services/movieService';
import { Movie } from '../types/Movie';
import { Viewing } from '../lib/viewingDiary';
import { posterThumbnail } from '../lib/posterImage';

type Props = {draft: Viewing; change: (update: Partial<Viewing>) => void};

export default function ViewingFilmPicker({draft, change}: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Movie[]>([]);
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    setStatus('Searching…');
    movieService.searchFilms(query, undefined, controller.signal).then(page => {
      if (controller.signal.aborted) return;
      setResults(page.results);
      setStatus(page.results.length ? '' : 'No matches. You can still save this title manually.');
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('Catalogue unavailable. You can still save this title manually.');
    });
    return () => controller.abort();
  }, [query]);

  function select(movie: Movie) {
    change({
      title:movie.title, filmId:movie.id, releaseYear:movie.releaseYear || undefined,
      posterPath:movie.poster_path || draft.posterPath, runtime:draft.runtime || movie.duration || null,
      directors:draft.directors || movie.directors?.join(', ') || '',
      languages:draft.languages || movie.spokenLanguages?.join(', ') || '',
    });
    setQuery('');
  }

  return <div className="cc-viewing-wide cc-viewing-title">
    <label className="cc-field">Film title<input autoFocus={!draft.filmId} required maxLength={200} value={draft.title}
      onChange={event => {setQuery(''); change({title:event.currentTarget.value});}}/></label>
    {!draft.filmId && <button type="button" disabled={!draft.title.trim()} onClick={() => setQuery(query ? '' : draft.title.trim())}>
      <Search size={15}/>{query ? 'Close' : 'Find film'}
    </button>}
    {query && <div className="cc-film-matches" aria-live="polite">
      {status || results.map(movie => <button type="button" key={movie.id} onClick={() => select(movie)}>
        {movie.poster_path && <img alt="" src={posterThumbnail(movie.poster_path, 96)}/>}
        <span>{movie.title} {movie.releaseYear || ''}<small>{movie.directors?.join(', ')}</small></span>
      </button>)}
    </div>}
  </div>;
}
