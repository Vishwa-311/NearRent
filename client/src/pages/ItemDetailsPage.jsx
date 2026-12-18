import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { deleteItem, fetchItem, updateItem } from '../api/items';
import { useAction } from '../hooks/useAction';
import { useLoader } from '../hooks/useLoader';
import { useAuth } from '../hooks/useAuth';
import { useCategories } from '../hooks/useCategories';
import { CONDITION_LABELS, formatMonthYear } from '../utils/format';
import ItemImage from '../components/items/ItemImage';
import PricingSummary from '../components/items/PricingSummary';
import BookingPanel from '../components/bookings/BookingPanel';
import ItemReviews from '../components/reviews/ItemReviews';
import Spinner from '../components/ui/Spinner';
import Alert from '../components/ui/Alert';
import Avatar from '../components/ui/Avatar';
import { ArrowLeft, MapPin, Star } from 'lucide-react';

function Gallery({ item }) {
  const [active, setActive] = useState(0);
  const images = item.images || [];
  return (
    <div className="gallery">
      <ItemImage
        imageId={images[active]}
        category={item.category}
        alt={item.title}
        className="gallery__main"
      />
      {images.length > 1 && (
        <div className="gallery__thumbs">
          {images.map((imgId, index) => (
            <button
              key={imgId}
              type="button"
              className={`gallery__thumb ${index === active ? 'is-active' : ''}`}
              onClick={() => setActive(index)}
              aria-label={`Show photo ${index + 1}`}
            >
              <ItemImage imageId={imgId} category={item.category} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function OwnerActions({ item, onChange }) {
  const navigate = useNavigate();
  const { busy, error, run } = useAction();

  const toggleActive = () =>
    run(async () => {
      const updated = await updateItem(item._id, { isActive: !item.isActive });
      onChange({ ...item, isActive: updated.isActive });
    });

  const handleDelete = () =>
    run(
      async () => {
        await deleteItem(item._id);
        navigate('/', { replace: true });
      },
      { confirm: `Delete "${item.title}"? This cannot be undone.` }
    );

  return (
    <div className="card side-card">
      <PricingSummary item={item} />
      <h2>Your listing</h2>
      <p className="text-muted">
        {item.isActive ? 'Visible to renters.' : 'Paused: hidden from search until you resume it.'}
      </p>
      <Alert>{error}</Alert>
      <div className="stack">
        <Link to={`/items/${item._id}/edit`} className="btn btn--primary btn--block">
          Edit listing
        </Link>
        <Link to="/bookings?view=owner" className="btn btn--outline btn--block">
          Booking requests
        </Link>
        <button type="button" className="btn btn--outline btn--block" onClick={toggleActive} disabled={busy}>
          {item.isActive ? 'Pause listing' : 'Resume listing'}
        </button>
        {/* Kept quiet on purpose: deleting is rare and can't be undone (it still asks first). */}
        <button type="button" className="link-button link-button--danger" onClick={handleDelete} disabled={busy}>
          Delete listing
        </button>
      </div>
    </div>
  );
}

export default function ItemDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { labelFor } = useCategories();
  const { data, error, loading, setData: setItem } = useLoader(id, () => fetchItem(id));
  // Hide the previous item while the next one loads, so the page never shows stale data.
  // This also unmounts everything below (spinner), so the gallery, reviews and booking
  // panel always start fresh on another item.
  const item = loading ? null : data;

  if (error) {
    return (
      <div className="empty-state">
        <h1>Item unavailable</h1>
        <p className="text-muted">{error}</p>
        <Link to="/" className="btn btn--primary">
          Back to browsing
        </Link>
      </div>
    );
  }
  if (!item) return <Spinner label="Loading item..." />;

  const isOwner = Boolean(user?._id && item.owner?._id && user._id === item.owner._id);

  return (
    <section>
      <Link to="/" className="back-link">
        <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
        Back to browsing
      </Link>

      {/* Title row, then the photo with the booking card beside it (below it on phones),
          then the details. On wide screens the booking card stays in view while scrolling. */}
      <div className="details">
        <header className="details__header">
          <h1>{item.title}</h1>
          <div className="details__tags">
            {item.ratingCount > 0 && (
              <a href="#reviews" className="details__rating">
                <Star size={14} fill="currentColor" strokeWidth={0} aria-hidden="true" />
                <strong>{item.ratingAverage.toFixed(1)}</strong>
                <span>
                  {item.ratingCount} {item.ratingCount === 1 ? 'review' : 'reviews'}
                </span>
              </a>
            )}
            <span className="details__place">
              <MapPin size={15} strokeWidth={2} aria-hidden="true" />
              {item.city}
            </span>
            <span className="badge">{CONDITION_LABELS[item.condition]}</span>
            {!item.isActive && <span className="badge badge--muted">Paused</span>}
          </div>
        </header>

        <div className="details__lead">
          <Gallery item={item} />
        </div>

        <aside className="details__side">
          {isOwner ? <OwnerActions item={item} onChange={setItem} /> : <BookingPanel item={item} />}
        </aside>

        <div className="details__more">
          <section className="details__section owner-card">
            <Avatar user={item.owner} size="md" />
            <div>
              <h2>Listed by {item.owner?.name ?? 'Former member'}</h2>
              <p className="text-muted">
                {item.owner?.city ? `${item.owner.city} · ` : ''}
                {item.owner?.createdAt ? `Member since ${formatMonthYear(item.owner.createdAt)}` : 'Member'}
              </p>
            </div>
          </section>

          <section className="details__section">
            <h2>About this item</h2>
            <p className="details__description">{item.description}</p>
            <dl className="details__facts">
              <div>
                <dt>Category</dt>
                <dd>{labelFor(item.category)}</dd>
              </div>
              <div>
                <dt>Condition</dt>
                <dd>{CONDITION_LABELS[item.condition]}</dd>
              </div>
            </dl>
          </section>

          <ItemReviews itemId={item._id} />
        </div>
      </div>
    </section>
  );
}
