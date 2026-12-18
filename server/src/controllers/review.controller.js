import { Item } from '../models/Item.js';
import { Review } from '../models/Review.js';
import { ApiError } from '../utils/ApiError.js';
import { pageInfo, skipFor } from '../utils/pagination.js';
import { createReview as createReviewService } from '../services/review.service.js';

const REVIEWER_PUBLIC_FIELDS = 'name avatarUrl city';

// POST /api/reviews  { bookingId, rating, comment? }  (protected: the renter)
export async function createReview(req, res) {
  const review = await createReviewService(req.body, req.user);
  await review.populate('reviewer', REVIEWER_PUBLIC_FIELDS);
  res.status(201).json({ success: true, data: { review } });
}

// GET /api/items/:id/reviews?page=&limit=  (public)
export async function listItemReviews(req, res) {
  const item = await Item.findById(req.params.id).select('ratingAverage ratingCount');
  if (!item) throw ApiError.notFound('Item not found');

  const filter = { item: item._id };
  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skipFor(req.validatedQuery))
      .limit(req.validatedQuery.limit)
      .select('rating comment reviewer createdAt')
      .populate('reviewer', REVIEWER_PUBLIC_FIELDS)
      .lean(),
    Review.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      reviews,
      summary: { average: item.ratingAverage, count: item.ratingCount },
      pagination: pageInfo(req.validatedQuery, total),
    },
  });
}
