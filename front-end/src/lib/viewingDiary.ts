import type { SavedFilm, SavedShowtime } from '../types/Movie';
import { Screening, amsterdamDate, languageName, screeningTime } from './schedule';
import { getCurrentDateInAmsterdam } from './utils';

export type Viewing = {
  id: string;
  filmId: string;
  releaseYear?: number;
  posterPath?: string;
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

export function fromFilm(film: SavedFilm): Viewing {
  return {
    ...newViewing(), title:film.title, filmId:film.id, releaseYear:film.year,
    posterPath:film.posterPath, runtime:film.duration ?? null,
    directors:film.directors?.join(', ') ?? '', languages:film.spokenLanguages?.join(', ') ?? '',
  };
}

export function screeningRecord({movie, showtime}: Screening): SavedShowtime {
  return {
    movieId:movie.id, movieTitle:movie.title, posterPath:movie.poster_path, showtimeId:showtime.id,
    startDate:showtime.startDate, endDate:showtime.endDate, theaterId:showtime.theaterId,
    runtime:movie.duration || undefined, audio:showtime.languageVersion || movie.spokenLanguages.join(', '),
    subtitles:showtime.subtitles, directors:movie.directors, releaseYear:movie.releaseYear || undefined,
    theaterName:showtime.theaterName, theaterCity:showtime.theaterCity, ticketingUrl:showtime.ticketingUrl,
  };
}

export function fromScreening(screening: SavedShowtime): Viewing {
  const duration = Math.round((Date.parse(screening.endDate) - Date.parse(screening.startDate)) / 60000);
  return {
    ...newViewing(), releaseYear:screening.releaseYear, filmId:screening.movieId, title:screening.movieTitle, posterPath:screening.posterPath,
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
  return b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '');
}

export const filmIdentity = (viewing: Viewing) => viewing.filmId || JSON.stringify([viewing.title.trim().toLocaleLowerCase(), viewing.releaseYear]);

export const viewingLanguages = (value: string) => Array.from(new Set(value.split(',')
  .map(item => item.trim()).filter(Boolean)
  .map(item => /^[a-z]{2,3}(?:[-_][a-z]{2})?$/i.test(item) ? languageName(item) : item)));

export function groupViewingsByMonth(viewings: Viewing[]) {
  const months = new Map<string, Viewing[]>();
  for (const viewing of viewings) {
    const month = viewing.date.slice(0, 7);
    const entries = months.get(month);
    if (entries) entries.push(viewing);
    else months.set(month, [viewing]);
  }
  return months;
}
