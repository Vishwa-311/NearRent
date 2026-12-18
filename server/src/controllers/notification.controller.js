import { Notification } from '../models/Notification.js';
import { ApiError } from '../utils/ApiError.js';

const LATEST_LIMIT = 20;

const unreadCountFor = (userId) => Notification.countDocuments({ user: userId, read: false });

// GET /api/notifications  → latest 20 + unread count (when the bell is opened)
export async function listNotifications(req, res) {
  const [notifications, unread] = await Promise.all([
    Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(LATEST_LIMIT).lean(),
    unreadCountFor(req.user._id),
  ]);
  res.json({ success: true, data: { notifications, unread } });
}

// GET /api/notifications/unread-count  → { unread } (polled by the navbar; one indexed count)
export async function getUnreadCount(req, res) {
  res.json({ success: true, data: { unread: await unreadCountFor(req.user._id) } });
}

// PATCH /api/notifications/:id/read
export async function markRead(req, res) {
  // Filtering by user too means nobody can mark someone else's notification.
  const result = await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true });
  if (result.matchedCount === 0) throw ApiError.notFound('Notification not found');
  res.json({ success: true, data: { unread: await unreadCountFor(req.user._id) } });
}

// PATCH /api/notifications/read-all
export async function markAllRead(req, res) {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ success: true, data: { unread: 0 } });
}
