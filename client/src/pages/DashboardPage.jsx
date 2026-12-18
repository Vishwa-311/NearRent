import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchDashboard } from '../api/dashboard';
import { updateItem } from '../api/items';
import { useAction } from '../hooks/useAction';
import { useLoader } from '../hooks/useLoader';
import { useAuth } from '../hooks/useAuth';
import { firstName, formatPrice } from '../utils/format';
import BookingCard from '../components/bookings/BookingCard';
import ItemImage from '../components/items/ItemImage';
import Spinner from '../components/ui/Spinner';
import Alert from '../components/ui/Alert';
import { ArrowUpRight, CalendarCheck2, Inbox, IndianRupee, PackageCheck, Plus } from 'lucide-react';

function StatCard({ label, value, hint, to, icon, attention = false }) {
  const body = (
    <>
      <div className="stat__top">
        <span className="stat__label">{label}</span>
        {icon && (
          <span className="stat__icon" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <span className="stat__value">{value}</span>
      {(hint || to) && (
        <div className="stat__foot">
          <span className="stat__hint">{hint || 'View details'}</span>
          {to && <ArrowUpRight size={14} className="stat__arrow" aria-hidden="true" />}
        </div>
      )}
    </>
  );
  const classes = `card stat ${to ? 'stat--link' : ''} ${attention ? 'stat--attention' : ''}`.trim();
  return to ? (
    <Link to={to} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

// A titled list of bookings; renders nothing when empty unless `empty` text is given.
function BookingSection({ title, bookings, view, onChanged, empty, moreLink }) {
  if (bookings.length === 0 && !empty) return null;
  return (
    <section className="dash-section">
      <div className="dash-section__head">
        <div className="dash-section__title">
          <h2>{title}</h2>
          {bookings.length > 0 && <span className="dash-section__pill">{bookings.length}</span>}
        </div>
        {moreLink && bookings.length > 0 && (
          <Link to={moreLink} className="dash-section__link">
            See all
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
      {bookings.length === 0 ? (
        <div className="card empty-inline">
          <p className="text-muted">{empty}</p>
          <Link to="/" className="btn btn--outline btn--sm">
            Browse nearby rentals
          </Link>
        </div>
      ) : (
        <div className="booking-list">
          {bookings.map((b) => (
            <BookingCard key={b._id} booking={b} view={view} onChanged={onChanged} />
          ))}
        </div>
      )}
    </section>
  );
}

function ListingsTable({ listings, onChanged }) {
  const { pending: busyId, error, run } = useAction(); // busyId: the row being updated

  const toggleActive = (item) =>
    run(async () => {
      await updateItem(item._id, { isActive: !item.isActive });
      onChanged();
    }, { id: item._id });

  if (listings.length === 0) {
    return (
      <div className="card empty-inline">
        <p className="text-muted">You haven&apos;t listed anything yet. Earn from things you rarely use.</p>
        <Link to="/items/new" className="btn btn--primary btn--sm">
          List an item
        </Link>
      </div>
    );
  }

  return (
    <div className="card table-card">
      <Alert>{error}</Alert>
      <table className="listings-table">
        <thead>
          <tr>
            <th>Listing</th>
            <th>Pricing</th>
            <th className="listings-table__num">Pending</th>
            <th className="listings-table__num">Upcoming</th>
            <th className="listings-table__num">Earned</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {listings.map((item) => {
            const hasCoords = Boolean(item.location?.coordinates?.length === 2);
            const extraTiers = [
              item.weeklyPrice > 0 && `${formatPrice(item.weeklyPrice)}/wk`,
              item.monthlyPrice > 0 && `${formatPrice(item.monthlyPrice)}/mo`,
            ].filter(Boolean);
            return (
              <tr key={item._id} className={item.isActive ? '' : 'is-paused'}>
                <td>
                  <Link to={`/items/${item._id}`} className="listing-cell">
                    <span className="listing-cell__thumb">
                      <ItemImage imageId={item.images?.[0]} category={item.category} />
                    </span>
                    <span className="listing-cell__meta">
                      <strong>{item.title}</strong>
                      <span className="listing-cell__badges">
                        <span className={`status-pill ${item.isActive ? 'status-pill--active' : 'status-pill--paused'}`}>
                          {item.isActive ? 'Active' : 'Paused'}
                        </span>
                        {!hasCoords && <span className="status-pill status-pill--warn">Location needed</span>}
                      </span>
                    </span>
                  </Link>
                </td>
                <td data-label="Pricing">
                  <div className="listing-price-main">{formatPrice(item.pricePerDay)} / day</div>
                  {extraTiers.length > 0 && <small className="text-muted">{extraTiers.join(' · ')}</small>}
                  {item.securityDeposit > 0 && (
                    <div>
                      <small className="text-muted">Deposit: {formatPrice(item.securityDeposit)}</small>
                    </div>
                  )}
                </td>
                <td data-label="Pending" className="listings-table__num">
                  {item.stats.pending > 0 ? (
                    <Link to="/bookings?view=owner&status=pending" className="count-pill">
                      {item.stats.pending}
                    </Link>
                  ) : (
                    <span className="text-muted">0</span>
                  )}
                </td>
                <td data-label="Upcoming" className="listings-table__num">
                  {item.stats.upcoming}
                </td>
                <td data-label="Earned" className="listings-table__num listings-table__earned">
                  {formatPrice(item.stats.earned)}
                </td>
                <td>
                  {/* flex goes on an inner div: display:flex on a <td> breaks the table layout */}
                  <div className="listings-table__actions">
                    <Link to={`/items/${item._id}/edit`} className="btn btn--outline btn--sm">
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      disabled={busyId === item._id}
                      onClick={() => toggleActive(item)}
                    >
                      {item.isActive ? 'Pause' : 'Resume'}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [reloadCount, setReloadCount] = useState(0);
  const { data, error, loading } = useLoader(reloadCount, fetchDashboard);

  // Any action (accept, mark returned, pause...) changes several numbers: reload everything.
  const reload = () => setReloadCount((n) => n + 1);

  // Keep showing the previous data while reloading, so the page doesn't flash.
  if (!data) {
    return error ? <Alert>{error}</Alert> : <Spinner label="Loading your dashboard..." />;
  }

  const { owner, renter } = data.stats;

  return (
    <div className={`dashboard ${loading ? 'is-refreshing' : ''}`}>
      <div className="dash-header card">
        <div>
          <span className="dash-header__eyebrow">Owner &amp; Renter Workspace</span>
          <h1>Welcome back, {firstName(user.name)}</h1>
          <p className="text-muted">Track pickup requests, active rentals, and listing performance in one place.</p>
        </div>
        <div className="dash-header__actions">
          <Link to="/bookings" className="btn btn--outline">
            All bookings
          </Link>
          <Link to="/items/new" className="btn btn--primary">
            <Plus size={18} strokeWidth={2.5} aria-hidden="true" />
            List an item
          </Link>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard
          label="Requests to answer"
          value={owner.pendingRequests}
          hint={owner.pendingRequests > 0 ? 'Pending owner approval' : 'All caught up'}
          to="/bookings?view=owner&status=pending"
          icon={<Inbox size={16} strokeWidth={2} />}
          attention={owner.pendingRequests > 0}
        />
        <StatCard
          label="Upcoming bookings"
          value={owner.upcomingBookings}
          hint="Confirmed on your items"
          icon={<CalendarCheck2 size={16} strokeWidth={2} />}
        />
        <StatCard
          label="Rental revenue"
          value={formatPrice(owner.earned)}
          hint={`${formatPrice(owner.expected)} confirmed upcoming`}
          icon={<IndianRupee size={16} strokeWidth={2} />}
        />
        <StatCard
          label="Your upcoming rentals"
          value={renter.upcomingRentals}
          hint={renter.pendingRequests ? `${renter.pendingRequests} awaiting owner reply` : 'No pending requests'}
          to="/bookings"
          icon={<PackageCheck size={16} strokeWidth={2} />}
        />
      </div>

      <BookingSection
        title="Needs your response"
        bookings={data.needsResponse}
        view="owner"
        onChanged={reload}
        moreLink="/bookings?view=owner&status=pending"
      />
      <BookingSection title="Out on rent" bookings={data.outOnRent} view="owner" onChanged={reload} />
      <BookingSection
        title="Your upcoming rentals"
        bookings={data.upcomingRentals}
        view="renter"
        onChanged={reload}
        moreLink="/bookings"
        empty="Nothing booked yet."
      />

      <section className="dash-section">
        <div className="dash-section__head">
          <div className="dash-section__title">
            <h2>Your listings</h2>
            <span className="dash-section__pill">
              {owner.activeListings} active / {owner.listings} total
            </span>
          </div>
          <Link to="/items/new" className="dash-section__link">
            Add listing
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
        <ListingsTable listings={data.listings} onChanged={reload} />
      </section>
    </div>
  );
}
