import { useEffect, useState } from 'react';
import { fetchItemReviews } from '../../api/reviews';
import { formatDate } from '../../utils/format';
import Avatar from '../ui/Avatar';
import { Stars } from '../ui/StarRating';

const PAGE_SIZE = 5;

// Reviews section on an item page, with "Show more" paging.
export default function ItemReviews({ itemId }) {
  const [page, setPage] = useState(1);
  // Accumulated pages for this item; `loadedPage` tells us whether the latest page has arrived.
  const [state, setState] = useState({ itemId, reviews: [], loadedPage: 0, total: 0, summary: null, error: false });
  const loading = state.loadedPage !== page;

  useEffect(() => {
    let ignore = false;
    fetchItemReviews(itemId, { page, limit: PAGE_SIZE })
      .then((data) => {
        if (ignore) return;
        setState((prev) => ({
          itemId,
          reviews: page === 1 ? data.reviews : [...prev.reviews, ...data.reviews],
          loadedPage: page,
          total: data.pagination.total,
          summary: data.summary,
          error: false,
        }));
      })
      .catch(() => !ignore && setState((prev) => ({ ...prev, loadedPage: page, error: true })));
    return () => {
      ignore = true;
    };
  }, [itemId, page]);

  const { reviews, summary, total } = state;
  if (state.error && reviews.length === 0) return null; // reviews are extra: don't break the page
  if (!summary) return null;

  return (
    <section id="reviews" className="details__section reviews">
      <div className="reviews__head">
        <h2>Reviews</h2>
        {summary.count > 0 && (
          <span className="reviews__summary">
            <Stars value={summary.average} /> <strong>{summary.average.toFixed(1)}</strong>
            <span className="text-muted">
              {' '}
              · {summary.count} {summary.count === 1 ? 'review' : 'reviews'}
            </span>
          </span>
        )}
      </div>

      {reviews.length === 0 ? (
        <p className="text-muted">No reviews yet. Reviews come from people who have rented this item.</p>
      ) : (
        <ul className="review-list">
          {reviews.map((r) => (
            <li key={r._id} className="review">
              <div className="review__head">
                <Avatar user={r.reviewer} />
                <div>
                  <strong>{r.reviewer?.name ?? 'Former member'}</strong>
                  <span className="text-muted review__date">{formatDate(r.createdAt)}</span>
                </div>
                <Stars value={r.rating} className="review__stars" />
              </div>
              {r.comment && <p className="review__comment">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}

      {reviews.length < total && (
        <button type="button" className="btn btn--outline btn--sm" disabled={loading} onClick={() => setPage((p) => p + 1)}>
          {loading ? 'Loading...' : `Show more reviews (${total - reviews.length})`}
        </button>
      )}
    </section>
  );
}
