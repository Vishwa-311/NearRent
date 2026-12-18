// Shared by every paginated list endpoint, so they all count pages the same way.

// How many documents to skip for a 1-based page.
export const skipFor = ({ page, limit }) => (page - 1) * limit;

// The `pagination` block of a list response. An empty list still has 1 page,
// so clients never see "page 1 of 0".
export const pageInfo = ({ page, limit }, total) => ({
  page,
  limit,
  total,
  pages: Math.max(1, Math.ceil(total / limit)),
});
