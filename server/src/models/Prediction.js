import mongoose from 'mongoose';
import {
  PREDICTION_BUCKETS,
  PREDICTION_STATUSES,
  PREDICTION_STATUS_VALUES,
} from '../utils/constants.js';

const positiveInteger = {
  validator: (value) => Number.isInteger(value) && value >= 1,
  message: '{PATH} must be a positive integer',
};

const nonNegativeInteger = {
  validator: (value) => Number.isInteger(value) && value >= 0,
  message: '{PATH} must be a non-negative integer',
};

const predictionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    matchId: {
      type: String,
      required: [true, 'Match ID is required'],
      trim: true,
      lowercase: true,
      match: [
        /^[a-z0-9][a-z0-9-_]{1,63}$/,
        'Match ID must be 2-64 lowercase alphanumeric characters, hyphens, or underscores',
      ],
    },
    cycle: {
      type: Number,
      required: [true, 'Match cycle is required'],
      default: 1,
      min: [1, 'Match cycle must be at least 1'],
      validate: positiveInteger,
    },
    innings: {
      type: Number,
      required: [true, 'Innings number is required'],
      min: [1, 'Innings must be at least 1'],
      max: [4, 'Innings cannot exceed 4'],
      validate: positiveInteger,
    },
    over: {
      type: Number,
      required: [true, 'Over number is required'],
      min: [0, 'Over number must be 0 or greater'],
      validate: nonNegativeInteger,
    },
    predictedBucket: {
      type: String,
      required: [true, 'Predicted bucket is required'],
      enum: {
        values: PREDICTION_BUCKETS,
        message: 'Predicted bucket must be one of: 0-5, 6-10, 11+',
      },
    },
    actualRuns: {
      type: Number,
      default: null,
      min: [0, 'Actual runs cannot be negative'],
      validate: {
        validator: (value) => value === null || (Number.isInteger(value) && value >= 0),
        message: 'actualRuns must be null or a non-negative integer',
      },
    },
    points: {
      type: Number,
      default: null,
      min: [0, 'Points cannot be negative'],
      validate: {
        validator: (value) => value === null || (Number.isInteger(value) && value >= 0),
        message: 'points must be null or a non-negative integer',
      },
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: PREDICTION_STATUS_VALUES,
        message: 'Status must be pending, locked, or scored',
      },
      default: PREDICTION_STATUSES.PENDING,
    },
  },
  {
    timestamps: true,
  }
);

// Strictly enforce one prediction per user per match, cycle, innings, and over.
predictionSchema.index(
  { userId: 1, matchId: 1, cycle: 1, innings: 1, over: 1 },
  { unique: true, name: 'idx_prediction_unique_user_over' }
);

// Efficient lookup when locking or scoring an over.
predictionSchema.index(
  { matchId: 1, cycle: 1, innings: 1, over: 1, status: 1 },
  { name: 'idx_prediction_scoring_lookup' }
);

// Efficient per-user prediction history lookup for a match.
predictionSchema.index(
  { userId: 1, matchId: 1, createdAt: -1 },
  { name: 'idx_prediction_user_history' }
);

predictionSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    matchId: this.matchId,
    cycle: this.cycle,
    innings: this.innings,
    over: this.over,
    predictedBucket: this.predictedBucket,
    actualRuns: this.actualRuns,
    points: this.points,
    status: this.status,
    createdAt: this.createdAt ? this.createdAt.toISOString() : undefined,
    updatedAt: this.updatedAt ? this.updatedAt.toISOString() : undefined,
  };
};

export const Prediction = mongoose.model('Prediction', predictionSchema);
