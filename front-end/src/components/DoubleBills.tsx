import React, { useState } from 'react';
import { DoubleBill } from '../lib/eveningPlanner';
import { amsterdamDate, dateLabel, Screening, screeningTime } from '../lib/schedule';

export default function DoubleBills({ pairs, onDetails }: { pairs: DoubleBill[]; onDetails: (screening: Screening) => void }) {
  const [limit, setLimit] = useState(10);
  return <section className="cc-double-bills" aria-label="Double bills">
    {pairs.length ? <>
      <p>{pairs.length} compatible {pairs.length === 1 ? 'pair' : 'pairs'}. Sorted by watchlist films, then shortest wait.</p>
      <ol>{pairs.slice(0, limit).map(({ first, second, gap }) =>
        <li key={JSON.stringify([first.showtime.id, second.showtime.id])}>
          <strong>{dateLabel(amsterdamDate(first.showtime.startDate))}</strong>
          {[first, second].map(screening => <div key={screening.showtime.id}>
            {screeningTime(screening.showtime.startDate)}–{screeningTime(screening.showtime.endDate)}
            {' · '}<button className="cc-text-button" onClick={() => onDetails(screening)}>{screening.movie.title}</button>
            {' · '}{screening.showtime.theaterName}
          </div>)}
          <small>{Math.round(gap.interval)} min between screenings · {gap.travel} min travel or buffer · {Math.round(gap.wait)} min wait</small>
        </li>
      )}</ol>
      {limit < pairs.length && <button className="cc-text-button" onClick={() => setLimit(value => value + 10)}>Show more pairs</button>}
    </> : <p>No compatible pairs in this programme. Try widening the date range or adjusting travel and waiting times.</p>}
  </section>;
}
