import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { City } from '../types/Movie';
import { Viewing } from '../lib/viewingDiary';
import ViewingForm from './ViewingForm';
import './ViewingDiary.css';

export default function ViewingEditor({ viewing, cities, onSave, onRemove, onUndated, onClose }:{
  viewing: Viewing; cities: City[]; onSave: (entry: Viewing) => boolean;
  onRemove: (entry: Viewing) => boolean; onUndated?: () => boolean; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return <dialog ref={dialog} className="cc-dialog cc-viewing-editor" aria-labelledby="cc-viewing-editor-title" onCancel={onClose}>
    <header>
      <h2 id="cc-viewing-editor-title">{viewing.id ? 'Edit viewing' : 'Add a viewing'}</h2>
      <button className="cc-diary-icon-button" type="button" aria-label="Close viewing editor" onClick={onClose}><X size={20}/></button>
    </header>
    <ViewingForm viewing={viewing} cities={cities} onCancel={onClose} onUndated={onUndated && (() => {
      if (onUndated()) onClose();
      else setError(true);
    })} onSave={entry => {
      if (onSave(entry)) onClose();
      else setError(true);
    }}/>
    {viewing.id && <button type="button" className="cc-text-button cc-remove-viewing" onClick={() => {
      if (onRemove(viewing)) onClose();
      else setError(true);
    }}>Remove viewing</button>}
    {error && <p className="cc-error" role="alert">Your browser could not update the diary.</p>}
  </dialog>;
}
