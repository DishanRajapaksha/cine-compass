import type { SavedShowtime } from '../types/Movie';
import { amsterdamDate, screeningTime } from './schedule';
import { getCurrentDateInAmsterdam } from './utils';

export type Viewing = {
  id: string;
  filmId: string;
  title: string;
  screeningId: string;
  date: string;
  time: string;
  cinemaId: string;
  cinema: string;
  city: string;
  auditorium: string;
  languages: string;
  subtitles: string;
  directors: string;
  country: string;
  runtime: number | null;
  rating: number | null;
  review: string;
};

export const newViewing = (): Viewing => ({
  id:'', filmId:'', title:'', screeningId:'', date:getCurrentDateInAmsterdam(), time:'',
  cinemaId:'', cinema:'', city:'', auditorium:'', languages:'', subtitles:'',
  directors:'', country:'', runtime:null, rating:null, review:'',
});

export function fromScreening(screening: SavedShowtime): Viewing {
  const duration = Math.round((Date.parse(screening.endDate) - Date.parse(screening.startDate)) / 60000);
  return {
    ...newViewing(), filmId:screening.movieId, title:screening.movieTitle,
    screeningId:screening.showtimeId, date:amsterdamDate(screening.startDate), time:screeningTime(screening.startDate),
    cinemaId:screening.theaterId, cinema:screening.theaterName, city:screening.theaterCity,
    languages:screening.audio ?? '', subtitles:screening.subtitles ?? '', directors:screening.directors?.join(', ') ?? '',
    auditorium:screening.auditorium ?? '', runtime:screening.runtime ?? (duration > 0 ? duration : null),
  };
}

export const isViewingDiary = (value: unknown): value is Viewing[] =>
  Array.isArray(value) && value.every(viewing => viewing &&
    typeof viewing.id === 'string' && typeof viewing.title === 'string' && typeof viewing.date === 'string');

export const sameViewing = (record: Viewing, draft: Viewing) =>
  Boolean(record.id === draft.id || (draft.screeningId && draft.screeningId === record.screeningId));

export function compareViewings(a: Viewing, b: Viewing) {
  return b.date.localeCompare(a.date) || b.time.localeCompare(a.time);
}

export function viewingSummary(viewings: Viewing[], year: number) {
  const selected = viewings.filter(viewing => Number(viewing.date.slice(0, 4)) === year);
  const films = new Set(selected.map(viewing => viewing.filmId || viewing.title.trim().toLocaleLowerCase()));
  const months = Array<number>(12).fill(0);
  const cinemas = new Map<string, number>();
  const languages = new Map<string, number>();
  const directors = new Map<string, number>();
  const countries = new Map<string, number>();
  const days = new Map<string, number>();
  const count = (map: Map<string, number>, values: string) => {
    const distinct = new Set(values.split(',').map(value => value.trim()).filter(Boolean));
    for (const value of Array.from(distinct)) map.set(value, (map.get(value) ?? 0) + 1);
  };
  for (const viewing of selected) {
    const month = Number(viewing.date.slice(5, 7)) - 1;
    if (month >= 0 && month < months.length) months[month]++;
    count(cinemas, viewing.cinema);
    count(languages, viewing.languages);
    count(directors, viewing.directors);
    count(countries, viewing.country);
    count(days, viewing.date);
  }
  const ranked = (map: Map<string, number>) => Array.from(map.entries())
    .sort(([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB));
  return {
    films:films.size, visits:selected.length, months,
    runtime:selected.reduce((minutes, viewing) => minutes + (viewing.runtime ?? 0), 0),
    withRuntime:selected.filter(viewing => viewing.runtime !== null).length,
    cinemas:ranked(cinemas), languages:ranked(languages), directors:ranked(directors), countries:ranked(countries),
    doubleBills:Array.from(days.values()).filter(visits => visits === 2).length,
  };
}
