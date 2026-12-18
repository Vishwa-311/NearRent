import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../api/notifications';
import { timeAgo } from '../../utils/format';
import { Bell } from 'lucide-react';

const POLL_MS = 30_000;

// Navbar bell: unread badge + dropdown of the latest notifications.
// The count is polled every 30 s, only while the tab is visible, and refreshed
// whenever the user comes back to the tab or changes page.
export default function NotificationBell() {
  const navigate = useNavigate();
  const location = useLocation();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(null); // null = not loaded yet
  const wrapperRef = useRef(null);

  // Guards the badge against out-of-order responses. Clicking a notification sends
  // "mark read" AND (by navigating) a fresh count. If the server answers the count
  // before the write lands, that stale number could arrive last and bring the badge
  // back. So a count is only trusted if no write was in flight when it was requested
  // and none finished while it was on its way (`epoch` changes after every write).
  const writes = useRef({ pending: 0, epoch: 0 });

  const trackWrite = useCallback((promise) => {
    writes.current.pending += 1;
    return promise.finally(() => {
      writes.current.pending -= 1;
      writes.current.epoch += 1;
    });
  }, []);

  const readCount = useCallback((promise) => {
    const { pending, epoch } = writes.current;
    return promise.then((count) => {
      const now = writes.current;
      if (pending === 0 && now.pending === 0 && now.epoch === epoch) setUnread(count);
      return count;
    });
  }, []);

  const refreshCount = useCallback(() => {
    if (document.visibilityState !== 'visible') return;
    readCount(fetchUnreadCount()).catch(() => {}); // a missed poll is harmless; the next one retries
  }, [readCount]);

  // Poll + refresh when the tab becomes visible again.
  useEffect(() => {
    refreshCount();
    const timer = setInterval(refreshCount, POLL_MS);
    document.addEventListener('visibilitychange', refreshCount);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshCount);
    };
  }, [refreshCount]);

  // Actions on other pages (accepting a request, etc.) may create notifications for this user's
  // counterpart, and the user may have just acted on one: re-check after every navigation.
  useEffect(() => {
    refreshCount();
  }, [location.pathname, location.search, refreshCount]);

  // Close the dropdown on outside click or Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => {
      if (!wrapperRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      const request = fetchNotifications().then((data) => {
        setList(data.notifications);
        return data.unread;
      });
      readCount(request).catch(() => setList([]));
    }
  };

  const openNotification = (n) => {
    setOpen(false);
    if (!n.read) {
      setList((prev) => prev.map((x) => (x._id === n._id ? { ...x, read: true } : x)));
      // The write's own answer is the newest count, so it's applied directly.
      trackWrite(markNotificationRead(n._id))
        .then(setUnread)
        .catch(() => {});
    }
    navigate(n.link);
  };

  const markAll = () => {
    setList((prev) => prev.map((x) => ({ ...x, read: true })));
    setUnread(0);
    trackWrite(markAllNotificationsRead()).catch(refreshCount);
  };

  return (
    <div className="bell" ref={wrapperRef}>
      <button
        type="button"
        className="bell__button"
        onClick={toggle}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      >
        <Bell size={18} strokeWidth={2} aria-hidden="true" />
        {unread > 0 && <span className="bell__badge">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="bell__panel" role="dialog" aria-label="Notifications">
          <div className="bell__head">
            <strong>Notifications</strong>
            {unread > 0 && (
              <button type="button" className="link-button" onClick={markAll}>
                Mark all as read
              </button>
            )}
          </div>
          {list === null ? (
            <p className="bell__empty text-muted">Loading...</p>
          ) : list.length === 0 ? (
            <p className="bell__empty text-muted">You&apos;re all caught up. Booking updates will appear here.</p>
          ) : (
            <ul className="bell__list">
              {list.map((n) => (
                <li key={n._id}>
                  <button
                    type="button"
                    className={`bell__item ${n.read ? '' : 'is-unread'}`}
                    onClick={() => openNotification(n)}
                  >
                    <span className="bell__message">{n.message}</span>
                    <span className="bell__time">{timeAgo(n.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
