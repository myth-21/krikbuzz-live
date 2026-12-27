import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { AppError } from '../utils/AppError.js';
import { PREDICTION_STATUSES } from '../utils/constants.js';

const normalizeMatchId = (rawMatchId) => String(rawMatchId || '').trim().toLowerCase();

/**
 * Aggregates scored prediction points per user for a single match across ALL cycles.
 * Excludes pending and locked predictions and never exposes private user fields
 * (such as email, password hash, or role).
 *
 * Deterministic sort order:
 *   1. totalPoints descending
 *   2. predictionsCount ascending (fewer predictions wins ties — higher efficiency)
 *   3. display name ascending (case-insensitive)
 *   4. userId ascending (final stable tie-breaker)
 */
export const getLeaderboardForMatch = async (rawMatchId) => {
  const matchId = normalizeMatchId(rawMatchId);
  const match = await Match.findOne({ matchId }).select('matchId title status cycle').lean();
  if (!match) {
    throw new AppError(`Match not found: ${matchId}`, 404);
  }

  const rows = await Prediction.aggregate([
    {
      $match: {
        matchId,
        status: PREDICTION_STATUSES.SCORED,
      },
    },
    {
      $group: {
        _id: '$userId',
        totalPoints: { $sum: { $ifNull: ['$points', 0] } },
        predictionsCount: { $sum: 1 },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        pipeline: [{ $project: { _id: 1, name: 1 } }],
        as: 'user',
      },
    },
    {
      $unwind: {
        path: '$user',
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $project: {
        _id: 1,
        userId: { $toString: '$_id' },
        name: { $ifNull: ['$user.name', 'Cricket Fan'] },
        nameLower: { $toLower: { $ifNull: ['$user.name', 'cricket fan'] } },
        totalPoints: 1,
        predictionsCount: 1,
      },
    },
    {
      $sort: {
        totalPoints: -1,
        predictionsCount: 1,
        nameLower: 1,
        _id: 1,
      },
    },
  ]);

  const leaderboard = rows.map((row, index) => ({
    rank: index + 1,
    userId: row.userId,
    name: row.name,
    totalPoints: row.totalPoints,
    predictionsCount: row.predictionsCount,
  }));

  return {
    matchId: match.matchId,
    leaderboard,
  };
};
