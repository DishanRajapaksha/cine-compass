import { shiftDate } from './schedule';
import { filmIdentity, Viewing, viewingLanguages } from './viewingDiary';

export const viewingPeriods = ['Year', 'Month', 'Week', 'Day'] as const;
export type ViewingPeriod = typeof viewingPeriods[number];

export const isoDate = (date: Date) => date.toISOString().slice(0, 10);
const calendarDate = (date: string) => new Date(`${date}T12:00:00Z`);
const firstOfMonth = (date: string) => `${date.slice(0, 7)}-01`;
const weekday = (date: string) => (calendarDate(date).getUTCDay() + 6) % 7;

const dateFormats = new Map<string, Intl.DateTimeFormat>();

export function formatViewingDate(date: string, options: Intl.DateTimeFormatOptions, end?: string) {
  const key = JSON.stringify(options);
  let formatter = dateFormats.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {...options, timeZone:'UTC'});
    dateFormats.set(key, formatter);
  }
  return end ? formatter.formatRange(calendarDate(date), calendarDate(end)) : formatter.format(calendarDate(date));
}

function moveMonths(first: string, amount: number) {
  const date = calendarDate(first);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return isoDate(date);
}

export function viewingPeriodStart(period: ViewingPeriod, date: string) {
  switch (period) {
    case 'Year': return `${date.slice(0, 4)}-01-01`;
    case 'Month': return firstOfMonth(date);
    case 'Week': return shiftDate(date, -weekday(date));
    case 'Day': return date;
  }
}

export function stepViewingPeriod(period: ViewingPeriod, date: string, amount: number) {
  const start = viewingPeriodStart(period, date);
  switch (period) {
    case 'Year': return moveMonths(start, amount * 12);
    case 'Month': return moveMonths(start, amount);
    case 'Week': return shiftDate(start, amount * 7);
    case 'Day': return shiftDate(start, amount);
  }
}

export function viewingPeriodTitle(period: ViewingPeriod, date: string) {
  if (period === 'Year') return `${date.slice(0, 4)} in cinema`;
  if (period === 'Month') return formatViewingDate(date, {month:'long', year:'numeric'});
  if (period === 'Day') return formatViewingDate(date, {day:'numeric', month:'long', year:'numeric'});
  const start = viewingPeriodStart(period, date);
  return formatViewingDate(start, {day:'numeric', month:'short', year:'numeric'}, shiftDate(start, 6));
}

export function viewingActivity(viewings: Viewing[], period: ViewingPeriod, date: string) {
  const start = viewingPeriodStart(period, date);
  const end = stepViewingPeriod(period, date, 1);
  const selected = viewings.filter(viewing => viewing.date >= start && viewing.date < end);
  const buckets: {start: string; label: string; visits: number}[] = [];
  if (period === 'Day') return {selected, buckets};

  for (let from = start; from < end;) {
    const next = period === 'Year' ? moveMonths(from, 1)
      : period === 'Month' ? shiftDate(from, 7 - weekday(from)) : shiftDate(from, 1);
    const until = next < end ? next : end;
    const last = shiftDate(until, -1);
    const label = period === 'Year' ? formatViewingDate(from, {month:'short'}).slice(0, 3)
      : period === 'Week' ? formatViewingDate(from, {weekday:'short'})
      : from === last ? String(Number(from.slice(8))) : `${Number(from.slice(8))}–${Number(last.slice(8))}`;
    buckets.push({start:from, label, visits:selected.filter(viewing => viewing.date >= from && viewing.date < until).length});
    from = until;
  }
  return {selected, buckets};
}

export function viewingSummary(viewings: Viewing[]) {
  const films = new Set(viewings.map(filmIdentity));
  const cinemas = new Map<string, {name: string; count: number}>();
  const languages = new Map<string, number>();
  const directors = new Map<string, number>();
  const countries = new Map<string, number>();
  const startTimes = new Map<string, number>();
  const days = new Map<string, number>();
  const weekdays = Array<number>(7).fill(0);
  const ratings = Array<number>(6).fill(0);
  let ratingTotal = 0;
  let rated = 0;
  let runtime = 0;
  let withRuntime = 0;

  const count = (map: Map<string, number>, values: string[]) => {
    for (const value of Array.from(new Set(values.filter(Boolean)))) map.set(value, (map.get(value) ?? 0) + 1);
  };
  const split = (value: string) => value.split(',').map(item => item.trim());

  for (const viewing of viewings) {
    const name = viewing.cinema?.trim();
    if (name) {
      const key = JSON.stringify([name.toLowerCase(), viewing.city?.trim().toLowerCase() ?? '']);
      cinemas.set(key, {name, count:(cinemas.get(key)?.count ?? 0) + 1});
    }
    count(languages, viewingLanguages(viewing.languages ?? ''));
    count(directors, split(viewing.directors ?? ''));
    count(countries, split(viewing.country ?? ''));
    if (viewing.time) {
      const hour = Number(viewing.time.split(':')[0]);
      count(startTimes, [hour < 12 ? 'Before noon' : hour < 15 ? '12:00 – 14:59'
        : hour < 18 ? '15:00 – 17:59' : hour < 21 ? '18:00 – 20:59' : '21:00 onwards']);
    }
    count(days, [viewing.date]);
    weekdays[weekday(viewing.date)]++;
    if (viewing.rating != null && viewing.rating >= 0.5 && viewing.rating <= 5) {
      ratings[Math.floor(viewing.rating)]++;
      ratingTotal += viewing.rating;
      rated++;
    }
    if (viewing.runtime != null && viewing.runtime > 0) {
      runtime += viewing.runtime;
      withRuntime++;
    }
  }

  const ranked = (entries: [string, number][]) => entries
    .sort(([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB));
  const rankedCinemas = Array.from(cinemas.values(), ({name, count}): [string, number] => [name, count]);
  return {
    films:films.size, visits:viewings.length, runtime, withRuntime, rated, ratings,
    averageRating:rated ? ratingTotal / rated : null,
    cinemas:ranked(rankedCinemas), languages:ranked(Array.from(languages)),
    directors:ranked(Array.from(directors)), countries:ranked(Array.from(countries)),
    cinemaDays:days.size, weekdays, startTimes:ranked(Array.from(startTimes)),
    doubleBills:Array.from(days.values()).filter(visits => visits === 2).length,
  };
}
