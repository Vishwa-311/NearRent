import { useState } from 'react';
import { Link } from 'react-router-dom';
import { updateBookingStatus } from '../../api/bookings';
import { useAction } from '../../hooks/useAction';
import { firstName, formatPrice } from '../../utils/format';
import { formatRange, todayKey } from '../../utils/dates';
import ItemImage from '../items/ItemImage';
import Alert from '../ui/Alert';
import ReviewForm from '../reviews/ReviewForm';
import { CalendarDays, Check, Star } from 'lucide-react';

// Which buttons each side sees. Mirrors the server's TRANSITIONS table, which
// has the final say: hiding a button is a convenience, not the security check.
function actionsFor(booking, view) {
  const started = booking.startDate <= todayKey();
  if (view === 'owner') {
    if (booking.status === 'pending') {
      return [
        // Accepting has side effects the owner can't undo, so it asks inline (see below).
        { status: 'accepted', label: 'Accept', className: 'btn--primary', review: true },
        { status: 'rejected', label: 'Decline', className: 'btn--outline', confirm: 'Decline this request?' },
      ];
    }
    if (booking.status === 'accepted') {
      return started
        ? [{ status: 'completed', label: 'Mark as returned', className: 'btn--primary' }]
        : [{ status: 'cancelled', label: 'Cancel booking', className: 'btn--outline', confirm: 'Cancel this accepted booking? The renter will lose these dates.' }];
    }
  } else {
    if (booking.status === 'pending') {
      return [{ status: 'cancelled', label: 'Cancel request', className: 'btn--outline', confirm: 'Cancel this request?' }];
    }
    if (booking.status === 'accepted' && !started) {
      return [{ status: 'cancelled', label: 'Cancel booking', className: 'btn--outline', confirm: 'Cancel this booking?' }];
    }
  }
  return [];
}

function formatBookingPricing(booking, format) {
  const b = booking.pricingBreakdown;
  if (!b) {
    return `${booking.days} ${booking.days === 1 ? 'day' : 'days'} × ${format(booking.pricePerDay)}`;
  }
  const parts = [];
  if (b.months > 0 && booking.monthlyPrice) {
    parts.push(`${b.months} ${b.months === 1 ? 'month' : 'months'} × ${format(booking.monthlyPrice)}`);
  }
  if (b.weeks > 0 && booking.weeklyPrice) {
    parts.push(`${b.weeks} ${b.weeks === 1 ? 'week' : 'weeks'} × ${format(booking.weeklyPrice)}`);
  }
  if (b.days > 0) {
    parts.push(`${b.days} ${b.days === 1 ? 'day' : 'days'} × ${format(booking.pricePerDay)}`);
  }
  return parts.length > 0
    ? `${booking.days} ${booking.days === 1 ? 'day' : 'days'} (${parts.join(' + ')})`
    : `${booking.days} ${booking.days === 1 ? 'day' : 'days'} × ${format(booking.pricePerDay)}`;
}

// One booking with the actions available to the current user.
// view: 'owner' (I own the item) or 'renter' (I'm renting it).
export default function BookingCard({ booking, view, onChanged }) {
  const { busy, error, run } = useAction();
  // The other party: owners see the renter, renters see the owner.
  const other = view === 'owner' ? booking.renter : booking.owner;
  const item = booking.item; // null if the listing was deleted later
  const [reviewing, setReviewing] = useState(false);
  const [confirmingAccept, setConfirmingAccept] = useState(false);
  // Renters review completed rentals once, while the listing still exists.
  const canReview = view === 'renter' && booking.status === 'completed' && !booking.reviewed && item;

  // On success the parent reloads the list with the new status.
  const act = ({ status, confirm }) =>
    run(async () => {
      await updateBookingStatus(booking._id, status);
      onChanged();
    }, { confirm });

  const title = item ? <Link to={`/items/${item._id}`}>{booking.itemTitle}</Link> : booking.itemTitle;

  return (
    <article className="card booking-card">
      <div className="booking-card__thumb">
        <ItemImage imageId={item?.images?.[0]} category={item?.category} alt="" />
      </div>
      <div>
        <div className="booking-card__top">
          <h3>{title}</h3>
          <span>
            {booking.status === 'accepted' && booking.endDate < todayKey() && (
              <span className="status status--overdue">overdue</span>
            )}{' '}
            <span className={`status status--${booking.status}`}>{booking.status}</span>
          </span>
        </div>

        <div className="booking-card__meta">
          <span className="booking-card__dates">
            <CalendarDays size={15} strokeWidth={2} aria-hidden="true" />
            {formatRange(booking.startDate, booking.endDate)}
          </span>
          <span>
            {formatBookingPricing(booking, formatPrice)} = <strong>{formatPrice(booking.totalPrice)}</strong>
            {booking.securityDeposit > 0 && ` · Deposit: ${formatPrice(booking.securityDeposit)} refundable`}
          </span>
          <span className="text-muted">
            {view === 'owner' ? 'Renter' : 'Owner'}: {other?.name ?? 'Deleted user'}
          </span>
        </div>

        {booking.message && (
          <p className="booking-card__message">
            <span className="text-muted">Message: </span>
            {booking.message}
          </p>
        )}

        {/* The server only includes contact details once a booking is accepted. */}
        {other?.email && (
          <p className="booking-card__contact">
            Contact {firstName(other.name)}: <a href={`mailto:${other.email}`}>{other.email}</a>
            {other.phone && ` · ${other.phone}`}
          </p>
        )}

        <Alert>{error}</Alert>
        {reviewing ? (
          <ReviewForm bookingId={booking._id} onDone={onChanged} onCancel={() => setReviewing(false)} />
        ) : confirmingAccept ? (
          <div className="confirm-box" role="group" aria-label="Confirm accepting this request">
            <p>
              Accept {firstName(other?.name ?? 'this renter')}&apos;s request for{' '}
              {formatRange(booking.startDate, booking.endDate)} ({formatPrice(booking.totalPrice)}
              {booking.securityDeposit > 0 ? ` + ${formatPrice(booking.securityDeposit)} refundable deposit` : ''})?
            </p>
            <ul>
              <li>Your contact details will be shared with {firstName(other?.name ?? 'them')}.</li>
              <li>Other pending requests for overlapping dates will be declined automatically.</li>
            </ul>
            <div className="booking-card__actions">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                disabled={busy}
                autoFocus
                onClick={() => act({ status: 'accepted' })}
              >
                {busy ? 'Accepting...' : 'Yes, accept'}
              </button>
              <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => setConfirmingAccept(false)}>
                Back
              </button>
            </div>
          </div>
        ) : (
          <div className="booking-card__actions">
            {actionsFor(booking, view).map((action) => (
              <button
                key={action.status}
                type="button"
                className={`btn btn--sm ${action.className}`}
                disabled={busy}
                onClick={() => (action.review ? setConfirmingAccept(true) : act(action))}
              >
                {action.label}
              </button>
            ))}
            {canReview && (
              <button type="button" className="btn btn--primary btn--sm" onClick={() => setReviewing(true)}>
                <Star size={14} strokeWidth={2} aria-hidden="true" />
                Leave a review
              </button>
            )}
            {view === 'renter' && booking.reviewed && <span className="text-muted booking-card__done">
                <Check size={15} strokeWidth={2.5} aria-hidden="true" />
                You reviewed this rental
              </span>}
          </div>
        )}
      </div>
    </article>
  );
}
