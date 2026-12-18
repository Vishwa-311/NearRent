import { createElement } from 'react';
import { imageUrl } from '../../api/images';
import { iconFor } from './categoryIcons';

// Shows a stored photo, or the category's icon when the listing has no photos.
export default function ItemImage({ imageId, category, alt = '', className = '' }) {
  if (!imageId) {
    return (
      <div className={`item-image item-image--placeholder ${className}`} aria-hidden="true">
        {createElement(iconFor(category), { size: 40, strokeWidth: 1.5 })}
      </div>
    );
  }
  return <img className={`item-image ${className}`} src={imageUrl(imageId)} alt={alt} loading="lazy" />;
}
