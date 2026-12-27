import { Match } from '../models/Match.js';
import {
  CHAT_MAX_LENGTH,
  CHAT_MODERATION_STATUSES,
  ChatMessage,
  toPublicChatMessage,
} from '../models/ChatMessage.js';
import { AppError } from '../utils/AppError.js';
import { chatRateLimiter } from './chatRateLimiter.js';
import { moderateChatMessage as defaultModerateChatMessage } from './moderationService.js';
import { getActiveWsHub } from './wsHub.js';

const DEFAULT_CHAT_LIMIT = 50;
const MAX_CHAT_LIMIT = 100;

const normalizeMatchId = (rawMatchId) => {
  if (typeof rawMatchId !== 'string' || !rawMatchId.trim()) {
    throw new AppError('Match ID is required.', 400);
  }
  return rawMatchId.trim().toLowerCase();
};

const parseChatLimit = (rawLimit) => {
  if (rawLimit === undefined || rawLimit === '') {
    return DEFAULT_CHAT_LIMIT;
  }
  if (typeof rawLimit !== 'string' || !/^\d+$/.test(rawLimit.trim())) {
    throw new AppError('Query parameter "limit" must be a positive integer.', 400);
  }
  const parsed = Number(rawLimit.trim());
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_CHAT_LIMIT) {
    throw new AppError(
      `Query parameter "limit" must be an integer between 1 and ${MAX_CHAT_LIMIT}.`,
      400
    );
  }
  return parsed;
};

export const validateChatText = (rawText) => {
  if (typeof rawText !== 'string') {
    throw new AppError('Message text is required and must be a string.', 400);
  }
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new AppError('Message text cannot be empty.', 400);
  }
  if (trimmed.length > CHAT_MAX_LENGTH) {
    throw new AppError(
      `Message text must be ${CHAT_MAX_LENGTH} characters or fewer.`,
      400
    );
  }
  return trimmed;
};

export const getChatHistory = async (rawMatchId, { limit } = {}) => {
  const matchId = normalizeMatchId(rawMatchId);
  const pageLimit = parseChatLimit(limit);

  const matchExists = await Match.exists({ matchId });
  if (!matchExists) {
    throw new AppError(`Match not found: ${matchId}`, 404);
  }

  // Fetch the most recent `pageLimit` approved messages, then return them chronologically.
  const docs = await ChatMessage.find({
    matchId,
    moderationStatus: CHAT_MODERATION_STATUSES.APPROVED,
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(pageLimit)
    .lean();

  docs.reverse();

  return {
    matchId,
    messages: docs.map(toPublicChatMessage),
  };
};

export const postChatMessage = async ({
  user,
  matchId: rawMatchId,
  text: rawText,
  rateLimiter = chatRateLimiter,
  moderate = defaultModerateChatMessage,
  publishChat = (msg) => getActiveWsHub().publishChat(msg),
}) => {
  if (!user || !user._id) {
    throw new AppError('Authentication required.', 401);
  }

  const matchId = normalizeMatchId(rawMatchId);
  const text = validateChatText(rawText);

  const match = await Match.findOne({ matchId }).select('matchId cycle').lean();
  if (!match) {
    throw new AppError(`Match not found: ${matchId}`, 404);
  }

  // Enforce per-user rolling rate limit synchronously BEFORE calling LLM moderation.
  const rateCheck = rateLimiter.consume(user._id.toString());
  if (!rateCheck.allowed) {
    const err = new AppError(
      `You are sending messages too quickly. Please wait ${rateCheck.retryAfterSeconds}s and try again.`,
      429
    );
    err.retryAfterSeconds = rateCheck.retryAfterSeconds;
    throw err;
  }

  // AI moderation gate (fail-closed: never silently approves on failure).
  const decision = await moderate(text);
  if (!decision || decision.status === 'unavailable') {
    throw new AppError(
      decision?.reason || 'Chat moderation is temporarily unavailable. Please try again later.',
      503
    );
  }
  if (!decision.allowed || decision.status !== 'approved') {
    throw new AppError(
      decision?.reason ||
        'Your message could not be posted because it violates community guidelines.',
      422
    );
  }

  // Persist strictly approved messages with authoritative user identity from req.user.
  const created = await ChatMessage.create({
    matchId: match.matchId,
    cycle: match.cycle || 1,
    userId: user._id,
    userName: user.name,
    text,
    moderationStatus: CHAT_MODERATION_STATUSES.APPROVED,
  });

  const publicMessage = toPublicChatMessage(created);

  // Broadcast ONLY after successful DB persistence.
  try {
    publishChat(publicMessage);
  } catch {
    // Non-blocking: message is already safely persisted.
  }

  return {
    message: publicMessage,
  };
};
