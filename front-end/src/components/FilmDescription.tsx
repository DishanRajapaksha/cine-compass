import React, { useEffect, useRef, useState } from 'react';
import { Languages } from 'lucide-react';
import { Movie } from '../types/Movie';
import { translateDescription } from '../services/translationService';
import { plainDescription } from './ScreeningRow';

export default function FilmDescription({ movie, preview }: { movie: Movie; preview?: boolean }) {
  const original = plainDescription(movie.overview).trim();
  const [translation, setTranslation] = useState('');
  const [showEnglish, setShowEnglish] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const translate = async () => {
    if (translation) { setShowEnglish(true); return; }
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const value = await translateDescription(original, controller.signal);
      if (!controller.signal.aborted) {
        setTranslation(value);
        setShowEnglish(true);
      }
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Translation is unavailable right now. Please try again.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const [expanded, setExpanded] = useState(false);
  const description = showEnglish ? translation : original;
  const fold = preview && description.length > 200;
  const canTranslate = original && original !== 'No description available.' && movie.overviewLanguage !== 'en';
  return <>
    <p className="cc-detail-synopsis" lang={showEnglish ? 'en' : movie.overviewLanguage} aria-live="polite">{fold && !expanded
      ? description.slice(0, 200).replace(/\s+\S*$/, '') + '…'
      : description}</p>
    {fold && <button type="button" className="cc-text-button cc-read-synopsis" aria-expanded={expanded}
      onClick={() => setExpanded(value => !value)}>{expanded ? 'Show less' : 'Read full synopsis'}</button>}
    {canTranslate && <div className="cc-translation">
      <button disabled={loading} onClick={showEnglish ? () => setShowEnglish(false) : translate}>
        <Languages size={15} aria-hidden="true"/>{loading ? 'Translating…' : showEnglish ? 'Show original' : 'Translate to English'}
      </button>
      {loading && <span className="cc-translation-status" role="status">Translating description to English…</span>}
      {error && <span className="cc-translation-error" role="alert">{error}</span>}
    </div>}
  </>;
}
