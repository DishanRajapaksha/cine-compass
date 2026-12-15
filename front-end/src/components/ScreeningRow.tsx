import AddViewing from './AddViewing';
import { savedFilm } from '../lib/movieLists';
import { screeningRecord } from '../lib/viewingDiary';
import React, { useId, useState } from 'react';
import { Bookmark, Check, ExternalLink, CalendarPlus, Calendar, CalendarDays, Ticket, MoreHorizontal } from 'lucide-react';
import { formatDuration, Screening, amsterdamDate, dateLabel, languageName, publishedScreeningLabel, screeningTime } from '../lib/schedule';
import { hasEnglishSubtitles } from '../lib/utils';
import ImdbLink from './ImdbLink';
import CinemaScreeningInfo from './CinemaScreeningInfo';
export const plainDescription = (html: string) => {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.body.textContent || '';
};
export default function ScreeningRow({ screening: {movie, showtime}, compact, inlineCompactActions, showDate, showCity = true, grouped, publishedCount, onAlternatives, saved, selected, unavailable, available, onSave, onSelect, onDetails, onPlan, onPlanBefore, availabilityDirection = 'after', filmSaved, onToggleFilm }: {
  onPlanBefore?: () => void; availabilityDirection?: 'before' | 'after';
  publishedCount?: number; onAlternatives?: () => void;
  grouped?: boolean; showDate?: boolean; showCity?: boolean; filmSaved?: boolean; onToggleFilm?: () => void; screening: Screening; compact: boolean; inlineCompactActions?: boolean; saved: boolean; selected: boolean; unavailable: boolean; available?: boolean;
  onSave: () => void; onSelect: () => void; onDetails: () => void; onPlan?: () => void;
}) {
  const [posterError, setPosterError] = useState<string>();
  const [moreOpen,setMoreOpen] = useState(false);
  const moreId = useId();
  const inlineActions = !compact || inlineCompactActions;
  const spoken = movie.spokenLanguages.map(languageName).join(', ') || 'Language not listed';
  const subtitles = hasEnglishSubtitles(showtime.subtitles) ? 'English subtitles' : showtime.subtitles ? `${showtime.subtitles} subtitles` : 'Subtitles not listed';
  return <article className={`cc-screening ${compact ? 'is-compact' : ''} ${selected ? 'is-selected' : ''} ${unavailable ? 'is-unavailable' : ''} ${available ? 'is-available' : ''}`} aria-label={`${movie.title} at ${screeningTime(showtime.startDate)}, ${showtime.theaterName}`}>
    {!compact && <button className="cc-poster-button" onClick={onDetails} aria-label={`Details for ${movie.title}`} title={`Details for ${movie.title}`}>{movie.poster_path && movie.poster_path !== posterError ? <img loading="lazy" src={movie.poster_path} alt={movie.title} onError={() => setPosterError(movie.poster_path || '')}/> : <span className="cc-poster-missing">{movie.title}</span>}</button>}
    <button className="cc-screening-time" onClick={onSelect} aria-pressed={selected} title="Select as the starting point for your evening"><strong>{screeningTime(showtime.startDate)}</strong><strong>{screeningTime(showtime.endDate)}</strong>{selected && <small>Your starting point</small>}{available && <small>Available {availabilityDirection} your pick</small>}</button>
    {grouped ? <div className="cc-film"><strong className="cc-group-screening-date">{dateLabel(amsterdamDate(showtime.startDate))}</strong><div className="cc-film-meta"><span className={hasEnglishSubtitles(showtime.subtitles) ? 'cc-english' : ''}>{subtitles}</span>{showtime.languageVersion && <span> · {showtime.languageVersion}</span>}</div>{showtime.specials && <span className="cc-special">{showtime.specials}</span>}</div> : <div className="cc-film"><button className="cc-title" onClick={onDetails}>{movie.title}</button><div className="cc-film-meta">{showDate && <span className="cc-screening-date">{dateLabel(amsterdamDate(showtime.startDate))} · </span>}{movie.duration ? formatDuration(movie.duration) : 'Duration not listed'}{movie.releaseYear ? ` · ${movie.releaseYear}` : ''}<span> · {spoken}</span><span className={`cc-subtitle-meta ${hasEnglishSubtitles(showtime.subtitles) ? 'cc-english' : ''}`}><span className="cc-meta-separator"> · </span>{subtitles}</span>{showtime.languageVersion && <span> · {showtime.languageVersion}</span>}</div>{publishedCount !== undefined && <div className="cc-film-meta">{publishedScreeningLabel(publishedCount)}</div>}{!compact && <p className="cc-synopsis">{plainDescription(movie.overview)}</p>}{showtime.specials && <span className="cc-special">{showtime.specials}</span>}</div>}
    <div className="cc-venue"><CinemaScreeningInfo id={showtime.theaterId} name={showtime.theaterName} city={showtime.theaterCity} start={showtime.startDate} showCity={showCity}/></div>
    <div className="cc-screening-footer">
      <div className="cc-screening-actions">
        <span className={compact ? 'cc-compact-primary' : 'cc-screening-primary'}>
        {!grouped && <ImdbLink title={movie.title} year={movie.releaseYear}/>}
        {!grouped && onToggleFilm && <button className="cc-film-watchlist" aria-label={`${filmSaved ? 'Remove' : 'Save'} film ${movie.title} ${filmSaved ? 'from' : 'to'} watchlist`} title={filmSaved ? 'Remove film from watchlist' : 'Save film to watchlist'} aria-pressed={Boolean(filmSaved)} onClick={onToggleFilm}><Bookmark size={13} fill={filmSaved ? 'currentColor' : 'none'}/><span className="cc-action-label">{filmSaved ? 'On watchlist' : 'Watchlist'}</span></button>}
        {inlineActions && <AddViewing film={savedFilm(movie)} screening={screeningRecord({movie,showtime})}/>}
        {showtime.ticketingUrl && <a href={showtime.ticketingUrl} target="_blank" rel="noopener noreferrer" aria-label={`Tickets for ${movie.title}`} title="Tickets (opens in a new tab)"><Ticket size={14}/><span className="cc-action-label">Tickets</span><ExternalLink className="cc-action-label" size={13}/></a>}
        <button title={saved ? 'Remove saved screening' : 'Save'} className={`cc-screening-save ${saved ? 'is-saved' : ''}`} onClick={onSave} aria-label={`${saved ? 'Remove' : 'Save'} ${movie.title} at ${screeningTime(showtime.startDate)}`} aria-pressed={saved}>{saved ? <Check size={14}/> : <Calendar size={14}/>}<span className="cc-action-label">{saved ? 'Screening saved' : 'Save'}</span></button>
        {inlineActions && onAlternatives && <button type="button" onClick={onAlternatives} aria-label={`Alternative screenings for ${movie.title}`} title="Alternative screenings"><CalendarDays size={14}/><span className="cc-action-label">Alternatives</span></button>}
        {inlineActions && onPlan && <button className="cc-screening-plan" onClick={onPlan} aria-pressed={selected} aria-label={`Plan after ${movie.title} at ${screeningTime(showtime.startDate)}`} title="Plan after"><CalendarPlus size={14}/><span className="cc-action-label">Plan after</span></button>}
        </span>
        {compact && <button className="cc-mobile-more" aria-label={`More actions for ${movie.title} at ${screeningTime(showtime.startDate)}`} aria-expanded={moreOpen} aria-controls={moreId} onClick={() => setMoreOpen(v => !v)} title="More actions"><MoreHorizontal size={20}/></button>}
      </div>
      {compact && moreOpen && <div className="cc-screening-more" id={moreId} role="group" aria-label={`More actions for ${movie.title}`}>
        <div className="cc-compact-menu-primary">
          {!grouped && <ImdbLink title={movie.title} year={movie.releaseYear}/>}
          {!grouped && onToggleFilm && <button aria-label={`${filmSaved ? 'Remove' : 'Save'} film ${movie.title} ${filmSaved ? 'from' : 'to'} watchlist`} aria-pressed={Boolean(filmSaved)} onClick={() => {setMoreOpen(false);onToggleFilm();}}><Bookmark size={16} fill={filmSaved ? 'currentColor' : 'none'}/> {filmSaved ? 'Remove film from watchlist' : 'Save film to watchlist'}</button>}
          {showtime.ticketingUrl && <a href={showtime.ticketingUrl} target="_blank" rel="noopener noreferrer" aria-label={`Tickets for ${movie.title}`}><Ticket size={16}/> Tickets <ExternalLink size={13}/></a>}
          <button aria-label={`${saved ? 'Remove' : 'Save'} ${movie.title} at ${screeningTime(showtime.startDate)}`} aria-pressed={saved} onClick={() => {setMoreOpen(false);onSave();}}>{saved ? <Check size={16}/> : <Calendar size={16}/>} {saved ? 'Remove saved screening' : 'Save'}</button>
        </div>
        <AddViewing mode="menu" film={savedFilm(movie)} screening={screeningRecord({movie,showtime})} onOpen={() => setMoreOpen(false)}/>
        {onAlternatives && <button onClick={() => {setMoreOpen(false);onAlternatives();}}><CalendarDays size={16}/> Alternative screenings</button>}
        {onPlanBefore && <button onClick={() => {setMoreOpen(false);onPlanBefore();}}>Plan before</button>}
        {onPlan && <button aria-label={`Plan after ${movie.title} at ${screeningTime(showtime.startDate)}`} aria-pressed={selected} onClick={() => {setMoreOpen(false);onPlan();}}><CalendarPlus size={16}/> Plan after</button>}
      </div>}
    </div>
  </article>;
}
