import mongoose from 'mongoose';
import { Booking } from '../models/Booking.js';
import { Item } from '../models/Item.js';
import { ApiError } from '../utils/ApiError.js';
import { daysInclusive, todayDateOnly } from '../utils/dates.js';
import { calculateRentalPricing } from '../utils/pricing.js';
import { notify } from './notification.service.js';

// Two date ranges (inclusive) overlap when each starts on/before the other ends.
// 14-16 Dec and 16-18 Dec overlap (both want the 16th).
export function overlapFilter(startDate, endDate) {
  return { startDate: { $lte: endDate }, endDate: { $gte: startDate } };
}

// Which side of the booking `user` is on: 'owner' or 'renter'. Works whether owner/renter
// are populated documents or plain ids. Anyone else, or a missing booking, gets the same
// 404, so a stranger can't tell whether someone else's booking exists.
export function requireBookingParty(booking, user) {
  const idOf = (ref) => ref?._id ?? ref;
  if (booking && idOf(booking.owner).equals(user._id)) return 'owner';
  if (booking && idOf(booking.renter).equals(user._id)) return 'renter';
  throw ApiError.notFound('Booking not found');
}

// The server always computes the price from its own copy of the item's rates.
// Accepts either an item object or a numeric daily price (used by seed.js).
export function calculatePrice(itemOrDailyPrice, startDate, endDate) {
  const item = typeof itemOrDailyPrice === 'number' ? { pricePerDay: itemOrDailyPrice } : itemOrDailyPrice;
  const pricing = calculateRentalPricing(item, startDate, endDate);
  return {
    days: pricing.days,
    pricePerDay: pricing.rates.dailyPrice,
    ...(pricing.rates.weeklyPrice !== null && { weeklyPrice: pricing.rates.weeklyPrice }),
    ...(pricing.rates.monthlyPrice !== null && { monthlyPrice: pricing.rates.monthlyPrice }),
    securityDeposit: pricing.securityDeposit,
    pricingBreakdown: {
      months: pricing.breakdown.months,
      weeks: pricing.breakdown.weeks,
      days: pricing.breakdown.days,
      monthlyTotal: pricing.breakdown.monthlyTotal,
      weeklyTotal: pricing.breakdown.weeklyTotal,
      dailyTotal: pricing.breakdown.dailyTotal,
    },
    totalPrice: pricing.rentalAmount,
  };
}

// Runs in a transaction for the same reason as accepting (see changeBookingStatus):
// without it, a double-click sent two requests that both passed the duplicate
// check (found by Code0's bug hunt, reproduced in 9/10 runs).
export async function createBookingRequest({ itemId, startDate, endDate, message }, renter) {
  return mongoose.connection.transaction(async (session) => {
    // The write comes first, so concurrent requests for this item conflict
    // and the retried one sees the booking the other created.
    const item = await Item.findOneAndUpdate(
      { _id: itemId },
      { $inc: { bookingVersion: 1 } },
      { session, new: true }
    );
    if (!item || !item.isActive) throw ApiError.notFound('This item is not available for booking');
    if (item.owner.equals(renter._id)) throw ApiError.badRequest("You can't book your own item");

    const clash = await Booking.exists({
      item: item._id,
      status: 'accepted',
      ...overlapFilter(startDate, endDate),
    }).session(session);
    if (clash) throw ApiError.conflict('Those dates are already booked. Please choose different dates.');

    const duplicate = await Booking.exists({
      item: item._id,
      renter: renter._id,
      status: 'pending',
      ...overlapFilter(startDate, endDate),
    }).session(session);
    if (duplicate) throw ApiError.conflict('You already have a pending request for these dates');

    const [booking] = await Booking.create(
      [
        {
          item: item._id,
          renter: renter._id,
          owner: item.owner,
          startDate,
          endDate,
          ...calculatePrice(item, startDate, endDate),
          itemTitle: item.title,
          message,
          statusHistory: [{ status: 'pending', by: renter._id }],
        },
      ],
      { session }
    );
    await notify(session, [{ type: 'booking_requested', to: item.owner, booking, actor: renter }]);
    return booking;
  });
}

// Who may move a booking from one status to another, plus any extra rule.
// Anything not listed here is an invalid transition.
const TRANSITIONS = {
  pending: {
    accepted: { by: 'owner' },
    rejected: { by: 'owner' },
    cancelled: { by: 'renter' },
  },
  accepted: {
    cancelled: {
      by: 'either',
      check: (booking, today) =>
        booking.startDate > today ? null : 'A rental that has already started cannot be cancelled',
    },
    completed: {
      by: 'owner',
      check: (booking, today) =>
        booking.startDate <= today ? null : "You can't mark an item returned before the rental starts",
    },
  },
};

// Applies a status change. Runs in a transaction so that accepting a booking,
// checking for clashes and auto-rejecting overlapping requests happen together.
export async function changeBookingStatus(bookingId, user, nextStatus, note) {
  return mongoose.connection.transaction(async (session) => {
    const booking = await Booking.findById(bookingId).session(session);
    const role = requireBookingParty(booking, user); // 'owner' or 'renter'

    const rule = TRANSITIONS[booking.status]?.[nextStatus];
    if (!rule) throw ApiError.conflict(`A ${booking.status} booking can't be changed to ${nextStatus}`);

    const allowed = rule.by === 'either' || rule.by === role;
    if (!allowed) throw ApiError.forbidden(`Only the ${rule.by} can mark this booking ${nextStatus}`);

    const problem = rule.check?.(booking, todayDateOnly());
    if (problem) throw ApiError.badRequest(problem);

    if (nextStatus === 'accepted') {
      // Writing to the item makes concurrent acceptances for the same item
      // conflict; MongoDB aborts one, mongoose retries it, and the retry then
      // sees the booking the other one accepted.
      await Item.updateOne({ _id: booking.item }, { $inc: { bookingVersion: 1 } }, { session });

      const clash = await Booking.exists({
        _id: { $ne: booking._id },
        item: booking.item,
        status: 'accepted',
        ...overlapFilter(booking.startDate, booking.endDate),
      }).session(session);
      if (clash) throw ApiError.conflict('These dates overlap a booking you already accepted');

      // Other renters' requests for the same dates can no longer be honoured.
      // Find them first so each renter can be told why.
      const overlapping = await Booking.find({
        _id: { $ne: booking._id },
        item: booking.item,
        status: 'pending',
        ...overlapFilter(booking.startDate, booking.endDate),
      })
        .select('renter item itemTitle startDate endDate')
        .session(session);
      await Booking.updateMany(
        { _id: { $in: overlapping.map((b) => b._id) } },
        {
          $set: { status: 'rejected' },
          $push: { statusHistory: { status: 'rejected', note: 'These dates were booked by another renter', at: new Date() } },
        },
        { session }
      );
      // No actor: the system declined these, not the owner personally.
      await notify(
        session,
        overlapping.map((b) => ({ type: 'booking_rejected', to: b.renter, booking: b }))
      );
    }

    booking.status = nextStatus;
    booking.statusHistory.push({ status: nextStatus, by: user._id, note });
    await booking.save({ session });

    // Tell the other party. Saved in this transaction: no notification for a change that rolled back.
    const otherParty = role === 'owner' ? booking.renter : booking.owner;
    await notify(session, [
      {
        type: `booking_${nextStatus}`,
        to: otherParty,
        booking,
        actor: user,
        toOwner: role === 'renter',
      },
    ]);
    return booking;
  });
}
