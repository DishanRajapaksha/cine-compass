import React, { useContext } from 'react';
import { Movie, SavedFilm } from '../types/Movie';
import { MovieListsContext } from './MovieListAction';

export default function FilmLists({film}: {film: Movie | SavedFilm}) {
  const memberships = useContext(MovieListsContext)?.memberships;
  const names = memberships?.filter(list => list.contains(film)).map(list => list.name);
  if (!names?.length) return null;
  return <span className="cc-film-lists">On {names.join(' · ')}</span>;
}
