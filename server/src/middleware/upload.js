import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';
import { MAX_IMAGES } from '../models/Item.js';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB per file, before compression
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Parses multipart/form-data uploads. Files are kept in memory (not written to disk)
// because we immediately resize them with sharp and store the result in MongoDB.
// The mimetype check is a quick first filter; sharp later proves the bytes really are an image.
export const uploadImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_IMAGES },
  fileFilter(req, file, cb) {
    if (ALLOWED_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(ApiError.badRequest('Only JPEG, PNG or WebP images are allowed'));
  },
}).array('images', MAX_IMAGES); // form field name: "images"
