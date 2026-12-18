import { useState } from 'react';
import { Search } from 'lucide-react';

const SORTS = [
  { value: 'distance', label: 'Distance: nearest first' },
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Top rated' },
];

// Browse filters. `filters` comes from the URL; `onApply(partial)` updates it.
// Typed fields apply on submit, so we don't send a request per keystroke.
// The parent passes key={...} to both so their typed values reset whenever the
// URL changes elsewhere (Back button, Clear).

// The pill at the top of Browse: what you want and where.
export function SearchBar({ filters, onApply }) {
  const [text, setText] = useState({ q: filters.q, city: filters.city });
  const handleText = (e) => setText({ ...text, [e.target.name]: e.target.value });

  const handleSubmit = (e) => {
    e.preventDefault();
    onApply(text);
  };

  return (
    <form className="search-pill" onSubmit={handleSubmit} role="search">
      <label className="search-pill__field">
        <span>What</span>
        <input type="search" name="q" placeholder="Cameras, drills, tents..." value={text.q} onChange={handleText} />
      </label>
      <label className="search-pill__field">
        <span>Where</span>
        <input name="city" placeholder="Any city" value={text.city} onChange={handleText} />
      </label>
      <button type="submit" className="search-pill__button">
        <Search size={18} strokeWidth={2.5} aria-hidden="true" />
        <span>Search</span>
      </button>
    </form>
  );
}

// Opened from the "Filters" button: price range and sort order.
export function FilterPanel({ filters, onApply, onReset }) {
  const [price, setPrice] = useState({ minPrice: filters.minPrice, maxPrice: filters.maxPrice });
  const [error, setError] = useState('');
  const handlePrice = (e) => setPrice({ ...price, [e.target.name]: e.target.value });

  const handleSubmit = (e) => {
    e.preventDefault();
    const { minPrice, maxPrice } = price;
    if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
      setError('Minimum price cannot be more than maximum price');
      return;
    }
    setError('');
    onApply(price);
  };

  const hasFilters = Object.entries(filters).some(([key, value]) => key !== 'sort' && value);

  return (
    <form id="more-filters" className="filter-panel" onSubmit={handleSubmit}>
      <div className="filter-panel__row">
        <label className="form-field">
          <span className="form-field__label">Min price per day (₹)</span>
          <input name="minPrice" type="number" min="0" placeholder="0" value={price.minPrice} onChange={handlePrice} />
        </label>
        <label className="form-field">
          <span className="form-field__label">Max price per day (₹)</span>
          <input name="maxPrice" type="number" min="0" placeholder="Any" value={price.maxPrice} onChange={handlePrice} />
        </label>
        <label className="form-field">
          <span className="form-field__label">Sort by</span>
          <select
            value={filters.sort}
            onChange={(e) => {
              const { minPrice, maxPrice } = price;
              if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
                setError('Minimum price cannot be more than maximum price');
                return;
              }
              setError('');
              onApply({ ...price, sort: e.target.value });
            }}
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <div className="filter-panel__actions">
          {hasFilters && (
            <button type="button" className="link-button" onClick={onReset}>
              Clear all
            </button>
          )}
          <button type="submit" className="btn btn--primary">
            Apply
          </button>
        </div>
      </div>
      {error && <p className="text-error filters__error">{error}</p>}
    </form>
  );
}
