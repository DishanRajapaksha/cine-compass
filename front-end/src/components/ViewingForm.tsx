import React, { useState } from 'react';
import { City } from '../types/Movie';
import ViewingFilmPicker from './ViewingFilmPicker';
import { getCurrentDateInAmsterdam, getCurrentTimeInAmsterdam } from '../lib/utils';
import DiaryPoster from './DiaryPoster';
import { formatDuration } from '../lib/schedule';
import { Viewing, viewingLanguages } from '../lib/viewingDiary';

type Props = {
  viewing: Viewing;
  cities: City[];
  onSave: (viewing: Viewing) => void;
  onUndated?: () => void;
  onCancel: () => void;
};

export default function ViewingForm({ viewing, cities, onSave, onUndated, onCancel }: Props) {
  const [draft, setDraft] = useState(viewing);
  const change = (update: Partial<Viewing>) => setDraft(current => ({...current, ...update}));
  const today = getCurrentDateInAmsterdam();
  const future = draft.date > today || (draft.date === today && draft.time > getCurrentTimeInAmsterdam());
  const metadata = [draft.releaseYear, draft.runtime && formatDuration(draft.runtime),
    viewingLanguages(draft.languages ?? '').join(', '),
    draft.subtitles && `Subtitles: ${viewingLanguages(draft.subtitles).join(', ')}`].filter(Boolean);
  const screening = [draft.cinema, draft.city, draft.auditorium, draft.date, draft.time].filter(Boolean).join(' · ');
  const theaters = cities.flatMap(city => city.theaters);
  const textField = (key: 'auditorium' | 'languages' | 'subtitles' | 'directors' | 'country', label: string) =>
    <label className="cc-field">{label}
      <input value={draft[key]} maxLength={200} onChange={event => change({[key]:event.currentTarget.value})}/>
    </label>;

  return <form className="cc-viewing-form" aria-label={viewing.id ? 'Edit viewing' : 'Add a viewing'} onSubmit={event => {
    event.preventDefault();
    const title = draft.title.trim();
    // A changed date, start time or venue represents another screening of the same film.
    const original = draft.date === viewing.date && draft.time === viewing.time && draft.cinema === viewing.cinema && draft.city === viewing.city;
    if (title && draft.date && !future) onSave({...draft, title, screeningId:original ? draft.screeningId : ''});
  }}>
    {draft.filmId && <div className="cc-viewing-wide cc-viewing-preview">
      <DiaryPoster viewing={draft} source={draft.posterPath} decorative/>
      <div><h3>{draft.title}</h3>
        {draft.directors && <p>{draft.directors}</p>}
        {screening && <p>{screening}</p>}
        <p>{metadata.join(' · ')}</p>
      </div>
    </div>}
    {!viewing.filmId && <ViewingFilmPicker draft={draft} change={change}/>}
    {future && <span role="status" className="cc-viewing-wide cc-future-note">This screening is in the future. Enter the date and time you saw the film{onUndated ? ' or save it without a date' : ''}.</span>}
    <label className="cc-field">Viewing date<input required type="date" min="1888-01-01" max={today} value={draft.date}
      onChange={event => change({date:event.currentTarget.value})}/></label>
    <label className="cc-field">Start time<input type="time" value={draft.time}
      onChange={event => change({time:event.currentTarget.value})}/></label>
    <details className="cc-viewing-wide cc-viewing-extra" open={!viewing.filmId}>
      <summary>Edit film and screening details</summary>
      <div>
        {viewing.filmId && <ViewingFilmPicker draft={draft} change={change}/>}
        <label className="cc-field">Cinema
          <input list="cc-viewing-cinemas" value={draft.cinema} maxLength={120} onChange={event => {
            const cinema = event.currentTarget.value;
            const known = theaters.find(theater => theater.name === cinema);
            setDraft(current => ({...current, cinema, cinemaId:known?.id ?? '', city:known?.city ?? current.city}));
          }}/>
        </label>
        <datalist id="cc-viewing-cinemas">{theaters.map(theater =>
            <option key={theater.id} value={theater.name}>{theater.city}</option>)}</datalist>
        <label className="cc-field">City<input maxLength={100} value={draft.city}
          onChange={event => change({city:event.currentTarget.value})}/></label>
        <label className="cc-field">Release year<input type="number" min="1888" max="9999" value={draft.releaseYear ?? ''}
          onChange={event => change({releaseYear:event.currentTarget.valueAsNumber || undefined})}/></label>
        {textField('auditorium','Auditorium')}
        {textField('languages','Audio language')}
        {textField('subtitles','Subtitles')}
        {textField('directors','Directors')}
        {textField('country','Production country')}
        <label className="cc-field">Runtime in minutes<input type="number" min="1" max="1440" value={draft.runtime ?? ''}
          onChange={event => change({runtime:event.currentTarget.value ? Number(event.currentTarget.value) : null})}/></label>
        <label className="cc-field cc-viewing-wide">Poster URL (optional)<input type="url" maxLength={2000}
          value={draft.posterPath ?? ''} onChange={event => change({posterPath:event.currentTarget.value})}/></label>
      </div>
    </details>
    <div className="cc-viewing-wide cc-viewing-rating">
      <label className="cc-field">Rating<select aria-label="Rating" value={draft.rating ?? ''} onChange={event =>
        change({rating:event.currentTarget.value ? Number(event.currentTarget.value) : null})}>
        <option value="">Unrated</option>
        {Array.from({length:10}, (_, index) => (index + 1) / 2).map(rating =>
          <option key={rating} value={rating}>{rating} of 5</option>)}
      </select></label>
      <div className="cc-rating-stars" aria-label="Choose a star rating" role="group">
        {[1,2,3,4,5].map(star => <button type="button" key={star}
          aria-label={`Rate ${star} of 5`} title={`${star} of 5`}
          onClick={() => change({rating:draft.rating === star ? null : star})}>
          <span style={{width:`${Math.min(1, Math.max(0, (draft.rating ?? 0) - star + 1)) * 100}%`}}>★</span>
        </button>)}
      </div>
    </div>
    <label className="cc-field cc-viewing-wide">Personal review<textarea rows={3} maxLength={1000}
      value={draft.review} onChange={event => change({review:event.currentTarget.value})}/></label>
    <div className="cc-viewing-actions">
      <button type="submit" disabled={future} className="cc-primary">Save viewing</button>
      {onUndated && <button type="button" className="cc-text-button" onClick={onUndated}>Save without date</button>}
      <button type="button" className="cc-text-button" onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}
