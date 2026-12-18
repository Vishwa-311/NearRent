import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { signToken } from '../utils/token.js';
import { isGoogleConfigured, verifyGoogleCredential } from '../services/google.service.js';

// A real bcrypt hash (same cost as User passwords), made once at startup.
// Login compares against it when the email doesn't exist, so both failure cases
// take the same time and response timing can't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('timing-safe-dummy-password', 10);

// Every way of signing in replies with the same shape: { user, token }.
function sendAuth(res, statusCode, user) {
  res.status(statusCode).json({
    success: true,
    data: { user, token: signToken(user) },
  });
}

// Google gives a display name, but it can be missing or longer than our limit.
function nameFrom(google) {
  const name = (google.name || google.email.split('@')[0]).trim().slice(0, 60);
  return name.length >= 2 ? name : 'Lena-Dena member';
}

// POST /api/auth/google  { credential }
// Signs in with Google, creating the account on first use. This is the only way to
// sign up, so every account's email has been verified by Google.
export async function googleSignIn(req, res) {
  if (!isGoogleConfigured()) throw ApiError.unavailable('Google sign-in is not set up on this server');
  const google = await verifyGoogleCredential(req.body.credential);

  // 1. Returning Google user (matched by Google's account id, which never changes).
  let user = await User.findOne({ googleId: google.googleId });
  if (user) return sendAuth(res, 200, user);

  // 2. An existing email + password account with the same, now Google-verified, email:
  //    link it, so the person keeps their listings and bookings and can use either method.
  user = await User.findOne({ email: google.email });
  if (user) {
    user.googleId = google.googleId;
    await user.save();
    return sendAuth(res, 200, user);
  }

  // 3. New member.
  try {
    user = await User.create({
      name: nameFrom(google),
      email: google.email,
      googleId: google.googleId,
      hasPassword: false,
      avatarUrl: google.picture,
    });
  } catch (err) {
    // Two sign-ins for the same new account at once (e.g. a double click): the unique
    // indexes let one win; the other just logs into the account that was created.
    if (err.code !== 11000) throw err;
    user = await User.findOne({ googleId: google.googleId });
    if (!user) throw err;
  }
  sendAuth(res, 201, user);
}

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = req.body;

  // password has select:false on the schema, so ask for it explicitly here.
  const user = await User.findOne({ email }).select('+password');

  // Same message (and same timing) for "no such user", "wrong password" and "this
  // account only uses Google", so this endpoint can't reveal which emails are registered.
  const passwordOk = user?.password
    ? await user.comparePassword(password)
    : await bcrypt.compare(password, DUMMY_HASH);
  if (!user || !passwordOk) {
    throw ApiError.unauthorized('Incorrect email or password');
  }

  sendAuth(res, 200, user);
}

// GET /api/auth/me  (protected)
export async function getMe(req, res) {
  res.json({ success: true, data: { user: req.user } });
}

// Fields a user may edit on their own profile. Enforced here as well as in
// updateProfileSchema, so a future schema change can't silently allow
// `role` or `email` through (defence in depth).
const EDITABLE_PROFILE_FIELDS = ['name', 'phone', 'city', 'bio', 'avatarUrl'];

// PATCH /api/auth/me  (protected)
export async function updateMe(req, res) {
  for (const field of EDITABLE_PROFILE_FIELDS) {
    if (req.body[field] !== undefined) req.user[field] = req.body[field];
  }
  // Renters and owners contact each other by phone, in a city: a saved profile needs both.
  const missing = {};
  if (!req.user.phone) missing.phone = 'Phone is required';
  if (!req.user.city) missing.city = 'City is required';
  if (Object.keys(missing).length > 0) {
    throw ApiError.badRequest('Please add your phone number and city', missing);
  }
  await req.user.save();
  res.json({ success: true, data: { user: req.user } });
}

// PATCH /api/auth/me/password  (protected)
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  if (!user.password) {
    throw ApiError.badRequest('This account signs in with Google and has no password to change');
  }
  if (!(await user.comparePassword(currentPassword))) {
    throw ApiError.badRequest('Current password is incorrect', {
      currentPassword: 'Current password is incorrect',
    });
  }

  user.password = newPassword; // re-hashed by the pre-save hook
  user.tokenVersion += 1; // revokes every token issued before now
  await user.save();
  sendAuth(res, 200, user); // fresh token carrying the new version
}
