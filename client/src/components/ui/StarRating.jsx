import { useState } from 'react';
import { Star } from 'lucide-react';

const STARS = [1, 2, 3, 4, 5];
const LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

// Read-only stars, e.g. four filled and one empty for 4.2 (rounded to the nearest whole star).
export function Stars({ value, className = '' }) {
  const rounded = Math.round(value);
  return (
    <span className={`stars ${className}`} role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {STARS.map((n) => (
        <Star key={n} size={13} fill="currentColor" strokeWidth={0} className={n <= rounded ? 'stars__on' : 'stars__off'} aria-hidden="true" />
      ))}
    </span>
  );
}

// Clickable star picker. Built on radio buttons, so it works with the keyboard
// (Tab to focus, arrow keys to change) and screen readers announce "3 stars".
export function StarInput({ value, onChange, name = 'rating' }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="star-input" onMouseLeave={() => setHover(0)}>
      <div role="radiogroup" aria-label="Rating">
        {STARS.map((n) => (
          <label key={n} className={n <= shown ? 'is-on' : ''} onMouseEnter={() => setHover(n)}>
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              aria-label={`${n} star${n > 1 ? 's' : ''}`}
            />
            <Star size={28} fill="currentColor" strokeWidth={0} aria-hidden="true" />
          </label>
        ))}
      </div>
      <span className="star-input__label">{LABELS[shown] || 'Choose a rating'}</span>
    </div>
  );
}
