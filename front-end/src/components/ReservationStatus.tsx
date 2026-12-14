import React from 'react';
import { SavedShowtime, ReservationState } from '../types/Movie';

const statuses: Record<ReservationState, string> = {
  saved: 'Saved',
  reserved: 'Reserved',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
};

export default function ReservationStatus({ screening, onChange }: {
  screening: SavedShowtime;
  onChange: (id: string, status: ReservationState) => void;
}) {
  const selected = Object.prototype.hasOwnProperty.call(statuses, screening.reservationState ?? '')
    ? screening.reservationState : 'saved';
  return <label className="cc-reservation-status">Reservation status
    <select value={selected} onChange={event => onChange(screening.showtimeId, event.currentTarget.value as ReservationState)}>
      {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  </label>;
}
