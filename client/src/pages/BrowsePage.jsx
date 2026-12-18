import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchItems, fetchNearbyAlternatives } from '../api/items';
import { getErrorMessage } from '../api/axios';
import {
  ALLOWED_RADII_KM,
  DEFAULT_RADIUS_KM,
  checkServiceArea,
  parseLocationParams,
} from '../config/serviceArea';
import { useLoader } from '../hooks/useLoader';
import { useCategories } from '../hooks/useCategories';
import { useAuth } from '../hooks/useAuth';
import ItemCard from '../components/items/ItemCard';
import ItemGridSkeleton from '../components/items/ItemGridSkeleton';
import { FilterPanel, SearchBar } from '../components/items/ItemFilters';
import CategoryBar from '../components/items/CategoryBar';
import LocationSelector from '../components/location/LocationSelector';
import { MapPin, SlidersHorizontal } from 'lucide-react';
import Pagination from '../components/ui/Pagination';
import Alert from '../components/ui/Alert';

const FILTER_KEYS = ['q', 'category', 'city', 'minPrice', 'maxPrice', 'sort'];
const LOCATION_KEYS = ['loc', 'lat', 'lng', 'locSource', 'radiusKm'];

function readRadiusFromParams(params) {
  const raw = Number(params.get('radiusKm'));
  return ALLOWED_RADII_KM.includes(raw) ? raw : DEFAULT_RADIUS_KM;
}

