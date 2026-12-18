import { Router } from 'express';
import { createReview } from '../controllers/review.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createReviewSchema } from '../validators/review.validators.js';

const router = Router();

// Listing an item's reviews lives under /api/items/:id/reviews (see item.routes.js).
router.post('/', protect, validate({ body: createReviewSchema }), createReview);

export default router;
