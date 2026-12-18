import { Router } from 'express';
import { uploadImages, getImage } from '../controllers/image.controller.js';
import { protect } from '../middleware/auth.js';
import { uploadImages as parseUpload } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validators.js';

const router = Router();

// protect -> rate limit (per user) -> parse multipart -> resize & store
router.post('/', protect, uploadLimiter, parseUpload, uploadImages);
router.get('/:id', validate({ params: idParamSchema }), getImage);

export default router;
