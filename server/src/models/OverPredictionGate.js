import mongoose from 'mongoose';

const positiveInteger = {
  validator: (value) => Number.isInteger(value) && value >= 1,
  message: '{PATH} must be a positive integer',
};

const nonNegativeInteger = {
  validator: (value) => Number.isInteger(value) && value >= 0,
  message: '{PATH} must be a non-negative integer',
};

/**
 * Shared atomic coordination document for a single `(matchId, cycle, innings, over)`.
 * Both `submitPrediction()` and ball persistence inside `MatchSimulator` mutate this
 * exact document within MongoDB ACID transactions, guaranteeing strict serializability:
 * either the prediction commits before Ball 1 (and is later locked/scored), OR Ball 1
 * commits first (setting `locked: true`) and the prediction is strictly rejected (409).
 */
const overPredictionGateSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    cycle: {
      type: Number,
      required: true,
      min: 1,
      validate: positiveInteger,
    },
    innings: {
      type: Number,
      required: true,
      min: 1,
      max: 4,
      validate: positiveInteger,
    },
    over: {
      type: Number,
      required: true,
      min: 0,
      validate: nonNegativeInteger,
    },
    locked: {
      type: Boolean,
      required: true,
      default: false,
    },
    lockedAtSeq: {
      type: Number,
      default: null,
      validate: {
        validator: (value) => value === null || (Number.isInteger(value) && value >= 1),
        message: 'lockedAtSeq must be null or a positive integer',
      },
    },
    revision: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

overPredictionGateSchema.index(
  { matchId: 1, cycle: 1, innings: 1, over: 1 },
  { unique: true, name: 'idx_over_gate_unique' }
);

export const OverPredictionGate = mongoose.model(
  'OverPredictionGate',
  overPredictionGateSchema
);
