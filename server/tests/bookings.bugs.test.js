import { describe, expect, it } from 'vitest';
import { Item } from '../src/models/Item.js';
import { Booking } from '../src/models/Booking.js';
import {
  todayDateOnly,
  parseDateOnly,
  addDays,
  daysInclusive,
  toDateOnlyString,
} from '../src/utils/dates.js';
import { api, authHeader, createUser } from './helpers.js';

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

describe('Bug hunt: booking feature', () => {
  // ---- 1. Race condition: duplicate pending booking from same renter (concurrent) ----
  // Was a check-then-act bug (both requests got through); fixed with a transaction.
  it('race: two concurrent requests from same renter for overlapping dates', async () => {
    const { renter, item } = await setup();

    const body = { itemId: item._id, startDate: day(5), endDate: day(7) };
    const [res1, res2] = await Promise.all([request(renter.token, body), request(renter.token, body)]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const count = await Booking.countDocuments({
      item: item._id,
      renter: renter.user._id,
      status: 'pending',
    });
    expect(count).toBe(1);
  });

  // ---- 2. Time zone: todayDateOnly returns a Date at 00:00 UTC for current IST date ----
  it('todayDateOnly returns a valid Date at 00:00 UTC', () => {
    const today = todayDateOnly();
    expect(today).toBeInstanceOf(Date);
    expect(Number.isNaN(today.getTime())).toBe(false);
    expect(today.toISOString()).toMatch(/T00:00:00\.000Z$/);
    const str = toDateOnlyString(today);
    expect(parseDateOnly(str)).toEqual(today);
  });

  // ---- 3. daysInclusive: off-by-one edges ----
  it('daysInclusive returns 1 for same start and end date', () => {
    const d = parseDateOnly('2026-06-15');
    expect(daysInclusive(d, d)).toBe(1);
  });

  it('daysInclusive returns 3 for 14-16 Dec (both inclusive)', () => {
    expect(daysInclusive(parseDateOnly('2026-12-14'), parseDateOnly('2026-12-16'))).toBe(3);
  });

  // ---- 4. Authorization: owner cannot reject an accepted booking ----
  it('owner cannot change accepted -> rejected (returns 409)', async () => {
    const { owner, renter, item } = await setup();
    const { body } = await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });
    const id = body.data.booking._id;

    await setStatus(owner.token, id, 'accepted');

    const res = await setStatus(owner.token, id, 'rejected');
    expect(res.status).toBe(409);
  });

  // ---- 5. Race condition: two simultaneous accepts of non-overlapping bookings both succeed ----
  it('two simultaneous accepts of NON-overlapping requests: both succeed', async () => {
    const { owner, renter, item } = await setup();
    const other = await createUser();

    const a = await request(renter.token, { itemId: item._id, startDate: day(5), endDate: day(7) });
    const b = await request(other.token, { itemId: item._id, startDate: day(10), endDate: day(11) });

    const results = await Promise.all([
      setStatus(owner.token, a.body.data.booking._id, 'accepted'),
      setStatus(owner.token, b.body.data.booking._id, 'accepted'),
    ]);

    const accepted = await Booking.countDocuments({ item: item._id, status: 'accepted' });
    expect(accepted).toBe(2);
    expect(results.map((r) => r.status).sort()).toEqual([200, 200]);
  });

  // ---- 6. bookingVersion is incremented when a booking is accepted ----
  it("accepting a booking increments the item's bookingVersion", async () => {
    const { owner, renter, item } = await setup();
    const { body } = await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });

    const itemBefore = await Item.findById(item._id);
    expect(itemBefore.bookingVersion).toBe(1); // the request itself also increments it

    await setStatus(owner.token, body.data.booking._id, 'accepted');

    const itemAfter = await Item.findById(item._id);
    expect(itemAfter.bookingVersion).toBe(itemBefore.bookingVersion + 1);
  });

  // ---- 7. Auto-rejected bookings have statusHistory with note ----
  it('auto-rejected bookings have statusHistory with note', async () => {
    const { owner, renter, item } = await setup();
    const b = await createUser();
    const c = await createUser();

    const winner = await request(renter.token, { itemId: item._id, startDate: day(5), endDate: day(7) });
    const overlapping = await request(b.token, { itemId: item._id, startDate: day(6), endDate: day(8) });
    const separate = await request(c.token, { itemId: item._id, startDate: day(10), endDate: day(11) });

    await setStatus(owner.token, winner.body.data.booking._id, 'accepted');

    const overlappingBooking = await Booking.findById(overlapping.body.data.booking._id);
    expect(overlappingBooking.status).toBe('rejected');
    expect(overlappingBooking.statusHistory).toContainEqual(
      expect.objectContaining({ status: 'rejected', note: expect.stringContaining('booked by another') })
    );

    const separateBooking = await Booking.findById(separate.body.data.booking._id);
    expect(separateBooking.status).toBe('pending');
  });

  // ---- 8. Contact details hidden/shown correctly ----
  it('contact details hidden for pending booking', async () => {
    const { renter, item } = await setup();
    const { body } = await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });

    expect(body.data.booking.renter.email).toBeUndefined();
    expect(body.data.booking.renter.phone).toBeUndefined();
    expect(body.data.booking.owner.email).toBeUndefined();
    expect(body.data.booking.owner.phone).toBeUndefined();
  });

  it('contact details visible for accepted booking', async () => {
    const { owner, renter, item } = await setup();
    const { body } = await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });
    const id = body.data.booking._id;

    const accepted = await setStatus(owner.token, id, 'accepted');
    expect(accepted.body.data.booking.renter.email).toBe(renter.user.email);
    expect(accepted.body.data.booking.owner.email).toBe(owner.user.email);
  });

  // ---- 9. parseDateOnly edge cases ----
  it('parseDateOnly rejects impossible dates like Feb 30', () => {
    expect(parseDateOnly('2026-02-30')).toBeNull();
  });

  it('parseDateOnly accepts leap day on leap year', () => {
    expect(parseDateOnly('2024-02-29')).not.toBeNull();
  });

  it('parseDateOnly rejects leap day on non-leap year', () => {
    expect(parseDateOnly('2025-02-29')).toBeNull();
  });

  // ---- 10. addDays crosses month and year boundaries ----
  it('addDays crosses month boundary correctly', () => {
    const jan31 = parseDateOnly('2026-01-31');
    expect(toDateOnlyString(addDays(jan31, 1))).toBe('2026-02-01');
  });

  it('addDays crosses year boundary correctly', () => {
    const dec31 = parseDateOnly('2026-12-31');
    expect(toDateOnlyString(addDays(dec31, 1))).toBe('2027-01-01');
  });

  // ---- 11. Price snapshot: item price changes don't affect existing bookings ----
  it('pricePerDay snapshot is not affected by later item price changes', async () => {
    const { owner, renter, item } = await setup({ pricePerDay: 500 });
    const { body } = await request(renter.token, { itemId: item._id, startDate: day(2), endDate: day(3) });
    expect(body.data.booking.pricePerDay).toBe(500);
    expect(body.data.booking.totalPrice).toBe(1000);

    await api().patch(`/api/items/${item._id}`).set(authHeader(owner.token)).send({ pricePerDay: 1000 });

    const booking = await Booking.findById(body.data.booking._id);
    expect(booking.pricePerDay).toBe(500);
    expect(booking.totalPrice).toBe(1000);
  });
});
