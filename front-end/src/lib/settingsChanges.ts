import { cinemaListsKey, programmePresetsKey, recentFilmsKey, viewingDiaryKey } from './accountStorage';
import { hiddenListId, movieListsKey, readMovieLists } from './movieLists';
import { defaultScreeningReminders, screeningRemindersKey, validScreeningReminders } from './screeningReminders';

type Values = Record<string, string>;
type Edit = {id: string; index?: number; item?: object; listId?: string};
type Changes = {
  values?: Record<string, string | null>;
  lists?: Edit[];
  films?: Edit[];
  collections?: Record<string, Edit[]>;
  hiddenNotifications?: Record<string, string | null>;
};
const collections = new Map([
  [cinemaListsKey, 'name'], [programmePresetsKey, 'name'], [recentFilmsKey, 'id'],
  [viewingDiaryKey, 'id'], ['cineville_saved_showtimes', 'showtimeId'],
]);

// Apply removals first. An insertion shifts the following items without resending them.
function edits<T extends object>(before: T[], after: T[], idOf: (item: T) => string): Edit[] {
  const old = new Map(before.map(item => [idOf(item), item]));
  const keep = new Set(after.map(idOf));
  const result: Edit[] = before.map(idOf).filter(id => !keep.has(id)).map(id => ({id}));
  const order = before.map(idOf).filter(id => keep.has(id));
  after.forEach((item, index) => {
    const id = idOf(item);
    if (order[index] !== id) {
      const previous = order.indexOf(id, index);
      if (previous !== -1) order.splice(previous, 1);
      order.splice(index, 0, id);
    } else if (JSON.stringify(old.get(id)) === JSON.stringify(item)) return;
    result.push({id, index, item});
  });
  return result;
}

function listChanges(before: Values, after: Values, changes: Changes) {
  const previous = readMovieLists(before);
  const next = readMovieLists(after);
  const metadata = ({id, name, hideWatched}: typeof next[number]) => ({id, name, hideWatched});
  const lists = edits(previous.map(metadata), next.map(metadata), list => list.id);
  if (lists.length) changes.lists = lists;
  const films = next.flatMap(list => {
    const old = previous.find(entry => entry.id === list.id)?.films ?? [];
    return edits(old, list.films, film => film.id).map(edit => ({...edit, listId:list.id}));
  });
  if (films.length) changes.films = films;
}

function reminderChanges(before: Values, after: Values, changes: Changes) {
  const read = (values: Values) => {
    try {
      const stored: unknown = JSON.parse(values[screeningRemindersKey] ?? 'null');
      if (validScreeningReminders(stored)) return stored;
    } catch { /* Use the same defaults as the reminders controls. */ }
    return defaultScreeningReminders;
  };
  const {hiddenFilms: old = {}, ...prior} = read(before);
  const {hiddenFilms: next = {}, ...current} = read(after);
  const previousTitles = new Map(Object.entries(old));
  const currentTitles = new Map(Object.entries(next));
  const ids = new Set([...Object.keys(old), ...Object.keys(next)]);
  const edits = Array.from(ids).flatMap(id => previousTitles.get(id) === currentTitles.get(id)
    ? [] : [[id, currentTitles.get(id) ?? null] as const]);
  if (edits.length) changes.hiddenNotifications = Object.fromEntries(edits);
  if (JSON.stringify(prior) !== JSON.stringify(current))
    (changes.values ??= {})[screeningRemindersKey] = JSON.stringify(current);
}

// Related edits (e.g. dating an undated film) commit together under one revision.
export function settingsChanges(before: Values, after: Values, userId: string, revision: number) {
  const changes: Changes = {};
  for (const key of Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))) {
    if (before[key] === after[key]) continue;
    const field = collections.get(key);
    if (key === movieListsKey) listChanges(before, after, changes);
    else if (key === screeningRemindersKey) reminderChanges(before, after, changes);
    else if (field) {
      const read = (values: Values): Record<string,string>[] => JSON.parse(values[key] ?? '[]');
      const items = edits(read(before), read(after), item => item[field]);
      if (items.length) (changes.collections ??= {})[key] = items;
    } else (changes.values ??= {})[key] = after[key] ?? null;
  }
  const owner = {userId, revision};
  const count = Object.keys(changes).length;
  if (!count) return null;
  if (count === 1 && changes.films?.length === 1 && changes.films[0].listId === hiddenListId) {
    const {id, item, index} = changes.films[0];
    return {path:'/settings/hidden-films', method:'POST', body:{...owner, id, hidden:!!item, film:item, index}};
  }
  const notifications = Object.entries(changes.hiddenNotifications ?? {});
  if (count === 1 && notifications.length === 1) {
    const [id, title] = notifications[0];
    return {path:'/notifications/hidden-films', method:'POST', body:{...owner, id, hidden:title !== null, title}};
  }
  return {path:'/settings', method:'PATCH', body:{...owner, ...changes}};
}
