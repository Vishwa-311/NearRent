import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchBookings } from '../api/bookings';
import { useLoader } from '../hooks/useLoader';
import BookingCard from '../components/bookings/BookingCard';
import Spinner from '../components/ui/Spinner';
import Alert from '../components/ui/Alert';

const VIEWS = [
  { value: 'renter', label: 'My rentals' },
  { value: 'owner', label: 'Requests for my items' },
];
const STATUS_FILTERS = ['', 'pending', 'accepted', 'completed', 'rejected', 'cancelled'];

export default function BookingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get('view') === 'owner' ? 'owner' : 'renter';
  const status = STATUS_FILTERS.includes(searchParams.get('status')) ? searchParams.get('status') : '';
  const [reloadCount, setReloadCount] = useState(0);

  const { data: bookings, error, loading } = useLoader(`${view}|${status}|${reloadCount}`, () =>
    fetchBookings({ role: view, status })
  );

  const setParam = (name, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name === 'view') next.delete('status');
    setSearchParams(next);
  };

  // Accepting one request can auto-decline others, so reload the whole list.
  const reload = () => setReloadCount((n) => n + 1);

  return (
    <section>
      <h1>Bookings</h1>

      <div className="tabs" role="tablist">
        {VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            role="tab"
            aria-selected={view === v.value}
            className={view === v.value ? 'is-active' : ''}
            onClick={() => setParam('view', v.value === 'renter' ? '' : v.value)}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div className="chips">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s || 'all'}
            type="button"
            className={`chip ${status === s ? 'is-active' : ''}`}
            aria-pressed={status === s}
            onClick={() => setParam('status', s)}
          >
            {s ? s.charAt(0).toUpperCase() + s.slice(1) : 'All'}
          </button>
        ))}
      </div>

      {loading ? (
        <Spinner label="Loading bookings..." />
      ) : error ? (
        <Alert>{error}</Alert>
      ) : bookings.length === 0 ? (
        <div className="empty-state">
          <p className="text-muted">
            {view === 'owner'
              ? 'No booking requests here yet.'
              : 'You have no bookings here yet. Find something to rent!'}
          </p>
          <Link to={view === 'owner' ? '/items/new' : '/'} className="btn btn--primary">
            {view === 'owner' ? 'List an item' : 'Browse items'}
          </Link>
        </div>
      ) : (
        <div className="booking-list">
          {bookings.map((b) => (
            <BookingCard key={b._id} booking={b} view={view} onChanged={reload} />
          ))}
        </div>
      )}
    </section>
  );
}
