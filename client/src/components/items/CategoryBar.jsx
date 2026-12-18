import { useLayoutEffect, useRef } from 'react';
import { ALL_ICON, iconFor } from './categoryIcons';

// A row of category tabs with icons that scrolls sideways on small screens.
// `value` is the selected category ('' for all); `onSelect(value)` changes it.
export default function CategoryBar({ categories, value, onSelect }) {
  const listRef = useRef(null);

  // Keep the selected category in view (e.g. after Back to a filtered page),
  // scrolling only the bar, never the page.
  useLayoutEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector('[aria-pressed="true"]');
    if (!list || !active) return;
    const left = active.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + active.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = left - list.clientWidth / 2 + active.offsetWidth / 2;
    }
  }, [value, categories.length]);

  const options = [{ value: '', label: 'All', Icon: ALL_ICON }, ...categories.map((c) => ({ ...c, Icon: iconFor(c.value) }))];

  return (
    <div className="category-bar" ref={listRef} role="group" aria-label="Category">
      {options.map(({ value: v, label, Icon }) => (
        <button
          key={v || 'all'}
          type="button"
          className="category-bar__item"
          aria-pressed={value === v}
          onClick={() => onSelect(v)}
        >
          <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
