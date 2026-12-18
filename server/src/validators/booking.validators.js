import { z } from 'zod';
import { BOOKING_STATUSES } from '../models/Booking.js';
import { addDays, daysInclusive, parseDateOnly, todayDateOnly } from '../utils/dates.js';
import { objectId, optionalQuery } from './common.validators.js';

export const MAX_RENTAL_DAYS = 180;
export const MAX_DAYS_AHEAD = 365;

// "YYYY-MM-DD" -> Date at 00:00 UTC (rejects impossible dates like 2026-02-30).
const dateOnly = z.string().transform((value, ctx) => {
  const date = parseDateOnly(value);
  if (!date) {
    ctx.addIssue({ code: 'custom', message: 'Use a valid date (YYYY-MM-DD)' });
    return z.NEVER;
  }
  return date;
});

export const createBookingSchema = z
  .object({
    itemId: objectId,
    startDate: dateOnly,
    endDate: dateOnly,
    message: z.string().trim().max(500, 'Message must be at most 500 characters').optional(),
  })
  .superRefine(({ startDate, endDate }, ctx) => {
    const today = todayDateOnly();
    if (startDate < today) {
      ctx.addIssue({ code: 'custom', path: ['startDate'], message: 'Start date cannot be in the past' });
    }
    if (startDate > addDays(today, MAX_DAYS_AHEAD)) {
      ctx.addIssue({ code: 'custom', path: ['startDate'], message: 'Bookings can be made up to a year ahead' });
    }
    if (endDate < startDate) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must be on or after the start date' });
    } else if (daysInclusive(startDate, endDate) > MAX_RENTAL_DAYS) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: `A rental can last at most ${MAX_RENTAL_DAYS} days` });
    }
  });

export const updateStatusSchema = z.object({
  status: z.enum(['accepted', 'rejected', 'cancelled', 'completed'], 'Unknown status'),
  note: z.string().trim().max(500).optional(),
});

export const listBookingsQuerySchema = z.object({
  // renter = "my rentals", owner = "requests for my items"
  role: optionalQuery(z.enum(['renter', 'owner'])).default('renter'),
  status: optionalQuery(z.enum(BOOKING_STATUSES, 'Unknown status')),
});
