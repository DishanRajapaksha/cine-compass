import React, { createContext, useContext, useState } from 'react';
import { BookPlus } from 'lucide-react';
import { City, SavedFilm, SavedShowtime } from '../types/Movie';
import { fromFilm, fromScreening, Viewing } from '../lib/viewingDiary';
import useViewingDiary from '../lib/useViewingDiary';
import ViewingEditor from './ViewingEditor';

type Source = {film: SavedFilm; screening?: SavedShowtime; onRecorded?: () => void};
const OpenViewing = createContext<((source: Source) => void) | null>(null);

export function AddViewingProvider({children, cities, diary, onRecorded}: React.PropsWithChildren<{
  cities: City[];
  diary: ReturnType<typeof useViewingDiary>;
  onRecorded: (film: SavedFilm) => void;
}>) {
  const [source, setSource] = useState<Source>();
  const {film, screening} = source ?? {};
  const existing = screening && diary.viewings.find(entry => entry.screeningId === screening.showtimeId);

  function finish(saved: boolean) {
    if (saved && source) {
      source.onRecorded?.();
      onRecorded(source.film);
    }
    return saved;
  }

  function draftFor(movie: SavedFilm): Viewing {
    if (!screening) return fromFilm(movie);
    return {...fromScreening(screening), releaseYear:screening.releaseYear ?? movie.year,
      directors:screening.directors?.join(', ') || movie.directors?.join(', ') || '',
      languages:screening.audio || movie.spokenLanguages?.join(', ') || ''};
  }

  return <OpenViewing.Provider value={setSource}>
    {children}
    {film && <div className="cc-diary cc-schedule-editor">
      <ViewingEditor viewing={existing ?? draftFor(film)} cities={cities}
        onSave={entry => finish(diary.saveViewing(entry))}
        onRemove={diary.removeViewing}
        onUndated={existing ? undefined : () => finish(diary.markUndated(film))}
        onClose={() => setSource(undefined)}/>
    </div>}
  </OpenViewing.Provider>;
}

export default function AddViewing({film, screening, onRecorded, onOpen, mode = 'inline'}: Source & {
  mode?: 'inline' | 'menu' | 'icon' | 'details' | 'summary';
  onOpen?: () => void;
}) {
  const open = useContext(OpenViewing);
  if (!open) return null;
  const label = mode === 'menu' || mode === 'details' ? 'Add a viewing' : `Add a viewing: ${film.title}`;
  return <button type="button" title="Add a viewing" aria-label={label}
    className={mode === 'icon' ? 'cc-watchlist-icon' : mode === 'inline' || mode === 'details' ? 'cc-mark-watched' : undefined}
    onClick={() => {onOpen?.(); open({film, screening, onRecorded});}}>
    <BookPlus size={mode === 'inline' || mode === 'summary' ? 14 : 16}/>
    {mode !== 'icon' && <span className={mode === 'inline' ? 'cc-action-label' : undefined}>Add a viewing</span>}
  </button>;
}
