import React, { useState } from 'react';
import { Link2 } from 'lucide-react';

export default function CopyProgrammeLink({ href, label }: {href: string; label: string}) {
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState('');
  return <>
    <button type="button" className="cc-text-button cc-copy-link" onClick={async () => {
      const url = new URL(href, window.location.href);
      url.search = '';
      try {
        await navigator.clipboard.writeText(url.href);
        setFallback('');
        setCopied(true);
      } catch {
        setCopied(false);
        setFallback(url.href);
      }
    }}><Link2 size={14} aria-hidden="true"/> {label}</button>
    {copied && <small role="status">Link copied.</small>}
    {fallback && <label className="cc-field">Link<input readOnly value={fallback}
      onFocus={event => event.currentTarget.select()}/></label>}
  </>;
}
