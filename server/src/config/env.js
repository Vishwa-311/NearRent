// Reads environment variables once, validates them, and exports a typed config object.
// Every other file imports `env` from here instead of touching process.env directly,
// so a missing variable fails loudly at startup rather than deep inside a request.

const required = ['MONGO_URI', 'JWT_SECRET'];

const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  console.error(
    'Copy server/.env.example to server/.env.development (local) or set them on your host (production).'
  );
  process.exit(1);
}

// A short secret can be brute-forced offline from any leaked token, which
// would let an attacker forge tokens for any user.
const MIN_JWT_SECRET_LENGTH = 32;
if (process.env.JWT_SECRET.length < MIN_JWT_SECRET_LENGTH) {
  console.error(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters.`);
  console.error(`Generate one: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`);
  process.exit(1);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // OAuth client ID from Google Cloud Console. Optional so the API and tests run
  // without it; POST /api/auth/google answers 503 until it's set.
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  // Comma-separated list of frontend origins allowed to call the API.
  // Browsers send the Origin header without a trailing slash, so strip any that were
  // pasted in ("https://x.vercel.app/" would otherwise silently fail every CORS check).
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
};

export const isProduction = env.nodeEnv === 'production';
