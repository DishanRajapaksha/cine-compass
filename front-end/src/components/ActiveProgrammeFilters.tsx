import React from 'react';
import { X } from 'lucide-react';
import { City, MovieFilters, MovieList } from '../types/Movie';
import { dateLabel, languageName } from '../lib/schedule';
import { getCurrentDateInAmsterdam } from '../lib/utils';

type Props = {
  filters: MovieFilters;
  query: string;
  cities: City[];
  lists: MovieList[];
  listIds: string[];
  onChange: (patch: Partial<MovieFilters>) => void;
  clearQuery: () => void;
  clearDates: () => void;
};

export default function ActiveProgrammeFilters({ filters, query, cities, lists, listIds, onChange, clearQuery, clearDates }: Props) {
  const chips: {id: string; label: string; clear: () => void}[] = [];
  const add = (id: string, label: string, clear: () => void) => chips.push({id, label, clear});
  if (query.trim()) add('search', `Search “${query.trim()}”`, clearQuery);
  if (filters.selectedCity) add('city', filters.selectedCity, () => onChange({selectedCity:null}));
  for (const id of filters.selectedTheaters) {
    const cinema = cities.flatMap(city => city.theaters).find(theater => theater.id === id);
    add(`cinema-${id}`, cinema?.name ?? id, () => onChange({selectedTheaters:filters.selectedTheaters.filter(value => value !== id)}));
  }
  const today = getCurrentDateInAmsterdam();
  const hasCustomDates = (filters.startDate || filters.endDate) &&
    (filters.startDate !== today || filters.endDate !== today);
  if (hasCustomDates) {
    const dates = [filters.startDate, filters.endDate === filters.startDate ? null : filters.endDate]
      .filter((date): date is string => Boolean(date)).map(dateLabel);
    add('date', dates.join(' – '), clearDates);
  }
  if (filters.startTime) add('start', `Starts after ${filters.startTime}`, () => onChange({startTime:null}));
  if (filters.endTime && filters.endTime !== '23:59') add('end', `Starts before ${filters.endTime}`, () => onChange({endTime:null}));
  if (filters.finishBefore) add('finish', `Finishes by ${filters.finishBefore}`, () => onChange({finishBefore:null}));
  for (const code of filters.selectedSpokenLanguages) {
    add(`audio-${code}`, `${languageName(code)} audio`, () => onChange({
      selectedSpokenLanguages:filters.selectedSpokenLanguages.filter(value => value !== code),
    }));
  }
  for (const code of filters.selectedSubtitleLanguages) {
    add(`subs-${code}`, `${languageName(code)} subtitles`, () => onChange({
      selectedSubtitleLanguages:filters.selectedSubtitleLanguages.filter(value => value !== code),
    }));
  }
  for (const special of filters.selectedSpecials) {
    add(`special-${special}`, special, () => onChange({selectedSpecials:filters.selectedSpecials.filter(value => value !== special)}));
  }
  for (const list of lists.filter(list => listIds.includes(list.id))) {
    add(`list-${list.id}`, list.name, () => onChange({watchlistOnly:false, movieListIds:listIds.filter(id => id !== list.id)}));
  }
  return chips.length ? <ul className="cc-filter-chips" aria-label="Active filters">
    {chips.map(chip => <li key={chip.id}>
      <button type="button" aria-label={`Remove filter ${chip.label}`} onClick={chip.clear}>{chip.label} <X size={13} aria-hidden="true"/></button>
    </li>)}
  </ul> : null;
}
