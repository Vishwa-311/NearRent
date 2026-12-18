import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

const FIFTEEN_MINUTES = 15 * 60 * 1000;

// Settings every limiter shares: modern RateLimit headers and our usual error shape.
const limiter = ({ message, ...options }) =>
  rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message },
    ...options,
  });

// Count per logged-in account instead of per IP. Mount after `protect`.
const perUser = (req) => `user:${req.user._id}`;

// Slows down password guessing on login/register: at most 20 attempts
// per IP every 15 minutes. Disabled in tests so suites can run freely.
export const authLimiter = limiter({
  windowMs: FIFTEEN_MINUTES,
  limit: 20,
  skip: () => env.nodeEnv === 'test',
  message: 'Too many attempts, please try again in 15 minutes',
});

// Image uploads use database storage (Atlas free tier = 512 MB), so cap them:
// 30 upload requests (up to 5 images each) per user per hour.
export const uploadLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  keyGenerator: perUser,
  message: 'Upload limit reached, please try again later',
});

// Password change: 5 attempts per *account* every 15 minutes. Keying by user id
// (not IP) means someone holding a stolen token can't brute-force the current
// password by rotating IP addresses.
// Not skipped in tests: per-user keys don't collide between test cases.
export const passwordChangeLimiter = limiter({
  windowMs: FIFTEEN_MINUTES,
  limit: 5,
  keyGenerator: perUser,
  message: 'Too many password change attempts, please try again in 15 minutes',
});
