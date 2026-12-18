import { useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../api/axios';

// Loads data whenever `key` changes, and ignores answers to requests that were
// superseded (e.g. the user changed a filter before the previous request finished).
// `key` must change whenever anything `load` depends on changes.
//
// "Derived loading": the stored result remembers which key it answers, so `loading`
// is simply "the latest answer isn't for the current key yet". No separate flag can
// get out of sync. While loading, `data` still holds the previous answer, so a page
// can keep showing it (the dashboard does) or hide it (`!loading && data`).
//
// const { data, error, loading, setData } = useLoader(id, () => fetchItem(id));
export function useLoader(key, load) {
  // Always call the latest `load` without making it an effect dependency:
  // only `key` decides when to reload.
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const [result, setResult] = useState({ key: undefined, data: undefined, error: '' });

  useEffect(() => {
    let ignore = false;
    loadRef.current()
      .then((data) => !ignore && setResult({ key, data, error: '' }))
      .catch((err) => !ignore && setResult({ key, data: undefined, error: getErrorMessage(err) }));
    return () => {
      ignore = true;
    };
  }, [key]);

  // For local updates after an action (e.g. pausing a listing) without refetching.
  const setData = (data) => setResult((prev) => ({ ...prev, data }));

  const loading = result.key !== key;
  return { data: result.data, error: loading ? '' : result.error, loading, setData };
}
