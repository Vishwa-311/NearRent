# Lena-Dena: Rental Marketplace

**Lena-Dena is a peer-to-peer rental marketplace built with the MERN stack.** People own expensive things they rarely use: a DSLR for one trip, a drill for one shelf, a tent for one weekend. On Lena-Dena, owners list those items with a daily price, and renters book them for specific dates. Owners accept or decline each request, the system guarantees an item is never double-booked, and renters review an item after returning it.

![Browse page: search bar, category row and listings](docs/screenshots/browse.jpg)

## Features and functionality

| Area | What you can do |
|---|---|
| **Accounts** | Sign up with Google (verified emails only), log in with Google or email and password, edit your profile (phone and city required) |
| **Listings** | List an item with up to 5 photos; edit, pause or delete it |
| **Browse** | Search by keyword and city, pick a category, filter by price, sort (newest, price, top rated), paginate |
| **Bookings** | Pick dates on an availability calendar, see the total, send a request; the owner accepts or declines; cancel; mark as returned |
| **Dashboard** | Requests to answer, items out on rent, upcoming rentals, earnings, per-listing stats |
| **Reviews** | Rate a completed rental 1–5 stars, once; ratings drive "Top rated" |
| **Notifications** | A bell with an unread count for every booking and review event |
| **Responsive UI** | Works on phones and desktops; sky-blue and white theme built on a single hue |

