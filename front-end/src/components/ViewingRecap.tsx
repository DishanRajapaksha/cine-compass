import React, { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clapperboard, Clock3, Film, Globe2, Languages, MapPin, Star, Ticket } from 'lucide-react';
import { formatDuration } from '../lib/schedule';
import { getCurrentDateInAmsterdam } from '../lib/utils';
import { Viewing } from '../lib/viewingDiary';
import {
  formatViewingDate, stepViewingPeriod, viewingActivity, ViewingPeriod, viewingPeriods,
  viewingPeriodStart, viewingPeriodTitle, viewingSummary,
} from '../lib/viewingStats';
import DiaryPoster from './DiaryPoster';
import './ViewingRecap.css';

const nextPeriod = {Year:'Month', Month:'Week', Week:'Day'} as const;
const chartTitle = {Year:'Visits by month', Month:'Visits by week', Week:'Visits by day'} as const;
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const visitLabel = (visits: number) => `${visits} ${visits === 1 ? 'visit' : 'visits'}`;

function Rankings({label, values, icon: Icon}:{
  label: string; values: [string, number][]; icon: typeof MapPin;
}) {
  if (!values.length) return null;
  return <section className="cc-recap-panel cc-diary-ranking">
    <h3><Icon size={19} strokeWidth={1.7}/>{label}</h3>
    <ol>{values.slice(0, 5).map(([name, total], index) => <li key={`${name}-${index}`}>
      <span>{name}</span><strong>{total}</strong>
      <span className="cc-recap-track" aria-hidden="true"><span style={{width:`${total / values[0][1] * 100}%`}}/></span>
    </li>)}</ol>
  </section>;
}

