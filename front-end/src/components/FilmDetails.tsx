import { viewingLanguages } from '../lib/viewingDiary';
import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, X } from 'lucide-react';
import { City, Movie, ReservationState, SavedShowtime } from '../types/Movie';
import { amsterdamDate, dateLabel, publishedScreeningLabel, screeningTime, Screening } from '../lib/schedule';
import FilmHero from './FilmHero';
import FilmDescription from './FilmDescription';
import FilmShowtimes from './FilmShowtimes';
import FilmActions from './FilmActions';
import { PlanDirection } from '../lib/eveningPlanner';
import { recordFilmView } from '../lib/recentFilms';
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
  const dialog = useRef<HTMLDialogElement>(null);
  const savedScreening = saved.find(s => s.showtimeId === showtime?.id);
  const isSaved = Boolean(savedScreening);
  useEffect(() => { const el = dialog.current; el?.showModal(); return () => el?.close(); }, []);
  const label = releaseLabel || (showtime && [dateLabel(amsterdamDate(showtime.startDate)), showtime.specials].filter(Boolean).join(' · '));
  return <dialog ref={dialog} className="cc-dialog cc-film-dialog" onCancel={event => { if (event.target === event.currentTarget) onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }} aria-labelledby="cc-detail-title">
    <button className="cc-dialog-close" aria-label="Close film details" title="Close film details" onClick={onClose}>
      <X size={21}/>
    </button>
    <div className="cc-detail-scroll">
      <FilmHero key={movie.poster_path} movie={movie} label={label}>
        {screening && showtime && <section className="cc-detail-screening" aria-label="Selected screening">
          <div className="cc-detail-screening-line">
            <strong>{screeningTime(showtime.startDate)} – {screeningTime(showtime.endDate)}</strong>
            <span><CinemaScreeningInfo id={showtime.theaterId} name={showtime.theaterName}
              city={showtime.theaterCity} start={showtime.startDate}/></span>
          </div>
          <p>{[showtime.languageVersion, showtime.subtitles
            ? 'Subtitles: ' + viewingLanguages(showtime.subtitles).join(', ') : 'Subtitles not listed'].filter(Boolean).join(' · ')}</p>
          {savedScreening && onReservationChange && <ReservationStatus screening={savedScreening} onChange={onReservationChange}/>}
        </section>}
      </FilmHero>
      <FilmActions movie={movie} screening={screening} filmSaved={filmSaved} isSaved={isSaved}
        onToggleFilm={onToggleFilm} onSave={onSave} onPlan={onPlan} onClose={onClose}/>
      <div className="cc-detail-story">
        <div><FilmDescription key={movie.id + movie.overview} movie={movie}/></div>
        {(movie.directors.length > 0 || movie.cast.length > 0) && <dl className="cc-detail-credits">
          {movie.directors.length > 0 && <div><dt>Directed by</dt><dd>{movie.directors.join(', ')}</dd></div>}
          {movie.cast.length > 0 && <div><dt>Cast</dt><dd>{movie.cast.join(', ')}</dd></div>}
        </dl>}
      </div>
      <div className="cc-detail-showtimes-toggle">
        {publishedCount !== undefined && <p className="cc-detail-count">
          <CalendarDays size={16} aria-hidden="true"/>{publishedScreeningLabel(publishedCount)}
        </p>}
        {!alternatives && <button aria-expanded={showtimesOpen} onClick={() => setShowtimesOpen(value => !value)}>
          {showtimesOpen ? 'Hide all showtimes' : 'All showtimes for this film'} <ChevronDown size={18} aria-hidden="true"/>
        </button>}
      </div>
      {showtimesOpen && <FilmShowtimes alternativeTo={alternatives ? showtime : undefined} movieId={movie.id}
        movieTitle={movie.title} cities={cities} initialCity={city} saved={saved} onSave={onSave} onPlan={onPlan}/>}
    </div>
  </dialog>;
}
