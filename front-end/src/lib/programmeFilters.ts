import { MovieFilters } from '../types/Movie';
import { shiftDate } from './schedule';

export function isProgrammeDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value &&
    value >= '0002-01-01' && value <= '9998-12-31';
}

export const validFilters = (value: unknown): value is MovieFilters => {
  if (!value || typeof value !== 'object') return false;
  const f = value as MovieFilters;
  if (f.finishBefore != null && (typeof f.finishBefore !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(f.finishBefore))) return false;
  if (f.movieListIds !== undefined && (!Array.isArray(f.movieListIds) || !f.movieListIds.every(id => typeof id === 'string'))) return false;
  if (f.watchlistOnly !== undefined && typeof f.watchlistOnly !== 'boolean') return false;
  if (f.languageMatchMode !== undefined && f.languageMatchMode !== 'any' && f.languageMatchMode !== 'all') return false;
  if (f.selectedCity !== null && typeof f.selectedCity !== 'string') return false;
  const selections = [f.selectedTheaters, f.selectedSubtitleLanguages, f.selectedSpokenLanguages, f.selectedSpecials];
  if (!selections.every(values => Array.isArray(values) && values.every(value => typeof value === 'string'))) return false;
  const dates = [f.startDate, f.endDate];
  const times = [f.startTime, f.endTime];
  return dates.every(value => value === null || isProgrammeDate(value)) &&
    times.every(value => value === null || (typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)));
};

export const relativeDates = {
  today: 'Today',
  tomorrow: 'Tomorrow',
  weekend: 'This weekend',
  nextWeek: 'Next week',
  next30: 'Next 30 days',
} as const;

export type RelativeDates = keyof typeof relativeDates;

export function isRelativeDate(value: unknown): value is RelativeDates {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(relativeDates, value);
}

export function programmeDates(period: RelativeDates, today: string) {
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  switch (period) {
    case 'today': return {startDate: today, endDate: today};
    case 'tomorrow': {
      const tomorrow = shiftDate(today, 1);
      return {startDate: tomorrow, endDate: tomorrow};
    }
    case 'weekend': return {
      startDate: weekday >= 1 && weekday < 5 ? shiftDate(today, 5 - weekday) : today,
      endDate: shiftDate(today, (7 - weekday) % 7),
    };
    case 'nextWeek': {
      const monday = (8 - weekday) % 7 || 7;
      return {startDate: shiftDate(today, monday), endDate: shiftDate(today, monday + 6)};
    }
    case 'next30': return {startDate: today, endDate: shiftDate(today, 29)};
  }
}

export type ProgrammePreset = {
  name: string;
  filters: MovieFilters;
  query: string;
  period: RelativeDates | 'fixed';
};

export function validPresets(value: unknown): value is ProgrammePreset[] {
  return Array.isArray(value) && value.every(preset =>
    typeof preset?.name === 'string' && preset.name.trim() &&
    typeof preset.query === 'string' && validFilters(preset.filters) &&
    (preset.period === 'fixed' || isRelativeDate(preset.period))
  );
}
