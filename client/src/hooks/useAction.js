import { useState } from 'react';
import { getErrorMessage } from '../api/axios';

// A button action: optional "Are you sure?" -> mark busy -> run -> show the error if it fails.
// `pending` is the `id` passed to run() (default true), so a list can tell which row is busy.
//
// const { busy, error, run } = useAction();
// run(() => deleteItem(id), { confirm: 'Delete this?' });
export function useAction() {
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');

  const run = async (task, { confirm, id = true } = {}) => {
    if (confirm && !window.confirm(confirm)) return;
    setPending(id);
    setError('');
    try {
      await task();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPending(null);
    }
  };

  return { busy: pending !== null, pending, error, run };
}
