import FilmLists from './FilmLists';
import React, { useState } from 'react';
import { Film } from 'lucide-react';
import { SavedFilm } from '../types/Movie';
import ScreeningReminder from './ScreeningReminder';
import { formatDuration, languageName } from '../lib/schedule';
import MovieListAction from './MovieListAction';

type FilmProps = {film: SavedFilm; removeLabel: string; onRemove: () => void; onDate?: (trigger: HTMLElement) => void; onMoveToHidden?: () => void; onPosterError?: (film: SavedFilm) => void};

export default function ListFilm({film, removeLabel, onRemove, onDate, onMoveToHidden, onPosterError}: FilmProps) {
  const [failedPoster, setFailedPoster] = useState<string>();
  const metadata = [film.year, film.duration ? formatDuration(film.duration) : '', film.spokenLanguages?.map(languageName).join(', ')].filter(Boolean);
  return <li className="cc-list-film">
    <div className="cc-list-film-art">
      {film.posterPath && film.posterPath !== failedPoster
        ? <img key={film.posterPath} src={film.posterPath} alt="" loading="lazy" onError={() => {
          setFailedPoster(film.posterPath);
          onPosterError?.(film);
        }}/>
        : <Film size={22} aria-hidden="true"/>}
    </div>
    <div className="cc-list-film-copy">
      <h4>{film.title}</h4>
      <FilmLists film={film}/>
      {metadata.length > 0 && <p>{metadata.join(' · ')}</p>}
      {!!film.directors?.length && <p>Directed by {film.directors.join(', ')}</p>}
      {(film.overview || !!film.cast?.length) && <details>
        <summary>Film details</summary>
        {film.overview && <p>{film.overview}</p>}
        {!!film.cast?.length && <p>Cast {film.cast.join(', ')}</p>}
      </details>}
    </div>
    <div className="cc-list-film-actions">
      {onDate && <button className="cc-text-button cc-add-date" aria-label={`Add date for ${film.title}`} onClick={event => onDate(event.currentTarget)}>Add date</button>}
      <MovieListAction film={film}/>
      <ScreeningReminder id={film.id} title={film.title} spokenLanguages={film.spokenLanguages} subtitleLanguages={film.availableSubtitles}/>
      {onMoveToHidden && <button className="cc-text-button" aria-label={`Move ${film.title} to Hidden`} onClick={onMoveToHidden}>Move to Hidden</button>}
      <button className="cc-text-button" aria-label={`${removeLabel} ${film.title}`} onClick={onRemove}>{removeLabel}</button>
    </div>
  </li>;
}
