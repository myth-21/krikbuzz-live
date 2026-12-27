import { asyncHandler } from '../utils/asyncHandler.js';
import { getLeaderboardForMatch } from '../services/leaderboardService.js';

export const getMatchLeaderboard = asyncHandler(async (req, res) => {
  const result = await getLeaderboardForMatch(req.params.id);
  res.status(200).json(result);
});
