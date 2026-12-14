import React from 'react';
import { render, screen } from '@testing-library/react';
import NotificationScreenings, { Notice } from './NotificationScreenings';

test('shows a last-opportunity notice once when the same screening was announced before', () => {
  const normal: Notice = {
    id:1, screeningId:'screening', filmId:'film', filmTitle:'A Film', theaterName:'Eye', theaterCity:'Amsterdam',
    ticketingUrl:null, startsAt:'2099-12-15T18:00:00Z', isRead:true,
  };
  const opportunity: Notice = {...normal,id:2,isRead:false,isLastOpportunity:true,
    remainingScreenings:1,opportunityLookAheadDays:7};
  render(<NotificationScreenings items={[opportunity,normal]}/>);
  expect(screen.getAllByText('Eye')).toHaveLength(1);
  expect(screen.getByText('Last opportunity · 1 matching screening in the next 7 days')).toBeInTheDocument();
  expect(screen.getByText('New')).toBeInTheDocument();
});
