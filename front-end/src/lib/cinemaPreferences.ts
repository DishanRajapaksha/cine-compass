export type AuditoriumNotes = {name: string; seating: string; accessibility: string; preferred: boolean};

export type CinemaPreference = {
  preferred: boolean;
  journeyMinutes: number | null;
  arrivalBuffer: number;
  notes: string;
  rooms: AuditoriumNotes[];
};

export type CinemaPreferences = Record<string, CinemaPreference>;

export const defaultCinemaPreference: CinemaPreference = {
  preferred:false, journeyMinutes:null, arrivalBuffer:10, notes:'', rooms:[],
};

export function validCinemaPreferences(value: unknown): value is CinemaPreferences {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.values(value).every(pref => pref && typeof pref.preferred === 'boolean' &&
      (pref.journeyMinutes === null || Number.isFinite(pref.journeyMinutes)) &&
      Number.isFinite(pref.arrivalBuffer) && typeof pref.notes === 'string' && Array.isArray(pref.rooms)));
}

export function leaveBy(start: string, preferences: CinemaPreference, fallbackJourney?: number) {
  const journey = preferences.journeyMinutes ?? fallbackJourney;
  if (journey === undefined) return null;
  const startTime = Date.parse(start);
  if (!Number.isFinite(startTime)) return null;
  return new Date(startTime - (journey + preferences.arrivalBuffer) * 60_000).toISOString();
}
