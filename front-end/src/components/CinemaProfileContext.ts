import { createContext } from 'react';
import { CinemaPreferences } from '../lib/cinemaPreferences';
import { Theater } from '../types/Movie';

type Context = {
  open: (cinema: Theater) => void;
  preferences: CinemaPreferences;
};

export const CinemaProfileContext = createContext<Context | null>(null);
