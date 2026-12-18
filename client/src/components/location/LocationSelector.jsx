import { useEffect, useId, useRef, useState } from 'react';
import { LocateFixed, MapPin, Search, X } from 'lucide-react';
import { reverseGeocode, searchLocations } from '../../api/nominatim';
import {
  ALLOWED_RADII_KM,
  DEFAULT_RADIUS_KM,
  checkServiceArea,
  DEFAULT_LOCATION,
  geolocationErrorMessage,
} from '../../config/serviceArea';
import Alert from '../ui/Alert';

const SEARCH_DEBOUNCE_MS = 450;
const MIN_QUERY_LENGTH = 2;

// Reusable hyperlocal location picker supporting:
// - Default Ambarnath location (without assuming browser permission)
// - "Use my location" via browser Geolocation + Nominatim reverse geocoding
// - Debounced manual search via OpenStreetMap Nominatim with service-area validation
export default function LocationSelector({
  value = DEFAULT_LOCATION,
  onChange,
  radiusKm = DEFAULT_RADIUS_KM,
  onRadiusChange,
  emptyLabel = '',
  className = '',
}) {
  const inputId = useId();
  const listboxId = useId();
  const hasValue = Boolean(value);
  const selected = value || (emptyLabel ? { label: emptyLabel, source: 'empty' } : DEFAULT_LOCATION);
  const serviceArea = hasValue || !emptyLabel ? checkServiceArea(selected) : { supported: true };

  const [isEditing, setIsEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [locatingStage, setLocatingStage] = useState(''); // '' | 'gps' | 'reverse'
  const [geoError, setGeoError] = useState('');

  const inputRef = useRef(null);
  const lastFetchedQueryRef = useRef('');

  useEffect(() => {
    if (isEditing) inputRef.current?.focus();
  }, [isEditing]);

  // Debounced Nominatim autocomplete when editing manual search.
  useEffect(() => {
    if (!isEditing) return undefined;

    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) return undefined;

    // Avoid repeating a request for the exact query already loaded.
    if (trimmed.toLowerCase() === lastFetchedQueryRef.current.toLowerCase()) {
      return undefined;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const results = await searchLocations(trimmed, { signal: controller.signal });
        if (controller.signal.aborted) return;
        lastFetchedQueryRef.current = trimmed;
        setSuggestions(results);
        setHasSearched(true);
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setSuggestions([]);
        setHasSearched(false);
        setSearchError(err?.message || 'Unable to search locations right now.');
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isEditing, query]);

  const handleQueryChange = (nextValue) => {
    setQuery(nextValue);
    const trimmed = nextValue.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setSuggestions([]);
      setSearching(false);
      setHasSearched(false);
      setSearchError('');
      lastFetchedQueryRef.current = '';
      return;
    }
    if (trimmed.toLowerCase() !== lastFetchedQueryRef.current.toLowerCase()) {
      setSearching(true);
      setSearchError('');
    }
  };

  const openEditor = () => {
    setGeoError('');
    setSearchError('');
    setQuery('');
    setSuggestions([]);
    setHasSearched(false);
    lastFetchedQueryRef.current = '';
    setIsEditing(true);
  };

  const closeEditor = () => {
    setIsEditing(false);
    setSearching(false);
    setSearchError('');
  };

  const handleSelectSuggestion = (place) => {
    setGeoError('');
    setSearchError('');
    setIsEditing(false);
    onChange?.({
      ...place,
      source: 'manual',
    });
  };

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Browser location detection is not supported on this device.');
      return;
    }

    setGeoError('');
    setSearchError('');
    setLocatingStage('gps');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLocatingStage('reverse');
        try {
          const place = await reverseGeocode(lat, lng);
          onChange?.({
            ...place,
            lat,
            lng,
            source: 'geolocation',
          });
          setIsEditing(false);
        } catch (err) {
          onChange?.({
            label: `Current location (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
            city: '',
            state: '',
            displayName: '',
            lat,
            lng,
            source: 'geolocation',
          });
          setGeoError(err?.message || 'Detected coordinates, but could not look up the area name.');
          setIsEditing(false);
        } finally {
          setLocatingStage('');
        }
      },
      (err) => {
        setLocatingStage('');
        setGeoError(geolocationErrorMessage(err));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const isLocating = Boolean(locatingStage);
  const statusTag =
    selected.source === 'default'
      ? 'Default'
      : selected.source === 'geolocation'
        ? 'Current location'
        : null;

  return (
    <div className={`location-selector ${className}`.trim()}>
      <div className="location-selector__bar">
        <div className="location-selector__current">
          <MapPin size={16} strokeWidth={2} className="location-selector__pin" aria-hidden="true" />
          <div className="location-selector__text">
            <span className="location-selector__label">
              Location: <strong>{selected.label}</strong>
            </span>
            {statusTag && <span className="badge badge--muted">{statusTag}</span>}
          </div>
        </div>

        <div className="location-selector__actions">
          {onRadiusChange && (
            <div className="radius-control">
              <span className="radius-control__label text-muted" id={`${inputId}-radius`}>
                Radius
              </span>
              <div className="radius-toggle" role="group" aria-labelledby={`${inputId}-radius`}>
                {ALLOWED_RADII_KM.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`radius-toggle__btn ${radiusKm === r ? 'is-active' : ''}`}
                    aria-pressed={radiusKm === r}
                    onClick={() => onRadiusChange(r)}
                  >
                    {r} km
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => (isEditing ? closeEditor() : openEditor())}
            aria-expanded={isEditing}
            disabled={isLocating}
          >
            {isEditing ? 'Cancel' : hasValue || !emptyLabel ? 'Change location' : 'Search location'}
          </button>
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={handleUseMyLocation}
            disabled={isLocating}
          >
            <LocateFixed size={15} strokeWidth={2} aria-hidden="true" />
            {locatingStage === 'gps'
              ? 'Detecting location...'
              : locatingStage === 'reverse'
                ? 'Finding area...'
                : 'Use my location'}
          </button>
        </div>
      </div>

      {geoError && <Alert>{geoError}</Alert>}

      {!serviceArea.supported && (
        <Alert type="info">
          <div className="location-selector__unsupported">
            <span>
              NearRent currently serves {serviceArea.supportedLabel}. &ldquo;{selected.label}&rdquo; is not yet
              supported.
            </span>
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setGeoError('');
                onChange?.(DEFAULT_LOCATION);
              }}
            >
              Switch to {DEFAULT_LOCATION.city}
            </button>
          </div>
        </Alert>
      )}

      {isEditing && (
        <div
          className="card location-selector__panel"
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeEditor();
          }}
        >
          <div className="location-selector__input-wrap">
            <label htmlFor={inputId} className="form-field__label">
              Search locality or city
            </label>
            <div className="location-selector__input-row">
              <Search size={16} strokeWidth={2} aria-hidden="true" className="location-selector__search-icon" />
              <input
                ref={inputRef}
                id={inputId}
                type="search"
                role="combobox"
                aria-expanded={suggestions.length > 0}
                aria-controls={listboxId}
                aria-autocomplete="list"
                placeholder="Try Ambarnath, Ambarnath East, Badlapur, Pune..."
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="location-selector__clear"
                  aria-label="Clear search"
                  onClick={() => {
                    handleQueryChange('');
                    inputRef.current?.focus();
                  }}
                >
                  <X size={15} strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {searching && (
            <div className="location-selector__skeletons" role="status" aria-busy="true" aria-label="Searching locations">
              <span className="sr-only">Searching locations...</span>
              <div className="location-selector__skeleton-row" aria-hidden="true" />
              <div className="location-selector__skeleton-row" aria-hidden="true" />
            </div>
          )}

          {searchError && <Alert>{searchError}</Alert>}

          {!searching && !searchError && hasSearched && suggestions.length === 0 && (
            <p className="location-selector__status text-muted" role="status">
              No matching locations found. Try another area or city name.
            </p>
          )}

          {!searching && suggestions.length > 0 && (
            <ul id={listboxId} className="location-selector__list" role="listbox" aria-label="Location suggestions">
              {suggestions.map((place) => (
                <li key={place.id} role="option" aria-selected={false}>
                  <button
                    type="button"
                    className="location-selector__option"
                    onClick={() => handleSelectSuggestion(place)}
                  >
                    <MapPin size={15} strokeWidth={2} aria-hidden="true" />
                    <span>
                      <strong>{place.label}</strong>
                      <small className="text-muted">{place.displayName}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <p className="location-selector__attribution text-muted">
            Location search powered by{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
              OpenStreetMap
            </a>{' '}
            Nominatim.
          </p>
        </div>
      )}
    </div>
  );
}
