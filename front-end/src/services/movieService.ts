import { City, Movie, MovieFilters, MovieResponse } from '../types/Movie';

const API = '/api/cineville';

export type FilmSearchPage = { results: Movie[]; nextCursor: string | null };

function screeningParams(filters?: MovieFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (!filters) return params;

  const fields = {
    city: filters.selectedCity,
    startDate: filters.startDate,
    endDate: filters.endDate,
    startTime: filters.startTime,
    endTime: filters.endTime
  };
  Object.entries(fields).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });

  const lists = {
    cinema: filters.selectedTheaters,
    language: filters.selectedSpokenLanguages,
    subtitle: filters.selectedSubtitleLanguages,
    special: filters.selectedSpecials
  };
  Object.entries(lists).forEach(([key, values]) => {
    values.forEach(value => params.append(key, value));
  });
  return params;
}

async function read<T>(path: string, params = new URLSearchParams(), signal?: AbortSignal): Promise<T> {
  const query = params.toString();
  const response = await fetch(`${API}${path}${query ? `?${query}` : ''}`, signal ? { signal } : undefined);
  if (!response.ok) throw new Error(`Cineville request failed with ${response.status}`);
  return response.json() as Promise<T>;
}

export const movieService = {
  getNowShowingMovies: (city: string | null): Promise<Movie[]> =>
    read('/now-showing', new URLSearchParams(city ? { city } : {})),

  getUpcomingMovies: (): Promise<Movie[]> => read('/upcoming-films'),

  getAvailableLanguages: async (): Promise<{ subtitleLanguages: string[] }> => ({
    subtitleLanguages: ['en']
  }),

  getAvailableSpecials: (filters?: MovieFilters): Promise<{ specials: string[] }> =>
    read('/specials', screeningParams(filters)),

  getTheaters: (): Promise<City[]> => read('/cinemas'),

  getPopularMovies: (filters?: MovieFilters, includePosterless = false): Promise<MovieResponse> => {
    const params = screeningParams(filters);
    if (includePosterless) params.set('includePosterless', 'true');
    return read('/screenings', params);
  },

  async getWatchlistAvailability(filmIds: string[], city: string | null, signal?: AbortSignal): Promise<Record<string, string | null>> {
    const availability: Record<string, string | null> = Object.create(null);
    // Batch requests to fit typical reverse proxy URL limits.
    for (let offset = 0; offset < filmIds.length; offset += 75) {
      const params = new URLSearchParams(city ? {city} : {});
      for (const id of filmIds.slice(offset, offset + 75)) params.append('filmId', id);
      Object.assign(availability, await read<Record<string, string | null>>('/watchlist-availability', params, signal));
    }
    return availability;
  },

  getFilm: (movieId: string, signal?: AbortSignal): Promise<Movie> =>
    read(`/films/${encodeURIComponent(movieId)}`, undefined, signal),

  getMovieShowtimes: (movieId: string, filters?: MovieFilters): Promise<Movie | null> =>
    read(`/films/${encodeURIComponent(movieId)}/showtimes`, screeningParams(filters)),

  getFilmPoster: (id: string, title: string, year?: number, signal?: AbortSignal): Promise<{posterPath: string | null}> => {
    const params = new URLSearchParams({id, title});
    if (year) params.set('year', String(year));
    return read('/films/poster', params, signal);
  },

  searchFilms: (query: string, cursor?: string, signal?: AbortSignal): Promise<FilmSearchPage> => {
    const params = new URLSearchParams({ q: query });
    if (cursor) params.set('cursor', cursor);
    return read('/films/search', params, signal);
  }
};
