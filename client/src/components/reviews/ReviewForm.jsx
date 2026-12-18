import { useState } from 'react';
import { createReview } from '../../api/reviews';
import { useAction } from '../../hooks/useAction';
import { StarInput } from '../ui/StarRating';
import Alert from '../ui/Alert';

// Inline form shown on a completed rental: pick stars, optionally say why.
export default function ReviewForm({ bookingId, onDone, onCancel }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [noRating, setNoRating] = useState(false); // tried to post without choosing stars
  const { busy: submitting, error, run } = useAction();

  const handleSubmit = (e) => {
    e.preventDefault();
    setNoRating(!rating);
    if (!rating) return;
    run(async () => {
      await createReview({ bookingId, rating, comment: comment.trim() || undefined });
      onDone();
    });
  };

  return (
    <form className="review-form" onSubmit={handleSubmit}>
      <StarInput
        value={rating}
        onChange={(n) => {
          setRating(n);
          setNoRating(false);
        }}
        name={`rating-${bookingId}`}
      />
      <div className="form-field">
        <label htmlFor={`comment-${bookingId}`}>Your review (optional)</label>
        <textarea
          id={`comment-${bookingId}`}
          rows={3}
          maxLength={1000}
          placeholder="How was the item? Was it as described?"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </div>
      <Alert>{noRating ? 'Please choose a star rating.' : error}</Alert>
      <div className="booking-card__actions">
        <button type="submit" className="btn btn--primary btn--sm" disabled={submitting}>
          {submitting ? 'Posting...' : 'Post review'}
        </button>
        <button type="button" className="btn btn--outline btn--sm" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
      </div>
    </form>
  );
}
