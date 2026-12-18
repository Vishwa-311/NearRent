import { describe, expect, it } from 'vitest';
import { Notification } from '../src/models/Notification.js';
import { addDays, toDateOnlyString, todayDateOnly } from '../src/utils/dates.js';
import { api, authHeader, createUser } from './helpers.js';

const day = (n) => toDateOnlyString(addDays(todayDateOnly(), n));

async function setup() {
  const owner = await createUser({ name: 'Olivia Owner' });
  const renter = await createUser({ name: 'Ravi Renter' });
  const res = await api()
    .post('/api/items')
    .set(authHeader(owner.token))
    .send({ title: 'Camping tent', description: 'Four-person dome tent with rainfly.', category: 'outdoor', pricePerDay: 300, city: 'Pune' });
  return { owner, renter, item: res.body.data.item };
}

const request = async (token, itemId, start, end) =>
  (await api().post('/api/bookings').set(authHeader(token)).send({ itemId, startDate: day(start), endDate: day(end) })).body
    .data.booking;
const setStatus = (token, id, status) =>
  api().patch(`/api/bookings/${id}/status`).set(authHeader(token)).send({ status });
const inbox = async (token) => (await api().get('/api/notifications').set(authHeader(token))).body.data;

describe('Notifications', () => {
  it('owner is notified of a new request; renter of the answer', async () => {
    const { owner, renter, item } = await setup();
    const booking = await request(renter.token, item._id, 3, 5);

    const ownerInbox = await inbox(owner.token);
    expect(ownerInbox.unread).toBe(1);
    expect(ownerInbox.notifications[0]).toMatchObject({
      type: 'booking_requested',
      read: false,
      link: '/bookings?view=owner&status=pending',
    });
    expect(ownerInbox.notifications[0].message).toMatch(/^Ravi requested “Camping tent” for \d+ \w+ – \d+ \w+$/);
    expect((await inbox(renter.token)).unread).toBe(0); // you aren't notified of your own action

    await setStatus(owner.token, booking._id, 'accepted');
    const renterInbox = await inbox(renter.token);
    expect(renterInbox.notifications[0].type).toBe('booking_accepted');
    expect(renterInbox.notifications[0].message).toContain('Olivia accepted your request for “Camping tent”');
  });

  it('auto-declined renters are told the dates were taken', async () => {
    const { owner, renter, item } = await setup();
    const other = await createUser({ name: 'Bina Late' });
    const winner = await request(renter.token, item._id, 5, 7);
    await request(other.token, item._id, 6, 8);

    await setStatus(owner.token, winner._id, 'accepted');
    const [note] = (await inbox(other.token)).notifications;
    expect(note.type).toBe('booking_rejected');
    expect(note.message).toContain('those dates were booked by someone else');
  });

  it('cancellations notify the other side; completion invites a review; reviews notify the owner', async () => {
    const { owner, renter, item } = await setup();
    const later = await request(renter.token, item._id, 4, 4);
    await setStatus(renter.token, later._id, 'cancelled');
    expect((await inbox(owner.token)).notifications[0].message).toContain('Ravi cancelled their booking');

    const now = await request(renter.token, item._id, 0, 0);
    await setStatus(owner.token, now._id, 'accepted');
    await setStatus(owner.token, now._id, 'completed');
    expect((await inbox(renter.token)).notifications[0]).toMatchObject({
      type: 'booking_completed',
      link: '/bookings?status=completed',
    });

    await api().post('/api/reviews').set(authHeader(renter.token)).send({ bookingId: now._id, rating: 4 });
    expect((await inbox(owner.token)).notifications[0]).toMatchObject({
      type: 'review_received',
      message: 'Ravi gave “Camping tent” 4 stars',
      link: `/items/${item._id}`,
    });
  });

  it('a rejected action sends no notification', async () => {
    const { owner, renter, item } = await setup();
    const a = await request(renter.token, item._id, 5, 7);
    await setStatus(owner.token, a._id, 'accepted');
    const before = await Notification.countDocuments();

    // Invalid transition: the transaction aborts, so nothing is sent.
    expect((await setStatus(owner.token, a._id, 'rejected')).status).toBe(409);
    expect(await Notification.countDocuments()).toBe(before);
  });

  it('unread count, mark one read, mark all read', async () => {
    const { owner, renter, item } = await setup();
    await request(renter.token, item._id, 2, 2);
    await request(renter.token, item._id, 4, 4);

    const count = await api().get('/api/notifications/unread-count').set(authHeader(owner.token));
    expect(count.body.data.unread).toBe(2);

    const [first] = (await inbox(owner.token)).notifications;
    const one = await api().patch(`/api/notifications/${first._id}/read`).set(authHeader(owner.token));
    expect(one.body.data.unread).toBe(1);

    await api().patch('/api/notifications/read-all').set(authHeader(owner.token));
    expect((await inbox(owner.token)).unread).toBe(0);
  });

  it("users only see and change their own notifications", async () => {
    const { owner, renter, item } = await setup();
    await request(renter.token, item._id, 2, 2);
    const [ownerNote] = (await inbox(owner.token)).notifications;

    expect((await inbox(renter.token)).notifications).toHaveLength(0);
    const res = await api().patch(`/api/notifications/${ownerNote._id}/read`).set(authHeader(renter.token));
    expect(res.status).toBe(404);
    expect((await Notification.findById(ownerNote._id)).read).toBe(false);

    expect((await api().get('/api/notifications')).status).toBe(401);
  });
});
