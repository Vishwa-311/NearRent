// Useful structural loading skeleton matching ItemCard dimensions inside .item-grid.
export default function ItemGridSkeleton({ count = 4, label = 'Loading items...' }) {
  return (
    <div className="skeleton-wrap" role="status" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div className="item-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="item-skeleton">
            <div className="item-skeleton__media" />
            <div className="item-skeleton__line item-skeleton__line--title" />
            <div className="item-skeleton__line item-skeleton__line--meta" />
            <div className="item-skeleton__line item-skeleton__line--price" />
          </div>
        ))}
      </div>
    </div>
  );
}
