import { filterScreenings, publishedScreeningCounts, screeningTime } from './schedule';
import { Movie, MovieFilters, MovieShowtime } from '../types/Movie';
const filters: MovieFilters = {selectedCity:'Amsterdam',selectedTheaters:[],selectedSubtitleLanguages:[],selectedSpokenLanguages:[],selectedSpecials:[],startDate:'2026-10-01',endDate:'2026-10-02',startTime:'18:00',endTime:'22:00'};
const showtime = (id: string, startDate: string, subtitles='en'): MovieShowtime => ({id,startDate,endDate:startDate,theaterId:'eye',theaterName:'Eye',theaterCity:'Amsterdam',ticketingUrl:null,specials:null,subtitles,languageVersion:null});
const movie: Movie = {id:'film',title:'Perfect Days',poster_path:'',release_date:'',overview:'',vote_average:0,genre_ids:[],duration:123,directors:[],cast:[],releaseYear:2023,spokenLanguages:['ja'],availableSubtitles:['en','nl'],availableLanguageVersions:[],availableSpecials:[],showtimes:[showtime('late','2026-10-02T18:00:00Z'),showtime('morning','2026-10-02T08:00:00Z'),showtime('dutch','2026-10-01T17:00:00Z','nl'),showtime('english','2026-10-01T16:00:00Z')]};
test('applies Amsterdam daily time windows on every date and sorts all screenings',() => {
  expect(filterScreenings([movie],filters,'').map(s => s.showtime.id)).toEqual(['english','dutch','late']);
});
test('filters subtitles per screening rather than film availability',() => {
  expect(filterScreenings([movie],{...filters,selectedSubtitleLanguages:['en']},'perfect').map(s => s.showtime.id)).toEqual(['english','late']);
});
test('combines cinema, language, and title filters without dropping posterless films',() => {
  expect(filterScreenings([movie],{...filters,selectedTheaters:['eye'],selectedSpokenLanguages:['ja']},'days')).toHaveLength(3);
  expect(filterScreenings([movie],{...filters,selectedTheaters:['other']},'')).toHaveLength(0);
  expect(filterScreenings([movie],filters,'unknown')).toHaveLength(0);
});
test('formats both sides of daylight saving in Amsterdam independently of host zone',() => {
  expect(screeningTime('2026-10-24T18:00:00Z')).toBe('20:00');
  expect(screeningTime('2026-10-26T18:00:00Z')).toBe('19:00');
});

test('OR includes either language match, AND requires both, and other filters still apply',() => {
  const englishSpoken = {...movie,id:'spoken',title:'English Film',spokenLanguages:['en-GB'],showtimes:[showtime('spoken-only','2026-10-01T17:00:00Z','nl'),showtime('both','2026-10-01T18:00:00Z','en'),showtime('outside-time','2026-10-01T08:00:00Z','nl'),{...showtime('outside-city','2026-10-01T18:00:00Z','nl'),theaterCity:'Rotterdam'}]};
  const selected: MovieFilters = {...filters,selectedSubtitleLanguages:['en'],selectedSpokenLanguages:['en'],languageMatchMode:'any'};
  expect(filterScreenings([movie,englishSpoken],selected,'').map(s => s.showtime.id)).toEqual(['english','spoken-only','both','late']);
  expect(filterScreenings([movie,englishSpoken],{...selected,languageMatchMode:'all'},'').map(s => s.showtime.id)).toEqual(['both']);
  for (const languageMatchMode of ['any','all'] as const) {
    expect(filterScreenings([movie],{...selected,languageMatchMode,selectedSpokenLanguages:[]},'').map(s => s.showtime.id)).toEqual(['english','late']);
    expect(filterScreenings([movie],{...selected,languageMatchMode,selectedSubtitleLanguages:[],selectedSpokenLanguages:[]},'')).toHaveLength(3);
  }
});

test('filters by each screening’s Amsterdam finish time, excluding overnight and unknown finishes', () => {
  const finishes = [
    ['exact', '2026-10-01T16:00:00Z', '2026-10-01T19:00:00Z'],
    ['too-late', '2026-10-01T16:00:00Z', '2026-10-01T19:01:00Z'],
    ['overnight', '2026-10-01T20:00:00Z', '2026-10-02T00:00:00Z'],
    ['unknown', '2026-10-01T17:00:00Z', ''],
    ['next-day', '2026-10-02T16:00:00Z', '2026-10-02T18:00:00Z'],
  ];
  const film = {...movie, showtimes: finishes.map(([id, startDate, endDate]) => ({
    ...showtime(id, startDate), endDate,
  }))};
  expect(filterScreenings([film], {...filters, finishBefore: '21:00'}, '').map(s => s.showtime.id))
    .toEqual(['exact', 'next-day']);
});

test('counts unique upcoming screenings in the city and date window across cinemas and times', () => {
  const upcoming = showtime('morning', '2026-10-02T08:00:00Z');
  const film = {...movie, showtimes: [
    ...movie.showtimes, upcoming,
    {...upcoming, id: 'another-cinema', theaterId: 'lab'},
    {...upcoming, id: 'another-city', theaterCity: 'Rotterdam'},
    showtime('outside-range', '2026-10-03T08:00:00Z'),
  ]};
  const counts = publishedScreeningCounts([film], {...filters, selectedTheaters: ['eye']},
    Date.parse('2026-10-02T00:00:00Z'));
  expect(counts.get(movie.id)).toBe(3);
});
