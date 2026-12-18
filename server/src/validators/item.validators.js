import { z } from 'zod';
import { CATEGORY_VALUES, CONDITIONS } from '../constants/categories.js';
import { ALLOWED_RADII_KM } from '../config/serviceArea.js';
import { MAX_IMAGES } from '../models/Item.js';
import { isValidLatitude, isValidLongitude } from '../utils/geo.js';
import { objectId, optionalQuery } from './common.validators.js';

const conditionSchema = z.enum(CONDITIONS, 'Choose a valid condition');

const coordinateNumber = z
  .number('Coordinates must be numbers')
  .finite('Coordinates must be finite numbers');

const geoPointSchema = z.object(
  {
    type: z.literal('Point', 'Location type must be "Point"').default('Point'),
    coordinates: z
      .array(coordinateNumber, 'Coordinates must be [longitude, latitude]')
      .length(2, 'Coordinates must contain exactly [longitude, latitude]')
      .superRefine(([lng, lat], ctx) => {
        if (!isValidLongitude(lng)) {
          ctx.addIssue({ code: 'custom', path: [0], message: 'Longitude must be between -180 and 180' });
        }
        if (!isValidLatitude(lat)) {
          ctx.addIssue({ code: 'custom', path: [1], message: 'Latitude must be between -90 and 90' });
        }
      }),
  },
  'Location must be a GeoJSON Point object'
);

const imagesSchema = z
  .array(objectId)
  .max(MAX_IMAGES, `At most ${MAX_IMAGES} images`)
  .refine((ids) => new Set(ids).size === ids.length, 'Duplicate images');

const dailyRateSchema = z.coerce
  .number('Price must be a number')
  .int('Price must be a whole number')
  .min(1, 'Price must be at least 1')
  .max(100000, 'Price is too high');

const optionalTierRateSchema = z.coerce
  .number('Price must be a number')
  .int('Price must be a whole number')
  .min(1, 'Price must be at least 1')
  .max(1000000, 'Price is too high');

const securityDepositSchema = z.coerce
  .number('Security deposit must be a number')
  .int('Security deposit must be a whole number')
  .min(0, 'Security deposit cannot be negative')
  .max(1000000, 'Security deposit is too high');

const itemFields = {
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(100),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
  category: z.enum(CATEGORY_VALUES, 'Choose a valid category'),
  condition: conditionSchema.default('good'),
  pricePerDay: dailyRateSchema,
  weeklyPrice: optionalTierRateSchema.optional(),
  monthlyPrice: optionalTierRateSchema.optional(),
  securityDeposit: securityDepositSchema.default(0),
  city: z.string().trim().min(2, 'City is required').max(60),
  location: geoPointSchema.optional(),
  images: imagesSchema.default([]),
};

export const createItemSchema = z
  .object({
    ...itemFields,
    pricePerDay: dailyRateSchema.optional(),
    dailyPrice: dailyRateSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.pricePerDay === undefined && data.dailyPrice === undefined) {
      ctx.addIssue({ code: 'custom', path: ['pricePerDay'], message: 'Daily price is required' });
    } else if (data.pricePerDay !== undefined && data.dailyPrice !== undefined && data.pricePerDay !== data.dailyPrice) {
      ctx.addIssue({ code: 'custom', path: ['dailyPrice'], message: 'dailyPrice and pricePerDay must match' });
    }
  })
  .transform(({ dailyPrice, ...rest }) => ({
    ...rest,
    pricePerDay: rest.pricePerDay ?? dailyPrice,
  }));

// Every field optional on update, plus the pause/unpause switch.
// .partial() would keep the defaults above, which would silently reset
// condition/images/securityDeposit on every PATCH, so rebuild without them.
export const updateItemSchema = z
  .object({
    ...itemFields,
    pricePerDay: dailyRateSchema,
    dailyPrice: dailyRateSchema,
    weeklyPrice: optionalTierRateSchema.nullable(),
    monthlyPrice: optionalTierRateSchema.nullable(),
    securityDeposit: securityDepositSchema.nullable(),
    condition: conditionSchema,
    location: geoPointSchema.nullable(),
    images: imagesSchema,
    isActive: z.boolean(),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Nothing to update')
  .superRefine((data, ctx) => {
    if (data.pricePerDay !== undefined && data.dailyPrice !== undefined && data.pricePerDay !== data.dailyPrice) {
      ctx.addIssue({ code: 'custom', path: ['dailyPrice'], message: 'dailyPrice and pricePerDay must match' });
    }
  })
  .transform(({ dailyPrice, ...rest }) => {
    const out = { ...rest };
    if (out.pricePerDay === undefined && dailyPrice !== undefined) out.pricePerDay = dailyPrice;
    return out;
  });

export const SORT_OPTIONS = {
  distance: { distanceMeters: 1, createdAt: -1 },
  newest: { createdAt: -1 },
  price_asc: { pricePerDay: 1, createdAt: -1 },
  price_desc: { pricePerDay: -1, createdAt: -1 },
  rating: { ratingAverage: -1, ratingCount: -1, createdAt: -1 },
};

export const listItemsQuerySchema = z
  .object({
    q: optionalQuery(z.string().trim().max(100)),
    category: optionalQuery(z.enum(CATEGORY_VALUES, 'Unknown category')),
    city: optionalQuery(z.string().trim().max(60)),
    minPrice: optionalQuery(z.coerce.number().min(0)),
    maxPrice: optionalQuery(z.coerce.number().min(0)),
    lat: optionalQuery(z.coerce.number().finite().min(-90, 'Invalid latitude').max(90, 'Invalid latitude')),
    lng: optionalQuery(z.coerce.number().finite().min(-180, 'Invalid longitude').max(180, 'Invalid longitude')),
    radiusKm: optionalQuery(
      z.coerce
        .number('Radius must be a number')
        .refine((v) => ALLOWED_RADII_KM.includes(v), `Radius must be one of ${ALLOWED_RADII_KM.join(' or ')} km`)
    ),
    sort: optionalQuery(z.enum(Object.keys(SORT_OPTIONS))),
    page: optionalQuery(z.coerce.number().int().min(1)).default(1),
    limit: optionalQuery(z.coerce.number().int().min(1).max(50)).default(12),
  })
  .superRefine((q, ctx) => {
    if (q.minPrice !== undefined && q.maxPrice !== undefined && q.minPrice > q.maxPrice) {
      ctx.addIssue({
        code: 'custom',
        message: 'Minimum price cannot be more than maximum price',
        path: ['minPrice'],
      });
    }
    if ((q.lat !== undefined) !== (q.lng !== undefined)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Provide both lat and lng for location search',
        path: [q.lat === undefined ? 'lat' : 'lng'],
      });
    }
  });

const excludeIdsSchema = optionalQuery(
  z
    .string()
    .trim()
    .transform((raw) =>
      raw
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    )
    .refine((ids) => ids.length <= 100 && ids.every((id) => /^[a-f\d]{24}$/i.test(id)), 'Invalid excludeIds')
);

export const listNearbyAlternativesQuerySchema = listItemsQuerySchema.extend({
  excludeIds: excludeIdsSchema,
});
