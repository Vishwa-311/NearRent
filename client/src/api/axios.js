import axios from 'axios';

export const TOKEN_KEY = 'ld_token';

// One configured axios instance for the whole app.
// In development VITE_API_URL is unset, so requests go to /api and Vite proxies them.
// In production set VITE_API_URL to the deployed backend, e.g. https://lena-dena-api.onrender.com/api
// Trailing slashes are stripped so ".../api/" and ".../api" both work (otherwise URLs become "//items").
const baseURL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  // Generous because Render's free tier sleeps when idle: the first request after
  // a quiet spell waits ~30-60 s while the server boots. See <WakeUpNotice />.
  timeout: 60000,
});

// Before every request: attach the saved JWT, if any.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// After every response: if the server says our token is no longer valid (401),
// forget it and tell the AuthProvider to log the user out.
// Login/register failures are also 401/400, but they carry no token, so skip those.
api.interceptors.response.use(
  (response) => {
    if (
      response.config?.responseType !== 'blob' &&
      typeof response.data === 'string' &&
      response.data.trimStart().startsWith('<')
    ) {
      return Promise.reject(
        new Error('API returned HTML instead of JSON. Check VITE_API_URL configuration.')
      );
    }
    return response;
  },
  (error) => {
    const hadToken = Boolean(error.config?.headers?.Authorization);
    if (error.response?.status === 401 && hadToken) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('auth:logout'));
    }
    return Promise.reject(error);
  }
);

// Turns any axios error into a readable message for the UI.
// The backend always replies { success: false, message } on errors.
export function getErrorMessage(error) {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.code === 'ECONNABORTED') return 'The server took too long to respond.';
  if (error.request) return 'Cannot reach the server. Is the API running?';
  return error.message || 'Something went wrong.';
}

// Per-field messages from a 400 "Validation failed" response, e.g. { email: '...' }.
export function getFieldErrors(error) {
  return error.response?.data?.details || {};
}

export default api;
