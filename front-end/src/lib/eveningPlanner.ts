import { amsterdamDate, Screening } from './schedule';

export type PlanDirection = 'before' | 'after';
export type TravelTimes = { from: string; to: string; minutes: number }[];

export type PlannerPreferences = {
  buffer: number;
  sameCinemaBuffer: number;
  maxWait: number | null;
  routes: TravelTimes;
  hideUnavailable: boolean;
  hideSameMovie: boolean;
};

export function plannerPreferences(raw: Record<string, unknown>): PlannerPreferences {
  const minutes = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(600, Math.max(0, value)) : fallback;
  const buffer = minutes(raw.bufferMinutes, 15);
  const routes = Array.isArray(raw.routes) ? raw.routes.filter(route =>
    typeof route?.from === 'string' && typeof route.to === 'string' && route.from !== route.to &&
    typeof route.minutes === 'number' && Number.isFinite(route.minutes)
  ).map(route => ({...route, minutes: minutes(route.minutes, buffer)})) : [];
  return {
    buffer,
    sameCinemaBuffer: minutes(raw.sameCinemaBuffer, Math.min(buffer, 5)),
    maxWait: typeof raw.maxWait === 'number' ? minutes(raw.maxWait, 120) : null,
    routes,
    hideUnavailable: raw.availabilityMode !== 'highlight',
    hideSameMovie: raw.hideSameMovie !== false,
  };
}

export function transferMinutes(first: Screening, second: Screening, prefs: PlannerPreferences) {
  const from = first.showtime.theaterId;
  const to = second.showtime.theaterId;
  if (from === to) return prefs.sameCinemaBuffer;
  return prefs.routes.find(route => route.from === from && route.to === to)?.minutes ?? prefs.buffer;
}

function hasFinish(screening: Screening) {
  return Date.parse(screening.showtime.endDate) > Date.parse(screening.showtime.startDate);
}

export function screeningGap(first: Screening, second: Screening, prefs: PlannerPreferences) {
  if (first.showtime.id === second.showtime.id || !hasFinish(first) || !hasFinish(second)) return null;
  const interval = (Date.parse(second.showtime.startDate) - Date.parse(first.showtime.endDate)) / 60000;
  const travel = transferMinutes(first, second, prefs);
  const wait = interval - travel;
  if (wait < 0 || (prefs.maxWait !== null && wait > prefs.maxWait)) return null;
  return { interval, travel, wait };
}

export type DoubleBill = {
  first: Screening;
  second: Screening;
  gap: NonNullable<ReturnType<typeof screeningGap>>;
  savedFilms: number;
};

export function findDoubleBills(screenings: Screening[], prefs: PlannerPreferences, watchlist: Set<string>, now = Date.now()) {
  const days = new Map<string, Screening[]>();
  for (const screening of screenings) {
    if (!hasFinish(screening) || Date.parse(screening.showtime.startDate) < now) continue;
    const day = amsterdamDate(screening.showtime.startDate);
    const items = days.get(day) ?? [];
    items.push(screening);
    days.set(day, items);
  }
  const pairs: DoubleBill[] = [];
  for (const day of Array.from(days.values())) {
    day.sort((a, b) => Date.parse(a.showtime.startDate) - Date.parse(b.showtime.startDate));
    for (let i = 0; i < day.length; i++) {
      const first = day[i];
      for (let j = i + 1; j < day.length; j++) {
        const second = day[j];
        if (first.movie.id === second.movie.id) continue;
        const gap = screeningGap(first, second, prefs);
        if (gap) pairs.push({first, second, gap,
          savedFilms: Number(watchlist.has(first.movie.id)) + Number(watchlist.has(second.movie.id))});
      }
    }
  }
  return pairs.sort((a, b) => b.savedFilms - a.savedFilms || a.gap.wait - b.gap.wait ||
    Date.parse(a.second.showtime.endDate) - Date.parse(b.second.showtime.endDate));
}
