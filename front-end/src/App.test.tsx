import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from './App';
import { movieService } from './services/movieService';
import { getCurrentDateInAmsterdam, getCurrentTimeInAmsterdam } from './lib/utils';
import { hiddenListId, movieListsKey, watchedListId, watchlistId } from './lib/movieLists';
import { MovieList } from './types/Movie';
import * as dateUtils from './lib/utils';
jest.mock('./services/movieService');
const service = movieService as jest.Mocked<typeof movieService>;
function openDiary() {
  fireEvent.click(screen.getByRole('button',{name:'More pages'}));
  fireEvent.click(screen.getByRole('menuitem',{name:'Viewing diary'}));
}
const storedLists = (): MovieList[] => JSON.parse(localStorage.getItem(movieListsKey) || '[]');
const storedFilms = (id: string) => storedLists().find(list => list.id === id)?.films;
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function() {this.setAttribute('open','');}});
  Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function() {this.removeAttribute('open');}});
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-01T12:00:00Z'));
  jest.spyOn(dateUtils, 'getCurrentDateInAmsterdam').mockReturnValue('2026-10-01');
  jest.spyOn(dateUtils, 'getCurrentTimeInAmsterdam').mockReturnValue('14:00');
  window.location.hash=''; localStorage.clear();
  service.getWatchlistAvailability.mockResolvedValue({});
  service.getUpcomingMovies.mockResolvedValue([]);
  service.getTheaters.mockResolvedValue([{name:'Amsterdam',theaters:[{id:'eye',name:'Eye',city:'Amsterdam'}]}]);
  service.getMovieShowtimes.mockImplementation(async () => (await service.getPopularMovies()).results[0]);
  const today=getCurrentDateInAmsterdam();
  service.getPopularMovies.mockResolvedValue({page:1,total_pages:1,total_results:1,results:[{id:'film',title:'Perfect Days',poster_path:'https://example.com/poster.jpg',release_date:'',overview:'A day in Tokyo.',vote_average:0,genre_ids:[],duration:123,directors:[],cast:[],releaseYear:2023,spokenLanguages:['ja'],availableSubtitles:['en'],availableLanguageVersions:[],availableSpecials:[],showtimes:[{id:'screening',startDate:`${today}T21:58:00Z`,endDate:`${today}T23:59:00Z`,theaterId:'eye',theaterName:'Eye',theaterCity:'Amsterdam',ticketingUrl:null,specials:null,subtitles:'en',languageVersion:null}]}]});
});
afterEach(() => jest.restoreAllMocks());

test('offers catalogue shortcuts before searching and expands a long result in place', async () => {
  const film = (await service.getPopularMovies()).results[0];
  const overview = 'A day in Tokyo. '.repeat(16) + 'The final scene.';
  service.searchFilms.mockResolvedValueOnce({results:[{...film,overview}],nextCursor:null});
  window.history.replaceState(null, '', '#search');
  render(<App/>);
  const browse = within(screen.getByRole('navigation',{name:'Browse films'}));
  expect(browse.getByRole('link',{name:'Now showing'})).toHaveAttribute('href','#now-showing');
  expect(browse.getByRole('link',{name:'Coming soon'})).toHaveAttribute('href','#upcoming');
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:film.title}});
  fireEvent.submit(screen.getByRole('search'));
  const result = within(await screen.findByRole('article',{name:'Search result Perfect Days'}));
  expect(result.queryByText(/The final scene/)).toBeNull();
  fireEvent.click(result.getByRole('button',{name:'Read full synopsis'}));
  expect(result.getByText(overview)).toBeVisible();
  fireEvent.click(result.getByRole('button',{name:'Show less'}));
  expect(result.queryByText(/The final scene/)).toBeNull();
});

test('searches the full film catalogue, loads more results and uses the existing film actions', async () => {
  const base = (await service.getPopularMovies()).results[0];
  const aftersun = {...base, id:'aftersun', title:'Aftersun', releaseYear:2022, showtimes:[]};
  const related = {...aftersun, id:'related', title:'Afterschool'};
  service.searchFilms.mockResolvedValueOnce({results:[aftersun],nextCursor:'page-two'})
    .mockResolvedValueOnce({results:[aftersun,related],nextCursor:null});
  service.getMovieShowtimes.mockResolvedValueOnce(null);
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});

  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button',{name:'Search'}));
  const search = within(screen.getByRole('search'));
  fireEvent.change(search.getByRole('searchbox',{name:'Film title'}),{target:{value:' Aftersun '}});
  fireEvent.submit(screen.getByRole('search'));
  const result = within(await screen.findByRole('article',{name:'Search result Aftersun'}));
  expect(service.searchFilms).toHaveBeenLastCalledWith('Aftersun',undefined,expect.any(AbortSignal));

  fireEvent.click(result.getByRole('button',{name:'Find showtimes'}));
  await result.findByText(/No upcoming showtimes/);
  expect(service.getMovieShowtimes).toHaveBeenLastCalledWith('aftersun',expect.objectContaining({selectedCity:'Amsterdam'}));
  fireEvent.click(result.getByRole('button',{name:'Save film Aftersun to watchlist'}));
  expect(storedFilms(watchlistId)).toMatchObject([{id:'aftersun'}]);
  fireEvent.click(screen.getByRole('button',{name:'Show more results'}));
  await screen.findByRole('article',{name:'Search result Afterschool'});
  expect(service.searchFilms).toHaveBeenLastCalledWith('Aftersun','page-two',expect.any(AbortSignal));
  expect(screen.getAllByRole('article',{name:'Search result Aftersun'})).toHaveLength(1);
  fireEvent.click(result.getByRole('button',{name:'Add a viewing: Aftersun'}));
  fireEvent.click(screen.getByRole('button',{name:'Save without date'}));
  expect(result.getByText('Watched')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  expect(screen.getByRole('tab',{name:'Movies 0'})).toBeInTheDocument();
});