export default function BrowsePage() {
  // The URL is the single source of truth for filters, location, and radius, so
  // choices are shareable/bookmarkable and survive refresh and the Back button.
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) || '']));
  filters.sort ||= 'distance';
  const page = Number(searchParams.get('page')) || 1;
  const selectedLocation = parseLocationParams(searchParams);
  const radiusKm = readRadiusFromParams(searchParams);
  const serviceArea = checkServiceArea(selectedLocation);

  const { categories, labelFor } = useCategories();
  const { isAuthenticated } = useAuth();

  const itemParams = new URLSearchParams();
  for (const key of [...FILTER_KEYS, 'page']) {
    const val = searchParams.get(key);
    if (val) itemParams.set(key, val);
  }
  itemParams.set('lat', String(selectedLocation.lat));
  itemParams.set('lng', String(selectedLocation.lng));
  itemParams.set('radiusKm', String(radiusKm));
  if (!itemParams.get('sort')) itemParams.set('sort', 'distance');

  const requestKey = itemParams.toString();
  const filterQueryString = FILTER_KEYS.map((k) => `${k}=${filters[k]}`).join('&');

  const [filtersOpen, setFiltersOpen] = useState(false); // price + sort panel
  // Keyed by requestKey so changing radius, location, or filters automatically resets nearby alternatives.
  const [alternativesState, setAlternativesState] = useState({
    key: '',
    requested: false,
    loading: false,
    error: '',
    items: [],
    expandedRadiusKm: null,
  });
  const expandNonceRef = useRef(0);

  // Shown on the Filters button: price and non-default sort choices in effect.
  const panelCount =
    ['minPrice', 'maxPrice'].filter((key) => filters[key]).length + (filters.sort !== 'distance' ? 1 : 0);

  // Refetch whenever filters, location, radius, or page changes.
  const { data, error, loading } = useLoader(requestKey, () =>
    fetchItems(Object.fromEntries(new URLSearchParams(requestKey)))
  );
  const { items = [], pagination = null } = (!loading && data && Array.isArray(data.items) && data) || {};
  const backendSupported = data?.serviceArea ? data.serviceArea.supported : serviceArea.supported;
  const configuredExpandedRadiusKm = data?.serviceArea?.expandedRadiusKm;

  const alternatives =
    alternativesState.key === requestKey
      ? alternativesState
      : { key: requestKey, requested: false, loading: false, error: '', items: [], expandedRadiusKm: null };

  const primaryIds = new Set(items.map((item) => item._id));
  const alternativeItems = alternatives.items.filter((item) => !primaryIds.has(item._id));

  const handleExpandNearby = async () => {
    const targetKey = requestKey;
    const nonce = expandNonceRef.current + 1;
    expandNonceRef.current = nonce;

    setAlternativesState({
      key: targetKey,
      requested: true,
      loading: true,
      error: '',
      items: [],
      expandedRadiusKm: configuredExpandedRadiusKm ?? null,
    });

    try {
      const params = Object.fromEntries(new URLSearchParams(targetKey));
      delete params.page;
      if (items.length > 0) params.excludeIds = items.map((i) => i._id).join(',');

      const result = await fetchNearbyAlternatives(params);
      if (expandNonceRef.current !== nonce) return;

      setAlternativesState({
        key: targetKey,
        requested: true,
        loading: false,
        error: '',
        items: result.items || [],
        expandedRadiusKm: result.search?.expandedRadiusKm ?? result.serviceArea?.expandedRadiusKm ?? configuredExpandedRadiusKm ?? null,
      });
    } catch (err) {
      if (expandNonceRef.current !== nonce) return;
      setAlternativesState({
        key: targetKey,
        requested: true,
        loading: false,
        error: getErrorMessage(err),
        items: [],
        expandedRadiusKm: configuredExpandedRadiusKm ?? null,
      });
    }
  };

  // Write filters to the URL, dropping empty ones; preserve location & radius; reset to page 1.
  const applyFilters = (changes) => {
    const next = { ...filters, ...changes };
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) {
      if (value && !(key === 'sort' && value === 'distance')) params.set(key, value);
    }
    for (const locKey of LOCATION_KEYS) {
      const val = searchParams.get(locKey);
      if (val) params.set(locKey, val);
    }
    setSearchParams(params);
  };

  const resetFilters = () => {
    const params = new URLSearchParams();
    for (const locKey of LOCATION_KEYS) {
      const val = searchParams.get(locKey);
      if (val) params.set(locKey, val);
    }
    setSearchParams(params);
  };

  const handleLocationChange = (nextLoc) => {
    const params = new URLSearchParams(searchParams);
    params.delete('page');
    if (!nextLoc || nextLoc.source === 'default') {
      for (const k of ['loc', 'lat', 'lng', 'locSource']) params.delete(k);
    } else {
      params.set('loc', nextLoc.label);
      params.set('lat', String(nextLoc.lat));
      params.set('lng', String(nextLoc.lng));
      params.set('locSource', nextLoc.source || 'manual');
    }
    setSearchParams(params);
  };

  const handleRadiusChange = (nextRadius) => {
    const params = new URLSearchParams(searchParams);
    params.delete('page');
    if (nextRadius === DEFAULT_RADIUS_KM) params.delete('radiusKm');
    else params.set('radiusKm', String(nextRadius));
    setSearchParams(params);
  };

  const goToPage = (nextPage) => {
    const params = new URLSearchParams(searchParams);
    params.set('page', nextPage);
    setSearchParams(params);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section>
      <div className="hero">
        <div className="hero__backdrop" aria-hidden="true">
          <svg className="hero__rings" viewBox="0 0 800 320" fill="none" preserveAspectRatio="xMidYMid slice">
            <circle cx="400" cy="175" r="95" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1" />
            <circle
              cx="400"
              cy="175"
              r="175"
              stroke="currentColor"
              strokeOpacity="0.14"
              strokeWidth="1"
              strokeDasharray="5 6"
            />
            <circle cx="400" cy="175" r="260" stroke="currentColor" strokeOpacity="0.09" strokeWidth="1" />
          </svg>
        </div>
        <div className="hero__content">
          <div className="hero__eyebrow">
            <MapPin size={14} strokeWidth={2.25} aria-hidden="true" />
            <span>Hyperlocal pickup marketplace · Ambarnath</span>
          </div>
          <h1>Rent what you need. Lend what you don&apos;t.</h1>
          <p className="hero__subtitle">
            Tools, electronics, medical gear, appliances, and event essentials from verified neighbors nearby.
          </p>
          <SearchBar
            key={filterQueryString} // reset the typed fields when filters change (Back button, Clear)
            filters={filters}
            onApply={applyFilters}
          />
          <LocationSelector
            value={selectedLocation}
            onChange={handleLocationChange}
            radiusKm={radiusKm}
            onRadiusChange={handleRadiusChange}
            className="hero__location"
          />
          <ul className="hero__highlights" aria-label="Marketplace highlights">
            <li>2 km &amp; 5 km local search</li>
            <li>Daily, weekly &amp; monthly pricing</li>
            <li>Refundable security deposits</li>
            <li>In-person pickup</li>
          </ul>
        </div>
      </div>

      <div className="category-row">
        <CategoryBar categories={categories} value={filters.category} onSelect={(category) => applyFilters({ category })} />
        <button
          type="button"
          className="filters-button"
          aria-expanded={filtersOpen}
          aria-controls="more-filters"
          aria-label={panelCount > 0 ? `Filters, ${panelCount} active` : 'Filters'}
          onClick={() => setFiltersOpen((o) => !o)}
        >
          <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />
          <span>Filters</span>
          {panelCount > 0 && <span className="filters-button__count">{panelCount}</span>}
        </button>
      </div>
      {filtersOpen && (
        <FilterPanel key={filterQueryString} filters={filters} onApply={applyFilters} onReset={resetFilters} />
      )}

      <div className="results-header">
        {pagination && !loading && backendSupported && (
          <p className="text-muted">
            {pagination.total} {pagination.total === 1 ? 'item' : 'items'} found within {radiusKm} km of{' '}
            {selectedLocation.label}
          </p>
        )}
      </div>

      <Alert>{error}</Alert>
      {loading && <ItemGridSkeleton count={8} label="Finding items..." />}

      {!loading && !error && items.length === 0 && (
        <div className="empty-state card">
          <h2>
            {backendSupported
              ? 'No rentals found in your selected area.'
              : 'Service not yet available in this area'}
          </h2>
          <p className="text-muted">
            {backendSupported
              ? `There are no matching items within ${radiusKm} km of ${selectedLocation.label}.`
              : `NearRent currently serves ${serviceArea.supportedLabel}. Switch back to Ambarnath to browse available items.`}
          </p>
          {backendSupported && !alternatives.requested && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleExpandNearby}
              disabled={alternatives.loading}
            >
              Expand Nearby Search
            </button>
          )}
          {isAuthenticated && backendSupported && (
            <Link to="/items/new" className="btn btn--outline btn--sm">
              List an item
            </Link>
          )}
        </div>
      )}

      {!loading && !error && items.length === 0 && backendSupported && alternatives.requested && (
        <section className="nearby-alternatives" aria-labelledby="nearby-alternatives-heading">
          <div className="nearby-alternatives__head">
            <div className="nearby-alternatives__title-row">
              <span className="badge">Expanded search</span>
              <h2 id="nearby-alternatives-heading">Nearby Alternatives</h2>
              {!alternatives.loading && !alternatives.error && alternativeItems.length > 0 && (
                <span className="text-muted nearby-alternatives__count">
                  {alternativeItems.length} {alternativeItems.length === 1 ? 'result' : 'results'}
                </span>
              )}
            </div>
            <p className="text-muted">
              These products are farther away — outside your selected {radiusKm} km radius
              {alternatives.expandedRadiusKm ? ` (within ${alternatives.expandedRadiusKm} km of ${selectedLocation.label})` : ''}.
            </p>
          </div>

          {alternatives.loading && <ItemGridSkeleton count={4} label="Searching nearby areas..." />}

          {!alternatives.loading && alternatives.error && (
            <div className="nearby-alternatives__error">
              <Alert>{alternatives.error}</Alert>
              <button type="button" className="btn btn--outline btn--sm" onClick={handleExpandNearby}>
                Try again
              </button>
            </div>
          )}

          {!alternatives.loading && !alternatives.error && alternativeItems.length === 0 && (
            <div className="empty-state card nearby-alternatives__empty">
              <h3>No nearby alternatives found</h3>
              <p className="text-muted">
                No matching rentals are available
                {alternatives.expandedRadiusKm ? ` within ${alternatives.expandedRadiusKm} km` : ' nearby'} either. Try
                clearing some filters.
              </p>
            </div>
          )}

          {!alternatives.loading && !alternatives.error && alternativeItems.length > 0 && (
            <div className="item-grid">
              {alternativeItems.map((item) => (
                <ItemCard key={item._id} item={item} categoryLabel={labelFor(item.category)} isAlternative />
              ))}
            </div>
          )}
        </section>
      )}

      {!loading && items.length > 0 && (
        <>
          <div className="item-grid">
            {items.map((item) => (
              <ItemCard key={item._id} item={item} categoryLabel={labelFor(item.category)} />
            ))}
          </div>
          {pagination && <Pagination page={page} pages={pagination.pages} onChange={goToPage} />}
        </>
      )}
    </section>
  );
}
