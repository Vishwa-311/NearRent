import api from './axios';

export async function createReview({ bookingId, rating, comment }) {
  const { data } = await api.post('/reviews', { bookingId, rating, comment });
  return data.data.review;
}

// → { reviews, summary: { average, count }, pagination }
export async function fetchItemReviews(itemId, { page = 1, limit = 5 } = {}) {
  const { data } = await api.get(`/items/${itemId}/reviews`, { params: { page, limit } });
  return data.data;
}