test('watchlist filter includes every showtime of saved films, persists, and resets',async () => {
  const base = (await service.getPopularMovies()).results[0];
  const other = {...base,id:'other',title:'Another Film',showtimes:[{...base.showtimes[0],id:'other-screening'}]};
  service.getPopularMovies.mockResolvedValue({page:1,total_pages:1,total_results:2,results:[{...base,showtimes:[base.showtimes[0],{...base.showtimes[0],id:'alternative'}]},other]});
  const view = render(<App/>);
  await screen.findByRole('button',{name:'Another Film'});
  fireEvent.click(screen.getAllByRole('button',{name:/^Save Perfect Days/})[0]);
  fireEvent.click(screen.getByRole('button',{name:'Watchlist only'}));
  expect(screen.getByRole('button',{name:'Watchlist only'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getAllByRole('button',{name:'Perfect Days'})).toHaveLength(2);
  expect(screen.queryByRole('button',{name:'Another Film'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Compact'}));
  expect(screen.getAllByRole('button',{name:'Perfect Days'})).toHaveLength(2);
  fireEvent.input(screen.getByLabelText('After'),{target:{value:'23:59'}});
  expect(screen.getByText('No watchlist films in this window.')).toBeInTheDocument();
  fireEvent.input(screen.getByLabelText('After'),{target:{value:'14:00'}});
  view.unmount();
  render(<App/>);
  await screen.findAllByRole('button',{name:'Perfect Days'});
  expect(screen.getByRole('button',{name:'Watchlist only'})).toHaveAttribute('aria-pressed','true');
  expect(screen.queryByRole('button',{name:'Another Film'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Reset'}));
  expect(screen.getByRole('button',{name:'Watchlist only'})).toHaveAttribute('aria-pressed','false');
  expect(screen.getByRole('button',{name:'Another Film'})).toBeInTheDocument();
});

test('watchlist filter keeps films when the last saved screening is removed',async () => {
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'Watchlist only'}));
  expect(screen.getByText('Your watchlist is empty.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Show all films'}));
  fireEvent.click(screen.getByRole('button',{name:/^Save Perfect Days/}));
  fireEvent.click(screen.getByRole('button',{name:'Watchlist only'}));
  expect(screen.getByRole('button',{name:'Perfect Days'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/^Remove Perfect Days/}));
  expect(screen.getByRole('button',{name:'Perfect Days'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Remove film Perfect Days from watchlist'}));
  expect(screen.getByText('Your watchlist is empty.')).toBeInTheDocument();
});

test('marks a film watched across views and reloads, then restores it from the diary',async () => {
  Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function() {this.setAttribute('open','');}});
  Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function() {this.removeAttribute('open');}});
  const response=await service.getPopularMovies();
  const film=response.results[0];
  service.getPopularMovies.mockResolvedValue({...response,results:[{...film,showtimes:[film.showtimes[0],{...film.showtimes[0],id:'alternative'}]}]});
  const view=render(<App/>);
  await screen.findAllByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getAllByRole('button',{name:/^Save Perfect Days/})[0]);
  fireEvent.click(screen.getAllByRole('button',{name:'Add a viewing: Perfect Days'})[0]);
  fireEvent.click(screen.getByRole('button',{name:'Save without date'}));
  expect(screen.queryByRole('button',{name:'Perfect Days'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Compact'}));
  fireEvent.click(screen.getByRole('button',{name:'Reset filters'}));
  expect(screen.queryByRole('button',{name:'Perfect Days'})).not.toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toHaveLength(1);
  view.unmount();
  render(<App/>);
  await screen.findByText('No screenings in this window.');
  expect(screen.queryByRole('textbox',{name:'OMDb API key'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'More pages'}));
  fireEvent.click(screen.getByRole('menuitem',{name:'Settings'}));
  const dialog=screen.getByRole('dialog',{name:'Settings'});
  expect(within(dialog).getByLabelText('OMDb API key')).toBeInTheDocument();
  expect(within(dialog).queryByRole('heading',{name:/Watched films/})).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button',{name:'Close settings'}));
  fireEvent.click(screen.getByRole('button',{name:'Lists'}));
  expect(within(screen.getByRole('navigation',{name:'Movie lists'})).queryByText('Watched')).not.toBeInTheDocument();
  openDiary();
  fireEvent.click(screen.getByRole('button',{name:'Restore Perfect Days'}));
  expect(screen.getByText('No viewings yet')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Schedule'}));
  expect(screen.getAllByRole('button',{name:'Perfect Days'})).toHaveLength(2);
  expect(storedFilms(watchlistId)).toHaveLength(1);
});

test('switches to one compact layout with no posters and preserves saved screenings', async () => {
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  expect(screen.getByRole('img',{name:'Perfect Days'})).toBeInTheDocument();
  expect(screen.getByRole('link',{name:'Search IMDb for Perfect Days 2023'})).toHaveAttribute('href','https://www.imdb.com/find/?q=Perfect%20Days%202023&s=tt');
  fireEvent.click(screen.getByRole('button',{name:'Compact'}));
  expect(screen.getByRole('link',{name:'Search IMDb for Perfect Days 2023'})).toHaveAttribute('target','_blank');
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  expect(within(screen.getByRole('article')).getByText('English subtitles')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/^Save Perfect Days/}));
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  expect(screen.getByRole('heading',{name:'Perfect Days 2023'})).toBeInTheDocument();
  expect(screen.getByRole('link',{name:'Search IMDb for Perfect Days 2023'})).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toHaveLength(1);
  fireEvent.click(screen.getByRole('tab',{name:'Saved showtimes 1'}));
  fireEvent.click(screen.getByRole('button',{name:/^Remove Perfect Days at/}));
  expect(screen.queryByText('1 film · 0 saved screenings')).not.toBeInTheDocument();
  expect(screen.getByRole('tab',{name:'Movies 1'})).toBeInTheDocument();
});

test('a list label inside the native film dialog stays mounted until its checkbox activates', async () => {
  localStorage.setItem(movieListsKey,JSON.stringify([{id:'club',name:'Film club',films:[]}]));
  render(<App/>);
  fireEvent.click(await screen.findByRole('button',{name:'Perfect Days'}));
  const dialog = screen.getByRole('dialog',{name:'Perfect Days'});
  const modal = within(dialog);
  fireEvent.click(modal.getByRole('button',{name:'Add to list: Perfect Days'}));
  const label = modal.getByText('Film club');
  fireEvent.mouseDown(label);
  fireEvent.blur(modal.getByRole('checkbox',{name:'Hidden'}),{relatedTarget:dialog});
  expect(label).toBeVisible();
  fireEvent.click(label);
  expect(modal.getByRole('checkbox',{name:'Film club'})).toBeChecked();
  expect(storedFilms('club')).toMatchObject([{id:'film',title:'Perfect Days'}]);
});

test('only future saved starts contribute to the showtimes tab', async () => {
  const entry = {movieId:'film',movieTitle:'Perfect Days',posterPath:'',theaterId:'eye',theaterName:'Eye',
    theaterCity:'Amsterdam',ticketingUrl:null,endDate:'2026-10-01T20:00:00Z'};
  localStorage.setItem('cineville_saved_showtimes', JSON.stringify([
    {...entry,showtimeId:'past',startDate:'2026-09-30T12:00:00Z'},
    {...entry,showtimeId:'started',startDate:'2026-10-01T12:00:00Z'},
    {...entry,showtimeId:'future',startDate:'2026-10-01T18:00:00Z'}
  ]));
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  fireEvent.click(screen.getByRole('tab',{name:'Saved showtimes 1'}));
  expect(screen.getByRole('heading',{name:'Expired showtimes'})).toBeVisible();
  expect(screen.getByRole('article',{name:'Saved screening for Perfect Days at 20:00'})).toBeVisible();
});

test('film details shows artwork, readable language, screening actions, and a missing-poster fallback',async () => {
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  expect(screen.queryByText(/upcoming screening.*in date range/)).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Perfect Days'}));
  const dialog=screen.getByRole('dialog',{name:'Perfect Days'});
  expect(within(dialog).getByText('2023 · 2h 3m · Japanese')).toBeInTheDocument();
  const count = within(dialog).getByText('1 upcoming screening in date range');
  expect(count).toBeVisible();
  expect(count.closest('header')).toBeNull();
  expect(count.nextElementSibling).toHaveTextContent('Find showtimes');
  const actions = within(within(dialog).getByRole('group',{name:'Film and screening actions'}));
  for (const name of ['Save film to watchlist','Add to list: Perfect Days','Add a viewing','Save showtime','Plan before','Plan after']) {
    expect(actions.getByRole('button',{name})).toBeVisible();
  }
  fireEvent.click(actions.getByRole('button',{name:'Directions'}));
  expect(actions.getByRole('link',{name:'Apple Maps'})).toBeVisible();
  fireEvent.click(actions.getByRole('button',{name:'Share'}));
  expect(actions.queryByRole('link',{name:'Apple Maps'})).toBeNull();
  expect(actions.getByRole('button',{name:'Copy screening link'})).toBeVisible();
  expect(actions.getByRole('button',{name:'Copy film link'})).toBeVisible();
  fireEvent.click(within(dialog).getByRole('button',{name:'Enlarge artwork'}));
  const artwork = screen.getByRole('dialog',{name:'Perfect Days artwork'});
  fireEvent.click(within(artwork).getByRole('button',{name:'Close artwork'}));
  expect(dialog).toBeVisible();
  const poster=within(dialog).getByRole('img',{name:'Perfect Days poster'});
  expect(poster).toHaveAttribute('src','https://example.com/poster.jpg');
  fireEvent.click(within(dialog).getByRole('button',{name:'Save showtime'}));
  expect(within(dialog).getByRole('button',{name:'Remove saved screening'})).toHaveAttribute('aria-pressed','true');
  fireEvent.error(poster);
  expect(within(dialog).queryByRole('img')).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button',{name:'Plan after'}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByText('After Perfect Days')).toBeInTheDocument();
});
test('keeps filter choices available when a search has no matches',async () => {
  render(<App/>); await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.change(screen.getByRole('textbox',{name:'Search films'}),{target:{value:'no match'}});
  expect(screen.getByText('No screenings in this window.')).toBeInTheDocument();
  expect(screen.getByRole('option',{name:'Japanese'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Reset filters'}));
  await waitFor(() => expect(screen.getByRole('button',{name:'Perfect Days'})).toBeInTheDocument());
});
test('defaults to the current Amsterdam time through the end of today',async () => {
  render(<App/>);
  expect(screen.getByLabelText('After')).toHaveValue(getCurrentTimeInAmsterdam());
  expect(screen.getByLabelText('Before')).toHaveValue('23:59');
  expect(screen.getByLabelText('From')).toHaveValue(getCurrentDateInAmsterdam());
  expect(screen.getByLabelText('To')).toHaveValue(getCurrentDateInAmsterdam());
  expect(screen.getByRole('combobox',{name:'Subtitles'})).toHaveValue('en');
  expect(screen.getByRole('combobox',{name:'Spoken language'})).toHaveValue('en');
  expect(screen.getByRole('button',{name:'Any (OR)'})).toHaveAttribute('aria-pressed','true');
  await screen.findByRole('button',{name:'Perfect Days'});
});

test('reopening on the same day refreshes the saved start time and keeps other preferences',async () => {
  const view = render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'All (AND)'}));
  fireEvent.input(screen.getByLabelText('After'),{target:{value:'15:00'}});
  fireEvent.input(screen.getByLabelText('Before'),{target:{value:'16:00'}});
  view.unmount();
  jest.mocked(dateUtils.getCurrentTimeInAmsterdam).mockReturnValue('17:30');
  render(<App/>);
  expect(screen.getByLabelText('After')).toHaveValue('17:30');
  expect(screen.getByLabelText('Before')).toHaveValue('23:59');
  expect(screen.getByRole('button',{name:'All (AND)'})).toHaveAttribute('aria-pressed','true');
  await screen.findByText('No screenings in this window.');
});

test('resuming a backgrounded PWA refreshes time only when it becomes visible',async () => {
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.input(screen.getByLabelText('After'),{target:{value:'15:00'}});
  jest.mocked(dateUtils.getCurrentTimeInAmsterdam).mockReturnValue('18:30');
  const visibility = jest.spyOn(document,'visibilityState','get');
  visibility.mockReturnValue('hidden');
  fireEvent(document,new Event('visibilitychange'));
  expect(screen.getByLabelText('After')).toHaveValue('15:00');
  visibility.mockReturnValue('visible');
  fireEvent(document,new Event('visibilitychange'));
  expect(screen.getByLabelText('After')).toHaveValue('18:30');
  expect(JSON.parse(localStorage.getItem('cinecompass_schedule_filters') || '{}').startTime).toBe('18:30');
});

test('restoring a cached page after midnight refreshes the date and time window',async () => {
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  jest.mocked(dateUtils.getCurrentDateInAmsterdam).mockReturnValue('2026-10-02');
  jest.mocked(dateUtils.getCurrentTimeInAmsterdam).mockReturnValue('00:15');
  fireEvent(window,new PageTransitionEvent('pageshow',{persisted:true}));
  expect(screen.getByLabelText('From')).toHaveValue('2026-10-02');
  expect(screen.getByLabelText('To')).toHaveValue('2026-10-02');
  expect(screen.getByLabelText('After')).toHaveValue('00:15');
  expect(screen.getByLabelText('Before')).toHaveValue('23:59');
  await screen.findByText('No screenings in this window.');
});

test('resuming and reopening preserve an explicitly chosen future date and time',async () => {
  const view = render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.change(screen.getByRole('combobox',{name:'Date shortcuts'}),{target:{value:'tomorrow'}});
  fireEvent.input(screen.getByLabelText('After'),{target:{value:'10:00'}});
  jest.mocked(dateUtils.getCurrentTimeInAmsterdam).mockReturnValue('18:30');
  fireEvent(document,new Event('visibilitychange'));
  expect(screen.getByLabelText('After')).toHaveValue('10:00');
  view.unmount();
  render(<App/>);
  expect(screen.getByLabelText('From')).toHaveValue('2026-10-02');
  expect(screen.getByLabelText('After')).toHaveValue('10:00');
  await screen.findByText('No screenings in this window.');
});

test('date navigation and date inputs preserve every non-time filter and search',async () => {
  const preferences={selectedCity:null,selectedTheaters:['eye'],selectedSubtitleLanguages:['nl'],selectedSpokenLanguages:['ja'],languageMatchMode:'all',selectedSpecials:['Premiere'],watchlistOnly:true,startDate:'2026-10-01',endDate:'2026-10-01',startTime:'14:00',endTime:'23:59'};
  localStorage.setItem('cinecompass_schedule_filters',JSON.stringify(preferences));
  const base=(await service.getPopularMovies()).results[0];
  localStorage.setItem('cinecompass_saved_films',JSON.stringify([{id:base.id,title:base.title,posterPath:base.poster_path}]));
  service.getPopularMovies.mockResolvedValue({page:1,total_pages:1,total_results:1,results:[{...base,showtimes:[{...base.showtimes[0],subtitles:'nl',specials:'Premiere'}]}]});
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.change(screen.getByRole('textbox',{name:'Search films'}),{target:{value:'Perfect'}});
  const expectPreserved=() => {
    const {startDate,endDate,startTime,endTime,...expected}=preferences;
    expect(JSON.parse(localStorage.getItem('cinecompass_schedule_filters') || '{}')).toMatchObject(expected);
    expect(screen.getByRole('textbox',{name:'Search films'})).toHaveValue('Perfect');
    expect(screen.getByRole('button',{name:'Watchlist only'})).toHaveAttribute('aria-pressed','true');
    expect(screen.getByRole('combobox',{name:'City'})).toHaveValue('');
    expect(screen.getByRole('button',{name:'Cinemas 1 selected'})).toBeInTheDocument();
    expect(screen.getByRole('combobox',{name:'Subtitles'})).toHaveValue('nl');
    expect(screen.getByRole('combobox',{name:'Spoken language'})).toHaveValue('ja');
    expect(screen.getByRole('button',{name:'All (AND)'})).toHaveAttribute('aria-pressed','true');
    expect(screen.getByRole('combobox',{name:'Special screenings'})).toHaveValue('Premiere');
  };
  for (const name of ['Next day','Previous day','Tomorrow','Today']) {
    if (name === 'Tomorrow' || name === 'Today') {
      fireEvent.change(screen.getByRole('combobox',{name:'Date shortcuts'}),{target:{value:name.toLowerCase()}});
    } else {
      fireEvent.click(screen.getByRole('button',{name}));
    }
    expectPreserved();
    expect(screen.getByLabelText('After')).toHaveValue(name==='Today' || name==='Previous day' ? '14:00' : '00:00');
    expect(screen.getByLabelText('Before')).toHaveValue('23:59');
    await waitFor(() => expect(screen.queryByText('Gathering the programme…')).not.toBeInTheDocument());
  }
  fireEvent.input(screen.getByLabelText('From'),{target:{value:'2026-10-02'}});
  expectPreserved();
  fireEvent.input(screen.getByLabelText('To'),{target:{value:'2026-10-03'}});
  expectPreserved();
  await screen.findByText('No watchlist films in this window.');
});

test('planning from film details preserves schedule filters and search',async () => {
  const preferences={selectedCity:null,selectedTheaters:['eye'],selectedSubtitleLanguages:['nl'],selectedSpokenLanguages:['ja'],languageMatchMode:'all',selectedSpecials:['Premiere'],watchlistOnly:true,startDate:'2026-10-01',endDate:'2026-10-01',startTime:'14:00',endTime:'23:59'};
  localStorage.setItem('cinecompass_schedule_filters',JSON.stringify(preferences));
  const base=(await service.getPopularMovies()).results[0];
  localStorage.setItem('cinecompass_saved_films',JSON.stringify([{id:base.id,title:base.title,posterPath:base.poster_path}]));
  service.getPopularMovies.mockResolvedValue({page:1,total_pages:1,total_results:1,results:[{...base,showtimes:[{...base.showtimes[0],subtitles:'nl',specials:'Premiere'}]}]});
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.change(screen.getByRole('textbox',{name:'Search films'}),{target:{value:'Perfect'}});
  fireEvent.click(screen.getByRole('button',{name:'Perfect Days'}));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Plan after'}));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const {startDate,endDate,startTime,endTime,...expected}=preferences;
  expect(JSON.parse(localStorage.getItem('cinecompass_schedule_filters') || '{}')).toMatchObject(expected);
  expect(screen.getByRole('textbox',{name:'Search films'})).toHaveValue('Perfect');
  expect(screen.getByLabelText('After')).toHaveValue('');
  expect(screen.getByText('After Perfect Days')).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Hide unavailable'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('checkbox',{name:'Hide other showtimes of this movie'})).toBeChecked();
});

test('OR shows English-subtitled and English-spoken films together, persists AND, and resets to OR',async () => {
  const response = await service.getPopularMovies();
  const base = response.results[0];
  service.getPopularMovies.mockResolvedValue({...response,results:[base,{...base,id:'spoken',title:'English Film',spokenLanguages:['en'],showtimes:[{...base.showtimes[0],id:'spoken-screening',subtitles:'nl'}]}]});
  const view = render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  expect(screen.getByRole('button',{name:'English Film'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'All (AND)'}));
  expect(screen.getByText('No screenings in this window.')).toBeInTheDocument();
  view.unmount();
  render(<App/>);
  await screen.findByText('No screenings in this window.');
  expect(screen.getByRole('button',{name:'All (AND)'})).toHaveAttribute('aria-pressed','true');
  fireEvent.click(screen.getByRole('button',{name:'Reset filters'}));
  expect(screen.getByRole('button',{name:'Any (OR)'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('button',{name:'Perfect Days'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'English Film'})).toBeInTheDocument();
});

test('existing schedule preferences receive the English OR default',async () => {
  localStorage.setItem('cinecompass_schedule_filters',JSON.stringify({selectedCity:'Amsterdam',selectedTheaters:['eye'],selectedSubtitleLanguages:['nl'],selectedSpokenLanguages:[],selectedSpecials:[],startDate:'2026-10-01',endDate:'2026-10-01',startTime:'14:00',endTime:'23:59'}));
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  expect(screen.getByRole('combobox',{name:'Subtitles'})).toHaveValue('en');
  expect(screen.getByRole('combobox',{name:'Spoken language'})).toHaveValue('en');
  expect(screen.getByRole('button',{name:'Any (OR)'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('button',{name:'Cinemas 1 selected'})).toBeInTheDocument();
});

test('native time input events filter the programme immediately',async () => {
  render(<App/>); await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.input(screen.getByLabelText('After'),{target:{value:'23:59'}});
  expect(screen.getByText('No screenings in this window.')).toBeInTheDocument();
  fireEvent.input(screen.getByLabelText('After'),{target:{value:'17:00'}});
  expect(screen.getByRole('button',{name:'Perfect Days'})).toBeInTheDocument();
});
test('cinema dropdown allows multiple selections and Escape closes it',async () => {
  service.getTheaters.mockResolvedValue([{name:'Amsterdam',theaters:[{id:'eye',name:'Eye',city:'Amsterdam'},{id:'lab',name:'LAB111',city:'Amsterdam'}]}]);
  render(<App/>); await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'Cinemas All cinemas'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'Eye'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'LAB111'}));
  expect(screen.getByRole('button',{name:'Cinemas 2 selected'})).toHaveAttribute('aria-expanded','true');
  fireEvent.keyDown(screen.getByRole('textbox',{name:'Search cinemas'}),{key:'Escape'});
  expect(screen.queryByRole('checkbox',{name:'Eye'})).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Cinemas 2 selected'})).toHaveFocus();
});
test.each(['Posters','Compact'])('row planning in %s hides unavailable films and repeats by default, and keeps the anchor',async view => {
  const base=(await service.getPopularMovies()).results[0];
  const st=base.showtimes[0];
  const anchor={...st,id:'anchor',startDate:'2026-10-01T16:00:00Z',endDate:'2026-10-01T18:00:00Z'};
  const repeat={...st,id:'repeat',startDate:'2026-10-01T20:00:00Z',endDate:'2026-10-01T22:00:00Z'};
  const blocked={...st,id:'blocked',startDate:'2026-10-01T17:00:00Z',endDate:'2026-10-01T19:00:00Z'};
  const next={...st,id:'next',startDate:'2026-10-01T18:30:00Z',endDate:'2026-10-01T20:00:00Z'};
  service.getPopularMovies.mockResolvedValue({page:1,total_pages:1,total_results:2,results:[{...base,showtimes:[anchor,repeat]},{...base,id:'next-film',title:'Next Film',showtimes:[blocked,next]}]});
  render(<App/>); await screen.findAllByRole('button',{name:'Next Film'});
  fireEvent.click(screen.getByRole('button',{name:view}));
  fireEvent.click(screen.getByRole('button',{name:'Plan after Perfect Days at 18:00'}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'18:00 20:00 Your starting point'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('button',{name:'Hide unavailable'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('checkbox',{name:'Hide other showtimes of this movie'})).toBeChecked();
  expect(screen.queryByRole('button',{name:/^19:00 /})).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:/^22:00 /})).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'18:00 20:00 Your starting point'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'20:30 22:00'})).toBeInTheDocument();
});

test.each(['cinecompass_planner_prefs','cineville_timeline_prefs'])('starts planning with both hide options despite saved choices in %s, and keeps the buffer',async storageKey => {
  localStorage.setItem(storageKey,JSON.stringify({availabilityMode:'highlight',hideSameMovie:false,bufferMinutes:25}));
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:/Plan after Perfect Days/}));
  expect(screen.getByRole('button',{name:'Hide unavailable'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('checkbox',{name:'Hide other showtimes of this movie'})).toBeChecked();
  expect(screen.getByRole('spinbutton',{name:'Travel buffer minutes'})).toHaveValue(25);
  fireEvent.click(screen.getByRole('button',{name:'Highlight available'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'Hide other showtimes of this movie'}));
  expect(screen.getByRole('button',{name:'Highlight available'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('checkbox',{name:'Hide other showtimes of this movie'})).not.toBeChecked();
  fireEvent.click(screen.getByRole('button',{name:'Clear starting point'}));
  fireEvent.click(screen.getByRole('button',{name:/Plan after Perfect Days/}));
  expect(screen.getByRole('button',{name:'Hide unavailable'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('checkbox',{name:'Hide other showtimes of this movie'})).toBeChecked();
  expect(screen.getByRole('spinbutton',{name:'Travel buffer minutes'})).toHaveValue(25);
});

test.each(['time','film details'])('planning from %s resets both hide options',async entry => {
  localStorage.setItem('cinecompass_planner_prefs',JSON.stringify({availabilityMode:'highlight',hideSameMovie:false}));
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  if (entry==='time') {
    fireEvent.click(screen.getByRole('button',{name:'23:58 01:59'}));
  } else {
    Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function() {this.setAttribute('open','');}});
    Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function() {this.removeAttribute('open');}});
    fireEvent.click(screen.getByRole('button',{name:'Perfect Days'}));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Plan after'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  }
  expect(screen.getByRole('button',{name:'Hide unavailable'})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByRole('checkbox',{name:'Hide other showtimes of this movie'})).toBeChecked();
});

test('saves a film without a screening, persists across reload, and finds upcoming showtimes',async () => {
  const base=(await service.getPopularMovies()).results[0];
  service.getMovieShowtimes.mockResolvedValue({...base,showtimes:[{...base.showtimes[0],startDate:'2099-10-01T16:00:00Z',endDate:'2099-10-01T18:00:00Z'}]});
  const view=render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'Save film Perfect Days to watchlist'}));
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toEqual([]);
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  expect(screen.queryByText('On your watchlist. Choose a screening whenever you’re ready.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Find showtimes'}));
  await screen.findByText('1 screening');
  fireEvent.click(screen.getByRole('button',{name:'More actions for Perfect Days at 18:00'}));
  fireEvent.click(within(screen.getByRole('group',{name:'More actions for Perfect Days'})).getByRole('button',{name:'Save Perfect Days at 18:00'}));
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toHaveLength(1);
  view.unmount();
  window.history.replaceState(null, '', '#schedule');
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  expect(screen.getByRole('button',{name:'Remove film Perfect Days from watchlist'})).toHaveAttribute('aria-pressed','true');
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  fireEvent.click(screen.getByRole('tab',{name:'Saved showtimes 1'}));
  fireEvent.click(screen.getByRole('button',{name:'Remove Perfect Days at 18:00'}));
  expect(screen.getByText('No saved showtimes yet.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab',{name:'Movies 1'}));
  expect(screen.getByRole('heading',{name:'Perfect Days 2023'})).toBeInTheDocument();
  expect(screen.getByRole('tab',{name:'Movies 1'})).toBeInTheDocument();
});

