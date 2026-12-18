// Centralized hyperlocal service-area configuration for NearRent.
// Add future cities to SUPPORTED_SERVICE_AREAS to expand coverage without changing UI logic.

export const DEFAULT_RADIUS_KM = 5;
export const ALLOWED_RADII_KM = [2, 5];

export const DEFAULT_LOCATION = {
  label: 'Ambarnath, Maharashtra',
  city: 'Ambarnath',
  state: 'Maharashtra',
  lat: 19.1825,
  lng: 73.1926,
  source: 'default',
};

export const SUPPORTED_SERVICE_AREAS = [
  {
    key: 'ambarnath',
    name: 'Ambarnath',
    state: 'Maharashtra',
    center: { lat: 19.1825, lng: 73.1926 },
    // Matches places whose name/address belongs to Ambarnath (East/West/sub-localities) within 15 km.
    aliases: ['ambarnath', 'ambernath'],
    maxDistanceKm: 15,
    // Direct GPS fallback radius within Ambarnath town limits (excludes neighboring towns like Badlapur).
    coreRadiusKm: 3,
  },
];

const EARTH_RADIUS_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;

export function distanceKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

function escapeWord(word) {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesAreaAlias(location, aliases) {
  const text = [location.label, location.city, location.displayName].filter(Boolean).join(' ').toLowerCase();
  if (!text) return false;
  return aliases.some((alias) => new RegExp(`\\b${escapeWord(alias.toLowerCase())}\\b`, 'i').test(text));
}

// Checks whether a chosen location falls inside any configured NearRent service area.
export function checkServiceArea(location) {
  const supportedLabel = SUPPORTED_SERVICE_AREAS.map((a) => `${a.name}, ${a.state}`).join(' · ');

  if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) {
    return { supported: true, area: SUPPORTED_SERVICE_AREAS[0], supportedLabel };
  }

  const matched = SUPPORTED_SERVICE_AREAS.find((area) => {
    const dist = distanceKm(location, area.center);
    return (matchesAreaAlias(location, area.aliases) && dist <= area.maxDistanceKm) || dist <= area.coreRadiusKm;
  });

  return {
    supported: Boolean(matched),
    area: matched || null,
    supportedLabel,
  };
}

export function isValidLatLng(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function parseLocationParams(params) {
  const label = params.get('loc');
  const latRaw = params.get('lat');
  const lngRaw = params.get('lng');
  const lat = latRaw !== null && latRaw.trim() !== '' ? Number(latRaw) : NaN;
  const lng = lngRaw !== null && lngRaw.trim() !== '' ? Number(lngRaw) : NaN;
  if (label && isValidLatLng(lat, lng)) {
    return {
      label,
      city: label.split(',')[0].trim(),
      state: '',
      lat,
      lng,
      source: params.get('locSource') || 'manual',
    };
  }
  return DEFAULT_LOCATION;
}

export function geolocationErrorMessage(err) {
  if (err?.code === 1) {
    return 'Location permission was denied. Allow access in your browser settings or search manually.';
  }
  if (err?.code === 2) {
    return 'Your current location is unavailable right now. Please search for your location manually.';
  }
  if (err?.code === 3) {
    return 'Location request timed out. Please try again or search manually.';
  }
  return 'Could not detect your location. Please search manually.';
}
