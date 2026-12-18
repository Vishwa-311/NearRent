import { describe, expect, it } from 'vitest';
import { Booking } from '../src/models/Booking.js';
import { addDays, toDateOnlyString, todayDateOnly } from '../src/utils/dates.js';
import { MAX_RENTAL_DAYS } from '../src/validators/booking.validators.js';
import { api, authHeader, createUser } from './helpers.js';

// "YYYY-MM-DD" n days from today (IST), so tests never go stale.
const day = (n) => toDateOnlyString(addDays(todayDateOnly(), n));

async function setup({ pricePerDay = 500 } = {}) {
  const owner = await createUser({ name: 'Olivia Owner' });
  const renter = await createUser({ name: 'Ravi Renter' });
  const res = await api()
    .post('/api/items')
    .set(authHeader(owner.token))
    .send({
      title: 'Camping tent',
      description: 'Four-person dome tent with rainfly.',
      category: 'outdoor',
      pricePerDay,
      city: 'Pune',
    });
  return { owner, renter, item: res.body.data.item };
}

const request = (token, body) => api().post('/api/bookings').set(authHeader(token)).send(body);
const setStatus = (token, id, status) =>
  api().patch(`/api/bookings/${id}/status`).set(authHeader(token)).send({ status });

describe('Creating a booking request', () => {
  it('computes days and price on the server (inclusive dates)', async () => {
    const { renter, item } = await setup({ pricePerDay: 500 });
    const res = await request(renter.token, {
      itemId: item._id,
      startDate: day(3),
      endDate: day(5),
      totalPrice: 1, // ignored: clients can't set the price
      message: 'For a weekend trek',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.booking).toMatchObject({
      status: 'pending',
      startDate: day(3),
      endDate: day(5),
      days: 3,
      pricePerDay: 500,
      totalPrice: 1500,
      itemTitle: 'Camping tent',
    });
  });

  it('a one-day rental (same start and end) costs one day', async () => {
    const { renter, item } = await setup({ pricePerDay: 300 });
    const res = await request(renter.token, { itemId: item._id, startDate: day(1), endDate: day(1) });
    expect(res.body.data.booking).toMatchObject({ days: 1, totalPrice: 300 });
  });

  it('validates dates', async () => {
    const { renter, item } = await setup();
    const cases = [
      [{ startDate: day(-1), endDate: day(2) }, 'startDate'], // past
      [{ startDate: day(5), endDate: day(3) }, 'endDate'], // end before start
      [{ startDate: day(1), endDate: day(MAX_RENTAL_DAYS + 1) }, 'endDate'], // > MAX_RENTAL_DAYS
      [{ startDate: '2026-02-30', endDate: day(3) }, 'startDate'], // impossible date
      [{ startDate: day(400), endDate: day(401) }, 'startDate'], // > 1 year ahead
    ];
    for (const [dates, field] of cases) {
      const res = await request(renter.token, { itemId: item._id, ...dates });
      expect(res.status, JSON.stringify(dates)).toBe(400);
      expect(res.body.details).toHaveProperty(field);
    }
  });

  it("owners can't book their own item, and paused items can't be booked", async () => {
    const { owner, renter, item } = await setup();
    const own = await request(owner.token, { itemId: item._id, startDate: day(1), endDate: day(2) });
    expect(own.status).toBe(400);

    await api().patch(`/api/items/${item._id}`).set(authHeader(owner.token)).send({ isActive: false });
    const paused = await request(renter.token, { itemId: item._id, startDate: day(1), endDate: day(2) });
    expect(paused.status).toBe(404);
  });

  it('requires login', async () => {
    const { item } = await setup();
    const res = await api().post('/api/bookings').send({ itemId: item._id, startDate: day(1), endDate: day(2) });
    expect(res.status).toBe(401);
  });

  it('rejects dates that overlap an accepted booking, including a shared edge day', async () => {
    const { owner, renter, item } = await setup();
    const first = await request(renter.token, { itemId: item._id, startDate: day(5), endDate: day(7) });
    await setStatus(owner.token, first.body.data.booking._id, 'accepted');

    const other = await createUser();
    const edge = await request(other.token, { itemId: item._id, startDate: day(7), endDate: day(9) });
    expect(edge.status).toBe(409);

    const after = await request(other.token, { itemId: item._id, startDate: day(8), endDate: day(9) });
    expect(after.status).toBe(201); // back-to-back is fine
  });

  it('allows several pending requests from different renters, but not duplicates from the same renter', async () => {
    const { renter, item } = await setup();
    const other = await createUser();
    expect((await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(4) })).status).toBe(201);
    expect((await request(other.token, { itemId: item._id, startDate: day(3), endDate: day(5) })).status).toBe(201);
    expect((await request(renter.token, { itemId: item._id, startDate: day(4), endDate: day(6) })).status).toBe(409);
  });
});