test('removing a film retains screening access and does not resurrect it on reload',async () => {
  const view=render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:/^Save Perfect Days at/}));
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  fireEvent.click(screen.getByRole('button',{name:'Remove film Perfect Days from watchlist'}));
  expect(screen.getByRole('tab',{name:'Movies 0'})).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:/^Remove Perfect Days at/})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab',{name:'Saved showtimes 1'}));
  expect(screen.getByRole('button',{name:/^Remove Perfect Days at/})).toBeInTheDocument();
  view.unmount();
  window.history.replaceState(null, '', '#schedule');
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  expect(storedFilms(watchlistId)).toEqual([]);
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button',{name:'Watchlist only'}));
  expect(screen.getByText('Your watchlist is empty.')).toBeInTheDocument();
});

test('upgrades existing past saved screenings into a deduplicated film watchlist',async () => {
  const old={movieId:'film',movieTitle:'Perfect Days',posterPath:'',showtimeId:'past',startDate:'2020-01-01T18:00:00Z',endDate:'2020-01-01T20:00:00Z',theaterId:'eye',theaterName:'Eye',theaterCity:'Amsterdam',ticketingUrl:null};
  localStorage.setItem('cineville_saved_showtimes',JSON.stringify([old,{...old,showtimeId:'past-2'}]));
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  await waitFor(() => expect(storedFilms(watchlistId)).toMatchObject([{id:'film',title:'Perfect Days',duration:123,spokenLanguages:['ja'],availableSubtitles:['en']}]));
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  expect(screen.queryByText('Past saved screening')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab',{name:'Saved showtimes 0'}));
  expect(screen.queryByText('Past saved screening')).not.toBeInTheDocument();
  expect(screen.getByText('No upcoming saved showtimes.')).toBeInTheDocument();
  expect(screen.getByRole('heading',{name:'Expired showtimes'})).toBeVisible();
  const toggle=screen.getByRole('button',{name:'Show expired showtimes'});
  expect(toggle).toHaveAttribute('aria-expanded','false');
  fireEvent.click(toggle);
  expect(screen.getAllByText('Past saved screening')).toHaveLength(2);
  fireEvent.click(screen.getAllByRole('button',{name:'Remove Perfect Days at 19:00'})[0]);
  expect(screen.getAllByText('Past saved screening')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button',{name:'Hide expired showtimes'}));
  expect(screen.queryByText('Past saved screening')).not.toBeInTheDocument();
});

test('enriches older watchlist films with metadata and retains it without current screenings',async () => {
  localStorage.setItem('cinecompass_saved_films',JSON.stringify([{id:'film',title:'Perfect Days',posterPath:''}]));
  const view=render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  expect(screen.getByText('2h 3m · Japanese')).toBeInTheDocument();
  expect(screen.getByText('Subtitles available: English')).toBeInTheDocument();
  expect(screen.queryByText(/Choose a screening whenever/)).not.toBeInTheDocument();
  const poster=screen.getByRole('img',{name:'Perfect Days poster'});
  fireEvent.error(poster);
  expect(screen.queryByRole('img',{name:'Perfect Days poster'})).not.toBeInTheDocument();
  expect(screen.getByRole('heading',{name:'Perfect Days 2023'})).toBeInTheDocument();
  view.unmount();
  window.history.replaceState(null, '', '#schedule');
  service.getPopularMovies.mockResolvedValue({page:1,total_pages:1,total_results:0,results:[]});
  render(<App/>);
  await screen.findByText('No screenings in this window.');
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  expect(screen.getByText('2h 3m · Japanese')).toBeInTheDocument();
  expect(screen.getByText('Subtitles available: English')).toBeInTheDocument();
});

test('film details can save a film without saving the selected screening',async () => {
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'Perfect Days'}));
  const dialog=screen.getByRole('dialog',{name:'Perfect Days'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Save film to watchlist'}));
  expect(within(dialog).getByRole('button',{name:'Remove film from watchlist'})).toHaveAttribute('aria-pressed','true');
  expect(within(dialog).getByRole('button',{name:'Save showtime'})).toHaveAttribute('aria-pressed','false');
  fireEvent.click(within(dialog).getByRole('button',{name:'Remove film from watchlist'}));
  expect(storedFilms(watchlistId)).toEqual([]);
});

test('poster rows offer Add a viewing and Plan after directly',async () => {
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  expect(screen.queryByRole('button',{name:/More actions for Perfect Days/})).not.toBeInTheDocument();
  const watched=screen.getByRole('button',{name:'Add a viewing: Perfect Days'});
  expect(watched.querySelector('svg.lucide-book-plus')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Plan after Perfect Days at 23:58'}));
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toHaveLength(0);
  expect(screen.getByText('After Perfect Days')).toBeInTheDocument();
});

test('compact primary actions and More share save state, and More closes after saving',async () => {
  const response=await service.getPopularMovies();
  const base=response.results[0];
  service.getPopularMovies.mockResolvedValue({...response,results:[{...base,showtimes:[{...base.showtimes[0],ticketingUrl:'https://example.com/tickets'}]}]});
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'Compact'}));
  expect(screen.getByRole('button',{name:'Save Perfect Days at 23:58'})).toBeInTheDocument();
  const more=screen.getByRole('button',{name:'More actions for Perfect Days at 23:58'});
  fireEvent.click(more);
  const actions=within(screen.getByRole('group',{name:'More actions for Perfect Days'}));
  expect(actions.getByRole('link',{name:'Search IMDb for Perfect Days 2023'})).toBeInTheDocument();
  expect(actions.getByRole('link',{name:'Tickets for Perfect Days'})).toHaveAttribute('href','https://example.com/tickets');
  expect(actions.getByRole('button',{name:'Save film Perfect Days to watchlist'})).toBeInTheDocument();
  expect(actions.getByRole('button',{name:'Add a viewing'}).querySelector('svg.lucide-book-plus')).toBeInTheDocument();
  expect(actions.getByRole('button',{name:'Plan after Perfect Days at 23:58'})).toBeInTheDocument();
  fireEvent.click(actions.getByRole('button',{name:'Save Perfect Days at 23:58'}));
  expect(more).toHaveAttribute('aria-expanded','false');
  expect(screen.queryByRole('group',{name:'More actions for Perfect Days'})).not.toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toHaveLength(1);
  fireEvent.click(more);
  expect(within(screen.getByRole('group',{name:'More actions for Perfect Days'})).getByRole('button',{name:'Remove Perfect Days at 23:58'})).toHaveAttribute('aria-pressed','true');
});


