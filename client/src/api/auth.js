import api from './axios';

// `credential` is the signed ID token from Google's sign-in button.
export async function googleSignIn(credential) {
  const { data } = await api.post('/auth/google', { credential });
  return data.data; // { user, token }
}

export async function loginUser(payload) {
  const { data } = await api.post('/auth/login', payload);
  return data.data; // { user, token }
}

export async function fetchMe() {
  const { data } = await api.get('/auth/me');
  return data.data.user;
}

export async function updateProfile(payload) {
  const { data } = await api.patch('/auth/me', payload);
  return data.data.user;
}

export async function changePassword(payload) {
  const { data } = await api.patch('/auth/me/password', payload);
  return data.data; // { user, token }
}
