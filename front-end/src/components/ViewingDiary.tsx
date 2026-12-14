import React, { useState } from 'react';
import { City, SavedShowtime } from '../types/Movie';
import { dateLabel, formatDuration } from '../lib/schedule';
import { fromScreening, newViewing, Viewing } from '../lib/viewingDiary';
import ViewingForm from './ViewingForm';
import ViewingRecap from './ViewingRecap';
import './ViewingDiary.css';

type Props = {
  viewings: Viewing[];
  cities: City[];
  saved: SavedShowtime[];
  onSave: (viewing: Viewing) => boolean;
};

export default function ViewingDiary({ viewings, cities, saved, onSave }: Props) {
  const [recap, setRecap] = useState(false);
  const [draft, setDraft] = useState<Viewing>();
  const attended = new Set(viewings.map(viewing => viewing.screeningId));
  const elapsed = saved.filter(screening => !attended.has(screening.showtimeId) && Date.parse(screening.endDate) <= Date.now());
  return <section className="cc-subpage cc-diary" aria-label="Viewing diary">
    <header className="cc-page-header">
      <h2>Viewing diary</h2>
      <div className="cc-viewing-actions">
        <button className="cc-text-button" aria-pressed={recap} onClick={() => setRecap(current => !current)}>{recap ? 'Back to diary' : 'Year in cinema'}</button>
        <button className="cc-primary" onClick={() => {setRecap(false);setDraft(newViewing());}}>Add a viewing</button>
      </div>
    </header>
    {recap ? <ViewingRecap viewings={viewings}/> : <>
    {elapsed.length > 0 && <label className="cc-field cc-diary-saved">Record a saved screening
      <select value={draft?.screeningId ?? ''} onChange={event => {
        const screening = elapsed.find(entry => entry.showtimeId === event.currentTarget.value);
        if (screening) setDraft(fromScreening(screening));
      }}>
        <option value="">Choose a past screening</option>
        {elapsed.map(screening => <option key={screening.showtimeId} value={screening.showtimeId}>
          {screening.movieTitle} · {screening.theaterName} · {screening.startDate.slice(0,10)}
        </option>)}
      </select>
    </label>}
    {draft && <ViewingForm key={draft.id || draft.screeningId || 'new'} viewing={draft} cities={cities}
      onSave={viewing => {if (onSave(viewing)) setDraft(undefined);}} onCancel={() => setDraft(undefined)}/>}
    {viewings.length ? <ol className="cc-viewing-history">{viewings.map(viewing => <li key={viewing.id}>
      <div>
        <h3>{viewing.title}</h3>
        <p>{[dateLabel(viewing.date), viewing.date.slice(0,4), viewing.time, viewing.cinema, viewing.city, viewing.auditorium]
          .filter(Boolean).join(' · ')}</p>
        <p>{[viewing.runtime && formatDuration(viewing.runtime),viewing.languages,viewing.subtitles && `Subtitles ${viewing.subtitles}`]
          .filter(Boolean).join(' · ')}</p>
        {viewing.rating !== null && <p aria-label={`Rating ${viewing.rating} of 5`}>{viewing.rating}/5</p>}
        {viewing.review && <p className="cc-viewing-review-copy">{viewing.review}</p>}
      </div>
      <button className="cc-text-button" aria-label={`Edit viewing of ${viewing.title}`} onClick={() => setDraft(viewing)}>Edit</button>
    </li>)}</ol> : !draft && <p>Record a screening you attended to start your diary.</p>}
    </>}
  </section>;
}
