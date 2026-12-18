import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

// A JWT is a signed string holding { sub: userId, v: tokenVersion }. The server
// verifies the signature with the same secret to trust who the request is from,
// without storing sessions in the database. `v` lets a password change revoke
// every older token (see User.tokenVersion and middleware/auth.js).
export function signToken(user) {
  return jwt.sign({ sub: String(user._id), v: user.tokenVersion ?? 0 }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn,
  });
}

// Throws if the token is expired, tampered with, or malformed.
// Pinning the algorithm blocks "alg: none" / algorithm-confusion tricks.
export function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
}