test('watchlist tabs separate movies from showtimes and support keyboard switching',async () => {
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:/^Save Perfect Days at/}));
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  const movies=screen.getByRole('tab',{name:'Movies 1'});
  expect(movies).toHaveAttribute('aria-selected','true');
  expect(screen.queryByRole('button',{name:/^Remove Perfect Days at/})).not.toBeInTheDocument();
  fireEvent.keyDown(movies,{key:'ArrowRight'});
  const showtimes=screen.getByRole('tab',{name:'Saved showtimes 1'});
  expect(showtimes).toHaveFocus();
  expect(showtimes).toHaveAttribute('aria-selected','true');
  expect(screen.getByRole('button',{name:/^Remove Perfect Days at/})).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Remove film Perfect Days from watchlist'})).not.toBeInTheDocument();
  fireEvent.keyDown(showtimes,{key:'Home'});
  expect(movies).toHaveFocus();
  expect(screen.getByRole('button',{name:'Remove film Perfect Days from watchlist'})).toBeInTheDocument();
});

test('coming soon groups release weeks and saves a film without creating a screening',async () => {
  const base=(await service.getPopularMovies()).results[0];
  service.getUpcomingMovies.mockResolvedValue([{...base,id:'upcoming',title:'Future Film',release_date:'2099-10-22',showtimes:[]},{...base,id:'later',title:'Later Film',release_date:'2099-11-05',showtimes:[]}]);
  service.getMovieShowtimes.mockResolvedValue(null);
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:'More pages'}));
  fireEvent.click(screen.getByRole('menuitem',{name:'Coming soon'}));
  await screen.findByRole('heading',{name:'Future Film'});
  expect(screen.getByText('2 films')).toBeInTheDocument();
  expect(screen.getAllByRole('region',{name:/Release week of/})).toHaveLength(2);
  const film=within(screen.getByRole('article',{name:'Upcoming Future Film'}));
  expect(film.getByText(/Expected Thursday 22 October/)).toBeInTheDocument();
  fireEvent.click(film.getByRole('button',{name:'Save film Future Film to watchlist'}));
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toEqual([]);
  expect(storedFilms(watchlistId)).toMatchObject([{id:'upcoming',title:'Future Film'}]);
  fireEvent.change(screen.getByRole('textbox',{name:'Search upcoming films'}),{target:{value:'Future'}});
  expect(screen.queryByRole('heading',{name:'Later Film'})).not.toBeInTheDocument();
  fireEvent.click(film.getByRole('button',{name:'Find showtimes'}));
  await film.findByText('No upcoming showtimes match these filters. Try another city, date, or language.');
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  expect(screen.getByRole('heading',{name:'Future Film 2023'})).toBeInTheDocument();
  expect(screen.getByRole('tab',{name:'Saved showtimes 0'})).toBeInTheDocument();
});

