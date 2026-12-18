import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

// Google Sign-In: the browser gets a signed ID token (a JWT) from Google and sends it
// here. We never see the user's Google password. verifyIdToken checks Google's
// signature, the expiry, the issuer and that the token was made for OUR client ID,
// so a token issued to another website can't be replayed against this API.
const client = new OAuth2Client();

export const isGoogleConfigured = () => Boolean(env.googleClientId);

// Returns the verified identity, or throws 401 if the token isn't a valid Google token
// for this app or the email isn't verified by Google.
export async function verifyGoogleCredential(credential) {
  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: env.googleClientId });
    payload = ticket.getPayload();
  } catch {
    throw ApiError.unauthorized('Google sign-in failed, please try again');
  }

  // Google accounts can carry an unverified address (e.g. a non-Gmail address added
  // to a Google account but never confirmed). Only accept emails Google has verified.
  if (!payload?.email || payload.email_verified !== true) {
    throw ApiError.unauthorized('Your Google account email is not verified');
  }

  return {
    googleId: payload.sub, // stable Google account id; never changes, unlike the email
    email: payload.email.toLowerCase(),
    name: payload.name,
    picture: payload.picture,
  };
}
