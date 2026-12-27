import mongoose from 'mongoose';

const simulatorLeaseSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    ownerId: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

simulatorLeaseSchema.index({ expiresAt: 1 }, { name: 'idx_sim_lease_expires_at' });

export const SimulatorLease = mongoose.model('SimulatorLease', simulatorLeaseSchema);
