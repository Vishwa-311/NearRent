import { Image } from '../models/Image.js';
import { ApiError } from '../utils/ApiError.js';

// An item may only reference images its owner uploaded. Without this check,
// a user could attach someone else's photos by guessing/copying image ids.
export async function assertImagesBelongTo(imageIds, userId) {
  if (!imageIds?.length) return;
  const count = await Image.countDocuments({ _id: { $in: imageIds }, owner: userId });
  if (count !== imageIds.length) {
    throw ApiError.badRequest('One or more images were not found', { images: 'Upload the images again' });
  }
}

export async function deleteImages(imageIds) {
  if (!imageIds?.length) return;
  await Image.deleteMany({ _id: { $in: imageIds } });
}
