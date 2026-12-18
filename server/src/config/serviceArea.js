import { distanceKm } from '../utils/geo.js';

// Centralized hyperlocal service-area configuration for NearRent.
// Add future cities to SUPPORTED_SERVICE_AREAS to expand coverage.

export const DEFAULT_RADIUS_KM = 5;
export const ALLOWED_RADII_KM = [2, 5];
export const EXPANDED_RADIUS_KM = 15;

export const DEFAULT_SERVICE_CENTER = {
  label: 'Ambarnath, Maharashtra',
  city: 'Ambarnath',
  state: 'Maharashtra',
  lat: 19.1825,
  lng: 73.1926,
};

export const SUPPORTED_SERVICE_AREAS = [
  {
    key: 'ambarnath',
    name: 'Ambarnath',
    state: 'Maharashtra',
    center: { lat: 19.1825, lng: 73.1926 },
    // Covers Ambarnath East & West while rejecting neighboring cities (e.g. Badlapur ~4.8 km, Pune ~95 km).
    serviceRadiusKm: 4.5,
    cityAliases: ['ambarnath', 'ambernath'],
  },
];

export function findSupportedServiceArea(lat, lng) {
  return (
    SUPPORTED_SERVICE_AREAS.find((area) => distanceKm({ lat, lng }, area.center) <= area.serviceRadiusKm) || null
  );
}

// Regex matching supported city names so unsupported-city listings are excluded at the DB layer.
export function supportedCityRegex() {
  const aliases = SUPPORTED_SERVICE_AREAS.flatMap((area) => area.cityAliases).map((alias) =>
    alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );
  return new RegExp(`\\b(?:${aliases.join('|')})\\b`, 'i');
}
