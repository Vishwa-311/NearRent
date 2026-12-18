import mongoose from 'mongoose';
import { hideFields } from '../utils/toJSON.js';

export const NOTIFICATION_TYPES = [
  'booking_requested', // to owner
  'booking_accepted', // to renter
  'booking_rejected', // to renter (by the owner, or automatically when the dates were taken)
  'booking_cancelled', // to the other party
  'booking_completed', // to renter: "how was it? leave a review"
  'review_received', // to owner
];

const NINETY_DAYS_IN_SECONDS = 90 * 24 * 60 * 60;

// An in-app notification. The text is stored as written at the time, so it
// still reads correctly if a name or item title changes later.
const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // recipient
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    message: { type: String, required: true, maxlength: 300 },
    link: { type: String, required: true }, // client route to open, e.g. /bookings?view=owner
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' },
    read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// The bell's queries: "my latest" and "how many unread".
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, read: 1 });
// TTL index: MongoDB deletes notifications automatically after 90 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: NINETY_DAYS_IN_SECONDS });

notificationSchema.set('toJSON', hideFields());

export const Notification = mongoose.model('Notification', notificationSchema);
