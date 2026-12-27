import { Router } from 'express';
import { getAdminCheck, getMe, login, signup } from '../controllers/authController.js';
import { authenticate, authorize } from '../middleware/authMiddleware.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

// Public authentication routes
router.post('/signup', signup);
router.post('/login', login);

// Protected route to verify authentication
router.get('/me', authenticate, getMe);

// Admin-only route to verify role-based access control
router.get('/admin-check', authenticate, authorize(ROLES.ADMIN), getAdminCheck);

export default router;