test('coming soon can retry a failed catalogue request',async () => {
  service.getUpcomingMovies.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce([]);
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:'More pages'}));
  fireEvent.click(screen.getByRole('menuitem',{name:'Coming soon'}));
  await screen.findByText('Upcoming films could not be loaded. Please try again.');
  fireEvent.click(screen.getByRole('button',{name:'Try again'}));
  await screen.findByText('No upcoming films to show yet.');
});

test('now showing filters by city and shares film and screening actions',async () => {
  const base=(await service.getPopularMovies()).results[0];
  service.getNowShowingMovies.mockImplementation(async city=>city ? [base] : [base,{...base,id:'another',title:'Another Film'}]);
  service.getMovieShowtimes.mockResolvedValue(null);
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:'More pages'}));
  fireEvent.click(screen.getByRole('menuitem',{name:'Now showing'}));
  await screen.findByRole('article',{name:'Now showing Perfect Days'});
  expect(service.getNowShowingMovies).toHaveBeenCalledWith('Amsterdam');
  fireEvent.change(screen.getByRole('combobox',{name:'Now showing city'}),{target:{value:''}});
  await screen.findByRole('article',{name:'Now showing Another Film'});
  expect(service.getNowShowingMovies).toHaveBeenLastCalledWith(null);
  fireEvent.change(screen.getByRole('textbox',{name:'Search now showing films'}),{target:{value:'Perfect'}});
  expect(screen.queryByRole('article',{name:'Now showing Another Film'})).not.toBeInTheDocument();
  const card=within(screen.getByRole('article',{name:'Now showing Perfect Days'}));
  fireEvent.click(card.getByRole('button',{name:'Save film Perfect Days to watchlist'}));
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toEqual([]);
  fireEvent.click(card.getByRole('button',{name:'Find showtimes'}));
  await card.findByText('No upcoming showtimes match these filters. Try another city, date, or language.');
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  expect(screen.getByRole('heading',{name:'Perfect Days 2023'})).toBeInTheDocument();
});

test.each(['Now showing','Coming soon'])('%s poster grid opens shared film details with live screening actions',async page => {
  Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function() {this.setAttribute('open','');}});
  Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function() {this.removeAttribute('open');}});
  const base=(await service.getPopularMovies()).results[0];
  const film={...base,release_date:'2099-10-22',directors:['A Director'],cast:['An Actor']};
  service.getUpcomingMovies.mockResolvedValue([film]);
  service.getNowShowingMovies.mockResolvedValue([film]);
  service.getMovieShowtimes.mockResolvedValue(film);
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:'More pages'}));
  fireEvent.click(screen.getByRole('menuitem',{name:page}));
  await screen.findByRole('article',{name:`${page === 'Coming soon' ? 'Upcoming' : 'Now showing'} Perfect Days`});
  fireEvent.click(screen.getByRole('button',{name:'Poster grid'}));
  expect(screen.getByRole('button',{name:'Poster grid'})).toHaveAttribute('aria-pressed','true');
  expect(localStorage.getItem('cinecompass_catalogue_view')).toBe('"grid"');
  fireEvent.click(screen.getByRole('button',{name:'Details for Perfect Days'}));
  const dialog=within(screen.getByRole('dialog',{name:'Perfect Days'}));
  expect(dialog.getByText('A Director')).toBeInTheDocument();
  expect(dialog.getByText('An Actor')).toBeInTheDocument();
  expect(dialog.queryByRole('region',{name:'Selected screening'})).not.toBeInTheDocument();
  fireEvent.click(dialog.getByRole('button',{name:'Save film to watchlist'}));
  expect(dialog.getByRole('button',{name:'Remove film from watchlist'})).toHaveAttribute('aria-pressed','true');
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toEqual([]);
  await dialog.findByText('1 screening');
  fireEvent.click(dialog.getByRole('button',{name:'More actions for Perfect Days at 23:58'}));
  fireEvent.click(dialog.getByRole('group',{name:'More actions for Perfect Days'}).querySelector('button[aria-label="Save Perfect Days at 23:58"]')!);
  expect(JSON.parse(localStorage.getItem('cineville_saved_showtimes') || '[]')).toHaveLength(1);
  fireEvent.click(dialog.getByRole('button',{name:'Close film details'}));
  expect(screen.queryByRole('dialog',{name:'Perfect Days'})).not.toBeInTheDocument();
});

