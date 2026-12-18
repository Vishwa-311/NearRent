import { z } from 'zod';
import { objectId } from './common.validators.js';

export const createReviewSchema = z.object({
  bookingId: objectId,
  rating: z
    .number('Rating must be a number')
    .int('Rating must be a whole number of stars')
    .min(1, 'Rating must be between 1 and 5')
    .max(5, 'Rating must be between 1 and 5'),
  comment: z.string().trim().max(1000, 'Review must be at most 1000 characters').optional(),
});

export const listReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
