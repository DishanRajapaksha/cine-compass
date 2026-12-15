import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, CalendarCheck, CalendarPlus, Navigation, Share2, Ticket } from 'lucide-react';
import { Movie } from '../types/Movie';
import { Screening } from '../lib/schedule';
import { PlanDirection } from '../lib/eveningPlanner';
import { savedFilm } from '../lib/movieLists';
import { detailsHref } from '../lib/programmeLinks';
import { screeningRecord } from '../lib/viewingDiary';
import AddViewing from './AddViewing';
import MovieListAction from './MovieListAction';
import ScreeningReminder from './ScreeningReminder';
import ImdbLink from './ImdbLink';
import CopyProgrammeLink from './CopyProgrammeLink';
import CinemaDirections from './CinemaDirections';
import './FilmActions.css';

type Props = {
  movie: Movie;
  screening?: Screening;
  filmSaved: boolean;
  isSaved: boolean;
  onToggleFilm: () => void;
  onSave: (screening: Screening) => void;
  onPlan: (screening: Screening, direction?: PlanDirection) => void;
  onClose: () => void;
};

export default function FilmActions({movie, screening, filmSaved, isSaved, onToggleFilm, onSave, onPlan, onClose}: Props) {
  const [panel, setPanel] = useState<'links' | 'directions'>();
  const film = savedFilm(movie);
  const showtime = screening?.showtime;
  return <div className="cc-film-actions" role="group" aria-label="Film and screening actions">
    <button type="button" aria-pressed={filmSaved} onClick={onToggleFilm}
      aria-label={filmSaved ? 'Remove film from watchlist' : 'Save film to watchlist'}>
      <Bookmark fill={filmSaved ? 'currentColor' : 'none'}/> {filmSaved ? 'On watchlist' : 'Watchlist'}
    </button>
    <MovieListAction film={film}/>
    <AddViewing mode="details" film={film} screening={screening && screeningRecord(screening)} onRecorded={onClose}/>
    {screening && <button type="button" aria-pressed={isSaved} onClick={() => onSave(screening)}
      aria-label={isSaved ? 'Remove saved screening' : 'Save showtime'}>
      {isSaved ? <CalendarCheck/> : <CalendarPlus/>} {isSaved ? 'Time saved' : 'Save showtime'}
    </button>}
    {showtime?.ticketingUrl && <a href={showtime.ticketingUrl} target="_blank" rel="noopener noreferrer">
      <Ticket/> Tickets
    </a>}
    <ImdbLink title={movie.title} year={movie.releaseYear}/>
    {screening && <>
      <button type="button" onClick={() => onPlan(screening, 'before')}><ArrowLeft/> Plan before</button>
      <button type="button" onClick={() => onPlan(screening)}><ArrowRight/> Plan after</button>
    </>}
    <ScreeningReminder id={movie.id} title={movie.title} spokenLanguages={movie.spokenLanguages}
      subtitleLanguages={movie.availableSubtitles}/>
    {showtime && <button type="button" aria-expanded={panel === 'directions'}
      onClick={() => setPanel(panel === 'directions' ? undefined : 'directions')}><Navigation/> Directions</button>}
    <button type="button" aria-expanded={panel === 'links'}
      onClick={() => setPanel(panel === 'links' ? undefined : 'links')}><Share2/> Share</button>
    {panel === 'links' && <div className="cc-film-choices">
      <CopyProgrammeLink href={detailsHref(movie.id)} label="Copy film link"/>
      {screening && <CopyProgrammeLink href={detailsHref(movie.id, screening)} label="Copy screening link"/>}
    </div>}
    {panel === 'directions' && showtime && <CinemaDirections name={showtime.theaterName} city={showtime.theaterCity}/>}
  </div>;
}
