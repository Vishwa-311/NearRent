import { Booking } from '../models/Booking.js';
import { Item } from '../models/Item.js';
import { todayDateOnly } from '../utils/dates.js';
import { serializeBooking, withBookingDetails } from '../services/booking.presenter.js';

const LIST_LIMIT = 5;

// $sum helpers for aggregation: count / add up only bookings matching a condition.
const countIf = (cond) => ({ $sum: { $cond: [cond, 1, 0] } });
const sumIf = (cond, field) => ({ $sum: { $cond: [cond, field, 0] } });
const isStatus = (status) => ({ $eq: ['$status', status] });

// Per-item booking stats for the owner's listings, computed in MongoDB.
function ownerStatsByItem(ownerId, today) {
  const upcoming = { $and: [isStatus('accepted'), { $gte: ['$endDate', today] }] };
  return Booking.aggregate([
    { $match: { owner: ownerId } },
    {
      $group: {
        _id: '$item',
        pending: countIf(isStatus('pending')),
        upcoming: countIf(upcoming),
        completed: countIf(isStatus('completed')),
        earned: sumIf(isStatus('completed'), '$totalPrice'),
        expected: sumIf(isStatus('accepted'), '$totalPrice'),
      },
    },
  ]);
}

// Totals for the user's own rentals.
async function renterStats(renterId, today) {
  const [row] = await Booking.aggregate([
    { $match: { renter: renterId } },
    {
      $group: {
        _id: null,
        pending: countIf(isStatus('pending')),
        upcoming: countIf({ $and: [isStatus('accepted'), { $gte: ['$endDate', today] }] }),
        completed: countIf(isStatus('completed')),
        spent: sumIf(isStatus('completed'), '$totalPrice'),
      },
    },
  ]);
  return row ?? { pending: 0, upcoming: 0, completed: 0, spent: 0 };
}

const findBookings = (filter, sort) =>
  withBookingDetails(Booking.find(filter).sort(sort).limit(LIST_LIMIT)).then((list) => list.map(serializeBooking));

// GET /api/dashboard  (protected)
// Everything the dashboard shows, in one request. Every query is scoped to the
// logged-in user as owner or renter, so it can never include other people's data.
export async function getDashboard(req, res) {
  const userId = req.user._id;
  const today = todayDateOnly();

  const [items, itemStats, renter, needsResponse, outOnRent, upcomingRentals] = await Promise.all([
    Item.find({ owner: userId })
      .sort({ createdAt: -1 })
      .select('title images category pricePerDay weeklyPrice monthlyPrice securityDeposit isActive city location')
      .lean(),
    ownerStatsByItem(userId, today),
    renterStats(userId, today),
    // Requests waiting for my answer, soonest first
    findBookings({ owner: userId, status: 'pending' }, { startDate: 1 }),
    // My items that are with a renter now (or overdue): the owner marks them returned
    findBookings({ owner: userId, status: 'accepted', startDate: { $lte: today } }, { endDate: 1 }),
    // Things I'm renting that are still ahead or in progress
    findBookings({ renter: userId, status: 'accepted', endDate: { $gte: today } }, { startDate: 1 }),
  ]);

  const statsByItem = new Map(itemStats.map((s) => [String(s._id), s]));
  const empty = { pending: 0, upcoming: 0, completed: 0, earned: 0, expected: 0 };
  const listings = items.map((item) => {
    const { _id, ...stats } = statsByItem.get(String(item._id)) ?? { _id: null, ...empty };
    return { ...item, stats };
  });

  // Totals include bookings for listings that were later deleted.
  const owner = itemStats.reduce(
    (acc, s) => ({
      pendingRequests: acc.pendingRequests + s.pending,
      upcomingBookings: acc.upcomingBookings + s.upcoming,
      earned: acc.earned + s.earned,
      expected: acc.expected + s.expected,
    }),
    { pendingRequests: 0, upcomingBookings: 0, earned: 0, expected: 0 }
  );
  owner.listings = items.length;
  owner.activeListings = items.filter((i) => i.isActive).length;

  res.json({
    success: true,
    data: {
      stats: {
        owner,
        renter: {
          pendingRequests: renter.pending,
          upcomingRentals: renter.upcoming,
          completedRentals: renter.completed,
          spent: renter.spent,
        },
      },
      listings,
      needsResponse,
      outOnRent,
      upcomingRentals,
    },
  });
}
