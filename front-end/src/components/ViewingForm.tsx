import React, { useState } from 'react';
import { City } from '../types/Movie';
import { Viewing } from '../lib/viewingDiary';

type Props = {
  viewing: Viewing;
  cities: City[];
  onSave: (viewing: Viewing) => void;
  onCancel: () => void;
};

export default function ViewingForm({ viewing, cities, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(viewing);
  const change = (update: Partial<Viewing>) => setDraft(current => ({...current, ...update}));
  const theaters = cities.flatMap(city => city.theaters);
  const textField = (key: 'auditorium' | 'languages' | 'subtitles' | 'directors' | 'country', label: string) =>
    <label className="cc-field">{label}
      <input value={draft[key]} maxLength={200} onChange={event => change({[key]:event.currentTarget.value})}/>
    </label>;

  return <form className="cc-viewing-form" aria-label={viewing.id ? 'Edit viewing' : 'Add a viewing'} onSubmit={event => {
    event.preventDefault();
    const title = draft.title.trim();
    if (title && draft.date) onSave({...draft,title});
  }}>
    <label className="cc-field">Film title<input autoFocus required maxLength={200} value={draft.title}
      onChange={event => change({title:event.currentTarget.value})}/></label>
    <label className="cc-field">Viewing date<input required type="date" value={draft.date}
      onChange={event => change({date:event.currentTarget.value})}/></label>
    <label className="cc-field">Start time<input type="time" value={draft.time}
      onChange={event => change({time:event.currentTarget.value})}/></label>
    <label className="cc-field">Cinema
      <input list="cc-viewing-cinemas" value={draft.cinema} maxLength={120} onChange={event => {
        const cinema = event.currentTarget.value;
        const known = theaters.find(theater => theater.name === cinema);
        setDraft(current => ({...current, cinema, cinemaId:known?.id ?? '', city:known?.city ?? current.city}));
      }}/>
      <datalist id="cc-viewing-cinemas">{theaters.map(theater =>
        <option key={theater.id} value={theater.name}>{theater.city}</option>)}</datalist>
    </label>
    <label className="cc-field">City<input maxLength={100} value={draft.city}
      onChange={event => change({city:event.currentTarget.value})}/></label>
    {textField('auditorium','Auditorium')}
    {textField('languages','Audio language')}
    {textField('subtitles','Subtitles')}
    {textField('directors','Directors')}
    {textField('country','Production country')}
    <label className="cc-field">Runtime in minutes<input type="number" min="1" max="1440" value={draft.runtime ?? ''}
      onChange={event => change({runtime:event.currentTarget.value ? Number(event.currentTarget.value) : null})}/></label>
    <label className="cc-field">Rating<select value={draft.rating ?? ''} onChange={event =>
      change({rating:event.currentTarget.value ? Number(event.currentTarget.value) : null})}>
      <option value="">Unrated</option>
      {[1,2,3,4,5].map(rating => <option key={rating} value={rating}>{rating} of 5</option>)}
    </select></label>
    <label className="cc-field cc-viewing-review">Personal review<textarea rows={3} maxLength={1000}
      value={draft.review} onChange={event => change({review:event.currentTarget.value})}/></label>
    <div className="cc-viewing-actions">
      <button type="submit" className="cc-primary">Save viewing</button>
      <button type="button" className="cc-text-button" onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}
