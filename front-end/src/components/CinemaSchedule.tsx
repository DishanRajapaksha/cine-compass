import { useAccount } from './AccountProvider';
import useScreeningReminders from '../lib/useScreeningReminders';
import useNotificationCount from '../lib/useNotificationCount';
import { ScreeningRemindersContext } from './ScreeningReminder';
import NotificationsPage from './NotificationsPage';
import { createWatchedMovieMatcher } from '../lib/watchedMovies';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, SlidersHorizontal, Sparkle, X } from 'lucide-react';
import { City, Movie, MovieFilters, ReservationState, SavedFilm, SavedShowtime, Theater } from '../types/Movie';
import { movieService } from '../services/movieService';
import { getCurrentDateInAmsterdam, getCurrentTimeInAmsterdam, normalizeLanguageCode, normalizeLanguageCodes } from '../lib/utils';
import { amsterdamDate, dateLabel, defaultLanguageFilters, filterScreenings, publishedScreeningCounts, readStorage, Screening, shiftDate, writeStorage } from '../lib/schedule';
import ScheduleFilters from './ScheduleFilters';
import SavedFilms from './SavedFilms';
import { hiddenListId, savedFilm, watchedListId, watchlistId } from '../lib/movieLists';
import useMovieLists from '../lib/useMovieLists';
import useUndo from '../lib/useUndo';
import MovieLists from './MovieLists';
import { MovieListsContext } from './MovieListAction';
import ScreeningRow from './ScreeningRow';
import MovieGroupSummary from './MovieGroupSummary';
import ComingSoon from './ComingSoon';
import NowShowing from './NowShowing';
import HeaderNavigation, { Page } from './HeaderNavigation';
import FilmSearch from './FilmSearch';
import FilmDetails from './FilmDetails';
import './CinemaSchedule.css';
import './Subpages.css';
import CinemaAnimation from './CinemaAnimation';
import SettingsModal from './SettingsModal';
import PlannerSettings from './PlannerSettings';
import ProgrammePresets from './ProgrammePresets';
import ActiveProgrammeFilters from './ActiveProgrammeFilters';
import CopyProgrammeLink from './CopyProgrammeLink';
import ViewingDiary from './ViewingDiary';
import { cinemaPreferencesKey, setPreference, viewingDiaryKey } from '../lib/accountStorage';
import CinemaProfile from './CinemaProfile';
import WatchNow from './WatchNow';
import { CinemaProfileContext } from './CinemaProfileContext';
import { defaultCinemaPreference, validCinemaPreferences, CinemaPreference } from '../lib/cinemaPreferences';
import { compareViewings, isViewingDiary, sameViewing, Viewing } from '../lib/viewingDiary';
import useProgrammeNavigation from '../lib/useProgrammeNavigation';
import { programmeHref } from '../lib/programmeLinks';
import { isRelativeDate, programmeDates, relativeDates, validFilters } from '../lib/programmeFilters';
import DoubleBills from './DoubleBills';
import { findDoubleBills, PlanDirection, PlannerPreferences, plannerPreferences, screeningGap } from '../lib/eveningPlanner';

type View = 'posters' | 'compact';
type Grouping = 'time' | 'movie';
const defaults = (): MovieFilters => ({ selectedCity:'Amsterdam', selectedTheaters:[], ...defaultLanguageFilters, selectedSpecials:[], startDate:getCurrentDateInAmsterdam(), endDate:getCurrentDateInAmsterdam(), startTime:getCurrentTimeInAmsterdam(), endTime:'23:59' });
const refreshTimeWindow = (f: MovieFilters): MovieFilters => {
  const today = getCurrentDateInAmsterdam();
  const stale = !f.startDate || f.startDate < today;
  const currentTime = getCurrentTimeInAmsterdam();
  const startTime = stale ? currentTime : f.startDate === today && f.startTime && f.startTime < currentTime
    ? currentTime : f.startTime;
  return {...f, startDate: stale ? today : f.startDate, endDate: !f.endDate || f.endDate < today ? today : f.endDate, startTime, endTime: !f.endTime || (startTime && f.endTime < startTime) ? '23:59' : f.endTime};
};
const loadFilters = () => {
  const f = readStorage('cinecompass_schedule_filters', defaults(), validFilters);
  return refreshTimeWindow({...f, ...(f.languageMatchMode ? {} : defaultLanguageFilters)});
};
const validSaved = (value: unknown): value is SavedShowtime[] => Array.isArray(value) && value.every(s => s && typeof s.showtimeId === 'string' && typeof s.movieId === 'string' && typeof s.startDate === 'string' && typeof s.endDate === 'string' && typeof s.movieTitle === 'string');

