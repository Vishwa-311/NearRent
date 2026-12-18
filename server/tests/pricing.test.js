import { describe, expect, it } from 'vitest';
import { Booking } from '../src/models/Booking.js';
import { Item } from '../src/models/Item.js';
import { addDays, toDateOnlyString, todayDateOnly } from '../src/utils/dates.js';
import { calculateRentalPricing } from '../src/utils/pricing.js';
import { api, authHeader, createUser } from './helpers.js';

const day = (n) => toDateOnlyString(addDays(todayDateOnly(), n));

describe('calculateRentalPricing (unit)', () => {
  const tieredRates = {
    dailyPrice: 200,
    weeklyPrice: 1000,
    monthlyPrice: 3000,
    securityDeposit: 1500,
  };

  it.each([
    [1, { rentalAmount: 200, months: 0, weeks: 0, days: 1 }],
    [3, { rentalAmount: 600, months: 0, weeks: 0, days: 3 }],
    [5, { rentalAmount: 1000, months: 0, weeks: 0, days: 5 }],
    [6, { rentalAmount: 1000, months: 0, weeks: 1, days: 0 }],
    [7, { rentalAmount: 1000, months: 0, weeks: 1, days: 0 }],
    [10, { rentalAmount: 1600, months: 0, weeks: 1, days: 3 }],
    [13, { rentalAmount: 2000, months: 0, weeks: 2, days: 0 }],
    [21, { rentalAmount: 3000, months: 0, weeks: 3, days: 0 }],
    [22, { rentalAmount: 3000, months: 1, weeks: 0, days: 0 }],
    [30, { rentalAmount: 3000, months: 1, weeks: 0, days: 0 }],
    [37, { rentalAmount: 4000, months: 1, weeks: 1, days: 0 }],
    [45, { rentalAmount: 5200, months: 1, weeks: 2, days: 1 }],
    [60, { rentalAmount: 6000, months: 2, weeks: 0, days: 0 }],
  ])('chooses cheapest valid combination for %i day(s)', (numDays, expected) => {
    const start = '2026-12-01';
    const end = toDateOnlyString(addDays(new Date(`${start}T00:00:00.000Z`), numDays - 1));
    const res = calculateRentalPricing(tieredRates, start, end);

    expect(res.days).toBe(numDays);
    expect(res.rentalAmount).toBe(expected.rentalAmount);
    expect(res.securityDeposit).toBe(1500);
    expect(res.totalPayableAtPickup).toBe(expected.rentalAmount + 1500);
    expect(res.breakdown).toMatchObject({
      months: expected.months,
      weeks: expected.weeks,
      days: expected.days,
    });
  });

  it('does not apply unconfigured weekly or monthly discounts', () => {
    const dailyOnly = { dailyPrice: 200 };
    const res = calculateRentalPricing(dailyOnly, '2026-12-01', '2026-12-30');
    expect(res.days).toBe(30);
    expect(res.rentalAmount).toBe(6000);
    expect(res.securityDeposit).toBe(0);
    expect(res.breakdown).toMatchObject({ months: 0, weeks: 0, days: 30 });
  });

  it('never picks a weekly rate more expensive than daily rates', () => {
    const res = calculateRentalPricing({ dailyPrice: 100, weeklyPrice: 900 }, '2026-12-01', '2026-12-07');
    expect(res.days).toBe(7);
    expect(res.rentalAmount).toBe(700);
    expect(res.breakdown).toMatchObject({ months: 0, weeks: 0, days: 7 });
  });

  it('rejects negative rates and invalid date ranges', () => {
    expect(() => calculateRentalPricing({ dailyPrice: -10 }, '2026-12-01', '2026-12-02')).toThrow();
    expect(() => calculateRentalPricing({ dailyPrice: 100, weeklyPrice: -1 }, '2026-12-01', '2026-12-02')).toThrow();
    expect(() => calculateRentalPricing({ dailyPrice: 100, securityDeposit: -5 }, '2026-12-01', '2026-12-02')).toThrow();
    expect(() => calculateRentalPricing({ dailyPrice: 100 }, '2026-12-05', '2026-12-01')).toThrow();
    expect(() => calculateRentalPricing({ dailyPrice: 100 }, '2026-02-30', '2026-03-01')).toThrow();
  });
});

