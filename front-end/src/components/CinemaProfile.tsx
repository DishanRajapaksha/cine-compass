import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MovieFilters, Theater } from '../types/Movie';
import { CinemaPreference } from '../lib/cinemaPreferences';
import { amsterdamDate, dateLabel, filterScreenings, screeningTime, shiftDate, Screening } from '../lib/schedule';
import { getCurrentDateInAmsterdam } from '../lib/utils';
import { Viewing } from '../lib/viewingDiary';
import { movieService } from '../services/movieService';
import CinemaDirections from './CinemaDirections';

type Props = {
  cinema: Theater;
  preference: CinemaPreference;
  history: Viewing[];
  onSave: (preference: CinemaPreference) => boolean;
  onClose: () => void;
  onScreening: (screening: Screening) => void;
};

export default function CinemaProfile({ cinema, preference, history, onSave, onClose, onScreening }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(preference);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const [screenings, setScreenings] = useState<Screening[]>();
  const [retry, setRetry] = useState(0);
  const change = (patch: Partial<CinemaPreference>) => {
    setSaved(false);
    setDraft(current => ({...current,...patch}));
  };

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    let active = true;
    const today = getCurrentDateInAmsterdam();
    const filters: MovieFilters = {
      selectedCity:cinema.city, selectedTheaters:[cinema.id], selectedSpokenLanguages:[], selectedSubtitleLanguages:[],
      selectedSpecials:[], startDate:today,endDate:shiftDate(today,6),startTime:null,endTime:null,
    };
    setFailed(false);
    setScreenings(undefined);
    movieService.getPopularMovies(filters, true).then(data => {
      if (active) setScreenings(filterScreenings(data.results, filters, '').filter(screening =>
        Date.parse(screening.showtime.startDate) >= Date.now()));
    }).catch(() => {if (active) setFailed(true);});
    return () => {active = false;};
  }, [cinema.city, cinema.id, retry]);

  return <dialog className="cc-dialog cc-cinema-profile" ref={dialog} aria-labelledby="cc-profile-heading" onCancel={onClose}>
    <button className="cc-dialog-close" aria-label="Close cinema profile" onClick={onClose}><X size={20}/></button>
    <h2 id="cc-profile-heading">{cinema.name}</h2>
    <p>{[cinema.address,cinema.city].filter(Boolean).join(', ')}
      {cinema.website && <> · <a href={cinema.website} target="_blank" rel="noopener noreferrer">Cinema website</a></>}
    </p>
    <CinemaDirections name={cinema.name} address={cinema.address} city={cinema.city}/>
    <h3>Next seven days</h3>
    {failed ? <p role="alert">Screenings could not be loaded. <button className="cc-text-button" onClick={() => setRetry(value => value + 1)}>Retry</button></p>
      : !screenings ? <p role="status">Loading screenings…</p> : screenings.length ? <ul className="cc-cinema-screenings">
        {screenings.map(screening => <li key={screening.showtime.id}>
          <button className="cc-text-button" onClick={() => onScreening(screening)}>{screening.movie.title}</button>
          {' · '}{dateLabel(amsterdamDate(screening.showtime.startDate))} {screeningTime(screening.showtime.startDate)}
        </li>)}
      </ul> : <p>No published screenings in the next seven days.</p>}
    {history.length > 0 && <details>
      <summary>Visit history · {history.length}</summary>
      <ul className="cc-cinema-screenings">{history.map(viewing =>
        <li key={viewing.id}>{viewing.date} · {viewing.title}{viewing.auditorium && ` · ${viewing.auditorium}`}</li>)}</ul>
    </details>}
    <form className="cc-cinema-preferences" onSubmit={event => {
      event.preventDefault();
      setSaved(onSave(draft));
    }}>
      <h3>Your cinema preferences</h3>
      <label><input type="checkbox" checked={draft.preferred} onChange={event => change({preferred:event.currentTarget.checked})}/> Preferred cinema</label>
      <div className="cc-field-pair">
        <label className="cc-field">Journey from home (min)<input type="number" min="0" max="600" value={draft.journeyMinutes ?? ''}
          onChange={event => change({journeyMinutes:event.currentTarget.value ? Number(event.currentTarget.value) : null})}/></label>
        <label className="cc-field">Arrive early (min)<input type="number" min="0" max="180" required value={draft.arrivalBuffer}
          onChange={event => change({arrivalBuffer:Number(event.currentTarget.value)})}/></label>
      </div>
      <label className="cc-field">Cinema notes<textarea maxLength={2000} rows={3} value={draft.notes}
        onChange={event => change({notes:event.currentTarget.value})}/></label>
      <h4>Auditoriums</h4>
      {draft.rooms.map((room, index) => {
        const updateRoom = (patch: Partial<typeof room>) => change({
          rooms:draft.rooms.map((entry, position) => (position === index ? {...entry,...patch} : entry)),
        });
        return <fieldset key={index}>
          <label className="cc-field">Room name<input required maxLength={100} value={room.name}
            onChange={event => updateRoom({name:event.currentTarget.value})}/></label>
          <label className="cc-field">Seating notes<input maxLength={500} value={room.seating}
            onChange={event => updateRoom({seating:event.currentTarget.value})}/></label>
          <label className="cc-field">Accessibility notes<input maxLength={500} value={room.accessibility}
            onChange={event => updateRoom({accessibility:event.currentTarget.value})}/></label>
          <label><input type="checkbox" checked={room.preferred} onChange={event => updateRoom({preferred:event.currentTarget.checked})}/> Preferred room</label>
          {' '}<button type="button" className="cc-text-button"
            onClick={() => change({rooms:draft.rooms.filter((_,position) => position !== index)})}>Remove auditorium</button>
        </fieldset>;
      })}
      <div className="cc-viewing-actions">
        <button type="button" className="cc-text-button" onClick={() => change({
          rooms:[...draft.rooms,{name:'',seating:'',accessibility:'',preferred:false}],
        })}>Add auditorium</button>
        <button className="cc-primary" type="submit">Save cinema preferences</button>
        {saved && <p role="status">Cinema preferences saved.</p>}
      </div>
    </form>
  </dialog>;
}
