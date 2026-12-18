import api from './axios';

export async function fetchAvailability(itemId) {
  const { data } = await api.get(`/items/${itemId}/availability`);
  return data.data.booked; // [{ startDate, endDate }]
}

// { itemId, startDate: 'YYYY-MM-DD', endDate: 'YYYY-MM-DD', message? }
export async function createBooking(payload) {
  const { data } = await api.post('/bookings', payload);
  return data.data.booking;
}

// role: 'renter' (my rentals) | 'owner' (requests for my items)
export async function fetchBookings({ role, status } = {}) {
  const { data } = await api.get('/bookings', { params: { role, status: status || undefined } });
  return data.data.bookings;
}

export async function updateBookingStatus(id, status, note) {
  const { data } = await api.patch(`/bookings/${id}/status`, { status, note });
  return data.data.booking;
}
