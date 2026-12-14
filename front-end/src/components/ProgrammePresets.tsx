import React, { useState } from 'react';
import { programmePresetsKey, setPreference } from '../lib/accountStorage';
import { ProgrammePreset, programmeDates, relativeDates, validPresets } from '../lib/programmeFilters';
import { readStorage } from '../lib/schedule';
import { getCurrentDateInAmsterdam } from '../lib/utils';
import { MovieFilters } from '../types/Movie';

type Props = {
  filters: MovieFilters;
  query: string;
  onApply: (filters: MovieFilters, query: string) => void;
};

export default function ProgrammePresets({ filters, query, onApply }: Props) {
  const [presets, setPresets] = useState(() => readStorage(programmePresetsKey, [], validPresets));
  const [active, setActive] = useState('');
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [period, setPeriod] = useState<ProgrammePreset['period']>('fixed');
  const [error, setError] = useState('');
  const current = presets.find(preset => preset.name === active);

  function persist(next: ProgrammePreset[]) {
    try {
      setPreference(programmePresetsKey, JSON.stringify(next));
      setPresets(next);
      setError('');
      return true;
    } catch {
      setError('Your browser could not save the presets.');
      return false;
    }
  }

  function apply(preset: ProgrammePreset) {
    setActive(preset.name);
    const dates = preset.period === 'fixed' ? {} : programmeDates(preset.period, getCurrentDateInAmsterdam());
    onApply({...preset.filters, ...dates}, preset.query);
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (!title) return;
    if (presets.some(preset => preset.name.toLowerCase() === title.toLowerCase())) {
      setError('A preset already has that name.');
      return;
    }
    if (persist([...presets, {name:title, filters, query, period}])) {
      setActive(title);
      setCreating(false);
    }
  }

  return <div className="cc-programme-presets">
    <label className="cc-field">Filter presets
      <select value={active} disabled={!presets.length} onChange={event => {
        const preset = presets.find(item => item.name === event.currentTarget.value);
        if (preset) apply(preset);
      }}>
        <option value="" disabled>{presets.length ? 'Choose a preset' : 'No saved presets'}</option>
        {presets.map(preset => <option key={preset.name}>{preset.name}</option>)}
      </select>
    </label>
    {current && <div className="cc-preset-actions">
      <button className="cc-text-button" onClick={() => apply(current)}>Apply again</button>
      <button className="cc-text-button" onClick={() => {
        if (persist(presets.filter(preset => preset !== current))) setActive('');
      }}>Remove preset</button>
    </div>}
    {creating ? <form onSubmit={save}>
      <label className="cc-field">Preset name<input autoFocus required maxLength={80} value={name} onChange={event => setName(event.currentTarget.value)}/></label>
      <label className="cc-field">Dates on apply
        <select value={period} onChange={event => setPeriod(event.currentTarget.value as ProgrammePreset['period'])}>
          <option value="fixed">Use current dates</option>
          {Object.entries(relativeDates).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
        </select>
      </label>
      <div className="cc-preset-actions">
        <button type="submit" className="cc-text-button">Save preset</button>
        <button type="button" className="cc-text-button" onClick={() => {setCreating(false);setError('');}}>Cancel</button>
      </div>
    </form> : <button className="cc-text-button" onClick={() => {
      setName('');
      setPeriod('fixed');
      setCreating(true);
    }}>Save current filters</button>}
    {error && <p className="cc-error" role="alert">{error}</p>}
  </div>;
}
