import { PREDICTION_BUCKETS, PREDICTION_POINTS } from './constants.js';

/**
 * Maps total runs in an over (including extras) to a prediction bucket.
 * - 0..5   -> "0-5"
 * - 6..10  -> "6-10"
 * - 11+    -> "11+"
 */
export const bucketForRuns = (totalRuns) => {
  const runs = Number(totalRuns);
  if (!Number.isFinite(runs) || runs < 0) {
    throw new RangeError('totalRuns must be a non-negative finite number');
  }
  if (runs <= 5) return PREDICTION_BUCKETS[0];
  if (runs <= 10) return PREDICTION_BUCKETS[1];
  return PREDICTION_BUCKETS[2];
};

/**
 * Scores a prediction deterministically:
 * - Exact bucket match:    10 points
 * - Adjacent bucket match:  3 points
 * - Otherwise:              0 points
 */
export const calculatePredictionPoints = (predictedBucket, actualRuns) => {
  const predictedIdx = PREDICTION_BUCKETS.indexOf(predictedBucket);
  if (predictedIdx === -1) {
    throw new RangeError(`Invalid prediction bucket: "${predictedBucket}"`);
  }

  const actualBucket = bucketForRuns(actualRuns);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  const distance = Math.abs(predictedIdx - actualIdx);

  if (distance === 0) return PREDICTION_POINTS.EXACT;
  if (distance === 1) return PREDICTION_POINTS.ADJACENT;
  return PREDICTION_POINTS.MISS;
};
