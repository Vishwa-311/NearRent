import { beforeEach, describe, expect, it, vi } from 'vitest';
import { User } from '../src/models/User.js';
import { ApiError } from '../src/utils/ApiError.js';
import { api, authHeader, createUser } from './helpers.js';

// Google's token check needs Google's servers and a real Google account, so it's replaced
// here by a stand-in that returns whatever identity a test sets up. Everything after the
// check (finding, linking and creating accounts) runs for real.
vi.mock('../src/services/google.service.js', () => ({
  isGoogleConfigured: vi.fn(() => true),
  verifyGoogleCredential: vi.fn(),
}));
const google = await import('../src/services/google.service.js');

const identity = (overrides = {}) => ({
  googleId: '1098765432101234567',
  email: 'asha.rao@gmail.com',
  name: 'Asha Rao',
  picture: 'https://lh3.googleusercontent.com/a/example',
  ...overrides,
});
const signIn = () => api().post('/api/auth/google').send({ credential: 'header.payload.signature' });

beforeEach(() => {
  vi.clearAllMocks();
  google.isGoogleConfigured.mockReturnValue(true);
  google.verifyGoogleCredential.mockResolvedValue(identity());
});

describe('POST /api/auth/google', () => {
  it('creates an account on first sign-in, with no password', async () => {
    const res = await signIn();

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({
      name: 'Asha Rao',
      email: 'asha.rao@gmail.com',
      avatarUrl: 'https://lh3.googleusercontent.com/a/example',
      hasPassword: false,
      role: 'user',
    });
    expect(res.body.data.user.googleId).toBeUndefined(); // internal id is never sent out

    const stored = await User.findOne({ email: 'asha.rao@gmail.com' }).select('+password +googleId');
    expect(stored.googleId).toBe('1098765432101234567');
    expect(stored.password).toBeUndefined();

    const me = await api().get('/api/auth/me').set(authHeader(res.body.data.token));
    expect(me.status).toBe(200);
  });

  it('logs a returning Google user into the same account', async () => {
    const first = await signIn();
    const again = await signIn();

    expect(again.status).toBe(200);
    expect(again.body.data.user._id).toBe(first.body.data.user._id);
    expect(await User.countDocuments()).toBe(1);
  });

  it('finds a returning user by Google account id even if their Gmail address changed', async () => {
    const first = await signIn();
    google.verifyGoogleCredential.mockResolvedValue(identity({ email: 'asha.new@gmail.com' }));
    const again = await signIn();

    expect(again.body.data.user._id).toBe(first.body.data.user._id);
  });

  it('links an existing email + password account with the same email, keeping its password', async () => {
    const { user, password } = await createUser({ email: 'asha.rao@gmail.com' });

    const res = await signIn();
    expect(res.status).toBe(200);
    expect(res.body.data.user._id).toBe(user._id);
    expect(res.body.data.user.hasPassword).toBe(true);
    expect(await User.countDocuments()).toBe(1);

    const passwordLogin = await api().post('/api/auth/login').send({ email: user.email, password });
    expect(passwordLogin.status).toBe(200);
  });

  it('creates only one account when the first sign-in is sent twice at once', async () => {
    const results = await Promise.all([signIn(), signIn()]);

    for (const res of results) expect([200, 201]).toContain(res.status);
    expect(results[0].body.data.user._id).toBe(results[1].body.data.user._id);
    expect(await User.countDocuments()).toBe(1);
  });

  it('passes on a rejected Google token as 401 and creates nothing', async () => {
    google.verifyGoogleCredential.mockRejectedValue(ApiError.unauthorized('Google sign-in failed, please try again'));

    const res = await signIn();
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Google sign-in failed, please try again');
    expect(await User.countDocuments()).toBe(0);
  });

  it('answers 503 when the server has no Google client ID', async () => {
    google.isGoogleConfigured.mockReturnValue(false);

    const res = await signIn();
    expect(res.status).toBe(503);
    expect(google.verifyGoogleCredential).not.toHaveBeenCalled();
    expect(await User.countDocuments()).toBe(0);
  });

  it('requires a credential', async () => {
    const res = await api().post('/api/auth/google').send({});
    expect(res.status).toBe(400);
    expect(res.body.details.credential).toBeDefined();
  });
});

describe('Google-only accounts', () => {
  it('cannot log in with a password, and get the same message as a wrong password', async () => {
    await signIn();
    const { user: other } = await createUser();

    const googleOnly = await api().post('/api/auth/login').send({ email: 'asha.rao@gmail.com', password: 'anything1' });
    const wrongPassword = await api().post('/api/auth/login').send({ email: other.email, password: 'wrongpass1' });

    expect(googleOnly.status).toBe(401);
    expect(googleOnly.body.message).toBe(wrongPassword.body.message);
  });

  it('cannot change a password they do not have', async () => {
    const { token } = (await signIn()).body.data;

    const res = await api()
      .patch('/api/auth/me/password')
      .set(authHeader(token))
      .send({ currentPassword: 'anything1', newPassword: 'newpass456' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/signs in with Google/);
  });

  it('can still edit their profile (no password needed to save)', async () => {
    const { token } = (await signIn()).body.data;

    const res = await api().patch('/api/auth/me').set(authHeader(token)).send({ phone: '9876543210', city: 'Pune' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.city).toBe('Pune');
  });
});

