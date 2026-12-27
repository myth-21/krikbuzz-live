import { Router } from 'express';
import {
  createMatchChatMessage,
  getMatchChat,
} from '../controllers/chatController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router({ mergeParams: true });

router.get('/', getMatchChat);
router.post('/', authenticate, createMatchChatMessage);

export default router;
