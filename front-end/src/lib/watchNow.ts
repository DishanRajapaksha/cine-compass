import { CinemaPreferences, defaultCinemaPreference, leaveBy } from './cinemaPreferences';
import { Screening } from './schedule';

type Options = {
  now: number;
  fallbackJourney: number;
  withinHours: number;
  cinemas: CinemaPreferences;
  watchlist: Set<string>;
};

export function watchNowShortlist(screenings: Screening[], options: Options) {
  const candidates = screenings.flatMap(screening => {
    const start = Date.parse(screening.showtime.startDate);
    if (start < options.now || start > options.now + options.withinHours * 3_600_000) return [];
    const cinema = options.cinemas[screening.showtime.theaterId] ?? defaultCinemaPreference;
    const departure = leaveBy(screening.showtime.startDate, cinema, options.fallbackJourney);
    if (!departure || Date.parse(departure) < options.now) return [];
    return [{
      screening, departure, start, preferred:cinema.preferred,
      watchlisted:options.watchlist.has(screening.movie.id),
      estimatedJourney:cinema.journeyMinutes === null,
    }];
  });
  return candidates.sort((a,b) => Number(b.preferred) - Number(a.preferred) ||
    Number(b.watchlisted) - Number(a.watchlisted) || a.start - b.start);
}
