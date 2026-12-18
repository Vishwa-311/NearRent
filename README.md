# NearRent: Hyperlocal Rental Marketplace

**NearRent is a hyperlocal peer-to-peer rental marketplace built with the MERN stack.** People own expensive equipment they rarely use — cameras, power tools, medical equipment, electronics, home appliances, and event gear. On NearRent, owners list items with location coordinates, flexible daily/weekly/monthly rates, and refundable security deposits, while nearby renters discover products within a 2 km or 5 km radius, check availability, book pickup-only dates without double-booking, and leave verified reviews.

![Browse page: hero, location search, category row and listings](docs/screenshots/browse.jpg)

## Features and functionality

| Area | What you can do |
|---|---|
| **Accounts** | Sign up with Google (verified emails only), log in with Google or email and password, edit your profile (phone and city required) |
| **Hyperlocal discovery** | Default **Ambarnath, Maharashtra** service area, browser GPS detection (**Use my location**), debounced OpenStreetMap Nominatim location search, **2 km / 5 km** radius filtering via MongoDB `$geoNear`, distance labels (`X.X km away`), and explicit **Expand Nearby Search** alternatives |
| **Listings** | List an item with up to 5 WebP photos, GeoJSON `[longitude, latitude]` coordinates, daily/weekly/monthly rental pricing, and a refundable security deposit; edit, pause, or delete listings |
| **Browse** | Search by keyword (matching titles, descriptions, and category labels), pick a category, filter by price, sort (`distance`, `newest`, `price_asc`, `price_desc`, `rating`), and paginate within the selected radius |
| **Bookings** | Pick dates on an availability calendar, preview optimal daily/weekly/monthly pricing + separate refundable deposit (recomputed authoritatively on the server), send pickup-only requests, accept/decline, cancel, and mark returned |
| **Dashboard** | Owner & renter workspace showing pending requests, upcoming bookings, rental revenue (excluding refundable deposits), items out on rent, and per-listing status & earnings |
| **Reviews** | Rate a completed rental 1–5 stars, once; ratings update atomically and drive "Top rated" |
| **Notifications** | Notification bell with unread badge for booking requests, acceptances/declines, cancellations, return reminders, and new reviews |
| **Responsive UI** | Works cleanly across mobile, tablet, and desktop viewports with a sky-blue and neutral marketplace theme |

