import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

// Fields anyone may see about another user (e.g. an item's owner).
// Email and phone stay private.
const PUBLIC_FIELDS = 'name city bio avatarUrl createdAt';

// GET /api/users/:id
export async function getPublicProfile(req, res) {
  const user = await User.findById(req.params.id).select(PUBLIC_FIELDS);
  if (!user) throw ApiError.notFound('User not found');
  res.json({ success: true, data: { user } });
}
