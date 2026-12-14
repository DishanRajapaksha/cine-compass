import React, { useState } from 'react';
import { setPreference, viewingCostsKey } from '../lib/accountStorage';
import { formatDuration, readStorage } from '../lib/schedule';
import { getCurrentDateInAmsterdam } from '../lib/utils';
import { Viewing, viewingSummary } from '../lib/viewingDiary';

type Cost = {monthly: number; months: number};
type Costs = Record<string, Cost>;
const validCosts = (value: unknown): value is Costs => Boolean(value && typeof value === 'object' &&
  Object.values(value).every(item => Number.isFinite(item?.monthly) && item.monthly >= 0 &&
    Number.isInteger(item.months) && item.months >= 0 && item.months <= 12));
const euros = new Intl.NumberFormat('en-NL', { style:'currency', currency:'EUR' });
const monthNames = Array.from({length:12}, (_, month) =>
  new Intl.DateTimeFormat('en', {month:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2026,month,1))));

function Rankings({ label, values }: {label: string; values: [string, number][]}) {
  return values.length ? <section className="cc-diary-ranking">
    <h4>{label}</h4>
    <ol>{values.slice(0, 5).map(([name, total]) => <li key={name}>{name} <span>{total}</span></li>)}</ol>
  </section> : null;
}

export default function ViewingRecap({ viewings }: {viewings: Viewing[]}) {
  const today = getCurrentDateInAmsterdam();
  const currentYear = Number(today.slice(0,4));
  const [year,setYear] = useState(currentYear);
  const [costs,setCosts] = useState(() => readStorage(viewingCostsKey, {}, validCosts));
  const [error,setError] = useState('');
  const years = Array.from(new Set([currentYear, ...viewings.map(viewing => Number(viewing.date.slice(0,4)))]))
    .sort((a, b) => b - a);
  const summary = viewingSummary(viewings, year);
  const maximum = Math.max(...summary.months, 1);
  const estimate: Cost | undefined = costs[year];
  const update = (patch: Partial<Cost>) => {
    const defaults = {monthly:0, months:year === currentYear ? Number(today.slice(5,7)) : 12};
    const next = {...costs, [year]:{...(estimate ?? defaults), ...patch}};
    try {
      setPreference(viewingCostsKey, JSON.stringify(next));
      setCosts(next);
      setError('');
    } catch {
      setError('Your browser could not save the subscription estimate.');
    }
  };
  const costPerVisit = estimate && summary.visits && estimate.months > 0
    ? euros.format(estimate.monthly * estimate.months / summary.visits) : null;

  return <section className="cc-viewing-recap" aria-label="Year in cinema">
    <header>
      <h3>{year} in cinema</h3>
      <label>Year <select value={year} onChange={event => setYear(Number(event.currentTarget.value))}>
        {years.map(option => <option key={option}>{option}</option>)}
      </select></label>
    </header>
    <dl className="cc-diary-summary">
      <div><dt>Films</dt><dd>{summary.films}</dd></div>
      <div><dt>Visits</dt><dd>{summary.visits}</dd></div>
      <div><dt>Time watched</dt><dd>{formatDuration(summary.runtime)}</dd></div>
      <div><dt>Cinemas</dt><dd>{summary.cinemas.length}</dd></div>
      <div><dt>Double bills</dt><dd>{summary.doubleBills}</dd></div>
    </dl>
    {summary.withRuntime < summary.visits && <p className="cc-watchlist-hint">Runtime is recorded for {summary.withRuntime} of {summary.visits} visits.</p>}
    <h4>Visits by month</h4>
    <ol className="cc-diary-chart" aria-label="Visits by month">{summary.months.map((visits, month) =>
      <li key={month} aria-label={`${monthNames[month]} ${visits} visits`}>
        <span>{monthNames[month]}</span><meter min={0} max={maximum} value={visits} aria-hidden="true"/><span>{visits}</span>
      </li>
    )}</ol>
    <div className="cc-diary-rankings">
      <Rankings label="Most visited cinemas" values={summary.cinemas}/>
      <Rankings label="Audio languages" values={summary.languages}/>
      <Rankings label="Directors" values={summary.directors}/>
      <Rankings label="Production countries" values={summary.countries}/>
    </div>
    <fieldset className="cc-diary-cost">
      <legend>Cineville subscription value</legend>
      <label>Monthly price in euros<input type="number" min="0" max="1000" step=".01" value={estimate?.monthly ?? ''}
        onChange={event => {
          const monthly = event.currentTarget.valueAsNumber;
          if (!event.currentTarget.value) update({monthly:0});
          else if (Number.isFinite(monthly) && monthly >= 0 && monthly <= 1000) update({monthly});
        }}/></label>
      <label>Months paid in {year}<input type="number" min="0" max="12" step="1"
        value={estimate?.months ?? ''} onChange={event => {
          const months = event.currentTarget.valueAsNumber;
          if (!event.currentTarget.value) update({months:0});
          else if (Number.isInteger(months) && months >= 0 && months <= 12) update({months});
        }}/></label>
      {costPerVisit && <p><strong>{costPerVisit}</strong> per recorded visit</p>}
      {error && <p className="cc-error" role="alert">{error}</p>}
    </fieldset>
  </section>;
}
