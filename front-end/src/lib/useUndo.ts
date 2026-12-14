import { useCallback, useEffect, useState } from 'react';

export type OfferUndo = (message: string, reverse: () => boolean | void) => void;

export default function useUndo() {
  const [action, setAction] = useState<{message: string; reverse: () => boolean | void} | null>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!action || paused) return;
    const timer = window.setTimeout(() => setAction(null), 12000);
    return () => window.clearTimeout(timer);
  }, [action, paused]);
  const offer: OfferUndo = useCallback((message, reverse) => setAction({message, reverse}), []);
  const dismiss = () => { setAction(null); setPaused(false); };
  return {
    offer, dismiss, setPaused, message: action?.message,
    undo: () => {
      if (action?.reverse() !== false) dismiss();
    },
  };
}
