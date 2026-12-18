import { describe, expect, it } from 'vitest';
import { addDays, toDateOnlyString, todayDateOnly } from '../src/utils/dates.js';
import { api, authHeader, createUser } from './helpers.js';

const day = (n) => toDateOnlyString(addDays(todayDateOnly(), n));

async function createItem(token, title, pricePerDay) {
  const res = await api()
    .post('/api/items')
    .set(authHeader(token))
    .send({ title, description: 'A well looked-after item for rent.', category: 'outdoor', pricePerDay, city: 'Pune' });
  return res.body.data.item;
}

const book = async (token, itemId, start, end) =>
  (await api().post('/api/bookings').set(authHeader(token)).send({ itemId, startDate: day(start), endDate: day(end) })).body
    .data.booking;

const setStatus = (token, id, status) =>
  api().patch(`/api/bookings/${id}/status`).set(authHeader(token)).send({ status });

const getDashboard = (token) => api().get('/api/dashboard').set(authHeader(token));

describe('GET /api/dashboard', () => {
  it('requires login', async () => {
    expect((await api().get('/api/dashboard')).status).toBe(401);
  });

  it('a new user gets empty stats, not errors', async () => {
    const { token } = await createUser();
    const res = await getDashboard(token);
    expect(res.status).toBe(200);
    expect(res.body.data.stats.owner).toEqual({
      pendingRequests: 0,
      upcomingBookings: 0,
      earned: 0,
      expected: 0,
      listings: 0,
      activeListings: 0,
    });
    expect(res.body.data.stats.renter).toEqual({ pendingRequests: 0, upcomingRentals: 0, completedRentals: 0, spent: 0 });
    expect(res.body.data.listings).toEqual([]);
  });

  it('computes owner stats per listing and in total', async () => {
    const owner = await createUser();
    const renter = await createUser();
    const tent = await createItem(owner.token, 'Camping tent', 300);
    const drill = await createItem(owner.token, 'Power drill', 200);
    await createItem(owner.token, 'Unbooked kayak', 900);

    await book(renter.token, tent._id, 10, 11); // stays pending
    const upcoming = await book(renter.token, tent._id, 5, 7); // 3 days x 300
    await setStatus(owner.token, upcoming._id, 'accepted');
    const done = await book(renter.token, drill._id, 0, 1); // 2 days x 200
    await setStatus(owner.token, done._id, 'accepted');
    await setStatus(owner.token, done._id, 'completed');

    const { body } = await getDashboard(owner.token);
    expect(body.data.stats.owner).toMatchObject({
      listings: 3,
      activeListings: 3,
      pendingRequests: 1,
      upcomingBookings: 1,
      earned: 400,
      expected: 900,
    });

    const byTitle = Object.fromEntries(body.data.listings.map((l) => [l.title, l.stats]));
    expect(byTitle['Camping tent']).toEqual({ pending: 1, upcoming: 1, completed: 0, earned: 0, expected: 900 });
    expect(byTitle['Power drill']).toEqual({ pending: 0, upcoming: 0, completed: 1, earned: 400, expected: 0 });
    expect(byTitle['Unbooked kayak']).toEqual({ pending: 0, upcoming: 0, completed: 0, earned: 0, expected: 0 });

    // Action lists
    expect(body.data.needsResponse).toHaveLength(1);
    expect(body.data.needsResponse[0].renter.email).toBeUndefined(); // still private while pending
    expect(body.data.outOnRent).toHaveLength(0); // the started one is already completed
  });

  it('lists items currently out on rent for the owner, and upcoming rentals for the renter', async () => {
    const owner = await createUser();
    const renter = await createUser();
    const tent = await createItem(owner.token, 'Camping tent', 300);
    const now = await book(renter.token, tent._id, 0, 2);
    await setStatus(owner.token, now._id, 'accepted');

    const ownerView = (await getDashboard(owner.token)).body.data;
    expect(ownerView.outOnRent.map((b) => b._id)).toEqual([now._id]);
    expect(ownerView.outOnRent[0].renter.email).toBe(renter.user.email);

    const renterView = (await getDashboard(renter.token)).body.data;
    expect(renterView.upcomingRentals.map((b) => b._id)).toEqual([now._id]);
    expect(renterView.stats.renter).toMatchObject({ upcomingRentals: 1, spent: 0 });
    expect(renterView.outOnRent).toHaveLength(0); // the renter doesn't own it
  });

  it("never includes other users' listings or bookings", async () => {
    const alice = await createUser();
    const bob = await createUser();
    const renter = await createUser();
    const bobsItem = await createItem(bob.token, "Bob's bike", 250);
    await book(renter.token, bobsItem._id, 3, 4);

    const { body } = await getDashboard(alice.token);
    expect(body.data.listings).toEqual([]);
    expect(body.data.needsResponse).toEqual([]);
    expect(body.data.stats.owner.pendingRequests).toBe(0);
  });

  it('counts renter spending from completed rentals only', async () => {
    const owner = await createUser();
    const renter = await createUser();
    const tent = await createItem(owner.token, 'Camping tent', 300);
    const done = await book(renter.token, tent._id, 0, 0);
    await setStatus(owner.token, done._id, 'accepted');
    await setStatus(owner.token, done._id, 'completed');
    const cancelled = await book(renter.token, tent._id, 8, 9);
    await setStatus(renter.token, cancelled._id, 'cancelled');

    const { body } = await getDashboard(renter.token);
    expect(body.data.stats.renter).toEqual({ pendingRequests: 0, upcomingRentals: 0, completedRentals: 1, spent: 300 });
  });
});