export default function ViewingRecap({ viewings, posterFor, lookup }: {
  viewings: Viewing[];
  posterFor: (viewing: Viewing) => string | undefined;
  lookup: (viewing: Viewing) => void;
}) {
  const today = getCurrentDateInAmsterdam();
  const [date, setDate] = useState(() => viewings.find(entry => entry.date <= today)?.date ?? today);
  const [period, setPeriod] = useState<ViewingPeriod>('Year');
  const {selected, buckets} = viewingActivity(viewings, period, date);
  const summary = viewingSummary(selected);
  const year = date.slice(0, 4);
  const years = Array.from(new Set([year, today.slice(0, 4), ...viewings.map(viewing => viewing.date.slice(0, 4))])).sort().reverse();
  const runtimeLabel = summary.withRuntime ? formatDuration(summary.runtime) : '—';
  const metrics = [
    {label:'Films', value:summary.films, icon:Film},
    {label:'Visits', value:summary.visits, icon:Ticket},
    {label:'Time watched', value:runtimeLabel, icon:Clock3},
    {label:'Cinemas', value:summary.cinemas.length, icon:MapPin},
    {label:'Double bills', value:summary.doubleBills, icon:Clapperboard},
    {label:'Avg. rating', value:summary.averageRating?.toFixed(1) ?? '—', icon:Star},
  ];
  const peak = Math.max(1, ...buckets.map(bucket => bucket.visits));
  const weekdayPeak = Math.max(1, ...summary.weekdays);
  const ratingPeak = Math.max(1, ...summary.ratings);
  const activeStart = viewingPeriodStart(period, date);
  const title = viewingPeriodTitle(period, date);
  const chooseDate = (value: string) => setDate(value > today ? today : value);

  return <section className="cc-viewing-recap" aria-label="Year in cinema">
    <header className="cc-recap-hero">
      <h2>{period} in cinema</h2>
      <div className="cc-recap-controls">
        <div className="cc-recap-periods" role="group" aria-label="Statistics period">
          {viewingPeriods.map(option => <button type="button" key={option} aria-pressed={period === option} onClick={() => setPeriod(option)}>{option}</button>)}
        </div>
        <div className="cc-recap-date-picker">
          <button className="cc-diary-icon-button" aria-label={`Previous ${period.toLowerCase()}`}
            onClick={() => setDate(stepViewingPeriod(period, date, -1))}><ChevronLeft size={18}/></button>
          {(period === 'Year' || period === 'Month') && <select aria-label="Year" value={year}
            onChange={event => chooseDate(`${event.currentTarget.value}-${date.slice(5, 7)}-01`)}>
            {years.map(option => <option key={option}>{option}</option>)}
          </select>}
          {period === 'Month' && <select aria-label="Month" value={date.slice(5, 7)}
            onChange={event => chooseDate(`${year}-${event.currentTarget.value}-01`)}>
            {Array.from({length:year === today.slice(0, 4) ? Number(today.slice(5, 7)) : 12}, (_, index) => {
              const month = String(index + 1).padStart(2, '0');
              return <option key={month} value={month}>{formatViewingDate(`${year}-${month}-01`, {month:'long'})}</option>;
            })}
          </select>}
          {(period === 'Week' || period === 'Day') && <input type="date" aria-label={period === 'Week' ? 'Date within week' : 'Viewing date'}
            max={today} value={date} onChange={event => {if (event.currentTarget.value) chooseDate(event.currentTarget.value);}}/>}
          <button className="cc-diary-icon-button" aria-label={`Next ${period.toLowerCase()}`}
            disabled={activeStart >= viewingPeriodStart(period, today)}
            onClick={() => chooseDate(stepViewingPeriod(period, date, 1))}><ChevronRight size={18}/></button>
        </div>
      </div>
      <h3 className="cc-recap-range" aria-live="polite"><CalendarDays size={15}/>{title}</h3>
      <dl className="cc-diary-summary">
        {metrics.map(({label, value, icon: Icon}) => <div key={label}>
          <dt><Icon size={16} strokeWidth={1.65}/>{label}</dt><dd>{value}</dd>
        </div>)}
      </dl>
    </header>

    {summary.visits ? <>
      {summary.withRuntime < summary.visits && <p className="cc-recap-note">Runtime recorded for {summary.withRuntime} of {summary.visits} visits.</p>}
      <div className="cc-recap-feature-grid">
        <section className="cc-recap-panel cc-recap-activity">
          {period === 'Day' ? <>
            <h3>Screenings that day</h3>
            <ol className="cc-recap-day-list">{[...selected].reverse().map(viewing => <li key={viewing.id}>
              <DiaryPoster viewing={viewing} source={posterFor(viewing)} onLookup={lookup}/>
              <span><strong>{viewing.title}</strong><small>{[viewing.time, viewing.cinema, viewing.city].filter(Boolean).join(' · ')}</small></span>
              {viewing.rating != null && <span className="cc-diary-score"><Star size={13} fill="currentColor"/>{viewing.rating}<small>/5</small></span>}
            </li>)}</ol>
          </> : <>
            <h3>{chartTitle[period]}</h3>
            <ol className={`cc-diary-chart cc-diary-chart-${period.toLowerCase()}`} aria-label={chartTitle[period]}
              style={{gridTemplateColumns:`repeat(${buckets.length}, minmax(0, 1fr))`}}>
              {buckets.map(bucket => <li key={bucket.start} aria-label={`${bucket.label} ${bucket.visits} visits`}>
                <button className={bucket.visits === peak ? 'is-peak' : undefined}
                  aria-label={`${bucket.label}, ${visitLabel(bucket.visits)}. View ${nextPeriod[period].toLowerCase()}`}
                  disabled={bucket.start > today}
                  onClick={() => {
                    const next = nextPeriod[period];
                    const start = viewingPeriodStart(next, bucket.start);
                    const latest = selected.find(entry => viewingPeriodStart(next, entry.date) === start);
                    setDate(latest?.date ?? bucket.start);
                    setPeriod(next);
                  }}>
                  <span className="cc-chart-column" aria-hidden="true">
                    <span className="cc-chart-bar" style={{height:`${bucket.visits / peak * 80}%`}}><strong>{bucket.visits}</strong></span>
                  </span>
                  <span className="cc-chart-label">{bucket.label}</span>
                </button>
              </li>)}
            </ol>
          </>}
        </section>

        <section className="cc-recap-panel cc-recap-rhythm">
          <h3>Viewing habits</h3>
          <dl>
            <div><dt>Days at the cinema</dt><dd>{summary.cinemaDays}</dd></div>
            <div><dt>Repeat visits</dt><dd>{summary.visits - summary.films}</dd></div>
            <div><dt>Average runtime</dt><dd>{summary.withRuntime ? formatDuration(Math.round(summary.runtime / summary.withRuntime)) : '—'}</dd></div>
          </dl>
          {period !== 'Day' && <ol className="cc-recap-weekdays" aria-label="Visits by weekday">
            {weekdays.map((day, index) => <li key={day} title={`${day}: ${visitLabel(summary.weekdays[index])}`} aria-label={`${day}: ${visitLabel(summary.weekdays[index])}`}>
              <small>{summary.weekdays[index]}</small>
              <span className="cc-recap-weekday-bar" aria-hidden="true"><span style={{height:`${summary.weekdays[index] / weekdayPeak * 100}%`}}/></span>
              <span>{day}</span>
            </li>)}
          </ol>}
        </section>
      </div>

      <div className="cc-diary-rankings">
        <Rankings label="Most visited cinemas" values={summary.cinemas} icon={MapPin}/>
        <Rankings label="Audio languages" values={summary.languages} icon={Languages}/>
        <Rankings label="Directors" values={summary.directors} icon={Clapperboard}/>
        <Rankings label="Start times" values={summary.startTimes} icon={Clock3}/>
        <Rankings label="Production countries" values={summary.countries} icon={Globe2}/>
        {summary.averageRating !== null && <section className="cc-recap-panel cc-recap-ratings">
          <div className="cc-recap-rating-average">
            <h3><Star size={19} strokeWidth={1.7}/> Ratings</h3>
            <p><strong>{summary.averageRating.toFixed(1)}</strong><span> / 5</span></p>
            <small>{summary.rated} rated {summary.rated === 1 ? 'visit' : 'visits'}</small>
          </div>
          <ol aria-label="Rating distribution">
            {summary.ratings.map((total, index) => {
              if (index === 0 && total === 0) return null;
              const label = index === 0 ? '0.5' : index === 5 ? '5' : `${index}–${index + 0.5}`;
              return <li key={index} aria-label={`${label} stars, ${visitLabel(total)}`}>
                <span>{label}</span>
                <span className="cc-recap-track" aria-hidden="true"><span style={{width:`${total / ratingPeak * 100}%`}}/></span>
                <strong>{total}</strong>
              </li>;
            })}
          </ol>
        </section>}
      </div>
    </> : <div className="cc-diary-empty">
      <CalendarDays size={28} strokeWidth={1.4}/><h3>No visits in this period</h3>
      <p>Choose another {period.toLowerCase()} to see your cinema activity.</p>
    </div>}

  </section>;
}
