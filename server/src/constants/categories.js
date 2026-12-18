// Single source of truth for item categories. The client loads this list from
// GET /api/items/categories, so adding a category here is the only change needed.
export const CATEGORIES = [
  { value: 'cameras', label: 'Cameras & Photography' },
  { value: 'electronics', label: 'Electronics & Gaming' },
  { value: 'tools', label: 'Tools & DIY' },
  { value: 'outdoor', label: 'Camping & Outdoor' },
  { value: 'sports', label: 'Sports & Fitness' },
  { value: 'vehicles', label: 'Bikes & Vehicles' },
  { value: 'party', label: 'Party & Events' },
  { value: 'music', label: 'Musical Instruments' },
  { value: 'home', label: 'Home & Kitchen' },
  { value: 'fashion', label: 'Fashion & Costumes' },
  { value: 'books', label: 'Books & Games' },
  { value: 'other', label: 'Other' },
];

export const CATEGORY_VALUES = CATEGORIES.map((c) => c.value);

export const CONDITIONS = ['new', 'like-new', 'good', 'fair'];
