import { findDoubleBills, plannerPreferences, screeningGap } from './eveningPlanner';
import { Screening } from './schedule';

function screening(id: string, start: string, end: string, cinema: string, movieId = id): Screening {
  return {
    movie: {id: movieId} as Screening['movie'],
    showtime: {id, theaterId: cinema, startDate: `2026-12-15T${start}:00Z`,
      endDate: `2026-12-15T${end}:00Z`} as Screening['showtime'],
  };
}

test('uses the same-cinema buffer or a directed route, and caps waiting after travel', () => {
  const prefs = plannerPreferences({bufferMinutes: 15, sameCinemaBuffer: 5, maxWait: 15,
    routes: [{from: 'eye', to: 'lab', minutes: 25}]});
  const first = screening('first', '16:00', '18:00', 'eye');
  expect(screeningGap(first, screening('same', '18:05', '20:00', 'eye'), prefs))
    .toEqual({interval: 5, travel: 5, wait: 0});
  expect(screeningGap(first, screening('tight', '18:20', '20:00', 'lab'), prefs)).toBeNull();
  expect(screeningGap(first, screening('late', '18:41', '20:00', 'lab'), prefs)).toBeNull();
  expect(screeningGap(screening('reverse', '16:00', '18:00', 'lab'),
    screening('later', '18:15', '20:00', 'eye'), prefs))
    .toEqual({interval: 15, travel: 15, wait: 0});
});

test('finds distinct-film double bills and puts watchlist films first', () => {
  const first = screening('first', '16:00', '18:00', 'eye');
  const repeat = screening('repeat', '18:05', '20:00', 'eye', 'first');
  const second = screening('second', '18:05', '20:00', 'eye');
  const watchedLater = screening('watchlist', '18:15', '20:00', 'eye');
  const pairs = findDoubleBills([watchedLater, second, repeat, first], plannerPreferences({}),
    new Set(['watchlist']), Date.parse('2026-12-15T15:00:00Z'));
  expect(pairs.map(({first, second}) => [first.showtime.id, second.showtime.id]))
    .toEqual([['first', 'watchlist'], ['first', 'second']]);
});
