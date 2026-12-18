import { Notification } from '../models/Notification.js';
import { formatDateRange } from '../utils/dates.js';

// Builds the notification for each event. Keeping all the wording here means
// the booking and review services only say *what happened*, not how to phrase it.
const firstName = (user) => user.name.split(' ')[0];

const TEMPLATES = {
  booking_requested: ({ booking, actor }) => ({
    message: `${firstName(actor)} requested “${booking.itemTitle}” for ${formatDateRange(booking.startDate, booking.endDate)}`,
    link: '/bookings?view=owner&status=pending',
  }),
  booking_accepted: ({ booking, actor }) => ({
    message: `${firstName(actor)} accepted your request for “${booking.itemTitle}” (${formatDateRange(booking.startDate, booking.endDate)})`,
    link: '/bookings?status=accepted',
  }),
  booking_rejected: ({ booking, actor }) => ({
    message: actor
      ? `${firstName(actor)} declined your request for “${booking.itemTitle}”`
      : `Your request for “${booking.itemTitle}” was declined: those dates were booked by someone else`,
    link: '/bookings?status=rejected',
  }),
  booking_cancelled: ({ booking, actor, toOwner }) => ({
    message: toOwner
      ? `${firstName(actor)} cancelled their booking of “${booking.itemTitle}” (${formatDateRange(booking.startDate, booking.endDate)})`
      : `${firstName(actor)} cancelled your booking of “${booking.itemTitle}” (${formatDateRange(booking.startDate, booking.endDate)})`,
    link: toOwner ? '/bookings?view=owner&status=cancelled' : '/bookings?status=cancelled',
  }),
  booking_completed: ({ booking }) => ({
    message: `“${booking.itemTitle}” was marked returned. How was it? Leave a review`,
    link: '/bookings?status=completed',
  }),
  review_received: ({ booking, actor, rating }) => ({
    message: `${firstName(actor)} gave “${booking.itemTitle}” ${rating} ${rating === 1 ? 'star' : 'stars'}`,
    link: `/items/${booking.item}`,
  }),
};

// notify(session, [{ type, to, booking, actor?, ...extra }])
// Pass the caller's transaction session: the notifications are saved (or rolled
// back) together with the change they describe.
export async function notify(session, events) {
  if (events.length === 0) return;
  const docs = events.map(({ type, to, booking, ...context }) => ({
    user: to,
    type,
    booking: booking._id,
    ...TEMPLATES[type]({ booking, ...context }),
  }));
  await Notification.insertMany(docs, { session });
}
