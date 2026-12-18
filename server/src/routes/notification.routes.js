import { Router } from 'express';
import { getUnreadCount, listNotifications, markAllRead, markRead } from '../controllers/notification.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validators.js';

const router = Router();

router.use(protect);

router.get('/', listNotifications);
router.get('/unread-count', getUnreadCount);
router.patch('/read-all', markAllRead); // before /:id so "read-all" isn't treated as an id
router.patch('/:id/read', validate({ params: idParamSchema }), markRead);

export default router;
