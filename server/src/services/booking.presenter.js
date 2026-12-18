import { toDateOnlyString } from '../utils/dates.js';

// How bookings are shaped for API responses. Shared by the bookings and
// dashboard endpoints so the privacy rule below lives in exactly one place.

// Contact details are only shared once the owner has accepted: before that,
// neither side can see the other's email or phone.
const CONTACT_VISIBLE = ['accepted', 'completed'];
const PARTY_FIELDS = 'name avatarUrl city email phone';

export const withBookingDetails = (query) =>
  query
    .populate('item', 'title images city pricePerDay weeklyPrice monthlyPrice securityDeposit category isActive')
    .populate('renter', PARTY_FIELDS)
    .populate('owner', PARTY_FIELDS);

export function serializeBooking(booking) {
  const json = booking.toJSON ? booking.toJSON() : booking;
  json.startDate = toDateOnlyString(new Date(json.startDate));
  json.endDate = toDateOnlyString(new Date(json.endDate));
  json.dailyPrice = json.pricePerDay;
  json.securityDeposit = json.securityDeposit ?? 0;
  json.rentalAmount = json.totalPrice;
  json.totalPayableAtPickup = json.totalPrice + json.securityDeposit;
  if (!CONTACT_VISIBLE.includes(json.status)) {
    for (const party of [json.renter, json.owner]) {
      if (party && typeof party === 'object') {
        delete party.email;
        delete party.phone;
      }
    }
  }
  return json;
}
