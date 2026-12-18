import api from './axios';

// { stats: { owner, renter }, listings, needsResponse, outOnRent, upcomingRentals }
export async function fetchDashboard() {
  const { data } = await api.get('/dashboard');
  return data.data;
}
