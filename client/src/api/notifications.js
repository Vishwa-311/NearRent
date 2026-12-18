import api from './axios';

export async function fetchUnreadCount() {
  const { data } = await api.get('/notifications/unread-count');
  return data.data.unread;
}

// → { notifications, unread }
export async function fetchNotifications() {
  const { data } = await api.get('/notifications');
  return data.data;
}

export async function markNotificationRead(id) {
  const { data } = await api.patch(`/notifications/${id}/read`);
  return data.data.unread;
}

export async function markAllNotificationsRead() {
  await api.patch('/notifications/read-all');
}
