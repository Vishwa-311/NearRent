import { describe, expect, it } from 'vitest';
import { Item } from '../src/models/Item.js';
import { Review } from '../src/models/Review.js';
import { addDays, toDateOnlyString, todayDateOnly } from '../src/utils/dates.js';
import { api, authHeader, createUser } from './helpers.js';

const day = (n) => toDateOnlyString(addDays(todayDateOnly(), n));

async function createItem(token) {
  const res = await api()
    .post('/api/items')
    .set(authHeader(token))
    .send({ title: 'Camping tent', description: 'Four-person dome tent with rainfly.', category: 'outdoor', pricePerDay: 300, city: 'Pune' });
  return res.body.data.item;
}

const setStatus = (token, id, status) =>
  api().patch(`/api/bookings/${id}/status`).set(authHeader(token)).send({ status });

// A booking that has been rented and returned (starts today so it can be completed).
async function completedBooking(owner, renter, itemId) {
  const res = await api()
    .post('/api/bookings')
    .set(authHeader(renter.token))
    .send({ itemId, startDate: day(0), endDate: day(0) });
  const id = res.body.data.booking._id;
  await setStatus(owner.token, id, 'accepted');
  await setStatus(owner.token, id, 'completed');
  return id;
}

const review = (token, body) => api().post('/api/reviews').set(authHeader(token)).send(body);

describe('Reviews', () => {
  it('the renter can review a completed rental; the item rating updates', async () => {
    const owner = await createUser();
    const renter = await createUser({ name: 'Ravi Renter' });
    const item = await createItem(owner.token);
    const bookingId = await completedBooking(owner, renter, item._id);

    const res = await review(renter.token, { bookingId, rating: 4, comment: '  Kept us dry all night.  ' });
    expect(res.status).toBe(201);
    expect(res.body.data.review).toMatchObject({ rating: 4, comment: 'Kept us dry all night.' });
    expect(res.body.data.review.reviewer.name).toBe('Ravi Renter');
    expect(res.body.data.review.reviewer.email).toBeUndefined();

    const updated = await Item.findById(item._id);
    expect(updated.ratingAverage).toBe(4);
    expect(updated.ratingCount).toBe(1);

    // The booking now says it's been reviewed, so the UI can hide the button.
    const list = await api().get('/api/bookings?role=renter').set(authHeader(renter.token));
    expect(list.body.data.bookings[0].reviewed).toBe(true);
  });

  it('averages several reviews correctly', async () => {
    const owner = await createUser();
    const item = await createItem(owner.token);
    for (const rating of [5, 4, 2]) {
      const renter = await createUser();
      await completedBooking(owner, renter, item._id);
      const [booking] = (await api().get('/api/bookings?role=renter').set(authHeader(renter.token))).body.data.bookings;
      expect((await review(renter.token, { bookingId: booking._id, rating })).status).toBe(201);
    }
    const updated = await Item.findById(item._id);
    expect(updated.ratingCount).toBe(3);
    expect(updated.ratingAverage).toBeCloseTo(11 / 3, 10);
  });

  it('only one review per rental, even when submitted twice at once', async () => {
    const owner = await createUser();
    const renter = await createUser();
    const item = await createItem(owner.token);
    const bookingId = await completedBooking(owner, renter, item._id);

    const results = await Promise.all([
      review(renter.token, { bookingId, rating: 5 }),
      review(renter.token, { bookingId, rating: 5 }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await Review.countDocuments({ booking: bookingId })).toBe(1);
    expect((await Item.findById(item._id)).ratingCount).toBe(1); // the rating wasn't counted twice
  });

  it('only completed rentals can be reviewed, and only by the renter', async () => {
    const owner = await createUser();
    const renter = await createUser();
    const stranger = await createUser();
    const item = await createItem(owner.token);

    const pending = await api()
      .post('/api/bookings')
      .set(authHeader(renter.token))
      .send({ itemId: item._id, startDate: day(3), endDate: day(4) });
    expect((await review(renter.token, { bookingId: pending.body.data.booking._id, rating: 5 })).status).toBe(400);

    const bookingId = await completedBooking(owner, renter, item._id);
    expect((await review(owner.token, { bookingId, rating: 5 })).status).toBe(403); // owners can't rate their own item
    expect((await review(stranger.token, { bookingId, rating: 5 })).status).toBe(404); // existence not revealed
    expect((await Item.findById(item._id)).ratingCount).toBe(0);
  });

  it('validates the rating and comment', async () => {
    const owner = await createUser();
    const renter = await createUser();
    const item = await createItem(owner.token);
    const bookingId = await completedBooking(owner, renter, item._id);

    for (const bad of [{ rating: 0 }, { rating: 6 }, { rating: 4.5 }, { rating: '5' }, { rating: 5, comment: 'x'.repeat(1001) }]) {
      const res = await review(renter.token, { bookingId, ...bad });
      expect(res.status, JSON.stringify(bad).slice(0, 40)).toBe(400);
    }
    expect((await review(renter.token, { bookingId: 'not-an-id', rating: 5 })).status).toBe(400);
    expect((await api().post('/api/reviews').send({ bookingId, rating: 5 })).status).toBe(401);
  });

  it('lists an item’s reviews publicly, newest first, with a summary', async () => {
    const owner = await createUser();
    const item = await createItem(owner.token);
    for (const [name, rating] of [['First Renter', 3], ['Second Renter', 5]]) {
      const renter = await createUser({ name });
      const bookingId = await completedBooking(owner, renter, item._id);
      await review(renter.token, { bookingId, rating, comment: `From ${name}` });
    }

    const res = await api().get(`/api/items/${item._id}/reviews`);
    expect(res.status).toBe(200);
    expect(res.body.data.summary).toEqual({ average: 4, count: 2 });
    expect(res.body.data.reviews.map((r) => r.reviewer.name)).toEqual(['Second Renter', 'First Renter']);
    expect(res.body.data.reviews[0].reviewer.email).toBeUndefined();
    expect(res.body.data.pagination).toMatchObject({ total: 2, pages: 1 });

    expect((await api().get('/api/items/000000000000000000000000/reviews')).status).toBe(404);

    // No reviews yet: still "page 1 of 1", the same as the items list (this used to say 0 pages).
    const fresh = await createItem(owner.token);
    const empty = await api().get(`/api/items/${fresh._id}/reviews`);
    expect(empty.body.data.pagination).toMatchObject({ total: 0, pages: 1 });
  });

  it("deleting a listing removes its reviews, but the renter's booking history stays", async () => {
    const owner = await createUser();
    const renter = await createUser();
    const item = await createItem(owner.token);
    const bookingId = await completedBooking(owner, renter, item._id);
    await review(renter.token, { bookingId, rating: 5 });

    expect((await api().delete(`/api/items/${item._id}`).set(authHeader(owner.token))).status).toBe(200);
    expect(await Review.countDocuments({ item: item._id })).toBe(0);
    const history = await api().get('/api/bookings?role=renter').set(authHeader(renter.token));
    expect(history.body.data.bookings[0]).toMatchObject({ itemTitle: 'Camping tent', reviewed: true });
  });
});
