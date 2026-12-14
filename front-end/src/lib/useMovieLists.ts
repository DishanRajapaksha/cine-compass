import { useCallback, useEffect, useState } from 'react';
import { MovieList, SavedFilm } from '../types/Movie';
import { setPreference, snapshot } from './accountStorage';
import { hiddenListId, isBuiltInList, legacyListKeys, movieListsKey, readMovieLists, watchedListId } from './movieLists';
import { createWatchedMovieMatcher } from './watchedMovies';
import { OfferUndo } from './useUndo';
import { reverseListChanges } from './movieListUndo';

export default function useMovieLists(offerUndo: OfferUndo) {
  const [lists, setLists] = useState(() => {
    try { return readMovieLists(snapshot()); }
    catch { return readMovieLists({}); }
  });
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const migrated = snapshot()[movieListsKey];
      if (migrated !== undefined) setPreference(movieListsKey, migrated);
      for (const key of legacyListKeys) localStorage.removeItem(key);
    } catch {
      setError('Movie lists could not be loaded. Check your browser storage and try again.');
    }
    const sync = (event: StorageEvent) => {
      if (event.key === movieListsKey || event.key === null) setLists(readMovieLists(snapshot()));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const update = useCallback((change: (current: MovieList[]) => MovieList[]) => {
    try {
      const current = readMovieLists(snapshot());
      const next = change(current);
      const serialized = JSON.stringify(next);
      if (serialized !== JSON.stringify(current)) setPreference(movieListsKey, serialized);
      setLists(next);
      setError('');
      return true;
    } catch {
      setError('Movie lists could not be saved. Check your browser storage and try again.');
      return false;
    }
  }, []);

  const updateWithUndo = (change: (current: MovieList[]) => MovieList[], message: string) => {
    let reverse: ReturnType<typeof reverseListChanges> | undefined;
    const ok = update(current => {
      const next = change(current);
      reverse = reverseListChanges(current, next);
      return next;
    });
    if (ok && reverse) {
      const applyReverse = reverse;
      offerUndo(message, () => update(applyReverse));
    }
    return ok;
  };
  const changeFilms = (id: string, change: (films: SavedFilm[]) => SavedFilm[], message?: string) => {
    const transform = (current: MovieList[]) =>
      current.map(list => list.id === id ? {...list, films: change(list.films)} : list);
    return message ? updateWithUndo(transform, message) : update(transform);
  };
  const removeFilm = (listId: string, filmId: string) =>
    changeFilms(listId, films => films.filter(film => film.id !== filmId),
      listId === hiddenListId || listId === watchedListId ? 'Film restored.' : 'Film removed from list.');

  return {
    lists, error, update, changeFilms, removeFilm,
    toggleFilm: (id: string, film: SavedFilm) => {
      const member = lists.some(list => list.id === id && list.films.some(entry => entry.id === film.id));
      const message = member ? 'Film removed from list.' : id === hiddenListId ? 'Film hidden.' : undefined;
      return changeFilms(id, films =>
        films.some(existing => existing.id === film.id) ? films.filter(existing => existing.id !== film.id) : [...films, film],
        message);
    },
    moveWatchedToHidden: (film: SavedFilm) => updateWithUndo(current => current.map(list => {
      if (list.id === watchedListId) return {...list, films: list.films.filter(entry => entry.id !== film.id)};
      if (list.id === hiddenListId && !createWatchedMovieMatcher(list.films)(film)) return {...list, films: [...list.films, film]};
      return list;
    }), 'Film moved to Hidden.'),
    create: (name: string) => {
      const id = window.crypto.randomUUID();
      return update(current => [...current, {id, name, films: []}]) ? id : undefined;
    },
    rename: (id: string, name: string) =>
      !isBuiltInList(id) && update(current => current.map(list => list.id === id ? {...list, name} : list)),
    setHideWatched: (id: string, hideWatched: boolean) =>
      !isBuiltInList(id) && update(current => current.map(list => list.id === id ? {...list, hideWatched} : list)),
    remove: (id: string) =>
      !isBuiltInList(id) && updateWithUndo(current => current.filter(list => list.id !== id), 'List deleted.'),
  };
}
