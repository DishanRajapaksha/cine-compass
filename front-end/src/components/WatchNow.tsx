import React, { useEffect, useState } from 'react';
import { Movie, MovieFilters } from '../types/Movie';
import { CinemaPreferences } from '../lib/cinemaPreferences';
import { amsterdamDate, dateLabel, filterScreenings, screeningTime, Screening, shiftDate } from '../lib/schedule';
import { movieService } from '../services/movieService';
import { watchNowShortlist } from '../lib/watchNow';

type Props = {
  filters: MovieFilters;
  query: string;
  cinemas: CinemaPreferences;
  watchlist: Set<string>;
  showMovie: (movie: Movie) => boolean;
  onDetails: (screening: Screening) => void;
  onClose: () => void;
};

export default function WatchNow({ filters, query, cinemas, watchlist, showMovie, onDetails, onClose }: Props) {
  const [movies,setMovies] = useState<Movie[]>();
  const [error,setError] = useState(false);
  const [revision,setRevision] = useState(0);
  const [now,setNow] = useState(Date.now);
  const [fallbackJourney,setFallbackJourney] = useState(30);
  const [withinHours,setWithinHours] = useState(6);
  const [limit,setLimit] = useState(6);
  const selectedCity = filters.selectedCity;
  const today = amsterdamDate(new Date(now).toISOString());
  const tomorrow = shiftDate(today, 1);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    setMovies(undefined);
    setError(false);
    movieService.getPopularMovies({
      selectedCity,selectedTheaters:[],selectedSpokenLanguages:[],selectedSubtitleLanguages:[],selectedSpecials:[],
      startDate:today,endDate:tomorrow,startTime:null,endTime:null,
    }, true).then(result => {if (active) setMovies(result.results);})
      .catch(() => {if (active) setError(true);});
    return () => {active = false;};
  }, [selectedCity, today, tomorrow, revision]);

  const matching = filterScreenings((movies ?? []).filter(showMovie), {
    ...filters, startDate:today,endDate:tomorrow,startTime:null,endTime:null,
  }, query);
  const shortlist = watchNowShortlist(matching,{now,fallbackJourney,withinHours,cinemas,watchlist});

  return <section className="cc-watch-now" aria-label="What can I watch right now?">
    <header><h3>What can I watch right now?</h3><button className="cc-text-button" onClick={onClose}>Close</button></header>
    <div className="cc-watch-now-controls">
      <label>Within <select value={withinHours} onChange={event => setWithinHours(Number(event.currentTarget.value))}>
        {[2,4,6,12].map(hours => <option key={hours} value={hours}>{hours} hours</option>)}
      </select></label>
      <label>Default journey <input type="number" min="0" max="600" value={fallbackJourney}
        onChange={event => setFallbackJourney(Math.min(600, Math.max(0, Number(event.currentTarget.value))))}/> min</label>
    </div>
    <p className="cc-watchlist-hint">Uses your city, cinema, list, language and finish time filters. Cinemas without a saved journey use the default journey and a 10-minute arrival buffer.</p>
    {error ? <p role="alert">The live programme could not be loaded. <button className="cc-text-button" onClick={() => setRevision(value => value + 1)}>Retry</button></p>
      : !movies ? <p role="status">Checking screenings you can still make…</p> : !shortlist.length
        ? <p>No matching screenings leave enough time to get to the cinema.</p>
        : <ol>{shortlist.slice(0,limit).map(({screening,departure,preferred,watchlisted,estimatedJourney}) =>
          <li key={screening.showtime.id}>
            <button className="cc-text-button" onClick={() => onDetails(screening)}>{screening.movie.title}</button>
            <div>{screening.showtime.theaterName} · {dateLabel(amsterdamDate(screening.showtime.startDate))} {screeningTime(screening.showtime.startDate)}</div>
            <small>Leave by {screeningTime(departure)}{estimatedJourney && ' · estimated journey'}
              {preferred && ' · Preferred cinema'}{watchlisted && ' · On watchlist'}
            </small>
          </li>
        )}</ol>}
    {limit < shortlist.length && <button className="cc-text-button" onClick={() => setLimit(value => value + 6)}>Show more screenings</button>}
  </section>;
}
