// OpenStreetMap Nominatim geocoding helper (free, keyless).
// Respects Nominatim usage policy:
// - Maximum 1 request per second across the client
// - In-memory caching + in-flight deduplication to avoid repeated queries
// - AbortController support for superseded searches
// - OpenStreetMap attribution displayed in the UI

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const MIN_REQUEST_INTERVAL_MS = 1050;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

const searchCache = new Map();
const reverseCache = new Map();
const inflight = new Map();

let queueTail = Promise.resolve();
let lastRequestAt = 0;

function readCache(cache, key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function writeCache(cache, key, value) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
  cache.set(key, { value, at: Date.now() });
}

// Enforces >= 1.05s spacing between outgoing Nominatim requests.
function scheduleThrottled(task, signal) {
  const run = async () => {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const waitMs = Math.max(0, lastRequestAt + MIN_REQUEST_INTERVAL_MS - Date.now());
    if (waitMs > 0) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', onAbort);
          resolve();
        }, waitMs);
        const onAbort = () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        };
        signal?.addEventListener('abort', onAbort, { once: true });
      });
    }
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    lastRequestAt = Date.now();
    return task();
  };

  const next = queueTail.then(run, run);
  // Keep queueTail settled even if this call fails or aborts.
  queueTail = next.catch(() => {});
  return next;
}

export function formatNominatimPlace(raw) {
  const addr = raw.address || {};
  const primary =
    raw.name ||
    addr.suburb ||
    addr.neighbourhood ||
    addr.city_district ||
    addr.town ||
    addr.city ||
    addr.village ||
    addr.municipality ||
    (raw.display_name ? raw.display_name.split(',')[0].trim() : 'Selected location');

  const city = addr.city || addr.town || addr.village || addr.municipality || addr.state_district || primary;
  const state = addr.state || '';

  const parts = [primary];
  if (city && city.toLowerCase() !== primary.toLowerCase()) parts.push(city);
  else if (state && state.toLowerCase() !== primary.toLowerCase()) parts.push(state);

  return {
    id: String(raw.place_id ?? `${raw.lat},${raw.lon}`),
    label: parts.join(', '),
    city,
    state,
    displayName: raw.display_name || parts.join(', '),
    lat: Number(raw.lat),
    lng: Number(raw.lon),
  };
}

async function fetchNominatimJson(url, signal) {
  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json', 'Accept-Language': 'en' },
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new Error('Could not reach the location service. Check your connection and try again.');
  }

  if (response.status === 429) {
    throw new Error('Location search is temporarily busy. Please wait a moment and try again.');
  }
  if (!response.ok) {
    throw new Error('Unable to look up locations right now. Please try again.');
  }
  return response.json();
}

export async function searchLocations(query, { signal } = {}) {
  const normalized = String(query ?? '').trim();
  if (normalized.length < 2) return [];

  const cacheKey = normalized.toLowerCase();
  const cached = readCache(searchCache, cacheKey);
  if (cached) return cached;

  const inflightKey = !signal ? `search:${cacheKey}` : null;
  if (inflightKey && inflight.has(inflightKey)) return inflight.get(inflightKey);

  const url = `${NOMINATIM_BASE}/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=5&q=${encodeURIComponent(
    normalized
  )}`;

  const promise = scheduleThrottled(() => fetchNominatimJson(url, signal), signal)
    .then((rows) => {
      const formatted = Array.isArray(rows)
        ? rows.map(formatNominatimPlace).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
        : [];
      writeCache(searchCache, cacheKey, formatted);
      return formatted;
    })
    .finally(() => {
      if (inflightKey) inflight.delete(inflightKey);
    });

  if (inflightKey) inflight.set(inflightKey, promise);
  return promise;
}

export async function reverseGeocode(lat, lng, { signal } = {}) {
  const cacheKey = `${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
  const cached = readCache(reverseCache, cacheKey);
  if (cached) return cached;

  const inflightKey = !signal ? `reverse:${cacheKey}` : null;
  if (inflightKey && inflight.has(inflightKey)) return inflight.get(inflightKey);

  const url = `${NOMINATIM_BASE}/reverse?format=jsonv2&addressdetails=1&lat=${encodeURIComponent(
    lat
  )}&lon=${encodeURIComponent(lng)}`;

  const promise = scheduleThrottled(() => fetchNominatimJson(url, signal), signal)
    .then((data) => {
      if (!data || data.error) throw new Error('Could not determine a place name for these coordinates.');
      const place = formatNominatimPlace({ ...data, lat, lon: lng });
      writeCache(reverseCache, cacheKey, place);
      return place;
    })
    .finally(() => {
      if (inflightKey) inflight.delete(inflightKey);
    });

  if (inflightKey) inflight.set(inflightKey, promise);
  return promise;
}

// Exposed for unit testing only.
export function __resetNominatimForTests() {
  searchCache.clear();
  reverseCache.clear();
  inflight.clear();
  queueTail = Promise.resolve();
  lastRequestAt = 0;
}
