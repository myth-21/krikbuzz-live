import api from './api.js';

export const fetchMatchChat = async (matchId, { limit = 50 } = {}) => {
  const { data } = await api.get(
    `/matches/${encodeURIComponent(matchId)}/chat`,
    { params: { limit } }
  );
  return data;
};

export const sendMatchChatMessage = async (matchId, text) => {
  const { data } = await api.post(
    `/matches/${encodeURIComponent(matchId)}/chat`,
    { text }
  );
  return data;
};
