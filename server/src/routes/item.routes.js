import { Router } from 'express';
import {
  getCategories,
  listItems,
  listNearbyAlternatives,
  listMyItems,
  getItem,
  createItem,
  updateItem,
  deleteItem,
} from '../controllers/item.controller.js';
import { getItemAvailability } from '../controllers/booking.controller.js';
import { listItemReviews } from '../controllers/review.controller.js';
import { listReviewsQuerySchema } from '../validators/review.validators.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validators.js';
import {
  createItemSchema,
  updateItemSchema,
  listItemsQuerySchema,
  listNearbyAlternativesQuerySchema,
} from '../validators/item.validators.js';

const router = Router();

// Fixed paths first, so "categories", "mine", and "nearby-alternatives" aren't treated as an :id.
router.get('/categories', getCategories);
router.get('/mine', protect, listMyItems);
router.get('/nearby-alternatives', validate({ query: listNearbyAlternativesQuerySchema }), listNearbyAlternatives);

router.get('/', validate({ query: listItemsQuerySchema }), listItems);
router.post('/', protect, validate({ body: createItemSchema }), createItem);

router.get('/:id', validate({ params: idParamSchema }), optionalAuth, getItem);
router.get('/:id/availability', validate({ params: idParamSchema }), getItemAvailability);
router.get('/:id/reviews', validate({ params: idParamSchema, query: listReviewsQuerySchema }), listItemReviews);
router.patch('/:id', protect, validate({ params: idParamSchema, body: updateItemSchema }), updateItem);
router.delete('/:id', protect, validate({ params: idParamSchema }), deleteItem);

export default router;
