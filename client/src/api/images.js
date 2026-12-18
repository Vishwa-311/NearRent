import api from './axios';

// Uploads File objects as multipart/form-data; returns [{ _id, width, height }].
export async function uploadImages(files) {
  const form = new FormData();
  files.forEach((file) => form.append('images', file));
  const { data } = await api.post('/images', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000, // uploads can be slow on mobile networks
  });
  return data.data.images;
}

// URL for an <img src>. Works in dev (/api via Vite proxy) and production (absolute API URL).
export function imageUrl(id) {
  return `${api.defaults.baseURL}/images/${id}`;
}
