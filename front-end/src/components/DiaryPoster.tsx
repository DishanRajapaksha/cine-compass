import React, { useEffect, useRef, useState } from 'react';
import { Film } from 'lucide-react';
import { posterThumbnail } from '../lib/posterImage';
import { Viewing } from '../lib/viewingDiary';

type Props = {
  viewing: Viewing;
  source?: string;
  onLookup?: (viewing: Viewing) => void;
  decorative?: boolean;
};

export default function DiaryPoster({ viewing, source, onLookup, decorative }: Props) {
  const frame = useRef<HTMLSpanElement>(null);
  const [failed, setFailed] = useState<string>();
  const visible = Boolean(source && source !== failed);

  useEffect(() => {
    const element = frame.current;
    if (!element || !onLookup || visible || !viewing.filmId) return;
    if (typeof IntersectionObserver === 'undefined') {
      onLookup(viewing);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      onLookup(viewing);
    }, {rootMargin:'240px'});
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible, onLookup, viewing]);

  return <span className="cc-diary-poster" ref={frame} aria-hidden={decorative || undefined}>
    {visible && source
      ? <img src={posterThumbnail(source, 320)} width={320} height={480} alt={decorative ? '' : `${viewing.title} poster`}
          decoding="async" loading={decorative ? 'eager' : 'lazy'} onError={() => setFailed(source)}/>
      : <Film size={22} strokeWidth={1.25} aria-hidden="true"/>}
  </span>;
}
