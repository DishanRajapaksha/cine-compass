import React, { useState } from 'react';
import { City } from '../types/Movie';
import { PlannerPreferences } from '../lib/eveningPlanner';

type Props = {
  cities: City[];
  preferences: PlannerPreferences;
  onChange: (update: Partial<PlannerPreferences>) => void;
};

export default function PlannerSettings({ cities, preferences, onChange }: Props) {
  const cinemas = cities.flatMap(city => city.theaters);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [minutes, setMinutes] = useState('');
  const cinemaName = (id: string) => cinemas.find(cinema => cinema.id === id)?.name ?? id;
  const route = preferences.routes.find(item => item.from === from && item.to === to);
  const saveRoute = (event: React.FormEvent) => {
    event.preventDefault();
    if (!from || !to || from === to || !minutes) return;
    onChange({routes: [
      ...preferences.routes.filter(item => item.from !== from || item.to !== to),
      {from, to, minutes: Number(minutes)},
    ]});
    setMinutes('');
  };
  return <details className="cc-planner-settings">
    <summary>Travel and waiting times</summary>
    <div className="cc-planner">
      <label>Same cinema <input type="number" min="0" max="600" value={preferences.sameCinemaBuffer}
        onChange={event => onChange({sameCinemaBuffer: Math.min(600, Math.max(0, Number(event.currentTarget.value)))})}/> min</label>
      <label>Maximum wait after travel <input type="number" min="0" max="600"
        value={preferences.maxWait ?? ''} placeholder="Any"
        onChange={event => onChange({maxWait: event.currentTarget.value === '' ? null
          : Math.min(600, Math.max(0, Number(event.currentTarget.value)))})}/> min</label>
    </div>
    <form className="cc-planner" onSubmit={saveRoute}>
      <label>From cinema <select required value={from} onChange={event => setFrom(event.currentTarget.value)}>
        <option value="">Choose cinema</option>
        {cinemas.map(cinema => <option key={cinema.id} value={cinema.id}>{cinema.name} · {cinema.city}</option>)}
      </select></label>
      <label>To cinema <select required value={to} onChange={event => setTo(event.currentTarget.value)}>
        <option value="">Choose cinema</option>
        {cinemas.filter(cinema => cinema.id !== from).map(cinema => <option key={cinema.id} value={cinema.id}>{cinema.name} · {cinema.city}</option>)}
      </select></label>
      <label>Travel time <input type="number" min="0" max="600" required value={minutes}
        onChange={event => setMinutes(event.currentTarget.value)}/> min</label>
      <button className="cc-text-button" type="submit" disabled={!from || !to || from === to || !minutes}>{route ? 'Update route' : 'Save route'}</button>
    </form>
    {preferences.routes.length > 0 && <ul>{preferences.routes.map(item =>
      <li key={JSON.stringify([item.from, item.to])}>{cinemaName(item.from)} → {cinemaName(item.to)} · {item.minutes} min
        {' '}<button type="button" className="cc-text-button" aria-label={`Remove route from ${cinemaName(item.from)} to ${cinemaName(item.to)}`}
          onClick={() => onChange({routes: preferences.routes.filter(route => route !== item)})}>Remove</button></li>
    )}</ul>}
  </details>;
}
