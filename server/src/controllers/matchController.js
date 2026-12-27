import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getMatchBalls,
  getMatchWithScoreboard,
  listMatches,
} from '../services/matchService.js';

export const getMatches = asyncHandler(async (_req, res) => {
  const result = await listMatches();
  res.status(200).json(result);
});

export const getMatchById = asyncHandler(async (req, res) => {
  const result = await getMatchWithScoreboard(req.params.id);
  res.status(200).json(result);
});

export const getBallsByMatchId = asyncHandler(async (req, res) => {
  const result = await getMatchBalls(req.params.id, {
    since: req.query.since,
    limit: req.query.limit,
  });
  res.status(200).json(result);
});
