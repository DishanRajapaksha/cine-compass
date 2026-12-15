import React, { useContext } from 'react';
import { defaultCinemaPreference, leaveBy } from '../lib/cinemaPreferences';
import { amsterdamDate, dateLabel, screeningTime } from '../lib/schedule';
import { CinemaProfileContext } from './CinemaProfileContext';

type Props = {
  id: string;
  name: string;
  city: string;
  start: string;
  showCity?: boolean;
};

export default function CinemaScreeningInfo({ id, name, city, start, showCity = true }: Props) {
  const context = useContext(CinemaProfileContext);
  const preferences = context?.preferences[id] ?? defaultCinemaPreference;
  const departure = leaveBy(start, preferences);
  return <>
    {context
      ? <button className="cc-cinema-name" type="button" onClick={() => context.open({id, name, city})}>{name}</button>
      : <strong className="cc-cinema-name">{name}</strong>}
    {showCity && <span>{city}</span>}
    {departure && Date.parse(start) > Date.now() && <small>Leave by {screeningTime(departure)}
      {amsterdamDate(departure) !== amsterdamDate(start) && ` · ${dateLabel(amsterdamDate(departure))}`}
    </small>}
  </>;
}
