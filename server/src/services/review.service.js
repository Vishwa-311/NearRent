import mongoose from 'mongoose';
import { Booking } from '../models/Booking.js';
import { Item } from '../models/Item.js';
import { Review } from '../models/Review.js';
import { ApiError } from '../utils/ApiError.js';
import { notify } from './notification.service.js';
import { requireBookingParty } from './booking.service.js';

// Saves a review and updates the item's rating together, in one transaction:
// either both happen or neither does, so the average can't drift from the reviews.
export async function createReview({ bookingId, rating, comment }, user) {
  return mongoose.connection.transaction(async (session) => {
    const booking = await Booking.findById(bookingId).session(session);
    // Strangers get a 404; the owner gets a 403 (they can't review their own item).
    if (requireBookingParty(booking, user) !== 'renter') {
      throw ApiError.forbidden('Only the renter can review this rental');
    }
    if (booking.status !== 'completed') {
      throw ApiError.badRequest('You can review a rental once the owner has marked it returned');
    }
    if (booking.reviewed) throw ApiError.conflict('You have already reviewed this rental');

    // Atomic running average, computed by MongoDB inside a single-document update:
    //   newAverage = (average * count + rating) / (count + 1)
    // Reading the item, calculating in Node and saving it back would let two
    // simultaneous reviews overwrite each other's result.
    const updated = await Item.updateOne(
      { _id: booking.item },
      [
        {
          $set: {
            ratingAverage: {
              $divide: [
                { $add: [{ $multiply: ['$ratingAverage', '$ratingCount'] }, rating] },
                { $add: ['$ratingCount', 1] },
              ],
            },
            ratingCount: { $add: ['$ratingCount', 1] },
          },
        },
      ],
      { session, updatePipeline: true }
    );
    if (updated.matchedCount === 0) throw ApiError.notFound('This listing no longer exists, so it cannot be reviewed');

    booking.reviewed = true;
    await booking.save({ session });

    // The unique index on `booking` is the final guard against double reviews.
    const [review] = await Review.create(
      [{ booking: booking._id, item: booking.item, reviewer: user._id, owner: booking.owner, rating, comment }],
      { session }
    );
    await notify(session, [{ type: 'review_received', to: booking.owner, booking, actor: user, rating }]);
    return review;
  });
}
