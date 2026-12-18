# Code0 Activity 3: Senior-Level Technical Code Review \& Severity Audit



# Overview

I prompted Code0 to act as a senior software engineer and perform a read-only technical code review of the MERN repository across validation, route/controller structure, MongoDB operations, error handling, HTTP status codes, auth, secret management, frontend error handling, and maintainability.



# How Code0 Helped

\* \*\*Cross-Checked Codebase Defects vs. Design Concerns:\*\* Inspected route middleware, Mongoose constraints, transaction boundaries, and frontend interceptors using targeted views and searches (`rg` for `console\\.|TODO|FIXME|HACK|catch`).

\* \*\*Produced 7 Severity-Ranked Findings with Actionable Fixes \& Tests:\*\*

&#x20;

 1. \*\*High — JWTs stored in `localStorage` (`client/src/api/axios.js`):\*\* `ld\_token` is exposed to XSS; recommended moving to `HttpOnly`, `Secure`, `SameSite` cookies with CSRF protection (or short-lived in-memory tokens + refresh cookie).

&#x20; 2. \*\*High — Orphaned uploaded images (`image.controller.js`, `image.service.js`, `ImageUploader.jsx`):\*\* `POST /api/images` persists images before item submission; canceling or removing leaves orphan records in MongoDB. Recommended temporary/claimed state + TTL cleanup job and optional `DELETE /api/images/:id`.

&#x20; 3. \*\*Medium — IP-only login throttling (`rateLimit.js`, `auth.routes.js`, `auth.controller.js`):\*\* `authLimiter` caps at 20 attempts per IP with no per-account limiter against distributed attacks.

&#x20; 4. \*\*Medium — Non-atomic item update/delete (`item.controller.js`, `image.service.js`):\*\* `updateItem` and `deleteItem` modify items, images, and reviews outside a MongoDB transaction.

&#x20; 5. \*\*Medium — Missing security-header middleware (`server/src/app.js`):\*\* No `Helmet`, CSP, frame restrictions, or HSTS headers configured.

&#x20; 6. \*\*Low — Overly broad frontend `401` logout (`client/src/api/axios.js`, `AuthProvider.jsx`):\*\* Any `401` response clears `ld\_token` and triggers logout, including auth endpoints if a stale token exists.

&#x20; 7. \*\*Low — Image upload partial-failure handling (`image.controller.js`):\*\* `Promise.all()` + `insertMany()` lacks per-item cleanup/retry logging on partial failures.

\* \*\*Highlighted Existing Strengths:\*\* Verified Zod route-level validation, consistent `protect` middleware, server-side ownership checks, transactional booking/review/notification writes, bcrypt hashing, JWT algorithm allowlisting, `tokenVersion` invalidation, Google audience verification, and startup secret checks.



\## What I Independently Verified

\* Confirmed via `git --no-pager status --short` that no source files were modified during the review.

\* Noted the test execution limitation transparently: Code0 attempted to run `npm test --prefix server`, but `mongodb-memory-server` could not finish downloading the MongoDB binary within the execution window, so no automated pass/fail result was claimed.

\* Reviewed each finding's file path, function name, and recommended verification steps against the actual repository layout before finalizing the remediation backlog.



\## Final Outcome

I obtained a prioritized, evidence-backed security and maintainability audit containing 7 concrete findings (2 High, 3 Medium, 2 Low), exact remediation steps, and test criteria—without introducing any unreviewed code changes.

