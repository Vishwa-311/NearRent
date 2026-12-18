import sharp from 'sharp';
import { Image } from '../models/Image.js';
import { ApiError } from '../utils/ApiError.js';

const MAX_DIMENSION = 1200; // px, longest side

// Resize + re-encode one upload. Re-encoding also strips EXIF data (e.g. GPS location
// embedded by phone cameras) and throws if the bytes aren't a real image.
async function processImage(buffer) {
  try {
    const { data, info } = await sharp(buffer)
      .rotate() // respect the phone's orientation flag before it's stripped
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    return { data, info };
  } catch {
    throw ApiError.badRequest('One of the files is not a valid image');
  }
}

// POST /api/images  (protected, multipart field "images", up to 5 files)
// Returns the new image ids; the client then sends those ids when saving an item.
export async function uploadImages(req, res) {
  if (!req.files?.length) throw ApiError.badRequest('Please choose at least one image');

  const processed = await Promise.all(req.files.map((file) => processImage(file.buffer)));

  const images = await Image.insertMany(
    processed.map(({ data, info }) => ({
      owner: req.user._id,
      data,
      contentType: 'image/webp',
      size: info.size,
      width: info.width,
      height: info.height,
    }))
  );

  res.status(201).json({
    success: true,
    data: { images: images.map((img) => ({ _id: img._id, width: img.width, height: img.height })) },
  });
}

// GET /api/images/:id  (public, used directly in <img src>)
export async function getImage(req, res) {
  const image = await Image.findById(req.params.id).select('+data contentType');
  if (!image) throw ApiError.notFound('Image not found');

  res.set({
    'Content-Type': image.contentType,
    // An image id never changes content, so browsers/CDNs may cache it forever.
    'Cache-Control': 'public, max-age=31536000, immutable',
    // Lets the Vercel-hosted frontend display images served by the Render API.
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
  res.send(image.data);
}