test('coming soon sorts within weeks, reverses release weeks, and filters runtimes',async () => {
  const base=(await service.getPopularMovies()).results[0];
  service.getUpcomingMovies.mockResolvedValue([
    {...base,id:'short',title:'Short Film',release_date:'2099-10-22',duration:60,showtimes:[]},
    {...base,id:'long',title:'Long Film',release_date:'2099-10-23',duration:150,showtimes:[]},
    {...base,id:'later',title:'Later Film',release_date:'2099-11-05',duration:90,showtimes:[]}
  ]);
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:'More pages'}));
  fireEvent.click(screen.getByRole('menuitem',{name:'Coming soon'}));
  await screen.findByRole('article',{name:'Upcoming Short Film'});
  const sort=screen.getByRole('combobox',{name:'Sort upcoming films'});
  fireEvent.change(sort,{target:{value:'duration-desc'}});
  expect(screen.getAllByRole('article').map(card=>card.getAttribute('aria-label'))).toEqual(['Upcoming Long Film','Upcoming Short Film','Upcoming Later Film']);
  fireEvent.change(sort,{target:{value:'release-desc'}});
  expect(screen.getAllByRole('article')[0]).toHaveAttribute('aria-label','Upcoming Later Film');
  expect(localStorage.getItem('cinecompass_upcoming_sort')).toBe('"release-desc"');
  fireEvent.click(screen.getByText('Filters'));
  fireEvent.change(screen.getByRole('combobox',{name:'Maximum runtime'}),{target:{value:'90'}});
  expect(screen.queryByRole('article',{name:'Upcoming Long Film'})).not.toBeInTheDocument();
  expect(screen.getAllByRole('article')).toHaveLength(2);
  expect(within(screen.getByRole('combobox',{name:'Maximum runtime'})).getByRole('option',{name:'150 min'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Clear filters'}));
  expect(screen.getAllByRole('article')).toHaveLength(3);
});

test.each([
  ['Now showing','Below the Clouds','Below the Clouds',2025,'678ad4ad-e244-470c-97e4-8405b2f4e548'],
  ['Now showing','Black Girl (re-release)','Black Girl',1966,'bbc8fbc4-a5c3-4a82-a4d9-e7c4a7a16818'],
  ['Coming soon','Below the Clouds','Below the Clouds',2025,'678ad4ad-e244-470c-97e4-8405b2f4e548'],
  ['Coming soon','Black Girl (re-release)','Black Girl',1966,'bbc8fbc4-a5c3-4a82-a4d9-e7c4a7a16818']
] as const)('%s honors a legacy watched-film entry for %s',async (page,title,oldTitle,year,id) => {
  const base=(await service.getPopularMovies()).results[0];
  const movie={...base,id,title,releaseYear:year,release_date:'2099-10-22',showtimes:[]};
  const other={...movie,id:'visible-film',title:'Visible Film'};
  const legacy = JSON.stringify([{id:'older-catalogue-id',title:oldTitle,year}]);
  localStorage.setItem('cinecompass_hidden_movies',legacy);
  service.getUpcomingMovies.mockResolvedValue([movie,other]);
  service.getNowShowingMovies.mockResolvedValue([movie,other]);
  render(<App/>);
  expect(storedFilms(watchedListId)).toEqual([{id:'older-catalogue-id',title:oldTitle,year,posterPath:''}]);
  expect(localStorage.getItem('cinecompass_hidden_movies')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'More pages'}));
  fireEvent.click(screen.getByRole('menuitem',{name:page}));
  await screen.findByRole('article',{name:`${page === 'Coming soon' ? 'Upcoming' : 'Now showing'} Visible Film`});
  expect(screen.queryByRole('article',{name:`${page === 'Coming soon' ? 'Upcoming' : 'Now showing'} ${title}`})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Poster grid'}));
  expect(screen.queryByRole('button',{name:`Details for ${title}`})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Lists'}));
  expect(within(screen.getByRole('navigation',{name:'Movie lists'})).queryByText('Watched')).not.toBeInTheDocument();
  openDiary();
  fireEvent.click(screen.getByRole('button',{name:`Restore ${oldTitle}`}));
  fireEvent.click(screen.getByRole('button',{name:'More pages'}));
  fireEvent.click(screen.getByRole('menuitem',{name:page}));
  expect(await screen.findByRole('button',{name:`Details for ${title}`})).toBeInTheDocument();
});

test('manages independent custom list membership for watched catalogue films', async () => {
  const randomUUID = jest.fn()
    .mockReturnValueOnce('00000000-0000-4000-8000-000000000001')
    .mockReturnValueOnce('00000000-0000-4000-8000-000000000002');
  Object.defineProperty(window, 'crypto', {configurable:true, value:{randomUUID}});
  const base = (await service.getPopularMovies()).results[0];
  service.searchFilms.mockResolvedValue({results:[{...base, directors:['Wim Wenders'], showtimes:[]}],nextCursor:null});
  const app = render(<App/>);
  const openLists = () => fireEvent.click(within(screen.getByRole('navigation',{name:'Main navigation'})).getByRole('button',{name:'Lists'}));
  const create = (name:string) => {
    fireEvent.click(screen.getByRole('button',{name:'New list'}));
    fireEvent.change(screen.getByRole('textbox',{name:'List name'}),{target:{value:name}});
    fireEvent.click(screen.getByRole('button',{name:'Create list'}));
  };

  await screen.findByRole('button',{name:'Perfect Days'});
  openLists();
  create('Rewatch');
  create('Film club');
  fireEvent.click(screen.getByRole('button',{name:'Search for films'}));
  fireEvent.change(screen.getByRole('searchbox',{name:'Film title'}),{target:{value:'Perfect Days'}});
  fireEvent.submit(screen.getByRole('search'));
  const result = within(await screen.findByRole('article',{name:'Search result Perfect Days'}));
  const pickerTrigger = result.getByRole('button',{name:'Add to list: Perfect Days'});
  fireEvent.click(pickerTrigger);
  const picker = within(result.getByRole('group',{name:'Movie lists'}));
  expect(picker.queryByText('Perfect Days')).not.toBeInTheDocument();
  const rewatch = picker.getByRole('checkbox',{name:'Rewatch'});
  const club = picker.getByRole('checkbox',{name:'Film club'});
  expect(picker.getByRole('checkbox',{name:'Hidden'})).toHaveFocus();
  fireEvent.click(rewatch);
  fireEvent.click(club);
  expect(rewatch).toBeChecked();
  expect(club).toBeChecked();
  fireEvent.keyDown(club,{key:'Escape'});
  expect(pickerTrigger).toHaveFocus();
  expect(pickerTrigger).toHaveAttribute('aria-expanded','false');
  fireEvent.click(result.getByRole('button',{name:'Save film Perfect Days to watchlist'}));
  fireEvent.click(result.getByRole('button',{name:'Add a viewing: Perfect Days'}));
  fireEvent.click(screen.getByRole('button',{name:'Save without date'}));
  expect(storedFilms(watchlistId)).toHaveLength(1);
  expect(storedFilms(watchedListId)).toHaveLength(1);
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  expect(screen.getByRole('tab',{name:'Movies 0'})).toBeInTheDocument();
  openLists();
  expect(screen.getByRole('heading',{name:'Film club'})).toBeInTheDocument();
  expect(screen.getByText('Directed by Wim Wenders')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button',{name:'Rename list'}));
  fireEvent.change(screen.getByRole('textbox',{name:'List name'}),{target:{value:'Club picks'}});
  fireEvent.click(screen.getByRole('button',{name:'Save name'}));
  expect(storedLists().find(list => list.name === 'Club picks')).toMatchObject({
    id:'00000000-0000-4000-8000-000000000002',
    films:[{id:base.id,title:base.title,posterPath:base.poster_path,overview:base.overview,directors:['Wim Wenders']}]
  });
  fireEvent.click(screen.getByRole('button',{name:'Remove Perfect Days'}));
  fireEvent.click(screen.getByRole('button',{name:'Delete list'}));
  fireEvent.click(screen.getByRole('button',{name:'Confirm delete'}));
  expect(storedLists().some(list => list.name === 'Club picks')).toBe(false);

  app.unmount();
  render(<App/>);
  await screen.findByRole('heading',{name:'Watchlist'});
  fireEvent.click(screen.getByRole('button',{name:'Rewatch 1'}));
  expect(screen.getByRole('heading',{name:'Perfect Days'})).toBeInTheDocument();
  openDiary();
  fireEvent.click(screen.getByRole('button',{name:'Restore Perfect Days'}));
  fireEvent.click(screen.getByRole('button',{name:'Lists'}));
  expect(within(screen.getByRole('navigation',{name:'Movie lists'})).getByRole('button',{name:'Watchlist 1'})).toBeInTheDocument();
});

test('hides films across browsing views and restores their existing memberships', async () => {
  const movie = (await service.getPopularMovies()).results[0];
  const savedMovie = {id:movie.id,title:movie.title,year:movie.releaseYear,posterPath:movie.poster_path};
  const watchedMovie = {id:'old-id',title:'An Unwanted Film',posterPath:''};
  localStorage.setItem(movieListsKey, JSON.stringify([
    {id:watchlistId,name:'Watchlist',films:[savedMovie]},
    {id:watchedListId,name:'Watched',films:[watchedMovie]},
    {id:'club',name:'Film club',films:[savedMovie]},
  ]));
  service.searchFilms.mockResolvedValue({results:[movie],nextCursor:null});
  service.getNowShowingMovies.mockResolvedValue([movie]);
  service.getUpcomingMovies.mockResolvedValue([{...movie, release_date:'2099-10-22'}]);
  render(<App/>);
  const nav = () => within(screen.getByRole('navigation',{name:'Main navigation'}));
  const chooseList = (name: string) => fireEvent.click(within(screen.getByRole('navigation',{name:'Movie lists'})).getByRole('button',{name}));
  const morePage = (name: string) => {
    fireEvent.click(nav().getByRole('button',{name:'More pages'}));
    fireEvent.click(screen.getByRole('menuitem',{name}));
  };
  await screen.findByRole('button',{name:movie.title});
  fireEvent.click(nav().getByRole('button',{name:'Lists'}));
  openDiary();
  fireEvent.click(screen.getByRole('button',{name:'Move An Unwanted Film to Hidden'}));
  expect(storedFilms(watchedListId)).toEqual([]);
  expect(storedFilms(hiddenListId)).toEqual([watchedMovie]);

  fireEvent.click(nav().getByRole('button',{name:'Search'}));
  fireEvent.change(screen.getByRole('searchbox',{name:'Film title'}),{target:{value:movie.title}});
  fireEvent.submit(screen.getByRole('search'));
  const result = within(await screen.findByRole('article',{name:`Search result ${movie.title}`}));
  fireEvent.click(result.getByRole('button',{name:`Add to list: ${movie.title}`}));
  fireEvent.click(result.getByRole('checkbox',{name:'Hidden'}));
  expect(screen.queryByRole('article',{name:`Search result ${movie.title}`})).not.toBeInTheDocument();
  expect(storedFilms(watchedListId)).toEqual([]);
  expect(storedFilms(watchlistId)).toMatchObject([savedMovie]);
  expect(storedFilms('club')).toEqual([savedMovie]);

  fireEvent.click(nav().getByRole('button',{name:'Schedule'}));
  await screen.findByText('No screenings in this window.');
  fireEvent.click(nav().getByRole('button',{name:'Watchlist'}));
  expect(screen.getByRole('tab',{name:'Movies 0'})).toBeInTheDocument();
  morePage('Now showing');
  await screen.findByText('0 films');
  expect(screen.queryByRole('article',{name:`Now showing ${movie.title}`})).not.toBeInTheDocument();
  morePage('Coming soon');
  await screen.findByText('0 films');
  expect(screen.queryByRole('article',{name:`Upcoming ${movie.title}`})).not.toBeInTheDocument();

  fireEvent.click(nav().getByRole('button',{name:'Lists'}));
  chooseList('Film club 0');
  expect(screen.getByText('No visible films in this list')).toBeInTheDocument();
  chooseList('Hidden 2');
  fireEvent.click(screen.getByRole('button',{name:`Restore ${movie.title}`}));
  chooseList('Film club 1');
  expect(screen.getByRole('heading',{name:movie.title})).toBeInTheDocument();
  expect(storedFilms(hiddenListId)).toEqual([watchedMovie]);
});

test('recovers missing and broken Watched posters while retaining the original entries', async () => {
  const films = Array.from({length:5}, (_, index) => ({
    id:`old-${index}`,title:`A Watched Film ${index}`,year:2022,
    posterPath:index === 0 ? 'https://example.com/obsolete.jpg' : '',
  }));
  localStorage.setItem('cinecompass_watched_movies', JSON.stringify(films));
  service.getFilmPoster.mockImplementation(async id => ({posterPath:`https://example.com/${id}.jpg`}));
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(within(screen.getByRole('navigation',{name:'Main navigation'})).getByRole('button',{name:'Lists'}));
  expect(service.getFilmPoster).not.toHaveBeenCalled();
  openDiary();

  const watched = screen.getByRole('region',{name:'Undated films'});
  fireEvent.error(watched.querySelector('img[src="https://example.com/obsolete.jpg"]')!);
  await waitFor(() => expect(watched.querySelectorAll('img[src^="https://example.com/old-"]')).toHaveLength(5));
  expect(storedFilms(watchedListId)).toEqual(films.map(film => ({...film,posterPath:`https://example.com/${film.id}.jpg`})));
  expect(service.getFilmPoster).toHaveBeenCalledWith('old-4','A Watched Film 4',2022,expect.any(AbortSignal));
  expect(within(watched).getByRole('button',{name:'Restore A Watched Film 0'})).toBeInTheDocument();
});

test('hides watched films per list without removing membership and remembers the filter', async () => {
  const watchedFilm = {id:'older-catalogue-id',title:'Perfect Days',year:2023,posterPath:''};
  const film = {...watchedFilm,id:'current-catalogue-id'};
  localStorage.setItem(movieListsKey, JSON.stringify([
    {id:watchedListId,name:'Watched',films:[watchedFilm]},
    {id:'club',name:'Film club',films:[film]},
    {id:'rewatch',name:'Rewatch',films:[film]},
  ]));
  const openLists = () => fireEvent.click(within(screen.getByRole('navigation',{name:'Main navigation'})).getByRole('button',{name:'Lists'}));
  const choose = (name:string) => fireEvent.click(within(screen.getByRole('navigation',{name:'Movie lists'})).getByRole('button',{name}));
  const app = render(<App/>);
  await screen.findByText('No screenings in this window.');
  openLists();
  choose('Film club 1');
  fireEvent.click(screen.getByRole('checkbox',{name:'Hide watched'}));
  expect(screen.getByText('All films in this list are watched')).toBeInTheDocument();
  expect(screen.queryByRole('heading',{name:'Perfect Days'})).not.toBeInTheDocument();
  expect(storedFilms('club')).toEqual([film]);

  choose('Rewatch 1');
  expect(screen.getByRole('checkbox',{name:'Hide watched'})).not.toBeChecked();
  expect(screen.getByRole('heading',{name:'Perfect Days'})).toBeInTheDocument();
  app.unmount();

  render(<App/>);
  await screen.findByRole('heading',{name:'Rewatch'});
  choose('Film club 0');
  expect(screen.getByRole('checkbox',{name:'Hide watched'})).toBeChecked();
  fireEvent.click(screen.getByRole('checkbox',{name:'Hide watched'}));
  expect(screen.getByRole('heading',{name:'Perfect Days'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox',{name:'Hide watched'}));

  openDiary();
  fireEvent.click(screen.getByRole('button',{name:'Restore Perfect Days'}));
  fireEvent.click(screen.getByRole('button',{name:'Lists'}));
  choose('Film club 1');
  expect(screen.getByRole('checkbox',{name:'Hide watched'})).toBeChecked();
  expect(screen.getByRole('heading',{name:'Perfect Days'})).toBeInTheDocument();
});

test('can plan backwards from a later screening', async () => {
  const initial = await service.getPopularMovies();
  const base = initial.results[0];
  const showtime = base.showtimes[0];
  const early = {...base, id: 'early', title: 'Early Film', showtimes: [
    {...showtime, id: 'early-time', startDate: '2026-10-01T16:00:00Z', endDate: '2026-10-01T18:00:00Z'},
  ]};
  const late = {...base, id: 'late', title: 'Late Film', showtimes: [
    {...showtime, id: 'late-time', startDate: '2026-10-01T18:05:00Z', endDate: '2026-10-01T20:00:00Z'},
  ]};
  service.getPopularMovies.mockResolvedValue({...initial, results: [early, late]});
  render(<App/>);
  await screen.findByRole('button',{name:'Late Film'});
  fireEvent.click(screen.getByRole('button',{name:/Plan after Late Film/}));
  expect(screen.queryByRole('button',{name:'Early Film'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Plan before'}));
  expect(screen.getByText('Before Late Film')).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Early Film'})).toBeInTheDocument();
});

test('applies relative presets and clears individual filter chips', async () => {
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  const shortcuts = screen.getByRole('combobox',{name:'Date shortcuts'});
  expect(within(shortcuts).getAllByRole('option').map(option => option.textContent)).toEqual(['Today','Tomorrow']);
  expect(shortcuts).toHaveDisplayValue('Thursday 1 October');
  expect(shortcuts.parentElement?.previousElementSibling).toHaveAccessibleName('Previous day');
  expect(shortcuts.parentElement?.nextElementSibling).toHaveAccessibleName('Next day');
  fireEvent.change(shortcuts,{target:{value:'tomorrow'}});
  expect(shortcuts).toHaveDisplayValue('Friday 2 October');
  expect(screen.getByLabelText('To')).toHaveValue('2026-10-02');
  fireEvent.input(screen.getByLabelText('To'),{target:{value:'2026-10-04'}});
  expect(shortcuts).toHaveDisplayValue('Friday 2 October – Sunday 4 October');
  expect(screen.getByLabelText('From')).toHaveValue('2026-10-02');
  expect(screen.getByLabelText('To')).toHaveValue('2026-10-04');
  fireEvent.change(screen.getByRole('textbox',{name:'Search films'}),{target:{value:'Perfect'}});
  fireEvent.click(screen.getByRole('button',{name:'Save current filters'}));
  fireEvent.change(screen.getByLabelText('Preset name'),{target:{value:'Cinema week'}});
  fireEvent.change(screen.getByLabelText('Dates on apply'),{target:{value:'nextWeek'}});
  fireEvent.click(screen.getByRole('button',{name:'Save preset'}));
  expect(screen.queryByRole('button',{name:'Remove filter Search “Perfect”'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Show active filters'}));
  fireEvent.click(screen.getByRole('button',{name:'Remove filter Search “Perfect”'}));
  expect(screen.getByRole('textbox',{name:'Search films'})).toHaveValue('');
  jest.spyOn(dateUtils,'getCurrentDateInAmsterdam').mockReturnValue('2026-10-08');
  fireEvent.click(screen.getByRole('button',{name:'Apply again'}));
  expect(screen.getByLabelText('From')).toHaveValue('2026-10-12');
  expect(screen.getByRole('textbox',{name:'Search films'})).toHaveValue('Perfect');
  fireEvent.click(screen.getByRole('button',{name:'Hide active filters'}));
  expect(screen.queryByRole('list',{name:'Active filters'})).not.toBeInTheDocument();
});

test('groups saved films by next local screening and upcoming catalogue releases', async () => {
  const base = (await service.getPopularMovies()).results[0];
  const films = [
    {id:'playing',title:'Playing Film',posterPath:''},
    {id:'upcoming',title:'Upcoming Film',posterPath:''},
    {id:'unlisted',title:'Unlisted Film',posterPath:''},
  ];
  localStorage.setItem(movieListsKey, JSON.stringify([{id:watchlistId,name:'Watchlist',films}]));
  service.getWatchlistAvailability.mockResolvedValue({
    playing:'2026-10-04T18:00:00Z', upcoming:null, unlisted:null,
  });
  service.getUpcomingMovies.mockResolvedValue([{...base, id:'upcoming', release_date:'2026-10-12'}]);
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button',{name:'Watchlist'}));
  const playing = await screen.findByRole('heading',{name:'Playing now 1'});
  expect(playing.nextElementSibling).toHaveAccessibleName('Saved Playing Film');
  const upcoming = screen.getByRole('heading',{name:'Upcoming 1'});
  expect(upcoming.nextElementSibling).toHaveAccessibleName('Saved Upcoming Film');
  const unlisted = screen.getByRole('heading',{name:'No published screenings 1'});
  expect(unlisted.nextElementSibling).toHaveAccessibleName('Saved Unlisted Film');
  expect(service.getWatchlistAvailability).toHaveBeenCalledWith(['playing','unlisted','upcoming'],'Amsterdam',expect.any(AbortSignal));
});

test('undo restores a watched film to the programme and restores a removed screening', async () => {
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'Add a viewing: Perfect Days'}));
  fireEvent.click(screen.getByRole('button',{name:'Save without date'}));
  expect(screen.queryByRole('button',{name:'Perfect Days'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Undo'}));
  expect(screen.getByRole('button',{name:'Perfect Days'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Save Perfect Days at 23:58'}));
  fireEvent.click(screen.getByRole('button',{name:'Remove Perfect Days at 23:58'}));
  expect(screen.getByRole('button',{name:'Save Perfect Days at 23:58'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Undo'}));
  expect(screen.getByRole('button',{name:'Remove Perfect Days at 23:58'})).toBeInTheDocument();
});

test('reopens a recently viewed film from Search and clears the history', async () => {
  const film = (await service.getPopularMovies()).results[0];
  service.getFilm.mockResolvedValue(film);
  render(<App/>);
  fireEvent.click(await screen.findByRole('button',{name:'Perfect Days'}));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Close film details'}));
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button',{name:'Search'}));
  const recent = screen.getByRole('region',{name:'Recently viewed films'});
  fireEvent.click(within(recent).getByRole('button',{name:'Perfect Days'}));
  expect(await screen.findByRole('dialog')).toHaveAccessibleName('Perfect Days');
  expect(service.getFilm).toHaveBeenCalledWith('film', expect.any(AbortSignal));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Close film details'}));
  fireEvent.click(within(recent).getByRole('button',{name:'Clear recent films'}));
  expect(screen.queryByRole('region',{name:'Recently viewed films'})).not.toBeInTheDocument();
});

test('opens the exact screening in a deep link', async () => {
  const film = (await service.getPopularMovies()).results[0];
  service.getFilm.mockResolvedValue(film);
  window.history.replaceState(null, '', '#schedule?film=film&screening=screening&date=2026-10-01&city=Amsterdam');
  render(<App/>);
  const dialog = await screen.findByRole('dialog',{name:'Perfect Days'});
  expect(within(dialog).getByRole('region',{name:'Selected screening'})).toBeInTheDocument();
  expect(service.getMovieShowtimes).toHaveBeenCalledWith('film',expect.objectContaining({
    selectedCity:'Amsterdam', startDate:'2026-10-01', endDate:'2026-10-01',
  }));
  fireEvent.click(within(dialog).getByRole('button',{name:'Close film details'}));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(window.location.hash).toBe('#schedule');
});

test('restores the scroll position and search results when returning to a page', async () => {
  const scroll = jest.spyOn(window,'scrollTo').mockImplementation(() => {});
  let top = 0;
  const descriptor = Object.getOwnPropertyDescriptor(window, 'scrollY')!;
  Object.defineProperty(window, 'scrollY', {configurable:true, get:() => top});
  try {
    const film = (await service.getPopularMovies()).results[0];
    service.searchFilms.mockResolvedValue({results:[film],nextCursor:null});
    render(<App/>);
    await screen.findByRole('button',{name:'Perfect Days'});
    const nav = within(screen.getByRole('navigation',{name:'Main navigation'}));
    fireEvent.click(nav.getByRole('button',{name:'Search'}));
    const search = within(screen.getByRole('search'));
    fireEvent.change(search.getByRole('searchbox',{name:'Film title'}),{target:{value:film.title}});
    fireEvent.submit(screen.getByRole('search'));
    await screen.findByRole('article',{name:'Search result Perfect Days'});
    top = 400;
    fireEvent.click(nav.getByRole('button',{name:'Schedule'}));
    await waitFor(() => expect(scroll).toHaveBeenCalledWith(0,0));
    top = 0;
    fireEvent.click(nav.getByRole('button',{name:'Search'}));
    expect(screen.getByRole('article',{name:'Search result Perfect Days'})).toBeInTheDocument();
    await waitFor(() => expect(scroll).toHaveBeenCalledWith(0,400));
  } finally {
    Object.defineProperty(window, 'scrollY', descriptor);
  }
});

test('keeps reservation status across reload and provides directions to the saved cinema', async () => {
  const app = render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'Save Perfect Days at 23:58'}));
  fireEvent.click(screen.getByRole('button',{name:'Watchlist'}));
  fireEvent.click(screen.getByRole('tab',{name:'Saved showtimes 1'}));
  const screening = within(screen.getByRole('article',{name:'Saved screening for Perfect Days at 23:58'}));
  expect(screening.getByLabelText('Reservation status')).toHaveValue('saved');
  fireEvent.change(screening.getByLabelText('Reservation status'),{target:{value:'confirmed'}});
  const apple = new URL(screening.getByRole('link',{name:'Apple Maps'}).getAttribute('href')!);
  expect(apple.searchParams.get('destination')).toBe('Eye, Amsterdam');
  const transit = new URL(screening.getByRole('link',{name:'Public transport'}).getAttribute('href')!);
  expect(transit.searchParams.get('travelmode')).toBe('transit');
  app.unmount();
  render(<App/>);
  fireEvent.click(screen.getByRole('tab',{name:'Saved showtimes 1'}));
  expect(screen.getByLabelText('Reservation status')).toHaveValue('confirmed');
});

test('records repeated visits with ratings and summarizes annual viewing time', async () => {
  jest.spyOn(window.crypto,'randomUUID')
    .mockReturnValueOnce('00000000-0000-4000-8000-000000001001')
    .mockReturnValueOnce('00000000-0000-4000-8000-000000001002');
  window.history.replaceState(null, '', '#diary');
  render(<App/>);
  await screen.findByRole('heading',{name:'Viewing diary'});
  for (const date of ['2026-09-01','2026-09-05']) {
    fireEvent.click(screen.getByRole('button',{name:'Add a viewing'}));
    const form = within(screen.getByRole('form',{name:'Add a viewing'}));
    fireEvent.change(form.getByLabelText('Film title'),{target:{value:'Perfect Days'}});
    fireEvent.change(form.getByLabelText('Viewing date'),{target:{value:date}});
    fireEvent.change(form.getByLabelText('Runtime in minutes'),{target:{value:'123'}});
    fireEvent.change(form.getByLabelText('Rating'),{target:{value:'5'}});
    fireEvent.change(form.getByLabelText('Personal review'),{target:{value:'A second look.'}});
    fireEvent.click(form.getByRole('button',{name:'Save viewing'}));
  }
  expect(screen.getAllByRole('heading',{name:'Perfect Days'})).toHaveLength(2);
  expect(screen.getAllByLabelText('Rating 5 of 5')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button',{name:'Year in cinema'}));
  const recap = within(screen.getByRole('region',{name:'Year in cinema'}));
  expect(recap.getByLabelText('Sep 2 visits')).toBeInTheDocument();
  expect(recap.getByText('4h 6m')).toBeInTheDocument();
  expect(recap.queryByText('Cineville subscription')).not.toBeInTheDocument();
});

test('stores cinema and auditorium preferences and shows a feasible screening with its departure time', async () => {
  service.getTheaters.mockResolvedValue([{name:'Amsterdam',theaters:[
    {id:'eye',name:'Eye',city:'Amsterdam',address:'IJpromenade 1',website:'https://www.eyefilm.nl'},
  ]}]);
  const response = await service.getPopularMovies();
  const film = response.results[0];
  const future = {...film,showtimes:[{...film.showtimes[0],startDate:'2026-10-01T14:00:00Z',endDate:'2026-10-01T16:00:00Z'}]};
  service.getPopularMovies.mockResolvedValue({...response,results:[future]});
  render(<App/>);
  await screen.findByRole('button',{name:'Perfect Days'});
  fireEvent.click(screen.getByRole('button',{name:'Eye'}));
  const profile = within(screen.getByRole('dialog',{name:'Eye'}));
  expect(profile.getByText(/IJpromenade 1/)).toBeInTheDocument();
  expect(profile.getByRole('link',{name:'Cinema website'})).toHaveAttribute('href','https://www.eyefilm.nl');
  await profile.findByRole('button',{name:'Perfect Days'});
  fireEvent.change(profile.getByLabelText('Journey from home (min)'),{target:{value:'25'}});
  fireEvent.click(profile.getByLabelText('Preferred cinema'));
  fireEvent.click(profile.getByRole('button',{name:'Add auditorium'}));
  fireEvent.change(profile.getByLabelText('Room name'),{target:{value:'Cinema 1'}});
  fireEvent.change(profile.getByLabelText('Seating notes'),{target:{value:'Middle of row G'}});
  fireEvent.click(profile.getByRole('button',{name:'Save cinema preferences'}));
  fireEvent.click(profile.getByRole('button',{name:'Close cinema profile'}));
  expect(screen.getByText('Leave by 15:25')).toBeInTheDocument();
  expect(screen.queryByText('What can I watch right now?')).not.toBeInTheDocument();
});

test('combines custom list filters and removes only the selected list chip', async () => {
  const original = await service.getPopularMovies();
  const base = original.results[0];
  const other = {...base,id:'other',title:'Another Film',showtimes:[{...base.showtimes[0],id:'another-screening'}]};
  const excluded = {...base,id:'unsaved',title:'Unlisted in Lists',showtimes:[{...base.showtimes[0],id:'unlisted-screening'}]};
  service.getPopularMovies.mockResolvedValue({...original,results:[base,other,excluded]});
  localStorage.setItem(movieListsKey, JSON.stringify([
    {id:'club',name:'Film club',films:[{id:base.id,title:base.title,posterPath:''}]},
    {id:'classics',name:'Classics',films:[{id:other.id,title:other.title,posterPath:''}]},
  ]));
  render(<App/>);
  await screen.findByRole('button',{name:'Unlisted in Lists'});
  expect(screen.getByText('On Film club')).toBeVisible();
  expect(screen.getByText('On Classics')).toBeVisible();
  fireEvent.click(screen.getByText('Movie lists',{selector:'summary'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'Film club'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'Classics'}));
  expect(screen.getByRole('button',{name:'Perfect Days'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Another Film'})).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Unlisted in Lists'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Show active filters'}));
  fireEvent.click(screen.getByRole('button',{name:'Remove filter Classics'}));
  expect(screen.queryByRole('button',{name:'Another Film'})).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Perfect Days'})).toBeInTheDocument();
});

test('dating a watched film keeps it hidden until the last viewing is removed', async () => {
  jest.spyOn(window.crypto,'randomUUID').mockReturnValue('00000000-0000-4000-8000-000000001003');
  render(<App/>);
  fireEvent.click(await screen.findByRole('button',{name:'Add a viewing: Perfect Days'}));
  fireEvent.click(screen.getByRole('button',{name:'Save without date'}));
  openDiary();
  fireEvent.click(screen.getByRole('button',{name:'Add date for Perfect Days'}));
  expect(screen.getByLabelText('Viewing date')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Viewing date'),{target:{value:'2026-09-30'}});
  fireEvent.click(screen.getByRole('button',{name:'Save viewing'}));
  expect(storedFilms(watchedListId)).toEqual([]);
  expect(screen.getByRole('img',{name:'Perfect Days poster'})).toHaveAttribute('src','https://example.com/poster.jpg');
  fireEvent.click(screen.getByRole('button',{name:'Year in cinema'}));
  fireEvent.click(screen.getByRole('button',{name:/Sep, 1 visit/}));
  expect(screen.getByRole('heading',{name:'September 2026'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Week'}));
  fireEvent.click(screen.getByRole('button',{name:/Wed, 1 visit/}));
  expect(screen.getByRole('heading',{name:'30 September 2026'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Schedule'}));
  await screen.findByText('No screenings in this window.');
  openDiary();
  fireEvent.click(screen.getByRole('button',{name:'Edit viewing of Perfect Days'}));
  fireEvent.click(screen.getByRole('button',{name:'Remove viewing'}));
  fireEvent.click(screen.getByRole('button',{name:'Schedule'}));
  expect(await screen.findByRole('button',{name:'Perfect Days'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Undo'}));
  expect(screen.queryByRole('button',{name:'Perfect Days'})).not.toBeInTheDocument();
});

test('a manual catalogue selection hides the matching film and preserves its poster and release year', async () => {
  const film = (await service.getPopularMovies()).results[0];
  service.searchFilms.mockResolvedValue({results:[film],nextCursor:null});
  jest.spyOn(window.crypto,'randomUUID').mockReturnValue('00000000-0000-4000-8000-000000001004');
  window.history.replaceState(null,'','#lists?list=watched');
  render(<App/>);
  fireEvent.click(await screen.findByRole('button',{name:'Add a viewing'}));
  fireEvent.change(screen.getByLabelText('Film title'),{target:{value:'Perfect'}});
  fireEvent.click(screen.getByRole('button',{name:'Find film'}));
  fireEvent.click(await screen.findByRole('button',{name:'Perfect Days 2023'}));
  expect(screen.getByLabelText('Release year')).toHaveValue(2023);
  fireEvent.click(screen.getByRole('button',{name:'Save viewing'}));
  expect(screen.getByRole('img',{name:'Perfect Days poster'})).toHaveAttribute('src',film.poster_path);
  fireEvent.click(screen.getByRole('button',{name:'Schedule'}));
  await screen.findByText('No screenings in this window.');
});

test('schedule preselects the exact screening, supports cancel, and records an edited past visit', async () => {
  jest.spyOn(window.crypto,'randomUUID').mockReturnValue('00000000-0000-4000-8000-000000001005');
  const response = await service.getPopularMovies();
  const film = response.results[0];
  const first = film.showtimes[0];
  const second = {...first,id:'other',theaterName:'Filmhallen',theaterId:'filmhallen',subtitles:'en, nl'};
  service.getPopularMovies.mockResolvedValue({...response, results:[{...film,directors:['Wim Wenders'],showtimes:[first,second]}]});
  render(<App/>);
  const row = within(await screen.findByRole('article',{name:/Perfect Days at .*Filmhallen/}));
  fireEvent.click(row.getByRole('button',{name:'Add a viewing: Perfect Days'}));
  fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
  expect(localStorage.getItem('cinecompass_viewing_diary')).toBeNull();
  fireEvent.click(row.getByRole('button',{name:'Add a viewing: Perfect Days'}));
  const editor = within(screen.getByRole('dialog',{name:'Add a viewing'}));
  expect(editor.getByText('Filmhallen · Amsterdam · 2026-10-01 · 23:58')).toBeVisible();
  const details = editor.getByText('Edit film and screening details');
  expect(details.closest('details')).not.toHaveAttribute('open');
  fireEvent.click(details);
  expect(editor.getByLabelText('Film title')).toHaveValue('Perfect Days');
  expect(editor.getByLabelText('Cinema')).toHaveValue('Filmhallen');
  expect(editor.getByLabelText('City')).toHaveValue('Amsterdam');
  expect(editor.getByLabelText('Viewing date')).toHaveValue('2026-10-01');
  expect(editor.getByLabelText('Start time')).toHaveValue('23:58');
  expect(editor.getByLabelText('Audio language')).toHaveValue('ja');
  expect(editor.getByLabelText('Subtitles')).toHaveValue('en, nl');
  expect(editor.getByLabelText('Directors')).toHaveValue('Wim Wenders');
  expect(editor.getByLabelText('Runtime in minutes')).toHaveValue(123);
  expect(editor.getByRole('button',{name:'Save viewing'})).toBeDisabled();
  fireEvent.change(editor.getByLabelText('Viewing date'),{target:{value:'2026-09-30'}});
  fireEvent.click(editor.getByRole('button',{name:'Save viewing'}));
  expect(JSON.parse(localStorage.getItem('cinecompass_viewing_diary')!)).toMatchObject([
    {filmId:film.id,posterPath:film.poster_path,releaseYear:2023,cinemaId:'filmhallen',screeningId:'',date:'2026-09-30'},
  ]);
  expect(screen.queryByRole('button',{name:'Perfect Days'})).not.toBeInTheDocument();
});
