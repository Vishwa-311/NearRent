# Code0 Activity 2: End-to-End Feature Trace (Rental Booking Flow)

# Overview
Using Code0's Code Graph and Feature Mapping capabilities, I traced the primary user-facing workflow—**creating a rental booking**—from the React UI through the Express API, MongoDB transaction, and back to the UI state, without modifying any source code.

# How Code0 Helped
1. Traced the React Entry & Input Layer: Connected the `/items/:id` route in `client/src/App.jsx` to `ItemDetailsPage.jsx` (which loads listing details via `GET /api/items/:id` and conditionally renders `OwnerActions` vs. `BookingPanel`), down to `BookingPanel.jsx` handling URL query date ranges (`?start=&end=`), `AvailabilityCalendar` (`GET /api/items/:id/availability`), and client-side previews via `calculateRentalPricing()`.
2. Mapped the API Request Chain: Followed `handleSubmit()` -> `createBooking()` in `client/src/api/bookings.js` -> shared Axios instance in `client/src/api/axios.js` -> Vite proxy -> `POST /api/bookings`.
3. Walked the Express Middleware & Controller Pipeline: Traced `server/src/app.js` -> `routes/index.js` -> `booking.routes.js` (`router.use(protect)` -> `validate({ body: createBookingSchema })` -> `createBooking` controller in `booking.controller.js`).
4. Unpacked the Atomic MongoDB Transaction: Analyzed `createBookingRequest()` in `server/src/services/booking.service.js` to explain:
  1. Optimistic concurrency protection via `Item.findOneAndUpdate(..., { $inc: { bookingVersion: 1 } })`.
  2. Inclusive overlap checks against existing `accepted` bookings and duplicate `pending` requests by the same renter.
  3. Atomic creation of the `Booking` document (with server-calculated `totalPrice`, excluding refundable `securityDeposit`) and owner `Notification` via `notification.service.js`.
5. Documented Error Handling & Return Path: Mapped HTTP status codes (`404`, `400`, `409`) handled by `errorHandler.js`, the `201 Created` populated/serialized response, and how `BookingPanel` transitions to the `"Request sent"` confirmation view or clears dates and reloads availability on a `409 Conflict`.

# What I Independently Verified
1. Verified that the frontend `calculateRentalPricing()` output is strictly a preview and that `totalPrice` is authoritatively recalculated on the server inside `booking.service.js`.
2. Confirmed that the date overlap query uses inclusive bounds (`startDate: { $lte: endDate }`, `endDate: { $gte: startDate }`), ensuring shared boundary dates are properly rejected.
3. Checked that `Booking` creation and `Notification` insertion share the same Mongoose transaction `session` so both roll back together on failure.
4. Confirmed that no source files were modified during the investigation.

# Final Outcome
I produced a complete, verified end-to-end execution map of the rental booking workflow across 10+ files spanning React, Express, and Mongoose—clarifying concurrency controls, validation boundaries, and error-recovery behavior before making any changes.

<img width="1371" height="958" alt="image" src="https://github.com/user-attachments/assets/0e577fcf-b339-4dc0-9320-412415447d11" />
<img width="1331" height="958" alt="image" src="https://github.com/user-attachments/assets/b327bb67-8469-40ac-b843-a069504dbbb3" />



