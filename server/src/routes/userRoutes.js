import { Router } from 'express';
import {
  getAccount,
  updatePassword,
  updateProfile,
} from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

// Every account settings route requires a valid JWT Bearer token
// and strictly operates on the authenticated user (`req.user._id`).
router.use(authenticate);

router.get('/me', getAccount);
router.patch('/me', updateProfile);
router.patch('/me/password', updatePassword);

export default router;
