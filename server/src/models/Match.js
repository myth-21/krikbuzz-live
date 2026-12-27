import mongoose from 'mongoose';
import {
  MATCH_FORMATS,
  MATCH_FORMAT_VALUES,
  MATCH_STATUSES,
  MATCH_STATUS_VALUES,
} from '../utils/constants.js';

const teamSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
      minlength: [2, 'Team name must be at least 2 characters long'],
      maxlength: [80, 'Team name must be 80 characters or fewer'],
    },
    shortCode: {
      type: String,
      required: [true, 'Team short code is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Team short code must be at least 2 characters'],
      maxlength: [5, 'Team short code must be 5 characters or fewer'],
      match: [/^[A-Z0-9]+$/, 'Team short code must contain only letters and numbers'],
    },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: [true, 'Match ID is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [
        /^[a-z0-9][a-z0-9-_]{1,63}$/,
        'Match ID must be 2-64 lowercase alphanumeric characters, hyphens, or underscores',
      ],
    },
    title: {
      type: String,
      required: [true, 'Match title is required'],
      trim: true,
      minlength: [3, 'Match title must be at least 3 characters long'],
      maxlength: [120, 'Match title must be 120 characters or fewer'],
    },
    format: {
      type: String,
      required: [true, 'Match format is required'],
      enum: {
        values: MATCH_FORMAT_VALUES,
        message: 'Format must be T20, ODI, or Test',
      },
      default: MATCH_FORMATS.T20,
    },
    status: {
      type: String,
      required: [true, 'Match status is required'],
      enum: {
        values: MATCH_STATUS_VALUES,
        message: 'Status must be upcoming, live, or completed',
      },
      default: MATCH_STATUSES.UPCOMING,
    },
    teamA: {
      type: teamSchema,
      required: [true, 'Team A is required'],
    },
    teamB: {
      type: teamSchema,
      required: [true, 'Team B is required'],
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true,
      minlength: [2, 'Venue must be at least 2 characters long'],
      maxlength: [120, 'Venue must be 120 characters or fewer'],
    },
    startTime: {
      type: Date,
      required: [true, 'Match start time is required'],
    },
    currentInnings: {
      type: Number,
      required: true,
      default: 1,
      min: [1, 'Current innings must be at least 1'],
      max: [4, 'Current innings cannot exceed 4'],
      validate: {
        validator: Number.isInteger,
        message: 'Current innings must be an integer',
      },
    },
    cycle: {
      type: Number,
      required: true,
      default: 1,
      min: [1, 'Match cycle must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'Match cycle must be an integer',
      },
    },
  },
  {
    timestamps: true,
  }
);

matchSchema.pre('validate', function validateMatch() {
  if (this.teamA && this.teamB) {
    if (this.teamA.shortCode === this.teamB.shortCode) {
      this.invalidate('teamB.shortCode', 'Team A and Team B must have different short codes');
    }
    if (this.teamA.name?.toLowerCase() === this.teamB.name?.toLowerCase()) {
      this.invalidate('teamB.name', 'Team A and Team B must have different names');
    }
  }

  const maxInnings = this.format === MATCH_FORMATS.TEST ? 4 : 2;
  if (this.currentInnings > maxInnings) {
    this.invalidate(
      'currentInnings',
      `${this.format} matches cannot exceed ${maxInnings} innings`
    );
  }
});

// `matchId` already gets a unique index from `unique: true`; add status/startTime for match listings.
matchSchema.index({ status: 1, startTime: -1 }, { name: 'idx_match_status_start_time' });

matchSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    matchId: this.matchId,
    title: this.title,
    format: this.format,
    status: this.status,
    teamA: {
      name: this.teamA.name,
      shortCode: this.teamA.shortCode,
    },
    teamB: {
      name: this.teamB.name,
      shortCode: this.teamB.shortCode,
    },
    venue: this.venue,
    startTime: this.startTime ? this.startTime.toISOString() : null,
    currentInnings: this.currentInnings,
    cycle: this.cycle || 1,
    createdAt: this.createdAt ? this.createdAt.toISOString() : undefined,
    updatedAt: this.updatedAt ? this.updatedAt.toISOString() : undefined,
  };
};

export const Match = mongoose.model('Match', matchSchema);
