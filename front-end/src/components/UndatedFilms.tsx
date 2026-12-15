import React from 'react';
import { watchedListId } from '../lib/movieLists';
import useMovieLists from '../lib/useMovieLists';
import useWatchedPosters from '../lib/useWatchedPosters';
import { fromFilm, Viewing } from '../lib/viewingDiary';
import { SavedFilm } from '../types/Movie';
import ListFilm from './ListFilm';

type Props = {
  films: SavedFilm[];
  store: ReturnType<typeof useMovieLists>;
  open: (viewing: Viewing, trigger: HTMLElement) => void;
};

export default function UndatedFilms({films, store, open}: Props) {
  const reportBroken = useWatchedPosters(films, store.update);
  return <section aria-label="Undated films" className="cc-undated">
    <div>
      <p>These films are hidden from the programme. Add a viewing date to include them in your statistics.</p>
    </div>
    <ul className="cc-list-films">
      {films.map(film => <ListFilm key={film.id} film={film} removeLabel="Restore"
        onDate={trigger => open({...fromFilm(film), date:''}, trigger)}
        onMoveToHidden={() => store.moveWatchedToHidden(film)}
        onPosterError={reportBroken}
        onRemove={() => store.removeFilm(watchedListId, film.id)}/>)}
    </ul>
  </section>;
}
