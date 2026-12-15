import { useEffect, useMemo, useState } from 'react';
import { SavedFilm } from '../types/Movie';
import { setPreference, viewingDiaryKey } from './accountStorage';
import { watchedListId } from './movieLists';
import { readStorage } from './schedule';
import useMovieLists from './useMovieLists';
import { OfferUndo } from './useUndo';
import { compareViewings, isViewingDiary, sameViewing, Viewing } from './viewingDiary';
import { createWatchedMovieMatcher } from './watchedMovies';

const read = () => readStorage(viewingDiaryKey, [], isViewingDiary).sort(compareViewings);
const identity = (entry: Viewing) => ({id:entry.filmId || '', title:entry.title, year:entry.releaseYear});

export default function useViewingDiary(store: ReturnType<typeof useMovieLists>, offerUndo: OfferUndo) {
  const [viewings, setViewings] = useState(read);
  // Keep undated marks in the original account slot so older clients and MCP can still contribute.
  const marks = store.lists.find(list => list.id === watchedListId)!.films;
  const dated = useMemo(() => viewings.map(identity).filter(film => film.id || film.year), [viewings]);
  const undated = useMemo(() => {
    const recorded = createWatchedMovieMatcher(dated);
    return marks.filter(film => !recorded(film));
  }, [marks, dated]);
  const watched = useMemo(() => [...dated, ...marks], [dated, marks]);

  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (event.key === viewingDiaryKey || event.key === null) setViewings(read());
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  function write(next: Viewing[]) {
    try {
      setPreference(viewingDiaryKey, JSON.stringify(next));
      setViewings(next);
      return true;
    } catch {
      return false;
    }
  }

  function saveViewing(viewing: Viewing) {
    const current = read();
    const id = current.find(record => sameViewing(record, viewing))?.id || viewing.id || window.crypto.randomUUID();
    const next = [{...viewing,id}, ...current.filter(record => record.id !== id)].sort(compareViewings);
    if (!write(next)) return false;
    // Only consume an undated mark once the dated record is safely stored.
    const matches = createWatchedMovieMatcher([identity(viewing)]);
    if (marks.some(matches)) store.changeFilms(watchedListId, films => films.filter(film => !matches(film)));
    return true;
  }

  function removeViewing(viewing: Viewing) {
    const current = read();
    const removed = current.find(entry => entry.id === viewing.id);
    if (!removed || !write(current.filter(entry => entry.id !== viewing.id))) return false;
    offerUndo('Viewing removed.', () => {
      const remaining = read();
      return remaining.some(entry => sameViewing(entry, removed)) || write([...remaining, removed].sort(compareViewings));
    });
    return true;
  }

  function markUndated(film: SavedFilm) {
    if (createWatchedMovieMatcher(watched)(film)) return true;
    return store.changeFilms(watchedListId, films => [...films, film], 'Added to diary without a date.');
  }

  return {viewings, watched, undated, saveViewing, removeViewing, markUndated};
}