describe('Accepting, rejecting, cancelling, completing', () => {
  it('only the owner can accept; contact details appear once accepted', async () => {
    const { owner, renter, item } = await setup();
    const { body } = await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });
    const id = body.data.booking._id;
    expect(body.data.booking.owner.email).toBeUndefined(); // hidden while pending

    expect((await setStatus(renter.token, id, 'accepted')).status).toBe(403);

    const accepted = await setStatus(owner.token, id, 'accepted');
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.booking.status).toBe('accepted');
    expect(accepted.body.data.booking.renter.email).toBe(renter.user.email);
    expect(accepted.body.data.booking.statusHistory.map((h) => h.status)).toEqual(['pending', 'accepted']);
  });

  it('accepting auto-rejects other pending requests for overlapping dates only', async () => {
    const { owner, renter, item } = await setup();
    const b = await createUser();
    const c = await createUser();
    const winner = await request(renter.token, { itemId: item._id, startDate: day(5), endDate: day(7) });
    const overlapping = await request(b.token, { itemId: item._id, startDate: day(6), endDate: day(8) });
    const separate = await request(c.token, { itemId: item._id, startDate: day(10), endDate: day(11) });

    await setStatus(owner.token, winner.body.data.booking._id, 'accepted');

    const statusOf = async (res) => (await Booking.findById(res.body.data.booking._id)).status;
    expect(await statusOf(overlapping)).toBe('rejected');
    expect(await statusOf(separate)).toBe('pending');
  });

  it('two simultaneous accepts of overlapping requests: exactly one wins', async () => {
    const { owner, renter, item } = await setup();
    const other = await createUser();
    const a = await request(renter.token, { itemId: item._id, startDate: day(5), endDate: day(7) });
    const b = await request(other.token, { itemId: item._id, startDate: day(6), endDate: day(8) });

    // Fire both at the same moment. Without the transaction + item write,
    // both could pass the overlap check and double-book the tent.
    const results = await Promise.all([
      setStatus(owner.token, a.body.data.booking._id, 'accepted'),
      setStatus(owner.token, b.body.data.booking._id, 'accepted'),
    ]);

    const accepted = await Booking.countDocuments({ item: item._id, status: 'accepted' });
    expect(accepted).toBe(1);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('enforces valid transitions and who may make them', async () => {
    const { owner, renter, item } = await setup();
    const { body } = await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });
    const id = body.data.booking._id;

    expect((await setStatus(owner.token, id, 'cancelled')).status).toBe(403); // owner rejects, not cancels
    expect((await setStatus(owner.token, id, 'completed')).status).toBe(409); // pending -> completed invalid
    expect((await setStatus(owner.token, id, 'rejected')).status).toBe(200);
    expect((await setStatus(owner.token, id, 'accepted')).status).toBe(409); // rejected is final
  });

  it('renter can cancel before the start date; owner marks returned only after it starts', async () => {
    const { owner, renter, item } = await setup();
    const future = await request(renter.token, { itemId: item._id, startDate: day(5), endDate: day(6) });
    const futureId = future.body.data.booking._id;
    await setStatus(owner.token, futureId, 'accepted');
    expect((await setStatus(owner.token, futureId, 'completed')).status).toBe(400); // not started yet
    expect((await setStatus(renter.token, futureId, 'cancelled')).status).toBe(200);

    const today = await request(renter.token, { itemId: item._id, startDate: day(0), endDate: day(1) });
    const todayId = today.body.data.booking._id;
    await setStatus(owner.token, todayId, 'accepted');
    expect((await setStatus(renter.token, todayId, 'cancelled')).status).toBe(400); // already started
    expect((await setStatus(owner.token, todayId, 'completed')).status).toBe(200);
  });

  it("strangers can't see or change someone else's booking", async () => {
    const { renter, item } = await setup();
    const stranger = await createUser();
    const { body } = await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });
    const id = body.data.booking._id;

    expect((await api().get(`/api/bookings/${id}`).set(authHeader(stranger.token))).status).toBe(404);
    expect((await setStatus(stranger.token, id, 'cancelled')).status).toBe(404);
  });

  // The 404 test above would also pass if *everyone* got a 404, so check the two parties too.
  it('the renter and the owner can both open the booking', async () => {
    const { owner, renter, item } = await setup();
    const { body } = await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });
    const id = body.data.booking._id;

    for (const user of [renter, owner]) {
      const res = await api().get(`/api/bookings/${id}`).set(authHeader(user.token));
      expect(res.status).toBe(200);
      expect(res.body.data.booking._id).toBe(id);
    }
  });
});

describe('Listing bookings and availability', () => {
  it('lists bookings by role and status', async () => {
    const { owner, renter, item } = await setup();
    await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });

    const mine = await api().get('/api/bookings?role=renter').set(authHeader(renter.token));
    expect(mine.body.data.bookings).toHaveLength(1);
    expect(mine.body.data.bookings[0].item.title).toBe('Camping tent');

    const incoming = await api().get('/api/bookings?role=owner&status=pending').set(authHeader(owner.token));
    expect(incoming.body.data.bookings).toHaveLength(1);

    const ownerAsRenter = await api().get('/api/bookings?role=renter').set(authHeader(owner.token));
    expect(ownerAsRenter.body.data.bookings).toHaveLength(0);
  });

  it('availability shows accepted date ranges only, without renter details', async () => {
    const { owner, renter, item } = await setup();
    const a = await request(renter.token, { itemId: item._id, startDate: day(5), endDate: day(7) });
    await request(renter.token, { itemId: item._id, startDate: day(10), endDate: day(11) }); // stays pending
    await setStatus(owner.token, a.body.data.booking._id, 'accepted');

    const res = await api().get(`/api/items/${item._id}/availability`);
    expect(res.status).toBe(200);
    expect(res.body.data.booked).toEqual([{ startDate: day(5), endDate: day(7) }]);
  });

  it('an item with active bookings cannot be deleted', async () => {
    const { owner, renter, item } = await setup();
    const { body } = await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });

    const blocked = await api().delete(`/api/items/${item._id}`).set(authHeader(owner.token));
    expect(blocked.status).toBe(409);

    await setStatus(owner.token, body.data.booking._id, 'rejected');
    const ok = await api().delete(`/api/items/${item._id}`).set(authHeader(owner.token));
    expect(ok.status).toBe(200);

    // History survives deletion thanks to the title snapshot.
    const history = await api().get('/api/bookings?role=renter').set(authHeader(renter.token));
    expect(history.body.data.bookings[0]).toMatchObject({ item: null, itemTitle: 'Camping tent' });
  });
});
