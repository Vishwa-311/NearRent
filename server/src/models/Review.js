import mongoose from 'mongoose';
import { hideFields } from '../utils/toJSON.js';

// A renter's review of an item, tied to one completed booking. Only real
// rentals can be reviewed, so every review comes from someone who used the item.
const reviewSchema = new mongoose.Schema(
  {
    // unique: one review per booking, enforced by MongoDB even under races
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

// Item page: newest reviews first
reviewSchema.index({ item: 1, createdAt: -1 });

reviewSchema.set('toJSON', hideFields());

export const Review = mongoose.model('Review', reviewSchema);
