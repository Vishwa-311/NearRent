import mongoose from 'mongoose';
import { hideFields } from '../utils/toJSON.js';
import { isValidGeoCoordinates } from '../utils/geo.js';
import { CATEGORY_VALUES, CONDITIONS } from '../constants/categories.js';

export const MAX_IMAGES = 5;

const locationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number],
      required: false,
      default: undefined,
      validate: {
        validator: isValidGeoCoordinates,
        message: 'Location coordinates must be [longitude, latitude] within valid ranges',
      },
    },
  },
  { _id: false }
);

// A thing an owner lends out for a daily price.
const itemSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: 3,
      maxlength: 100,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: 10,
      maxlength: 2000,
    },
    category: { type: String, required: true, enum: CATEGORY_VALUES },
    condition: { type: String, enum: CONDITIONS, default: 'good' },
    pricePerDay: {
      type: Number,
      required: [true, 'Daily price is required'],
      min: [1, 'Price must be at least 1'],
      max: [100000, 'Price is too high'],
      alias: 'dailyPrice',
    },
    weeklyPrice: {
      type: Number,
      min: [1, 'Weekly price must be at least 1'],
      max: [1000000, 'Weekly price is too high'],
    },
    monthlyPrice: {
      type: Number,
      min: [1, 'Monthly price must be at least 1'],
      max: [1000000, 'Monthly price is too high'],
    },
    securityDeposit: {
      type: Number,
      default: 0,
      min: [0, 'Security deposit cannot be negative'],
      max: [1000000, 'Security deposit is too high'],
    },
    city: { type: String, required: [true, 'City is required'], trim: true, maxlength: 60 },
    // Optional GeoJSON Point: [longitude, latitude]. Left undefined when no coordinates
    // are provided so existing/partial products work cleanly with the 2dsphere index.
    location: {
      type: locationSchema,
      required: false,
      default: undefined,
      validate: {
        validator(loc) {
          if (loc === undefined || loc === null) return true;
          return loc.type === 'Point' && isValidGeoCoordinates(loc.coordinates);
        },
        message: 'Location must be a GeoJSON Point with valid [longitude, latitude] coordinates',
      },
    },
    // References into the images collection; the first one is the cover photo.
    images: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Image' }],
      validate: [(arr) => arr.length <= MAX_IMAGES, `At most ${MAX_IMAGES} images`],
    },
    // Owners can pause a listing without deleting it; paused items are hidden from browse.
    isActive: { type: Boolean, default: true },
    // Kept up to date by services/review.service.js; stored here so browse can sort by rating cheaply.
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    // Incremented whenever a booking for this item is requested or accepted.
    // Both happen in a transaction that writes this field first, so two
    // simultaneous ones collide (write conflict) and MongoDB retries one: they
    // can't both pass the overlap/duplicate check. See services/booking.service.js.
    bookingVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Indexes matching the browse page's filters and sort orders.
itemSchema.index({ isActive: 1, category: 1, createdAt: -1 });
itemSchema.index({ isActive: 1, pricePerDay: 1 });
itemSchema.index({ location: '2dsphere' });

itemSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.__v;
    delete ret.bookingVersion;
    ret.dailyPrice = ret.pricePerDay;
    ret.securityDeposit = ret.securityDeposit ?? 0;
    return ret;
  },
});

export const Item = mongoose.model('Item', itemSchema);
