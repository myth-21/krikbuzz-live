import mongoose from 'mongoose';
import {
  EXTRA_TYPES,
  EXTRA_TYPE_VALUES,
  ILLEGAL_EXTRA_TYPES,
  WICKET_TYPES,
} from '../utils/constants.js';

const nonNegativeInteger = {
  validator: (value) => Number.isInteger(value) && value >= 0,
  message: '{PATH} must be a non-negative integer',
};

const positiveInteger = {
  validator: (value) => Number.isInteger(value) && value >= 1,
  message: '{PATH} must be a positive integer',
};

const ballSchema = new mongoose.Schema(
  {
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
      required: true,
      default: 1,
      min: [1, 'Ball cycle must be at least 1'],
      validate: positiveInteger,
    },
    innings: {
      type: Number,
      required: [true, 'Innings number is required'],
      min: [1, 'Innings must be at least 1'],
      max: [4, 'Innings cannot exceed 4'],
      validate: positiveInteger,
    },
    seq: {
      type: Number,
      required: [true, 'Sequence number is required'],
      min: [1, 'Sequence number must be at least 1'],
      validate: positiveInteger,
    },
    over: {
      type: Number,
      required: [true, 'Over number is required'],
      min: [0, 'Over number must be 0 or greater'],
      validate: nonNegativeInteger,
    },
    ballInOver: {
      type: Number,
      required: [true, 'Ball position in over is required'],
      min: [1, 'Ball position in over must be at least 1'],
      validate: positiveInteger,
    },
    batter: {
      type: String,
      required: [true, 'Batter name is required'],
      trim: true,
      minlength: [1, 'Batter name cannot be empty'],
      maxlength: [80, 'Batter name must be 80 characters or fewer'],
    },
    bowler: {
      type: String,
      required: [true, 'Bowler name is required'],
      trim: true,
      minlength: [1, 'Bowler name cannot be empty'],
      maxlength: [80, 'Bowler name must be 80 characters or fewer'],
    },
    runs: {
      type: Number,
      required: [true, 'Total runs are required'],
      min: [0, 'Total runs cannot be negative'],
      validate: nonNegativeInteger,
    },
    batterRuns: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Batter runs cannot be negative'],
      validate: nonNegativeInteger,
    },
    extras: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Extras cannot be negative'],
      validate: nonNegativeInteger,
    },
    extraType: {
      type: String,
      required: true,
      enum: {
        values: EXTRA_TYPE_VALUES,
        message: 'Invalid extra type',
      },
      default: EXTRA_TYPES.NONE,
    },
    isWicket: {
      type: Boolean,
      required: true,
      default: false,
    },
    wicketType: {
      type: String,
      enum: {
        values: [null, ...WICKET_TYPES],
        message: 'Invalid wicket type',
      },
      default: null,
    },
    dismissedBatter: {
      type: String,
      trim: true,
      maxlength: [80, 'Dismissed batter name must be 80 characters or fewer'],
      default: null,
    },
    commentary: {
      type: String,
      trim: true,
      maxlength: [500, 'Commentary must be 500 characters or fewer'],
      default: '',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

ballSchema.pre('validate', function validateDelivery() {
  // Ensure total runs strictly match batterRuns + extras
  if (this.runs !== this.batterRuns + this.extras) {
    this.invalidate('runs', 'Total runs must equal batterRuns + extras');
  }

  // Validate extras rules by extraType
  if (this.extraType === EXTRA_TYPES.NONE && this.extras !== 0) {
    this.invalidate('extras', 'Extras must be 0 when extraType is none');
  } else if (this.extraType !== EXTRA_TYPES.NONE && this.extras < 1) {
    this.invalidate('extras', `Extras must be at least 1 when extraType is ${this.extraType}`);
  }

  if (this.extraType === EXTRA_TYPES.WIDE && this.batterRuns !== 0) {
    this.invalidate('batterRuns', 'Batter runs must be 0 on a wide delivery');
  }

  if (
    (this.extraType === EXTRA_TYPES.BYE ||
      this.extraType === EXTRA_TYPES.LEG_BYE ||
      this.extraType === EXTRA_TYPES.PENALTY) &&
    this.batterRuns !== 0
  ) {
    this.invalidate('batterRuns', `Batter runs must be 0 on a ${this.extraType} delivery`);
  }

  // Validate wicket fields consistency
  if (this.isWicket) {
    if (!this.wicketType) {
      this.invalidate('wicketType', 'Wicket type is required when isWicket is true');
    }
    if (!this.dismissedBatter) {
      this.invalidate('dismissedBatter', 'Dismissed batter is required when isWicket is true');
    }
  } else {
    if (this.wicketType) {
      this.invalidate('wicketType', 'Wicket type must be null when isWicket is false');
    }
    if (this.dismissedBatter) {
      this.invalidate('dismissedBatter', 'Dismissed batter must be null when isWicket is false');
    }
  }
});

ballSchema.virtual('isLegalDelivery').get(function getIsLegalDelivery() {
  return !ILLEGAL_EXTRA_TYPES.includes(this.extraType);
});

// Indexes for integrity and efficient sequence/innings/over queries:
// 1. Unique sequence number per match (prevents duplicate deliveries & orders replay)
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true, name: 'idx_ball_match_seq_unique' });
// 2. Match ID and innings (with seq for ordered innings fetch)
ballSchema.index({ matchId: 1, innings: 1, seq: 1 }, { name: 'idx_ball_match_innings' });
// 3. Match ID and over (with seq for ordered over fetch)
ballSchema.index({ matchId: 1, over: 1, seq: 1 }, { name: 'idx_ball_match_over' });
// 4. Match ID, cycle, and innings (with seq for fast current-cycle scoreboard queries)
ballSchema.index(
  { matchId: 1, cycle: 1, innings: 1, seq: 1 },
  { name: 'idx_ball_match_cycle_innings' }
);

export const Ball = mongoose.model('Ball', ballSchema);
