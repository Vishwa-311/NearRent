import { useEffect, useState } from 'react';
import api from '../../api/axios';

// If /health hasn't answered by then, the server is probably asleep.
const SHOW_AFTER_MS = 3000;

// The API runs on a free host that sleeps after ~15 minutes without traffic and
// takes up to a minute to wake. Without this, the first visitor would just see
// spinners and assume the site is broken. We ping /health once on load; if it's
// slow, we explain why, and the message disappears as soon as the server answers.
export default function WakeUpNotice() {
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    let answered = false;
    const timer = setTimeout(() => {
      if (!answered) setWaking(true);
    }, SHOW_AFTER_MS);

    api
      .get('/health')
      .catch(() => {}) // pages show their own errors; this is only a hint
      .finally(() => {
        answered = true;
        clearTimeout(timer);
        setWaking(false);
      });

    return () => clearTimeout(timer);
  }, []);

  if (!waking) return null;
  return (
    <div className="wake-notice" role="status">
      <span className="spinner__circle" aria-hidden="true" />
      Waking up the server… It runs on free hosting that sleeps when idle, so the first load can
      take up to a minute.
    </div>
  );
}
