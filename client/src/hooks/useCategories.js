import { useEffect, useState } from 'react';
import { fetchCategories } from '../api/items';

// Categories rarely change, so fetch them once per page load and share the
// result (the promise is cached at module level, outside any component).
let cached = null;

export function useCategories() {
  const [data, setData] = useState({ categories: [], conditions: [] });

  useEffect(() => {
    let ignore = false;
    cached ??= fetchCategories().catch((err) => {
      cached = null; // allow a retry on the next mount
      throw err;
    });
    cached.then((result) => {
      if (!ignore && Array.isArray(result?.categories)) setData(result);
    }).catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  const labelFor = (value) => data.categories.find((c) => c.value === value)?.label || value;
  return { ...data, labelFor };
}
