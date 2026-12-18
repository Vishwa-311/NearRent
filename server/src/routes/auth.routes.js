import { Router } from 'express';
import { googleSignIn, login, getMe, updateMe, changePassword } from '../controllers/auth.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authLimiter, passwordChangeLimiter } from '../middleware/rateLimit.js';
import {
  googleSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
} from '../validators/auth.validators.js';

const router = Router();

// Middleware runs left to right: rate limit -> validate body -> controller.
// New accounts are created only through Google, so every member has an email address
// Google has verified. There is deliberately no email + password sign-up route.
router.post('/google', authLimiter, validate({ body: googleSchema }), googleSignIn);
router.post('/login', authLimiter, validate({ body: loginSchema }), login);

router.get('/me', protect, getMe);
router.patch('/me', protect, validate({ body: updateProfileSchema }), updateMe);
router.patch(
  '/me/password',
  protect,
  passwordChangeLimiter,
  validate({ body: changePasswordSchema }),
  changePassword
);

export default router;
