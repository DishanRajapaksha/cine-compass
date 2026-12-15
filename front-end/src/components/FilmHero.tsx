import React, { useRef, useState } from 'react';
import { CalendarDays, Maximize2, X } from 'lucide-react';
import { Movie } from '../types/Movie';
import { formatDuration, languageName, publishedScreeningLabel } from '../lib/schedule';
import './FilmHero.css';

type Props = { movie: Movie; label?: string; publishedCount?: number; children?: React.ReactNode };

export default function FilmHero({movie, label, publishedCount, children}: Props) {
  const viewer = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  const [wide, setWide] = useState(false);
  const languages = movie.spokenLanguages.map(languageName).join(', ') || 'Language not listed';
  const image = movie.poster_path && !failed;

  return <header className={wide && image ? 'cc-detail-hero is-wide' : 'cc-detail-hero'}>
    {image && <>
      <button type="button" className="cc-detail-poster" aria-label="Enlarge artwork" aria-haspopup="dialog"
        onClick={() => viewer.current?.showModal()}>
        <img src={movie.poster_path} alt={movie.title + ' poster'} onError={() => setFailed(true)}
          onLoad={({currentTarget}) => setWide(currentTarget.naturalWidth > currentTarget.naturalHeight)}/>
        <span><Maximize2 size={16} aria-hidden="true"/></span>
      </button>
      <dialog className="cc-artwork-viewer" ref={viewer} onCancel={event => event.stopPropagation()} aria-label={movie.title + ' artwork'}
        onClick={event => { if (event.target === event.currentTarget) viewer.current?.close(); }}>
        <img src={movie.poster_path} alt={movie.title + ' artwork'}/>
        <button type="button" aria-label="Close artwork" onClick={() => viewer.current?.close()}><X size={22}/></button>
      </dialog>
    </>}
    <div className="cc-detail-intro">
      <div className="cc-detail-copy">
        {label && <span className="cc-detail-eyebrow">{label}</span>}
        <h2 id="cc-detail-title">{movie.title}</h2>
        <p className="cc-detail-meta">{[movie.releaseYear || null,
          movie.duration ? formatDuration(movie.duration) : 'Duration not listed', languages].filter(Boolean).join(' · ')}</p>
        {publishedCount !== undefined && <p className="cc-detail-count">
          <CalendarDays size={16} aria-hidden="true"/>{publishedScreeningLabel(publishedCount)}
        </p>}
      </div>
      {children}
    </div>
  </header>;
}