export default function CinemaSchedule() {
  const account = useAccount();
  const reminders = useScreeningReminders(Boolean(account?.user));
  const notifications = useNotificationCount(reminders.enabled);
  const {link, visited, navigate} = useProgrammeNavigation();
  const page = link.page;
  const [lastListId, setLastListId] = useState(link.listId ?? watchlistId);
  useEffect(() => { if (link.listId) setLastListId(link.listId); }, [link.listId]);
  const setPage = (next: Page) => navigate({page:next, listId:next === 'lists' ? lastListId : undefined});
  const [filters,setFilters] = useState<MovieFilters>(() => link.filters ?? loadFilters());
  useEffect(() => {
    // Installed PWAs can resume the existing page without mounting again.
    const resume = () => setFilters(refreshTimeWindow);
    const onVisibilityChange = () => { if (document.visibilityState === 'visible') resume(); };
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) resume(); };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);
  const [query,setQuery] = useState(link.query ?? '');
  useEffect(() => {
    if (link.filters) setFilters(link.filters);
    if (link.query !== undefined || link.filters) setQuery(link.query ?? '');
  }, [link.filters, link.query]);
  const [linkedFilm,setLinkedFilm] = useState<{movie: Movie; screening?: Screening} | null>(null);
  const [linkedError,setLinkedError] = useState('');
  const [linkedMissing,setLinkedMissing] = useState(false);
  useEffect(() => {
    setLinkedFilm(null);
    setLinkedError('');
    setLinkedMissing(false);
    if (!link.filmId) return;
    const request = new AbortController();
    const filmId = link.filmId;
    async function loadLinkedFilm() {
      try {
        const movie = await movieService.getFilm(filmId, request.signal);
        if (request.signal.aborted) return;
        let screening: Screening | undefined;
        if (link.screeningId) {
          const scope: MovieFilters = {
            ...defaults(), selectedCity:link.screeningCity ?? null,
            selectedSpokenLanguages:[], selectedSubtitleLanguages:[],
            startDate:link.screeningDate ?? null, endDate:link.screeningDate ?? null, startTime:null, endTime:null,
          };
          const programme = await movieService.getMovieShowtimes(filmId, scope);
          if (request.signal.aborted) return;
          const showtime = programme?.showtimes.find(item => item.id === link.screeningId);
          if (showtime) screening = {movie, showtime};
          else setLinkedMissing(true);
        }
        setLinkedFilm({movie, screening});
      } catch {
        if (!request.signal.aborted) setLinkedError('This link could not be opened.');
      }
    }
    void loadLinkedFilm();
    return () => request.abort();
  }, [link.filmId, link.screeningId, link.screeningDate, link.screeningCity]);
  const [cities,setCities] = useState<City[]>([]);
  const [movies,setMovies] = useState<Movie[]>([]);
  const [loading,setLoading] = useState(true);
  const [citiesLoading,setCitiesLoading] = useState(true);
  const [error,setError] = useState('');
  const [cityError,setCityError] = useState('');
  const [retry,setRetry] = useState(0);
  const [view,setView] = useState<View>(() => readStorage('cinecompass_schedule_view','posters' as View,(v): v is View => ['posters','compact'].includes(v as string)));
  const [grouping,setGrouping] = useState<Grouping>(() => readStorage('cinecompass_schedule_grouping','time' as Grouping,(v): v is Grouping => v === 'time' || v === 'movie'));
  const undo = useUndo();
  const movieLists = useMovieLists(undo.offer);
  const { lists, changeFilms, removeFilm } = movieLists;
  const films = lists.find(list => list.id === watchlistId)!.films;
  const watched = lists.find(list => list.id === watchedListId)!.films;
  const hidden = lists.find(list => list.id === hiddenListId)!.films;
  const [saved,setSaved] = useState(() => readStorage('cineville_saved_showtimes',[] as SavedShowtime[],validSaved));
  const [viewings,setViewings] = useState(() => readStorage(viewingDiaryKey, [], isViewingDiary).sort(compareViewings));
  const [cinemaProfile,setCinemaProfile] = useState<Theater | null>(null);
  const [cinemaPreferences,setCinemaPreferences] = useState(() => readStorage(cinemaPreferencesKey, {}, validCinemaPreferences));
  const [cinemaError,setCinemaError] = useState('');
  const openCinemaProfile = (cinema: Theater) => {
    setCinemaError('');
    setCinemaProfile(cities.flatMap(city => city.theaters).find(theater => theater.id === cinema.id) ?? cinema);
  };
  const saveCinemaPreferences = (cinema: Theater, preference: CinemaPreference) => {
    try {
      const next = {...readStorage(cinemaPreferencesKey, {}, validCinemaPreferences), [cinema.id]:preference};
      setPreference(cinemaPreferencesKey, JSON.stringify(next));
      setCinemaPreferences(next);
      setCinemaError('');
      return true;
    } catch {
      setCinemaError('Your browser could not save the cinema preferences.');
      return false;
    }
  };
  const [diaryError,setDiaryError] = useState('');
  const saveViewing = (viewing: Viewing) => {
    const current = readStorage(viewingDiaryKey, [], isViewingDiary);
    const id = current.find(record => sameViewing(record, viewing))?.id || viewing.id || window.crypto.randomUUID();
    const next = [{...viewing,id}, ...current.filter(record => record.id !== id)].sort(compareViewings);
    try {
      setPreference(viewingDiaryKey, JSON.stringify(next));
      setViewings(next);
      setDiaryError('');
      return true;
    } catch {
      setDiaryError('Your browser could not save the viewing.');
      return false;
    }
  };
  const updateLists = movieLists.update;
  useEffect(() => {
    if (!movies.length) return;
    const byId = new Map(movies.map(movie => [movie.id, movie]));
    updateLists(current => current.map(list => list.id === watchlistId ? {...list, films: list.films.map(film => {
      const movie = byId.get(film.id);
      if (!movie) return film;
      const metadata = {duration: movie.duration || film.duration,
        spokenLanguages: movie.spokenLanguages.length ? movie.spokenLanguages : film.spokenLanguages,
        availableSubtitles: movie.availableSubtitles.length ? movie.availableSubtitles : film.availableSubtitles};
      return {...film, ...metadata, title: movie.title, year: movie.releaseYear || film.year, posterPath: movie.poster_path || film.posterPath};
    })} : list));
  }, [movies, updateLists]);
  const [settingsOpen,setSettingsOpen] = useState(false);
  const isWatchedMovie = useMemo(() => createWatchedMovieMatcher(watched),[watched]);
  const isHiddenMovie = useMemo(() => createWatchedMovieMatcher(hidden),[hidden]);
  const isExcludedMovie = (movie: Movie | SavedFilm) => isHiddenMovie(movie) || isWatchedMovie(movie);
  const excludedIds = new Set([...watched,...hidden].map(movie => movie.id));
  for (const movie of [...movies,...films]) if (isExcludedMovie(movie)) excludedIds.add(movie.id);
  const visibleSaved = saved.filter(s => !excludedIds.has(s.movieId) && !isHiddenMovie({id:s.movieId,title:s.movieTitle}));
  const visibleFilms = films.filter(f => !excludedIds.has(f.id));
  const watchlistMovieIds = new Set(visibleFilms.map(f => f.id));
  const programmeLists = lists.filter(list => list.id !== hiddenListId && list.id !== watchedListId);
  const requestedLists = filters.movieListIds ?? (filters.watchlistOnly ? [watchlistId] : []);
  const selectedLists = programmeLists.filter(list => requestedLists.includes(list.id));
  const listMatches = selectedLists.length ? createWatchedMovieMatcher(selectedLists.flatMap(list => list.films)) : null;
  const markWatched = (film: SavedFilm) => {
    if (changeFilms(watchedListId, current => [...current.filter(entry => entry.id !== film.id), film], 'Film marked watched.')) {
      setSelected(s => s?.movie.id === film.id ? null : s);
      setDetails(s => s?.movie.id === film.id ? null : s);
    }
  };
  const toggleListFilm = (id: string, film: SavedFilm) => {
    if (movieLists.toggleFilm(id, film) && id === hiddenListId && !isHiddenMovie(film)) {
      const matches = createWatchedMovieMatcher([film]);
      setSelected(screening => screening && matches(screening.movie) ? null : screening);
      setDetails(screening => screening && matches(screening.movie) ? null : screening);
    }
  };
  const selectedListId = link.listId ?? lastListId;
  const setSelectedListId = (id: string) => navigate({page:'lists', listId:id});
  const [filtersOpen,setFiltersOpen] = useState(false);
  const [selected,setSelected] = useState<Screening|null>(null);
  const [direction,setDirection] = useState<PlanDirection>('after');
  const [doubleBills,setDoubleBills] = useState(false);
  const [watchNow,setWatchNow] = useState(false);
  const [details,setDetails] = useState<Screening|null>(null);
  const [alternatives,setAlternatives] = useState(false);
  const openDetails = (screening: Screening, showAlternatives = false) => {
    setAlternatives(showAlternatives);
    setDetails(screening);
  };
  const [plannerPrefs,setPlannerPrefs] = useState(() => {
    const valid = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object');
    const prefs = readStorage('cinecompass_planner_prefs', readStorage('cineville_timeline_prefs', {} as Record<string, unknown>, valid), valid);
    return plannerPreferences(prefs);
  });
  const {buffer,hideUnavailable,hideSameMovie} = plannerPrefs;
  const updatePlanner = (patch: Partial<PlannerPreferences>) => setPlannerPrefs(current => ({...current, ...patch}));
  useEffect(() => writeStorage('cinecompass_planner_prefs',{
    ...plannerPrefs, bufferMinutes:buffer, availabilityMode:hideUnavailable ? 'hide' : 'highlight',
  }), [plannerPrefs, buffer, hideUnavailable]);
  useEffect(() => { let active=true; setCitiesLoading(true); setCityError(''); movieService.getTheaters().then(data => { if(active) setCities(data); }).catch(() => { if(active) setCityError('Cinemas could not be loaded. Please retry.'); }).finally(() => { if(active) setCitiesLoading(false); }); return () => { active=false; }; }, [retry]);
  const sourceFilters = useMemo(() => ({ ...defaults(), selectedCity:filters.selectedCity, startDate:filters.startDate, endDate:filters.endDate, selectedSubtitleLanguages:[], selectedSpokenLanguages:[], startTime:null, endTime:null }), [filters.selectedCity,filters.startDate,filters.endDate]);
  const invalidRange = Boolean((filters.startDate && filters.endDate && filters.startDate > filters.endDate) || (filters.startTime && filters.endTime && filters.startTime > filters.endTime));
  useEffect(() => {
    let active=true; setLoading(true); setError('');
    movieService.getPopularMovies(sourceFilters, true).then(data => { if(active) {
      setMovies(data.results);
      setSelected(prev => { const movie = data.results.find(m => m.id===prev?.movie.id); const showtime = movie?.showtimes.find(st => st.id===prev?.showtime.id); return movie && showtime ? {movie,showtime} : null; });
    } }).catch(() => { if(active) setError('The programme could not be loaded. Please try again.'); }).finally(() => { if(active) setLoading(false); });
    return () => { active=false; };
  }, [sourceFilters,retry]);
  useEffect(() => writeStorage('cinecompass_schedule_filters',filters), [filters]);
  useEffect(() => writeStorage('cinecompass_schedule_view',view), [view]);
  useEffect(() => writeStorage('cinecompass_schedule_grouping',grouping), [grouping]);
  useEffect(() => writeStorage('cineville_saved_showtimes',saved), [saved]);
  const languages = useMemo(() => Array.from(new Set([...movies.flatMap(m => m.spokenLanguages.map(normalizeLanguageCode)),...filters.selectedSpokenLanguages])).sort(), [movies,filters.selectedSpokenLanguages]);
  const subtitleLanguages = useMemo(() => normalizeLanguageCodes(movies.flatMap(movie => movie.availableSubtitles)), [movies]);
  const specials = useMemo(() => Array.from(new Set([...movies.flatMap(m => m.showtimes.flatMap(s => s.specials ? s.specials.split(',').map(v => v.trim()).filter(Boolean) : [])),...filters.selectedSpecials])).sort(), [movies,filters.selectedSpecials]);
  const screenings = useMemo(() => invalidRange ? [] : filterScreenings(movies,filters,query), [movies,filters,query,invalidRange]);
  const candidates = screenings.filter(s => !excludedIds.has(s.movie.id) && (!listMatches || listMatches(s.movie)));
  const blocked = (screening: Screening) => {
    if (!selected || screening.showtime.id === selected.showtime.id) return false;
    const [first, second] = direction === 'after' ? [selected, screening] : [screening, selected];
    return screeningGap(first, second, plannerPrefs) === null;
  };
  const visible = candidates.filter(s => !(hideUnavailable && blocked(s)) &&
    !(hideSameMovie && selected && s.movie.id === selected.movie.id && s.showtime.id !== selected.showtime.id));
  const pairs = doubleBills && !loading && !error ? findDoubleBills(candidates, plannerPrefs, watchlistMovieIds) : [];
  const publishedCounts = useMemo(() => publishedScreeningCounts(movies, sourceFilters), [movies, sourceFilters]);
  const groups = new Map<string,Screening[]>();
  for (const screening of visible) {
    const key = grouping === 'movie' ? screening.movie.id : amsterdamDate(screening.showtime.startDate);
    const items = groups.get(key);
    if (items) items.push(screening); else groups.set(key,[screening]);
  }
  const reset = () => { setFilters(defaults()); setQuery(''); setSelected(null); setDoubleBills(false); setWatchNow(false); };
  const chooseDate = (date: string) => setFilters(f => ({...f,startDate:date,endDate:date,startTime:date === getCurrentDateInAmsterdam() ? getCurrentTimeInAmsterdam() : '00:00',endTime:'23:59'}));
  const toggleFilm = (movie: Movie) => movieLists.toggleFilm(watchlistId, savedFilm(movie));
  const updateReservation = (id: string, reservationState: ReservationState) => {
    setSaved(current => current.map(screening => screening.showtimeId === id ? {...screening, reservationState} : screening));
  };
  const removeSaved = (id: string) => {
    const removed = saved.find(item => item.showtimeId === id);
    if (!removed) return;
    setSaved(current => current.filter(item => item.showtimeId !== id));
    undo.offer('Saved screening removed.', () => setSaved(current => current.some(item => item.showtimeId === id)
      ? current : [...current, removed].sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate))));
  };
  const toggleSave = ({movie,showtime}: Screening) => {
    if (saved.some(item => item.showtimeId === showtime.id)) {
      removeSaved(showtime.id);
      return;
    }
    changeFilms(watchlistId, prev => prev.some(f => f.id === movie.id) ? prev : [...prev,savedFilm(movie)]);
    setSaved(prev => prev.some(s => s.showtimeId === showtime.id) ? prev : [...prev,{
      movieId:movie.id,movieTitle:movie.title,posterPath:movie.poster_path,showtimeId:showtime.id,
      startDate:showtime.startDate,endDate:showtime.endDate,theaterId:showtime.theaterId,
      runtime:movie.duration || undefined, audio:showtime.languageVersion || movie.spokenLanguages.join(', '),
      subtitles:showtime.subtitles, directors:movie.directors,
      theaterName:showtime.theaterName,theaterCity:showtime.theaterCity,ticketingUrl:showtime.ticketingUrl,
    }].sort((a,b) => Date.parse(a.startDate)-Date.parse(b.startDate)));
  };
  const startPlanning = (screening: Screening, planDirection: PlanDirection = 'after') => {
    setDirection(planDirection);
    setDoubleBills(false);
    setWatchNow(false);
    setPlannerPrefs(p => ({...p,hideUnavailable:true,hideSameMovie:true}));
    setSelected(screening);
  };
  const planScreening = (screening: Screening, planDirection: PlanDirection = 'after') => {
    setDetails(null); setPage('schedule'); startPlanning(screening, planDirection);
    const date = amsterdamDate(screening.showtime.startDate);
    setFilters(f => {
      const otherCity = f.selectedCity && f.selectedCity !== screening.showtime.theaterCity;
      return {...f, startDate:date, endDate:date, startTime:null, endTime:'23:59',
        selectedCity: otherCity ? screening.showtime.theaterCity : f.selectedCity,
        selectedTheaters: otherCity ? [] : f.selectedTheaters};
    });
  };
  const catalogueProps = {films:visibleFilms,isWatched:isWatchedMovie,isHidden:isHiddenMovie,cities,city:filters.selectedCity,saved:visibleSaved,
    onToggleFilm:toggleFilm,onMarkWatched:(movie:Movie) => markWatched(savedFilm(movie)),
    onSave:toggleSave,onPlan:planScreening};
  const reminderOptions = {reminders, cities, languages, subtitleLanguages, cityError, retryCities: () => setRetry(value => value + 1)};
  return <CinemaProfileContext.Provider value={{open:openCinemaProfile, preferences:cinemaPreferences}}><ScreeningRemindersContext.Provider value={reminderOptions}><MovieListsContext.Provider value={{lists, toggleFilm:toggleListFilm}}><div className="cc-app">
    <header className="cc-header"><a className="cc-brand" href="#schedule" onClick={event => {event.preventDefault();setPage('schedule');}}><Sparkle size={27} fill="currentColor" strokeWidth={1}/><span>Cine Compass<span className="cc-brand-dot">.</span></span></a><CinemaAnimation/><HeaderNavigation page={page} unreadNotifications={notifications.unread} onPage={setPage} onSettings={() => setSettingsOpen(true)}/></header>
    <main className="cc-main">
    {linkedError && <p className="cc-error" role="alert">{linkedError}</p>}
    {link.filmId && !linkedFilm && !linkedError && <p role="status">Opening film…</p>}
    {reminders.error && <p className="cc-error" role="alert">{reminders.error}</p>}
    {link.listId && !lists.some(list => list.id === link.listId) && <p className="cc-error" role="status">This list is unavailable in your current account.</p>}
    {movieLists.error && <p className="cc-error" role="alert">{movieLists.error}</p>}
    {page === 'watchlist' && <SavedFilms films={visibleFilms} onRemoveFilm={id => removeFilm(watchlistId, id)} saved={visibleSaved} onMarkWatched={markWatched} cities={cities} city={filters.selectedCity} onRemove={removeSaved} onReservationChange={updateReservation} onSave={toggleSave} onPlan={planScreening} onBrowse={() => setPage('schedule')}/>}
    {page === 'notifications' && <NotificationsPage enabled={reminders.enabled} unread={notifications.unread} refreshCount={notifications.refresh}/>}
    {page === 'lists' && <MovieLists store={movieLists} visibleWatchlist={visibleFilms} isWatched={isWatchedMovie} isHidden={isHiddenMovie} selectedId={selectedListId} onSelect={setSelectedListId} onBrowse={() => setPage('search')} onWatchlist={() => setPage('watchlist')}/>}
    {visited.has('search') && <div hidden={page !== 'search'}><FilmSearch {...catalogueProps}/></div>}
    {visited.has('now-showing') && <div hidden={page !== 'now-showing'}><NowShowing {...catalogueProps}/></div>}
    {visited.has('upcoming') && <div hidden={page !== 'upcoming'}><ComingSoon {...catalogueProps}/></div>}
    {page === 'diary' && <>
      {diaryError && <p className="cc-error" role="alert">{diaryError}</p>}
      <ViewingDiary viewings={viewings} cities={cities} saved={saved} onSave={saveViewing}/>
    </>}
    {page === 'schedule' && <>
      <button className="cc-mobile-filters" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(v => !v)}><SlidersHorizontal size={17}/> {filtersOpen ? 'Hide filters' : 'Filters & search'}</button>
      <div className="cc-layout"><div className={filtersOpen ? 'cc-filter-rail is-open' : 'cc-filter-rail'}><ScheduleFilters showCinemaLists movieLists={programmeLists} filters={filters.movieListIds ? {...filters, movieListIds:selectedLists.map(list => list.id)} : filters} cities={cities} query={query} languages={languages} specials={specials} loading={citiesLoading} onQuery={setQuery} onChange={setFilters} onReset={reset}/>
        <ProgrammePresets filters={filters} query={query} onApply={(next, search) => {
          setFilters(next); setQuery(search); setSelected(null);
        }}/>{cityError && <p className="cc-error">{cityError} <button onClick={() => setRetry(v => v+1)}>Retry</button></p>}</div>
      <section className="cc-programme" aria-label="Programme">
        <div className="cc-datebar">
          <span className="cc-selected-date">{dateLabel(filters.startDate || getCurrentDateInAmsterdam())}{filters.endDate!==filters.startDate && filters.endDate ? ` – ${dateLabel(filters.endDate)}` : ''}</span>
          <div className="cc-date-shortcuts"><button aria-label="Previous day" title="Previous day" onClick={() => chooseDate(shiftDate(filters.startDate || getCurrentDateInAmsterdam(),-1))}><ArrowLeft size={16}/></button><button className={filters.startDate===getCurrentDateInAmsterdam() && filters.endDate===filters.startDate?'active':''} onClick={() => chooseDate(getCurrentDateInAmsterdam())}>Today</button><button className={filters.startDate===shiftDate(getCurrentDateInAmsterdam(),1) && filters.endDate===filters.startDate?'active':''} onClick={() => chooseDate(shiftDate(getCurrentDateInAmsterdam(),1))}>Tomorrow</button><button aria-label="Next day" title="Next day" onClick={() => chooseDate(shiftDate(filters.startDate || getCurrentDateInAmsterdam(),1))}><ArrowRight size={16}/></button></div>
          <div className="cc-programme-controls"><div className="cc-grouping-control"><select aria-label="Group screenings by" value={grouping} onChange={event => setGrouping(event.target.value as Grouping)}><option value="time">By start time</option><option value="movie">By movie</option></select><ChevronDown size={14} aria-hidden="true"/></div><div className="cc-view-switch" aria-label="Display mode">{(['posters','compact'] as View[]).map(v => <button key={v} aria-pressed={view===v} className={view===v?'active':''} onClick={() => setView(v)}>{v[0].toUpperCase()+v.slice(1)}</button>)}</div></div>
        </div>
        <div className="cc-programme-filter-bar">
          <label>Date shortcuts <select value="" onChange={event => {
            const period = event.currentTarget.value;
            if (!isRelativeDate(period)) return;
            const today = getCurrentDateInAmsterdam();
            const dates = programmeDates(period, today);
            setFilters(current => ({...current, ...dates,
              startTime: dates.startDate === today && dates.endDate === today ? getCurrentTimeInAmsterdam() : null,
              endTime:'23:59'}));
          }}>
            <option value="" disabled>Choose dates</option>
            {Object.entries(relativeDates).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select></label>
          {' '}<CopyProgrammeLink href={programmeHref({page:'schedule', filters, query})} label="Copy programme link"/>
          <ActiveProgrammeFilters filters={filters} query={query} cities={cities} lists={programmeLists}
            listIds={selectedLists.map(list => list.id)} clearQuery={() => setQuery('')}
            clearDates={() => chooseDate(getCurrentDateInAmsterdam())}
            onChange={patch => setFilters(current => ({...current, ...patch}))}/>
        </div>
        <p className="cc-programme-count" aria-live="polite">{loading ? 'Finding screenings…' : `${visible.length} screening${visible.length===1 ? "" : "s"} · ${new Set(visible.map(s => s.movie.id)).size} film${new Set(visible.map(s => s.movie.id)).size===1 ? "" : "s"}`}</p>
        <div className="cc-programme-actions">
        <button className="cc-text-button" aria-pressed={watchNow} onClick={() => {
          setSelected(null);
          setDoubleBills(false);
          setWatchNow(value => !value);
        }}>What can I watch right now?</button>
        <button className="cc-text-button" aria-pressed={doubleBills} onClick={() => {
          setSelected(null);
          setWatchNow(false);
          setDoubleBills(active => !active);
        }}>{doubleBills ? 'Back to programme' : 'Find double bills'}</button>
        </div>
        {(selected || doubleBills) && <>
          <div className="cc-planner">
            {selected && <div><strong>{direction === 'before' ? 'Before' : 'After'} {selected.movie.title}</strong><div className="cc-availability-mode" aria-label="Planning direction">
              <button aria-pressed={direction === 'before'} onClick={() => setDirection('before')}>Plan before</button>
              <button aria-pressed={direction === 'after'} onClick={() => setDirection('after')}>Plan after</button>
            </div></div>}
            <label>Travel buffer <input aria-label="Travel buffer minutes" type="number" min="0" max="600"
              value={buffer} onChange={event => updatePlanner({buffer:Math.min(600, Math.max(0, Number(event.currentTarget.value)))})}/> min</label>
            {selected && <>
              <div className="cc-availability-mode" aria-label="Availability display">
                <button aria-pressed={!hideUnavailable} onClick={() => updatePlanner({hideUnavailable:false})}>Highlight available</button>
                <button aria-pressed={hideUnavailable} onClick={() => updatePlanner({hideUnavailable:true})}>Hide unavailable</button>
              </div>
              <label><input type="checkbox" checked={hideSameMovie} onChange={event => updatePlanner({hideSameMovie:event.currentTarget.checked})}/> Hide other showtimes of this movie</label>
              <button aria-label="Clear starting point" title="Clear starting point" onClick={() => setSelected(null)}><X size={17}/></button>
            </>}
          </div>
          <PlannerSettings cities={cities} preferences={plannerPrefs} onChange={updatePlanner}/>
        </>}
        <div aria-busy={watchNow ? undefined : loading} className={watchNow ? 'cc-watch-now-area' : undefined}>
        {watchNow ? <WatchNow filters={filters} query={query} cinemas={cinemaPreferences} watchlist={watchlistMovieIds}
          showMovie={movie => !isExcludedMovie(movie) && (!listMatches || listMatches(movie))}
          onDetails={openDetails} onClose={() => setWatchNow(false)}/> : invalidRange ? <div className="cc-empty"><h3>Check your time window.</h3><p>The end date and time should come after the start.</p></div> : error ? <div className="cc-empty" role="alert"><h3>A brief intermission.</h3><p>{error}</p><button className="cc-primary" onClick={() => setRetry(v => v+1)}>Try again</button></div> : loading ? <div className="cc-loading" role="status"><div/><p>Gathering the programme…</p></div> : doubleBills ? <DoubleBills pairs={pairs} onDetails={openDetails}/> : !visible.length ? <div className="cc-empty"><h3>{filters.watchlistOnly ? watchlistMovieIds.size ? 'No watchlist films in this window.' : 'Your watchlist is empty.' : listMatches ? 'No films from the selected lists in this window.' : 'No screenings in this window.'}</h3><p>{filters.watchlistOnly ? watchlistMovieIds.size ? 'Try a different date, cinema, or language.' : 'Save a film from the programme to add it to your watchlist.' : 'Try a different date, cinema, or language.'}</p><button className="cc-primary" onClick={listMatches ? () => setFilters(f => ({...f,watchlistOnly:false,movieListIds:[]})) : reset}>{listMatches ? 'Show all films' : 'Reset filters'}</button></div> : Array.from(groups).map(([date,items]) => <section key={date} className={`cc-day cc-${view}${grouping === 'movie' ? ' cc-movie-group' : ''}`} aria-label={grouping === 'movie' ? items[0].movie.title : dateLabel(date)}>{grouping === 'movie' ? <MovieGroupSummary movie={items[0].movie} count={items.length} publishedCount={publishedCounts.get(items[0].movie.id)} compact={view === 'compact'} saved={watchlistMovieIds.has(items[0].movie.id)} onDetails={() => openDetails(items[0])} onToggleFilm={() => toggleFilm(items[0].movie)} onMarkWatched={() => markWatched(savedFilm(items[0].movie))}/> : <>{groups.size > 1 && <h3 className="cc-day-label">{dateLabel(date)}</h3>}{view === 'compact' && <div className="cc-table-head" aria-hidden="true"><span>Film / duration</span><span>Cinema</span><span>Start / end</span></div>}</>}{items.map(s => <ScreeningRow key={s.showtime.id} screening={s} publishedCount={grouping === 'time' ? publishedCounts.get(s.movie.id) : undefined} showCity={!filters.selectedCity} grouped={grouping === 'movie'} filmSaved={watchlistMovieIds.has(s.movie.id)} onToggleFilm={() => toggleFilm(s.movie)} compact={view !== 'posters' || grouping === 'movie'} inlineCompactActions={view === 'compact'} saved={saved.some(item => item.showtimeId===s.showtime.id)} selected={selected?.showtime.id===s.showtime.id} unavailable={blocked(s)} available={Boolean(selected && s.showtime.id!==selected.showtime.id && !blocked(s) && !hideUnavailable)} onSave={() => toggleSave(s)} onSelect={() => selected?.showtime.id===s.showtime.id ? setSelected(null) : startPlanning(s)} onDetails={() => openDetails(s)} onAlternatives={() => openDetails(s, true)} onPlan={() => startPlanning(s)} onPlanBefore={() => startPlanning(s, 'before')} availabilityDirection={direction} onMarkWatched={() => markWatched(savedFilm(s.movie))}/>)}</section>)}
        </div>
      </section></div></>}
    </main>
    {undo.message && <aside className="cc-undo" aria-label="Recent action"
      onFocus={() => undo.setPaused(true)} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) undo.setPaused(false);
      }}>
      <span role="status">{undo.message}</span>
      <button className="cc-text-button" onClick={undo.undo}>Undo</button>
      <button onClick={undo.dismiss} aria-label="Dismiss undo"><X size={16}/></button>
    </aside>}
    {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)}
      screeningReminders={reminderOptions}/>}
    {linkedFilm && <FilmDetails key={linkedFilm.movie.id} movie={linkedFilm.movie} screening={linkedFilm.screening}
      releaseLabel={linkedMissing ? 'The linked screening is no longer available' : undefined}
      initialShowtimesOpen={linkedMissing || !linkedFilm.screening} cities={cities} city={filters.selectedCity} saved={saved}
      onReservationChange={updateReservation} filmSaved={watchlistMovieIds.has(linkedFilm.movie.id)} onToggleFilm={() => toggleFilm(linkedFilm.movie)}
      onSave={toggleSave} onPlan={planScreening} onClose={() => navigate({page, filters:link.filters, query:link.query}, true)}
      onMarkWatched={() => {markWatched(savedFilm(linkedFilm.movie));navigate({page}, true);}}/>}
    {details && !linkedFilm && !isHiddenMovie(details.movie) && <FilmDetails initialShowtimesOpen={alternatives} alternatives={alternatives} movie={details.movie} onReservationChange={updateReservation} filmSaved={watchlistMovieIds.has(details.movie.id)} onToggleFilm={() => toggleFilm(details.movie)} screening={details} cities={cities} city={filters.selectedCity} saved={saved} onSave={toggleSave} onPlan={planScreening} onClose={() => setDetails(null)} onMarkWatched={() => markWatched(savedFilm(details.movie))}/>}
    {cinemaProfile && <CinemaProfile key={cinemaProfile.id} cinema={cinemaProfile}
      preference={cinemaPreferences[cinemaProfile.id] ?? defaultCinemaPreference}
      history={viewings.filter(viewing => viewing.cinemaId === cinemaProfile.id ||
        (!viewing.cinemaId && viewing.cinema === cinemaProfile.name && viewing.city === cinemaProfile.city))}
      onSave={preference => saveCinemaPreferences(cinemaProfile, preference)} onClose={() => setCinemaProfile(null)}
      onScreening={screening => {
        setCinemaProfile(null);
        if (link.filmId) navigate({page}, true);
        openDetails(screening);
      }}/>}
    {cinemaError && <p className="cc-error" role="alert">{cinemaError}</p>}
  </div></MovieListsContext.Provider></ScreeningRemindersContext.Provider></CinemaProfileContext.Provider>;
}