describe('Flexible pricing API (Items, Bookings, Dashboard)', () => {
  const baseItem = {
    title: 'Honda Generator 2kVA',
    description: 'Silent backup generator suitable for home or small events.',
    category: 'tools',
    city: 'Ambarnath',
  };

  it('supports dailyPrice/pricePerDay, weeklyPrice, monthlyPrice, and securityDeposit on create & edit', async () => {
    const { token } = await createUser();

    const created = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send({
        ...baseItem,
        dailyPrice: 200,
        weeklyPrice: 1000,
        monthlyPrice: 3000,
        securityDeposit: 1500,
      });

    expect(created.status).toBe(201);
    expect(created.body.data.item).toMatchObject({
      pricePerDay: 200,
      dailyPrice: 200,
      weeklyPrice: 1000,
      monthlyPrice: 3000,
      securityDeposit: 1500,
    });

    const id = created.body.data.item._id;

    // Clear weeklyPrice while updating deposit
    const updated = await api()
      .patch(`/api/items/${id}`)
      .set(authHeader(token))
      .send({ weeklyPrice: null, securityDeposit: 2000 });

    expect(updated.status).toBe(200);
    expect(updated.body.data.item.weeklyPrice).toBeUndefined();
    expect(updated.body.data.item.monthlyPrice).toBe(3000);
    expect(updated.body.data.item.securityDeposit).toBe(2000);

    const dbDoc = await Item.findById(id).lean();
    expect(dbDoc.weeklyPrice).toBeUndefined();
  });

  it('rejects negative and zero tier rates on item creation/update', async () => {
    const { token } = await createUser();

    const negDeposit = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send({ ...baseItem, pricePerDay: 200, securityDeposit: -100 });
    expect(negDeposit.status).toBe(400);

    const zeroWeekly = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send({ ...baseItem, pricePerDay: 200, weeklyPrice: 0 });
    expect(zeroWeekly.status).toBe(400);

    const negMonthly = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send({ ...baseItem, pricePerDay: 200, monthlyPrice: -500 });
    expect(negMonthly.status).toBe(400);
  });

  it('computes tiered rental total + separate deposit on booking and ignores client-supplied totals', async () => {
    const owner = await createUser();
    const renter = await createUser();

    const itemRes = await api()
      .post('/api/items')
      .set(authHeader(owner.token))
      .send({
        ...baseItem,
        pricePerDay: 200,
        weeklyPrice: 1000,
        monthlyPrice: 3000,
        securityDeposit: 1500,
      });
    const itemId = itemRes.body.data.item._id;

    // 6 days -> cheapest is 1 week (1000) instead of 6*200 (1200)
    const booking6 = await api()
      .post('/api/bookings')
      .set(authHeader(renter.token))
      .send({
        itemId,
        startDate: day(1),
        endDate: day(6),
        totalPrice: 1,
        securityDeposit: 0,
      });

    expect(booking6.status).toBe(201);
    expect(booking6.body.data.booking).toMatchObject({
      days: 6,
      pricePerDay: 200,
      dailyPrice: 200,
      weeklyPrice: 1000,
      monthlyPrice: 3000,
      totalPrice: 1000,
      rentalAmount: 1000,
      securityDeposit: 1500,
      totalPayableAtPickup: 2500,
      pricingBreakdown: { months: 0, weeks: 1, days: 0, monthlyTotal: 0, weeklyTotal: 1000, dailyTotal: 0 },
    });

    // 37 days -> 1 month (3000) + 1 week (1000) = 4000
    const booking37 = await api()
      .post('/api/bookings')
      .set(authHeader(renter.token))
      .send({
        itemId,
        startDate: day(20),
        endDate: day(56),
      });

    expect(booking37.status).toBe(201);
    expect(booking37.body.data.booking).toMatchObject({
      days: 37,
      totalPrice: 4000,
      securityDeposit: 1500,
      totalPayableAtPickup: 5500,
      pricingBreakdown: { months: 1, weeks: 1, days: 0, monthlyTotal: 3000, weeklyTotal: 1000, dailyTotal: 0 },
    });

    // Changing item rates later does not mutate existing booking snapshots
    await api()
      .patch(`/api/items/${itemId}`)
      .set(authHeader(owner.token))
      .send({ pricePerDay: 500, weeklyPrice: 2500, securityDeposit: 5000 });

    const saved = await Booking.findById(booking6.body.data.booking._id).lean();
    expect(saved.totalPrice).toBe(1000);
    expect(saved.securityDeposit).toBe(1500);
  });

  it('never counts refundable securityDeposit as owner rental income or renter spend on dashboard', async () => {
    const owner = await createUser();
    const renter = await createUser();

    const itemRes = await api()
      .post('/api/items')
      .set(authHeader(owner.token))
      .send({
        ...baseItem,
        pricePerDay: 200,
        weeklyPrice: 1000,
        securityDeposit: 1500,
      });
    const itemId = itemRes.body.data.item._id;

    // 7-day rental starting today -> 1000 rental + 1500 refundable deposit
    const bookingRes = await api()
      .post('/api/bookings')
      .set(authHeader(renter.token))
      .send({ itemId, startDate: day(0), endDate: day(6) });
    const bookingId = bookingRes.body.data.booking._id;

    await api().patch(`/api/bookings/${bookingId}/status`).set(authHeader(owner.token)).send({ status: 'accepted' });
    await api().patch(`/api/bookings/${bookingId}/status`).set(authHeader(owner.token)).send({ status: 'completed' });

    const ownerDash = await api().get('/api/dashboard').set(authHeader(owner.token));
    expect(ownerDash.body.data.stats.owner.earned).toBe(1000); // deposit excluded!

    const renterDash = await api().get('/api/dashboard').set(authHeader(renter.token));
    expect(renterDash.body.data.stats.renter.spent).toBe(1000); // deposit excluded!
  });
});
