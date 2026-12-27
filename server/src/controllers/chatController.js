import { asyncHandler } from '../utils/asyncHandler.js';
import { getChatHistory, postChatMessage } from '../services/chatService.js';

export const getMatchChat = asyncHandler(async (req, res) => {
  const result = await getChatHistory(req.params.id, {
    limit: req.query.limit,
  });
  res.status(200).json(result);
});

export const createMatchChatMessage = asyncHandler(async (req, res) => {
  try {
    const result = await postChatMessage({
      user: req.user,
      matchId: req.params.id,
      text: req.body?.text,
    });
    res.status(201).json(result);
  } catch (error) {
    if (error.statusCode === 429 && error.retryAfterSeconds) {
      res.set('Retry-After', String(error.retryAfterSeconds));
    }
    throw error;
  }
});
