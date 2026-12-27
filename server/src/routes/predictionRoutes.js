import { Router } from 'express';
import {
  createPrediction,
  getCurrentPrediction,
  getMyPredictions,
} from '../controllers/predictionController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router({ mergeParams: true });

// All prediction endpoints require authenticated users via JWT.
router.use(authenticate);

router.post('/', createPrediction);
router.get('/me', getMyPredictions);
router.get('/current', getCurrentPrediction);

export default router;
