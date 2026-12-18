import { Router } from 'express';
import {
  createBooking,
  listBookings,
  getBooking,
  updateBookingStatus,
} from '../controllers/booking.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validators.js';
import {
  createBookingSchema,
  listBookingsQuerySchema,
  updateStatusSchema,
} from '../validators/booking.validators.js';

const router = Router();

router.use(protect); // every booking route needs a logged-in user

router.post('/', validate({ body: createBookingSchema }), createBooking);
router.get('/', validate({ query: listBookingsQuerySchema }), listBookings);
router.get('/:id', validate({ params: idParamSchema }), getBooking);
router.patch('/:id/status', validate({ params: idParamSchema, body: updateStatusSchema }), updateBookingStatus);

export default router;
