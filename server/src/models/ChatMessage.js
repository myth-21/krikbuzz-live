import mongoose from 'mongoose';

export const CHAT_MAX_LENGTH = 500;
export const CHAT_MODERATION_STATUSES = Object.freeze({
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

const chatMessageSchema = new mongoose.Schema(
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
      required: [true, 'Match cycle is required'],
      default: 1,
      min: [1, 'Match cycle must be at least 1'],
      validate: {
        validator: (value) => Number.isInteger(value) && value >= 1,
        message: 'cycle must be a positive integer',
      },
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    userName: {
      type: String,
      required: [true, 'Display name is required'],
      trim: true,
      minlength: [1, 'Display name is required'],
      maxlength: [80, 'Display name must be 80 characters or fewer'],
    },
    text: {
      type: String,
      required: [true, 'Message text is required'],
      trim: true,
      minlength: [1, 'Message text cannot be empty'],
      maxlength: [CHAT_MAX_LENGTH, `Message text must be ${CHAT_MAX_LENGTH} characters or fewer`],
    },
    moderationStatus: {
      type: String,
      required: true,
      enum: {
        values: Object.values(CHAT_MODERATION_STATUSES),
        message: 'Invalid moderation status',
      },
      default: CHAT_MODERATION_STATUSES.APPROVED,
    },
  },
  {
    timestamps: true,
  }
);

// Retrieve approved messages for a match ordered chronologically
chatMessageSchema.index(
  { matchId: 1, moderationStatus: 1, createdAt: 1, _id: 1 },
  { name: 'idx_chat_match_history' }
);

export const toPublicChatMessage = (doc) => ({
  id: doc._id.toString(),
  matchId: doc.matchId,
  cycle: doc.cycle ?? 1,
  userId: doc.userId.toString(),
  userName: doc.userName,
  text: doc.text,
  createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
});

export const toChatWsEvent = (publicMessage) => ({
  type: 'chat',
  matchId: publicMessage.matchId,
  message: publicMessage,
});

chatMessageSchema.methods.toPublicJSON = function toPublicJSON() {
  return toPublicChatMessage(this);
};

export const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);
