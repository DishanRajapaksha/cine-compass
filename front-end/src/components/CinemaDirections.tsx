import React from 'react';
import { Navigation } from 'lucide-react';

export default function CinemaDirections({ name, city, address }: {name: string; city: string; address?: string}) {
  const destination = [name, address, city].filter(Boolean).join(', ');
  const apple = new URLSearchParams({destination});
  const google = new URLSearchParams({api:'1', destination});
  const transit = new URLSearchParams({api:'1', destination, travelmode:'transit'});
  return <div className="cc-cinema-directions" role="group" aria-label={`Directions to ${name}`}>
    <Navigation size={14} aria-hidden="true"/>
    <a href={`https://maps.apple.com/directions?${apple}`} target="_blank" rel="noopener noreferrer">Apple Maps</a>
    <a href={`https://www.google.com/maps/dir/?${google}`} target="_blank" rel="noopener noreferrer">Google Maps</a>
    <a href={`https://www.google.com/maps/dir/?${transit}`} target="_blank" rel="noopener noreferrer">Public transport</a>
  </div>;
}
