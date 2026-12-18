import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { signToken } from '../src/utils/token.js';

export const api = () => request(app);

let counter = 0;

// Creates a fresh email + password user and returns { user, token, password }, the same
// shape as a login response. Users are written straight to the test database because
// sign-up itself now only happens through Google (see google.test.js).
export async function createUser(overrides = {}) {
  counter += 1;
  const fields = {
    name: `Test User ${counter}`,
    email: `user${counter}@example.com`,
    password: 'password123',
    ...overrides,
  };
  const user = await User.create(fields); // pre-save hook hashes the password
  return {
    user: JSON.parse(JSON.stringify(user)), // as the API would serialise it
    token: signToken(user),
    password: fields.password,
  };
}

export const authHeader = (token) => ({ Authorization: `Bearer ${token}` });
