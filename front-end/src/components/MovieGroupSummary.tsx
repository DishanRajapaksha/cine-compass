import AddViewing from './AddViewing';
import { savedFilm } from '../lib/movieLists';
import React, { useState } from 'react';
import { Bookmark, Film } from 'lucide-react';
import { Movie } from '../types/Movie';
import { formatDuration, languageName, publishedScreeningLabel } from '../lib/schedule';
import { plainDescription } from './ScreeningRow';
import ImdbLink from './ImdbLink';

type Props = {movie:Movie;count?:number;publishedCount?:number;releaseLabel?:string;compact:boolean;saved:boolean;watched?:boolean;description?:React.ReactNode;onDetails?:()=>void;onToggleFilm:()=>void};
export default function MovieGroupSummary({movie,count,publishedCount,releaseLabel,description,compact,saved,watched,onDetails,onToggleFilm}:Props) {
  const [posterFailed,setPosterFailed] = useState(false);
  return <div className={`cc-movie-summary${compact ? ' is-compact-summary' : ''}`}>
    {!compact && (onDetails ? <button className="cc-movie-summary-poster" onClick={onDetails} aria-label={`Details for ${movie.title}`} title={`Details for ${movie.title}`}>
      {movie.poster_path && !posterFailed ? <img src={movie.poster_path} alt={`${movie.title} poster`} loading="lazy" onError={() => setPosterFailed(true)}/> : <Film size={28} aria-hidden="true"/>}
    </button> : <div className="cc-movie-summary-poster">
      {movie.poster_path && !posterFailed ? <img src={movie.poster_path} alt={`${movie.title} poster`} loading="lazy" onError={() => setPosterFailed(true)}/> : <Film size={28} aria-hidden="true"/>}
    </div>)}
    <div className="cc-movie-summary-info">
      <h3>{onDetails ? <button onClick={onDetails}>{movie.title}</button> : movie.title}</h3>
      <p className="cc-movie-summary-meta">{[movie.releaseYear,movie.duration ? formatDuration(movie.duration) : null,movie.spokenLanguages.map(languageName).join(', ')].filter(Boolean).join(' · ')}<span>{releaseLabel || (count !== undefined ? `${count} screening${count === 1 ? '' : 's'}` : '')}</span>{publishedCount !== undefined && <span>{publishedScreeningLabel(publishedCount)}</span>}</p>
      {description !== undefined ? description : movie.overview && <p className="cc-movie-summary-description">{plainDescription(movie.overview)}</p>}
      <div className="cc-movie-summary-actions">
        <ImdbLink title={movie.title} year={movie.releaseYear}/>
        {watched ? <span className="cc-watched-label">Watched</span> : <>
          <button aria-label={`${saved ? 'Remove' : 'Save'} film ${movie.title} ${saved ? 'from' : 'to'} watchlist`} aria-pressed={saved} onClick={onToggleFilm}><Bookmark size={14} fill={saved ? 'currentColor' : 'none'}/>{saved ? 'On watchlist' : 'Watchlist'}</button>
          {count === undefined && <AddViewing mode="summary" film={savedFilm(movie)}/>}
        </>}
      </div>
    </div>
  </div>;
}
