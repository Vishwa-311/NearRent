import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyToken } from '../utils/token.js';

function readBearerToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' && token ? token : null;
}

// Requires a valid "Authorization: Bearer <jwt>" header.
// Loads the user from the DB (so deleted users lose access immediately)
// and attaches it as req.user for the controllers.
export async function protect(req, res, next) {
  const token = readBearerToken(req);
  if (!token) throw ApiError.unauthorized('Please log in to continue');

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    const expired = err.name === 'TokenExpiredError';
    throw ApiError.unauthorized(expired ? 'Your session has expired, please log in again' : 'Invalid token');
  }

  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('This account no longer exists');

  // Token was issued before the last password change -> revoked.
  if ((payload.v ?? 0) !== user.tokenVersion) {
    throw ApiError.unauthorized('Your session has expired, please log in again');
  }

  req.user = user;
  next();
}

// Like protect, but lets anonymous visitors through (req.user stays undefined).
// Useful for public pages that show extra info to logged-in users.
export async function optionalAuth(req, res, next) {
  const token = readBearerToken(req);
  if (!token) return next();
  try {
    const payload = verifyToken(token);
    const user = await User.findById(payload.sub);
    if (user && (payload.v ?? 0) === user.tokenVersion) req.user = user;
  } catch {
    // ignore bad tokens on public routes
  }
  next();
}
