import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, BarChart3, CalendarCheck, Film, MapPin, Pencil, Plus, Star } from 'lucide-react';
import { City, SavedFilm, SavedShowtime } from '../types/Movie';
import { amsterdamDate, formatDuration } from '../lib/schedule';
import { filmIdentity, fromScreening, groupViewingsByMonth, newViewing, Viewing, viewingLanguages } from '../lib/viewingDiary';
import { formatViewingDate } from '../lib/viewingStats';
import useDiaryPosters from '../lib/useDiaryPosters';
import useMovieLists from '../lib/useMovieLists';
import ScreeningReminder from './ScreeningReminder';
import { watchedListId } from '../lib/movieLists';
import UndatedFilms from './UndatedFilms';
import DiaryPoster from './DiaryPoster';
import ViewingEditor from './ViewingEditor';
import ViewingRecap from './ViewingRecap';
import './ViewingDiary.css';

type Props = {
  viewings: Viewing[];
  store: ReturnType<typeof useMovieLists>;
  undated: SavedFilm[];
  onRemove: (viewing: Viewing) => boolean;
  cities: City[];
  saved: SavedShowtime[];
  library: SavedFilm[];
  onSave: (viewing: Viewing) => boolean;
};

export default function ViewingDiary({ viewings, cities, saved, library, onSave, onRemove, undated, store }: Props) {
  const [showUndated, setShowUndated] = useState(!viewings.length);
  const displayUndated = undated.length > 0 && (showUndated || !viewings.length);
  const [recap, setRecap] = useState(false);
  const [draft, setDraft] = useState<Viewing>();
  const focusOnClose = useRef<HTMLElement | null>(null);
  const {posterFor, lookup} = useDiaryPosters(saved, library);
  const attended = new Set(viewings.map(viewing => viewing.screeningId));
  const elapsed = saved.filter(screening => !attended.has(screening.showtimeId) && Date.parse(screening.endDate) <= Date.now());
  const months = groupViewingsByMonth(viewings);
  const covers = Array.from(new Set(viewings.map(filmIdentity))).slice(0, 3)
    .map(id => viewings.find(viewing => filmIdentity(viewing) === id)!);

  function open(viewing: Viewing, trigger: HTMLElement) {
    focusOnClose.current = trigger;
    setDraft(viewing);
  }
  function close() {
    setDraft(undefined);
    window.requestAnimationFrame(() => focusOnClose.current?.focus());
  }

  return <section className="cc-subpage cc-diary" aria-label="Viewing diary">
    {recap ? <>
      <button className="cc-diary-back" onClick={() => setRecap(false)}><ArrowLeft size={17}/> Back to diary</button>
      <ViewingRecap viewings={viewings} posterFor={posterFor} lookup={lookup}/>
    </> : <>
      <header className="cc-diary-hero">
        <div className="cc-diary-hero-content">
          <h2>Viewing diary</h2>
          <p>{viewings.length ? `${viewings.length} recorded ${viewings.length === 1 ? 'visit' : 'visits'}` : 'Your cinema visits, all in one place.'}</p>
          <div className="cc-viewing-actions">
            <button className="cc-primary" onClick={event => open(newViewing(), event.currentTarget)}><Plus size={17}/> Add a viewing</button>
            <button className="cc-diary-secondary" onClick={() => setRecap(true)}><BarChart3 size={17}/> Year in cinema <ArrowUpRight size={15}/></button>
          </div>
        </div>
        {covers.length > 0 && <div className="cc-diary-covers" aria-hidden="true">
          {covers.map(viewing => <DiaryPoster key={viewing.id} viewing={viewing} source={posterFor(viewing)} onLookup={lookup} decorative/>)}
        </div>}
      </header>
      {elapsed.length > 0 && <div className="cc-diary-saved">
        <span className="cc-diary-saved-icon"><CalendarCheck size={21} strokeWidth={1.6}/></span>
        <label htmlFor="cc-diary-past-screening">Record a saved screening</label>
        <select id="cc-diary-past-screening" value="" onChange={event => {
          const screening = elapsed.find(entry => entry.showtimeId === event.currentTarget.value);
          if (screening) open(fromScreening(screening), event.currentTarget);
        }}>
          <option value="">Choose a past screening</option>
          {elapsed.map(screening => <option key={screening.showtimeId} value={screening.showtimeId}>
            {screening.movieTitle} · {screening.theaterName} · {formatViewingDate(amsterdamDate(screening.startDate), {day:'numeric',month:'short',year:'numeric'})}
          </option>)}
        </select>
      </div>}
      <div className="cc-diary-tabs">
        {undated.length > 0 && <>
          {viewings.length > 0 && <button aria-pressed={!displayUndated} onClick={() => setShowUndated(false)}>Visits ({viewings.length})</button>}
          <button aria-pressed={displayUndated} onClick={() => setShowUndated(true)}>Undated ({undated.length})</button>
        </>}
        <ScreeningReminder id={watchedListId} title="Viewing diary" list/>
      </div>
      {displayUndated ? <UndatedFilms films={undated} store={store} open={open}/> : Array.from(months, ([month, entries]) => <section className="cc-diary-month" key={month} aria-labelledby={`cc-diary-${month}`}>
        <header>
          <h3 id={`cc-diary-${month}`}>{formatViewingDate(`${month}-01`, {month:'long', year:'numeric'})}</h3>
          <span>{entries.length} {entries.length === 1 ? 'visit' : 'visits'}</span>
        </header>
        <ol className="cc-viewing-history">{entries.map(viewing => {
          const place = [viewing.cinema, viewing.city, viewing.auditorium].filter(Boolean).join(' · ');
          const details = [viewing.runtime && formatDuration(viewing.runtime),
            viewingLanguages(viewing.languages ?? '').join(', '),
            viewing.subtitles && `Subtitles: ${viewingLanguages(viewing.subtitles).join(', ')}`].filter(Boolean);
          return <li key={viewing.id}>
            <time className="cc-diary-date" dateTime={viewing.date} aria-label={formatViewingDate(viewing.date, {weekday:'long', day:'numeric', month:'long', year:'numeric'})}>
              <strong>{Number(viewing.date.slice(8))}</strong>
              <span>{formatViewingDate(viewing.date, {weekday:'short'})}</span>
            </time>
            <DiaryPoster viewing={viewing} source={posterFor(viewing)} onLookup={lookup}/>
            <div className="cc-diary-entry">
              <h4>{viewing.title}</h4>
              {(place || viewing.time) && <p className="cc-diary-venue">{place && <MapPin size={14}/>}
                {[place, viewing.time].filter(Boolean).join(' · ')}
              </p>}
              {(details.length > 0 || viewing.rating != null) && <div className="cc-diary-meta">
                {viewing.rating != null && <span className="cc-diary-score" aria-label={`Rating ${viewing.rating} of 5`}>
                  <Star size={13} fill="currentColor"/> {viewing.rating}<small>/5</small>
                </span>}
                {details.map(detail => <span key={String(detail)}>{detail}</span>)}
              </div>}
              {viewing.review && <p className="cc-viewing-review-copy">{viewing.review}</p>}
            </div>
            <button className="cc-diary-edit cc-diary-icon-button" aria-label={`Edit viewing of ${viewing.title}`}
              title="Edit viewing" onClick={event => open(viewing, event.currentTarget)}><Pencil size={16}/></button>
          </li>;
        })}</ol>
      </section>)}
      {!viewings.length && !displayUndated && <div className="cc-diary-empty">
        <Film size={28} strokeWidth={1.4}/><h3>No viewings yet</h3><p>Record a screening you attended to start your diary.</p>
      </div>}
    </>}
    {draft && <ViewingEditor viewing={draft} cities={cities} onSave={onSave} onRemove={onRemove} onClose={close}/>}
  </section>;
}
