import mongoose from 'mongoose';
import { hideFields } from '../utils/toJSON.js';

export const BOOKING_STATUSES = ['pending', 'accepted', 'rejected', 'cancelled', 'completed'];

// Statuses that hold (or may soon hold) the item's dates.
export const ACTIVE_STATUSES = ['pending', 'accepted'];

const statusChangeSchema = new mongoose.Schema(
  {
    status: { type: String, enum: BOOKING_STATUSES, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // empty = changed by the system
    note: { type: String, trim: true, maxlength: 500 },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const pricingBreakdownSchema = new mongoose.Schema(
  {
    months: { type: Number, default: 0, min: 0 },
    weeks: { type: Number, default: 0, min: 0 },
    days: { type: Number, default: 0, min: 0 },
    monthlyTotal: { type: Number, default: 0, min: 0 },
    weeklyTotal: { type: Number, default: 0, min: 0 },
    dailyTotal: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

// A renter's request to rent an item for a date range, and its lifecycle:
//   pending -> accepted -> completed
//          \-> rejected  \-> cancelled
//          \-> cancelled
const bookingSchema = new mongoose.Schema(
  {
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    renter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Copied from the item so "requests for my items" is a single indexed query.
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    // Calendar days at 00:00 UTC, both inclusive (see utils/dates.js).
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    days: { type: Number, required: true, min: 1 },

    // Price snapshot: later price edits don't change existing bookings,
    // and the title survives if the listing is deleted after the rental.
    // `totalPrice` stores rental charges ONLY (never includes refundable securityDeposit).
    pricePerDay: { type: Number, required: true, min: 1 },
    weeklyPrice: { type: Number, min: 1 },
    monthlyPrice: { type: Number, min: 1 },
    securityDeposit: { type: Number, default: 0, min: 0 },
    pricingBreakdown: { type: pricingBreakdownSchema },
    totalPrice: { type: Number, required: true, min: 1 },
    itemTitle: { type: String, required: true },

    status: { type: String, enum: BOOKING_STATUSES, default: 'pending' },
    message: { type: String, trim: true, maxlength: 500 }, // renter's note to the owner
    reviewed: { type: Boolean, default: false }, // set when the renter leaves a review
    statusHistory: { type: [statusChangeSchema], default: [] },
  },
  { timestamps: true }
);

// Overlap checks look up one item's bookings by status and date.
bookingSchema.index({ item: 1, status: 1, startDate: 1, endDate: 1 });
bookingSchema.index({ renter: 1, createdAt: -1 });
bookingSchema.index({ owner: 1, createdAt: -1 });

bookingSchema.set('toJSON', hideFields());

export const Booking = mongoose.model('Booking', bookingSchema);