### Authentication
- **Sign-up is through Google only**, so every new account has an email address Google has verified; nobody can register a made-up address. The browser gets a signed ID token from Google's button and the API verifies it with Google's library (signature, expiry, issuer and that it was issued for this app's client ID) and also requires Google's `email_verified` flag. There is no email + password sign-up route
- The first Google sign-in creates the account (name, email and photo from Google; no password). Returning users are matched by their Google account id, so changing their Gmail address doesn't lock them out. An existing email + password account with the same address is linked instead of duplicated
- Existing accounts can still log in with email and password (e.g. the demo accounts); Google-only accounts get the same "incorrect email or password" message there and see no "Change password" form
- Passwords hashed with bcrypt; stateless JWT auth (`Authorization: Bearer`, 7-day expiry) on protected API routes and protected React routes. After login you return to the page you were trying to open
- Validation with zod on the server, mirrored on the client for instant feedback
- **Hardened after a Code0 security review** (see [CODE0_LOG.md](CODE0_LOG.md)):
  - changing your password revokes all older tokens (`tokenVersion` in the JWT);
  - passwords are checked against bcrypt's 72-**byte** limit;
  - password changes are rate-limited per account;
  - `JWT_SECRET` must be at least 32 characters.
- Login gives an identical message *and* response time for an unknown email and a wrong password, so accounts can't be discovered through login; login is rate-limited per IP

### Listings and browsing
- Title, description, category, condition, daily price (₹), city, up to 5 photos with instant previews and a chosen cover photo
- Photos are resized server-side to max 1200 px WebP with EXIF (e.g. GPS) stripped; files that aren't real images are rejected even if renamed
- Only the owner can change a listing, and only with photos they uploaded themselves
- A search bar for what you want and where, a scrollable row of categories with icons, and a Filters panel for price range and sort order
- Search, filters and sorting are stored in the URL (`/?q=tent&category=outdoor&sort=price_asc`), so results are shareable and survive refresh

### Bookings
- **Availability calendar:** booked days are struck through and past days disabled; a range can't cross booked days or exceed 30 days
- **Server-side pricing:** the client shows `days × price/day` as a preview; the server recomputes it from its own copy of the price and snapshots it on the booking
- **Lifecycle:** `pending → accepted → completed`, or `rejected` / `cancelled`, defined in one transition table in [`booking.service.js`](server/src/services/booking.service.js):

  | From | To | Who | Rule |
  |---|---|---|---|
  | pending | accepted / rejected | owner | |
  | pending | cancelled | renter | |
  | accepted | cancelled | owner or renter | only before the start date |
  | accepted | completed | owner ("mark as returned") | only once the rental has started |

- **No double bookings, even when two actions happen at the same moment.** Accepting runs in a MongoDB transaction that re-checks for overlaps *and* writes to the item, so two simultaneous acceptances conflict and MongoDB retries one, which then sees the clash. A test fires two accepts at once and expects exactly one to win; with the protection removed, that test fails. Creating a request uses the same mechanism, so a double-click can't create duplicate requests (a bug found by Code0)
- Accepting a request automatically declines other pending requests for overlapping dates, and tells those renters why
- Dates are calendar days (`YYYY-MM-DD`, both ends inclusive: 14–16 Dec = 3 days) stored at UTC midnight, so they never shift with time zones; "today" is India time
- Email and phone are only shared between renter and owner once a booking is accepted
- Listings with pending or upcoming bookings can't be deleted (pause instead); booking history keeps the item title if a listing is deleted later

### Dashboard
- Where you land after logging in, covering both sides of the marketplace: requests to answer, upcoming bookings on your items, earnings (completed) plus confirmed income, your own upcoming rentals
- Action lists: **Needs your response** (accept/decline inline), **Out on rent** (flagged *overdue* after the end date; mark as returned), **Your upcoming rentals**
- A listings table with per-item pending/upcoming counts and earnings, plus edit and pause; it turns into stacked cards on mobile
- One request (`GET /api/dashboard`); counts and sums are computed by MongoDB aggregation pipelines (`$group` + `$cond`) rather than by loading every booking into Node

### Reviews
- Only the renter of a **completed** rental can review it, once, so every review comes from someone who actually used the item
- Item pages show the average, the count and the reviews (newest first, "show more" paging)
- Saving the review, marking the booking reviewed and updating the item's average happen in one transaction. MongoDB updates the average itself in one atomic operation (`newAvg = (avg × count + rating) / (count + 1)`), so simultaneous reviews can't overwrite each other. A unique index on `booking` is the final guard against double reviews
- The star picker is built on radio buttons, so it works with the keyboard and screen readers

### Notifications
- A bell in the navbar with an unread badge and a dropdown of the latest 20; clicking one opens the right page and marks it read
- Sent for: new request (owner); accepted / declined / auto-declined (renter); cancelled (the other side); returned, with a nudge to review (renter); new review (owner)
- Saved **in the same transaction as the change they describe**, so a change that rolls back never leaves a notification behind
- The badge polls one indexed count every 30 s, only while the tab is visible; MongoDB deletes notifications after 90 days (TTL index)

## Technologies used

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, React Router 7, Axios, plain CSS with design tokens, lucide-react icons, Plus Jakarta Sans (self-hosted with Fontsource) |
| Backend | Node.js 20+, Express 5 |
| Database | MongoDB Atlas with Mongoose (transactions, aggregation, TTL index) |
| Auth & validation | Google Identity Services + google-auth-library (sign-up and sign-in), JWT, bcryptjs, zod, express-rate-limit |
| Uploads | multer (memory storage), sharp |
| Testing | Vitest, Supertest, mongodb-memory-server (in-memory replica set) |
| Tooling | oxlint, concurrently |
| Hosting | Render (API), Vercel (frontend), MongoDB Atlas (database) |

## Application architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React SPA<br/>pages + components"] --> AX["axios client<br/>adds JWT, handles 401"]
  end
  AX -- "/api (JSON)" --> R
  subgraph "Express API"
    R[routes] --> MW["middleware<br/>auth · zod validation · rate limits"]
    MW --> C[controllers]
    C --> S["services<br/>booking · review · notification · image"]
    S --> M[Mongoose models]
    C --> M
  end
  M --> DB[("MongoDB Atlas<br/>replica set")]
```

- **Routes** map URLs to handlers; **middleware** authenticates, validates (zod) and rate-limits before a handler runs; **controllers** handle HTTP; **services** hold logic shared across endpoints and anything that needs a transaction (booking rules, ratings, notifications)
- **Errors** are thrown as `ApiError` and turned into one JSON shape by a central error handler; Express 5 forwards async errors automatically
- **Frontend:** one file of API calls per feature in `client/src/api`, auth state in a React context, pages per route, shared UI in `components/`. Pages use a "derived loading" pattern (each response remembers which request it answers), which avoids stale data when navigating quickly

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
    bool isActive
    number ratingAverage
    number ratingCount
  }
  BOOKING {
    date startDate
    date endDate
    number totalPrice
    string status
    string itemTitle
  }
  REVIEW {
    number rating
    string comment
  }
```

A booking stores its own copy of the owner, item title and price, so history stays correct if the listing changes or is deleted.

### Project structure

```
lena-dena/
├── client/src/
│   ├── api/            # axios instance + one file of API calls per feature
│   ├── components/     # layout, items, bookings, reviews, ui
│   ├── context/, hooks/
│   ├── pages/          # one component per route
│   └── utils/          # dates, formatting, validation (mirrors the server rules)
├── server/
│   ├── src/
│   │   ├── config/     # env validation, DB connection
│   │   ├── routes/ → middleware/ → controllers/ → services/ → models/
│   │   ├── validators/ # zod schemas for bodies, queries, params
│   │   ├── constants/, utils/
│   │   ├── app.js      # builds the Express app (imported by tests)
│   │   └── server.js   # connects to MongoDB, then listens
│   ├── scripts/        # seed.js (demo data), attach-seed-photos.js, seed-images/ (photos + CREDITS.md)
│   └── tests/          # API tests
├── docs/screenshots/
└── CODE0_LOG.md        # Code0 activities, verification and outcomes
```

## Setup and installation

### Prerequisites
- Node.js 20.6 or newer
- A MongoDB connection string: a free MongoDB Atlas cluster, or a local `mongod` running as a replica set (bookings use transactions)

### Install and configure
```bash
git clone https://github.com/Khushimushi/lena-dena.git
cd lena-dena
npm run install:all
cp server/.env.example server/.env.development
```
Set `MONGO_URI` and `JWT_SECRET` (at least 32 characters) in `server/.env.development`. `npm run dev` loads that file; `npm start` loads `server/.env.production` if it exists (on a host such as Render, set the variables in its dashboard instead).

### Google sign-in
Sign-up needs a Google OAuth client ID (free). Without one the app still runs and email + password login works, but the Google button shows "not set up".
1. In [Google Cloud Console](https://console.cloud.google.com/), create a project.
2. Open **Google Auth Platform**. Under **Branding**, enter the app name and support email. Under **Audience**, choose **External** and click **Publish app**; while it's in "Testing", only listed test users can sign in. The app only asks for name, email and photo, which need no Google review.
3. Under **Clients**, create a client of type **Web application**. Add these **Authorized JavaScript origins**: `http://localhost`, `http://localhost:5173` and your deployed frontend URL (e.g. `https://lena-dena-ten.vercel.app`). No redirect URIs are needed.
4. Put the client ID (it ends in `.apps.googleusercontent.com`) in two places. It's public, not a secret:
   - `GOOGLE_CLIENT_ID` in `server/.env.development` (the API checks tokens were issued for it)
   - `VITE_GOOGLE_CLIENT_ID` in `client/.env.development.local` (copy `client/.env.example`)

   In production, set the same value as `GOOGLE_CLIENT_ID` on Render and `VITE_GOOGLE_CLIENT_ID` on Vercel, then redeploy the frontend (Vite builds the value into the bundle).

### Run
```bash
npm run dev
```
- Frontend: http://localhost:5173
- API: http://localhost:5000/api/health

### Demo data (optional)
```bash
npm run seed --prefix server
```
Creates 3 demo accounts, 12 listings (each with a real photo) and 9 reviewed past rentals. Re-running only replaces the demo accounts' listings, bookings and reviews; it refuses to run against production without `--force`.

To add the photos to demo listings that were seeded before they existed, without deleting anything:
```bash
npm run seed:photos --prefix server
```
The photos are openly licensed images from Wikimedia Commons; authors and licences are in [`server/scripts/seed-images/CREDITS.md`](server/scripts/seed-images/CREDITS.md).

## Screenshots

| Booking with the availability calendar | Item details and reviews |
|---|---|
| ![Item page with a date range selected and the price summary](docs/screenshots/item-booking.jpg) | ![Item page with owner, description and reviews](docs/screenshots/reviews.jpg) |
| **Owner dashboard** | **Renter's bookings** |
| ![Owner dashboard with stats and the listings table](docs/screenshots/dashboard.jpg) | ![My rentals with status filters and completed bookings](docs/screenshots/bookings.jpg) |

**On a phone:** browse and item page

![Browse and item pages on a phone](docs/screenshots/mobile.jpg)

## AI development experience

Two AI tools were used, in different roles.

**Code0 (VS Code extension), as an independent reviewer and tester.** I used its Chat specialists (Security Reviewer, Test Writer, Bug Hunter, PR Reviewer) at four milestones, mostly in report-only mode, with every file write and command approved by hand on a free OpenRouter model. Each activity is written up in the log book, **[CODE0_LOG.md](https://github.com/Khushimushi/lena-dena/blob/main/CODE0_LOG.md)**, with:
- the exact prompt;
- what Code0 found;
- what I verified independently (reproducing bugs with tests, mutation checks, reading the cited code);
- what I accepted, changed or rejected, and why;
- the commit that came out of it.

**Claude Code (Anthropic), as a pair programmer.** It was used to plan the milestones, propose designs, write and explain the code feature by feature, run the tests and check each feature in a browser. Decisions on scope and trade-offs were mine (for example: cutting payments, storing photos in MongoDB, polling instead of WebSockets), and I reviewed and committed each milestone myself.

**What I learned:** AI output was treated like a colleague's pull request. Its claims were reproduced before being acted on, its tests had to fail against broken code before they were trusted, and its suggestions were weighed against the design rather than applied as given. Code0 was strongest at spotting patterns (a check-then-act race, missing rate limits) and weakest at writing reliable tests and at "no issues found" verdicts, which needed the most checking.

## Tasks where Code0 was used

Four tasks, each documented in full in the [log book](https://github.com/Khushimushi/lena-dena/blob/main/CODE0_LOG.md):

| # | Task | Code0 feature | What happened | Commit |
|---|---|---|---|---|
| 1 | [Security review of authentication](https://github.com/Khushimushi/lena-dena/blob/main/CODE0_LOG.md#activity-1-security-review-of-authentication) | Security Reviewer | 8 findings. 5 fixed test-first, including a HIGH: old tokens stayed valid after a password change. 1 deferred, 1 accepted, 1 rejected with reasons. I fixed HIGH-1 with a `tokenVersion` counter instead of Code0's timestamp suggestion. | `e456c15` |
| 2 | [Edge-case tests for listings and uploads](https://github.com/Khushimushi/lena-dena/blob/main/CODE0_LOG.md#activity-2-edge-case-tests-for-listings-and-image-uploads) | Test Writer | 15 tests added (34 → 49). Needed 3 drafts: the first had 5 of 12 broken or redundant tests (non-existent imports, wrong expectations). A mutation check proved the final tests catch real regressions. | `1d5eaaa` |
| 3 | [Bug hunt on bookings](https://github.com/Khushimushi/lena-dena/blob/main/CODE0_LOG.md#activity-3-bug-hunter-on-the-booking-feature-milestone-4) | Bug Hunter | Found a **real race condition**: a double-submit created duplicate requests. Reproduced 9/10 times and fixed with a transaction. Rejected Code0's suggested unique index, which would have blocked legitimate bookings for different dates. | `ad62ac9` |
| 4 | [Pre-submission PR review (41 files)](https://github.com/Khushimushi/lena-dena/blob/main/CODE0_LOG.md#activity-4-pr-review-of-everything-built-after-activity-3) | PR Reviewer | Code0 said "ready to merge" twice. Round 1 cited files that don't exist and labelled guesses as confirmed; after pushback round 2 was accurate, but **still missed a real race** in the notification badge, which I found, reproduced and fixed. | `da7b893` |

## Testing

```bash
npm test --prefix server
```

**111 API tests in 9 files**, all passing. They run with Vitest + Supertest against an in-memory MongoDB replica set, so they're fast, repeatable and never touch a real database.

| File | Tests | Covers |
|---|---|---|
| `auth.test.js` | 16 | password hashing, no sign-up route, login, validation, required phone and city, protected routes, token revocation, byte-length passwords, rate limits |
| `google.test.js` | 11 | Google sign-up, returning users, account linking, simultaneous first sign-in, rejected tokens, Google-only accounts |
| `items.test.js` | 17 | uploads, CRUD, ownership, search, filters, sorting, pagination, paused listings |
| `items.edge.test.js` | 15 | upload limits, PATCH ownership, price and pagination edges *(written with Code0)* |
| `bookings.test.js` | 17 | pricing, date validation, overlaps, transitions, **simultaneous accepts**, privacy, delete protection |
| `bookings.bugs.test.js` | 16 | **duplicate-request race**, date helpers, non-overlapping concurrent accepts *(Code0 bug hunt)* |
| `dashboard.test.js` | 6 | aggregated stats, action lists, data isolation between users |
| `reviews.test.js` | 7 | completed-only, renter-only, averages, **simultaneous double submit** |
| `notifications.test.js` | 6 | every event, read/unread, users only see their own |

**How the tests were checked to catch real bugs** (a test that only ever passes proves little):
- For the most important tests, the protecting code was **removed temporarily to confirm the test then fails** (race-safe accepting, PATCH image ownership), then restored
- Security fixes were written **test-first**: each regression test failed against the old code before the fix
- Concurrency tests were run repeatedly, not just once (e.g. the duplicate-request race reproduced in 9/10 runs before the fix and 0/5 after)
- Every feature was also checked end to end in a browser against MongoDB Atlas

Frontend checks: `npm run lint --prefix client` (oxlint) and `npm run build --prefix client`. There are no automated UI tests (see limitations).

## Known limitations
- **JWT in `localStorage`:** an XSS bug could read the token. Mitigations: React escapes rendered text, the code has no `dangerouslySetInnerHTML`/`eval`, and a password change revokes old tokens. An httpOnly cookie would be safer but needs `SameSite=None` cross-site cookies between Vercel and Render, which browsers increasingly block.
- **Sign-up requires a Google account.** People without one can't join; supporting them would need an email-verification flow (sending codes or links), which is out of scope.
- Accounts created with email and password **before** Google sign-up was added (e.g. the demo accounts) were never email-verified. If someone later signs in with Google using the same address, the accounts are linked and the old password keeps working.
- The Google sign-in itself is covered by tests with Google's token check replaced by a stand-in (it needs Google's servers and a real account); the real check is Google's own library.
- **No refresh tokens:** sessions end after 7 days.
- Rate-limit counters are in memory: they reset on restart and aren't shared between server instances.
- **Photos are stored in MongoDB** (~100–200 KB each after compression), not object storage. That keeps setup to one service and survives redeploys on hosts with temporary disks, but Atlas's free tier (512 MB) limits it to a few thousand photos. Moving to S3/Cloudinary only changes `image.controller.js` and `imageUrl()`.
- Photos uploaded in the form but never saved to a listing stay in the database (no cleanup job yet).
- Search uses case-insensitive regex (supports partial words like "cam"), which scans the collection; a large catalogue would need MongoDB Atlas Search.
- **No payments:** the total is an agreed price; payment and deposit are settled in person.
- **Requires a MongoDB replica set** for transactions. Atlas always is one; a local `mongod` must run as a single-node replica set (`mongod --replSet rs0`, then `rs.initiate()`).
- Bookings aren't completed automatically (the owner marks an item returned), and unanswered requests don't expire (the renter can cancel).
- Reviews can't be edited or deleted, and owners can't review renters.
- **Notifications are polled, not pushed:** they can take up to 30 s to appear. WebSockets/SSE would be instant, but free hosting tiers sleep idle servers and drop long-lived connections. No email notifications.
- No automated frontend tests; the UI was verified manually in the browser.
- **Free-tier hosting:** the API sleeps when idle, so the first visit after a quiet spell takes up to a minute (a banner explains the wait). Atlas has to accept connections from any IP, because Render's free tier has no fixed one.

## Deployment links

| | Link |
|---|---|
| **Live app** (Vercel) | https://lena-dena-ten.vercel.app |
| **API health check** (Render) | https://lena-dena-api.onrender.com/api/health |
| **Repository** | https://github.com/Khushimushi/lena-dena |
| **Code0 log book** | [CODE0_LOG.md](https://github.com/Khushimushi/lena-dena/blob/main/CODE0_LOG.md) |

The API runs on Render's free tier and sleeps when idle, so the first request after a quiet spell can take up to a minute. The app shows a "Waking up the server" banner while it waits.

**Demo accounts:** `priya@example.com` and `arjun@example.com` (owners), `demo@example.com` (renter). The password for all three is `demo12345`.
