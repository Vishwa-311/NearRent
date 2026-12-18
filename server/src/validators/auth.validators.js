import { z } from 'zod';

// Request-body rules for the auth endpoints. Kept in one place so the same
// limits apply everywhere and are easy to read in a review.

const email = z.string().trim().toLowerCase().pipe(z.email('Email is not valid'));

// bcrypt silently ignores everything after the first 72 *bytes*. Characters like
// 'é' or emoji take 2-4 bytes, so a 72-character cap isn't enough: check bytes.
const MAX_BCRYPT_BYTES = 72;
const byteLength = (value) => new TextEncoder().encode(value).length;

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine((p) => byteLength(p) <= MAX_BCRYPT_BYTES, 'Password must be at most 72 bytes (fewer if you use accents or emoji)')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

// For passwords the user types to prove who they are (login, current password).
// Not checked for strength, only capped so huge bodies aren't bcrypt-hashed.
const suppliedPassword = (label) => z.string().min(1, `${label} is required`).max(256);

// 10 digits (a local number) up to 15 (the international maximum).
const PHONE_DIGITS = /^\d{10,15}$/;

const optionalText = (max) => z.string().trim().max(max).optional();

// The ID token Google's button gives the browser (a JWT, typically ~1 KB).
export const googleSchema = z.object({
  credential: z.string().min(1, 'Google credential is required').max(4096),
});

export const loginSchema = z.object({
  email,
  password: suppliedPassword('Password'),
});

// Only these fields can be edited from the profile page.
// role/email/password are deliberately excluded (no privilege escalation).
export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60).optional(),
  // Phone and city may be left out of a request, but never blanked: the
  // controller also refuses to save a profile that ends up without them.
  phone: z
    .string()
    .trim()
    .min(1, 'Phone is required')
    .max(20, 'Phone must be at most 20 characters')
    .regex(/^\+?[\d\s-]+$/, 'Phone can only contain digits, spaces, - and a leading +')
    .refine((p) => PHONE_DIGITS.test(p.replace(/\D/g, '')), 'Phone must have 10 to 15 digits')
    .optional(),
  city: z.string().trim().min(1, 'City is required').max(60, 'City must be at most 60 characters').optional(),
  bio: optionalText(500),
  avatarUrl: z.union([z.literal(''), z.url('Avatar must be a valid URL')]).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: suppliedPassword('Current password'),
  newPassword: password,
});
