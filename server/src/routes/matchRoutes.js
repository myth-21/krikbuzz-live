import { Router } from 'express';
import {
  getBallsByMatchId,
  getMatchById,
  getMatches,
} from '../controllers/matchController.js';
import { getMatchLeaderboard } from '../controllers/leaderboardController.js';
import predictionRoutes from './predictionRoutes.js';
import chatRoutes from './chatRoutes.js';

const router = Router();

router.get('/', getMatches);
router.get('/:id', getMatchById);
router.get('/:id/balls', getBallsByMatchId);
router.get('/:id/leaderboard', getMatchLeaderboard);
router.use('/:id/predictions', predictionRoutes);
router.use('/:id/chat', chatRoutes);

export default router;
