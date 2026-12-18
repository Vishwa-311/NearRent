import api from './axios';

// params: { q, category, city, minPrice, maxPrice, lat, lng, radiusKm, sort, page, limit }
export async function fetchItems(params) {
  const { data } = await api.get('/items', { params });
  return data.data; // { items, pagination, serviceArea?, search? }
}

// params: { q, category, city, minPrice, maxPrice, lat, lng, radiusKm, excludeIds, sort, page, limit }
export async function fetchNearbyAlternatives(params) {
  const { data } = await api.get('/items/nearby-alternatives', { params });
  return data.data; // { items, pagination, serviceArea, search }
}

export async function fetchItem(id) {
  const { data } = await api.get(`/items/${id}`);
  return data.data.item;
}

export async function fetchCategories() {
  const { data } = await api.get('/items/categories');
  return data.data; // { categories, conditions }
}

export async function createItem(payload) {
  const { data } = await api.post('/items', payload);
  return data.data.item;
}

export async function updateItem(id, payload) {
  const { data } = await api.patch(`/items/${id}`, payload);
  return data.data.item;
}

export async function deleteItem(id) {
  await api.delete(`/items/${id}`);
}
