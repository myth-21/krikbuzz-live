import api from './api.js';

const BALLS_PAGE_LIMIT = 500;

export const fetchMatches = async () => {
  const { data } = await api.get('/matches');
  return data.matches || [];
};

export const fetchMatchById = async (matchId) => {
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}`);
  return data;
};

export const fetchMatchBalls = async (matchId, { since = 0, limit = BALLS_PAGE_LIMIT } = {}) => {
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}/balls`, {
    params: { since, limit },
  });
  return data.balls || [];
};

/**
 * Fetches all stored deliveries for a match in ascending seq batches so
 * history beyond a single 500-ball page is recovered completely.
 */
export const fetchAllMatchBalls = async (matchId) => {
  const allBalls = [];
  let cursor = 0;

  while (true) {
    const batch = await fetchMatchBalls(matchId, { since: cursor, limit: BALLS_PAGE_LIMIT });
    if (batch.length === 0) break;

    allBalls.push(...batch);
    const lastSeq = batch[batch.length - 1]?.seq;
    if (typeof lastSeq !== 'number' || lastSeq <= cursor || batch.length < BALLS_PAGE_LIMIT) {
      break;
    }
    cursor = lastSeq;
  }

  return allBalls;
};
