// Client-side checks that mirror the server's zod rules.
// They give instant feedback; the server still validates everything,
// because anyone can call the API directly.

const EMAIL_RE = /^\S+@\S+\.\S+$/;

export function validatePassword(password) {
  if (!password || password.length < 8) return 'Password must be at least 8 characters';
  // bcrypt only uses the first 72 bytes; accented letters/emoji take 2-4 bytes each.
  if (new TextEncoder().encode(password).length > 72) {
    return 'Password must be at most 72 bytes (fewer if you use accents or emoji)';
  }
  if (!/[A-Za-z]/.test(password)) return 'Password must contain a letter';
  if (!/\d/.test(password)) return 'Password must contain a number';
  return '';
}

// Mirrors updateProfileSchema on the server.
export function validateProfile({ name, phone, city, avatarUrl }) {
  const errors = {};
  if ((name || '').trim().length < 2) errors.name = 'Name must be at least 2 characters';
  const p = (phone || '').trim();
  if (!p) errors.phone = 'Phone is required';
  else if (!/^\+?[\d\s-]+$/.test(p)) errors.phone = 'Phone can only contain digits, spaces, - and a leading +';
  else if (!/^\d{10,15}$/.test(p.replace(/\D/g, ''))) errors.phone = 'Phone must have 10 to 15 digits';
  if (!(city || '').trim()) errors.city = 'City is required';
  if (avatarUrl && !URL.canParse(avatarUrl)) errors.avatarUrl = 'Photo link must be a valid URL';
  return errors;
}

export function validateLogin({ email, password }) {
  const errors = {};
  if (!EMAIL_RE.test(email || '')) errors.email = 'Email is not valid';
  if (!password) errors.password = 'Password is required';
  return errors;
}
