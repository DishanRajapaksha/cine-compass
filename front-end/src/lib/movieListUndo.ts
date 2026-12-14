import { MovieList } from '../types/Movie';

type Update = (lists: MovieList[]) => MovieList[];

/** Reverse membership changes without rolling back edits to other films or lists. */
export function reverseListChanges(before: MovieList[], after: MovieList[]): Update {
  const nextLists = new Map(after.map(list => [list.id, list]));
  const changes = before.flatMap((list, index) => {
    const next = nextLists.get(list.id);
    if (!next) return [{list, index, deleted: true, removed: [], added: new Set<string>()}];
    const previously = new Set(list.films.map(film => film.id));
    const afterwards = new Set(next.films.map(film => film.id));
    const removed = list.films.filter(film => !afterwards.has(film.id));
    const added = new Set(next.films.filter(film => !previously.has(film.id)).map(film => film.id));
    return removed.length || added.size ? [{list, index, deleted: false, removed, added}] : [];
  });
  return current => {
    const result = [...current];
    for (const {list, index, deleted, removed, added} of changes) {
      const currentIndex = result.findIndex(entry => entry.id === list.id);
      if (deleted && currentIndex === -1) {
        result.splice(index, 0, list);
      } else if (!deleted && currentIndex !== -1) {
        const latest = result[currentIndex];
        const films = latest.films.filter(film => !added.has(film.id));
        const ids = new Set(films.map(film => film.id));
        for (const film of removed) {
          if (!ids.has(film.id)) films.splice(list.films.indexOf(film), 0, film);
        }
        result[currentIndex] = {...latest, films};
      }
    }
    return result;
  };
}
