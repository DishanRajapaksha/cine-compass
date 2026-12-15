import AddViewing from './AddViewing';
import { screeningRecord, viewingLanguages } from '../lib/viewingDiary';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bookmark, CalendarDays, ChevronDown, Ticket, X } from 'lucide-react';
import { City, Movie, ReservationState, SavedShowtime } from '../types/Movie';
import { formatDuration, amsterdamDate, dateLabel, languageName, publishedScreeningLabel, screeningTime, Screening } from '../lib/schedule';
import FilmDescription from './FilmDescription';
import FilmShowtimes from './FilmShowtimes';
import { savedFilm } from '../lib/movieLists';
import MovieListAction from './MovieListAction';
import ScreeningReminder from './ScreeningReminder';
import ImdbLink from './ImdbLink';
import { PlanDirection } from '../lib/eveningPlanner';
import { recordFilmView } from '../lib/recentFilms';
import { detailsHref } from '../lib/programmeLinks';
import CopyProgrammeLink from './CopyProgrammeLink';
import CinemaDirections from './CinemaDirections';
import CinemaScreeningInfo from './CinemaScreeningInfo';
import ReservationStatus from './ReservationStatus';
import './FilmDetails.css';

type Props = {
  movie: Movie;
  publishedCount?: number;
  releaseLabel?: string;
  initialShowtimesOpen?: boolean;
  alternatives?: boolean;
  screening?: Screening;
  cities: City[];
  city: string | null;
  saved: SavedShowtime[];
  filmSaved: boolean;
  onToggleFilm: () => void;
  onSave: (screening: Screening) => void;
  onPlan: (screening: Screening, direction?: PlanDirection) => void;
  onReservationChange?: (id: string, status: ReservationState) => void;
  onClose: () => void;
};

export default function FilmDetails({
  movie, publishedCount, releaseLabel, initialShowtimesOpen = false, alternatives = false,
  screening, cities, city, saved, onSave, onPlan, onReservationChange, onClose, filmSaved, onToggleFilm,
}: Props) {
  useEffect(() => recordFilmView(movie), [movie]);
  const showtime = screening?.showtime;
  const [showtimesOpen, setShowtimesOpen] = useState(initialShowtimesOpen);
  const [posterFailed, setPosterFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const savedScreening = saved.find(s => s.showtimeId === showtime?.id);
  const isSaved = Boolean(savedScreening);
  useEffect(() => { const el = dialog.current; el?.showModal(); return () => el?.close(); }, []);
  const label = releaseLabel || (showtime && ['In the programme', showtime.specials].filter(Boolean).join(' · '));
  const film = savedFilm(movie);
  const languages = movie.spokenLanguages.map(languageName).join(', ') || 'Language not listed';
  return <dialog ref={dialog} className="cc-dialog cc-film-dialog" onCancel={onClose}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }} aria-labelledby="cc-detail-title">
    <button className="cc-dialog-close" aria-label="Close film details" title="Close film details" onClick={onClose}>
      <X size={21}/>
    </button>
    <div className="cc-detail-scroll">
      <header className="cc-detail-hero">
        {movie.poster_path && !posterFailed && <div className="cc-detail-poster">
          <img src={movie.poster_path} alt={movie.title + ' poster'} onError={() => setPosterFailed(true)}/>
        </div>}
        <div className="cc-detail-intro">
          {label && <span className="cc-detail-eyebrow">{label}</span>}
          <h2 id="cc-detail-title">{movie.title}</h2>
          <p className="cc-detail-meta">{[movie.releaseYear || null,
            movie.duration ? formatDuration(movie.duration) : 'Duration not listed', languages].filter(Boolean).join(' · ')}</p>
          {publishedCount !== undefined && <p className="cc-detail-count">
            <CalendarDays size={15} aria-hidden="true"/>{publishedScreeningLabel(publishedCount)}
          </p>}
        </div>
      </header>
      <div className="cc-detail-links">
        <button className="cc-film-watchlist" aria-pressed={filmSaved} onClick={onToggleFilm}>
          <Bookmark size={15} fill={filmSaved ? 'currentColor' : 'none'}/>
          {filmSaved ? 'Remove film from watchlist' : 'Save film to watchlist'}
        </button>
        <MovieListAction film={film}/>
        <AddViewing mode="details" film={film} screening={screening && screeningRecord(screening)} onRecorded={onClose}/>
        <ScreeningReminder id={movie.id} title={movie.title} spokenLanguages={movie.spokenLanguages}
          subtitleLanguages={movie.availableSubtitles}/>
        <ImdbLink title={movie.title} year={movie.releaseYear}/>
        <CopyProgrammeLink href={detailsHref(movie.id)} label="Copy film link"/>
      </div>
      {screening && showtime && <section className="cc-detail-screening" aria-label="Selected screening">
        <div className="cc-detail-screening-info">
          <span className="cc-detail-eyebrow">Your screening · {dateLabel(amsterdamDate(showtime.startDate))}</span>
          <div className="cc-detail-screening-line">
            <strong>{screeningTime(showtime.startDate)} – {screeningTime(showtime.endDate)}</strong>
            <span><CinemaScreeningInfo id={showtime.theaterId} name={showtime.theaterName}
              city={showtime.theaterCity} start={showtime.startDate}/></span>
          </div>
          <p>{[showtime.languageVersion, showtime.subtitles
            ? 'Subtitles: ' + viewingLanguages(showtime.subtitles).join(', ') : 'Subtitles not listed'].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="cc-detail-actions">
          <button className="cc-primary" onClick={() => onPlan(screening)}>Plan after <ArrowRight size={16}/></button>
          <button className="cc-text-button" onClick={() => onPlan(screening, 'before')}>Plan before</button>
          <button className="cc-text-button" aria-pressed={isSaved} onClick={() => onSave(screening)}>
            {isSaved ? 'Remove saved screening' : 'Save'}
          </button>
          {showtime.ticketingUrl && <a className="cc-text-button" href={showtime.ticketingUrl} target="_blank"
            rel="noopener noreferrer"><Ticket size={15}/> Tickets ↗</a>}
        </div>
        <div className="cc-detail-travel">
          <CinemaDirections name={showtime.theaterName} city={showtime.theaterCity}/>
          {savedScreening && onReservationChange && <ReservationStatus screening={savedScreening} onChange={onReservationChange}/>}
          <CopyProgrammeLink href={detailsHref(movie.id, screening)} label="Copy screening link"/>
        </div>
      </section>}
      <div className="cc-detail-story">
        <div><FilmDescription key={movie.id + movie.overview} movie={movie}/></div>
        {(movie.directors.length > 0 || movie.cast.length > 0) && <dl className="cc-detail-credits">
          {movie.directors.length > 0 && <div><dt>Directed by</dt><dd>{movie.directors.join(', ')}</dd></div>}
          {movie.cast.length > 0 && <div><dt>Cast</dt><dd>{movie.cast.join(', ')}</dd></div>}
        </dl>}
      </div>
      {!alternatives && <div className="cc-detail-showtimes-toggle">
        <button aria-expanded={showtimesOpen} onClick={() => setShowtimesOpen(value => !value)}>
          {showtimesOpen ? 'Hide all showtimes' : 'All showtimes for this film'} <ChevronDown size={18} aria-hidden="true"/>
        </button>
      </div>}
      {showtimesOpen && <FilmShowtimes alternativeTo={alternatives ? showtime : undefined} movieId={movie.id}
        movieTitle={movie.title} cities={cities} initialCity={city} saved={saved} onSave={onSave} onPlan={onPlan}/>}
    </div>
  </dialog>;
}