### Authentication
- **Sign-up is through Google only**, so every new account has an email address Google has verified; nobody can register a made-up address. The browser gets a signed ID token from Google's button and the API verifies it with Google's library (signature, expiry, issuer, and audience matching this app's client ID) and requires Google's `email_verified` flag. There is no email + password sign-up route.
- The first Google sign-in creates the account (name, email, and photo from Google; no password). Returning users are matched by their Google account id, so changing their Gmail address doesn't lock them out. An existing email + password account with the same address is linked instead of duplicated.
- Existing password-enabled accounts (e.g. seeded demo accounts) can log in with email and password; Google-only accounts receive the same generic `"incorrect email or password"` message there and see no "Change password" form.
- Passwords hashed with bcrypt; stateless JWT auth (`Authorization: Bearer`, 7-day expiry) on protected API and React routes. After login you return to the page you were trying to open.
- Validation with Zod on the server, mirrored on the client for instant feedback.
- **Hardened after Code0 security audits** (see [CODE0_LOG.md](CODE0_LOG.md) and [docs/codezero-activity-3.md](docs/codezero-activity-3.md)):
  - changing your password revokes all older tokens (`tokenVersion` in the JWT);
  - passwords are checked against bcrypt's 72-**byte** limit;
  - password changes are rate-limited per account;
  - `JWT_SECRET` must be at least 32 characters.
- Login gives an identical message and timing behaviour for an unknown email and a wrong password so accounts cannot be enumerated; login is rate-limited per IP.

### Listings, geolocation, and browsing
- Title, description, category, condition, flexible pricing (`pricePerDay`, optional `weeklyPrice` and `monthlyPrice`, and optional `securityDeposit`), city, optional GeoJSON `location` (`{ type: "Point", coordinates: [longitude, latitude] }`) indexed with MongoDB `2dsphere`, and up to 5 photos with instant previews.
- Photos are resized server-side to max 1200 px WebP with EXIF (e.g. GPS) stripped; non-image files are rejected even if renamed.
- Only the owner can change a listing, and only with photos they uploaded themselves.
- **Hyperlocal discovery:** Defaults to **Ambarnath, Maharashtra** (`19.1825, 73.1926`) unless the user chooses **Use my location** (browser Geolocation + Nominatim reverse geocoding) or enters a location manually via OpenStreetMap Nominatim autocomplete. Service-area rules are centralized in `server/src/config/serviceArea.js` and `client/src/config/serviceArea.js`.
- **2 km / 5 km radius search & Nearby Alternatives:** Powered by MongoDB `$geoNear` (`maxDistance`, `distanceField`, `query` pre-filtering). Products without valid coordinates stay visible in the owner's dashboard and are safely excluded from geospatial results. When zero listings match inside the selected radius, an **Expand Nearby Search** button lets users explicitly load farther alternatives without mixing them into primary results.
- Search, filters, location, and radius are stored in the URL (`/?q=camera&radiusKm=2`), validated on read, and survive refreshes and browser navigation.

### Bookings and flexible pricing
- **Availability calendar:** Booked days are struck through and past days disabled; a date range cannot cross booked days or exceed 30 days.
- **Server-side flexible pricing:** `calculatePrice()` in `server/src/utils/pricing.js` (mirrored on the client for preview) computes the lowest valid combination of the owner's entered daily, weekly, and monthly rates without inventing unconfigured discounts, and tracks refundable `securityDeposit` separately from rental revenue (`totalPrice`). Client-supplied totals are never trusted.
- **Lifecycle:** `pending → accepted → completed`, or `rejected` / `cancelled`, defined in one transition table in [`booking.service.js`](server/src/services/booking.service.js):

  | From | To | Who | Rule |
  |---|---|---|---|
  | pending | accepted / rejected | owner | |
  | pending | cancelled | renter | |
  | accepted | cancelled | owner or renter | only before the start date |
  | accepted | completed | owner ("mark as returned") | only once the rental has started |

- **No double bookings, even when two actions happen at the same moment.** Accepting runs in a MongoDB transaction that re-checks for overlaps and increments `bookingVersion` on the item, so two simultaneous acceptances conflict and MongoDB retries one, which then sees the clash. Creating a request uses the same mechanism so a double-click cannot create duplicate requests.
- Accepting a request automatically declines other pending requests for overlapping dates and notifies those renters.
- Dates are calendar days (`YYYY-MM-DD`, both ends inclusive: 14–16 Dec = 3 days) stored at UTC midnight so they never shift across time zones; "today" uses India time.
- Contact details (email and phone) are shared between renter and owner only once a booking is accepted; all rentals are pickup-only.
- Listings with pending or upcoming bookings cannot be deleted (pause instead); booking history preserves the item title and price snapshots if a listing is edited or deleted later.

### Dashboard
- Owner & renter overview in one request (`GET /api/dashboard`): pending pickup requests, upcoming bookings on your items, rental revenue earned and expected (excluding refundable security deposits), and your own upcoming rentals.
- Action lists: **Needs your response** (accept/decline inline), **Out on rent** (flagged *overdue* after the end date; mark as returned), and **Your upcoming rentals**.
- Listings table with `Active` / `Paused` / `Location needed` badges, daily/weekly/monthly pricing & deposit display, per-item pending/upcoming/earned stats, and responsive stacked cards on mobile. Counts and totals are computed with MongoDB aggregation pipelines (`$group` + `$cond`).

### Reviews
- Only the renter of a **completed** rental can review it, once, ensuring every review comes from a verified rental.
- Item pages show average rating, review count, and newest-first reviews with pagination.
- Saving the review, marking the booking reviewed, and updating the item's average happen in one MongoDB transaction (`newAvg = (avg × count + rating) / (count + 1)`), guarded by a unique index on `booking`.

### Notifications
- Bell icon in the navbar with an unread badge and dropdown of the latest 20 events.
- Sent inside the same MongoDB transaction as the state change for new requests, acceptances, declines, auto-declines, cancellations, return completion nudges, and new reviews.
- Polled every 30 s while the tab is visible; MongoDB automatically deletes notifications after 90 days (TTL index).

## Technologies used

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, React Router 7, Axios, plain CSS with design tokens, Lucide React icons, Plus Jakarta Sans (self-hosted with Fontsource) |
| Backend | Node.js 20+, Express 5 |
| Database | MongoDB Atlas with Mongoose (GeoJSON `2dsphere` index, `$geoNear` aggregation, multi-document transactions, TTL index) |
| Geolocation & Maps | Browser Geolocation API, OpenStreetMap Nominatim (rate-limited search & reverse geocoding with attribution) |
| Auth & validation | Google Identity Services + `google-auth-library`, JWT (`jsonwebtoken`), `bcryptjs`, Zod, `express-rate-limit` |
| Uploads | Multer (memory storage), Sharp (WebP resize + EXIF strip) |
| Testing | Vitest, Supertest, `mongodb-memory-server` (in-memory replica set), Node built-in test runner (`node --test`) |
| Tooling | Oxlint, Concurrently |
| Hosting | Render (API), Vercel (frontend), MongoDB Atlas (database) |

## Application architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React SPA<br/>pages + components"] --> AX["axios client<br/>adds JWT, handles 401"]
    UI --> NOM["OpenStreetMap Nominatim<br/>autocomplete & reverse geocode"]
  end
  AX -- "/api (JSON)" --> R
  subgraph "Express API"
    R[routes] --> MW["middleware<br/>auth · zod validation · rate limits"]
    MW --> C[controllers]
    C --> S["services<br/>booking · review · notification · image"]
    S --> M[Mongoose models]
    C --> M
  end
  M --> DB[("MongoDB Atlas<br/>replica set + 2dsphere")]
```

- **Routes** map URLs to handlers; **middleware** authenticates, validates (Zod), and rate-limits before a handler runs; **controllers** handle HTTP & geospatial aggregation; **services** hold shared business logic and transactional operations (booking rules, pricing, ratings, notifications).
- **Errors** are thrown as `ApiError` and formatted into one consistent JSON envelope by a central error handler; Express 5 forwards async errors automatically.
- **Frontend:** Feature-scoped API modules in `client/src/api`, centralized service-area config in `client/src/config/serviceArea.js`, auth state in React context, route pages in `client/src/pages/`, shared UI in `client/src/components/`, and a "derived loading" `useLoader` hook that ignores stale responses during fast filter or radius changes.

### Data model

```mermaid
erDiagram
  USER ||--o{ ITEM : owns
  USER ||--o{ BOOKING : rents
  ITEM ||--o{ BOOKING : "is booked in"
  ITEM ||--o{ IMAGE : has
  BOOKING ||--o| REVIEW : "may get"
  USER ||--o{ NOTIFICATION : receives
  ITEM {
    string title
    number pricePerDay
    number weeklyPrice
    number monthlyPrice
    number securityDeposit
    object location
    bool isActive
    number ratingAverage
    number ratingCount
  }
  BOOKING {
    date startDate
    date endDate
    number totalPrice
    number securityDeposit
    string status
    string itemTitle
  }
  REVIEW {
    number rating
    string comment
  }
```

A booking stores its own snapshot of the owner, item title, rental charges, and refundable security deposit so rental history stays accurate even if the listing changes or is deleted later.

### Project structure

```
NearRent/
├── client/src/
│   ├── api/            # axios instance, Nominatim geocoding, and feature API modules
│   ├── components/     # layout, items, location, bookings, reviews, ui
│   ├── config/         # centralized hyperlocal service-area configuration
│   ├── context/, hooks/
│   ├── pages/          # one component per route (Browse, ItemDetails, ItemForm, Dashboard, etc.)
│   └── utils/          # dates, pricing, formatting, validation (mirrors server rules)
├── client/tests/       # location & pricing unit tests (node --test)
├── server/
│   ├── src/
│   │   ├── config/     # env validation, DB connection, service-area config
│   │   ├── routes/ → middleware/ → controllers/ → services/ → models/
│   │   ├── validators/ # Zod schemas for bodies, queries, params
│   │   ├── constants/, utils/
│   │   ├── app.js      # builds the Express app (imported by tests)
│   │   └── server.js   # connects to MongoDB, then listens
│   ├── scripts/        # seed.js, attach-seed-photos.js, backfill-item-locations.js, seed-images/
│   └── tests/          # Vitest + Supertest API integration tests
├── docs/
│   ├── screenshots/    # UI screenshots for documentation
│   ├── codezero-activity-1.md
│   ├── codezero-activity-2.md
│   └── codezero-activity-3.md
└── CODE0_LOG.md        # Code0 activities, verification and outcomes
```

## Setup and installation

### Prerequisites
- Node.js 20.6 or newer
- A MongoDB connection string: a free MongoDB Atlas cluster, or a local `mongod` running as a replica set (bookings and reviews use transactions)

### Install and configure
```bash
git clone https://github.com/Vishwa-311/NearRent.git
cd NearRent
npm run install:all
cp server/.env.example server/.env.development
```
Set `MONGO_URI` and `JWT_SECRET` (at least 32 characters) in `server/.env.development`. `npm run dev` loads that file; `npm start` loads `server/.env.production` if it exists (on a host such as Render, set the variables in its dashboard instead).

### Google sign-in
Sign-up needs a Google OAuth client ID (free). Without one the app still runs and email + password login works for seeded accounts, while the Google button shows a friendly unavailable notice.
1. In [Google Cloud Console](https://console.cloud.google.com/), create a project.
2. Open **Google Auth Platform**. Under **Branding**, enter the app name, support email, homepage URL, privacy policy link, and authorised domain. Under **Audience**, choose **External** and click **Publish app** (or add test users while in Testing).
3. Under **Clients**, create a client of type **Web application**. Add these **Authorized JavaScript origins**: `http://localhost`, `http://localhost:5173`, and your deployed frontend URL (`https://nearent.vercel.app`). No redirect URIs are needed.
4. Put the client ID (it ends in `.apps.googleusercontent.com`) in two places (it is public, not a secret):
   - `GOOGLE_CLIENT_ID` in `server/.env.development`
   - `VITE_GOOGLE_CLIENT_ID` in `client/.env.development.local` (copy `client/.env.example`)

   In production, set `GOOGLE_CLIENT_ID` on Render and `VITE_GOOGLE_CLIENT_ID` + `VITE_API_URL` (`https://lena-dena-api-gk51.onrender.com/api`) on Vercel, then redeploy the frontend so Vite builds them into the bundle.

### Run
```bash
npm run dev
```
- Frontend: http://localhost:5173
- API: http://localhost:5000/api/health

### Demo data & location backfill (optional)
```bash
npm run seed --prefix server
```
Creates 3 demo accounts, 12 listings (each with a real photo), and 9 reviewed past rentals. Re-running only replaces the demo accounts' listings, bookings, and reviews; it refuses to run against production without `--force`.

To add photos to demo listings without deleting anything:
```bash
npm run seed:photos --prefix server
```
The photos are openly licensed images from Wikimedia Commons; authors and licences are in [`server/scripts/seed-images/CREDITS.md`](server/scripts/seed-images/CREDITS.md).

For existing databases migrating to GeoJSON `location` fields, inspect legacy records safely without fabricating coordinates using:
```bash
node server/scripts/backfill-item-locations.js
```

## Screenshots

| Booking with the availability calendar | Item details and reviews |
|---|---|
| ![Item page with a date range selected and the price summary](docs/screenshots/item-booking.jpg) | ![Item page with owner, description and reviews](docs/screenshots/reviews.jpg) |
| **Owner dashboard** | **Renter's bookings** |
| ![Owner dashboard with stats and the listings table](docs/screenshots/dashboard.jpg) | ![My rentals with status filters and completed bookings](docs/screenshots/bookings.jpg) |

**On a phone:** browse and item page

![Browse and item pages on a phone](docs/screenshots/mobile.jpg)

## AI development experience

I used the **Code0 VS Code extension** throughout development in structured, read-only and review-first workflows — mapping the full-stack architecture before making changes, tracing user flows end-to-end across React/Express/MongoDB, running senior-level security and maintainability audits, generating edge-case test suites, and hunting concurrency bugs.

Every Code0 report was verified independently against the source files (`git status` checks on read-only passes, reproducing concurrency/security issues with failing tests first, checking exact schema/middleware behaviour, and verifying automated test runs). Where Code0 flagged an issue or proposed an approach (such as token revocation, duplicate booking requests, or security backlog priorities), each change was evaluated against the project's architecture and hosting constraints rather than applied blindly.

Detailed write-ups for each pass are documented in:
- [docs/codezero-activity-1.md](https://github.com/Vishwa-311/NearRent/blob/main/docs/codezero-activity-1.md) — Repository Architecture & Codebase Mapping
- [docs/codezero-activity-2.md](https://github.com/Vishwa-311/NearRent/blob/main/docs/codezero-activity-2.md) — End-to-End Feature Trace (Rental Booking Flow)
- [docs/codezero-activity-3.md](https://github.com/Vishwa-311/NearRent/blob/main/docs/codezero-activity-3.md) — Senior-Level Technical Code Review & Severity Audit
- [CODE0_LOG.md](https://github.com/Vishwa-311/NearRent/blob/main/CODE0_LOG.md) — Milestone Code0 security, test, bug-hunt, and PR review logs

## Tasks where Code0 was used

Five concrete development tasks where Code0 was used and independently verified:

| # | Task | Code0 feature / role | What happened | Reference |
|---|---|---|---|---|
| 1 | **Repository architecture & codebase mapping** | Codebase exploration (read-only) | Mapped the dual-process `client/` and `server/` entry points, Vite `/api` proxy, 9 Express route modules, middleware pipeline, all 6 Mongoose schemas/indexes, and React hooks/pages without altering any source files. | [codezero-activity-1.md](https://github.com/Vishwa-311/NearRent/blob/main/docs/codezero-activity-1.md) |
| 2 | **End-to-end rental booking flow trace** | Code Graph & feature mapping | Traced creating a booking from `ItemDetailsPage` / `BookingPanel` and `calculateRentalPricing()` through Axios and `booking.routes.js` into `createBookingRequest()` (`bookingVersion` concurrency check, overlap check, atomic `Booking` + `Notification` transaction, and `409` recovery). | [codezero-activity-2.md](https://github.com/Vishwa-311/NearRent/blob/main/docs/codezero-activity-2.md) |
| 3 | **Senior technical code review & severity audit** | Senior Engineer code review | Audited validation, MongoDB operations, error handling, auth, and frontend state; produced 7 severity-ranked findings (2 High, 3 Medium, 2 Low) plus remediation criteria while keeping source files untouched. | [codezero-activity-3.md](https://github.com/Vishwa-311/NearRent/blob/main/docs/codezero-activity-3.md) |
| 4 | **Security review of authentication & edge-case tests** | Security Reviewer & Test Writer | Flagged missing token invalidation on password change (`tokenVersion` fix), 72-byte bcrypt limit, and missing per-account password-change rate limiting; assisted in drafting `items.edge.test.js` (15 edge-case tests). | [CODE0_LOG.md](https://github.com/Vishwa-311/NearRent/blob/main/CODE0_LOG.md#activity-1-security-review-of-authentication) |
| 5 | **Concurrency bug hunt on bookings** | Bug Hunter | Identified a race condition where double-submitting a booking request could create duplicate pending bookings; reproduced 9/10 times and verified a transactional fix (`bookings.bugs.test.js`). | [CODE0_LOG.md](https://github.com/Vishwa-311/NearRent/blob/main/CODE0_LOG.md#activity-3-bug-hunter-on-the-booking-feature-milestone-4) |

## Testing

```bash
npm test --prefix server
```

**163 API & service tests across 11 files**, all passing via Vitest + Supertest against an in-memory MongoDB replica set (`mongodb-memory-server`):

| File | Tests | Covers |
|---|---|---|
| `auth.test.js` | 16 | password hashing, no sign-up route, login, validation, required phone and city, protected routes, token revocation, byte-length passwords, rate limits |
| `google.test.js` | 11 | Google sign-up, returning users, account linking, simultaneous first sign-in, rejected tokens, Google-only accounts |
| `items.test.js` | 17 | uploads, CRUD, ownership, search, filters, sorting, pagination, paused listings |
| `items.edge.test.js` | 15 | upload limits, PATCH ownership, price and pagination edges *(written with Code0)* |
| `items.geo.test.js` | 32 | GeoJSON `[lng, lat]` validation, `2dsphere` queries, 2 km / 5 km radius filtering, Ambarnath service area, Expand Nearby Search, legacy null-location handling, category/multi-word keyword search, pagination |
| `pricing.test.js` | 20 | daily/weekly/monthly pricing optimizer, separate refundable `securityDeposit`, server-side booking verification, dashboard revenue isolation |
| `bookings.test.js` | 17 | pricing, date validation, overlaps, transitions, **simultaneous accepts**, privacy, delete protection |
| `bookings.bugs.test.js` | 16 | **duplicate-request race**, date helpers, non-overlapping concurrent accepts *(Code0 bug hunt)* |
| `dashboard.test.js` | 6 | aggregated stats, action lists, data isolation between users |
| `reviews.test.js` | 7 | completed-only, renter-only, averages, **simultaneous double submit** |
| `notifications.test.js` | 6 | every event, read/unread, users only see their own |

Frontend checks (all passing):
```bash
node --test client/tests/location.test.js client/tests/pricing.test.js
npm run lint --prefix client
npm run build --prefix client
```
- **Client unit tests:** 14 passed across `location.test.js` and `pricing.test.js` (service-area rules, URL coordinate parsing, Nominatim client, `LocationSelector`, flexible pricing display & helper).
- **Linter (`oxlint`) & build (`vite build`):** 0 warnings, 0 errors, clean production bundle.

## Known limitations
- **Hyperlocal coverage:** Currently configured to serve **Ambarnath, Maharashtra** only; searches and listings outside the supported service area are blocked unless expanded in `serviceArea.js`.
- **JWT in `localStorage`:** An XSS bug could read the token. Mitigations: React escapes rendered text, the code has no `dangerouslySetInnerHTML`/`eval`, and password changes revoke old tokens via `tokenVersion`.
- **Sign-up requires a Google account:** Supporting non-Google sign-ups would require an email-verification flow.
- **No refresh tokens:** Sessions expire after 7 days; rate-limit counters are in memory.
- **Photos are stored in MongoDB** (~100–200 KB each after WebP compression) rather than external object storage, and unattached uploaded images are not automatically garbage-collected.
- **No online payments:** Rental charges and refundable security deposits are calculated transparently and settled in person at pickup.
- **Requires a MongoDB replica set** for multi-document transactions (MongoDB Atlas provides this by default).
- **Notifications are polled** every 30 s while the tab is visible rather than pushed over WebSockets, because free-tier hosting sleeps idle instances.
- **Free-tier hosting:** Render sleeps after idle periods, so the first request after inactivity can take 30–60 seconds (the app displays a "Waking up the server" notice while waiting).

## Deployment links

| | Link |
|---|---|
| **Live app (Vercel)** | https://nearent.vercel.app |
| **API health check (Render)** | https://lena-dena-api-gk51.onrender.com/api/health |
| **GitHub repository** | https://github.com/Vishwa-311/NearRent |
| **Code0 log book** | [CODE0_LOG.md](https://github.com/Vishwa-311/NearRent/blob/main/CODE0_LOG.md) |
| **Code0 activity reports** | [Activity 1](https://github.com/Vishwa-311/NearRent/blob/main/docs/codezero-activity-1.md) · [Activity 2](https://github.com/Vishwa-311/NearRent/blob/main/docs/codezero-activity-2.md) · [Activity 3](https://github.com/Vishwa-311/NearRent/blob/main/docs/codezero-activity-3.md) |

The API runs on Render's free tier and sleeps when idle, so the first request after a quiet spell can take up to a minute. The app shows a "Waking up the server" banner while it waits.
