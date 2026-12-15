import React, { useEffect, useId, useState } from 'react';
import { ArrowRight, Bookmark, ChevronDown, Film as FilmIcon, Ticket, X } from 'lucide-react';
import { City, SavedFilm as Film, SavedShowtime, ReservationState } from '../types/Movie';
import { formatDuration, amsterdamDate, dateLabel, languageName, Screening, screeningTime } from '../lib/schedule';
import { normalizeLanguageCode } from '../lib/utils';
import FilmShowtimes from './FilmShowtimes';
import AddViewing from './AddViewing';
import MovieListAction from './MovieListAction';
import ScreeningReminder from './ScreeningReminder';
import ImdbLink from './ImdbLink';
import CinemaDirections from './CinemaDirections';
import CinemaScreeningInfo from './CinemaScreeningInfo';
import ReservationStatus from './ReservationStatus';
import useWatchlistAvailability, { groupWatchlist } from '../lib/useWatchlistAvailability';

type Props = {films: Film[]; onRemoveFilm: (id: string) => void; saved: SavedShowtime[]; cities: City[]; city: string | null; onRemove: (id: string) => void; onReservationChange: (id: string, status: ReservationState) => void; onSave: (screening: Screening) => void; onPlan: (screening: Screening) => void; onBrowse: () => void};
function FilmCard({film,entries,inWatchlist,...props}: Omit<Props,'films'|'onBrowse'> & {film:Film;entries:SavedShowtime[];inWatchlist:boolean}) {
  const [expanded,setExpanded] = useState(false);
  const [alternativeTo,setAlternativeTo] = useState<SavedShowtime>();
  const [posterFailed,setPosterFailed] = useState(false);
  const showtimesId = useId();
  const languages = Array.from(new Set((film.spokenLanguages || []).map(normalizeLanguageCode))).map(languageName);
  const subtitles = Array.from(new Set((film.availableSubtitles || []).map(normalizeLanguageCode))).map(languageName);
  const metadata = [film.duration ? formatDuration(film.duration) : null,languages.length ? languages.join(', ') : null].filter(Boolean);
  return <section className="cc-saved-film" aria-label={`Saved ${film.title}`}>
    <div className="cc-saved-film-heading">
      <div className="cc-watchlist-artwork">
        {film.posterPath && !posterFailed ? <img className="cc-watchlist-poster" src={film.posterPath} alt={`${film.title} poster`} loading="lazy" onError={() => setPosterFailed(true)}/> : <FilmIcon size={24} aria-hidden="true"/>}
      </div>
      <div className="cc-watchlist-film-info"><h3>{film.title}{film.year ? <small className="cc-watchlist-year">{film.year}</small> : null}</h3>{metadata.length > 0 && <p className="cc-watchlist-metadata">{metadata.join(' · ')}</p>}{subtitles.length > 0 && <p className="cc-watchlist-subtitles">Subtitles available: {subtitles.join(', ')}</p>}</div>
      <div className="cc-watchlist-film-actions">
        <ImdbLink title={film.title} year={film.year}/>
        <MovieListAction film={film}/>
      <ScreeningReminder id={film.id} title={film.title} spokenLanguages={film.spokenLanguages} subtitleLanguages={film.availableSubtitles}/>
        {inWatchlist && <button className="cc-watchlist-icon" aria-label={`Remove film ${film.title} from watchlist`} title="Remove film from watchlist" aria-pressed="true" onClick={() => props.onRemoveFilm(film.id)}><Bookmark size={17} fill="currentColor"/></button>}
        <AddViewing mode="icon" film={film} screening={entries.length === 1 ? entries[0] : undefined}/>
      </div>
    </div>
    {entries.length > 0 && <div className="cc-watchlist-screenings">{entries.map(s => <article className="cc-saved-row" key={s.showtimeId} aria-label={`Saved screening for ${s.movieTitle} at ${screeningTime(s.startDate)}`}>
      <div className="cc-saved-time"><strong>{screeningTime(s.startDate)} <span>–</span> {screeningTime(s.endDate)}</strong><small>{dateLabel(amsterdamDate(s.startDate))}</small></div>
      <div className="cc-saved-venue"><CinemaScreeningInfo id={s.theaterId} name={s.theaterName} city={s.theaterCity} start={s.startDate}/><CinemaDirections name={s.theaterName} city={s.theaterCity}/><ReservationStatus screening={s} onChange={props.onReservationChange}/>{Date.parse(s.startDate) <= Date.now() && <small className="cc-saved-marker">Past saved screening</small>}</div>
      <div className="cc-saved-screening-actions"><AddViewing mode="icon" film={film} screening={s}/>{s.ticketingUrl && <a target="_blank" rel="noopener noreferrer" href={s.ticketingUrl} title="Tickets (opens in a new tab)" aria-label={`Tickets for ${s.movieTitle}`}><Ticket size={15}/><span className="cc-saved-ticket-label">Tickets</span></a>}<button className="cc-watchlist-icon" aria-label={`Remove ${s.movieTitle} at ${screeningTime(s.startDate)}`} title="Remove saved screening" onClick={() => props.onRemove(s.showtimeId)}><X size={17}/></button></div>
      <button className="cc-text-button cc-saved-alternatives" aria-controls={showtimesId} onClick={() => {
        setAlternativeTo(s);
        setExpanded(true);
      }}>Alternative screenings</button>
    </article>)}</div>}
    <div className="cc-watchlist-showtimes-toggle"><button className="cc-watchlist-showtimes" aria-expanded={expanded} aria-controls={showtimesId}
      onClick={() => {setExpanded(v => !v);setAlternativeTo(undefined);}}>{expanded ? 'Hide showtimes' : 'Find showtimes'} <ChevronDown size={15}/></button></div>
    <div id={showtimesId} className="cc-watchlist-showtimes-panel" hidden={!expanded}>{expanded && <FilmShowtimes
      key={alternativeTo?.showtimeId ?? film.id}
      alternativeTo={alternativeTo ? {id:alternativeTo.showtimeId,startDate:alternativeTo.startDate} : undefined} movieId={film.id} movieTitle={film.title} cities={props.cities} initialCity={props.city} saved={props.saved} onSave={props.onSave} onPlan={props.onPlan}/>}</div>
  </section>;
}
export default function SavedFilms(props: Props) {
  const [tab,setTab] = useState<'movies' | 'showtimes'>('movies');
  const availability = useWatchlistAvailability(props.films, props.city);
  const tabsId = useId();
  const [showExpired,setShowExpired] = useState(false);
  const expiredId = useId();
  const grouped: Record<string,SavedShowtime[]> = {};
  const expired: Record<string,SavedShowtime[]> = {};
  const now = Date.now();
  const [, refresh] = useState(0);
  let upcomingCount = 0;
  let nextStart = Infinity;
  for (const screening of props.saved) {
    const start = Date.parse(screening.startDate);
    const upcoming = start > now;
    const group = upcoming ? grouped : expired;
    (group[screening.movieId] ||= []).push(screening);
    if (upcoming) {
      upcomingCount++;
      nextStart = Math.min(nextStart, start);
    }
  }
  // A watchlist can remain open past the next screening, including in a suspended PWA.
  useEffect(() => {
    if (!Number.isFinite(nextStart)) return;
    const update = () => refresh(value => value + 1);
    const timer = window.setTimeout(update, Math.min(nextStart - Date.now(), 2_147_483_647));
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [nextStart, now]);
  const filmsById=new Map(props.films.map(f => [f.id,f]));
  function onTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const next=event.key === 'Home' ? 'movies' : event.key === 'End' ? 'showtimes' : tab === 'movies' ? 'showtimes' : 'movies';
    setTab(next);
    document.getElementById(`${tabsId}-${next}-tab`)?.focus();
  }
  return <section className="cc-subpage cc-watchlist" aria-labelledby={`${tabsId}-heading`}>
    <header className="cc-page-header"><h2 id={`${tabsId}-heading`}>Watchlist</h2></header>
    <div className="cc-watchlist-tabs" role="tablist" aria-label="Watchlist lists">
      {(['movies','showtimes'] as const).map(value => <button key={value} id={`${tabsId}-${value}-tab`} role="tab" aria-selected={tab === value} aria-controls={`${tabsId}-${value}-panel`} tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)} onKeyDown={onTabKeyDown}>{value === 'movies' ? 'Movies' : 'Saved showtimes'} <span className="cc-count">{value === 'movies' ? props.films.length : upcomingCount}</span></button>)}
    </div>
    <div id={`${tabsId}-movies-panel`} role="tabpanel" aria-labelledby={`${tabsId}-movies-tab`} hidden={tab !== 'movies'} tabIndex={0}>
      {!props.films.length ? <div className="cc-empty"><Bookmark size={30}/><h3>A little room for a good film.</h3><p>Save a film from the programme without choosing a screening.</p><button className="cc-primary" onClick={props.onBrowse}>Browse the programme <ArrowRight size={16}/></button></div> : <>
        <p className="cc-watchlist-hint">Screening availability · {props.city ?? 'All cities'}</p>
        {availability.error && <p role="alert">Availability could not be checked. <button className="cc-text-button" onClick={availability.tryAgain}>Retry</button></p>}
        {!availability.data && !availability.error && <p role="status">Checking published screenings…</p>}
        {(availability.data ? groupWatchlist(props.films, availability.data) : [{label:'', films:props.films}]).flatMap(group => [
          group.label && <h3 className="cc-availability-heading" key={`heading-${group.label}`}>{group.label} <span className="cc-count">{group.films.length}</span></h3>,
          ...group.films.map(film => <FilmCard key={film.id} {...props} film={film} entries={[]} inWatchlist/>),
        ])}
      </>}
    </div>
    <div id={`${tabsId}-showtimes-panel`} role="tabpanel" aria-labelledby={`${tabsId}-showtimes-tab`} hidden={tab !== 'showtimes'} tabIndex={0}>
      {!props.saved.length ? <div className="cc-empty"><Ticket size={30}/><h3>No saved showtimes yet.</h3><p>Save a screening from the programme to keep its time and cinema here.</p><button className="cc-primary" onClick={props.onBrowse}>Browse the programme <ArrowRight size={16}/></button></div> : Object.entries(grouped).map(([id,entries]) => <FilmCard key={id} {...props} film={filmsById.get(id) || {id,title:entries[0].movieTitle,posterPath:entries[0].posterPath}} entries={entries} inWatchlist={false}/>)}
      {props.saved.length > 0 && !upcomingCount && <p className="cc-watchlist-hint">No upcoming saved showtimes.</p>}
      {props.saved.length > upcomingCount && <section className="cc-expired-showtimes" aria-label="Expired showtimes">
        <div className="cc-expired-showtimes-heading">
          <h3>Expired showtimes</h3>
          <button className="cc-watchlist-showtimes" aria-expanded={showExpired} aria-controls={expiredId} onClick={() => setShowExpired(value => !value)}>{showExpired ? 'Hide expired showtimes' : 'Show expired showtimes'} <ChevronDown size={15}/></button>
        </div>
        <div id={expiredId} hidden={!showExpired}>{showExpired && Object.entries(expired).map(([id,entries]) => <FilmCard key={id} {...props} film={filmsById.get(id) || {id,title:entries[0].movieTitle,posterPath:entries[0].posterPath}} entries={entries} inWatchlist={false}/>)}</div>
      </section>}
    </div>
  </section>;
}
