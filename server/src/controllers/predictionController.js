import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getCurrentPredictionOpportunity,
  getUserPredictions,
  submitPrediction,
} from '../services/predictionService.js';

export const createPrediction = asyncHandler(async (req, res) => {
  const result = await submitPrediction({
    userId: req.user._id,
    matchId: req.params.id,
    payload: req.body,
  });
  res.status(201).json(result);
});

export const getMyPredictions = asyncHandler(async (req, res) => {
  const result = await getUserPredictions({
    userId: req.user._id,
    matchId: req.params.id,
  });
  res.status(200).json(result);
});

export const getCurrentPrediction = asyncHandler(async (req, res) => {
  const result = await getCurrentPredictionOpportunity({
    userId: req.user._id,
    matchId: req.params.id,
  });
  res.status(200).json(result);
});
