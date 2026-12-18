# Code0 Activity 1: Repository Architecture & Codebase Mapping

# Overview
Before making any modifications to the ** NearRent** MERN peer-to-peer rental marketplace, I used Code0 to map the entire repository from the entry points outward and generate a structured, beginner-friendly architectural breakdown without altering any source files.

# How Code0 Helped
1. Mapped the Dual-Process Entry Points: Traced how the root `package.json` uses `concurrently` to run both the React/Vite client (`client/src/main.jsx` -> `client/src/App.jsx`) and the Express API (`server/src/server.js` -> `server/src/app.js` -> `server/src/routes/index.js`), including the Vite `/api` proxy to `http://localhost:5000`.
2. Cataloged Frontend Structure: Organized the client layers across `pages/` (9 screens including `BrowsePage`, `ItemDetailsPage`, `ItemFormPage`, `BookingsPage`, `DashboardPage`), feature-grouped `components/`, Axios wrappers in `api/`, global auth state in `context/AuthProvider.jsx`, custom hooks (`useLoader`, `useAction`, `useForm`, `useCategories`), and utilities (`dates.js`, `pricing.js`, `format.js`).
3. Cataloged Backend Layers: Documented the Express middleware pipeline (`auth -> Zod validation -> controller -> service -> model`), consistent JSON response envelopes (`{ success, data }` / `{ success, message, details }`), and the 9 route modules mounted under `/api`.
4. Documented MongoDB Schemas & Indexes: Extracted key fields and constraints across `User` (bcrypt pre-save hook, `tokenVersion`), `Item` (GeoJSON `2dsphere` index, `bookingVersion`), `Booking` (price snapshots, status enums), `Review` (unique booking index), `Image` (WebP buffers in MongoDB), and `Notification` (90-day TTL index).
5. Summarized Dependencies: Listed the purpose of key packages across root, client (React Router, Axios, Lucide, Vite, Oxlint), and server (Express, Mongoose, JWT, bcryptjs, google-auth-library, Multer, Sharp, Zod, express-rate-limit, Vitest, Supertest, mongodb-memory-server).

# What I Independently Verified
1. Confirmed that `server/src/app.js` is exported separately from `server/src/server.js`, allowing Supertest to test routes without binding a live port.
2. Verified the `client/vite.config.js` proxy configuration forwarding `/api` requests to the local Express server during development.
3. Checked the authentication token flow in `client/src/api/axios.js` and `AuthProvider.jsx` to confirm the JWT is stored under `ld_token` and attached as a `Bearer` token.
4. Verified that all source files remained untouched (`git status` clean) since this was strictly a read-only onboarding activity.

# Final Outcome
I obtained a complete, accurate mental model of the Lena-Dena / NearRent codebase—covering exact file names, exported functions, schemas, and dependencies—without modifying any source code. This established the baseline needed for feature tracing and technical review in the next steps.